#!/bin/sh
# Prepares a local install, before the site starts (docker-compose.yml).
set -e

# The key that signs sign-ins, made once and kept in the `secrets` volume
if [ ! -s /secrets/nextauth ]; then
  node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64'))" > /secrets/nextauth
fi

node scripts/ensure-indexes.mjs
if [ "$SAMPLE_DATA" = "true" ]; then node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/load-samples.mjs; fi
