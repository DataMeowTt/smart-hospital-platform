#!/usr/bin/env bash
# Build 3 ứng dụng web với URL API của môi trường đang bật, đưa lên S3 và xóa cache CloudFront.
#
#   scripts/aws/deploy-frontends.sh
#
# Cần đã chạy `npm ci` ở thư mục gốc. URL API được gán lúc build nên phải build lại mỗi lần
# dựng môi trường (domain CloudFront đổi sau mỗi lần dựng).

source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
require aws terraform node npx

tf_init
API_URL="$(tf_output api_url)"
BUCKET="$(tf_output web_bucket)"
PROJECT_ID="$(node -p "require('${ROOT}/scripts/demo/snapshot.json').project.id")"

# Không dùng Google login và reCAPTCHA trên môi trường demo
export MEDPLUM_BASE_URL="${API_URL}"
export MEDPLUM_CLIENT_ID=""
export GOOGLE_CLIENT_ID=""
export RECAPTCHA_SITE_KEY=""
export MEDPLUM_GIT_SHORTHASH="$(git -C "${ROOT}" rev-parse --short HEAD)"

log "Build các package dùng chung"
# Chỉ build phụ thuộc qua turbo; bản thân 3 app build trực tiếp bên dưới để biến môi trường
# (MEDPLUM_PROJECT_ID...) không bị turbo lọc hoặc lấy nhầm bản build trong cache.
(cd "${ROOT}" && npx turbo run build \
  --filter='@medplum/app^...' --filter='foomedical^...' --filter='medplum-provider^...')

build_app() {
  local dir="$1" target="$2"
  log "Build ${dir} -> s3://${BUCKET}/${target}/"
  (cd "${ROOT}/${dir}" && npm run build)
  # File có hash trong tên: cache lâu. index.html: luôn lấy bản mới.
  aws s3 sync "${ROOT}/${dir}/dist/" "s3://${BUCKET}/${target}/" --delete \
    --exclude index.html --cache-control "public,max-age=31536000,immutable" >/dev/null
  aws s3 cp "${ROOT}/${dir}/dist/index.html" "s3://${BUCKET}/${target}/index.html" \
    --cache-control "no-cache" >/dev/null
}

MEDPLUM_REGISTER_ENABLED=false build_app packages/app admin
MEDPLUM_PROJECT_ID="${PROJECT_ID}" build_app apps/patient patient
MEDPLUM_REGISTER_ENABLED=false build_app apps/doctor doctor

log "Xóa cache CloudFront"
for id in $(terraform -chdir="${TF_DIR}" output -json spa_distribution_ids | node -e \
  'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(Object.values(JSON.parse(s)).join(" ")))'); do
  aws cloudfront create-invalidation --distribution-id "$id" --paths '/*' >/dev/null
done

log "Xong"
echo "Quản trị:  $(tf_output admin_url)"
echo "Bệnh nhân: $(tf_output patient_url)"
echo "Bác sĩ:    $(tf_output doctor_url)"
