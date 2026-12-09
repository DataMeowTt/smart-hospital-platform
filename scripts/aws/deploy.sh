#!/usr/bin/env bash
# Deploy thay đổi mới lên môi trường ĐANG BẬT. Môi trường đang tắt thì không làm gì
# (lần env-up sau tự dùng image "latest" và code mới nhất).
#
#   scripts/aws/deploy.sh [--image-tag <tag>] [--infra] [--web]
#
#   --image-tag <tag>  chạy image này cho api và worker (rolling update, tự rollback nếu lỗi)
#   --infra            infra/env có thay đổi: terraform apply
#   --web              ứng dụng web có thay đổi: build lại và đưa lên S3/CloudFront
#
# Pipeline .github/workflows/ci-cd.yml gọi script này với các cờ tương ứng phần code đã đổi.

source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
require aws terraform

IMAGE_TAG=""
INFRA=false
WEB=false
while [[ $# -gt 0 ]]; do
  case "$1" in
    --image-tag) IMAGE_TAG="$2"; shift ;;
    --infra) INFRA=true ;;
    --web) WEB=true ;;
    *) die "tham số không hợp lệ: $1" ;;
  esac
  shift
done

if ! aws ecs describe-clusters --clusters "${NAME}" --query 'clusters[?status==`ACTIVE`].clusterName' --output text | grep -q .; then
  log "Môi trường ${NAME} đang tắt: không có gì để deploy"
  echo "Image và code mới sẽ được dùng ở lần env-up tiếp theo."
  exit 0
fi

START="$(date +%s)"
tf_init

if [[ -n "$IMAGE_TAG" || "$INFRA" == true ]]; then
  # Giữ nguyên những gì đang chạy, chỉ thay phần có thay đổi
  CURRENT_TAG="$(tf_output image_tag)"
  MULTI_AZ="$(tf_output db_multi_az)"
  TAG="${IMAGE_TAG:-$CURRENT_TAG}"

  log "Terraform apply (image ${TAG}, multi-AZ ${MULTI_AZ})"
  terraform -chdir="${TF_DIR}" apply -input=false -auto-approve \
    -var "project=${PROJECT}" -var "env=${ENV_NAME}" -var "region=${AWS_REGION}" \
    -var "image_tag=${TAG}" -var "db_multi_az=${MULTI_AZ}"

  log "Chờ api và worker ổn định (rolling update; lỗi thì ECS tự rollback)"
  wait_services_stable "${NAME}" api worker

  # Circuit breaker rollback xong thì service vẫn "ổn định", nhưng là bản cũ: kiểm tra lại
  for service in api worker; do
    running="$(aws ecs describe-services --cluster "${NAME}" --services "$service" \
      --query 'services[0].deployments[?status==`PRIMARY`].taskDefinition' --output text)"
    image="$(aws ecs describe-task-definition --task-definition "$running" \
      --query 'taskDefinition.containerDefinitions[0].image' --output text)"
    [[ "$image" == *":${TAG}" ]] || die "${service} đang chạy ${image}, không phải :${TAG}. Bản mới lỗi và ECS đã rollback; xem log /ecs/${NAME}/${service}"
  done
fi

if [[ "$WEB" == true ]]; then
  "${ROOT}/scripts/aws/deploy-frontends.sh"
fi

"${ROOT}/scripts/aws/smoke-test.sh"
log "Deploy xong sau $(elapsed "$START")"
