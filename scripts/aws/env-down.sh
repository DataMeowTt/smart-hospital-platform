#!/usr/bin/env bash
# Chụp snapshot DB rồi gỡ toàn bộ môi trường. Lớp bootstrap (state, ECR, file binary,
# mật khẩu, ngân sách) được giữ lại.
#
#   scripts/aws/env-down.sh [--no-snapshot] [--keep <n>]
#
#   --no-snapshot  không chụp snapshot (bỏ dữ liệu của buổi này)
#   --keep <n>     số snapshot giữ lại, mặc định 2

source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
require aws terraform

TAKE_SNAPSHOT=true
KEEP=2
while [[ $# -gt 0 ]]; do
  case "$1" in
    --no-snapshot) TAKE_SNAPSHOT=false ;;
    --keep) KEEP="$2"; shift ;;
    *) die "tham số không hợp lệ: $1" ;;
  esac
  shift
done

START="$(date +%s)"
tf_init

if [[ "$TAKE_SNAPSHOT" == true ]] && aws rds describe-db-instances --db-instance-identifier "${NAME}" >/dev/null 2>&1; then
  SNAPSHOT="${SNAPSHOT_PREFIX}$(date -u +%Y%m%d-%H%M%S)"
  log "Chụp snapshot ${SNAPSHOT} (khoảng 5 phút)"
  aws rds create-db-snapshot --db-instance-identifier "${NAME}" --db-snapshot-identifier "${SNAPSHOT}" >/dev/null
  aws rds wait db-snapshot-available --db-snapshot-identifier "${SNAPSHOT}"
fi

log "Terraform destroy (khoảng 15-20 phút: gỡ CloudFront lâu nhất)"
terraform -chdir="${TF_DIR}" destroy -input=false -auto-approve \
  -var "project=${PROJECT}" -var "env=${ENV_NAME}" -var "region=${AWS_REGION}"

log "Giữ ${KEEP} snapshot mới nhất"
aws rds describe-db-snapshots --snapshot-type manual \
  --query "reverse(sort_by(DBSnapshots[?starts_with(DBSnapshotIdentifier, '${SNAPSHOT_PREFIX}')], &SnapshotCreateTime))[${KEEP}:].DBSnapshotIdentifier" \
  --output text | tr '\t' '\n' | while read -r old; do
  [[ -z "$old" || "$old" == "None" ]] && continue
  echo "Xóa snapshot cũ: ${old}"
  aws rds delete-db-snapshot --db-snapshot-identifier "$old" >/dev/null
done

log "Kiểm tra tài nguyên còn sót (tag Env=${ENV_NAME})"
# API này còn liệt kê tài nguyên vừa xóa trong một thời gian ngắn, nên chỉ in ra để xem
LEFT="$(aws resourcegroupstaggingapi get-resources --tag-filters "Key=Project,Values=${PROJECT}" "Key=Env,Values=${ENV_NAME}" \
  --query 'ResourceTagMappingList[].ResourceARN' --output text | tr '\t' '\n' | grep -v ':snapshot:' || true)"
if [[ -n "$LEFT" ]]; then
  echo "Còn liệt kê (có thể là tài nguyên vừa xóa, kiểm tra lại sau vài phút):"
  echo "$LEFT"
else
  echo "Không còn tài nguyên nào."
fi

log "Đã gỡ môi trường sau $(elapsed "$START")"
