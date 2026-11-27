package detect

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// Result describes detected framework and default commands.
type Result struct {
	Framework      string `json:"framework"`
	InstallCommand string `json:"installCommand"`
	BuildCommand   string `json:"buildCommand"`
	OutputDir      string `json:"outputDirectory"`
	NodeVersion    string `json:"nodeVersion,omitempty"`
}

type pkgJSON struct {
	Scripts map[string]string `json:"scripts"`
	Deps    map[string]string `json:"dependencies"`
	DevDeps map[string]string `json:"devDependencies"`
}

// Detect inspects a source tree for static site tooling.
func Detect(sourceRoot string) (Result, error) {
	astro := filepath.Join(sourceRoot, "astro.config.mjs")
	if st, err := os.Stat(astro); err == nil && !st.IsDir() {
		return Result{
			Framework: "astro", InstallCommand: "pnpm install --frozen-lockfile",
			BuildCommand: "pnpm run build", OutputDir: "dist", NodeVersion: "20",
		}, nil
	}
	pkgPath := filepath.Join(sourceRoot, "package.json")
	data, err := os.ReadFile(pkgPath)
	if err != nil {
		if _, err2 := os.Stat(filepath.Join(sourceRoot, "index.html")); err2 == nil {
			return Result{Framework: "static", InstallCommand: "", BuildCommand: "", OutputDir: "."}, nil
		}
		return Result{}, fmt.Errorf("no package.json or index.html")
	}
	var pkg pkgJSON
	if err := json.Unmarshal(data, &pkg); err != nil {
		return Result{}, err
	}
	all := mergeDeps(pkg.Deps, pkg.DevDeps)
	if pkg.Scripts["build"] == "" {
		return Result{}, fmt.Errorf("package.json missing scripts.build")
	}
	install := "pnpm install --frozen-lockfile"
	if _, err := os.Stat(filepath.Join(sourceRoot, "package-lock.json")); err == nil {
		install = "npm ci"
	} else if _, err := os.Stat(filepath.Join(sourceRoot, "yarn.lock")); err == nil {
		install = "yarn install --frozen-lockfile"
	}
	build := buildRunForInstall(install)
	outDir := "dist"
	if has(all, "astro") {
		return Result{Framework: "astro", InstallCommand: install, BuildCommand: build, OutputDir: outDir, NodeVersion: "20"}, nil
	}
	if has(all, "vite") {
		framework := "vite"
		if has(all, "react") {
			framework = "react-vite"
		} else if has(all, "vue") {
			framework = "vue-vite"
		}
		return Result{Framework: framework, InstallCommand: install, BuildCommand: build, OutputDir: outDir, NodeVersion: "20"}, nil
	}
	return Result{Framework: "node-static", InstallCommand: install, BuildCommand: build, OutputDir: outDir, NodeVersion: "20"}, nil
}

func mergeDeps(a, b map[string]string) map[string]string {
	out := map[string]string{}
	for k, v := range a {
		out[k] = v
	}
	for k, v := range b {
		out[k] = v
	}
	return out
}

func has(deps map[string]string, name string) bool {
	for k := range deps {
		if strings.EqualFold(k, name) {
			return true
		}
	}
	return false
}

// DetectWithFallback runs Detect. If detection fails but userBuild is set (monorepo root, custom pipeline),
// returns a minimal result so MergeUser can apply explicit install/build/output from the control plane.
func DetectWithFallback(sourceRoot, userBuild, userOutput string) (Result, error) {
	res, err := Detect(sourceRoot)
	if err == nil {
		return res, nil
	}
	if strings.TrimSpace(userBuild) == "" {
		return Result{}, err
	}
	out := "dist"
	if strings.TrimSpace(userOutput) != "" {
		out = userOutput
	}
	install := defaultInstallCmd(sourceRoot)
	return Result{
		Framework:      "configured",
		InstallCommand: install,
		OutputDir:      out,
		NodeVersion:    "20",
	}, nil
}

// buildRunForInstall runs scripts.build via the package manager so node_modules/.bin is on PATH.
func buildRunForInstall(install string) string {
	switch {
	case strings.HasPrefix(install, "npm "):
		return "npm run build"
	case strings.HasPrefix(install, "yarn "):
		return "yarn run build"
	default:
		return "pnpm run build"
	}
}

func defaultInstallCmd(sourceRoot string) string {
	if _, err := os.Stat(filepath.Join(sourceRoot, "package-lock.json")); err == nil {
		return "npm ci"
	}
	if _, err := os.Stat(filepath.Join(sourceRoot, "yarn.lock")); err == nil {
		return "yarn install --frozen-lockfile"
	}
	return "pnpm install --frozen-lockfile"
}

// MergeUser overrides detection with explicit user configuration.
func MergeUser(detected Result, install, build, output, node string) Result {
	if install != "" {
		detected.InstallCommand = install
	}
	if build != "" {
		detected.BuildCommand = build
	}
	if output != "" {
		detected.OutputDir = output
	}
	if node != "" {
		detected.NodeVersion = node
	}
	return detected
}