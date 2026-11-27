package auth

import "testing"

func TestSessionCookieRoundTrip(t *testing.T) {
	secret := []byte("01234567890123456789012345678901")
	tok, err := NewSessionToken()
	if err != nil {
		t.Fatal(err)
	}
	cookie := SessionCookieValue(secret, tok.Raw)
	raw, sig, err := ParseSessionCookie(cookie)
	if err != nil {
		t.Fatal(err)
	}
	if !VerifySessionSignature(secret, raw, sig) {
		t.Fatal("signature invalid")
	}
}