# Observability cho Smart Hospital

Stack này theo dõi khả năng truy cập của Admin, Patient, Doctor và API Medplum. Nó tách lỗi API khỏi trạng thái kết nối PostgreSQL và Valkey. Với AI Spaces, dashboard đo lượt chat streaming qua `$ai`, gồm thời gian chờ nội dung đầu tiên và kết quả từng lượt.

## Chạy local

Chạy các lệnh từ thư mục gốc của repo. Cần Docker Compose, Node theo `package.json` và Chromium cho Playwright.

```sh
cp deploy/observability/.env.demo.example deploy/observability/.env.demo
```

File `local.env` chứa các cổng và thời gian lưu metrics mặc định. Điền bốn mật khẩu riêng vào `.env.demo`, file được Git bỏ qua. Compose đọc `local.env` trước và `.env.demo` sau. Các cổng trên máy chỉ mở tới loopback, và project Compose `smart-hospital-observability` dùng volume riêng.

```sh
docker compose --project-directory . -p smart-hospital-observability \
  --env-file deploy/observability/local.env \
  --env-file deploy/observability/.env.demo \
  -f deploy/observability/compose.demo.yaml \
  -f deploy/observability/compose.observability.yaml \
  up -d --build --wait
```

| Dịch vụ | Địa chỉ mặc định |
| --- | --- |
| Admin | [localhost:13300/signin](http://localhost:13300/signin) |
| Patient | [localhost:13301/signin](http://localhost:13301/signin) |
| Doctor | [localhost:13302/signin](http://localhost:13302/signin) |
| API | [localhost:18103/healthcheck](http://localhost:18103/healthcheck) |
| Prometheus | [localhost:19090/alerts](http://localhost:19090/alerts) |
| Grafana | [Smart Hospital Observability](http://localhost:13000/d/smart-hospital-observability/smart-hospital-observability) |

Đăng nhập Grafana bằng tài khoản `admin` và giá trị `OBS_GRAFANA_PASSWORD`. Probe định kỳ gửi yêu cầu HTTP từ một container riêng. Kiểm tra bằng Playwright chạy trong bước nghiệm thu hoặc sau mỗi lần deploy.

## Kiểm tra ba trang đăng nhập

```sh
npm ci
npx playwright install chromium
E2E_ADMIN_URL=http://localhost:13300 E2E_PATIENT_URL=http://localhost:13301 E2E_DOCTOR_URL=http://localhost:13302 npm run test:signin --workspace @medplum/e2e
```

Trên PowerShell, đặt lần lượt `$env:E2E_ADMIN_URL`, `$env:E2E_PATIENT_URL` và `$env:E2E_DOCTOR_URL` rồi chạy `npm run test:signin --workspace @medplum/e2e`. Kịch bản mở `/signin`, kiểm tra email, bước mật khẩu và các nút tương ứng bằng địa chỉ email giả lập. Nó không gửi yêu cầu đăng nhập bằng mật khẩu.

## Kiểm tra thành công, lỗi AI và phục hồi

Thêm `compose.acceptance.yaml` khi chạy riêng bộ nghiệm thu. Override gắn trình giả lập vào **stack local có dữ liệu giả lập**, dành cho hai model kiểm thử và khóa giả. Khởi động lại API với override nếu stack đã chạy.

```sh
docker compose --project-directory . -p smart-hospital-observability \
  --env-file deploy/observability/local.env \
  --env-file deploy/observability/.env.demo \
  -f deploy/observability/compose.demo.yaml \
  -f deploy/observability/compose.observability.yaml \
  -f deploy/observability/compose.acceptance.yaml \
  up -d --wait

docker compose --project-directory . -p smart-hospital-observability \
  --env-file deploy/observability/local.env \
  --env-file deploy/observability/.env.demo \
  -f deploy/observability/compose.demo.yaml \
  -f deploy/observability/compose.observability.yaml \
  -f deploy/observability/compose.acceptance.yaml \
  exec -T api node /workspace/observability-verify-ai.mjs
```

Script tạo project giả lập riêng, gọi đúng route `$ai` và kiểm tra ca thành công cùng ca 429. Cả hai phản hồi HTTP 200 vì lỗi của nhà cung cấp được gửi bên trong SSE. Chờ một chu kỳ xuất metrics của Medplum, khoảng 60 giây, sau đó kiểm tra hai kết quả `success` và `rate_limited` trên Grafana. Muốn kiểm tra p95 của AI trên cửa sổ ngắn, chạy script thêm một lần sau chu kỳ xuất metrics để histogram có đủ mẫu.

Dùng cùng lệnh Compose và thay phần `exec` bằng `stop patient`. Sau các lần probe liên tiếp, `SmartHospitalEndpointDown` phải hiện `firing` cho `service="patient"`. Chạy lại với `start patient`, kiểm tra probe Patient về `1` và alert hết firing. `SmartHospitalDependencyNotReady` báo riêng khi API còn trả lời nhưng cờ PostgreSQL hay Valkey trong JSON trả `false`. Nếu probe không được Prometheus scrape, `SmartHospitalProbeUnavailable` sẽ báo.

## Metrics và quyền truy cập

| Tín hiệu | Metric và nhãn chính |
| --- | --- |
| Cổng phản hồi HTTP | `smart_hospital_probe_up{service}` và `smart_hospital_probe_duration_seconds{service}` |
| Sẵn sàng của kho dữ liệu | `smart_hospital_dependency_ready{dependency="postgres\|valkey"}` |
| Số yêu cầu, p95, 5xx của API | `http_server_request_duration_seconds` dạng native histogram, với nhãn `http_response_status_code` |
| Kết quả AI | `medplum_ai_stream_requests_total{outcome}` |
| Thời gian AI đến nội dung đầu tiên | `medplum_ai_stream_first_content_seconds` dạng native histogram, đơn vị giây |

Collector giới hạn tên metric và nhãn trước khi chuyển delta sang cumulative để Prometheus lưu native histogram. Địa chỉ URL của probe và nội dung health response không trở thành nhãn. Stack mẫu chạy API ở mức log `warn` và chỉ xuất metrics. Nếu thu log hoặc trace trên AWS, lọc URL, nội dung truy vấn, trường nhận diện hồ sơ trong log của Medplum và các trường nhạy cảm trước khi gửi ra nơi lưu trữ. Dùng thời gian lưu phù hợp với chi phí và tải thực tế.

## Bàn giao AWS

- **EC2 với Compose.** Dùng `compose.observability.yaml` cùng stack AWS. Đặt `OBS_ADMIN_URL`, `OBS_PATIENT_URL`, `OBS_DOCTOR_URL` và `OBS_API_URL` thành các URL mà probe truy cập được. Cấu hình nguồn dữ liệu bằng `OBS_PROMETHEUS_URL` nếu Grafana dùng Prometheus khác.
- **ECS/Fargate.** Chạy Collector cạnh API hoặc trong mạng riêng. Cấp quyền IAM cho Collector theo backend đã chọn. Giữ tên, đơn vị và nhãn metric, đồng thời gán định danh riêng cho từng replica trước khi chuyển delta sang cumulative để tránh gộp nhầm bộ đếm. [AWS Distro cho ECS](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/application-metrics-prometheus.html)
- **Xác nhận sau deploy.** Đặt `OTLP_METRICS_ENDPOINT` về Collector nội bộ. Cấu hình nơi nhận alert, URL probe, thời gian lưu và quyền truy cập dashboard. Bổ sung đích Patient sau khi app có URL cloud. Chạy lại Playwright cho ba cổng, kiểm tra p95 có số liệu và xác nhận cảnh báo thử nghiệm phát đi rồi phục hồi. [Prometheus và OTLP](https://prometheus.io/docs/guides/opentelemetry/)

## Kết quả nghiệm thu local

Lần chạy ngày 08/12/2026 dùng các container và dữ liệu riêng của project `smart-hospital-observability`.

| Kiểm tra | Kết quả |
| --- | --- |
| Admin, Patient và Doctor | Playwright xác nhận 3/3 form đăng nhập, gồm bước email và bước mật khẩu. |
| Giám sát hạ tầng | Bốn đích HTTP phản hồi. PostgreSQL và Valkey đều báo sẵn sàng. Grafana nạp đủ 10 panel và kết nối Prometheus thành công. |
| Metric API | Prometheus nhận 30 request HTTP 401 do bài kiểm thử tạo, cùng các trạng thái 200, 201 và 204. Truy vấn API p95 trả khoảng 131 ms và tỉ lệ 5xx là 0 trong mẫu đo. |
| Metric AI | Hai lượt thành công và hai lượt lỗi giả lập 429 đều trả HTTP 200 ở lớp SSE. Prometheus ghi đúng hai kết quả cho mỗi loại và hai mẫu thời gian đến nội dung đầu tiên. |
| Cảnh báo | `SmartHospitalEndpointDown` của Patient chuyển sang `firing` lúc 21:38:40, rồi hết firing và probe về 1 lúc 21:38:59 sau khi khởi động lại container. Giờ Việt Nam. |
| Dữ liệu nhạy cảm | Không tìm thấy dấu hiệu giả lập của prompt hoặc khóa kiểm thử trong log API và nhãn Prometheus. |

Các số độ trễ ở trên mô tả lượt kiểm thử local với dữ liệu giả lập. Dùng số đo dưới tải đại diện khi chọn ngưỡng cảnh báo cho môi trường triển khai.
