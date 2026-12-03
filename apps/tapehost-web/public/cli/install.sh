#!/usr/bin/env bash
# Install @tapehost/cli globally via npm. Requires Node.js 22+.
# Prod:  curl -fsSL https://testnet.tapehost.com/cli/install.sh | bash
# Pin:   curl -fsSL https://testnet.tapehost.com/cli/install.sh | bash -s -- --version 0.1.0
set -euo pipefail

VERSION="${TAPEHOST_CLI_VERSION:-latest}"

usage() {
	cat <<'EOF'
Install Tapehost CLI (npm global, Node.js 22+).

  curl -fsSL https://testnet.tapehost.com/cli/install.sh | bash
  curl -fsSL https://testnet.tapehost.com/cli/install.sh | bash -s -- --version 0.1.0

Options:
  --version VER   npm package version (default: latest)
  -h, --help      Show this help

Environment:
  TAPEHOST_CLI_VERSION   Same as --version when set
EOF
}

while [[ $# -gt 0 ]]; do
	case "$1" in
		--version)
			VERSION="${2:?--version requires a value}"
			shift 2
			;;
		-h | --help)
			usage
			exit 0
			;;
		*)
			echo "Unknown option: $1" >&2
			usage >&2
			exit 1
			;;
	esac
done

if ! command -v node >/dev/null 2>&1; then
	echo "Node.js 22+ is required. Install from https://nodejs.org or use nvm/fnm." >&2
	exit 1
fi

NODE_MAJOR="$(node -p "Number(process.versions.node.split('.')[0])")"
if [[ "$NODE_MAJOR" -lt 22 ]]; then
	echo "Node.js 22+ is required (found $(node -v))." >&2
	exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
	echo "npm is required (bundled with Node.js)." >&2
	exit 1
fi

echo "Installing @tapehost/cli@${VERSION}…"
npm install -g "@tapehost/cli@${VERSION}"

if command -v tapehost >/dev/null 2>&1; then
	echo ""
	echo "Success. Run: tapehost login"
	tapehost --help | head -n 3 || true
else
	echo ""
	echo "Installed. Ensure your npm global bin is on PATH, then run: tapehost login" >&2
fi