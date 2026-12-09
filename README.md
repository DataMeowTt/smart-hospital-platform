# Smart Hospital Platform

Nền tảng số cho phòng khám và bệnh viện: bệnh nhân đặt lịch và theo dõi hồ sơ sức khỏe, bác sĩ quản lý lịch khám và công việc, quản trị viên vận hành dữ liệu. Toàn bộ dữ liệu lâm sàng lưu theo chuẩn **HL7 FHIR R4**.

| Thành phần | Dành cho | Địa chỉ local |
| --- | --- | --- |
| Cổng bệnh nhân (`apps/patient`) | Bệnh nhân | http://localhost:3001 |
| Ứng dụng bác sĩ (`apps/doctor`) | Bác sĩ, điều phối viên | http://localhost:3002 |
| Trang quản trị (`packages/app`) | Quản trị viên | http://localhost:3000 |
| API server (`packages/server`) | Các ứng dụng trên | http://localhost:8103 |

## Mục lục

- [Tính năng](#tính-năng)
- [Luồng đặt lịch khám](#luồng-đặt-lịch-khám)
- [Kiến trúc](#kiến-trúc)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Chạy trên máy local](#chạy-trên-máy-local)
- [Cấu hình đặt lịch](#cấu-hình-đặt-lịch)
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
  spaces/          Cài đặt và kiểm tra AI Spaces
```

## Chạy trên máy local

**Yêu cầu:** Node.js 22.22+ hoặc 24.2+, npm 10+, Docker.

1. Cài dependency:

   ```sh
   npm ci
   ```

2. Khởi động PostgreSQL (cổng **5433**) và Redis (cổng 6379):

   ```sh
   docker compose up -d
   ```

   Cổng 5433 tránh đụng PostgreSQL cài sẵn trên máy. Nếu database chạy ở nơi khác, sửa mục `database` trong `packages/server/medplum.config.json`; test và migration nhận thêm biến môi trường `POSTGRES_HOST`, `POSTGRES_PORT`.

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

5. Chạy ứng dụng. Lần đầu, Vite tạo file `.env` từ `.env.defaults`. Sửa `MEDPLUM_BASE_URL=http://localhost:8103/` trong `.env` của từng app:

   ```sh
   cd apps/patient && npm run dev   # http://localhost:3001
   cd apps/doctor && npm run dev    # http://localhost:3002
   cd packages/app && npm run dev   # http://localhost:3000
   ```

## Cấu hình đặt lịch

Mỗi project có thể đổi các mốc thời gian bằng `Project.setting` trong trang quản trị:

| Setting | Mặc định | Giới hạn | Ý nghĩa |
| --- | --- | --- | --- |
| `bookingConfirmTimeoutMinutes` | 60 | 1–1440 | Số phút bác sĩ có để xác nhận trước khi lịch tự hủy |
| `bookingMinLeadMinutes` | 60 | 0–10080 | Phải đặt trước giờ khám ít nhất bao nhiêu phút |

Giá trị ngoài giới hạn hoặc sai kiểu sẽ dùng mặc định. Ứng dụng đọc cấu hình đang áp dụng qua `GET /booking/settings`.

**API đặt lịch** (cần đăng nhập):

| Phương thức | Đường dẫn | Ai dùng | Mô tả |
| --- | --- | --- | --- |
| `POST` | `/booking` | Bệnh nhân | Đặt lịch, tối đa 3 lịch chờ xác nhận cùng lúc |
| `POST` | `/booking/:id/cancel` | Bệnh nhân | Hủy lịch của mình |
| `POST` | `/fhir/R4/Appointment/:id/$confirm` | Bác sĩ | Xác nhận lịch |
| `POST` | `/booking/:id/propose` | Bác sĩ, quản trị | Đề xuất giờ khác: `{ starts, reason }` |
| `GET` | `/booking/proposals` | Bệnh nhân | Các đề xuất còn hiệu lực |
| `POST` | `/booking/proposals/:id/accept` | Bệnh nhân | Chọn một giờ: `{ start }` |
| `POST` | `/booking/proposals/:id/decline` | Bệnh nhân | Từ chối đề xuất |
| `GET` | `/booking/notifications` | Bệnh nhân | 20 thông báo mới nhất |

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

- [deploy/spaces/README.md](deploy/spaces/README.md): dựng môi trường staging bằng Docker Compose và Caddy (HTTPS).
- [deploy/observability/README.md](deploy/observability/README.md): thu metrics qua OpenTelemetry, dashboard Grafana, cảnh báo Prometheus và kịch bản nghiệm thu.

Worker đặt lịch xuất metric qua OpenTelemetry: số lịch tự hủy, số đề xuất hết hạn và số lần nhắc lịch.

## Giấy phép

Phát hành theo Apache License 2.0. Xem [LICENSE.txt](LICENSE.txt) và [NOTICE](NOTICE).
