package foundry

import "testing"

func TestParseReceiptSuccessful(t *testing.T) {
	ok, err := ParseReceiptSuccessful(
		"Warning: Failed to load /tmp/.env: invalid syntax\n" + "true",
	)
	if err != nil || !ok {
		t.Fatalf("got ok=%v err=%v", ok, err)
	}
	ok, err = ParseReceiptSuccessful("Warning: x\n1")
	if err != nil || !ok {
		t.Fatalf("uint status: ok=%v err=%v", ok, err)
	}
	ok, err = ParseReceiptSuccessful("0")
	if err != nil || ok {
		t.Fatalf("zero status: ok=%v err=%v", ok, err)
	}
}