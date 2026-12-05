package deploylog

import (
	"fmt"
	"log"
	"strings"
	"time"
)

// Stage names appear in every line so operators can filter Cloud Logging.
type Stage string

const (
	StageQueued      Stage = "queued"
	StageDispatch    Stage = "dispatch"
	StageClone       Stage = "clone"
	StageBuild       Stage = "build"
	StageSign        Stage = "sign"
	StageGasEstimate Stage = "gas-estimate"
	StagePublish     Stage = "publish"
	StageComplete    Stage = "complete"
)

const defaultHeartbeat = 15 * time.Second

// JobLogger writes user-facing progress to deployment logs and Cloud Run stderr.
type JobLogger struct {
	DeploymentID string
	Post         func(line string)
}

func (j *JobLogger) emit(line string) {
	log.Printf("job %s: %s", j.DeploymentID, line)
	if j.Post != nil {
		j.Post(line)
	}
}

func formatLine(stage Stage, message string) string {
	return fmt.Sprintf("[stage=%s] %s", stage, message)
}

// Progress logs what is happening right now in plain language.
func (j *JobLogger) Progress(stage Stage, message string) {
	j.emit(formatLine(stage, message))
}

// Fail logs a short summary for users plus full technical detail for developers.
func (j *JobLogger) Fail(stage Stage, userSummary string, err error, techContext string) {
	parts := []string{
		formatLine(stage, userSummary),
		fmt.Sprintf("technical_error=%q", err.Error()),
	}
	if strings.TrimSpace(techContext) != "" {
		parts = append(parts, "context="+techContext)
	}
	j.emit(strings.Join(parts, " | "))
}

// RunWithHeartbeats runs work and emits Progress heartbeats on interval until work returns.
func RunWithHeartbeats(
	j *JobLogger,
	stage Stage,
	startMessage string,
	heartbeat func(elapsed time.Duration) string,
	interval time.Duration,
	work func() error,
) error {
	if j == nil {
		return work()
	}
	if interval <= 0 {
		interval = defaultHeartbeat
	}
	j.Progress(stage, startMessage)
	done := make(chan struct{})
	defer close(done)
	start := time.Now()
	go func() {
		ticker := time.NewTicker(interval)
		defer ticker.Stop()
		for {
			select {
			case <-done:
				return
			case <-ticker.C:
				if heartbeat != nil {
					j.Progress(stage, heartbeat(time.Since(start)))
				}
			}
		}
	}()
	return work()
}

func ElapsedUser(d time.Duration) string {
	secs := int(d.Round(time.Second) / time.Second)
	if secs < 60 {
		return fmt.Sprintf("%d seconds", secs)
	}
	return fmt.Sprintf("%d minutes %d seconds", secs/60, secs%60)
}