#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
# SPDX-License-Identifier: Apache-2.0
#
# Builds the demo project "My Smart Hospital" on a new machine, in one go:
#   1. the project, its doctors, patients, appointments, chats... from scripts/demo/snapshot.json;
#   2. 300 Synthea patients with 10 years of history, imported into that project;
#   3. the Vietnamese ICD-10 list;
#   4. a primary doctor for each Synthea patient.
# Run it with the database and the API server running (npm run dev in packages/server).
# Each step skips what is already done, so it can be run again after an interruption.
# Requires Java 17+ (Synthea). Env: DEMO_PASSWORD (password of every demo account).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PROJECT_ID="$(node -e "process.stdout.write(require('${ROOT}/scripts/demo/snapshot.json').project.id)")"

echo "== 1/4 Project My Smart Hospital"
(cd "${ROOT}/packages/server" && npx tsx ../../scripts/demo/restore-snapshot.mts)

echo "== 2/4 Synthea patients"
if [[ ! -d "${ROOT}/.synthea/output/fhir" ]]; then
  "${ROOT}/scripts/synthea/generate.sh" 300
fi
(cd "${ROOT}" && node scripts/synthea/import-synthea.mjs --project "${PROJECT_ID}")

echo "== 3/4 ICD-10"
(cd "${ROOT}" && node scripts/terminology/load-icd10-vn.mjs --project "${PROJECT_ID}")

echo "== 4/4 Primary doctors"
(cd "${ROOT}/packages/server" && npx tsx ../../scripts/demo/finalize-synthea.mts)

echo "Done. Project ${PROJECT_ID}; accounts are listed in scripts/demo/README.md"
