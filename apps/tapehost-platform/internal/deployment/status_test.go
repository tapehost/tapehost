package deployment

import "testing"

func TestValidStatus(t *testing.T) {
	if !ValidStatus(StatusQueued) || !ValidStatus(StatusReady) {
		t.Fatal("expected valid")
	}
	if ValidStatus("bogus") {
		t.Fatal("expected invalid")
	}
}