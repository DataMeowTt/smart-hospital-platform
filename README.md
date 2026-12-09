# Smart Hospital Platform

Nền tảng số cho phòng khám và bệnh viện: bệnh nhân đặt lịch và theo dõi hồ sơ sức khỏe, bác sĩ quản lý lịch khám và công việc, quản trị viên vận hành dữ liệu. Toàn bộ dữ liệu lâm sàng lưu theo chuẩn **HL7 FHIR R4**.

| Thành phần                      | Dành cho               | Địa chỉ local         |
| ------------------------------- | ---------------------- | --------------------- |
| Cổng bệnh nhân (`apps/patient`) | Bệnh nhân              | http://localhost:3001 |
| Ứng dụng bác sĩ (`apps/doctor`) | Bác sĩ, điều phối viên | http://localhost:3002 |
| Trang quản trị (`packages/app`) | Quản trị viên          | http://localhost:3000 |
| API server (`packages/server`)  | Các ứng dụng trên      | http://localhost:8103 |

## Mục lục

- [Tính năng](#tính-năng)
- [Luồng đặt lịch khám](#luồng-đặt-lịch-khám)
- [Kiến trúc](#kiến-trúc)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Chạy trên máy local](#chạy-trên-máy-local)
- [Cấu hình đặt lịch](#cấu-hình-đặt-lịch)
- [Dữ liệu và quyền riêng tư](#dữ-liệu-và-quyền-riêng-tư)
- [Kiểm thử](#kiểm-thử)
- [Triển khai và giám sát](#triển-khai-và-giám-sát)
- [Giấy phép](#giấy-phép)

## Tính năng

**Bệnh nhân**

- Đăng ký, đăng nhập, quản lý hồ sơ cá nhân.
- Đặt lịch khám theo bác sĩ và dịch vụ, xem giờ trống theo thời gian thực.
- Theo dõi trạng thái lịch hẹn, xem hạn chót bác sĩ xác nhận, hủy lịch.
- Chọn giờ khác khi bác sĩ đề xuất, nhận thông báo và email nhắc lịch.
- Xem kết quả xét nghiệm, đơn thuốc, tiêm chủng, chỉ số sinh tồn, kế hoạch chăm sóc.
- Nhắn tin với đội ngũ điều trị, chọn bác sĩ phụ trách.

**Bác sĩ**

- Lịch làm việc theo dịch vụ, xác nhận hoặc hủy lịch hẹn.
- Thấy rõ lịch nào sắp tự hủy và còn bao lâu, đề xuất tối đa 3 giờ khác kèm lý do.
- Bảng công việc (Task), hồ sơ bệnh nhân, ghi chép lần khám (Encounter).
- Duyệt yêu cầu chọn bác sĩ phụ trách.
- AI Spaces: trợ lý AI đọc dữ liệu bệnh nhân và đề xuất thao tác, bác sĩ duyệt trước khi thực hiện.

**Hệ thống**

- API FHIR R4 đầy đủ: tìm kiếm, phân quyền theo AccessPolicy, lịch sử phiên bản, GraphQL.
- Worker nền trên Redis: tự hủy lịch quá hạn, nhắc lịch, subscription, bot.
- Giao diện tiếng Việt.
- Metrics và dashboard qua OpenTelemetry, Prometheus và Grafana.

## Luồng đặt lịch khám

```mermaid
stateDiagram-v2
    [*] --> ChoXacNhan: Bệnh nhân đặt lịch
    ChoXacNhan: Chờ xác nhận (giữ chỗ)
    ChoXacNhan --> DaDat: Bác sĩ xác nhận
    ChoXacNhan --> DaHuy: Quá 60 phút chưa xác nhận (tự hủy, trả chỗ)
    ChoXacNhan --> DeXuat: Bác sĩ đề xuất giờ khác
    ChoXacNhan --> DaHuy: Bệnh nhân hủy
    DeXuat: Chờ bệnh nhân chọn giờ
    DeXuat --> DaDat: Bệnh nhân chọn một giờ
    DeXuat --> DaHuy: Bệnh nhân từ chối hoặc hết hạn
    DaDat: Đã đặt
    DaDat --> DaDat: Nhắc lịch trước 24 giờ và 2 giờ
    DaDat --> DaHuy: Hủy lịch
    DaHuy: Đã hủy
```

- **Giữ chỗ có thời hạn.** Lịch mới ở trạng thái chờ xác nhận và giữ khung giờ đó. Nếu bác sĩ không xác nhận trong 60 phút (hoặc trước giờ khám, tùy mốc nào đến trước), worker tự hủy lịch, trả khung giờ cho người khác, đóng việc của bác sĩ và báo cho bệnh nhân.
- **Đặt trước tối thiểu.** Không nhận lịch bắt đầu sớm hơn 60 phút kể từ lúc đặt.
- **Đề xuất giờ khác.** Bác sĩ không khám được giờ bệnh nhân chọn có thể đề xuất 1–3 giờ trống kèm lý do. Lịch cũ được hủy, bệnh nhân chọn một giờ và lịch mới được đặt ngay, không cần xác nhận lại. Giờ đề xuất chưa được giữ chỗ: nếu người khác đặt mất, bệnh nhân chọn giờ còn lại.
- **Nhắc lịch.** Lịch đã đặt nhận thông báo trước 24 giờ và 2 giờ, mỗi mốc đúng một lần. Lịch đặt sát giờ chỉ nhận mốc gần nhất.
- Mọi thay đổi do hệ thống thực hiện đều ghi AuditEvent. Thông báo cho bệnh nhân lưu thành Communication, và gửi thêm email khi project bật tính năng `email`.

Mã nguồn: [packages/server/src/booking](packages/server/src/booking), worker tại [packages/server/src/workers/booking.ts](packages/server/src/workers/booking.ts).

## Kiến trúc

```mermaid
flowchart LR
    P[Cổng bệnh nhân<br/>React + Vite] --> API
    D[Ứng dụng bác sĩ<br/>React + Vite] --> API
    A[Trang quản trị] --> API
    API[API server<br/>Express + FHIR R4] --> PG[(PostgreSQL 16)]
    API --> R[(Redis 7)]
    R --> W[Worker nền<br/>BullMQ]
    W --> PG
    API -. OpenTelemetry .-> O[Prometheus / Grafana]
```

- **Frontend:** React 19, Mantine, Vite, TypeScript.
- **Backend:** Node.js, Express, PostgreSQL, Redis, BullMQ.
- **Monorepo:** npm workspaces và Turborepo. Kiểm thử bằng Vitest và Playwright.

API server và worker chạy cùng một tiến trình theo mặc định. Khi cần tách, dùng `npm run dev:no-workers` và `npm run dev:workers` trong `packages/server`.

## Cấu trúc thư mục

```text
apps/
  patient/         Cổng bệnh nhân
  doctor/          Ứng dụng bác sĩ
packages/
  server/          API server và worker nền
    src/booking/        Đặt lịch, tự hủy, đề xuất giờ, nhắc lịch
    src/primarydoctor/  Chọn và duyệt bác sĩ phụ trách
    src/consent/        Đồng ý xử lý dữ liệu (Consent)
    src/fhir/operations/ Thao tác FHIR tùy biến ($find, $confirm, $cancel, AI Spaces...)
  app/             Trang quản trị
  core/            SDK client và tiện ích FHIR dùng chung
  react/           Thư viện component giao diện
  fhirtypes/       Kiểu TypeScript cho tài nguyên FHIR
  e2e/             Kiểm thử end-to-end (Playwright)
deploy/
  spaces/          Docker Compose cho môi trường staging AI Spaces
  observability/   OpenTelemetry Collector, Prometheus, Grafana
scripts/
  booking/         Kiểm tra end-to-end luồng đặt lịch
  synthea/         Sinh và nạp dữ liệu bệnh nhân giả lập
  terminology/     Nạp danh mục ICD-10 tiếng Việt
  spaces/          Cài đặt và kiểm tra AI Spaces
```

## Chạy trên máy local

**Yêu cầu:** Node.js 22.22+ hoặc 24.2+, npm 10+, Docker.

1. Cài dependency:

   ```sh
   npm ci
   ```

2. Khởi động PostgreSQL (cổng 5432) và Redis (cổng 6379):

   ```sh
   docker compose up -d
   ```

   Nếu máy đã có PostgreSQL khác chạy ở cổng 5432 (ví dụ bản cài bằng Homebrew), hãy tắt nó trước, chẳng hạn `brew services stop postgresql@15`. Nếu database chạy ở nơi khác, sửa mục `database` trong `packages/server/medplum.config.json`; test và migration nhận thêm biến môi trường `POSTGRES_HOST`, `POSTGRES_PORT`.

3. Build các package dùng chung (lần đầu, hoặc khi chúng thay đổi):

   ```sh
   npm run build:fast
   ```

4. Chạy API server. Lần chạy đầu tiên sẽ tạo bảng và tài khoản quản trị mặc định `admin@example.com` / `medplum_admin`:

   ```sh
   cd packages/server
   npm run dev
   ```

   Kiểm tra: http://localhost:8103/healthcheck trả về `"postgres":true,"redis":true`.

5. Chạy ứng dụng. Lần đầu, Vite tạo file `.env` từ `.env.defaults`. Sửa `MEDPLUM_BASE_URL=http://localhost:8103/` trong `.env` của từng app, và thêm `MEDPLUM_PROJECT_ID=5a11967b-0147-4f46-b0f0-73fdbd96f1ba` (project "My Smart Hospital", xem [Dữ liệu và quyền riêng tư](#dữ-liệu-và-quyền-riêng-tư)) trong `apps/patient/.env`:

   ```sh
   cd apps/patient && npm run dev   # http://localhost:3001
   cd apps/doctor && npm run dev    # http://localhost:3002
   cd packages/app && npm run dev   # http://localhost:3000
   ```

## Cấu hình đặt lịch

Mỗi project có thể đổi các mốc thời gian bằng `Project.setting` trong trang quản trị:

| Setting                        | Mặc định | Giới hạn | Ý nghĩa                                             |
| ------------------------------ | -------- | -------- | --------------------------------------------------- |
| `bookingConfirmTimeoutMinutes` | 60       | 1–1440   | Số phút bác sĩ có để xác nhận trước khi lịch tự hủy |
| `bookingMinLeadMinutes`        | 60       | 0–10080  | Phải đặt trước giờ khám ít nhất bao nhiêu phút      |

Giá trị ngoài giới hạn hoặc sai kiểu sẽ dùng mặc định. Ứng dụng đọc cấu hình đang áp dụng qua `GET /booking/settings`.

**API đặt lịch** (cần đăng nhập):

| Phương thức | Đường dẫn                           | Ai dùng          | Mô tả                                         |
| ----------- | ----------------------------------- | ---------------- | --------------------------------------------- |
| `POST`      | `/booking`                          | Bệnh nhân        | Đặt lịch, tối đa 3 lịch chờ xác nhận cùng lúc |
| `POST`      | `/booking/:id/cancel`               | Bệnh nhân        | Hủy lịch của mình                             |
| `POST`      | `/fhir/R4/Appointment/:id/$confirm` | Bác sĩ           | Xác nhận lịch                                 |
| `POST`      | `/booking/:id/propose`              | Bác sĩ, quản trị | Đề xuất giờ khác: `{ starts, reason }`        |
| `GET`       | `/booking/proposals`                | Bệnh nhân        | Các đề xuất còn hiệu lực                      |
| `POST`      | `/booking/proposals/:id/accept`     | Bệnh nhân        | Chọn một giờ: `{ start }`                     |
| `POST`      | `/booking/proposals/:id/decline`    | Bệnh nhân        | Từ chối đề xuất                               |
| `GET`       | `/booking/notifications`            | Bệnh nhân        | 20 thông báo mới nhất                         |

## Dữ liệu và quyền riêng tư

Tài liệu chuẩn bị phản biện về nguồn dữ liệu, chuẩn y tế và pháp lý: [docs/DATA_AND_STANDARDS_DEFENSE.md](docs/DATA_AND_STANDARDS_DEFENSE.md).

Dự án không dùng dữ liệu của bệnh nhân thật. Hồ sơ sức khỏe là dữ liệu cá nhân nhạy cảm, nên mọi dữ liệu demo đều là dữ liệu giả lập và được gắn nhãn chuẩn `HTEST` (_test health data_) để luôn phân biệt và xóa được.

**Dữ liệu giả lập quy mô lớn (Synthea).** [Synthea](https://github.com/synthetichealth/synthea) là công cụ mã nguồn mở sinh bệnh nhân giả lập theo chuẩn FHIR R4, mô phỏng diễn tiến bệnh qua nhiều năm.

Dựng lại toàn bộ dữ liệu demo trên máy mới, khi API server đang chạy (cần Java 17+), bằng một lệnh:

```sh
scripts/demo/setup.sh
```

Lệnh này tạo project **"My Smart Hospital"** với đúng dữ liệu của nhóm (13 bác sĩ, 36 bệnh nhân có tài khoản, lịch khám, chat, phiếu hỏi, đơn thuốc) từ `scripts/demo/snapshot.json`, rồi nạp 300 bệnh nhân Synthea, danh mục ICD-10 tiếng Việt và gán bác sĩ chính vào cùng project đó. Chi tiết và danh sách tài khoản: [scripts/demo/README.md](scripts/demo/README.md).

- Script Synthea đăng nhập bằng tài khoản super admin mặc định (`admin@example.com`). Muốn dùng tài khoản khác thì đặt biến `SYNTHEA_EMAIL`/`SYNTHEA_PASSWORD` và `TERMINOLOGY_EMAIL`/`TERMINOLOGY_PASSWORD`.
- Bị ngắt giữa chừng thì chạy lại `setup.sh`: bước nào xong rồi sẽ bỏ qua, bệnh nhân Synthea nạp dở sẽ được nạp lại.
- Kết quả: 300 bệnh nhân Synthea, khoảng 330.000 bản ghi (khoảng 21.000 lượt khám, 198.000 kết quả xét nghiệm và chỉ số, 18.000 đơn thuốc, 11.600 chẩn đoán). Số liệu chênh nhẹ giữa các máy.

Trước khi nạp, script Việt hóa phần nhân khẩu học:

- Bệnh nhân và bác sĩ được đặt tên Việt, địa chỉ ở các tỉnh thành Việt Nam.
- Cơ sở y tế đổi tên thành "Cơ sở y tế giả lập số N".
- Bỏ định danh kiểu Mỹ (SSN, bằng lái, hộ chiếu), số điện thoại và email.

Nội dung lâm sàng giữ nguyên: lượt khám, chẩn đoán, xét nghiệm, đơn thuốc, tiêm chủng, mã hóa theo SNOMED CT, LOINC, RxNorm và CVX. Cùng tham số (seed) thì luôn sinh ra cùng một bộ dữ liệu. Chạy lại script nạp sẽ bỏ qua các bệnh nhân đã có.

**Đồng ý xử lý dữ liệu (Consent).** Khi đăng ký, bệnh nhân chọn riêng từng mục:

| Mục                                 | Bắt buộc | Ý nghĩa                                                           |
| ----------------------------------- | -------- | ----------------------------------------------------------------- |
| Xử lý dữ liệu để khám chữa bệnh     | Có       | Không đồng ý thì không dùng được dịch vụ                          |
| Dùng trợ lý AI hỗ trợ tóm tắt hồ sơ | Không    | Có thể bật, tắt bất cứ lúc nào trong _Tài khoản → Quyền riêng tư_ |

- Mỗi lựa chọn được lưu thành một tài nguyên FHIR `Consent`, kèm phiên bản và nguyên văn điều khoản bệnh nhân đã đọc. Lịch sử phiên bản cho biết bệnh nhân đổi ý lúc nào.
- Tài khoản tạo trước khi có tính năng này, hoặc đăng ký bằng Google, sẽ được hỏi trước khi vào ứng dụng.
- Trợ lý AI của bác sĩ không đọc được hồ sơ của bệnh nhân chưa đồng ý: mọi đường gửi dữ liệu cho AI đều kiểm tra Consent trước.

API: `GET /consent/terms` (công khai), `GET /consent` và `POST /consent` (bệnh nhân).

**Mã bệnh ICD-10 tiếng Việt.** Màn hình chẩn đoán của bác sĩ tra mã theo ICD-10 với tên bệnh tiếng Việt theo danh mục của Bộ Y tế (Quyết định 4469/QĐ-BYT; từ 01/7/2026 danh mục mã được quy định tại Thông tư 06/2026/TT-BYT). Có thể tìm theo mã (`J02`), theo tên có dấu hoặc không dấu (`viêm họng`, `viem hong`).

Dữ liệu lấy từ trang tra cứu ICD-10 của Cục Quản lý Khám, chữa bệnh - Bộ Y tế (https://icd10.kcb.vn/), bằng nút xuất Excel. Bản hiện tại trong `scripts/terminology/icd10-vn.json` là bản trích 89 mã, gồm các bệnh hay gặp như viêm họng (J02), tăng huyết áp (I10), đái tháo đường típ 2 (E11.9), viêm dạ dày (K29), trào ngược dạ dày - thực quản (K21), rối loạn lipid máu (E78), đau lưng (M54), nhiễm trùng tiết niệu (N39.0), viêm dạ dày - ruột (A09), sốt xuất huyết Dengue (A97), kèm nguồn và tên các file gốc. Hàng tiêu đề chương, nhóm (ví dụ `V01-V99`) bị bỏ vì không phải mã chẩn đoán.

```sh
python3 scripts/terminology/icd10-xlsx-to-json.py <file1.xlsx> [file2.xlsx ...]   # gộp các file xuất, tạo icd10-vn.json
node scripts/terminology/load-icd10-vn.mjs --project <projectId>                     # nạp vào project
```

Muốn nạp trọn bộ danh mục thì xuất file đầy đủ rồi chạy lại hai lệnh trên, không phải sửa code.

## Kiểm thử

Unit test và integration test:

```sh
# API server: tạo dữ liệu nền cho database test một lần, sau đó chạy test
cd packages/server
npm run test:seed
npx vitest run src/booking

# Ứng dụng
cd apps/patient && npm test
cd apps/doctor && npm test
```

Kiểm tra end-to-end luồng đặt lịch trên stack đang chạy (API server kèm worker):

```sh
node scripts/booking/verify-booking-local.mjs
```

Script tạo một project thử nghiệm riêng và kiểm tra ba luồng: lịch không được xác nhận thì tự hủy và trả chỗ, bác sĩ đề xuất giờ khác và bệnh nhân chọn, lịch sắp tới nhận đúng một lần nhắc. Toàn bộ mất khoảng 5 phút vì phải chờ worker chạy theo chu kỳ 1 phút. Có thể đổi địa chỉ và tài khoản quản trị bằng `BOOKING_E2E_URL`, `BOOKING_E2E_EMAIL` và `BOOKING_E2E_PASSWORD`.

Kiểm thử giao diện đăng nhập bằng Playwright: xem [packages/e2e/README.md](packages/e2e/README.md).

## Triển khai và giám sát

- [infra/README.md](infra/README.md): triển khai lên AWS bằng Terraform (dựng khi cần, gỡ hẳn sau khi dùng).
- [deploy/spaces/README.md](deploy/spaces/README.md): dựng môi trường staging bằng Docker Compose và Caddy (HTTPS).
- [deploy/observability/README.md](deploy/observability/README.md): thu metrics qua OpenTelemetry, dashboard Grafana, cảnh báo Prometheus và kịch bản nghiệm thu.

Worker đặt lịch xuất metric qua OpenTelemetry: số lịch tự hủy, số đề xuất hết hạn và số lần nhắc lịch.
