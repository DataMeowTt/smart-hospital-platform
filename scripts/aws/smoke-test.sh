#!/usr/bin/env bash
# Kiểm tra nhanh sau khi dựng: API trả lời qua CloudFront, PostgreSQL và Valkey sẵn sàng,
# 3 trang web tải được.
#
#   scripts/aws/smoke-test.sh

source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
require terraform curl

tf_init
API_URL="$(tf_output api_url)"
fail=0

check() {
  local label="$1" url="$2" expect="${3:-}"
  local body code
  body="$(curl -sS --max-time 20 -w '\n%{http_code}' "$url" || true)"
  code="${body##*$'\n'}"
  body="${body%$'\n'*}"
  if [[ "$code" == "200" && ( -z "$expect" || "$body" == *"$expect"* ) ]]; then
    echo "OK    ${label} (${url})"
  else
    echo "FAIL  ${label} (${url}) HTTP ${code}: ${body:0:200}"
    fail=1
  fi
}

check "API + PostgreSQL" "${API_URL}healthcheck" '"postgres":true'
check "API + Valkey" "${API_URL}healthcheck" '"redis":true'
check "Trang quản trị" "$(tf_output admin_url)signin" '<div id="root"'
check "Cổng bệnh nhân" "$(tf_output patient_url)signin" '<div id="root"'
check "Ứng dụng bác sĩ" "$(tf_output doctor_url)signin" '<div id="root"'

exit "$fail"
