# Contributing

## Development

Open in the Dev Container, which trusts and installs the [mise](https://mise.jdx.dev/) tools on start, or set up locally:

```sh
mise trust
mise install
```

Then, in either:

```sh
mise exec -- lefthook install
mise run check
mise run test
```

The pre-push hook, run by [lefthook](https://lefthook.dev/), runs `check` and `test`.

## Pull Requests

* Title pull requests per [.github/commits.md](.github/commits.md).
* Keep pull request descriptions terse and minimal.
