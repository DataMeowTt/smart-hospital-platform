// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0

/** Resource types, field names and status values. One "English | Vietnamese" pair per line, case-insensitive. */
export const FIELD_TEXT = `
AccessPolicy | Chính sách truy cập
Account | Tài khoản
ActivityDefinition | Định nghĩa hoạt động
AllergyIntolerance | Dị ứng
Appointment | Lịch hẹn
AppointmentResponse | Phản hồi lịch hẹn
AsyncJob | Tác vụ nền
AuditEvent | Nhật ký kiểm tra
BodyStructure | Cấu trúc cơ thể
CarePlan | Kế hoạch chăm sóc
CareTeam | Nhóm chăm sóc
ChargeItem | Khoản phí
Claim | Yêu cầu bảo hiểm
ClaimResponse | Phản hồi yêu cầu bảo hiểm
ClientApplication | Ứng dụng kết nối
ClinicalImpression | Nhận định lâm sàng
Communication | Tin nhắn
CommunicationRequest | Yêu cầu liên lạc
Composition | Văn bản lâm sàng
Condition | Chẩn đoán
Consent | Giấy đồng ý
Contract | Hợp đồng
Coverage | Bảo hiểm
Device | Thiết bị
DeviceRequest | Yêu cầu thiết bị
DiagnosticReport | Kết quả xét nghiệm
DocumentReference | Tài liệu
DomainConfiguration | Cấu hình tên miền
Encounter | Lượt khám
Endpoint | Điểm kết nối
EpisodeOfCare | Đợt chăm sóc
FamilyMemberHistory | Tiền sử gia đình
Flag | Cảnh báo
Goal | Mục tiêu
HealthcareService | Dịch vụ y tế
ImagingStudy | Chẩn đoán hình ảnh
Immunization | Tiêm chủng
InsurancePlan | Gói bảo hiểm
Invoice | Hóa đơn
Location | Địa điểm
Login | Lượt đăng nhập
Measure | Chỉ số đánh giá
MeasureReport | Báo cáo chỉ số
Media | Hình ảnh
Medication | Thuốc
MedicationAdministration | Lần dùng thuốc
MedicationDispense | Cấp phát thuốc
MedicationKnowledge | Thông tin thuốc
MedicationRequest | Đơn thuốc
MedicationStatement | Khai báo dùng thuốc
NutritionOrder | Chỉ định dinh dưỡng
Observation | Chỉ số sức khỏe
ObservationDefinition | Định nghĩa chỉ số
OperationOutcome | Kết quả thao tác
Organization | Tổ chức
OrganizationAffiliation | Liên kết tổ chức
Patient | Bệnh nhân
PaymentNotice | Thông báo thanh toán
Person | Người
PlanDefinition | Mẫu kế hoạch
Practitioner | Bác sĩ
PractitionerRole | Vai trò bác sĩ
Procedure | Thủ thuật
Project | Dự án
ProjectMembership | Thành viên dự án
Provenance | Nguồn gốc dữ liệu
Questionnaire | Biểu mẫu
QuestionnaireResponse | Câu trả lời biểu mẫu
RelatedPerson | Người thân
RequestGroup | Nhóm yêu cầu
RiskAssessment | Đánh giá nguy cơ
Schedule | Lịch làm việc
SearchParameter | Tham số tìm kiếm
ServiceRequest | Chỉ định
Slot | Khung giờ
Specimen | Mẫu bệnh phẩm
SpecimenDefinition | Định nghĩa mẫu bệnh phẩm
StructureDefinition | Định nghĩa cấu trúc
Subscription | Đăng ký nhận sự kiện
Substance | Chất
Task | Công việc
User | Người dùng
UserConfiguration | Cấu hình người dùng
UserSecurityRequest | Yêu cầu bảo mật
ValueSet | Bộ giá trị
VisionPrescription | Đơn kính
Patients | Bệnh nhân
Practitioners | Bác sĩ
Organizations | Tổ chức
Projects | Dự án
Service Request | Chỉ định
Service Requests | Chỉ định
Diagnostic Reports | Kết quả xét nghiệm
Questionnaires | Biểu mẫu
Last Updated | Cập nhật lần cuối
Version Id | Mã phiên bản
Resource Type | Loại bản ghi
Meta | Siêu dữ liệu
Implicit Rules | Quy tắc ngầm định
Contained | Bản ghi đính kèm
Modifier Extension | Phần mở rộng thay đổi nghĩa
Identifier | Mã định danh
Identifiers | Mã định danh
System | Hệ thống
Value | Giá trị
Use | Mục đích dùng
Rank | Thứ tự ưu tiên
Period | Thời gian
Assigner | Nơi cấp
Active | Đang hoạt động
Name | Tên
Names | Tên
Telecom | Liên hệ
Phone | Điện thoại
Phone Number | Số điện thoại
Fax | Fax
SMS | Tin nhắn SMS
Pager | Máy nhắn tin
Gender | Giới tính
Birth Date | Ngày sinh
Birthdate | Ngày sinh
Birth Sex | Giới tính khi sinh
Death Date | Ngày mất
Deceased | Đã mất
Address | Địa chỉ
Address City | Thành phố
Address State | Tỉnh/Thành
Address Country | Quốc gia
Address Postalcode | Mã bưu chính
Address Postal Code | Mã bưu chính
Address Use | Mục đích dùng địa chỉ
District | Quận/Huyện
Country | Quốc gia
Marital Status | Tình trạng hôn nhân
Multiple Birth | Sinh đôi/sinh ba
Photo | Ảnh
Contact | Người liên hệ
Contacts | Người liên hệ
Relationship | Quan hệ
Preferred | Ưu tiên
General Practitioner | Bác sĩ chính
Managing Organization | Tổ chức quản lý
Link | Liên kết
Links | Liên kết
Race | Chủng tộc
Ethnicity | Dân tộc
Gender Identity | Bản dạng giới
Tribal Affiliation | Bộ tộc
Phonetic | Phiên âm
Qualification | Bằng cấp
Issuer | Nơi cấp
Alias | Tên khác
Part Of | Thuộc về
Partof | Thuộc về
Instantiates Canonical | Theo mẫu chuẩn
Instantiates Uri | Theo mẫu (URI)
Based On | Dựa trên
Replaces | Thay thế cho
Requisition | Mã phiếu chỉ định
Intent | Mục đích
Priority | Mức ưu tiên
Do Not Perform | Không thực hiện
Order Detail | Chi tiết chỉ định
Order Status | Trạng thái chỉ định
Occurrence | Thời điểm thực hiện
As Needed | Khi cần
Requester | Người yêu cầu
Performer Type | Loại người thực hiện
Location Code | Mã địa điểm
Location Reference | Địa điểm
Reason Code | Lý do
Reason Reference | Bản ghi lý do
Reason | Lý do
Supporting Info | Thông tin bổ sung
Supporting Information | Thông tin bổ sung
Body Site | Vị trí cơ thể
Note | Ghi chú
Notes | Ghi chú
Patient Instruction | Hướng dẫn cho bệnh nhân
Relevant History | Lịch sử liên quan
Effective | Thời điểm có hiệu lực
Effective Date Time | Thời điểm đo
Effective Period | Khoảng thời gian hiệu lực
Results Interpreter | Người đọc kết quả
Result | Kết quả
Results | Kết quả
Imaging Study | Chẩn đoán hình ảnh
Conclusion Code | Mã kết luận
Presented Form | Tài liệu kết quả
Derived From | Lấy từ
Experimental | Thử nghiệm
Subject Type | Loại đối tượng
Publisher | Đơn vị phát hành
Use Context | Bối cảnh sử dụng
Jurisdiction | Phạm vi áp dụng
Purpose | Mục đích
Copyright | Bản quyền
Approval Date | Ngày duyệt
Last Review Date | Ngày xem lại gần nhất
Effective Period Start | Bắt đầu hiệu lực
Item | Mục
Items | Mục
Link Id | Mã mục
Definition | Định nghĩa
Enable When | Điều kiện hiển thị
Enable Behavior | Cách xét điều kiện
Repeats | Lặp lại
Max Length | Độ dài tối đa
Answer Value Set | Bộ giá trị trả lời
Answer Option | Lựa chọn trả lời
Initial | Giá trị ban đầu
Operator | Phép so sánh
Answer | Câu trả lời
Authored | Ngày lập
Authored On | Ngày lập
Source | Nguồn
Focus | Trọng tâm
Data Absent Reason | Lý do thiếu dữ liệu
Component | Thành phần
Has Member | Gồm các chỉ số
Low | Thấp
High | Cao
Normal | Bình thường
Applies To | Áp dụng cho
Comparator | So sánh
Cancelation Reason | Lý do hủy
Cancellation Reason | Lý do hủy
Service Category | Nhóm dịch vụ
Service Type | Loại dịch vụ
Specialty | Chuyên khoa
Appointment Type | Loại lịch hẹn
Minutes Duration | Thời lượng (phút)
Comment | Ghi chú
Participant | Người tham gia
Participants | Người tham gia
Requested Period | Thời gian yêu cầu
Actor | Người tham gia
Planning Horizon | Phạm vi lịch
Overbooked | Đặt quá số chỗ
Class | Loại
Status History | Lịch sử trạng thái
Class History | Lịch sử loại
Episode Of Care | Đợt chăm sóc
Diagnosis | Chẩn đoán
Hospitalization | Nhập viện
Length | Thời lượng
Service Provider | Nơi cung cấp dịch vụ
Verification Status | Trạng thái xác minh
Severity | Mức độ
Abatement | Thời điểm khỏi
Recorded Date | Ngày ghi nhận
Recorder | Người ghi nhận
Asserter | Người xác nhận
Stage | Giai đoạn
Criticality | Mức nguy hiểm
Last Occurrence | Lần gần nhất
Manifestation | Biểu hiện
Exposure Route | Đường tiếp xúc
Status Reason | Lý do trạng thái
Reported | Do người khác báo
Dosage Instruction | Hướng dẫn dùng thuốc
Dispense Request | Yêu cầu cấp thuốc
Substitution | Thay thế thuốc
Prior Prescription | Đơn thuốc trước
Course Of Therapy Type | Loại liệu trình
Sent | Đã gửi
Received | Đã nhận
Recipient | Người nhận
Sender | Người gửi
Topic | Chủ đề
Medium | Hình thức
In Response To | Trả lời cho
About | Liên quan đến
Vaccine Code | Vắc xin
Lot Number | Số lô
Manufacturer | Nhà sản xuất
Expiration Date | Hạn dùng
Primary Source | Nguồn trực tiếp
Site | Vị trí
Route | Đường dùng
Dose Quantity | Liều lượng
Activity | Hoạt động
Contributor | Người đóng góp
Owner | Người phụ trách
Business Status | Trạng thái xử lý
Execution Period | Thời gian thực hiện
Last Modified | Sửa lần cuối
Last Modified Date | Ngày sửa lần cuối
Restriction | Giới hạn
Restrictions | Giới hạn
Input | Đầu vào
For | Dành cho
Policy Holder | Chủ hợp đồng
Subscriber | Người mua bảo hiểm
Subscriber Id | Mã người mua bảo hiểm
Beneficiary | Người thụ hưởng
Dependent | Người phụ thuộc
Payor | Bên chi trả
Order | Thứ tự
Network | Mạng lưới
Provided By | Đơn vị cung cấp
Available Time | Giờ làm việc
Not Available | Giờ nghỉ
Availability Exceptions | Ngoại lệ giờ làm việc
Extra Details | Thông tin thêm
Super Admin | Quản trị hệ thống
Strict Mode | Chế độ kiểm tra chặt
Features | Tính năng
Default Patient Access Policy | Chính sách truy cập mặc định cho bệnh nhân
Default Access Policy | Chính sách truy cập mặc định
Setting | Cài đặt
Secret | Khóa bí mật
System Setting | Cài đặt hệ thống
System Secret | Khóa bí mật hệ thống
Exporting Project | Dự án chia sẻ
Invited By | Người mời
External Id | Mã bên ngoài
Access | Quyền truy cập
Compartment | Phạm vi dữ liệu
Criteria | Điều kiện
Readonly | Chỉ đọc
Hidden Fields | Trường bị ẩn
Readonly Fields | Trường chỉ đọc
Write Constraint | Điều kiện ghi
Ip Access Rule | Quy tắc IP
Channel | Kênh
Channel Type | Loại kênh
Header | Tiêu đề gửi kèm
Runtime Version | Phiên bản chạy
Timeout | Thời gian chờ
Memory | Bộ nhớ
Run As User | Chạy với quyền người dùng
Audit Event Trigger | Điều kiện ghi nhật ký
Audit Event Destination | Nơi ghi nhật ký
Cron | Lịch chạy
Source Code | Mã nguồn
Executable Code | Mã đã biên dịch
Public Webhook | Webhook công khai
Redirect Uris | Địa chỉ chuyển hướng
Launch Uri | Địa chỉ khởi chạy
Pkce Optional | Không bắt buộc PKCE
Identity Provider | Nhà cung cấp danh tính
Menu | Menu
Option | Tùy chọn
Email Verified | Đã xác minh email
Mfa Enrolled | Đã bật xác thực nhiều lớp
Content Type | Loại nội dung
Creation | Ngày tạo
Start | Bắt đầu
End | Kết thúc
Version | Phiên bản
Url | Địa chỉ web
Uri | Địa chỉ URI
Data | Dữ liệu
Kind | Loại
Content | Nội dung
Context | Bối cảnh
Outcome | Kết quả
Progress | Tiến độ
Procedures | Thủ thuật
Encounters | Lượt khám
Appointments | Lịch hẹn
male | Nam
female | Nữ
other | Khác
unknown | Không rõ
usual | Thường dùng
official | Chính thức
nickname | Biệt danh
anonymous | Ẩn danh
old | Cũ
maiden | Tên trước khi kết hôn
work | Cơ quan
mobile | Di động
home | Nhà riêng
billing | Thanh toán
postal | Nhận thư
physical | Nơi ở
both | Cả hai
secondary | Phụ
draft | Bản nháp
inactive | Ngừng hoạt động
on-hold | Tạm dừng
revoked | Đã thu hồi
completed | Hoàn thành
entered-in-error | Nhập nhầm
registered | Đã ghi nhận
preliminary | Sơ bộ
partial | Một phần
final | Chính thức
amended | Đã chỉnh sửa
corrected | Đã đính chính
appended | Đã bổ sung
cancelled | Đã hủy
proposed | Đề xuất
pending | Đang chờ
booked | Đã xác nhận
arrived | Đã đến
fulfilled | Đã khám
noshow | Không đến
checked-in | Đã nhận bệnh
waitlist | Danh sách chờ
planned | Đã lên kế hoạch
triaged | Đã phân loại
in-progress | Đang thực hiện
in progress | Đang thực hiện
finished | Đã xong
requested | Đã yêu cầu
accepted | Đã chấp nhận
rejected | Đã từ chối
declined | Đã từ chối
ready | Sẵn sàng
failed | Thất bại
error | Lỗi
stopped | Đã dừng
not-done | Không thực hiện
preparation | Đang chuẩn bị
resolved | Đã khỏi
remission | Thuyên giảm
recurrence | Tái phát
relapse | Tái phát
confirmed | Đã xác nhận
unconfirmed | Chưa xác nhận
provisional | Tạm thời
differential | Chẩn đoán phân biệt
refuted | Đã loại trừ
mild | Nhẹ
moderate | Vừa
severe | Nặng
proposal | Đề xuất
plan | Kế hoạch
directive | Chỉ thị
original-order | Chỉ định gốc
reflex-order | Chỉ định bổ sung
instance-order | Chỉ định từng lần
routine | Thông thường
urgent | Khẩn
asap | Càng sớm càng tốt
stat | Ngay lập tức
free | Còn trống
busy | Đã kín
busy-unavailable | Không nhận lịch
busy-tentative | Tạm giữ
needs-action | Cần phản hồi
tentative | Chưa chắc chắn
retired | Ngừng sử dụng
off | Tắt
true | Có
false | Không
married | Đã kết hôn
never married | Độc thân
divorced | Đã ly hôn
widowed | Góa
laboratory | Xét nghiệm
`;
