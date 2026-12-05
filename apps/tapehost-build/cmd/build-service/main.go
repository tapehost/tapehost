// build-service — HTTP front for build-runner (Cloud Run, Lambda + RIE, local docker).
package main

import (
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"tapeout/apps/deweb-deployer/deployer"
	"tapeout/apps/deweb-deployer/deployer/publish"
	"tapeout/apps/tapehost-build/internal/job"
	"tapeout/apps/tapehost-build/internal/orchestrate"
	"tapeout/apps/tapehost-build/internal/runnerenv"
)

func main() {
	addr := envOr("TAPEHOST_BUILD_HTTP_ADDR", "")
	if addr == "" {
		addr = ":" + envOr("PORT", "8090")
	}
	self := "http://127.0.0.1" + addr
	if !strings.HasPrefix(addr, ":") {
		self = "http://" + addr
	}
	buildToken := strings.TrimSpace(os.Getenv("TAPEHOST_BUILD_HTTP_TOKEN"))
	orchestrate.StartWorker(self, buildToken)
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"ok":true,"service":"tapehost-build"}`))
	})
	mux.HandleFunc("POST /v1/build", handleBuild)
	mux.HandleFunc("POST /v1/publish-site", handlePublishSite)
	mux.HandleFunc("POST /v1/jobs", handleJobs)
	log.Printf("tapehost-build-service listen %s", addr)
	log.Fatal(http.ListenAndServe(addr, mux))
}

func handleJobs(w http.ResponseWriter, r *http.Request) {
	if token := strings.TrimSpace(os.Getenv("TAPEHOST_BUILD_HTTP_TOKEN")); token != "" {
		if r.Header.Get("Authorization") != "Bearer "+token {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
	}
	body, err := io.ReadAll(io.LimitReader(r.Body, 8<<20))
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	var job orchestrate.JobRequest
	if err := json.Unmarshal(body, &job); err != nil {
		http.Error(w, "invalid job json", http.StatusBadRequest)
		return
	}
	if job.DeploymentID == "" || job.QueueID == "" {
		http.Error(w, "missing queueId or deploymentId", http.StatusBadRequest)
		return
	}
	if err := orchestrate.Enqueue(job); err != nil {
		http.Error(w, err.Error(), http.StatusServiceUnavailable)
		return
	}
	log.Printf(
		"job %s: [stage=queued] Your update is in line — we will start building it shortly.",
		job.DeploymentID,
	)
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusAccepted)
	_ = json.NewEncoder(w).Encode(map[string]any{"accepted": true, "deploymentId": job.DeploymentID})
}

func handleBuild(w http.ResponseWriter, r *http.Request) {
	if token := strings.TrimSpace(os.Getenv("TAPEHOST_BUILD_HTTP_TOKEN")); token != "" {
		if r.Header.Get("Authorization") != "Bearer "+token {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
	}
	body, err := io.ReadAll(io.LimitReader(r.Body, 8<<20))
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	var spec job.Spec
	if err := json.Unmarshal(body, &spec); err != nil {
		http.Error(w, "invalid spec json", http.StatusBadRequest)
		return
	}
	if spec.WorkspaceRoot == "" {
		spec.WorkspaceRoot = envOr("TAPEHOST_BUILD_WORKSPACE_ROOT", "/var/lib/tapehost-build/workspaces")
	}
	if spec.ArtifactRoot == "" {
		spec.ArtifactRoot = envOr("TAPEHOST_BUILD_ARTIFACT_ROOT", "/var/lib/tapehost-build/artifacts")
	}
	if spec.DeploymentID == "" {
		spec.DeploymentID = fmt.Sprintf("http-%d", time.Now().UnixNano())
	}
	for _, p := range []string{spec.WorkspaceRoot, spec.ArtifactRoot} {
		if err := os.MkdirAll(p, 0o750); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
	}

	ctx := r.Context()
	res, err := runnerenv.Run(ctx, spec, func(level, msg string) {
		log.Printf(
			"build %s: [stage=build] %s",
			spec.DeploymentID,
			msg,
		)
		_ = level
	})
	if err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusUnprocessableEntity)
		_ = json.NewEncoder(w).Encode(map[string]string{
			"error":   err.Error(),
			"workDir": filepath.Join(spec.WorkspaceRoot, spec.DeploymentID),
		})
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(res)
}

func handlePublishSite(w http.ResponseWriter, r *http.Request) {
	if token := strings.TrimSpace(os.Getenv("TAPEHOST_BUILD_HTTP_TOKEN")); token != "" {
		if r.Header.Get("Authorization") != "Bearer "+token {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
	}
	body, err := io.ReadAll(io.LimitReader(r.Body, 2<<20))
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	deploymentID := ""
	var peek struct {
		DeploymentID string `json:"deploymentId"`
	}
	_ = json.Unmarshal(body, &peek)
	deploymentID = strings.TrimSpace(peek.DeploymentID)
	if deploymentID == "" {
		deploymentID = "unknown"
	}
	publish.SetExternalLog(func(msg string) {
		log.Printf("publish %s: %s", deploymentID, msg)
	})
	defer publish.SetExternalLog(nil)

	res, err := deployer.PublishSiteFromJSON(body)
	if err != nil {
		log.Printf(
			"publish %s: [stage=publish] technical_error=%q",
			deploymentID,
			err.Error(),
		)
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusUnprocessableEntity)
		_ = json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(res)
}

func envOr(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}