#!/usr/bin/env bash
# Dựng toàn bộ môi trường, deploy 3 ứng dụng web và kiểm tra nhanh.
# DB được khôi phục từ snapshot mới nhất của env-down.sh (nếu có).
#
#   scripts/aws/env-up.sh [--multi-az] [--fresh] [--image-tag <tag>]
#
#   --multi-az   bật RDS Multi-AZ (buổi demo, để trình diễn failover)
#   --fresh      bỏ qua snapshot, tạo DB trống
#   --image-tag  tag image trên ECR, mặc định "latest"
#
# Thời gian chạy toàn bộ được in ra cuối cùng: đây cũng là số đo RTO (dựng lại từ snapshot).

source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
require aws terraform node curl

MULTI_AZ=false
FRESH=false
IMAGE_TAG=latest
while [[ $# -gt 0 ]]; do
  case "$1" in
    --multi-az) MULTI_AZ=true ;;
    --fresh) FRESH=true ;;
    --image-tag) IMAGE_TAG="$2"; shift ;;
    *) die "tham số không hợp lệ: $1" ;;
  esac
  shift
done

START="$(date +%s)"

log "Kiểm tra image ${PROJECT}/server:${IMAGE_TAG} trên ECR"
aws ecr describe-images --repository-name "${PROJECT}/server" --image-ids "imageTag=${IMAGE_TAG}" >/dev/null 2>&1 \
  || die "chưa có image tag '${IMAGE_TAG}'. Chạy scripts/aws/build-image.sh hoặc chạy tay workflow ci-cd trước."

SNAPSHOT=""
if [[ "$FRESH" == false ]]; then
  SNAPSHOT="$(latest_snapshot)"
fi
if [[ -n "$SNAPSHOT" ]]; then
  echo "Khôi phục DB từ snapshot: ${SNAPSHOT}"
else
  echo "Không dùng snapshot: tạo DB trống (server tự tạo bảng ở lần chạy đầu, mất vài phút)."
fi

TF_VARS=(
  -var "project=${PROJECT}"
  -var "env=${ENV_NAME}"
  -var "region=${AWS_REGION}"
  -var "image_tag=${IMAGE_TAG}"
  -var "db_multi_az=${MULTI_AZ}"
)
[[ -n "$SNAPSHOT" ]] && TF_VARS+=(-var "db_snapshot_identifier=${SNAPSHOT}")

log "Terraform apply (khoảng 20-40 phút: RDS, ElastiCache và CloudFront chậm nhất)"
tf_init
terraform -chdir="${TF_DIR}" apply -input=false -auto-approve "${TF_VARS[@]}"
echo "Hạ tầng xong sau $(elapsed "$START")"

log "Chờ api và worker chạy ổn định"
wait_services_stable "${NAME}" api worker
echo "Service ổn định sau $(elapsed "$START")"

"${ROOT}/scripts/aws/deploy-frontends.sh"
"${ROOT}/scripts/aws/smoke-test.sh"

log "Môi trường đã sẵn sàng sau $(elapsed "$START")"
echo "API:       $(tf_output api_url)"
echo "Quản trị:  $(tf_output admin_url)"
echo "Bệnh nhân: $(tf_output patient_url)"
echo "Bác sĩ:    $(tf_output doctor_url)"
echo "Dashboard: $(tf_output dashboard_url)"
echo
echo "Nhớ chạy scripts/aws/env-down.sh khi dùng xong (môi trường tốn khoảng \$0.22/giờ)."
