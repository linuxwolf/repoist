#!/usr/bin/env bash
# Runs in the workspace folder each time the container starts
set -euo pipefail

# Tools to make available outside the project too, at the project's versions
GLOBAL_TOOLS=(bat gh)

mise install

for tool in "${GLOBAL_TOOLS[@]}"; do
  version="$(mise current "$tool" 2>/dev/null || true)"
  if [[ -n "$version" ]]; then
    mise use --global --quiet "$tool@$version"
  fi
done
