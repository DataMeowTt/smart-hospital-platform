# Dữ liệu demo: project "My Smart Hospital"

Dựng lại đúng project demo của nhóm trên máy mới, bằng một lệnh. Cần API server đang chạy (`npm run dev` trong `packages/server`) và Java 17+:

```sh
scripts/demo/setup.sh
```

Script làm 4 bước, bước nào đã xong thì bỏ qua, nên bị ngắt giữa chừng cứ chạy lại:

1. **Project "My Smart Hospital"** từ [`snapshot.json`](snapshot.json): 13 bác sĩ, 36 bệnh nhân có tài khoản, lịch làm việc, lịch hẹn (đã khám, không đến, sắp tới, chờ xác nhận), chat, phiếu hỏi, đơn thuốc, xét nghiệm, quyền truy cập. Giữ nguyên id project `5a11967b-0147-4f46-b0f0-73fdbd96f1ba`. Mọi mốc thời gian được dời theo ngày chạy, nên lịch "sắp tới" vẫn là sắp tới.
2. **300 bệnh nhân Synthea** (10 năm lịch sử, khoảng 330.000 bản ghi) nạp vào chính project này, bằng `scripts/synthea/`. Mất khoảng 15 phút.
3. **Danh mục ICD-10 tiếng Việt.**
4. **Bác sĩ chính** cho từng bệnh nhân Synthea, giống máy đã xuất snapshot. 569 bác sĩ giả lập của Synthea được để `active: false`: vẫn hiện trong lịch sử khám nhưng không có trong danh sách bệnh nhân chọn bác sĩ.

Sau đó đặt `MEDPLUM_PROJECT_ID=5a11967b-0147-4f46-b0f0-73fdbd96f1ba` trong `apps/patient/.env`.

## Tài khoản

Mật khẩu của mọi tài khoản: `Demo-CS4-2026` (đổi bằng biến `DEMO_PASSWORD` khi chạy `setup.sh`). Chỉ dùng cho máy demo.

| Vai trò | Họ tên | Email | Bác sĩ chính |
|---|---|---|---|
| Quản trị project (bác sĩ) | Trần Anh Tuấn | quantri@example.com | |
| Bệnh nhân | Tuan Tran Anh | benhnhan@example.com | Phan Thị Bích Ngọc |
| Bác sĩ | Nguyễn Minh An | an.nguyen@example.com | |
| Bác sĩ | Trần Thị Thu Hà | ha.tran@example.com | |
| Bác sĩ | Lê Quang Huy | huy.le@example.com | |
| Bác sĩ | Phan Thị Bích Ngọc | ngoc.phan@example.com | |
| Bác sĩ | Phạm Ngọc Lan | lan.pham@example.com | |
| Bác sĩ | Hoàng Đức Thắng | thang.hoang@example.com | |
| Bác sĩ | Vũ Thị Mai Hương | huong.vu@example.com | |
| Bác sĩ | Đặng Quốc Bảo | bao.dang@example.com | |
| Bác sĩ | Bùi Thanh Tâm | tam.bui@example.com | |
| Bác sĩ | Đỗ Hải Yến | yen.do@example.com | |
| Bác sĩ | Ngô Gia Khánh | khanh.ngo@example.com | |
| Bác sĩ | Dương Tuấn Kiệt | kiet.duong@example.com | |
| Bệnh nhân | Dương Minh Châu | benhnhan01@example.com | Nguyễn Minh An |
| Bệnh nhân | Vũ Bảo Lâm | benhnhan02@example.com | Nguyễn Minh An |
| Bệnh nhân | Đỗ Văn Tài | benhnhan03@example.com | Nguyễn Minh An |
| Bệnh nhân | Đỗ Quỳnh Anh | benhnhan04@example.com | Trần Thị Thu Hà |
| Bệnh nhân | Dương Văn Tài | benhnhan05@example.com | Trần Thị Thu Hà |
| Bệnh nhân | Lê Bảo Lâm | benhnhan06@example.com | Trần Thị Thu Hà |
| Bệnh nhân | Phạm Quốc Việt | benhnhan07@example.com | Lê Quang Huy |
| Bệnh nhân | Bùi Thành Đạt | benhnhan08@example.com | Lê Quang Huy |
| Bệnh nhân | Nguyễn Trung Kiên | benhnhan09@example.com | Lê Quang Huy |
| Bệnh nhân | Phạm Thế Hiển | benhnhan10@example.com | Phan Thị Bích Ngọc |
| Bệnh nhân | Nguyễn Thị Thảo | benhnhan11@example.com | Phan Thị Bích Ngọc |
| Bệnh nhân | Lê Minh Khoa | benhnhan12@example.com | Phạm Ngọc Lan |
| Bệnh nhân | Đỗ Minh Tuấn | benhnhan13@example.com | Phạm Ngọc Lan |
| Bệnh nhân | Dương Quốc Việt | benhnhan14@example.com | Phạm Ngọc Lan |
| Bệnh nhân | Bùi Minh Châu | benhnhan15@example.com | Hoàng Đức Thắng |
| Bệnh nhân | Lê Công Sơn | benhnhan16@example.com | Hoàng Đức Thắng |
| Bệnh nhân | Đỗ Thị Lan | benhnhan17@example.com | Hoàng Đức Thắng |
| Bệnh nhân | Trần Văn Hùng | benhnhan18@example.com | Vũ Thị Mai Hương |
| Bệnh nhân | Bùi Quốc Việt | benhnhan19@example.com | Vũ Thị Mai Hương |
| Bệnh nhân | Phan Thế Hiển | benhnhan20@example.com | Vũ Thị Mai Hương |
| Bệnh nhân | Dương Đình Phong | benhnhan21@example.com | Đặng Quốc Bảo |
| Bệnh nhân | Lý Minh Tuấn | benhnhan22@example.com | Đặng Quốc Bảo |
| Bệnh nhân | Phan Bảo Ngọc | benhnhan23@example.com | Đặng Quốc Bảo |
| Bệnh nhân | Dương Thế Hiển | benhnhan24@example.com | Bùi Thanh Tâm |
| Bệnh nhân | Phạm Gia Bảo | benhnhan25@example.com | Bùi Thanh Tâm |
| Bệnh nhân | Bùi Quang Vinh | benhnhan26@example.com | Bùi Thanh Tâm |
| Bệnh nhân | Dương Thị Lan | benhnhan27@example.com | Đỗ Hải Yến |
| Bệnh nhân | Hồ Văn Hùng | benhnhan28@example.com | Đỗ Hải Yến |
| Bệnh nhân | Võ Diệu Linh | benhnhan29@example.com | Đỗ Hải Yến |
| Bệnh nhân | Trịnh Văn Nam | benhnhan30@example.com | Ngô Gia Khánh |
| Bệnh nhân | Hồ Quỳnh Anh | benhnhan31@example.com | Ngô Gia Khánh |
| Bệnh nhân | Bùi Thị Lan | benhnhan32@example.com | Ngô Gia Khánh |
| Bệnh nhân | Vũ Diệu Linh | benhnhan33@example.com | Dương Tuấn Kiệt |
| Bệnh nhân | Đặng Thanh Hằng | benhnhan34@example.com | Dương Tuấn Kiệt |
| Bệnh nhân | Vũ Quốc Việt | benhnhan35@example.com | Dương Tuấn Kiệt |

- Bác sĩ đăng nhập app bác sĩ (http://localhost:3002). `quantri@example.com` vào được cả trang quản trị (http://localhost:3000).
- Bệnh nhân đăng nhập app bệnh nhân (http://localhost:3001).
- Siêu quản trị toàn hệ thống: `admin@example.com` / `medplum_admin`, do server tạo ở lần chạy đầu.
- Ngoài 36 bệnh nhân trên, mỗi bác sĩ còn khoảng 25 bệnh nhân Synthea (không có tài khoản đăng nhập).

## Cập nhật snapshot

Khi dữ liệu demo trên máy mình đã ổn và muốn chia sẻ cho cả nhóm:

```sh
cd packages/server && npx tsx ../../scripts/demo/export-snapshot.mts
```

Snapshot không chứa mật khẩu, và mọi email không phải `@example.com` được thay bằng email giả (`quantri@`, `bacsi@`, `benhnhan@example.com`), nên không có thông tin cá nhân thật nào lên git. Dữ liệu Synthea không nằm trong snapshot vì script nạp tạo lại được.
