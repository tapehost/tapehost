package service

import (
	"context"
	"testing"
)

func TestContainerValidation(t *testing.T) {
	s := &SiteManifestService{}
	_, err := s.ByContainer(context.Background(), "not-an-address")
	if err == nil {
		t.Fatal("expected error")
	}
}