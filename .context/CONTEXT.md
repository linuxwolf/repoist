# Context

* [README.md](../README.md): purpose and usage
* [CONTRIBUTING.md](../CONTRIBUTING.md): setup, checks, and pull requests
* [.github/commits.md](../.github/commits.md): commit and PR title rules, and label categories
* [mise.toml](../mise.toml): tools, environment, and tasks
* [package.json](../package.json): Bun project, dependencies, and scripts
* [.devcontainer/](../.devcontainer/): development container
* [.github/workflows/](../.github/workflows/): CI/CD

## Working Here

* Ask about missing details; don't assume.
* Keep documentation and PR descriptions terse and minimal.
* Update documentation (README, CONTEXT, etc.) alongside code changes when behavior changes warrant it.
* Add tools with `mise use --pin`.
* Expect outside contributors; treat PR code as untrusted in workflows.
* Runtime is Bun: `bun test` with chai assertions and sinon mocks; `chai-as-promised` is preloaded via [bunfig.toml](../bunfig.toml).
* Build output goes in `target/` (gitignored): `mise run build` compiles single binaries there.
