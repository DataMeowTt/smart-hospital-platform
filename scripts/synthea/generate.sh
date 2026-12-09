#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
# SPDX-License-Identifier: Apache-2.0
#
# Generates synthetic patient records with Synthea (https://github.com/synthetichealth/synthea),
# as FHIR R4 transaction bundles, for the demo environment. No real person's data is involved.
#
# Usage: scripts/synthea/generate.sh [population] [seed]
#   population  number of living patients to generate (default 300)
#   seed        random seed, so the same command always gives the same records (default 20261209)
# Output: .synthea/output/fhir/*.json (git-ignored). Requires Java 17+.
set -euo pipefail

POPULATION="${1:-300}"
SEED="${2:-20261209}"
SYNTHEA_VERSION="v3.3.0"
SYNTHEA_SHA256="8ba04f7d73abadd5a377e41edf24c5c83935a1cb07c6d982cd5db731ef1cf445"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
CACHE="${ROOT}/.synthea"
JAR="${CACHE}/synthea-${SYNTHEA_VERSION}.jar"
OUTPUT="${CACHE}/output"

mkdir -p "${CACHE}"
if [[ ! -f "${JAR}" ]]; then
  echo "Downloading Synthea ${SYNTHEA_VERSION}..."
  curl -fSL -o "${JAR}.part" \
    "https://github.com/synthetichealth/synthea/releases/download/${SYNTHEA_VERSION}/synthea-with-dependencies.jar"
  mv "${JAR}.part" "${JAR}"
fi
# macOS's sha256sum has no --quiet: fall back to shasum, which fails too if the file is wrong
echo "${SYNTHEA_SHA256}  ${JAR}" | sha256sum --check --quiet 2>/dev/null ||
  echo "${SYNTHEA_SHA256}  ${JAR}" | shasum -a 256 --check --quiet

# Start from an empty output folder so an import never mixes two runs
rm -rf "${OUTPUT}"

# - 10 years of history: visits, conditions, labs, vital signs, procedures, immunizations, prescriptions
# - Billing resources (Claim, ExplanationOfBenefit) follow US insurance rules and are left out
# - Living patients only, since the demo is about current care
java -Xmx2g -jar "${JAR}" \
  -p "${POPULATION}" -s "${SEED}" -cs "${SEED}" \
  --exporter.baseDirectory "${OUTPUT}" \
  --exporter.years_of_history 10 \
  --exporter.fhir.transaction_bundle true \
  --exporter.fhir.use_us_core_ig false \
  --exporter.fhir.excluded_resources Claim,ExplanationOfBenefit,Provenance \
  --generate.only_alive_patients true \
  --generate.append_numbers_to_person_names false

echo "Generated $(find "${OUTPUT}/fhir" -name '*.json' | wc -l) bundles in ${OUTPUT}/fhir"
