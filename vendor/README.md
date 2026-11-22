# Vendor dependencies

Git submodule (clone with `git submodule update --init --recursive`):

| Path | Remote |
|------|--------|
| `vendor/TapeKit/` | `https://github.com/TapeOutProtocol/TapeKit` |

Add Foundry to your shell PATH:

```bash
export PATH="$PATH:$HOME/.foundry/bin"
```

Site publishing is implemented in Go: `apps/deweb-deployer/deployer/publish.go` (`deweb-publish-local` / `publish-local`).