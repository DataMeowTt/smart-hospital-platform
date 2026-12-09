#!/usr/bin/env bash
# Nạp dữ liệu demo lên RDS, chỉ cần làm một lần (buổi chạy thử). Sau đó env-down.sh chụp
# snapshot, các lần dựng sau khôi phục từ snapshot nên không phải nạp lại.
#
# Lấy dữ liệu từ PostgreSQL local (docker compose ở thư mục gốc) đã chạy scripts/demo/setup.sh,
# vì nạp 300 bệnh nhân Synthea qua mạng mất nhiều thời gian hơn nhiều so với nạp một bản dump.
#
#   scripts/aws/load-db-dump.sh                  # dump từ container postgres local
#   scripts/aws/load-db-dump.sh --file x.dump    # dùng file dump có sẵn (pg_dump -Fc, PostgreSQL 16)
#
# Các bước: dump -> S3 -> dừng api và worker -> task ECS một lần xóa DB, pg_restore, xóa cache
# Valkey -> bật lại api và worker. Môi trường phải đang bật (env-up.sh).
# Mật khẩu các tài khoản giống trên máy local (xem scripts/demo/README.md).

source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
require aws terraform docker

DUMP_FILE=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --file) DUMP_FILE="$2"; shift ;;
    *) die "tham số không hợp lệ: $1" ;;
  esac
  shift
done

START="$(date +%s)"
tf_init
CLUSTER="$(tf_output ecs_cluster)"
BUCKET="$(data_bucket)"
KEY="db-dumps/medplum-$(date -u +%Y%m%d-%H%M%S).dump"

if [[ -z "$DUMP_FILE" ]]; then
  DUMP_FILE="$(mktemp -t medplum-dump.XXXXXX)"
  TMP_DUMP="$DUMP_FILE"
  trap 'rm -f "$TMP_DUMP"' EXIT
  log "Dump DB local (docker compose, database medplum)"
  (cd "${ROOT}" && docker compose exec -T postgres pg_dump -U medplum -Fc --no-owner --no-acl medplum) >"$DUMP_FILE"
fi
[[ -s "$DUMP_FILE" ]] || die "file dump rỗng: ${DUMP_FILE}"
echo "Kích thước dump: $(du -h "$DUMP_FILE" | cut -f1)"

log "Tải dump lên s3://${BUCKET}/${KEY}"
aws s3 cp "$DUMP_FILE" "s3://${BUCKET}/${KEY}" >/dev/null
DUMP_URL="$(aws s3 presign "s3://${BUCKET}/${KEY}" --expires-in 3600)"

# File đính kèm (Binary) lưu trên đĩa ở local; trên AWS lưu S3 với key "binary/<đường dẫn local>"
if [[ -d "${ROOT}/packages/server/binary" ]]; then
  log "Đồng bộ file đính kèm local lên s3://${BUCKET}/binary/"
  aws s3 sync "${ROOT}/packages/server/binary/" "s3://${BUCKET}/binary/" >/dev/null
fi

API_COUNT="$(aws ecs describe-services --cluster "$CLUSTER" --services api --query 'services[0].desiredCount' --output text)"
WORKER_COUNT="$(aws ecs describe-services --cluster "$CLUSTER" --services worker --query 'services[0].desiredCount' --output text)"
[[ "$API_COUNT" -gt 0 ]] || API_COUNT=2
[[ "$WORKER_COUNT" -gt 0 ]] || WORKER_COUNT=1

log "Dừng api và worker (không ai được dùng DB trong lúc thay)"
# Tạm dừng autoscaling, nếu không nó sẽ bật lại api về số task tối thiểu giữa chừng
SCALABLE=(--service-namespace ecs --scalable-dimension ecs:service:DesiredCount --resource-id "service/${CLUSTER}/api")
set_autoscaling_suspended() {
  aws application-autoscaling register-scalable-target "${SCALABLE[@]}" --suspended-state \
    "DynamicScalingInSuspended=$1,DynamicScalingOutSuspended=$1,ScheduledScalingSuspended=$1"
}
set_autoscaling_suspended true
trap 'set_autoscaling_suspended false; [[ -n "${TMP_DUMP:-}" ]] && rm -f "$TMP_DUMP"' EXIT
aws ecs update-service --cluster "$CLUSTER" --service api --desired-count 0 >/dev/null
aws ecs update-service --cluster "$CLUSTER" --service worker --desired-count 0 >/dev/null
wait_services_stable "$CLUSTER" api worker

log "Chạy task nạp DB"
SUBNETS="$(terraform -chdir="${TF_DIR}" output -json task_subnets | tr -d '[]"\n ')"
SG="$(tf_output task_security_group)"
OVERRIDES="$(printf '{"containerOverrides":[{"name":"db-load","environment":[{"name":"DUMP_URL","value":"%s"}]}]}' "$DUMP_URL")"
TASK_ARN="$(aws ecs run-task --cluster "$CLUSTER" \
  --task-definition "$(tf_output db_load_task_definition)" \
  --launch-type FARGATE \
  --network-configuration "awsvpcConfiguration={subnets=[${SUBNETS}],securityGroups=[${SG}],assignPublicIp=ENABLED}" \
  --overrides "$OVERRIDES" \
  --query 'tasks[0].taskArn' --output text)"
echo "Task: ${TASK_ARN}"
# aws ecs wait tasks-stopped chờ tối đa 10 phút; nạp dump lớn có thể lâu hơn
until aws ecs wait tasks-stopped --cluster "$CLUSTER" --tasks "$TASK_ARN" 2>/dev/null; do
  echo "Vẫn đang nạp..."
done
EXIT_CODE="$(aws ecs describe-tasks --cluster "$CLUSTER" --tasks "$TASK_ARN" \
  --query 'tasks[0].containers[0].exitCode' --output text)"

log "Bật lại api (${API_COUNT}) và worker (${WORKER_COUNT})"
aws ecs update-service --cluster "$CLUSTER" --service api --desired-count "$API_COUNT" >/dev/null
aws ecs update-service --cluster "$CLUSTER" --service worker --desired-count "$WORKER_COUNT" >/dev/null

[[ "$EXIT_CODE" == "0" ]] || die "task nạp DB thất bại (exit ${EXIT_CODE}). Xem log: /ecs/${NAME}/db-load"

wait_services_stable "$CLUSTER" api worker
"${ROOT}/scripts/aws/smoke-test.sh"

log "Đã nạp dữ liệu sau $(elapsed "$START"). Chạy env-down.sh khi xong buổi để lưu lại thành snapshot."
