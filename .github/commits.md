# Commits

Pull requests are squash-merged: the title and description become the commit message. Titles follow [Conventional Commits](https://www.conventionalcommits.org/), with one scope and a message that doesn't start with a capital letter:

```
<type>(<scope>): <message>
```

For breaking changes, add `!` before the colon and a `BREAKING CHANGE: <details>` footer to the PR description:

```
feat(api)!: drop v1 endpoints
```

For reverts, reuse the original scope and message, and add the original PR number:

```
revert(api): add search (#12)
```

## Messages

Keep the message terse and minimal; put more detail in the PR description.

Use the imperative mood:

* Valid: `feat(api): add search`
* Invalid: `feat(api): added search`

For `fix`, describe the issue itself, not necessarily the change:

* `fix(api): empty search returns a 404`

## Types

Most changes are `feat`, `fix`, or `chore`.

| Type | Use for |
| --- | --- |
| `feat` | A feature to ship |
| `fix` | An issue fix to ship |
| `chore` | Housekeeping that doesn't necessarily ship |
| `refactor` | API changes (always breaking) or logic changes (usually not) that don't add a feature or fix an issue |
| `revert` | Reversing a `feat`, `fix`, or `refactor` |

## Scopes

| Scope | Use for |
| --- | --- |
| `deps` | Dependency updates |
| `docs` | Documentation |
| `build` | Builds and CI/CD |
| `release` | Triggering or completing a release |
| `main` | Generic housekeeping changes |
| `<name>` | A significant subsystem or concept, as a lowercase word or hyphenated name |

Releases are driven by [release-please](https://github.com/googleapis/release-please): only `feat`, `fix`, `perf`, and `revert` (and breaking changes) bump versions, and `chore` never does. So keep `(main)`-scoped PRs to `chore` housekeeping; they are ignored by releases.

## Labels

Issues and pull requests are categorized with labels named `<category>: <value>`:

* `type:` says what the change is: `type: feat`, `type: bug` (the defect; the PR is the fix), `type: chore`, or `type: refactor`. Compound values use hyphens.
* `scope:` mirrors the commit scopes above (`scope: deps`, `scope: docs`, `scope: build`, `scope: release`, `scope: main`), plus a label per significant subsystem scope as it appears.
* `status:` triage outcomes (`status: needs-info`, `status: wont-fix`, `status: duplicate`, `status: invalid`).

`good first issue` and `help wanted` are kept unprefixed. The `autorelease:` labels are managed by release-please; don't apply or modify them.
