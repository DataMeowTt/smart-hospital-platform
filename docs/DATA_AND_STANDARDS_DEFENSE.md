# Dữ liệu và chuẩn y tế: tài liệu chuẩn bị phản biện

Tài liệu dành cho cả nhóm, để ai cũng trả lời được khi hội đồng hỏi về dữ liệu: dữ liệu lấy ở đâu, lưu thế nào, theo chuẩn gì, ai được xem, và cần thêm gì để chạy ở bệnh viện thật.

Mọi số liệu, đường dẫn file và API dưới đây đều được kiểm tra trực tiếp trên repo và database demo ngày **09/12/2026**. Chỗ nào hệ thống **chưa làm** đều ghi rõ là chưa làm. Hội đồng hỏi chéo thì câu trả lời thật bao giờ cũng an toàn hơn câu trả lời đẹp.

> **Ba câu cần thuộc lòng**
>
> 1. Dữ liệu demo là **dữ liệu giả lập 100%**: 300 bệnh nhân, **254.550 bản ghi FHIR R4** sinh bằng Synthea, đã Việt hóa phần hành chính. Không có dữ liệu của người thật.
> 2. Mọi dữ liệu lưu theo **HL7 FHIR R4**, mã hóa bằng bộ mã chuẩn: **ICD-10 tiếng Việt của Bộ Y tế**, LOINC, SNOMED CT, RxNorm, CVX.
> 3. Hệ thống làm đúng các nguyên tắc của **Luật Bảo vệ dữ liệu cá nhân 2025**: bệnh nhân **đồng ý riêng cho từng mục đích** (khám chữa bệnh, trợ lý AI), chỉ xem được hồ sơ của mình, mọi truy cập đều ghi **AuditEvent**, mọi lần sửa đều lưu **lịch sử phiên bản**.

## Mục lục

- [Phần 1. Bức tranh tổng quát: kiến trúc và luồng dữ liệu](#phần-1-bức-tranh-tổng-quát-kiến-trúc-và-luồng-dữ-liệu)
- [Phần 2. Hiện trạng dữ liệu trong dự án](#phần-2-hiện-trạng-dữ-liệu-trong-dự-án)
- [Phần 3. Các chuẩn y tế và kỹ thuật, kèm vị trí trong code](#phần-3-các-chuẩn-y-tế-và-kỹ-thuật-kèm-vị-trí-trong-code)
- [Phần 4. Khung pháp lý Việt Nam và mức độ đáp ứng](#phần-4-khung-pháp-lý-việt-nam-và-mức-độ-đáp-ứng)
- [Phần 5. Kịch bản trả lời phản biện](#phần-5-kịch-bản-trả-lời-phản-biện)
- [Phần 6. Cheat-sheet khi demo](#phần-6-cheat-sheet-khi-demo)
- [Phụ lục. Thuật ngữ và nguồn tham khảo](#phụ-lục-thuật-ngữ-và-nguồn-tham-khảo)

---

## Phần 1. Bức tranh tổng quát: kiến trúc và luồng dữ liệu

### 1.1. Các thành phần đang chạy

| Khối | Công nghệ | Vai trò | Địa chỉ local |
| --- | --- | --- | --- |
| Cổng bệnh nhân | React 19, Mantine, Vite | Đăng ký, đồng ý xử lý dữ liệu, đặt lịch, xem hồ sơ, nhắn tin | http://localhost:3001 |
| Ứng dụng bác sĩ | React 19, Mantine, Vite | Lịch khám, hồ sơ bệnh nhân, chẩn đoán ICD-10, kê đơn, AI Spaces | http://localhost:3002 |
| Trang quản trị | React | Xem và quản lý mọi tài nguyên FHIR, phân quyền, project | http://localhost:3000 |
| API server / FHIR server | Node.js, Express, TypeScript | REST API FHIR R4, xác thực OAuth2, phân quyền, kiểm tra hợp lệ, các API nghiệp vụ (`/booking`, `/consent`) | http://localhost:8103 |
| PostgreSQL 16 | | Lưu mỗi tài nguyên dưới dạng JSON, kèm các cột chỉ mục tìm kiếm và bảng lịch sử | cổng 5432 |
| Redis 7 + BullMQ | | Hàng đợi và tác vụ nền: tự hủy lịch quá hạn, nhắc lịch, subscription | cổng 6379 |
| Phân hệ AI (AI Spaces) | Gọi tool có kiểm soát + LLM tương thích OpenAI | Bác sĩ hỏi đáp trên hồ sơ, AI chỉ đề xuất, bác sĩ duyệt mới thực hiện | trong app bác sĩ |
| Giám sát | OpenTelemetry, Prometheus, Grafana | Metrics và cảnh báo | `deploy/observability` |

### 1.2. Sơ đồ kiến trúc và luồng dữ liệu

Có thể dán thẳng vào slide. GitHub, VS Code và https://mermaid.live đều vẽ được sơ đồ này.

```mermaid
flowchart LR
    subgraph IN[Điểm tiếp nhận dữ liệu]
        PA[Cổng bệnh nhân<br/>đăng ký, Consent, đặt lịch]
        DA[Ứng dụng bác sĩ<br/>khám, chẩn đoán ICD-10, kê đơn]
        SY[Script Synthea<br/>dữ liệu giả lập]
        EXT[Liên thông ngoại viện<br/>HL7 v2, C-CDA, SMART Health Links<br/>năng lực sẵn có, chưa nối viện thật]
    end

    subgraph API[API server - packages/server]
        AUTH[1. Xác thực OAuth2<br/>+ AccessPolicy / ngăn bệnh nhân]
        VAL[2. Kiểm tra hợp lệ<br/>lược đồ FHIR R4, StructureDefinition]
        BIZ[Nghiệp vụ: /booking, /consent<br/>giao dịch serializable]
        REPO[3. Repository FHIR<br/>ghi JSON + lịch sử + chỉ mục]
        AUD[AuditEvent<br/>nhật ký truy cập]
        AIOP[$ai: cổng gọi LLM<br/>khóa API nằm ở server]
    end

    subgraph STORE[Lưu trữ]
        PG[(PostgreSQL 16<br/>bảng tài nguyên JSON<br/>bảng _History<br/>cột chỉ mục tìm kiếm)]
        RD[(Redis 7<br/>hàng đợi BullMQ)]
    end

    W[Worker nền BullMQ<br/>tự hủy lịch quá hạn, nhắc lịch]
    LLM[LLM tương thích OpenAI<br/>hoặc mô hình tự host qua LLM_BASE_URL]

    PA --> AUTH
    DA --> AUTH
    SY --> AUTH
    EXT -.-> AUTH
    AUTH --> VAL --> BIZ --> REPO
    AUTH --> AUD
    REPO --> PG
    REPO --> RD
    RD --> W --> REPO
    DA -- "AI Spaces: đọc hồ sơ bằng quyền của bác sĩ,<br/>chặn nếu bệnh nhân chưa đồng ý AI" --> AIOP --> LLM
```

### 1.3. Đường đi của một gói dữ liệu từ đầu đến cuối

Ví dụ xuyên suốt: bác sĩ ghi chẩn đoán "I10 – Bệnh tăng huyết áp vô căn" cho một bệnh nhân.

**Bước 1. Điểm tiếp nhận.** Dữ liệu vào hệ thống qua 4 cửa:

| Cửa vào | Ví dụ | Nơi trong code |
| --- | --- | --- |
| Giao diện web | Bác sĩ chọn mã I10 trong hộp "Chẩn đoán (ICD-10)" | `apps/doctor/src/components/Conditions/ConditionModal.tsx` |
| Script nạp dữ liệu | Nạp 300 bệnh nhân Synthea | `scripts/synthea/import-synthea.mjs` |
| Liên thông ngoại viện | Bản tin HL7 v2 từ máy xét nghiệm, hồ sơ C-CDA, SMART Health Link | `packages/agent`, `packages/hl7`, `packages/ccda`, `packages/server/src/fhir/operations/smarthealthlinks.ts` |
| AI đề xuất | AI soạn nháp lịch hẹn, việc cần làm; bác sĩ duyệt mới ghi | `apps/doctor/src/utils/spaceTools.ts`, `packages/server/src/fhir/operations/spaces-action.ts` |

**Bước 2. Bảo mật và phân quyền.**

- Mọi request phải có access token OAuth2. Server xác định "ai đang gọi" (bác sĩ, bệnh nhân hay ứng dụng) trong `packages/server/src/oauth/`.
- Server gắn **AccessPolicy** của người gọi. Bệnh nhân bị giới hạn trong **ngăn hồ sơ của chính mình** (Patient compartment). Nếu bệnh nhân đọc hồ sơ người khác, server trả "Not found", như thể hồ sơ đó không tồn tại.
- Logic phân quyền: `packages/server/src/fhir/accesspolicy.ts`.

**Bước 3. Chuẩn hóa và kiểm tra hợp lệ.**

- Tài nguyên được kiểm tra theo lược đồ FHIR R4 (JSON Schema và `StructureDefinition`) trước khi ghi. Sai kiểu dữ liệu hay thiếu trường bắt buộc thì bị từ chối (`packages/server/src/fhir/repository/validation.ts`).
- Mã bệnh được tra từ **ValueSet ICD-10 tiếng Việt** qua `ValueSet/$expand`, nên bác sĩ chỉ chọn được mã có trong danh mục.

**Bước 4. Lưu trữ và kiểm toán.** Trong cùng một giao dịch:

- Ghi bản JSON mới nhất vào bảng `Condition`.
- Ghi thêm một dòng vào bảng `Condition_History`. Phiên bản cũ không bao giờ bị ghi đè.
- Cập nhật các cột chỉ mục (`code`, `subject`, `patient`, `compartments`…) để tìm kiếm nhanh.
- Ghi một **AuditEvent**: ai, lúc nào, từ địa chỉ IP nào, thao tác gì, trên tài nguyên nào, thành công hay bị từ chối.

**Bước 5. Xử lý nền và AI.**

- **Worker BullMQ** chạy mỗi 60 giây (`packages/server/src/workers/booking.ts`). Worker tự hủy lịch chờ xác nhận quá hạn để trả chỗ, gửi nhắc lịch trước 24 giờ và 2 giờ, và ghi AuditEvent cho mỗi lần tự hủy.
- **AI Spaces** đọc hồ sơ bằng **chính phiên đăng nhập của bác sĩ**, nên AI không thấy được gì ngoài quyền của bác sĩ đó. Trước khi gửi dữ liệu cho mô hình, hệ thống kiểm tra bệnh nhân **đã đồng ý cho dùng trợ lý AI** chưa (`apps/doctor/src/utils/aiConsent.ts`). Chưa đồng ý thì dừng.

### 1.4. Bản đồ mã nguồn

| Khối kiến trúc | Thư mục / file | Ghi chú |
| --- | --- | --- |
| Cổng bệnh nhân | `apps/patient` | Đăng ký kèm Consent: `src/pages/RegisterPage.tsx`, `src/components/ConsentForm.tsx`, `src/components/ConsentGate.tsx`; trang Quyền riêng tư: `src/pages/account/Privacy.tsx` |
| Ứng dụng bác sĩ | `apps/doctor` | Chẩn đoán ICD-10: `src/components/Conditions/`; AI: `src/pages/spaces/`, `src/utils/space*.ts`; nhận SMART Health Link: `src/pages/smart/` |
| API server | `packages/server/src` | Khởi tạo route: `app.ts`; FHIR REST: `fhir/routes.ts`; repository: `fhir/repo.ts` |
| Đặt lịch | `packages/server/src/booking` | Giao dịch chống trùng lịch: `create.ts`; tự hủy, nhắc lịch: `maintenance.ts`; đề xuất giờ khác: `proposals.ts` |
| Đồng ý xử lý dữ liệu | `packages/server/src/consent` | Điều khoản và phiên bản: `constants.ts`; ghi Consent: `service.ts`; API: `routes.ts` |
| Phân quyền | `packages/server/src/fhir/accesspolicy.ts` | |
| Kiểm tra hợp lệ | `packages/server/src/fhir/repository/validation.ts`, `packages/core` | |
| AuditEvent | `packages/server/src/util/auditevent.ts` | Ghi theo từng thao tác REST |
| Worker nền | `packages/server/src/workers` | `booking.ts`, `subscription.ts`, `cron.ts`… |
| AI | `packages/server/src/fhir/operations/ai.ts`, `packages/server/src/ai/openai.ts`, `spaces-*.ts` | |
| Định nghĩa FHIR R4 | `packages/definitions` | StructureDefinition, SearchParameter, CodeSystem, ValueSet gốc |
| Kiểu dữ liệu FHIR | `packages/fhirtypes` | Kiểu TypeScript cho từng tài nguyên |
| HL7 v2 | `packages/core/src/hl7.ts` (parser), `packages/hl7` (MLLP), `packages/agent` (agent đặt tại viện), `packages/server/src/hl7` (HL7 qua HTTP) | |
| C-CDA | `packages/ccda` | Chuyển C-CDA ⇄ FHIR |
| Dữ liệu giả lập | `scripts/synthea` | `generate.sh`, `import-synthea.mjs`, `setup-demo-accounts.mjs` |
| Project demo | `scripts/demo` | `setup.sh` (dựng project "My Smart Hospital" một lệnh), `snapshot.json`, `export-snapshot.mts`, `restore-snapshot.mts`, `finalize-synthea.mts` |
| ICD-10 tiếng Việt | `scripts/terminology` | `icd10-vn.json` (89 mã), `icd10-xlsx-to-json.py`, `load-icd10-vn.mjs` |
| Kiểm thử | `packages/*/src/**/*.test.ts`, `packages/e2e`, `scripts/booking/verify-booking-local.mjs` | |
| Triển khai | `docker-compose.yml`, `deploy/spaces`, `deploy/observability` | |

---

## Phần 2. Hiện trạng dữ liệu trong dự án

Hệ thống có 3 nguồn dữ liệu, cần phân biệt rõ khi trả lời.

### 2.1. Nguồn 1: dữ liệu phát triển và kiểm thử

#### a) Dữ liệu giả lập quy mô lớn: Synthea

**Synthea là gì:** công cụ mã nguồn mở của tổ chức MITRE (Mỹ). Synthea mô phỏng cả đời sống y tế của một người: sinh ra, đi khám định kỳ, mắc bệnh mạn tính theo xác suất dịch tễ, làm xét nghiệm, được kê đơn, tiêm chủng… Kết quả xuất thẳng ra **FHIR R4**. Đây là bộ dữ liệu chuẩn được cộng đồng FHIR quốc tế dùng để kiểm thử.

Quy trình trong repo:

| Bước | Lệnh | Việc làm |
| --- | --- | --- |
| 1. Sinh | `scripts/synthea/generate.sh 300` | Tải Synthea v3.3.0 (kiểm tra mã băm SHA-256), sinh 300 bệnh nhân còn sống, 10 năm lịch sử, seed cố định `20261209`. Cùng seed thì cả nhóm ra **đúng cùng một bộ dữ liệu** |
| 2. Nạp | `node scripts/synthea/import-synthea.mjs --project <id>` | Việt hóa phần hành chính rồi nạp vào project "My Smart Hospital" bằng các giao dịch FHIR |
| 3. ICD-10 | `node scripts/terminology/load-icd10-vn.mjs --project <id>` | Nạp danh mục ICD-10 tiếng Việt |
| 4. Bác sĩ chính | `npx tsx ../../scripts/demo/finalize-synthea.mts` (trong `packages/server`) | Gán bác sĩ chính cho từng bệnh nhân Synthea; ẩn bác sĩ giả lập khỏi danh sách chọn |

Cả 4 bước, cùng với việc dựng project "My Smart Hospital" (bác sĩ, bệnh nhân có tài khoản, lịch khám, chat, phiếu hỏi) từ `scripts/demo/snapshot.json`, chạy bằng một lệnh: `scripts/demo/setup.sh`. Xem [scripts/demo/README.md](../scripts/demo/README.md).

Script nạp xử lý dữ liệu trước khi ghi:

- **Việt hóa nhân khẩu học:** tên người Việt cho bệnh nhân và bác sĩ, địa chỉ ở các tỉnh thành Việt Nam, cơ sở y tế đổi tên thành "Cơ sở y tế giả lập số N".
- **Xóa định danh kiểu Mỹ:** số an sinh xã hội, bằng lái, hộ chiếu, số điện thoại, email.
- **Gắn nhãn dữ liệu thử:** mọi bản ghi mang nhãn bảo mật chuẩn HL7 `HTEST` (*test health data*) và tag nguồn `synthea`, nên luôn lọc và xóa được bằng một câu truy vấn.
- **Giữ nguyên nội dung lâm sàng** và các bộ mã gốc.
- **Mỗi bệnh nhân có 2 Consent** (khám chữa bệnh, trợ lý AI), cùng cấu trúc với Consent bệnh nhân thật tạo qua app.
- **Chạy lại an toàn:** bệnh nhân đã nạp xong thì bỏ qua, bệnh nhân nạp dở thì dọn sạch rồi nạp lại.

**Số liệu thực tế trong database demo** (đếm trực tiếp bằng SQL ngày 09/12/2026; nay nằm trong project "My Smart Hospital", số liệu chênh nhẹ giữa các lần sinh):

| Tài nguyên FHIR | Ý nghĩa | Số bản ghi |
| --- | --- | ---: |
| `Patient` | Bệnh nhân (0–105 tuổi) | 300 |
| `Encounter` | Lượt khám | 16.705 |
| `Observation` | Kết quả xét nghiệm, chỉ số sinh tồn | 148.476 |
| `DiagnosticReport` | Phiếu kết quả xét nghiệm | 17.131 |
| `Condition` | Chẩn đoán, bệnh | 10.750 |
| `MedicationRequest` | Đơn thuốc | 13.690 |
| `MedicationAdministration` | Dùng thuốc | 2.376 |
| `Procedure` | Thủ thuật, can thiệp | 36.459 |
| `Immunization` | Tiêm chủng | 4.565 |
| `CarePlan` / `CareTeam` | Kế hoạch chăm sóc / nhóm điều trị | 1.012 / 1.012 |
| `AllergyIntolerance` | Dị ứng | 288 |
| `Consent` | Đồng ý xử lý dữ liệu | 600 |
| `Practitioner` / `Organization` | Bác sĩ / cơ sở y tế giả lập | 593 / 593 |
| **Tổng** | | **254.550** |

Đặc điểm đáng nói khi trình bày:

- Trung bình **56 lượt khám mỗi bệnh nhân** (ít nhất 2, nhiều nhất 580). **87%** lượt khám (14.519) nằm trong 10 năm gần đây. Số còn lại là các lượt khám Synthea giữ lại để ghi nhận thời điểm khởi phát bệnh mạn tính.
- Bảng `Observation_History` có **152.514 dòng**: mỗi lần ghi hay sửa đều để lại một phiên bản.
- Bộ mã có sẵn trong dữ liệu:

| Loại dữ liệu | Bộ mã | Số mã khác nhau |
| --- | --- | ---: |
| Xét nghiệm, chỉ số (`Observation`) | LOINC | 191 |
| Phiếu kết quả (`DiagnosticReport`) | LOINC | 28 |
| Chẩn đoán (`Condition`) | SNOMED CT (10.475 bản ghi); một phần có thêm ICD-10 (275 bản ghi) | 229 mã SNOMED CT, 104 mã ICD-10 |
| Đơn thuốc (`MedicationRequest`) | RxNorm | 155 |
| Tiêm chủng (`Immunization`) | CVX | 22 |
| Thủ thuật (`Procedure`) | SNOMED CT, CDT (nha khoa) | 244 + 196 |

#### b) Danh mục ICD-10 tiếng Việt

- **89 mã** lấy từ trang tra cứu ICD-10 chính thức của Cục Quản lý Khám, chữa bệnh – Bộ Y tế (https://icd10.kcb.vn/), bằng chức năng **xuất Excel** có sẵn trên trang. Nhóm không viết công cụ tự động thu thập vì trang không cho phép.
- Gồm các bệnh hay gặp như viêm họng (J02), tăng huyết áp (I10), đái tháo đường típ 2 (E11.9), viêm dạ dày (K29), trào ngược dạ dày – thực quản (K21), rối loạn lipid máu (E78), đau lưng (M54), nhiễm trùng tiết niệu (N39.0), viêm dạ dày – ruột (A09), sốt xuất huyết Dengue (A97).
- Lưu trong database thành 1 `CodeSystem` (89 mã, tên tiếng Việt là tên chính, tên tiếng Anh của WHO là tên phụ) và 1 `ValueSet` mà màn hình chẩn đoán dùng để tra cứu.
- Database còn có **1.108 CodeSystem** và **1.346 ValueSet** gốc của chuẩn FHIR R4, nạp từ `packages/definitions`.

#### c) Dữ liệu seed và kiểm thử tự động

| Loại | File | Dữ liệu tạo ra |
| --- | --- | --- |
| Seed khi khởi động lần đầu | `packages/server/src/seed.ts` | Project "Super Admin", tài khoản quản trị `admin@example.com`, định nghĩa FHIR R4 |
| Kiểm thử đặt lịch đầu-cuối | `scripts/booking/verify-booking-local.mjs` | Mỗi lần chạy tạo 1 project riêng "Booking E2E …" với bác sĩ, bệnh nhân, lịch, khung giờ, lịch hẹn. Hiện có 2 project, mỗi project 4 Appointment, 2 Slot, 4 Task, 3 Communication |
| Dữ liệu AI Spaces | `scripts/spaces/spaces-fixtures.mjs` | Bệnh nhân mẫu kèm Consent AI cho môi trường staging |
| Unit test, integration test | `packages/server/src/**/*.test.ts`, `apps/*/src/**/*.test.tsx` | Dữ liệu giả trong database test riêng (`medplum_test`). Lần chạy gần nhất: server 73 test đặt lịch, Consent, app; app bệnh nhân 23 test; app bác sĩ 1.708 test |
| Giao diện E2E | `packages/e2e` (Playwright) | Kiểm thử đăng nhập |

### 2.2. Nguồn 2: dữ liệu phát sinh khi vận hành

Đây là dữ liệu do người dùng tạo ra trong lúc dùng hệ thống. Mỗi thao tác sinh ra tài nguyên FHIR tương ứng:

| Thao tác trên giao diện | Ai làm | Tài nguyên FHIR được ghi | Ghi chú |
| --- | --- | --- | --- |
| Đăng ký tài khoản | Bệnh nhân | `User`, `Patient`, `ProjectMembership` (gắn AccessPolicy bệnh nhân) | `apps/patient/src/pages/RegisterPage.tsx` |
| Đồng ý xử lý dữ liệu (bước 1 khi đăng ký, hoặc *Tài khoản → Quyền riêng tư*) | Bệnh nhân | 2 `Consent`: khám chữa bệnh (bắt buộc), trợ lý AI (tùy chọn) | `POST /consent`; đổi ý thì cập nhật Consent cũ, lịch sử giữ đủ |
| Đặt lịch khám | Bệnh nhân | `Appointment` (chờ xác nhận), `Slot` (giữ chỗ tạm), `Task` (việc của bác sĩ) | `POST /booking` |
| Xác nhận, hủy, đề xuất giờ khác | Bác sĩ | Cập nhật `Appointment`, `Slot`, `Task`; thông báo là `Communication` | `$confirm`, `/booking/:id/propose` |
| Tự hủy lịch quá hạn, nhắc lịch | Hệ thống (worker) | Cập nhật `Appointment`, `Slot`, `Task`; thêm `Communication`, `AuditEvent` | `packages/server/src/booking/maintenance.ts` |
| Ghi nhận lần khám | Bác sĩ | `Encounter`, `ClinicalImpression` (ghi chép), `Observation` (sinh hiệu) | `apps/doctor/src/components/encounter/` |
| Chẩn đoán | Bác sĩ | `Condition` với mã ICD-10 tiếng Việt | `ConditionModal.tsx` |
| Chỉ định xét nghiệm, cận lâm sàng | Bác sĩ | `ServiceRequest`; có kết quả thì thêm `DiagnosticReport` + `Observation` | |
| Kê đơn | Bác sĩ | `MedicationRequest` | |
| Nhắn tin | Bệnh nhân ⇄ bác sĩ | `Communication` | |
| Chọn bác sĩ phụ trách | Bệnh nhân → bác sĩ duyệt | `Task` (yêu cầu chờ duyệt); khi duyệt cập nhật `Patient.generalPractitioner` | `packages/server/src/primarydoctor` |
| AI đề xuất thao tác, bác sĩ duyệt | Bác sĩ | Tài nguyên được duyệt (`Appointment`, `Task`…) + `AuditEvent` | `spaces-action.ts` |
| Mọi lần đọc, ghi, tìm kiếm | Bất kỳ ai | `AuditEvent` | `packages/server/src/util/auditevent.ts` |

### 2.3. Nguồn 3: dữ liệu liên thông ngoại viện

Cần nói rõ phần nào **đã có năng lực kỹ thuật** và phần nào **chưa kết nối viện thật**:

| Kênh | Năng lực có sẵn trong repo | Đã nối với cơ sở y tế thật? |
| --- | --- | --- |
| **HL7 v2** (bản tin máy xét nghiệm, HIS) | Thư viện đọc bản tin `packages/core/src/hl7.ts`; giao thức MLLP `packages/hl7`; **agent cài tại viện** `packages/agent` nhận bản tin từ thiết bị, chuyển về server qua kênh mã hóa; server nhận HL7 qua HTTP (`packages/server/src/hl7`) | **Chưa.** Chưa có bot chuyển đổi cụ thể cho bản tin của một bệnh viện nào |
| **C-CDA** (hồ sơ tóm tắt XML) | Chuyển đổi hai chiều C-CDA ⇄ FHIR `packages/ccda`; API xuất `GET /fhir/R4/Patient/:id/$ccda-export` | Xuất: có API. Nhập: có thư viện, **chưa có màn hình** |
| **SMART Health Links** (chia sẻ hồ sơ qua link/QR, mã hóa) | Tạo link `POST /fhir/R4/Patient/:id/$generate-smart-health-link`; mở link `POST /fhir/R4/$resolve-smart-health-link`; màn hình nhập hồ sơ từ link trong app bác sĩ `/smart-health-link` | **Chưa** dùng với cơ sở thật. Chuẩn quốc tế, chưa phải chuẩn bắt buộc ở Việt Nam |
| **XML BHYT** (QĐ 130/4750) | **Chưa có** | Cần viết adapter chuyển FHIR → XML 130 khi triển khai |
| **Hồ sơ sức khỏe điện tử / VNeID** | **Chưa có** | Cần tích hợp theo hướng dẫn của Bộ Y tế, Bộ Công an |

---

## Phần 3. Các chuẩn y tế và kỹ thuật, kèm vị trí trong code

### 3.1. Nhóm chuẩn trao đổi và cấu trúc dữ liệu

#### HL7 FHIR R4

**Là gì:** chuẩn quốc tế của tổ chức HL7 để lưu và trao đổi dữ liệu y tế. Dữ liệu chia thành khoảng 150 loại "tài nguyên" (`Patient`, `Encounter`, `Condition`…), mỗi loại có cấu trúc cố định. Dữ liệu đọc ghi qua REST API, định dạng JSON.

**Vì sao chọn:** FHIR là chuẩn mà các hệ thống hồ sơ sức khỏe lớn trên thế giới đang dùng. FHIR tách bạch "dữ liệu lâm sàng" và "định dạng báo cáo", nên một bộ dữ liệu FHIR có thể xuất ra nhiều định dạng (C-CDA, XML BHYT…) mà không phải thiết kế lại.

**Ví dụ:** một chẩn đoán tăng huyết áp, đúng cấu trúc mà ứng dụng bác sĩ ghi:

```json
{
  "resourceType": "Condition",
  "subject": { "reference": "Patient/02fa4c03-4a52-4838-9db6-cc5d01130159" },
  "code": {
    "coding": [{
      "system": "http://hl7.org/fhir/sid/icd-10",
      "code": "I10",
      "display": "Bệnh tăng huyết áp vô căn (nguyên phát)"
    }]
  },
  "clinicalStatus": { "coding": [{ "system": "http://terminology.hl7.org/CodeSystem/condition-clinical", "code": "active" }] },
  "onsetDateTime": "2026-12-09"
}
```

**`StructureDefinition`** là tài nguyên mô tả cấu trúc của một loại tài nguyên: trường nào bắt buộc, kiểu gì, giá trị lấy từ bộ mã nào. Nhờ đó server tự kiểm tra dữ liệu.

**Trong repo:**

- Toàn bộ định nghĩa FHIR R4 nằm ở `packages/definitions/dist/fhir/r4/` (`profiles-resources.json`, `valuesets.json`…).
- Kiểm tra hợp lệ khi ghi: `packages/server/src/fhir/repository/validation.ts`.
  - Luôn kiểm tra theo **JSON Schema của FHIR R4**. Sai kiểu dữ liệu, sai tên trường hay sai loại tài nguyên đều bị từ chối.
  - Kiểm tra đầy đủ theo `StructureDefinition` (số lần xuất hiện, ràng buộc, profile): **bắt buộc** với các luồng hệ thống như đặt lịch, Consent. Với project bật `strictMode` thì áp dụng cho mọi thao tác.
  - **Thành thật:** project demo hiện chưa bật `strictMode`, nên lỗi ở mức StructureDefinition chỉ được ghi cảnh báo vào log. Khi triển khai thật phải bật `strictMode` và tính năng `validate-terminology` của project.
- API FHIR: `http://localhost:8103/fhir/R4/<Loại tài nguyên>`, route tại `packages/server/src/fhir/routes.ts`.

#### HL7 v2

**Là gì:** chuẩn trao đổi bản tin cũ hơn FHIR, rất phổ biến trong bệnh viện: máy xét nghiệm, HIS, LIS gửi bản tin dạng text, các trường ngăn cách bằng dấu `|`.

**Ví dụ:** bản tin kết quả xét nghiệm glucose (ORU^R01):

```text
MSH|^~\&|LIS|BENHVIEN_A|SMART_HOSPITAL|PK|20261209083000||ORU^R01|MSG0001|P|2.5
PID|1||BN000123^^^BENHVIEN_A^MR||HUYNH^NGOC CHAU||19721127|F
OBR|1||XN789|2345-7^Glucose^LN
OBX|1|NM|2345-7^Glucose [Mass/volume] in Serum or Plasma^LN||6.8|mmol/L|3.9-6.4|H|||F
```

Mỗi dòng là một "segment": `MSH` thông tin bản tin, `PID` bệnh nhân, `OBR` phiếu chỉ định, `OBX` từng kết quả. Mã `2345-7` là mã LOINC của xét nghiệm glucose. Khi nhận, bản tin được chuyển thành `Patient`, `DiagnosticReport` và `Observation` trong FHIR.

**Trong repo:**

- Thư viện đọc bản tin: `packages/core/src/hl7.ts` (lớp `Hl7Message`).
- Thư viện MLLP (giao thức TCP chuẩn để truyền HL7 v2): `packages/hl7`.
- Agent cài trong mạng nội bộ bệnh viện, nhận bản tin từ thiết bị rồi chuyển về server: `packages/agent`.
- Server nhận HL7 qua HTTP (content type `x-application/hl7-v2+er7`), dùng cho Bot: `packages/server/src/hl7/parser.ts`, đăng ký trong `app.ts`.

#### C-CDA

**Là gì:** chuẩn tài liệu lâm sàng dạng XML (Consolidated Clinical Document Architecture), phổ biến ở Mỹ, ví dụ giấy tóm tắt xuất viện.

**Ví dụ:** đoạn khai báo vấn đề sức khỏe trong C-CDA:

```xml
<observation classCode="OBS" moodCode="EVN">
  <code code="55607006" codeSystem="2.16.840.1.113883.6.96" displayName="Problem"/>
  <value xsi:type="CD" code="I10" codeSystem="2.16.840.1.113883.6.3"
         displayName="Bệnh tăng huyết áp vô căn (nguyên phát)"/>
</observation>
```

**Trong repo:** `packages/ccda` có `convertCcdaToFhir` (nhập) và `convertFhirToCcda` (xuất). API xuất: `GET /fhir/R4/Patient/:id/$ccda-export` (`packages/server/src/fhir/operations/ccdaexport.ts`).

#### SMART Health Links

**Là gì:** cách chia sẻ một gói hồ sơ qua một đường link hoặc mã QR. Dữ liệu được **mã hóa**, có thể đặt **mật khẩu** và **hạn dùng**. Người nhận mở link sẽ nhận được dữ liệu FHIR.

**Trong repo:**

- Thư viện: `packages/core/src/smarthealthlinks.ts`.
- API: `packages/server/src/fhir/operations/smarthealthlinks.ts`.
  - Tạo link: `POST /fhir/R4/Patient/:id/$generate-smart-health-link`.
  - Mở link: `POST /fhir/R4/$resolve-smart-health-link`.
  - Phục vụ manifest: `/shl/`.
- Màn hình nhận hồ sơ trong app bác sĩ: `/smart-health-link` (`apps/doctor/src/pages/smart/`).

### 3.2. Nhóm bộ mã thuật ngữ lâm sàng

**Vì sao cần bộ mã:** "tăng huyết áp", "cao huyết áp", "THA" là cùng một bệnh nhưng máy tính không biết. Bộ mã gán cho mỗi khái niệm một mã duy nhất, ví dụ `I10`. Nhờ đó hệ thống thống kê, báo cáo BHYT và trao đổi với nơi khác mà không bị hiểu nhầm.

| Bộ mã | Dùng cho | Ví dụ | Trong dự án |
| --- | --- | --- | --- |
| **ICD-10** (bản tiếng Việt của Bộ Y tế) | Chẩn đoán bệnh, thống kê, thanh toán BHYT | `I10` Bệnh tăng huyết áp vô căn (nguyên phát) | 89 mã nạp vào `CodeSystem`, màn hình chẩn đoán tra cứu bằng tiếng Việt |
| **LOINC** | Tên xét nghiệm, chỉ số đo | `8480-6` Huyết áp tâm thu, `2345-7` Glucose | 191 mã trong 148.476 Observation |
| **SNOMED CT** | Khái niệm lâm sàng chi tiết: bệnh, thủ thuật, triệu chứng | `38341003` Hypertensive disorder | 229 mã chẩn đoán, 244 mã thủ thuật |
| **RxNorm** | Thuốc | `314076` lisinopril 10 MG Oral Tablet | 155 mã thuốc |
| **CVX** | Vắc xin | `140` Cúm mùa | 22 mã |

**Cách lưu và tra cứu trong FHIR:**

- **`CodeSystem`** chứa danh sách mã: mã, tên hiển thị, tên phụ.
  - Ví dụ: CodeSystem ICD-10 của dự án có URL chuẩn quốc tế `http://hl7.org/fhir/sid/icd-10`, mỗi mã có tên tiếng Việt và tên tiếng Anh.
  - Server tự đánh chỉ mục từng mã vào bảng tra cứu khi nạp.
- **`ValueSet`** là "tập mã được phép dùng ở một chỗ cụ thể".
  - Màn hình chẩn đoán dùng ValueSet `https://foomedical.example.com/fhir/ValueSet/icd10-vn`, gồm toàn bộ mã ICD-10 tiếng Việt đã nạp.
- **`ValueSet/$expand?filter=...`** là API tìm kiếm trong ValueSet.
  - Tìm được theo mã (`I10`), theo tên có dấu (`tăng huyết áp`) hoặc không dấu (`tang huyet ap`), nhờ PostgreSQL bỏ dấu khi so khớp.

Ví dụ: kết quả `$expand` khi gõ "tang huyet ap" (chạy thật trên máy demo):

```json
{
  "resourceType": "ValueSet",
  "url": "https://foomedical.example.com/fhir/ValueSet/icd10-vn",
  "expansion": {
    "contains": [
      { "system": "http://hl7.org/fhir/sid/icd-10", "code": "I10", "display": "Bệnh tăng huyết áp vô căn (nguyên phát)" }
    ]
  }
}
```

**Trong repo:**

- Dữ liệu 89 mã kèm nguồn: `scripts/terminology/icd10-vn.json`.
- Chuyển file Excel xuất từ icd10.kcb.vn: `scripts/terminology/icd10-xlsx-to-json.py`. Nhận nhiều file cùng lúc, bỏ các dòng tên chương, nhóm như `I10-I15`.
- Nạp vào database: `scripts/terminology/load-icd10-vn.mjs`. Nạp xong tự kiểm tra tìm theo mã, có dấu, không dấu.
- Màn hình: `apps/doctor/src/components/Conditions/ConditionModal.tsx`, gắn với ValueSet qua `apps/doctor/src/utils/terminology.ts`.
- Nạp trọn bộ hơn 15.000 mã khi triển khai thật: xuất file đầy đủ, chạy lại 2 lệnh. **Không phải sửa code.**

### 3.3. Nhóm bảo mật và toàn vẹn dữ liệu

#### Phân quyền theo ngăn bệnh nhân (Patient Compartment) và AccessPolicy

**Ngăn bệnh nhân** là khái niệm của FHIR: tập hợp mọi tài nguyên thuộc về một bệnh nhân (lượt khám, chẩn đoán, xét nghiệm, đơn thuốc…). Server tự tính và lưu ngăn của từng tài nguyên vào cột `compartments` trong PostgreSQL.

**AccessPolicy** là tài nguyên mô tả "người này được làm gì với loại dữ liệu nào". Chính sách cho bệnh nhân trong project "My Smart Hospital" là "Default Patient Access Policy" (26 loại tài nguyên, cùng nguyên tắc ngăn `%patient`). Ví dụ dưới đây là chính sách mẫu do `scripts/synthea/setup-demo-accounts.mjs` tạo, minh họa cùng cách làm:

```json
{
  "resourceType": "AccessPolicy",
  "name": "Bệnh nhân - chỉ hồ sơ của chính mình",
  "compartment": { "reference": "%patient" },
  "resource": [
    { "resourceType": "Condition", "criteria": "Condition?_compartment=%patient", "readonly": true },
    { "resourceType": "Observation", "criteria": "Observation?_compartment=%patient", "readonly": true },
    { "resourceType": "Communication", "criteria": "Communication?_compartment=%patient" },
    { "resourceType": "Practitioner", "readonly": true },
    { "resourceType": "Slot", "readonly": true, "hiddenFields": ["comment"] }
  ]
}
```

Đoạn trên là trích. Bản đầy đủ có 14 loại hồ sơ lâm sàng chỉ đọc, 4 loại bệnh nhân tự tạo được, và danh bạ bác sĩ, cơ sở, lịch khám chỉ đọc.

Ý nghĩa:

- `%patient` được thay bằng bệnh nhân đang đăng nhập.
- `readonly: true`: bệnh nhân xem được chẩn đoán, xét nghiệm của mình nhưng **không sửa được**.
- `hiddenFields`: che ghi chú nội bộ trên khung giờ.

**Đã kiểm chứng trên máy demo** với tài khoản bệnh nhân mẫu:

| Thử | Kết quả |
| --- | --- |
| Đếm hồ sơ thấy được | 1 Patient (chính mình), 73 lượt khám, 315 kết quả xét nghiệm, 40 chẩn đoán, 12 đơn thuốc, 2 Consent |
| Sửa một chẩn đoán của mình | `Forbidden` |
| Đọc hồ sơ bệnh nhân khác | `Not found`, như thể hồ sơ không tồn tại |
| Bác sĩ (quản trị project) đếm | Thấy đủ 300 bệnh nhân, 16.705 lượt khám |

**Trong repo:** `packages/server/src/fhir/accesspolicy.ts`.

**Thành thật:** tài khoản bác sĩ demo là quản trị project, nên thấy mọi bệnh nhân. Triển khai thật thì bác sĩ cần AccessPolicy theo khoa hoặc nhóm điều trị (`CareTeam`).

#### Nhật ký kiểm toán (AuditEvent)

**Là gì:** tài nguyên FHIR ghi lại một lần truy cập: ai, lúc nào, từ đâu, làm gì, trên dữ liệu nào, kết quả ra sao. Dữ liệu sức khỏe cần "ai đã xem hồ sơ của tôi", và AuditEvent trả lời câu đó.

**Trong dự án có 2 lớp:**

1. **Mọi thao tác REST** (đọc, tìm kiếm, tạo, sửa, xóa) đều sinh AuditEvent, kể cả thao tác **bị từ chối**.
   - Logic tạo: `packages/server/src/util/auditevent.ts`, gọi từ `packages/server/src/fhir/repo.ts`.
   - Bật bằng `"logAuditEvents": true` trong `packages/server/medplum.config.json`. AuditEvent được ghi thành JSON vào nhật ký server, để chuyển về hệ thống lưu trữ log tập trung.
2. **Thao tác quan trọng do hệ thống hoặc AI thực hiện** được ghi thẳng thành tài nguyên `AuditEvent` trong database:
   - Tự hủy lịch quá hạn: `booking/maintenance.ts`.
   - Thao tác AI đã được bác sĩ duyệt: `spaces-action.ts`.
   - Đăng nhập.

Ví dụ AuditEvent thật ghi lúc bệnh nhân mẫu thử đọc hồ sơ người khác. `outcome: "4"` nghĩa là bị từ chối:

```json
{
  "resourceType": "AuditEvent",
  "type": { "system": "http://terminology.hl7.org/CodeSystem/audit-event-type", "code": "rest" },
  "subtype": [{ "system": "http://hl7.org/fhir/restful-interaction", "code": "read" }],
  "recorded": "2026-12-09T05:48:32.173Z",
  "outcome": "4",
  "agent": [{
    "who": { "reference": "Patient/02fa4c03-4a52-4838-9db6-cc5d01130159", "display": "Ngọc Châu Huỳnh" },
    "requestor": true,
    "network": { "address": "::ffff:127.0.0.1", "type": "2" }
  }],
  "entity": [{ "what": { "reference": "Patient/57a27fc9-116a-4172-8f15-78ffd56d54d1" } }]
}
```

**Thành thật:**

- Chế độ lưu AuditEvent của từng thao tác vào database (`saveAuditEvents`) có trong mã nguồn. Nhưng với cấu hình định tuyến dữ liệu theo shard hiện tại, ghi AuditEvent của người dùng thường bị lỗi định tuyến, nên nhóm dùng chế độ ghi log.
- Triển khai thật thì đưa log vào hệ thống lưu trữ chỉ ghi thêm, không sửa được (ví dụ Loki hoặc ELK có chính sách lưu trữ), hoặc sửa phần định tuyến để lưu vào database.

#### Lịch sử phiên bản bất biến (`_history`)

**Là gì:**

- Mỗi lần tạo hay sửa, server **không ghi đè** mà thêm một phiên bản mới có `meta.versionId` riêng.
- Phiên bản cũ nằm trong bảng `<Tên tài nguyên>_History`, ví dụ `Condition_History`.
- Xóa cũng chỉ đánh dấu `deleted`. Lịch sử vẫn còn.

**Ví dụ thật:**

- 600 Consent giả lập ban đầu ghi ngày đồng ý theo lượt khám đầu tiên. Sau đó nhóm sửa lại thành ngày nạp dữ liệu.
- Bảng `Consent_History` hiện có **1.200 dòng**, tức 600 Consent × 2 phiên bản. Mở `_history` của một Consent sẽ thấy cả 2 phiên bản, ai sửa, sửa lúc nào.

**API:**

- `GET /fhir/R4/Condition/:id/_history`: mọi phiên bản của một chẩn đoán.
- `GET /fhir/R4/Condition/:id/_history/:versionId`: một phiên bản cụ thể.

#### Giao dịch chống trùng lịch khám (`Slot` / `Appointment`)

**Bài toán:** hai bệnh nhân bấm đặt cùng một khung 9:00 gần như cùng lúc.

**Cách hệ thống xử lý** (`packages/server/src/booking/create.ts`):

1. Toàn bộ việc đặt chạy trong **một giao dịch PostgreSQL mức `SERIALIZABLE`**, mức cô lập cao nhất. Giao dịch gồm: kiểm tra khung giờ trống, tạo `Appointment`, đánh dấu `Slot` là `busy-tentative` (đang giữ chỗ chờ bác sĩ xác nhận), tạo `Task` cho bác sĩ.
2. Hai giao dịch cùng tranh một khung giờ thì PostgreSQL chỉ cho **một** giao dịch thành công. Giao dịch kia bị hủy, kiểm tra lại, thấy khung giờ đã bận và trả về: **"Giờ này không còn trống. Vui lòng chọn giờ khác."**
3. Thêm các luật nghiệp vụ:
   - Mỗi bệnh nhân tối đa 3 lịch đang chờ xác nhận.
   - Phải đặt trước ít nhất 60 phút.
   - Lịch không được bác sĩ xác nhận trong 60 phút thì **tự hủy và trả chỗ** (worker, ghi AuditEvent).
   - Đề xuất giờ khác cũng chạy trong giao dịch `SERIALIZABLE` (`proposals.ts`).

**Kiểm chứng:**

- Test tự động trong `packages/server/src/booking/booking.test.ts`.
- Kiểm thử đầu-cuối trên server thật bằng `scripts/booking/verify-booking-local.mjs`.

---

## Phần 4. Khung pháp lý Việt Nam và mức độ đáp ứng

> Phần này tóm tắt để trả lời phản biện, không thay cho tư vấn pháp lý. Ngày ban hành, ngày hiệu lực đã đối chiếu với các trang văn bản pháp luật (xem [nguồn](#nguồn-tham-khảo)). Trước buổi bảo vệ, nên mở lại toàn văn các điều được trích trên vbpl.moj.gov.vn hoặc thuvienphapluat.vn.

### 4.1. Luật Bảo vệ dữ liệu cá nhân 2025 (Luật số 91/2025/QH15)

- **Thông qua** ngày 26/6/2025, **hiệu lực** từ 01/01/2026.
- **Văn bản hướng dẫn:** Nghị định 356/2025/NĐ-CP, ban hành 31/12/2025, hiệu lực 01/01/2026, thay Nghị định 13/2023/NĐ-CP. Theo các bản tóm tắt pháp lý, mức xử phạt vi phạm quy định tại Nghị định 330/2026/NĐ-CP.

**Nội dung cốt lõi liên quan đến dự án:**

| Quy định | Tác động tới thiết kế dữ liệu |
| --- | --- |
| **Tình trạng sức khỏe là dữ liệu cá nhân nhạy cảm** | Phải bảo vệ ở mức cao: phân quyền chặt, ghi nhật ký truy cập, hạn chế chia sẻ |
| Chủ thể dữ liệu có quyền **đồng ý, không đồng ý, rút lại sự đồng ý** | Consent phải lưu được trạng thái, thời điểm, nội dung đã đồng ý, và cho phép đổi ý |
| **Điều 26:** bảo vệ dữ liệu cá nhân với thông tin sức khỏe phải có **sự đồng ý của chủ thể** khi thu thập và xử lý (trừ các trường hợp luật định), và hạn chế cung cấp cho bên thứ ba như đơn vị bảo hiểm khi chủ thể chưa yêu cầu bằng văn bản | Đồng ý "khám chữa bệnh" là bắt buộc; mọi mục đích thêm như AI phải có đồng ý riêng |
| Bên kiểm soát dữ liệu phải **đánh giá tác động xử lý dữ liệu cá nhân** | Khi triển khai thật, cơ sở y tế phải lập hồ sơ đánh giá tác động, mô tả luồng dữ liệu (Phần 1 tài liệu này là đầu vào tốt) |
| Chuyển dữ liệu ra nước ngoài có điều kiện riêng | Liên quan trực tiếp tới việc gửi dữ liệu cho LLM đặt ở nước ngoài (xem câu hỏi 4, Phần 5) |

**Hệ thống đã đáp ứng:**

- **Đồng ý tách theo từng mục đích** ngay khi đăng ký:
  - "Xử lý dữ liệu để khám chữa bệnh" là **bắt buộc**.
  - "Dùng trợ lý AI hỗ trợ tóm tắt hồ sơ" là **tùy chọn**, mặc định **không** chọn sẵn (opt-in).
  - Mỗi mục là một tài nguyên `Consent` riêng.
- **Lưu bằng chứng đồng ý:** Consent lưu **nguyên văn điều khoản** bệnh nhân đã đọc và số **phiên bản** (`2026-12-09`), có thời điểm, người đồng ý, `policyRule = OPTIN`. Điều khoản đổi phiên bản thì bệnh nhân được hỏi lại.
- **Rút lại sự đồng ý:** bệnh nhân bật/tắt đồng ý AI bất cứ lúc nào trong *Tài khoản → Quyền riêng tư*. Lịch sử phiên bản ghi lại mỗi lần đổi ý.
- **Thực thi đồng ý, không chỉ lưu:** bệnh nhân chưa đồng ý AI thì AI của bác sĩ **từ chối** đọc hồ sơ của bệnh nhân đó (`apps/doctor/src/utils/aiConsent.ts`). Tài khoản cũ chưa có Consent được hỏi trước khi vào app (`ConsentGate`).
- **Tối thiểu hóa và bảo vệ:** phân quyền theo ngăn bệnh nhân, AuditEvent mọi truy cập, lịch sử bất biến.
- **Không dùng dữ liệu thật trong phát triển:** toàn bộ dữ liệu demo là giả lập, gắn nhãn `HTEST`.

**Cần bổ sung khi triển khai thật:**

- Hồ sơ đánh giá tác động xử lý dữ liệu cá nhân.
- Chỉ định bộ phận hoặc nhân sự bảo vệ dữ liệu.
- Quy trình xử lý yêu cầu của chủ thể dữ liệu: xem, chỉnh sửa, xóa, sao chép dữ liệu.
- Hợp đồng xử lý dữ liệu với nhà cung cấp LLM, hoặc dùng mô hình tự host.
- Mã hóa ổ đĩa và bản sao lưu.

### 4.2. Luật Khám bệnh, chữa bệnh 2023 (Luật số 15/2023/QH15) và Thông tư 13/2025/TT-BYT

- **Luật Khám bệnh, chữa bệnh 2023**, hiệu lực 01/01/2024, là nền tảng pháp lý cho hồ sơ bệnh án, kể cả bệnh án điện tử.
- **Thông tư 13/2025/TT-BYT** hướng dẫn triển khai **hồ sơ bệnh án điện tử**:
  - Ban hành 06/6/2025, hiệu lực 21/7/2025. Thay Thông tư 46/2018/TT-BYT.
  - Bệnh viện phải hoàn thành triển khai **chậm nhất 30/9/2025**. Theo một số nguồn, các cơ sở khám chữa bệnh khác có hạn đến 31/12/2026 (cần đối chiếu toàn văn).
  - Quy định các hình thức **ký, xác nhận điện tử** nội dung bệnh án của nhân viên y tế và người bệnh (Điều 3).
  - Cơ sở phải ban hành quy chế nội bộ về tạo lập, cập nhật, lưu trữ, sử dụng bệnh án điện tử.
  - Quy định cách chuyển tiếp cho người bệnh đang điều trị khi thông tư có hiệu lực.

| Yêu cầu | Hệ thống |
| --- | --- |
| Bệnh án được tạo lập, cập nhật, lưu trữ, truy cập bằng phương tiện điện tử | **Đã có:** toàn bộ hồ sơ là tài nguyên FHIR, truy cập qua API có phân quyền |
| Không mất dấu vết khi chỉnh sửa | **Đã có:** lịch sử phiên bản bất biến, AuditEvent |
| Ký, xác nhận điện tử | **Chưa có:** cần tích hợp chữ ký số của tổ chức cung cấp dịch vụ chứng thực (CA) được cấp phép. FHIR có sẵn tài nguyên `Provenance` và kiểu dữ liệu `Signature` để lưu chữ ký |
| Định danh người bệnh bằng định danh điện tử (VNeID, số định danh cá nhân) | **Chưa có:** bệnh nhân đăng ký bằng email. `Patient.identifier` đã sẵn chỗ lưu số định danh cá nhân, cần tích hợp xác thực VNeID theo hướng dẫn của cơ quan quản lý |

### 4.3. ICD-10 tiếng Việt: Quyết định 4469/QĐ-BYT và Thông tư 06/2026/TT-BYT

- **Quyết định 4469/QĐ-BYT** ngày 28/10/2020 ban hành Bảng phân loại quốc tế mã hóa bệnh tật, nguyên nhân tử vong ICD-10 bản tiếng Việt, kèm hướng dẫn mã hóa.
- **Cập nhật quan trọng năm 2026:**
  - **Thông tư 06/2026/TT-BYT** quy định mã hóa bệnh tật, nguyên nhân tử vong theo ICD-10, kèm danh mục mã ở phụ lục. Ký ngày 02/4/2026, **hiệu lực 01/7/2026**. Riêng khoản 2, khoản 3 Điều 5 hiệu lực từ 01/6/2026.
  - Công văn 4059/BYT-BH yêu cầu các cơ sở cập nhật danh mục mã vào phần mềm HIS.
  - Phần hướng dẫn mã hóa kèm QĐ 4469 được thay bằng văn bản hướng dẫn mới năm 2026.
- **Cách nói đúng trước hội đồng:** "Mã và tên bệnh tiếng Việt lấy từ **cổng tra cứu ICD-10 chính thức của Cục Quản lý Khám, chữa bệnh** (icd10.kcb.vn), theo danh mục ICD-10 bản tiếng Việt của Bộ Y tế: QĐ 4469/QĐ-BYT, nay được quy định tại Thông tư 06/2026/TT-BYT."
- **Hệ thống đáp ứng:**
  - Mã chuẩn ICD-10 với system URL quốc tế, tên tiếng Việt là tên chính, tên WHO tiếng Anh là tên phụ.
  - Ghi rõ nguồn và tên file gốc trong `icd10-vn.json`.
  - Đổi hoặc bổ sung danh mục chỉ cần nạp lại dữ liệu.

### 4.4. Lộ trình bệnh án điện tử: Quyết định 586/QĐ-BYT và 965/QĐ-BYT

- **Quyết định 1150/QĐ-BYT** ngày 03/4/2025: kế hoạch triển khai hồ sơ bệnh án điện tử năm 2025.
- **Quyết định 586/QĐ-BYT** ngày 09/3/2026: kế hoạch triển khai hồ sơ bệnh án điện tử tại các cơ sở khám chữa bệnh trên toàn quốc **năm 2026**. Báo chí đưa tin mục tiêu từ 01/01/2027 các bệnh viện không còn dùng bệnh án giấy.
- **Quyết định 965/QĐ-BYT** ngày 10/4/2026: kế hoạch triển khai hồ sơ bệnh án điện tử toàn quốc **giai đoạn 2026–2030**, hướng tới **100% cơ sở khám chữa bệnh** triển khai bệnh án điện tử vào năm 2030.
- **Ý nghĩa với dự án:** nhu cầu số hóa hồ sơ là bắt buộc theo lộ trình nhà nước, không chỉ là ý tưởng. Hệ thống xây trên chuẩn quốc tế, nên phù hợp với các phòng khám và cơ sở nhỏ đang phải chuyển đổi.

### 4.5. Chuẩn dữ liệu XML phục vụ BHYT (QĐ 130/QĐ-BYT và QĐ 4750/QĐ-BYT)

- **Quyết định 130/QĐ-BYT** ngày 18/01/2023 quy định chuẩn và định dạng dữ liệu đầu ra, dạng XML, phục vụ quản lý và giám định thanh toán chi phí khám chữa bệnh BHYT.
- **Quyết định 4750/QĐ-BYT** ngày 29/12/2023 sửa đổi QĐ 130. Áp dụng chính thức từ 01/7/2024, thay QĐ 4210. Sau đó tiếp tục được sửa đổi bởi QĐ 3176/QĐ-BYT ngày 29/12/2024.
- **Hệ thống chưa có** adapter xuất XML 130.
- **Cách làm khi triển khai:** viết một bộ chuyển đổi (bot hoặc job) đọc `Encounter`, `Condition` (ICD-10), `MedicationRequest`, `ServiceRequest`, `Coverage`… rồi sinh các bảng XML theo QĐ 130/4750. Dữ liệu lâm sàng đã có cấu trúc và đã mã hóa chuẩn, nên đây là bài toán **chuyển đổi định dạng**, không phải thiết kế lại dữ liệu. Còn cần danh mục dùng chung của BHXH: thuốc, dịch vụ kỹ thuật, vật tư.

### 4.6. Tổng hợp mức độ đáp ứng

| Yêu cầu | Trạng thái | Bằng chứng |
| --- | --- | --- |
| Đồng ý xử lý dữ liệu tách theo mục đích, rút lại được | ✅ Đã có | `Consent`, `/consent`, trang Quyền riêng tư |
| AI tôn trọng sự đồng ý | ✅ Đã có | `aiConsent.ts`, test trong `spaceTools.test.ts` |
| Phân quyền theo ngăn bệnh nhân | ✅ Đã có | AccessPolicy demo, kiểm chứng `Forbidden` / `Not found` |
| Nhật ký truy cập | ✅ Đã có (ghi log), ⚠️ lưu DB một phần | `logAuditEvents`, AuditEvent của worker và AI |
| Lịch sử chỉnh sửa bất biến | ✅ Đã có | Bảng `_History`, API `_history` |
| Mã ICD-10 tiếng Việt chuẩn Bộ Y tế | ✅ Đã có (89 mã mẫu) | `CodeSystem` / `ValueSet`, màn hình chẩn đoán |
| Dữ liệu phát triển không phải dữ liệu thật | ✅ Đã có | Synthea + nhãn `HTEST` |
| Kiểm tra nghiêm ngặt theo StructureDefinition cho mọi thao tác | ⚠️ Cần bật `strictMode` | `validation.ts` |
| Chữ ký số CA | ❌ Chưa có | |
| Định danh VNeID | ❌ Chưa có | |
| Xuất XML BHYT 130/4750 | ❌ Chưa có | |
| Thỏa thuận pháp lý với cơ sở y tế, đánh giá tác động | ❌ Việc của bên triển khai | |

---

## Phần 5. Kịch bản trả lời phản biện

### 5.1. Bài nói chốt (30–45 giây)

> "Thưa thầy, dữ liệu của nhóm có ba nguồn, và **không có dữ liệu của bệnh nhân thật**.
>
> **Thứ nhất**, để phát triển và kiểm thử, nhóm dùng **Synthea**, công cụ sinh bệnh nhân giả lập theo chuẩn **FHIR R4** mà cộng đồng y tế số quốc tế đang dùng. Nhóm sinh **300 bệnh nhân với hơn 254 nghìn bản ghi**, gồm gần 17 nghìn lượt khám, gần 150 nghìn kết quả xét nghiệm, hơn 13 nghìn đơn thuốc trong 10 năm. Phần hành chính được Việt hóa, mọi bản ghi gắn nhãn dữ liệu thử. Mã bệnh dùng **ICD-10 tiếng Việt lấy từ cổng tra cứu chính thức của Bộ Y tế**.
>
> **Thứ hai**, khi vận hành, dữ liệu do chính bệnh nhân và bác sĩ tạo ra qua ứng dụng. Ngay lúc đăng ký, bệnh nhân **đồng ý riêng cho từng mục đích**, khám chữa bệnh và trợ lý AI, đúng tinh thần **Luật Bảo vệ dữ liệu cá nhân 2025**.
>
> **Thứ ba**, hệ thống có sẵn năng lực liên thông **HL7 v2, C-CDA, SMART Health Links**, nhưng nhóm chưa kết nối với bệnh viện thật, vì việc đó cần thỏa thuận pháp lý với cơ sở y tế."

### 5.2. Khi hội đồng hỏi sâu từng nguồn

**Về dữ liệu Synthea:**

- "Synthea do tổ chức MITRE phát triển, mã nguồn mở. Synthea mô phỏng diễn tiến bệnh theo các module lâm sàng dựa trên dịch tễ học: tăng huyết áp, đái tháo đường, hen… Mỗi bệnh nhân có lịch sử khám định kỳ, xét nghiệm, kê đơn nhất quán theo thời gian."
- "Nhóm cố định phiên bản v3.3.0, kiểm tra mã băm file tải về và cố định seed. Ai chạy lại script cũng ra đúng bộ dữ liệu đó, nên kết quả **tái lập được**."
- "Script nạp dữ liệu Việt hóa tên và địa chỉ, xóa các định danh kiểu Mỹ, gắn nhãn `HTEST`, chia gói dưới 1 MB để nạp bằng giao dịch FHIR. Nạp lỗi giữa chừng thì tự dọn và nạp lại, không để dữ liệu dở dang."
- "Số liệu thầy có thể kiểm tra trực tiếp trong database ngay bây giờ." → mở Phần 6.

**Về dữ liệu vận hành:**

- "Mỗi thao tác trên giao diện sinh ra đúng tài nguyên FHIR tương ứng. Ví dụ đặt lịch tạo `Appointment`, `Slot`, `Task`; chẩn đoán tạo `Condition` với mã ICD-10; kê đơn tạo `MedicationRequest`." → bảng ở mục 2.2.
- "Mọi lần sửa đều lưu thành phiên bản mới, mọi lần truy cập đều ghi AuditEvent."

**Về liên thông:**

- "Nền tảng có sẵn thư viện đọc HL7 v2, agent đặt tại viện để nhận bản tin qua MLLP, bộ chuyển đổi C-CDA và SMART Health Links. Đây là **năng lực kỹ thuật**. Nhóm nói rõ là **chưa nối với hệ thống của bệnh viện nào**, vì kết nối thật cần thỏa thuận xử lý dữ liệu, đánh giá tác động theo Luật Bảo vệ dữ liệu cá nhân, và cấu hình mapping riêng cho HIS của từng viện."

### 5.3. Tám câu hỏi khó

#### Câu 1. "Dữ liệu giả thì làm sao chứng minh hệ thống chạy được nghiệp vụ y tế phức tạp?"

> "Dữ liệu giả lập ở đây không phải vài dòng nhập tay. Đó là **254.550 bản ghi chuẩn FHIR** với đầy đủ quan hệ: một bệnh nhân có trung bình 56 lượt khám; mỗi lượt khám gắn với chẩn đoán SNOMED CT, kết quả xét nghiệm LOINC, đơn thuốc RxNorm, tiêm chủng CVX. Độ phức tạp về **cấu trúc và khối lượng** tương đương dữ liệu thật, nên chứng minh được ba điều:
>
> 1. **Đúng chuẩn:** server chấp nhận và kiểm tra hợp lệ toàn bộ dữ liệu theo FHIR R4.
> 2. **Chịu tải:** tìm kiếm trên gần 150 nghìn kết quả xét nghiệm vẫn nhanh nhờ chỉ mục PostgreSQL.
> 3. **Nghiệp vụ:** các luồng đặt lịch, xác nhận, tự hủy, đề xuất giờ khác có **kiểm thử tự động**, cả unit test lẫn kiểm thử đầu-cuối trên server thật.
>
> Đây cũng là cách các hệ thống y tế số làm: phát triển trên dữ liệu tổng hợp, chỉ đưa dữ liệu thật vào khi đã có khung pháp lý."

**Nếu bị hỏi tiếp "dữ liệu giả có thật không?":** "Thầy có thể chọn bất kỳ bệnh nhân nào, em mở hồ sơ 10 năm của người đó ngay." → Phần 6.

#### Câu 2. "Sao không xin dữ liệu bệnh viện đã ẩn danh hóa?"

> "Có ba lý do:
>
> - **Pháp lý:** từ 01/01/2026, Luật Bảo vệ dữ liệu cá nhân coi dữ liệu sức khỏe là **dữ liệu nhạy cảm**. Xin dữ liệu bệnh viện cần thỏa thuận chính thức, mục đích rõ ràng, thường cả sự đồng ý của người bệnh. Với đồ án sinh viên, việc này không khả thi trong thời gian làm đề tài.
> - **Ẩn danh hóa thật khó:** chỉ bỏ tên thì chưa đủ. Ngày sinh, địa chỉ, ngày khám, bệnh hiếm ghép lại vẫn có thể nhận ra người. Làm sai thì nhóm vô tình vi phạm luật.
> - **Không cần thiết cho mục tiêu đề tài:** mục tiêu là chứng minh **kiến trúc và nghiệp vụ** đúng chuẩn. Dữ liệu tổng hợp chuẩn FHIR đáp ứng đủ.
>
> Khi triển khai thật, hệ thống dùng dữ liệu phát sinh tại chính cơ sở đó, có Consent của từng bệnh nhân."

#### Câu 3. "Sao không dùng chuẩn XML BHYT của Bộ Y tế mà dùng FHIR R4?"

> "XML theo QĐ 130 và 4750 là **chuẩn báo cáo**: dùng để gửi dữ liệu chi phí khám chữa bệnh cho BHXH giám định và thanh toán. FHIR là **chuẩn lưu trữ và trao đổi lâm sàng**: mô tả đầy đủ bệnh nhân, lượt khám, chẩn đoán, xét nghiệm, thuốc, kèm quyền truy cập và lịch sử. Hai chuẩn phục vụ hai việc khác nhau, **không loại trừ nhau**.
>
> - Dữ liệu lưu bằng FHIR thì **sinh ra được** XML BHYT bằng một bộ chuyển đổi. Chiều ngược lại thì không đủ, vì XML BHYT thiếu nhiều thông tin lâm sàng.
> - FHIR là chuẩn quốc tế có hệ sinh thái lớn. Hướng chuyển đổi số y tế trên thế giới đều đi theo FHIR.
> - Nhóm ghi rõ adapter XML 130/4750 là **việc cần làm khi triển khai**. Mã ICD-10 tiếng Việt đã có sẵn, nên trường mã bệnh trong XML lấy thẳng từ `Condition`."

#### Câu 4. "AI có đọc dữ liệu bệnh nhân không? Làm sao chống rò rỉ dữ liệu ra LLM bên ngoài?"

> "**Có**, AI đọc dữ liệu để tóm tắt hồ sơ, đó là công dụng của nó. Nhóm kiểm soát bằng **năm lớp**:
>
> 1. **Đồng ý riêng:** bệnh nhân chưa đồng ý mục "trợ lý AI" thì hệ thống **từ chối** gửi hồ sơ cho AI, kèm thông báo "chưa đồng ý cho dùng trợ lý AI". Đồng ý này mặc định **không** chọn sẵn, tắt được bất cứ lúc nào.
> 2. **Không vượt quyền bác sĩ:** AI không kết nối thẳng database. AI chỉ gọi được một số công cụ cố định: tìm bệnh nhân, tìm hồ sơ, xem lịch hẹn, vẽ biểu đồ chỉ số, soạn nháp. Các công cụ này chạy **bằng phiên đăng nhập của bác sĩ**, nên AccessPolicy của bác sĩ vẫn áp dụng.
> 3. **Khóa API không nằm ở trình duyệt:** ứng dụng gọi qua operation `$ai` trên server của mình. Khóa API của nhà cung cấp LLM lưu trong `Project.secret` ở server.
> 4. **AI không tự ghi dữ liệu:** AI chỉ tạo **bản nháp** (lịch hẹn, việc cần làm, cập nhật hồ sơ). Bác sĩ bấm duyệt thì mới ghi, và mỗi lần duyệt ghi một AuditEvent.
> 5. **Chọn được nơi chạy mô hình:** server gọi bất kỳ API tương thích OpenAI. Đổi `LLM_BASE_URL` là trỏ được sang **mô hình tự host trong mạng bệnh viện**, khi đó dữ liệu không rời khỏi viện.
>
> Khi triển khai thật, nếu dùng LLM ở nước ngoài thì phải tuân thủ quy định chuyển dữ liệu ra nước ngoài của Luật Bảo vệ dữ liệu cá nhân và ký thỏa thuận xử lý dữ liệu. Phương án an toàn nhất là mô hình tự host."

**Nếu bị hỏi "đây có phải RAG không?":** "Đây là RAG dạng **truy xuất có cấu trúc qua công cụ**: AI gọi API FHIR để lấy đúng phần hồ sơ cần, thay vì tìm theo vector. Với dữ liệu y tế có cấu trúc, cách này chính xác hơn và kiểm soát quyền dễ hơn."

#### Câu 5. "Nhiều bệnh nhân đặt cùng một khung giờ thì xử lý tranh chấp thế nào?"

> "Việc đặt lịch chạy trong **một giao dịch PostgreSQL mức SERIALIZABLE**, mức cô lập cao nhất: kiểm tra khung giờ trống, tạo lịch hẹn, giữ chỗ, giao việc cho bác sĩ đều nằm trong một giao dịch. Hai người bấm cùng lúc thì database chỉ cho **một** giao dịch thành công. Người kia nhận ngay thông báo 'Giờ này không còn trống, vui lòng chọn giờ khác'. Không thể xảy ra hai lịch trùng một khung.
>
> Ngoài ra có luật chống giữ chỗ ảo: mỗi bệnh nhân tối đa 3 lịch chờ xác nhận; bác sĩ không xác nhận trong 60 phút thì worker nền **tự hủy và trả chỗ** cho người khác, có ghi AuditEvent."

Code: `packages/server/src/booking/create.ts` (`serializable: true`).

#### Câu 6. "Bác sĩ sửa nhầm chẩn đoán hoặc đơn thuốc thì dữ liệu cũ có mất dấu vết không?"

> "**Không mất.** FHIR server không ghi đè. Mỗi lần sửa tạo **một phiên bản mới** có mã phiên bản riêng, phiên bản cũ lưu trong bảng lịch sử. Xóa cũng chỉ đánh dấu đã xóa. Bất kỳ lúc nào cũng xem được: phiên bản trước nội dung gì, ai sửa, lúc nào. Đó là API `_history`, kèm AuditEvent ghi người thao tác và địa chỉ IP.
>
> Ví dụ ngay trong database demo: 600 Consent đã được sửa ngày một lần, và bảng lịch sử còn đủ 1.200 phiên bản."

Demo: mở một `Condition` hoặc `Consent` trong trang quản trị → tab **History**.

#### Câu 7. "Dữ liệu Synthea khác gì dữ liệu bệnh nhân Việt Nam thực tế?"

Câu này nên trả lời **thẳng thắn**, hội đồng đánh giá cao việc nhóm biết giới hạn của mình:

> "Có những khác biệt sau, nhóm đã biết và đã xử lý một phần:
>
> - **Mô hình bệnh tật:** Synthea mô phỏng theo dịch tễ của Mỹ. Tỷ lệ bệnh như béo phì, các bệnh nhiệt đới như sốt xuất huyết, cách điều trị và tên thuốc khác Việt Nam.
> - **Bộ mã:** chẩn đoán Synthea chủ yếu dùng SNOMED CT, thuốc dùng RxNorm. Ở Việt Nam, chẩn đoán dùng **ICD-10 tiếng Việt**, thuốc theo **danh mục thuốc của Bộ Y tế / BHXH**. Nhóm đã nạp ICD-10 tiếng Việt cho luồng chẩn đoán mới. Ánh xạ SNOMED → ICD-10 và RxNorm → danh mục thuốc Việt Nam là việc tiếp theo.
> - **Hành chính:** tên, địa chỉ, định danh đã được Việt hóa. Synthea không có số định danh cá nhân, mã thẻ BHYT. Nhóm không bịa các số này để tránh trùng với người thật.
> - **Quy trình:** không có quy trình BHYT, chuyển tuyến của Việt Nam. Nhóm đã bỏ phần hóa đơn bảo hiểm kiểu Mỹ.
>
> Vì vậy nhóm dùng Synthea để kiểm chứng **cấu trúc, khối lượng, hiệu năng và nghiệp vụ**, không dùng để rút ra kết luận y học về người Việt."

#### Câu 8. "Muốn triển khai thật ở một phòng khám hay bệnh viện Việt Nam thì còn thiếu gì?"

> "Nhóm chia thành bốn nhóm việc:
>
> 1. **Pháp lý:**
>    - Thỏa thuận với cơ sở y tế: ai là bên kiểm soát, ai là bên xử lý dữ liệu.
>    - Hồ sơ đánh giá tác động xử lý dữ liệu cá nhân.
>    - Quy chế bệnh án điện tử nội bộ theo Thông tư 13/2025/TT-BYT.
>    - Hợp đồng với nhà cung cấp hạ tầng và LLM.
> 2. **Tích hợp quốc gia:**
>    - **Chữ ký số** của tổ chức chứng thực (CA) được cấp phép cho bác sĩ.
>    - **VNeID** để định danh người bệnh.
>    - **Adapter XML 130/4750** để gửi dữ liệu BHYT.
>    - **Danh mục dùng chung** của BHXH: thuốc, dịch vụ kỹ thuật.
>    - Nạp **trọn bộ ICD-10** theo Thông tư 06/2026/TT-BYT: chỉ cần chạy lại script.
> 3. **Kỹ thuật vận hành:**
>    - Bật `strictMode` và kiểm tra bộ mã ở server.
>    - Lưu AuditEvent vào kho log bất biến.
>    - Phân quyền bác sĩ theo khoa thay vì quản trị.
>    - HTTPS, sao lưu, mã hóa dữ liệu.
>    - Kết nối HIS/LIS của viện qua agent HL7 v2.
> 4. **Con người:** đào tạo nhân viên, chạy song song với quy trình cũ một thời gian.
>
> Phần lõi, gồm dữ liệu chuẩn FHIR, phân quyền, đồng ý, lịch sử, đặt lịch và AI có kiểm soát, đã chạy và có kiểm thử. Phần còn thiếu chủ yếu là **tích hợp và pháp lý**, không phải làm lại hệ thống."

---

## Phần 6. Cheat-sheet khi demo

> **Lưu ý:** các mã `id` dưới đây là của máy demo đã nạp dữ liệu ngày 09/12/2026. Máy khác chạy lại script sẽ có `id` khác, nhưng tên và nội dung giống hệt. Riêng project "My Smart Hospital" giữ nguyên `id` `5a11967b-0147-4f46-b0f0-73fdbd96f1ba` trên mọi máy chạy `scripts/demo/setup.sh`.

### 6.1. Chuẩn bị trước buổi bảo vệ (khoảng 5 phút)

```sh
docker compose up -d                          # PostgreSQL 5432, Redis 6379
cd packages/server && npm run dev             # API server 8103, đã bật ghi AuditEvent
cd apps/patient && npm run dev                # 3001
cd apps/doctor  && npm run dev                # 3002
cd packages/app && npm run dev                # 3000 (trang quản trị)
```

- Trong `.env` của `apps/patient` và `apps/doctor`, đặt `MEDPLUM_BASE_URL=http://localhost:8103/`.
- Với `apps/patient`, thêm `MEDPLUM_PROJECT_ID=5a11967b-0147-4f46-b0f0-73fdbd96f1ba`, tức project "My Smart Hospital", để đăng nhập và đăng ký mới vào đúng project.
- **Tập dượt trước** luồng đăng ký mới trên máy demo, vì đăng ký có bước reCAPTCHA. Nếu reCAPTCHA không chạy trên localhost, demo Consent bằng tài khoản bệnh nhân mẫu ở trang *Quyền riêng tư* (mục 6.3).

### 6.2. Tài khoản mẫu

| Vai trò | Email | Mật khẩu | Ghi chú |
| --- | --- | --- | --- |
| Quản trị project | `quantri@example.com` | `Demo-CS4-2026` | Trang quản trị (3000) và app bác sĩ (3002) |
| Bác sĩ | `ngoc.phan@example.com` (và 11 bác sĩ khác) | `Demo-CS4-2026` | App bác sĩ (3002). Ngọc có bệnh nhân Synthea **Phạm Trọng Vinh** (sinh 1984): hơn 400 lượt khám trong 10 năm |
| Bệnh nhân | `benhnhan01@example.com` … `benhnhan35@example.com` | `Demo-CS4-2026` | App bệnh nhân (3001): lịch hẹn, chat với bác sĩ chính, phiếu hỏi |
| Super admin | `admin@example.com` | `medplum_admin` | Quản trị toàn hệ thống. Chỉ dùng khi cần |

Danh sách đủ tài khoản: [scripts/demo/README.md](../scripts/demo/README.md). Mật khẩu chỉ dùng cho máy demo local; đổi bằng biến `DEMO_PASSWORD` khi chạy `scripts/demo/setup.sh`.

### 6.3. "Chỉ cho tôi xem…" — mở trong 10 giây

| Thầy yêu cầu | Mở ở đâu |
| --- | --- |
| **Màn hình đồng ý khi đăng ký** | http://localhost:3001/register → bước 1/2: hai hộp kiểm, mục khám chữa bệnh "Bắt buộc", mục AI "Không bắt buộc" |
| **Bệnh nhân rút lại đồng ý AI** | Đăng nhập `benhnhan10@example.com` (Phạm Thế Hiển, bác sĩ chính là Ngọc) ở :3001 → *Tài khoản → Quyền riêng tư* → tắt "trợ lý AI" |
| **AI bị chặn khi chưa đồng ý** | Sau bước trên, ở app bác sĩ :3002 → *Spaces* → đăng nhập Ngọc, hỏi AI về bệnh nhân Phạm Thế Hiển → AI báo bệnh nhân chưa đồng ý (cần cấu hình khóa LLM cho project). Bật lại đồng ý sau khi demo |
| **Consent lưu trong hệ thống** | Trang quản trị :3000 → `Consent` → lọc theo bệnh nhân → tab **JSON** (xem `provision.type`, `sourceAttachment` chứa nguyên văn điều khoản) → tab **History** |
| **Mã ICD-10 tiếng Việt** | App bác sĩ → mở hồ sơ bệnh nhân → thêm chẩn đoán → gõ `tang huyet ap` hoặc `J02` |
| **Danh mục ICD-10 trong database** | Trang quản trị → `CodeSystem` → mục có URL `http://hl7.org/fhir/sid/icd-10` (89 mã) |
| **Dữ liệu Synthea, số lượng** | Trang quản trị → lọc `Patient` theo tag `synthea` (300), `Encounter` (khoảng 21.000)… hoặc dùng API ở mục 6.4 |
| **Hồ sơ 10 năm của một bệnh nhân** | App bác sĩ (đăng nhập Ngọc) → `Patient` → Phạm Trọng Vinh → các tab lượt khám, xét nghiệm, thuốc |
| **Phân quyền bệnh nhân** | Trang quản trị → `AccessPolicy` → "Default Patient Access Policy" |
| **AuditEvent** | Terminal đang chạy server: tìm dòng có `"resourceType":"AuditEvent"`. AuditEvent tự hủy lịch: trang quản trị (super admin) → `AuditEvent` |
| **Lịch sử chỉnh sửa** | Trang quản trị → mở bất kỳ `Condition` / `Consent` → tab **History** |
| **Code chống trùng lịch** | `packages/server/src/booking/create.ts`, tìm `serializable: true` |
| **Code chặn AI khi chưa đồng ý** | `apps/doctor/src/utils/aiConsent.ts` |

### 6.4. Truy vấn API

Lấy access token:

1. Đăng nhập trang quản trị bằng tài khoản bác sĩ.
2. Vào *Project → Clients → New* (http://localhost:3000/admin/clients/new), tạo một client.
3. Chạy:

```sh
TOKEN=$(curl -s -u "<client_id>:<client_secret>" -d grant_type=client_credentials \
  http://localhost:8103/oauth2/token | jq -r .access_token)
H="Authorization: Bearer $TOKEN"
```

| Mục đích | Lệnh |
| --- | --- |
| Đếm bệnh nhân giả lập (nhãn HTEST) | `curl -H "$H" "http://localhost:8103/fhir/R4/Patient?_security=http://terminology.hl7.org/CodeSystem/v3-ActReason\|HTEST&_summary=count"` |
| Đếm lượt khám, xét nghiệm, đơn thuốc | `curl -H "$H" "http://localhost:8103/fhir/R4/Encounter?_summary=count"` (đổi `Encounter` thành `Observation`, `MedicationRequest`, `Condition`) |
| Consent của bệnh nhân mẫu | `curl -H "$H" "http://localhost:8103/fhir/R4/Consent?patient=Patient/02fa4c03-4a52-4838-9db6-cc5d01130159"` |
| Lịch sử một Consent | `curl -H "$H" "http://localhost:8103/fhir/R4/Consent/<id>/_history"` |
| Tra ICD-10 tiếng Việt | `curl -H "$H" "http://localhost:8103/fhir/R4/ValueSet/\$expand?url=https://foomedical.example.com/fhir/ValueSet/icd10-vn&filter=tang%20huyet%20ap"` |
| Danh mục ICD-10 | `curl -H "$H" "http://localhost:8103/fhir/R4/CodeSystem?url=http://hl7.org/fhir/sid/icd-10"` |
| Toàn bộ hồ sơ một bệnh nhân | `curl -H "$H" "http://localhost:8103/fhir/R4/Patient/02fa4c03-4a52-4838-9db6-cc5d01130159/\$everything"` |
| Điều khoản đồng ý (công khai) | `curl http://localhost:8103/consent/terms` |

### 6.5. Mở thẳng database

```sh
docker compose exec postgres psql -U medplum -d medplum
```

```sql
-- Số bản ghi giả lập theo loại (project demo)
SELECT 'Patient' t, count(*) FROM "Patient" WHERE "projectId"='5a11967b-0147-4f46-b0f0-73fdbd96f1ba' AND NOT deleted
UNION ALL SELECT 'Encounter', count(*) FROM "Encounter" WHERE "projectId"='5a11967b-0147-4f46-b0f0-73fdbd96f1ba' AND NOT deleted
UNION ALL SELECT 'Observation', count(*) FROM "Observation" WHERE "projectId"='5a11967b-0147-4f46-b0f0-73fdbd96f1ba' AND NOT deleted;

-- Một Consent dạng JSON: tài nguyên lưu nguyên văn trong cột content
SELECT content FROM "Consent" WHERE NOT deleted LIMIT 1;

-- Lịch sử phiên bản: mỗi Consent có 2 phiên bản
SELECT id, count(*) AS versions FROM "Consent_History" GROUP BY id LIMIT 5;

-- Danh mục ICD-10 tiếng Việt
SELECT content::jsonb->'concept'->0 FROM "CodeSystem" WHERE content::jsonb->>'url'='http://hl7.org/fhir/sid/icd-10' AND "projectId"='5a11967b-0147-4f46-b0f0-73fdbd96f1ba';
```

Điểm nên nói khi mở database: mỗi tài nguyên là **một dòng**. Cột `content` giữ nguyên JSON FHIR. Các cột còn lại (`patient`, `code`, `date`, `compartments`…) là **chỉ mục tìm kiếm** được tính tự động. Bảng `..._History` giữ mọi phiên bản.

---

## Phụ lục. Thuật ngữ và nguồn tham khảo

### Thuật ngữ

| Thuật ngữ | Giải thích ngắn |
| --- | --- |
| FHIR | Fast Healthcare Interoperability Resources: chuẩn dữ liệu y tế của HL7, dạng tài nguyên + REST API |
| Tài nguyên (resource) | Một đơn vị dữ liệu FHIR: `Patient`, `Encounter`, `Condition`… |
| `StructureDefinition` | Định nghĩa cấu trúc và ràng buộc của một loại tài nguyên |
| `CodeSystem` / `ValueSet` | Danh mục mã / tập mã được phép dùng ở một chỗ |
| `$expand` | API liệt kê và tìm kiếm mã trong một ValueSet |
| Ngăn bệnh nhân (Patient compartment) | Mọi tài nguyên thuộc về một bệnh nhân |
| `AccessPolicy` | Chính sách phân quyền: ai được đọc, ghi loại dữ liệu nào |
| `Consent` | Tài nguyên ghi nhận sự đồng ý của bệnh nhân |
| `AuditEvent` | Bản ghi nhật ký một lần truy cập |
| `_history` | Lịch sử các phiên bản của một tài nguyên |
| HL7 v2 | Chuẩn bản tin text ngăn bằng `\|`, dùng nhiều giữa máy xét nghiệm và HIS |
| MLLP | Giao thức TCP để truyền bản tin HL7 v2 |
| C-CDA | Chuẩn tài liệu lâm sàng dạng XML |
| SMART Health Links | Chia sẻ hồ sơ mã hóa qua link hoặc QR |
| Synthea | Công cụ sinh bệnh nhân giả lập theo FHIR |
| `HTEST` | Nhãn bảo mật HL7 đánh dấu "dữ liệu sức khỏe dùng để thử" |
| SERIALIZABLE | Mức cô lập giao dịch cao nhất của database, chống tranh chấp |
| BullMQ | Thư viện hàng đợi tác vụ nền chạy trên Redis |
| LLM | Mô hình ngôn ngữ lớn |
| RAG | Truy xuất dữ liệu liên quan rồi đưa cho LLM để trả lời |

### Nguồn tham khảo

- Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15: [Công báo](https://congbaocdn.chinhphu.vn/CongBaoCP/VanBan/2025/6/45578/57730-1-2025971-97291-2025-qh15.pdf), [Thư viện Pháp luật](https://thuvienphapluat.vn/van-ban/Bo-may-hanh-chinh/Luat-Bao-ve-du-lieu-ca-nhan-2025-so-91-2025-QH15-625628.aspx)
- Nghị định 356/2025/NĐ-CP: [Thư viện Pháp luật](https://thuvienphapluat.vn/van-ban/Quyen-dan-su/Nghi-dinh-356-2025-ND-CP-huong-dan-Luat-Bao-ve-du-lieu-ca-nhan-687428.aspx), [tóm tắt của PwC](https://www.pwc.com/vn/vn/publications/legal-news-brief/20260128-new-rules-personal-data-protection.html)
- Thông tư 13/2025/TT-BYT: [LuatVietnam](https://luatvietnam.vn/y-te/thong-tu-13-2025-tt-byt-huong-dan-trien-khai-ho-so-benh-an-dien-tu-tu-bo-y-te-402396-d1.html), [VnEconomy](https://vneconomy.vn/cac-benh-vien-trien-khai-ho-so-benh-an-dien-tu-cham-nhat-vao-ngay-30-9-2025.htm)
- Quyết định 4469/QĐ-BYT: [toàn văn PDF](https://static.luatvietnam.vn/tai-file-quyet-dinh-4469-phan-loai-quoc-te-ma-hoa-benh-tat-nguyen-nhan-tu-vong-icd-10-193069-d1/uploaded/VIETLAWFILE/2020/10/4469_QD-BYT_281020170630_unzip/4469_qd_byt.pdf)
- Thông tư 06/2026/TT-BYT: [Thư viện Pháp luật](https://thuvienphapluat.vn/van-ban/The-thao-Y-te/Thong-tu-06-2026-TT-BYT-ma-hoa-benh-tat-nguyen-nhan-tu-vong-theo-ICD-10-562759.aspx), [Công văn 4059/BYT-BH](https://kcb.vn/tin-tuc/cong-van-so-4059-byt-bh-trien-khai-thong-tu-06-2026-tt-byt-quy-dinh-ma-hoa-benh-tat-theo-icd-10.html)
- Quyết định 586/QĐ-BYT: [LuatVietnam](https://luatvietnam.vn/y-te/quyet-dinh-586-qd-byt-2026-phe-duyet-ke-hoach-trien-khai-ho-so-benh-an-dien-tu-toan-quoc-427964-d1.html)
- Quyết định 965/QĐ-BYT: [LuatVietnam](https://luatvietnam.vn/y-te/quyet-dinh-965-qd-byt-2026-phe-duyet-ke-hoach-trien-khai-ho-so-benh-an-dien-tu-toan-quoc-431556-d1.html)
- Quyết định 130/QĐ-BYT và 4750/QĐ-BYT: [LuatVietnam – QĐ 130](https://luatvietnam.vn/y-te/quyet-dinh-130-qd-byt-241607-d1.html)
- Tra cứu ICD-10 của Bộ Y tế: https://icd10.kcb.vn/
- HL7 FHIR R4: https://hl7.org/fhir/R4/
- Synthea: https://github.com/synthetichealth/synthea
