# REPOIST

Opinionated repository setup. This tool creates and/or updates the settings for a repository to meet certain standards, consistently.

Given a repository, repoist will:

* Create the repository if it does not exist, with the standard settings (private, main as the default branch, issues and projects enabled, squash-merge only with auto-merge allowed, branch deleted on merge).
* Update the repository's settings if it does exist; visibility changes only with `--apply-visibility`.
* Apply the `default-branch` ruleset if it does not exist, or update it if it does: protected default branch with linear history, signed commits, no force-pushes, squash-only pull-request merges, and the required status checks `tests`, `coding-checks`, and `lint-pr-title`.

Running it again on the same repository is safe: existing settings and rulesets are updated in place, never duplicated.

## USAGE

```sh
repoist [options] [owner/]repo
```

Options:

* `-V, --version`: show the version.
* `-h, --help`: show help.
* `--public` / `--private`: set the repository visibility (mutually exclusive; private is the default at creation).
* `--apply-visibility`: apply the explicitly set visibility; requires `--public` or `--private`. Without it, an existing repository's visibility is not changed.

The repository is resolved against the authenticated user when no owner is given; an owner (user or organization) must be given explicitly otherwise. Authentication comes from the `REPOIST_GITHUB_TOKEN` or `GITHUB_TOKEN` environment variable, falling back to the GitHub CLI's token (`gh auth token`). The token is not validated ahead of time; a bad token surfaces as an API error.

Examples:

```sh
# my-user/my-repo (repository created if missing)
repoist my-repo

# some-org/some-repo
repoist some-org/some-repo
```

## INSTALLING

Download the binary for your platform from [the releases page](https://github.com/linuxwolf/repoist/releases) and put it on your `PATH`:

```sh
# macOS (Apple Silicon)
gh release download --repo linuxwolf/repoist --pattern 'repoist-darwin-arm64'
chmod +x repoist-darwin-arm64
sudo mv repoist-darwin-arm64 /usr/local/bin/repoist
```

Or run from source with [Bun](https://bun.sh):

```sh
git clone https://github.com/linuxwolf/repoist.git
cd repoist
mise install
bun run src/main.ts my-repo
```

## CONTRIBUTING

See [CONTRIBUTING.md](CONTRIBUTING.md) to contribute.