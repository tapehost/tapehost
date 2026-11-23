package deployment

// Status values for the deployment lifecycle.
const (
	StatusQueued     = "queued"
	StatusBuilding   = "building"
	StatusValidating = "validating"
	StatusPublishing = "publishing"
	StatusVerifying  = "verifying"
	StatusReady      = "ready"
	StatusFailed     = "failed"
	StatusCancelled  = "cancelled"
)

// Failure phases distinguish build vs publish failures.
const (
	FailureBuild     = "build"
	FailureValidate  = "validate"
	FailurePublish   = "publish"
	FailureVerify    = "verify"
)

// ActiveStatuses block project deletion while work may be in flight.
var ActiveStatuses = map[string]bool{
	StatusQueued:     true,
	StatusBuilding:   true,
	StatusValidating: true,
	StatusPublishing: true,
	StatusVerifying:  true,
}

func ValidStatus(s string) bool {
	switch s {
	case StatusQueued, StatusBuilding, StatusValidating, StatusPublishing, StatusVerifying, StatusReady, StatusFailed, StatusCancelled:
		return true
	default:
		return false
	}
}