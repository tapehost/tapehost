package ops

import "sync/atomic"

// Counters are lightweight operational metrics (no external dependency).
type Counters struct {
	HTTPRequests   atomic.Uint64
	BuildFailures  atomic.Uint64
	PublishFailures atomic.Uint64
}

var Default Counters

func (c *Counters) Snapshot() map[string]uint64 {
	return map[string]uint64{
		"http_requests":    c.HTTPRequests.Load(),
		"build_failures":   c.BuildFailures.Load(),
		"publish_failures": c.PublishFailures.Load(),
	}
}