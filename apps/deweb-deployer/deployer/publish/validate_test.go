package publish

import "testing"

func TestValidateRequestProfileMismatch(t *testing.T) {
	req := PublishRequest{
		Profile:     ProfilePublicTestnet1952,
		ArtifactDir: "/tmp/site",
		Processor:   "0x1",
	}
	if err := validateRequest(&req); err == nil {
		t.Fatal("expected profile mismatch")
	}
}

func TestValidateRequestLocalDefaults(t *testing.T) {
	req := PublishRequest{
		Profile:     ProfileLocalFork,
		ArtifactDir: "/tmp/site",
	}
	if err := validateRequest(&req); err != nil {
		t.Fatal(err)
	}
	if req.ContainerPolicy != ContainerReuseFixedCircuit {
		t.Fatalf("policy %q", req.ContainerPolicy)
	}
}

func TestValidateRequestTestnetPolicy(t *testing.T) {
	req := PublishRequest{
		Profile:     ProfilePublicTestnet1952,
		ArtifactDir: "/tmp/site",
	}
	if err := validateRequest(&req); err != nil {
		t.Fatal(err)
	}
	if req.ContainerPolicy != ContainerNewPerDeployment {
		t.Fatal("expected new per deployment")
	}
}