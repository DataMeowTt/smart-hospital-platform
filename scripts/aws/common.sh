#!/usr/bin/env bash
# Biến và hàm dùng chung cho các script trong scripts/aws/. Được source, không chạy trực tiếp.
# Ghi đè bằng biến môi trường: PROJECT, ENV_NAME, AWS_REGION.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PROJECT="${PROJECT:-smart-hospital}"
ENV_NAME="${ENV_NAME:-demo}"
AWS_REGION="${AWS_REGION:-ap-southeast-1}"
export AWS_REGION AWS_DEFAULT_REGION="${AWS_REGION}"

NAME="${PROJECT}-${ENV_NAME}"
TF_DIR="${ROOT}/infra/env"
SNAPSHOT_PREFIX="${NAME}-"

log() { printf '\n\033[1;34m== %s\033[0m\n' "$*"; }
die() { printf '\033[1;31mLỗi: %s\033[0m\n' "$*" >&2; exit 1; }

require() {
  for cmd in "$@"; do
    command -v "$cmd" >/dev/null 2>&1 || die "thiếu lệnh '$cmd'"
  done
}

account_id() {
  aws sts get-caller-identity --query Account --output text
}

ecr_repository_url() {
  echo "$(account_id).dkr.ecr.${AWS_REGION}.amazonaws.com/${PROJECT}/server"
}

data_bucket() {
  echo "${PROJECT}-data-$(account_id)"
}

tf_init() {
  terraform -chdir="${TF_DIR}" init -input=false -reconfigure \
    -backend-config="bucket=${PROJECT}-tfstate-$(account_id)" \
    -backend-config="key=env/${ENV_NAME}.tfstate" \
    -backend-config="region=${AWS_REGION}" >/dev/null
}

tf_output() {
  terraform -chdir="${TF_DIR}" output -raw "$1"
}

# Snapshot thủ công mới nhất do env-down.sh tạo, hoặc chuỗi rỗng
latest_snapshot() {
  local id
  id="$(aws rds describe-db-snapshots --snapshot-type manual \
    --query "reverse(sort_by(DBSnapshots[?starts_with(DBSnapshotIdentifier, '${SNAPSHOT_PREFIX}') && Status=='available'], &SnapshotCreateTime))[0].DBSnapshotIdentifier" \
    --output text)"
  [[ "$id" == "None" ]] && id=""
  echo "$id"
}

# Đợi các service ECS ổn định. aws ecs wait chỉ chờ 10 phút, nên lặp lại tối đa 3 lần.
wait_services_stable() {
  local cluster="$1"; shift
  for attempt in 1 2 3; do
    if aws ecs wait services-stable --cluster "$cluster" --services "$@"; then
      return 0
    fi
    echo "Chưa ổn định sau lần chờ thứ ${attempt}, chờ tiếp..."
  done
  die "service ECS không ổn định sau 30 phút. Xem log trong CloudWatch: /ecs/${NAME}/"
}

elapsed() {
  local s=$(( $(date +%s) - $1 ))
  printf '%d phút %02d giây' $((s / 60)) $((s % 60))
}
