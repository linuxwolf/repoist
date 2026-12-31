# shellcheck shell=bash
# Sourced by interactive bash and zsh shells.
#
# If gh has no login or token of its own, borrow the GitHub credential that the
# editor shares with git. It is fetched for each call because it can be short-lived.
gh() {
  local token=""
  if [ "${1:-} ${2:-}" != "auth login" ] && ! command gh auth token >/dev/null 2>&1; then
    token="$(printf 'protocol=https\nhost=github.com\n\n' \
      | GIT_TERMINAL_PROMPT=0 GIT_ASKPASS=true git credential fill 2>/dev/null \
      | sed -n 's/^password=//p')"
  fi

  if [ -n "$token" ]; then
    GH_TOKEN="$token" command gh "$@"
  else
    command gh "$@"
  fi
}
