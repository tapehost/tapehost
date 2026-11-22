package publish

import "testing"

func TestParseFileInfoFromCast(t *testing.T) {
	out := "123\n\"text/html; charset=utf-8\"\n\"0xabc\"\n1\n123\n"
	sha, size, ok := ParseFileInfoFromCast(out, 3, 1)
	if !ok || size != 123 || sha != "0xabc" {
		t.Fatalf("parse failed ok=%v sha=%q size=%d", ok, sha, size)
	}
}

func TestVerifyFileOnChain(t *testing.T) {
	localSHA := "deadbeef"
	out := "10\n\"text/plain\"\n\"0xdeadbeef\"\n1\n10\n"
	if !VerifyFileOnChain(localSHA, 10, out, 3, 1) {
		t.Fatal("expected match")
	}
	if VerifyFileOnChain(localSHA, 9, out, 3, 1) {
		t.Fatal("size mismatch should fail")
	}
}