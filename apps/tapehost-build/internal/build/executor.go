package build

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"tapeout/apps/tapehost-build/internal/limits"
)

// LogLine is one line of build output.
type LogLine struct {
	Level   string
	Message string
}

// Executor runs install + build commands in isolation.
type Executor interface {
	Run(ctx context.Context, workspace string, installCmd, buildCmd string, log func(LogLine)) error
}

// Options tune sandbox resource limits.
type Options struct {
	Timeout     time.Duration
	MemoryMB    int
	CPUs        float64
	PidsLimit   int
	DockerImage string
}

// LocalExecutor runs commands in workspace (tests / plain HTML only).
type LocalExecutor struct {
	AllowNode bool
	Opts      Options
}

func (e *LocalExecutor) Run(ctx context.Context, workspace, installCmd, buildCmd string, log func(LogLine)) error {
	if installCmd != "" {
		if !e.AllowNode {
			return fmt.Errorf("local executor: install not allowed")
		}
		if err := runShell(ctx, workspace, installCmd, log); err != nil {
			return err
		}
	}
	if buildCmd == "" {
		return nil
	}
	if !e.AllowNode && buildCmd != "" {
		return fmt.Errorf("local executor: build not allowed")
	}
	return runShell(ctx, workspace, buildCmd, log)
}

// DockerExecutor runs install/build inside a container with limits.
type DockerExecutor struct {
	Opts Options
}

func (d *DockerExecutor) Run(ctx context.Context, workspace, installCmd, buildCmd string, log func(LogLine)) error {
	if d.Opts.DockerImage == "" {
		return fmt.Errorf("docker image not configured")
	}
	script := buildScript(installCmd, buildCmd)
	if err := os.WriteFile(filepath.Join(workspace, ".tapehost-build.sh"), []byte(script), 0o700); err != nil {
		return err
	}
	timeout := d.Opts.Timeout
	if timeout == 0 {
		timeout = limits.DefaultBuildTimeoutSec * time.Second
	}
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	args := []string{
		"run", "--rm",
		"--network", "bridge",
		"--memory", fmt.Sprintf("%dm", d.Opts.MemoryMB),
		"--cpus", fmt.Sprintf("%.2f", d.Opts.CPUs),
		"--pids-limit", fmt.Sprintf("%d", d.Opts.PidsLimit),
		"--user", "1000:1000",
		"--cap-drop", "ALL",
		"--security-opt", "no-new-privileges",
		"-v", workspace + ":/work:rw",
		"-w", "/work",
		d.Opts.DockerImage,
		"/bin/sh", ".tapehost-build.sh",
	}
	cmd := exec.CommandContext(ctx, "docker", args...)
	cmd.Dir = workspace
	var combined bytes.Buffer
	cmd.Stdout = &combined
	cmd.Stderr = &combined
	err := cmd.Run()
	for _, line := range strings.Split(combined.String(), "\n") {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		log(LogLine{Level: "info", Message: line})
	}
	if err != nil {
		return fmt.Errorf("docker build: %w", err)
	}
	return nil
}

func runShell(ctx context.Context, dir, command string, log func(LogLine)) error {
	cmd := exec.CommandContext(ctx, "/bin/sh", "-c", command)
	cmd.Dir = dir
	// Inherit the host PATH so Homebrew/nvm/fnm Node installs work on local executor (e.g. /opt/homebrew/bin).
	cmd.Env = shellEnv()
	var combined bytes.Buffer
	cmd.Stdout = io.MultiWriter(&combined, &logWriter{log, "info"})
	cmd.Stderr = io.MultiWriter(&combined, &logWriter{log, "warn"})
	return cmd.Run()
}

type logWriter struct {
	log   func(LogLine)
	level string
}

func (w *logWriter) Write(p []byte) (int, error) {
	msg := strings.TrimSpace(string(p))
	if msg != "" {
		w.log(LogLine{Level: w.level, Message: msg})
	}
	return len(p), nil
}

func shellEnv() []string {
	env := os.Environ()
	for _, e := range env {
		if strings.HasPrefix(e, "CI=") {
			return env
		}
	}
	return append(env, "CI=true")
}

func buildScript(install, build string) string {
	var b strings.Builder
	b.WriteString("#!/bin/sh\nset -eu\n")
	if install != "" {
		b.WriteString(install)
		b.WriteString("\n")
	}
	if build != "" {
		b.WriteString(build)
		b.WriteString("\n")
	}
	return b.String()
}