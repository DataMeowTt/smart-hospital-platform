#!/usr/bin/env bash
# Build image server (deploy/spaces/Dockerfile, target "server") và đẩy lên ECR.
# Gắn 2 tag: git SHA và "latest". Chỉ build, không deploy: deploy do scripts/aws/deploy.sh
# (pipeline ci-cd tự gọi sau khi build).
#
#   scripts/aws/build-image.sh
#
# Image build cho linux/amd64. Trên máy Apple Silicon việc này chạy qua giả lập, khá chậm;
# nên để GitHub Actions build (.github/workflows/ci-cd.yml).

source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
require aws docker git

REPO="$(ecr_repository_url)"
SHA="$(git -C "${ROOT}" rev-parse --short HEAD)"

log "Đăng nhập ECR"
aws ecr get-login-password | docker login --username AWS --password-stdin "${REPO%%/*}"

log "Build và đẩy ${REPO}:${SHA}"
docker buildx build \
  --platform linux/amd64 \
  --file "${ROOT}/deploy/spaces/Dockerfile" \
  --target server \
  --build-arg MEDPLUM_BASE_URL=http://localhost:8103/ \
  --build-arg "MEDPLUM_GIT_SHORTHASH=${SHA}" \
  --tag "${REPO}:${SHA}" \
  --tag "${REPO}:latest" \
  --provenance=false \
  --push \
  "${ROOT}"

# Cho các bước sau của GitHub Actions biết tag vừa build
if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
  echo "image_tag=${SHA}" >>"$GITHUB_OUTPUT"
fi

log "Xong: ${REPO}:${SHA}"
