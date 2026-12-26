#!/bin/sh
set -eu
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
npm run typecheck
npm test
npm run build
npm run test:fit
npm audit --audit-level=high
