package service

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"tapeout/apps/tapehost-platform/internal/auth"
	"tapeout/apps/tapehost-platform/internal/config"
	"tapeout/apps/tapehost-platform/internal/store"

	"github.com/google/uuid"
)

var ErrInvalidCredentials = errors.New("invalid credentials")
var ErrRegistrationClosed = errors.New("registration closed")
var ErrInvalidInput = errors.New("invalid input")

type AuthService struct {
	users    *store.UserRepo
	sessions *store.SessionRepo
	cfg      config.Config
}

func NewAuthService(users *store.UserRepo, sessions *store.SessionRepo, cfg config.Config) *AuthService {
	return &AuthService{users: users, sessions: sessions, cfg: cfg}
}

type LoginResult struct {
	User        store.User
	Session     store.Session
	SessionRaw  string
	CookieValue string
}

func (s *AuthService) Register(ctx context.Context, email, password string) (LoginResult, error) {
	if !s.cfg.RegistrationOpen {
		return LoginResult{}, ErrRegistrationClosed
	}
	email = auth.NormalizeEmail(email)
	if email == "" || !strings.Contains(email, "@") {
		return LoginResult{}, fmt.Errorf("%w: valid email required", ErrInvalidInput)
	}
	hash, err := auth.HashPassword(password)
	if err != nil {
		return LoginResult{}, err
	}
	u, err := s.users.Create(ctx, email, hash)
	if err != nil {
		return LoginResult{}, err
	}
	return s.createSession(ctx, u)
}

func (s *AuthService) Login(ctx context.Context, email, password string) (LoginResult, error) {
	email = auth.NormalizeEmail(email)
	u, err := s.users.ByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return LoginResult{}, ErrInvalidCredentials
		}
		return LoginResult{}, err
	}
	if !auth.CheckPassword(u.PasswordHash, password) {
		return LoginResult{}, ErrInvalidCredentials
	}
	return s.createSession(ctx, u)
}

func (s *AuthService) Logout(ctx context.Context, tokenHash []byte) error {
	return s.sessions.DeleteByTokenHash(ctx, tokenHash)
}

func (s *AuthService) UserFromSession(ctx context.Context, tokenHash []byte) (store.User, store.Session, error) {
	sess, err := s.sessions.ByTokenHash(ctx, tokenHash)
	if err != nil {
		return store.User{}, store.Session{}, err
	}
	u, err := s.users.ByID(ctx, sess.UserID)
	if err != nil {
		return store.User{}, store.Session{}, err
	}
	return u, sess, nil
}

func (s *AuthService) createSession(ctx context.Context, u store.User) (LoginResult, error) {
	tok, err := auth.NewSessionToken()
	if err != nil {
		return LoginResult{}, err
	}
	exp := auth.DefaultSessionExpiry(s.cfg.SessionTTL)
	sess, err := s.sessions.Create(ctx, u.ID, tok.TokenHash, tok.CSRFToken, exp)
	if err != nil {
		return LoginResult{}, err
	}
	cookie := auth.SessionCookieValue(s.cfg.SessionSecret, tok.Raw)
	return LoginResult{User: u, Session: sess, SessionRaw: tok.Raw, CookieValue: cookie}, nil
}

func (s *AuthService) ValidateCSRFForSession(sess store.Session, header string) error {
	if header == "" || header != sess.CSRFToken {
		return fmt.Errorf("csrf token mismatch")
	}
	return nil
}

func ParseUserID(id string) (uuid.UUID, error) {
	return uuid.Parse(id)
}