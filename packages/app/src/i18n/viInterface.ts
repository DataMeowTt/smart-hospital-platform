// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0

/** Menus, buttons, messages. One "English | Vietnamese" pair per line, case-insensitive. */
export const UI_TEXT = `
Favorites | Mục yêu thích
Admin | Quản trị
Subscriptions | Đăng ký nhận sự kiện
Batch | Nhập hàng loạt
Config | Cấu hình
Super Config | Cấu hình hệ thống
Super AsyncJob | Tác vụ nền hệ thống
Super DB | Cơ sở dữ liệu
Warning: logged in as | Cảnh báo: bạn đang đăng nhập với quyền
Medplum Super Admin | Quản trị hệ thống Medplum
Settings | Cài đặt
Security | Bảo mật
Batch Upload in Progress | Đang tải dữ liệu lên
Your batch data is being uploaded. This may take a moment... | Dữ liệu đang được tải lên, vui lòng đợi một lát...
Batch Upload Successful | Đã tải dữ liệu lên
Your batch data was successfully uploaded. | Dữ liệu của bạn đã được tải lên.
Batch Upload Failed | Không tải được dữ liệu lên
JSON Data | Dữ liệu JSON
SMART Scan in Progress | Đang đọc mã SMART
Reading SMART data... | Đang đọc dữ liệu SMART...
SMART Health Card Verified | Đã xác minh thẻ SMART Health Card
Your SMART Health Card data was successfully verified. | Dữ liệu thẻ SMART Health Card hợp lệ.
SMART Health Card Verification Failed | Không xác minh được thẻ SMART Health Card
Your SMART Health Card data could not be verified. | Không xác minh được dữ liệu thẻ SMART Health Card.
Medplum App | Ứng dụng Medplum
SMART Health Link could not be resolved. | Không mở được SMART Health Link.
SMART Health Link Resolved | Đã mở SMART Health Link
Your SMART Health Link data was successfully resolved. | Đã đọc được dữ liệu từ SMART Health Link.
SMART Health Link Failed | Không mở được SMART Health Link
Batch Create | Nhập hàng loạt
Use this page to create, read, or update multiple resources. For more details, see | Dùng trang này để tạo, đọc hoặc cập nhật nhiều bản ghi cùng lúc. Xem thêm tại
FHIR Batch and Transaction | Tài liệu nhập hàng loạt FHIR
File Upload | Tải tệp lên
Drag files here or click to select files | Kéo tệp vào đây hoặc bấm để chọn tệp
Attach as many files as you like | Có thể chọn nhiều tệp
Submit | Gửi
Output | Kết quả
Start over | Làm lại từ đầu
Resolve | Mở
No apps for | Chưa có ứng dụng cho
Return to search page | Về trang tìm kiếm
Form | Biểu mẫu nhập
Profiles | Hồ sơ chuẩn
New | Tạo mới
Unexpected Error | Lỗi ngoài dự kiến
We're sorry, something went wrong. | Rất tiếc, đã có lỗi xảy ra.
Please contact | Vui lòng liên hệ
support | bộ phận hỗ trợ
for assistance. | để được trợ giúp.
Your response has been recorded. | Câu trả lời của bạn đã được ghi nhận.
Review your answers | Xem lại câu trả lời
Review your answers: | Xem lại câu trả lời:
Back to | Quay lại
Go back home | Về trang chủ
(for | (cho
resources) | bản ghi)
Are you sure you want to delete these resources? | Bạn có chắc muốn xóa các bản ghi này?
Bot | Bot
Authenticator app | Ứng dụng xác thực
Authenticator app (TOTP) | Ứng dụng xác thực (TOTP)
Email | Email
Authenticator app enabled | Đã bật ứng dụng xác thực
Email-based MFA enabled | Đã bật xác thực qua email
Verify your email | Xác minh email
Verify and enable | Xác minh và bật
Disable MFA | Tắt xác thực nhiều lớp
Success | Thành công
MFA disabled | Đã tắt xác thực nhiều lớp
Remove authenticator app | Gỡ ứng dụng xác thực
Add an authenticator app | Thêm ứng dụng xác thực
Scan this QR code with your authenticator app, then enter the code it generates. | Quét mã QR bằng ứng dụng xác thực rồi nhập mã hiện ra.
Enroll | Đăng ký
Multi-factor authentication | Xác thực nhiều lớp
Enabled methods: | Phương thức đang bật:
Remove | Xóa
Add email-based MFA | Thêm xác thực qua email
Multi Factor Auth Setup | Cài đặt xác thực nhiều lớp
Failed to retrieve client information. | Không lấy được thông tin ứng dụng.
Sign in to Medplum | Đăng nhập Medplum
New projects disabled | Không cho tạo dự án mới
New projects are disabled on this server. | Máy chủ này không cho tạo dự án mới.
Register a new account | Đăng ký tài khoản mới
Login revoked | Đã đăng xuất phiên này
Sessions | Phiên đăng nhập
OS | Hệ điều hành
Browser | Trình duyệt
IP Address | Địa chỉ IP
Auth Method | Cách đăng nhập
Revoke | Đăng xuất phiên
Password | Mật khẩu
Change password | Đổi mật khẩu
Multi Factor Auth | Xác thực nhiều lớp
Enrolled: | Đã đăng ký:
Manage MFA | Quản lý xác thực nhiều lớp
Sign in to | Đăng nhập
Sign in again to create a new project | Đăng nhập lại để tạo dự án mới
Email address verification required | Cần xác minh địa chỉ email
In order to sign in, click the button below to verify your ability to receive email at the address this link was sent to. | Để đăng nhập, hãy bấm nút bên dưới để xác minh bạn nhận được email tại địa chỉ này.
Verify email | Xác minh email
Email verified. You can now | Đã xác minh email. Bây giờ bạn có thể
sign in | đăng nhập
Access Policy | Chính sách truy cập
Reset MFA | Đặt lại xác thực nhiều lớp
Reset a multi-factor authentication factor for this member. Resetting the authenticator app rotates their secret so a lost device cannot be reused. Any other enrolled factors are left in place. | Đặt lại một phương thức xác thực của thành viên này. Đặt lại ứng dụng xác thực sẽ đổi khóa bí mật, nên thiết bị đã mất không dùng được nữa. Các phương thức khác giữ nguyên.
Factor to reset | Phương thức cần đặt lại
Cancel | Hủy
Password reset email sent. | Đã gửi email đặt lại mật khẩu.
Send password reset email | Gửi email đặt lại mật khẩu
Send this member an email with a single-use link to set a new password. Their current password remains valid until they complete the reset. | Gửi cho thành viên này email có liên kết dùng một lần để đặt mật khẩu mới. Mật khẩu hiện tại vẫn dùng được cho đến khi đặt lại xong.
Send email | Gửi email
Password updated. | Đã cập nhật mật khẩu.
Set password | Đặt mật khẩu
Set a new password for this member directly. They are not emailed. Use this only when a manual reset is required; otherwise prefer sending a password reset email. | Đặt thẳng mật khẩu mới cho thành viên này, không gửi email. Chỉ dùng khi bắt buộc phải đặt thủ công; nếu không, hãy gửi email đặt lại mật khẩu.
New password | Mật khẩu mới
At least 8 characters | Ít nhất 8 ký tự
Account Security | Bảo mật tài khoản
MFA: | Xác thực nhiều lớp:
Not enrolled | Chưa đăng ký
Required | Bắt buộc
This member has no email address, so password reset emails cannot be sent. | Thành viên này chưa có email nên không gửi được email đặt lại mật khẩu.
ProjectMemberships by Bot | Thành viên dự án là bot
Please note that this list is limited to Bots that have a ProjectMembership. Bots that are run as user commonly do not have a ProjectMembership, and are not included, such as most Bots in Medplum-managed integrations. For a complete list of Bots, see | Danh sách này chỉ gồm các bot là thành viên dự án. Bot chạy với quyền người dùng thường không phải thành viên nên không có ở đây, ví dụ phần lớn bot tích hợp do Medplum quản lý. Danh sách đầy đủ ở trang
Bots | Bot
. For more information, see | . Xem thêm về
running Bots as user | chạy bot với quyền người dùng
Learn more about Bots | Tìm hiểu thêm về bot
Create new bot | Tạo bot mới
ProjectMemberships by ClientApplication | Thành viên dự án là ứng dụng kết nối
Create new client | Tạo ứng dụng kết nối mới
Bot created | Đã tạo bot
Description | Mô tả
Create Bot | Tạo bot
Go to new bot | Mở bot vừa tạo
Back to bots list | Về danh sách bot
Client created | Đã tạo ứng dụng kết nối
Redirect URI | Địa chỉ chuyển hướng
Create Client | Tạo ứng dụng kết nối
Go to new client | Mở ứng dụng vừa tạo
Back to clients list | Về danh sách ứng dụng
GIN Indexes | Chỉ mục GIN
Index Health | Tình trạng chỉ mục
Column Statistics | Thống kê cột
Array Column Padding | Đệm cột mảng
Database Tools | Công cụ cơ sở dữ liệu
Invite success | Đã mời thành công
Invite new member | Mời thành viên mới
Role | Vai trò
First Name | Tên
Last Name | Họ
Project scoped | Chỉ thuộc dự án này
MFA required | Bắt buộc xác thực nhiều lớp
Invite | Mời
User created, email couldn't be sent | Đã tạo người dùng nhưng không gửi được email
Click | Bấm
here | vào đây
to return to the project admin page. | để về trang quản trị dự án.
User created | Đã tạo người dùng
Email sent | Đã gửi email
Go to new membership | Mở thành viên vừa tạo
Go to new profile | Mở hồ sơ vừa tạo
Back to users list | Về danh sách người dùng
Are you sure you want to remove this user from the project? | Bạn có chắc muốn xóa người dùng này khỏi dự án?
ProjectMembership Details | Chi tiết thành viên dự án
Go to ProjectMembership | Mở thông tin thành viên
Profile Details | Chi tiết hồ sơ
Go to | Mở
User Details | Chi tiết người dùng
Go to User (change login email) | Mở người dùng (đổi email đăng nhập)
This User is server-scoped and cannot be viewed in this project. | Người dùng này thuộc máy chủ nên không xem được trong dự án này.
Remove user | Xóa người dùng
MFA: Authenticator | Xác thực: Ứng dụng
MFA: Email | Xác thực: Email
Project-scoped | Thuộc dự án
Not project-scoped | Không thuộc riêng dự án
Enrolled | Đã đăng ký
Done | Xong
Project Admin | Quản trị dự án
Force Set Password | Đặt mật khẩu thủ công
Sets the password for the specified user in this project. | Đặt mật khẩu cho một người dùng trong dự án này.
This action can only be performed by project administrators. Passwords can only be set for users scoped in this project. | Chỉ quản trị dự án mới làm được thao tác này, và chỉ áp dụng cho người dùng thuộc dự án này.
Details | Chi tiết
Users | Người dùng
Clients | Ứng dụng kết nối
Secrets | Khóa bí mật
Sites | Trang web
Rate Limits | Giới hạn truy cập
$rate-limits documentation | Tài liệu $rate-limits
Refresh | Làm mới
Click Refresh to load current rate limit data. | Bấm Làm mới để xem giới hạn truy cập hiện tại.
No membership rate limit data found. | Chưa có dữ liệu giới hạn truy cập của thành viên.
Project Utilization | Mức sử dụng của dự án
Consumed: | Đã dùng:
Remaining: | Còn lại:
Utilization: | Mức sử dụng:
Resets in: | Đặt lại sau:
No project-level rate limit data recorded yet. | Chưa có dữ liệu giới hạn truy cập của dự án.
Membership Utilization | Mức sử dụng của thành viên
Membership ID | Mã thành viên
Profile | Hồ sơ
Limit | Giới hạn
Consumed | Đã dùng
Remaining | Còn lại
Utilization | Mức sử dụng
Resets In | Đặt lại sau
Parameters | Tham số
User rescoped successfully | Đã đổi phạm vi người dùng
Rescope User | Đổi phạm vi người dùng
Move a User between | Chuyển người dùng giữa phạm vi
server | máy chủ
scope (not tied to any Project) and | (không thuộc dự án nào) và phạm vi
scope (owned by a specific Project). | (thuộc một dự án cụ thể).
Selecting a project-scoped User releases them to the server; selecting a server-scoped User assigns them to the chosen Project. | Chọn người dùng thuộc dự án thì chuyển họ về máy chủ; chọn người dùng thuộc máy chủ thì gán họ vào dự án đã chọn.
Project admins may release a project-scoped User in this Project to server scope. Re-assigning a User to a Project requires a super admin. | Quản trị dự án có thể chuyển người dùng của dự án này về máy chủ. Muốn gán lại vào dự án thì cần quản trị hệ thống.
Project (required) | Dự án (bắt buộc)
Select a Project | Chọn dự án
User (search by email; filtered to members of the selected Project) | Người dùng (tìm theo email trong các thành viên của dự án đã chọn)
Search by email | Tìm theo email
Select a Project first | Hãy chọn dự án trước
This User is in | Người dùng này thuộc phạm vi
scope. Only a super admin can assign a server-scoped User to a Project. | . Chỉ quản trị hệ thống mới gán được người dùng thuộc máy chủ vào dự án.
Assign User to Project | Gán người dùng vào dự án
Release User to Server | Chuyển người dùng về máy chủ
Confirm User Rescope | Xác nhận đổi phạm vi người dùng
You are about to change the scope of | Bạn sắp đổi phạm vi của
This will | Thao tác này sẽ
release | chuyển
the User from project | người dùng khỏi dự án
to | sang
scope. Any existing ProjectMemberships will be left in place and may be left orphaned. | . Các bản ghi thành viên hiện có vẫn giữ nguyên và có thể không còn gắn với ai.
assign | gán
the User to project | người dùng vào dự án
. The User will become a project-scoped resource belonging to that Project. | . Người dùng sẽ chỉ thuộc về dự án đó.
This change cannot be reversed by a project admin | Quản trị dự án không hoàn tác được thay đổi này
You will need the help of a super admin to reverse this change. | Cần quản trị hệ thống để hoàn tác thay đổi này.
Once the User is released to server scope, only a super admin can re-assign the User back to this (or any) Project. | Sau khi chuyển về máy chủ, chỉ quản trị hệ thống mới gán lại được người dùng vào dự án này hoặc dự án khác.
This is a privileged operation. Double-check the User and target before continuing. | Đây là thao tác đặc quyền. Hãy kiểm tra kỹ người dùng và nơi chuyển đến trước khi tiếp tục.
Confirm Rescope | Xác nhận đổi phạm vi
Loading... | Đang tải...
Saved | Đã lưu
Project Secrets | Khóa bí mật của dự án
Use project secrets to store sensitive information such as API keys or other access credentials. | Lưu thông tin nhạy cảm ở đây, ví dụ khóa API hoặc thông tin đăng nhập.
Save | Lưu
Project Settings | Cài đặt dự án
Use project settings to store non-sensitive configuration visible to all project users. For example, set "aiModels" to a JSON array of | Lưu cấu hình không nhạy cảm mà mọi người dùng trong dự án đều xem được. Ví dụ: đặt "aiModels" là mảng JSON gồm các đối tượng
objects to control the models available in the Spaces AI assistant. | để chọn mô hình cho trợ lý AI Spaces.
Project Sites | Trang web của dự án
Use project sites configure your project on a separate domain. | Cấu hình dự án chạy trên tên miền riêng.
Post-deploy Migrations | Cập nhật dữ liệu sau triển khai
System AsyncJob | Tác vụ nền hệ thống
AsyncJob Dashboard | Bảng theo dõi tác vụ nền
Show in search page | Xem ở trang tìm kiếm
Run pending post-deploy migration | Chạy bản cập nhật dữ liệu đang chờ
Action | Thao tác
Status | Trạng thái
Request Time | Thời điểm yêu cầu
Duration | Thời lượng
Attempts | Số lần thử
Failed to load migration info | Không tải được thông tin cập nhật dữ liệu
Failed to load async jobs | Không tải được tác vụ nền
Hide all | Ẩn tất cả
Show all | Hiện tất cả
Rebuilding Structure Definitions | Đang dựng lại định nghĩa cấu trúc
Rebuilding Search Parameters | Đang dựng lại tham số tìm kiếm
Rebuilding Value Sets | Đang dựng lại bộ giá trị
Reindexing Resources | Đang lập lại chỉ mục bản ghi
Reload Cron Resources | Tải lại lịch chạy tự động
Database Stats | Thống kê cơ sở dữ liệu
Copied | Đã sao chép
Copy to clipboard | Sao chép
Database Invalid Indexes | Chỉ mục không hợp lệ
Schema Diff | Khác biệt cấu trúc
Reconcile Schema Diff | Đồng bộ cấu trúc
Rebuilding indexes | Đang dựng lại chỉ mục
Structure Definitions | Định nghĩa cấu trúc
StructureDefinition resources contain the metadata about resource types. They are provided with the FHIR specification. Medplum also includes some custom StructureDefinition resources for internal data types. Press this button to update the database StructureDefinitions from the FHIR specification. | Định nghĩa cấu trúc mô tả các loại bản ghi, lấy từ chuẩn FHIR và một số định nghĩa riêng của Medplum. Bấm nút này để cập nhật lại trong cơ sở dữ liệu.
Rebuild StructureDefinitions | Dựng lại định nghĩa cấu trúc
Search Parameters | Tham số tìm kiếm
SearchParameter resources contain the metadata about filters and sorting. They are provided with the FHIR specification. Medplum also includes some custom SearchParameter resources for internal data types. Press this button to update the database SearchParameters from the FHIR specification. | Tham số tìm kiếm mô tả cách lọc và sắp xếp, lấy từ chuẩn FHIR và một số tham số riêng của Medplum. Bấm nút này để cập nhật lại trong cơ sở dữ liệu.
Rebuild SearchParameters | Dựng lại tham số tìm kiếm
Value Sets | Bộ giá trị
ValueSet resources enum values for a wide variety of use cases. Press this button to update the database ValueSets from the FHIR specification. | Bộ giá trị là danh sách các lựa chọn dùng trong nhiều trường hợp. Bấm nút này để cập nhật lại từ chuẩn FHIR.
Rebuild ValueSets | Dựng lại bộ giá trị
Reindex Resources | Lập lại chỉ mục bản ghi
When Medplum changes how resources are indexed, the system may require a reindex for old resources to be indexed properly. | Khi Medplum đổi cách lập chỉ mục, các bản ghi cũ có thể cần được lập lại chỉ mục.
Purge Resources | Dọn bản ghi cũ
As system generated resources accumulate, the system may require a purge to remove old resources. | Bản ghi do hệ thống tạo ra sẽ tăng dần, nên có lúc cần xóa bớt bản ghi cũ.
Purge Resource Type | Loại bản ghi cần dọn
Purge Before | Dọn trước ngày
Before Date | Trước ngày
Purge | Dọn
Remove Bot ID Jobs from Queue | Xóa tác vụ của bot khỏi hàng đợi
Remove all queued jobs for a Bot ID | Xóa mọi tác vụ đang chờ của một bot
Bot ID | Mã bot
Remove Jobs by Bot ID | Xóa tác vụ theo mã bot
Note that this applies to all projects for the user. Therefore, this should only be used in extreme circumstances. Always prefer to use the "Forgot Password" flow first. | Thao tác này áp dụng cho mọi dự án của người dùng, nên chỉ dùng khi thật cần thiết. Hãy ưu tiên chức năng "Quên mật khẩu" trước.
Project ID | Mã dự án
Query current table statistics from the database. | Xem thống kê hiện tại của các bảng.
Table Names (comma-delimited) | Tên bảng (cách nhau bằng dấu phẩy)
Get Database Stats | Xem thống kê
Query invalid indexes from the database. | Tìm các chỉ mục không hợp lệ.
Get Database Invalid Indexes | Xem chỉ mục không hợp lệ
Database Schema Drift | Sai lệch cấu trúc cơ sở dữ liệu
Show the schema migration needed to match the expected database schema. | Xem các thay đổi cần làm để cơ sở dữ liệu đúng cấu trúc mong đợi.
Get Schema Drift | Xem sai lệch
Reconcile Schema Drift | Đồng bộ cấu trúc
Obliterates the cron queue and rebuilds all the cron job schedulers for cron resources (eg. cron bots). | Xóa toàn bộ hàng đợi chạy tự động và tạo lại lịch chạy, ví dụ cho các bot chạy theo lịch.
Database Explain Search | Phân tích truy vấn tìm kiếm
Runs an EXPLAIN query on the database to show the query plan for a search. | Chạy EXPLAIN để xem cơ sở dữ liệu thực hiện một lượt tìm kiếm như thế nào.
WebSocket Subscription Stats | Thống kê đăng ký WebSocket
View active WebSocket subscription statistics by project, resource type, and criteria. | Xem các đăng ký WebSocket đang chạy theo dự án, loại bản ghi và điều kiện.
Clear All WebSocket Subscriptions | Xóa mọi đăng ký WebSocket
Removes all active WebSocket subscription records from Redis. This is useful for cleaning up stale subscriptions during maintenance or after a deployment issue. Connected clients will need to re-bind. | Xóa mọi đăng ký WebSocket đang chạy khỏi Redis. Dùng để dọn đăng ký cũ khi bảo trì hoặc sau sự cố triển khai. Các ứng dụng đang kết nối sẽ phải đăng ký lại.
Project (optional) | Dự án (không bắt buộc)
All projects | Mọi dự án
Are you sure you want to completely clear | Bạn có chắc muốn xóa hết
ALL WebSocket subscriptions | TẤT CẢ đăng ký WebSocket
? Connected clients will need to re-bind their subscriptions. | ? Các ứng dụng đang kết nối sẽ phải đăng ký lại.
Clear | Xóa
Rebuild Indexes | Dựng lại chỉ mục
Rebuild one or more PostgreSQL table or index targets concurrently. The operation runs asynchronously and may take a long time to complete. | Dựng lại một hoặc nhiều bảng hay chỉ mục PostgreSQL. Tác vụ chạy nền và có thể mất nhiều thời gian.
Table | Bảng
Index | Chỉ mục
Table name | Tên bảng
Index name | Tên chỉ mục
Add Target | Thêm đích
Outdated resources | Bản ghi lỗi thời
All resources | Mọi bản ghi
Less than or equal to a specific version | Từ một phiên bản nhất định trở xuống
Max Resource Version | Phiên bản cao nhất
Reindex Resource Type | Loại bản ghi cần lập lại chỉ mục
Search Filter | Bộ lọc tìm kiếm
e.g. name=Sam&birthdate=lt2000-01-01 | ví dụ: name=Sam&birthdate=lt2000-01-01
Hide Advanced Options | Ẩn tùy chọn nâng cao
Show Advanced Options | Hiện tùy chọn nâng cao
Resources per batch | Số bản ghi mỗi lượt
default: 500 | mặc định: 500
Search query timeout (ms) | Thời gian chờ tìm kiếm (ms)
default: 3,600,000 (1 hour) | mặc định: 3.600.000 (1 giờ)
Upsert query timeout (ms) | Thời gian chờ ghi dữ liệu (ms)
default: server \`database.queryTimeout\` | mặc định: \`database.queryTimeout\` của máy chủ
Delay between batches (ms) | Nghỉ giữa các lượt (ms)
default: 0 | mặc định: 0
Log progress every N resources | Ghi tiến độ sau mỗi N bản ghi
default: 50,000 | mặc định: 50.000
End timestamp buffer (minutes) | Khoảng đệm thời điểm kết thúc (phút)
default: 5 | mặc định: 5
Max iteration attempts | Số lần thử tối đa
default: 3 | mặc định: 3
Reindex | Lập lại chỉ mục
Query is required | Cần nhập truy vấn
Database Explain | Phân tích truy vấn
Query | Truy vấn
Counts | Số lượng
Estimate: | Ước tính:
Accurate: | Chính xác:
Search | Tìm kiếm
Analyze | Phân tích
Total count | Tổng số
On Behalf Of | Thay mặt cho
Practitioner or Patient | Bác sĩ hoặc bệnh nhân
On Behalf Of not set. Running as super admin | Chưa chọn người được thay mặt. Đang chạy với quyền quản trị hệ thống
Explain Search | Phân tích
Running... | Đang chạy...
View AsyncJob | Xem tác vụ nền
User Configuration | Cấu hình người dùng
All | Tất cả
ProjectMemberships by User and Profile Type | Thành viên dự án theo người dùng và loại hồ sơ
Invite New User | Mời người dùng mới
Learn more about roles and user management | Tìm hiểu thêm về vai trò và quản lý người dùng
Subscription: | Đăng ký:
Author: | Người tạo:
Expires at: | Hết hạn lúc:
Get WS Sub Stats | Xem thống kê WebSocket
No active WebSocket subscriptions found. | Không có đăng ký WebSocket nào đang chạy.
Project / Resource Type / Criteria | Dự án / Loại bản ghi / Điều kiện
Count | Số lượng
M (padding multiplier) | M (hệ số đệm)
Poisson CDF | Hàm phân phối Poisson
F (selectivity) | F (độ chọn lọc)
Inputs | Đầu vào
Statistics Target | Mức thống kê
Elements Per Row | Số phần tử mỗi dòng
Confidence | Độ tin cậy
Target Selectivity (optional) | Độ chọn lọc mong muốn (không bắt buộc)
Overrides minimum selectivity | Thay cho độ chọn lọc tối thiểu
Intermediate Values | Giá trị trung gian
Rows Sampled | Số dòng lấy mẫu
Cutoff Frequency (exact) | Tần suất ngưỡng (chính xác)
Cutoff Frequency | Tần suất ngưỡng
Min Selectivity | Độ chọn lọc tối thiểu
Target Selectivity | Độ chọn lọc mong muốn
Target Lambda | Lambda mong muốn
Target Poisson CDF | Phân phối Poisson mong muốn
Target m | m mong muốn
No columns selected | Chưa chọn cột nào
Statistics Target: | Mức thống kê:
– or – | – hoặc –
Reset to default ( | Về mặc định (
Update | Cập nhật
Hide columns with default statistics target | Ẩn cột dùng mức thống kê mặc định
Show all column stats | Hiện thống kê mọi cột
Column | Cột
default ( | mặc định (
hidden columns with default statistics target | cột dùng mức thống kê mặc định đang ẩn
Configure GIN Indexes | Cấu hình chỉ mục GIN
Table(s) | Bảng
e.g. Observation | ví dụ: Observation
unspecified | không chỉ định
reset to default (on) | về mặc định (bật)
Set to (kB) | Đặt thành (kB)
Configure results | Kết quả cấu hình
Select a table | Chọn bảng
No GIN indexes on this table | Bảng này không có chỉ mục GIN
GIN index stats | Thống kê chỉ mục GIN
Schema | Lược đồ
options | tùy chọn
Review invalid indexes and analyze valid indexes for bloat. Invalid indexes are excluded from bloat estimates. | Xem các chỉ mục không hợp lệ và kiểm tra chỉ mục hợp lệ bị phình. Chỉ mục không hợp lệ không được tính vào ước lượng.
Invalid indexes | Chỉ mục không hợp lệ
Invalid indexes cannot serve queries, but may still consume disk and add write overhead. | Chỉ mục không hợp lệ không dùng để truy vấn được nhưng vẫn có thể tốn ổ đĩa và làm chậm việc ghi.
Unable to load invalid indexes | Không tải được danh sách chỉ mục không hợp lệ
Loading invalid indexes… | Đang tải chỉ mục không hợp lệ…
No invalid indexes detected. | Không có chỉ mục nào không hợp lệ.
These indexes occupy | Các chỉ mục này chiếm
and are not included in the bloat analysis below. | và không được tính trong phân tích bên dưới.
Type | Loại
Size | Kích thước
Unique | Duy nhất
Primary | Chính
Yes | Có
No | Không
Index bloat | Chỉ mục bị phình
B-tree rows show an estimated bloat percentage. GIN rows show live tuples per allocated page; a low ratio on a large index is a signal to consider REINDEX CONCURRENTLY. Live tuple estimates are updated by VACUUM and ANALYZE. | Dòng B-tree hiện tỷ lệ phình ước tính. Dòng GIN hiện số bản ghi còn dùng trên mỗi trang; tỷ lệ thấp ở chỉ mục lớn là dấu hiệu nên chạy REINDEX CONCURRENTLY. Số ước tính được cập nhật khi chạy VACUUM và ANALYZE.
Minimum B-tree bloat | Mức phình B-tree tối thiểu
Minimum index size | Kích thước chỉ mục tối thiểu
Analysis failed | Phân tích thất bại
Click Analyze to scan indexes for bloat. | Bấm Phân tích để quét các chỉ mục.
No indexes meet the selected thresholds. | Không có chỉ mục nào đạt ngưỡng đã chọn.
Index size | Kích thước chỉ mục
GIN est. live tuples | Bản ghi GIN còn dùng (ước tính)
GIN allocated pages | Số trang GIN
GIN live tuples/page | Bản ghi GIN/trang
Est. B-tree bloat | Mức phình B-tree (ước tính)
B-tree bloat | Mức phình B-tree
Nothing found... | Không tìm thấy...
Nothing found | Không tìm thấy
Floor | Làm tròn xuống
Ceiling | Làm tròn lên
Category | Phân loại
Code | Mã
Collected | Đã lấy mẫu
Specimen Age | Tuổi mẫu
Specimen Stability | Độ ổn định của mẫu
Method | Phương pháp
Unit | Đơn vị
Precision | Độ chính xác
Ranges | Khoảng giá trị
Assay | Xét nghiệm
Unsupported resource type | Không hỗ trợ loại bản ghi này
Account management is only supported for Patient resources | Chỉ quản lý tài khoản được cho bệnh nhân
Apps | Ứng dụng
No apps found. Contact your administrator or | Chưa có ứng dụng nào. Hãy liên hệ quản trị viên hoặc
Medplum Support | Hỗ trợ Medplum
to add automation here. | để thêm tính năng tự động ở đây.
Deployed | Đã triển khai
Stream complete | Đã nhận xong luồng dữ liệu
Deploy | Triển khai
Execute SSE | Chạy SSE
Execute | Chạy
Execute options | Tùy chọn chạy
Event stream | Luồng sự kiện
Listening | Đang nhận
Closed | Đã đóng
Waiting for events… | Đang chờ sự kiện…
No events received. | Không nhận được sự kiện nào.
Bot Runner | Chạy bot
Code Editor | Trình soạn mã
Enter content... | Nhập nội dung...
Add payload | Thêm nội dung
This tab manages string payloads only. Attachments and References can be managed in the Edit tab. | Thẻ này chỉ quản lý nội dung dạng chữ. Tệp đính kèm và tham chiếu được sửa ở thẻ Sửa.
Are you sure you want to delete this | Bạn có chắc muốn xóa bản ghi này:
Delete | Xóa
None | Không có
Pick profile | Chọn hồ sơ chuẩn
Displaying profile: | Đang xem hồ sơ chuẩn:
Nothing selected | Chưa chọn
No profile displayed | Không xem theo hồ sơ chuẩn
Unsupported export type | Không hỗ trợ kiểu xuất này
This page is only supported for Patient resources | Trang này chỉ dùng cho bệnh nhân
Select a profile above | Hãy chọn hồ sơ chuẩn ở trên
OK | Đồng ý
Request group created successfully. | Đã tạo nhóm yêu cầu.
Go to the | Mở
Request Group | Nhóm yêu cầu
Back to the | Quay lại
Plan Definition | Mẫu kế hoạch
Start " | Bắt đầu "
Use the | Dùng thao tác
Apply | Áp dụng
operation to create a group of tasks for a workflow. | để tạo nhóm công việc cho một quy trình.
The following tasks will be created: | Các công việc sau sẽ được tạo:
Questionnaire request: | Yêu cầu điền biểu mẫu:
Subject | Đối tượng
Go | Thực hiện
This profile is present in this resource's meta.profile property. | Bản ghi này đã khai báo hồ sơ chuẩn này trong meta.profile.
This profile is not included in this resource's meta.profile property. | Bản ghi này chưa khai báo hồ sơ chuẩn này trong meta.profile.
Available | Có sẵn: hồ sơ chuẩn cho
Create Only | Chỉ khi tạo
Update Only | Chỉ khi cập nhật
Delete Only | Chỉ khi xóa
All Interactions | Mọi thao tác
No bots found. | Không có bot nào.
Criteria: | Điều kiện:
Connect to bot | Kết nối với bot
Connect | Kết nối
Subscription Trigger Event | Sự kiện kích hoạt
This is just a preview! Access your form here: | Đây chỉ là bản xem trước. Mở biểu mẫu tại:
You submitted the preview | Bạn vừa gửi bản xem trước
Resend Subscriptions | Gửi lại sự kiện
Choose subscription (all subscriptions by default) | Chọn đăng ký (mặc định là tất cả)
Interaction | Thao tác
The interaction type to resend (update by default) | Loại thao tác cần gửi lại (mặc định là cập nhật)
Create | Tạo
Verbose mode | Ghi chi tiết
Resend | Gửi lại
Timeline | Dòng thời gian
Editor | Trình soạn
Builder | Trình tạo
Preview | Xem trước
Responses | Câu trả lời
Report | Báo cáo
Checklist | Danh sách việc
Agent | Agent
Tools | Công cụ
Payload | Nội dung
Edit | Sửa
Event | Sự kiện
History | Lịch sử
Blame | Người sửa
Accounts | Tài khoản
Export | Xuất
No history to restore | Không có lịch sử để khôi phục
Deleted | Đã xóa
The resource was deleted. | Bản ghi này đã bị xóa.
Restore | Khôi phục
Version not found | Không tìm thấy phiên bản
Return to resource | Về bản ghi
Diff | So sánh
Raw | Dữ liệu gốc
AWS Textract in Progress | AWS Textract đang chạy
Extracting text... This may take a moment... | Đang đọc chữ trong tài liệu, vui lòng đợi một lát...
AWS Textract Successful | AWS Textract đã xong
Text successfully extracted. | Đã đọc xong chữ trong tài liệu.
AWS Textract Error | Lỗi AWS Textract
Resource | Bản ghi
Resources | Bản ghi
Pin | Ghim
Unpin | Bỏ ghim
Danger zone | Thao tác nguy hiểm
The Medplum Agent is frequently patched with new features and bugfixes. Downgrading your agent can result in | Medplum Agent thường xuyên được thêm tính năng và sửa lỗi. Hạ phiên bản có thể gây ra
Unable to determine the current version of the agent. Check the network connectivity of the agent. | Không xác định được phiên bản hiện tại của agent. Hãy kiểm tra kết nối mạng của agent.
Target Version | Phiên bản muốn chuyển đến
Search versions... | Tìm phiên bản...
This agent is already on version | Agent này đang ở phiên bản
Are you sure you want to | Bạn có chắc muốn
this agent from version | agent này từ phiên bản
to version | lên phiên bản
Confirm upgrade | Xác nhận nâng cấp
Force | Bắt buộc thực hiện
Min (ms) | Thấp nhất (ms)
Avg (ms) | Trung bình (ms)
Max (ms) | Cao nhất (ms)
Channel Stats | Thống kê kênh
Client Stats | Thống kê kết nối
Invalid version received from $status operation | Thao tác $status trả về phiên bản không hợp lệ
Agent config reloaded successfully. | Đã tải lại cấu hình agent.
Agent upgraded successfully. | Đã nâng cấp agent.
Upgrade Agent | Nâng cấp agent
Agent Tools | Công cụ agent
Agent: | Agent:
Agent Status | Trạng thái agent
Retrieve the status of the agent. This tests whether the agent is connected to the Medplum server, and the last time it was able to communicate. | Xem agent có đang kết nối với máy chủ Medplum không và lần liên lạc gần nhất.
Get Status | Xem trạng thái
Reload Config | Tải lại cấu hình
Reload the configuration of this agent, syncing it with the current version of the Agent resource on the Medplum server. | Tải lại cấu hình của agent này theo bản ghi hiện tại trên máy chủ Medplum.
Upgrade the version of this agent, to either the latest (default) or a specified version. | Nâng cấp agent lên bản mới nhất (mặc định) hoặc phiên bản được chọn.
Upgrade | Nâng cấp
Fetch Logs | Xem nhật ký
Fetch logs from the agent. | Lấy nhật ký từ agent.
Log Limit | Số dòng nhật ký
Load more logs | Tải thêm nhật ký
Load More | Tải thêm
Agent Stats | Thống kê agent
Fetch runtime statistics from the agent, including connection counts, queue depths, RTT metrics, and overall agent health. | Lấy số liệu hoạt động của agent: số kết nối, hàng đợi, thời gian phản hồi và tình trạng chung.
Get stats | Xem thống kê
Ping from Agent | Ping từ agent
Send a ping command from the agent to a valid IP address or hostname. Use this tool to troubleshoot local network connectivity. | Ping từ agent đến một địa chỉ IP hoặc tên máy để kiểm tra mạng nội bộ.
ex. 127.0.0.1 | ví dụ: 127.0.0.1
IP Address / Hostname | Địa chỉ IP / Tên máy
Ping Count | Số lần ping
Last Ping | Lần ping gần nhất
Update Email is only available for project-scoped Users. | Chỉ đổi được email của người dùng thuộc dự án.
Email updated successfully | Đã đổi email
Update Email | Đổi email
Update the email address for this User. The current email is | Đổi email của người dùng này. Email hiện tại là
New Email | Email mới
Update profile telecom | Cập nhật liên hệ trong hồ sơ
Add the new email to the associated profile resource's telecom and mark the old email as old | Thêm email mới vào hồ sơ và đánh dấu email trước đó là cũ
Skip email verification | Bỏ qua xác minh email
Do not send a verification email to the new address | Không gửi email xác minh đến địa chỉ mới
Select a value from the ValueSet | Chọn một giá trị trong bộ giá trị
Loading properties... | Đang tải thuộc tính...
Lookup Failed | Tra cứu thất bại
Failed to retrieve code information: | Không lấy được thông tin mã:
Properties | Thuộc tính
Line 1 | Dòng 1
Line 2 | Dòng 2
City | Thành phố
State | Tỉnh/Thành
Postal Code | Mã bưu chính
Annotation text | Nội dung ghi chú
Dismiss announcement | Đóng thông báo
User menu | Menu người dùng
Light | Sáng
Dark | Tối
Switch to another project | Chuyển sang dự án khác
Account settings | Cài đặt tài khoản
Appearance | Giao diện
Color scheme | Màu giao diện
Layout | Bố cục
App shell layout version | Phiên bản bố cục
Sign out | Đăng xuất
Medplum Logo | Logo Medplum
Add Bookmark | Thêm dấu trang
Close Sidebar | Đóng thanh bên
Open Sidebar | Mở thanh bên
Dismiss | Đóng
Open search | Mở tìm kiếm
Select | Chọn
Open / Go | Mở
Press | Nhấn
to open Search next time. | để mở tìm kiếm lần sau.
on Windows) | trên Windows)
Searching... | Đang tìm...
No results found | Không có kết quả
Start typing to search… | Nhập để tìm kiếm…
Actions | Thao tác
Resource Types | Loại bản ghi
Clear all | Xóa tất cả
+ Create | + Tạo
Add | Thêm
Attachment | Tệp đính kèm
Download | Tải xuống
Image unavailable | Không xem được ảnh
Upload... | Tải lên...
not implemented | chưa được hỗ trợ
Close | Đóng
Bookmark Name | Tên dấu trang
Select Menu Option | Chọn menu
Previous month | Tháng trước
Next month | Tháng sau
SUN | CN
MON | T2
TUE | T3
WED | T4
THU | T5
FRI | T6
SAT | T7
C-CDA Viewer | Trình xem C-CDA
Validating... | Đang kiểm tra...
Validate | Kiểm tra
Validation Results: | Kết quả kiểm tra:
errors found | lỗi
Download Full Results | Tải kết quả đầy đủ
Diagnostic Report | Kết quả xét nghiệm
Conclusion | Kết luận
Ordering | Người chỉ định
Interpreter | Người đọc kết quả
Performer | Người thực hiện
Issued | Ngày phát hành
Specimens | Mẫu bệnh phẩm
Collected: | Lấy mẫu:
Received: | Nhận mẫu:
Test | Xét nghiệm
Reference Range | Khoảng tham chiếu
Interpretation | Nhận định
Critical abnormal | Bất thường nghiêm trọng
Critical high | Cao nghiêm trọng
Critical low | Thấp nghiêm trọng
Critical | Nghiêm trọng
Abnormal | Bất thường
Performing Labs | Phòng xét nghiệm
Extension | Phần mở rộng
Something went wrong | Đã có lỗi xảy ra
all-checkbox | Chọn tất cả
No results | Không có kết quả
Bulk... | Hàng loạt...
Prefix | Danh xưng
Given | Tên
Family | Họ
Suffix | Hậu tố
No items found | Không có mục nào
Select an item from the list to view details | Chọn một mục trong danh sách để xem chi tiết
Not Applicable | Không áp dụng
Insufficient Data | Không đủ dữ liệu
Toggle password visibility | Hiện/ẩn mật khẩu
Patient Accounts | Tài khoản của bệnh nhân
Cannot update accounts: Patient resource has no ID. | Không cập nhật được: bệnh nhân chưa có mã.
Saving account changes and propagating to compartment... | Đang lưu và áp dụng cho mọi dữ liệu của bệnh nhân...
Saving account changes... | Đang lưu thay đổi tài khoản...
Account changes saved. Compartment updates are being applied. | Đã lưu. Đang áp dụng cho mọi dữ liệu của bệnh nhân.
Account changes saved. | Đã lưu thay đổi tài khoản.
Admin access required | Cần quyền quản trị
You need project admin access to manage patient account assignments. | Bạn cần quyền quản trị dự án để quản lý tài khoản của bệnh nhân.
Current Accounts | Tài khoản hiện tại
No accounts assigned to this patient. | Bệnh nhân này chưa được gán tài khoản nào.
Add Account | Thêm tài khoản
Search for Organization, HealthcareService, or CareTeam... | Tìm tổ chức, dịch vụ y tế hoặc nhóm chăm sóc...
Pending Changes | Thay đổi chưa lưu
Save Changes | Lưu thay đổi
Confirm Account Changes | Xác nhận thay đổi tài khoản
The following changes will be applied to Patient | Các thay đổi sau sẽ áp dụng cho bệnh nhân
Adding: | Thêm:
Removing: | Xóa:
Propagate changes to all resources in this patient's compartment | Áp dụng cho mọi dữ liệu của bệnh nhân này
Confirm | Xác nhận
Patient Export | Xuất dữ liệu bệnh nhân
Exporting... | Đang xuất...
Export Format | Định dạng xuất
FHIR Everything | Toàn bộ dữ liệu FHIR
Patient Summary | Tóm tắt bệnh nhân
C-CDA Referral | C-CDA chuyển viện
Author | Người lập
Optional author for composition. Default value is current user. | Không bắt buộc. Mặc định là người dùng hiện tại.
Optional date for composition authored on. Default value is current date. | Không bắt buộc. Mặc định là hôm nay.
Start Date | Ngày bắt đầu
The start date of care. If no start date is provided, all records prior to the end date are in scope. | Ngày bắt đầu chăm sóc. Để trống thì lấy mọi bản ghi trước ngày kết thúc.
End Date | Ngày kết thúc
The end date of care. If no end date is provided, all records subsequent to the start date are in scope. | Ngày kết thúc chăm sóc. Để trống thì lấy mọi bản ghi sau ngày bắt đầu.
Inline Attachments | Nhúng tệp đính kèm
Embed DocumentReference file attachments as base64-encoded data instead of storage URLs. | Nhúng thẳng tệp vào dữ liệu xuất (base64) thay vì dùng đường dẫn.
Request Export | Yêu cầu xuất
DoB | Ngày sinh
Age | Tuổi
Allergies | Dị ứng
(none) | (không có)
Edit Allergy | Sửa dị ứng
Add Allergy | Thêm dị ứng
Reaction | Phản ứng
Clinical Status | Tình trạng lâm sàng
Onset | Khởi phát
Add item | Thêm mục
Problem List Item | Vấn đề sức khỏe
Problem | Vấn đề sức khỏe
Dx Date | Ngày chẩn đoán
Target Date | Ngày mục tiêu
Goals | Mục tiêu
Vaccine | Vắc xin
Date Given | Ngày tiêm
Immunizations | Tiêm chủng
Unknown Payor | Không rõ bên chi trả
Ends | Hết hạn
Insurance | Bảo hiểm
Labs | Xét nghiệm
Lab Results | Kết quả xét nghiệm
Not signed in | Chưa đăng nhập
Request Status | Trạng thái yêu cầu
Medications | Thuốc
Patient since | Là bệnh nhân từ
Patient actions | Thao tác với bệnh nhân
Error loading patient summary: | Không tải được tóm tắt bệnh nhân:
Failed to load pharmacies | Không tải được danh sách nhà thuốc
Pharmacies | Nhà thuốc
Add Pharmacy | Thêm nhà thuốc
Enter pharmacy name (min 3 chars) | Nhập tên nhà thuốc (ít nhất 3 ký tự)
City (min 3 chars) | Thành phố (ít nhất 3 ký tự)
State (min 3 chars) | Tỉnh/Thành (ít nhất 3 ký tự)
Zip code (min 3 chars) | Mã bưu chính (ít nhất 3 ký tự)
Phone or fax number | Số điện thoại hoặc fax
Street address (min 3 chars) | Số nhà, tên đường (ít nhất 3 ký tự)
National Council for Prescription Drug Programs ID | Mã NCPDP của nhà thuốc
Pharmacy Name | Tên nhà thuốc
Zip Code | Mã bưu chính
Phone or Fax | Điện thoại hoặc fax
NCPDP ID | Mã NCPDP
Phone: | Điện thoại:
Search Results ( | Kết quả tìm kiếm (
Set as primary pharmacy | Đặt làm nhà thuốc chính
Add to Favorites | Thêm vào mục yêu thích
Search Required | Cần nhập thông tin tìm kiếm
Please enter at least one search criterion | Hãy nhập ít nhất một thông tin để tìm
No pharmacies found matching your search criteria | Không có nhà thuốc nào phù hợp
Search Error | Lỗi tìm kiếm
Problems | Vấn đề sức khỏe
Show less | Thu gọn
Homosexual | Đồng tính
Heterosexual | Dị tính
Bisexual | Song tính
Asked but no answer | Đã hỏi nhưng không trả lời
Social History | Tiền sử xã hội
Sexual Orientation | Xu hướng tính dục
Set Sexual Orientation | Đặt xu hướng tính dục
Never smoked tobacco | Chưa từng hút thuốc
Tobacco smoking consumption unknown | Không rõ có hút thuốc không
Occasional tobacco smoker | Thỉnh thoảng hút thuốc
Light tobacco smoker | Hút thuốc ít
Heavy tobacco smoker | Hút thuốc nhiều
Smokes tobacco daily | Hút thuốc hằng ngày
Smoker | Có hút thuốc
Tobacco smoking status | Tình trạng hút thuốc
Smoking Status | Tình trạng hút thuốc
Set Smoking Status | Đặt tình trạng hút thuốc
BP Sys | Huyết áp tâm thu
BP Dias | Huyết áp tâm trương
BP | Huyết áp
Blood Pressure | Huyết áp
Heart Rate | Nhịp tim
HR | Nhịp tim
Temp | Nhiệt độ
Body Temperature | Thân nhiệt
RR | Nhịp thở
Respiratory Rate | Nhịp thở
Height | Chiều cao
Weight | Cân nặng
Ht | Chiều cao
Wt | Cân nặng
Oxygen | Oxy máu
Head Circumference | Vòng đầu
Systolic blood pressure | Huyết áp tâm thu
Diastolic blood pressure | Huyết áp tâm trương
Vitals | Sinh hiệu
Vital Signs | Sinh hiệu
Demographics | Thông tin cá nhân
Birthdate & Age | Ngày sinh và tuổi
Gender & Identity | Giới tính
Race & Ethnicity | Chủng tộc và dân tộc
Language | Ngôn ngữ
Plan Title | Tên kế hoạch
Add action | Thêm hành động
Title | Tiêu đề
Task Description | Mô tả công việc
Enter task description | Nhập mô tả công việc
Type of Action | Loại hành động
Standard task | Công việc thường
Task with Questionnaire | Công việc kèm biểu mẫu
Task with Activity Definition | Công việc kèm định nghĩa hoạt động
Select questionnaire | Chọn biểu mẫu
Questionnaire to be shown in the task in Encounter view. You can create new one from | Biểu mẫu hiện trong công việc của lượt khám. Có thể tạo mới từ
questionnaires list | danh sách biểu mẫu
Search for questionnaire | Tìm biểu mẫu
Select activity definition | Chọn định nghĩa hoạt động
ActivityDefinition.kind resource to be shown in the task in Encounter view. You can create new one from | Hoạt động hiện trong công việc của lượt khám. Có thể tạo mới từ
activity definitions list | danh sách định nghĩa hoạt động
Search for activity definition | Tìm định nghĩa hoạt động
Loading camera... | Đang mở camera...
Display | Hiển thị
Boolean | Có/Không
Decimal | Số thập phân
Integer | Số nguyên
Date | Ngày
Date/Time | Ngày giờ
Time | Giờ
String | Chữ ngắn
Text | Văn bản
Choice | Lựa chọn
Open Choice | Lựa chọn mở
Reference | Tham chiếu
Quantity | Số lượng
Question | Câu hỏi
Group | Nhóm
Add Page | Thêm trang
Remove Repeatable | Bỏ lặp lại
Make Repeatable | Cho phép lặp lại
Enter Value Set | Nhập bộ giá trị
Add choice | Thêm lựa chọn
Add value set | Thêm bộ giá trị
New Page | Trang mới
Start Dictation to complete this form with your voice | Bắt đầu đọc để điền biểu mẫu bằng giọng nói
Start speaking to see your transcribed words... | Hãy nói, chữ sẽ hiện ở đây...
To fill out the form, just speak naturally and the dictation tool will map your spoken answers to the form fields. | Cứ nói tự nhiên, công cụ sẽ điền câu trả lời vào đúng ô.
Pause briefly between thoughts to start processing. | Ngừng một chút giữa các ý để hệ thống xử lý.
Voice dictation is not enabled for this project | Dự án này chưa bật nhập bằng giọng nói
Please contact support | Vui lòng liên hệ hỗ trợ
Start Dictation | Bắt đầu đọc
Stop Dictation | Dừng đọc
Collapse transcript | Thu gọn bản ghi lời nói
Expand transcript | Mở rộng bản ghi lời nói
How to Use | Cách dùng
Transcript | Bản ghi lời nói
Signature | Chữ ký
Signature is required. | Cần có chữ ký.
Select items | Chọn mục
Suggestions unavailable | Không có gợi ý
Loading options... | Đang tải lựa chọn...
Showing first | Đang hiện
No Answers Defined | Chưa có câu trả lời nào
Back | Quay lại
Next | Tiếp
No answer | Chưa trả lời
Invalid answer | Câu trả lời không hợp lệ
No valid answer data | Không có câu trả lời hợp lệ
Remove Group | Xóa nhóm
Condition: | Điều kiện:
Remove Interval | Xóa khoảng
Add Interval | Thêm khoảng
Gender: | Giới tính:
Age: | Tuổi:
Endocrine: | Nội tiết:
Category: | Phân loại:
Last edited by | Sửa lần cuối bởi
on | vào
Status: | Trạng thái:
total values | giá trị
(empty) | (trống)
Expand | Mở rộng
Before | Trước
After | Sau
Permission denied | Không có quyền
Your access level prevents you from editing and creating | Bạn không có quyền sửa hoặc tạo
resources. | .
ID | Mã
More actions | Thao tác khác
Patch | Sửa một phần
Evidence | Bằng chứng
Library | Thư viện
Not a resolvable item | Không mở được mục này
Copy | Sao chép
Copy secret | Sao chép khóa bí mật
Hide secret | Ẩn khóa bí mật
Show secret | Hiện khóa bí mật
Property type not specified | Chưa có loại thuộc tính
Upload complete | Đã tải lên
Upload error | Lỗi tải lên
Initializing upload... | Đang chuẩn bị tải lên...
Please wait... | Vui lòng đợi...
Uploading... | Đang tải lên...
Add comment | Thêm ghi chú
Show More | Xem thêm
Created | Đã tạo
1 hour | 1 giờ
Select date | Chọn ngày
Select time | Chọn giờ
Fields | Cột hiển thị
Filters | Bộ lọc
New... | Tạo mới...
Export... | Xuất...
Delete... | Xóa...
no filters | không lọc
Version ID | Mã phiên bản
Transaction Bundle | Gói giao dịch
Limited to 1000 records | Tối đa 1000 bản ghi
Select fields to display | Chọn cột muốn hiển thị
Clear selection | Bỏ chọn
Field | Trường
Operation | Phép lọc
Metadata | Siêu dữ liệu
Delete filter | Xóa bộ lọc
Add filter | Thêm bộ lọc
Search value | Giá trị cần tìm
Unknown search param type: | Không rõ loại tham số tìm kiếm:
Sort Oldest to Newest | Sắp xếp cũ đến mới
Sort Newest to Oldest | Sắp xếp mới đến cũ
Equals... | Bằng...
Does not equal... | Khác...
Before... | Trước...
After... | Sau...
Between... | Trong khoảng...
Tomorrow | Ngày mai
Today | Hôm nay
Yesterday | Hôm qua
Next 24 Hours | 24 giờ tới
Next Month | Tháng sau
This Month | Tháng này
Last Month | Tháng trước
Year to date | Từ đầu năm đến nay
Sort Smallest to Largest | Sắp xếp nhỏ đến lớn
Sort Largest to Smallest | Sắp xếp lớn đến nhỏ
Greater than... | Lớn hơn...
Greater than or equal to... | Lớn hơn hoặc bằng...
Less than... | Nhỏ hơn...
Less than or equal to... | Nhỏ hơn hoặc bằng...
Sort A to Z | Sắp xếp A đến Z
Sort Z to A | Sắp xếp Z đến A
Contains... | Chứa...
Does not contain... | Không chứa...
Text contains... | Văn bản chứa...
Missing | Bị trống
Not missing | Không trống
Clear filters | Xóa bộ lọc
equals | bằng
not equals | khác
greater than | lớn hơn
less than | nhỏ hơn
greater than or equals | lớn hơn hoặc bằng
less than or equals | nhỏ hơn hoặc bằng
starts after | bắt đầu sau
ends before | kết thúc trước
approximately | xấp xỉ
contains | chứa
exact | đúng chính xác
not | không phải
above | cấp trên của
below | cấp dưới của
in | thuộc
not in | không thuộc
of type | thuộc loại
present | có giá trị
Proof of Origin | Xác nhận nguồn gốc
Signature input area | Vùng ký tên
Clear signature | Xóa chữ ký
No repeat | Không lặp lại
Timing | Thời gian
Starts on | Bắt đầu vào
Repeat | Lặp lại
Repeat every | Lặp lại mỗi
second | giây
minute | phút
hour | giờ
day | ngày
week | tuần
month | tháng
year | năm
Repeat on | Lặp lại vào
At times | Vào lúc
This field is unavailable. | Không dùng được trường này.
or | hoặc
Continue | Tiếp tục
Don’t have an account? | Chưa có tài khoản?
Don't have an account? | Chưa có tài khoản?
Register | Đăng ký
Change email | Đổi email
Remember me | Ghi nhớ đăng nhập
Reset Password | Đặt lại mật khẩu
Forgot password | Quên mật khẩu
Forgot password? | Quên mật khẩu?
Old password | Mật khẩu cũ
Confirm password | Xác nhận mật khẩu
Confirm new password | Xác nhận mật khẩu mới
Password changed successfully | Đã đổi mật khẩu
Choose a Project | Chọn dự án
Create a new project | Tạo dự án mới
Choose scope | Chọn phạm vi
Set Scope | Đặt phạm vi
Set up multi-factor authentication | Cài đặt xác thực nhiều lớp
Choose how you want to verify your identity when you sign in. | Chọn cách xác minh khi đăng nhập.
Use an authenticator app (recommended) | Dùng ứng dụng xác thực (nên dùng)
Continue with email-based MFA | Tiếp tục với xác thực qua email
Set up email-based MFA | Cài đặt xác thực qua email
When you sign in, we'll email you a verification code to confirm your identity. | Khi bạn đăng nhập, chúng tôi sẽ gửi mã xác minh qua email.
Enable email-based MFA | Bật xác thực qua email
Multi Factor Auth QR Code | Mã QR xác thực nhiều lớp
MFA code | Mã xác thực
Resend code | Gửi lại mã
Get a code by email instead | Nhận mã qua email
Enter verification code | Nhập mã xác minh
Enter MFA code | Nhập mã xác thực
Enter the 6-digit code we emailed | Nhập mã 6 số đã gửi qua email
Enter the code from your authenticator app. | Nhập mã trong ứng dụng xác thực.
Submit code | Gửi mã
Project Name | Tên dự án
My Project | Dự án của tôi
Create Project | Tạo dự án
By clicking "Create Project" you agree to the Medplum | Khi bấm "Tạo dự án", bạn đồng ý với
Privacy Policy | Chính sách quyền riêng tư
Terms of Service | Điều khoản dịch vụ
and | và
Register Account | Đăng ký tài khoản
Already have an account? | Đã có tài khoản?
By clicking "Register Account" you agree to the Medplum | Khi bấm "Đăng ký tài khoản", bạn đồng ý với
This site is protected by reCAPTCHA and the Google | Trang này được bảo vệ bởi reCAPTCHA và áp dụng
apply. | của Google.
Please check your email for a verification link. Click the link to continue setting up your account. | Hãy mở email và bấm liên kết xác minh để tiếp tục tạo tài khoản.
Reset your password | Đặt lại mật khẩu
Back to Sign In | Về trang đăng nhập
Sign Up | Đăng ký
If the account exists on our system, a password reset email will be sent. | Nếu tài khoản tồn tại, email đặt lại mật khẩu sẽ được gửi đi.
Passwords do not match | Mật khẩu không khớp
Password set. You can now | Đã đặt mật khẩu. Bây giờ bạn có thể
Enroll in MFA | Đăng ký xác thực nhiều lớp
Scan this QR code with your authenticator app. | Quét mã QR này bằng ứng dụng xác thực.
Live chat disconnected. Attempting to reconnect... | Mất kết nối trò chuyện. Đang kết nối lại...
Live chat reconnected. | Đã kết nối lại trò chuyện.
Document | Tài liệu
Remove attachment | Xóa tệp đính kèm
Type a message... | Nhập tin nhắn...
Replies are disabled | Không thể trả lời
Attach file | Đính kèm tệp
Send message | Gửi tin nhắn
Delivered | Đã gửi
File attached | Có tệp đính kèm
Attachment options | Tùy chọn tệp đính kèm
View in Documents | Xem trong Tài liệu
Untitled | Chưa đặt tên
Attachments | Tệp đính kèm
Search for a Document... | Tìm tài liệu...
No documents found | Không có tài liệu nào
Upload an image, pdf, etc. | Tải lên ảnh, PDF...
Close chat | Đóng trò chuyện
Open chat | Mở trò chuyện
Message Settings | Cài đặt tin nhắn
New Message | Tin nhắn mới
Message Participants | Người tham gia
Search for a Patient or Practitioner... | Tìm bệnh nhân hoặc bác sĩ...
(you) | (bạn)
Messages | Tin nhắn
Select a message from the list to view details | Chọn một tin nhắn để xem chi tiết
No messages found | Không có tin nhắn nào
No messages available | Chưa có tin nhắn
Select a patient | Chọn bệnh nhân
Select one or more practitioners | Chọn một hoặc nhiều bác sĩ
Topic (optional) | Chủ đề (không bắt buộc)
Enter a topic for the message | Nhập chủ đề tin nhắn
Enter your topic | Nhập chủ đề
Read Only | Chỉ đọc
Next page | Trang sau
Previous page | Trang trước
First page | Trang đầu
Last page | Trang cuối
User not found | Không tìm thấy người dùng
Email or password is invalid | Email hoặc mật khẩu không đúng
Invalid password | Mật khẩu không đúng
Incorrect password | Mật khẩu không đúng
Valid email address is required | Cần nhập email hợp lệ
Valid email address between 3 and 72 characters is required | Cần nhập email hợp lệ, từ 3 đến 72 ký tự
Email already registered | Email này đã được đăng ký
Password must be between 8 and 72 characters | Mật khẩu phải có từ 8 đến 72 ký tự
Missing password | Chưa nhập mật khẩu
Not found | Không tìm thấy
Forbidden | Không có quyền
Unauthorized | Chưa đăng nhập hoặc hết phiên
Too Many Requests | Quá nhiều yêu cầu, hãy thử lại sau
Internal server error | Lỗi máy chủ
Failed to fetch | Không kết nối được máy chủ
All OK | Thành công
Home | Trang chủ
Sign In | Đăng nhập
`;
