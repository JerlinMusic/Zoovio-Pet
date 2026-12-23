#!/usr/bin/env bash
set -euo pipefail

echo "1) Validating Firestore Security Rules syntax & best practices..."
npm run lint:rules

echo "2) Running local unit, RBAC/ABAC & negative policy spec tests..."
npm test

echo "3) Checking Firebase Emulator Suite prerequisites..."
if ! command -v java >/dev/null 2>&1; then
  echo "NOTICE: Java Runtime (JRE/JDK 21+) is not installed in this container."
  echo "Local Firestore Emulator Suite execution is blocked by environment runtime; execute in CI (.github/workflows/firebase-rules-ci.yml) or on a host with Java 21+:"
  echo "  npx firebase emulators:exec --project zoovio-vet-rules-ci-test --only auth,firestore \"npx tsx --test tests/emulator/firestore.rules.emulator.test.ts\""
  exit 2
fi

npx firebase emulators:exec \
  --project zoovio-vet-rules-ci-test \
  --only auth,firestore \
  "npx tsx --test tests/emulator/firestore.rules.emulator.test.ts"
