package service

import (
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestGitHubStateRoundTrip(t *testing.T) {
	uid := uuid.New()
	s := NewGitHubService(nil, nil, nil, nil, "app", []byte("state-secret-32-bytes-minimum!!"), "", "public-testnet-1952", 1952)
	st, err := s.signState(uid, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if err := s.verifyState(st, uid); err != nil {
		t.Fatal(err)
	}
	if err := s.verifyState(st, uuid.New()); err == nil {
		t.Fatal("expected mismatch")
	}
	got, err := s.userIDFromState(st)
	if err != nil {
		t.Fatal(err)
	}
	if got != uid {
		t.Fatalf("user id %v want %v", got, uid)
	}
}