#!/usr/bin/env bash
set -euo pipefail
pattern="(client[_-]?(id|secret)|igdbclient(id|secret))['\"]?[[:space:]]*[:=][[:space:]]*['\"][A-Za-z0-9_-]{8,}['\"]"
hits=$(grep -RniE "$pattern" --include='*.go' --include='*.html' --include='*.css' --include='*.js' --include='*.ps1' --include='*.json' --exclude-dir=node_modules --exclude='carbon.css' --exclude='package-lock.json' . || true)
if [ -n "$hits" ]; then
  echo "$hits"
  echo "::error::Found potential IGDB key material in source"
  exit 1
fi
echo "secret scan clean"
