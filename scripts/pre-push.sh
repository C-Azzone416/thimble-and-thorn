#!/bin/sh
set -eu
npm run typecheck
npm test
npm run build
npm audit --audit-level=high
