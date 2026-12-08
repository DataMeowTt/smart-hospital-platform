// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0

/*
 * Text inside @medplum/react components is hard-coded in English and shared with other apps.
 * This translates it on the page, so the shared package does not have to change.
 * Only text that matches an entry exactly is translated.
 */
const translations: Record<string, string> = {
  // Sign in and register
  Password: 'Mật khẩu',
  'Remember me': 'Ghi nhớ đăng nhập',
  Continue: 'Tiếp tục',
  'Sign In': 'Đăng nhập',
  'Change email': 'Đổi email',
  'Toggle password visibility': 'Hiện hoặc ẩn mật khẩu',
  or: 'hoặc',
  'name@domain.com': 'ten@email.com',
  'First name': 'Tên',
  'Last name': 'Họ',
  'Register Account': 'Đăng ký tài khoản',
  'Already have an account?': 'Đã có tài khoản?',
  'By clicking "Register Account" you agree to the Medplum':
    'Khi bấm "Đăng ký tài khoản", bạn đồng ý với quy định của Medplum:',
  'Privacy Policy': 'Chính sách bảo mật',
  'Terms of Service': 'Điều khoản dịch vụ',
  and: 'và',
  'This site is protected by reCAPTCHA and the Google': 'Trang này được reCAPTCHA bảo vệ, áp dụng',
  'apply.': 'của Google.',
  'Please check your email for a verification link. Click the link to continue setting up your account.':
    'Vui lòng kiểm tra email và bấm vào liên kết xác minh để tiếp tục tạo tài khoản.',
  Success: 'Thành công',
  Error: 'Lỗi',
  'Choose a Project': 'Chọn tài khoản',
  Search: 'Tìm kiếm',
  'Nothing found...': 'Không tìm thấy kết quả',
  'MFA code': 'Mã xác thực',
  'Enter MFA code': 'Nhập mã xác thực',
  'Enter verification code': 'Nhập mã xác minh',
  'Submit code': 'Gửi mã',
  'Resend code': 'Gửi lại mã',
  'Get a code by email instead': 'Nhận mã qua email',
  'Enroll in MFA': 'Bật xác thực hai lớp',
  'Scan this QR code with your authenticator app.': 'Quét mã QR này bằng ứng dụng xác thực của bạn.',
  Enroll: 'Bật',
  'Set up multi-factor authentication': 'Thiết lập xác thực hai lớp',
  'Choose how you want to verify your identity when you sign in.': 'Chọn cách xác minh khi bạn đăng nhập.',
  'Use an authenticator app (recommended)': 'Dùng ứng dụng xác thực (khuyên dùng)',
  'Continue with email-based MFA': 'Xác thực qua email',
  'Set up email-based MFA': 'Thiết lập xác thực qua email',
  'Enable email-based MFA': 'Bật xác thực qua email',

  // Server errors
  'Email or password is invalid': 'Email hoặc mật khẩu không đúng',
  'User not found': 'Không tìm thấy tài khoản',
  'Email already registered': 'Email này đã được đăng ký',
  'Incorrect password': 'Mật khẩu không đúng',
  'Password must be at least 8 characters': 'Mật khẩu phải có ít nhất 8 ký tự',
  'Password found in breach database': 'Mật khẩu này từng bị lộ, vui lòng chọn mật khẩu khác',
  'Valid email address is required': 'Vui lòng nhập email hợp lệ',
  'Valid email address between 3 and 72 characters is required': 'Vui lòng nhập email hợp lệ, từ 3 đến 72 ký tự',
  'Registration is disabled': 'Chức năng đăng ký đang tắt',
  'Project does not allow open registration': 'Hiện chưa mở đăng ký tự do',
  'Recaptcha failed': 'Xác minh reCAPTCHA không thành công',
  'Recaptcha token is required': 'Cần xác minh reCAPTCHA',
  'Login expired': 'Phiên đăng nhập đã hết hạn',
  'Login revoked': 'Phiên đăng nhập đã bị thu hồi',
  'MFA code expired': 'Mã xác thực đã hết hạn',
  'Invalid token': 'Mã không hợp lệ',
  'Too Many Requests': 'Bạn thao tác quá nhanh, vui lòng thử lại sau',
  Forbidden: 'Bạn không có quyền thực hiện thao tác này',
  Unauthorized: 'Vui lòng đăng nhập lại',
  'Not found': 'Không tìm thấy',
  'Failed to fetch': 'Không kết nối được máy chủ',

  // Messages
  Messages: 'Tin nhắn',
  'New Message': 'Tin nhắn mới',
  'In Progress': 'Đang trao đổi',
  Completed: 'Đã xong',
  'No messages found': 'Chưa có tin nhắn nào',
  'No messages available': 'Chưa có tin nhắn',
  'Select a message from the list to view details': 'Chọn một tin nhắn trong danh sách để xem',
  'Message Settings': 'Cài đặt cuộc trao đổi',
  'Message settings': 'Cài đặt cuộc trao đổi',
  'Message Participants': 'Người tham gia',
  'Search for a Patient or Practitioner...': 'Tìm bệnh nhân hoặc bác sĩ...',
  'Searching...': 'Đang tìm...',
  'No results found': 'Không tìm thấy kết quả',
  Patient: 'Bệnh nhân',
  Practitioner: 'Bác sĩ',
  'Select a patient': 'Chọn bệnh nhân',
  'Select one or more practitioners': 'Chọn một hoặc nhiều bác sĩ',
  'Topic (optional)': 'Chủ đề (không bắt buộc)',
  'Enter a topic for the message': 'Nhập chủ đề cho tin nhắn',
  'Enter your topic': 'Nhập chủ đề',
  'Type a message...': 'Nhập tin nhắn...',
  'Send message': 'Gửi tin nhắn',
  'Attach file': 'Đính kèm tệp',
  'Attachment options': 'Tùy chọn tệp đính kèm',
  'Remove attachment': 'Bỏ tệp đính kèm',
  Attachments: 'Tệp đính kèm',
  'File attached': 'Có tệp đính kèm',
  'Search for a Document...': 'Tìm tài liệu...',
  'No documents found': 'Không có tài liệu nào',
  'Upload an image, pdf, etc.': 'Tải lên ảnh, PDF...',
  Untitled: 'Chưa đặt tên',
  Download: 'Tải xuống',
  'View in Documents': 'Xem trong Tài liệu',
  Delivered: 'Đã nhận',
  'Replies are disabled': 'Cuộc trao đổi này đã khóa trả lời',
  'Live chat disconnected. Attempting to reconnect...': 'Mất kết nối. Đang kết nối lại...',
  'Live chat reconnected.': 'Đã kết nối lại.',
  Save: 'Lưu',
  Next: 'Tiếp',
  Back: 'Quay lại',

  // Scheduling
  'Select date': 'Chọn ngày khám',
  'Select time': 'Chọn giờ khám',
  '1 hour': '1 giờ',
  'Previous month': 'Tháng trước',
  'Next month': 'Tháng sau',
  SUN: 'CN',
  MON: 'T2',
  TUE: 'T3',
  WED: 'T4',
  THU: 'T5',
  FRI: 'T6',
  SAT: 'T7',

  // Forms
  Submit: 'Gửi',
  Add: 'Thêm',
  Remove: 'Xóa',
  Clear: 'Xóa',
  'Add Item': 'Thêm mục',
  Signature: 'Chữ ký',
  'Signature is required.': 'Vui lòng ký tên.',
  'Select items': 'Chọn',
  'No Answers Defined': 'Chưa có lựa chọn',
  'Loading options...': 'Đang tải lựa chọn...',
  'Resource Type': 'Loại',

  // Lab results
  'Diagnostic Report': 'Kết quả xét nghiệm',
  Subject: 'Bệnh nhân',
  Interpreter: 'Người đọc kết quả',
  Ordering: 'Người chỉ định',
  Performer: 'Người thực hiện',
  Issued: 'Ngày trả kết quả',
  Status: 'Trạng thái',
  Test: 'Xét nghiệm',
  Value: 'Kết quả',
  'Reference Range': 'Khoảng tham chiếu',
  Interpretation: 'Đánh giá',
  Category: 'Phân loại',
  'Performing Labs': 'Phòng xét nghiệm',
  Specimens: 'Mẫu xét nghiệm',
  'Collected:': 'Lấy mẫu:',
  'Received:': 'Nhận mẫu:',
  Conclusion: 'Kết luận',

  // Record details
  Identifier: 'Mã định danh',
  Intent: 'Mục đích',
  Priority: 'Mức ưu tiên',
  Medication: 'Thuốc',
  Encounter: 'Lượt khám',
  'Authored On': 'Ngày kê đơn',
  Requester: 'Người kê đơn',
  Recorder: 'Người ghi nhận',
  'Reason Code': 'Lý do',
  'Reason Reference': 'Hồ sơ liên quan',
  'Course Of Therapy Type': 'Kiểu điều trị',
  Insurance: 'Bảo hiểm',
  Note: 'Ghi chú',
  'Dosage Instruction': 'Cách dùng',
  'Dispense Request': 'Yêu cầu cấp thuốc',
  Substitution: 'Thuốc thay thế',
  'Status Reason': 'Lý do trạng thái',
  'Vaccine Code': 'Vắc xin',
  Occurrence: 'Ngày tiêm',
  Recorded: 'Ngày ghi nhận',
  'Primary Source': 'Nguồn trực tiếp',
  'Report Origin': 'Nguồn thông tin',
  Location: 'Địa điểm',
  Manufacturer: 'Nhà sản xuất',
  'Lot Number': 'Số lô',
  'Expiration Date': 'Hạn dùng',
  Site: 'Vị trí tiêm',
  Route: 'Đường dùng',
  'Dose Quantity': 'Liều lượng',
  'Is Subpotent': 'Liều chưa đủ hiệu lực',
  'Protocol Applied': 'Phác đồ tiêm',
  Education: 'Tài liệu hướng dẫn',
  Reaction: 'Phản ứng',
  Title: 'Tiêu đề',
  Description: 'Mô tả',
  Period: 'Thời gian',
  Created: 'Ngày tạo',
  Author: 'Người lập',
  Contributor: 'Người đóng góp',
  'Care Team': 'Đội ngũ chăm sóc',
  Addresses: 'Vấn đề cần xử lý',
  'Supporting Info': 'Thông tin bổ sung',
  Goal: 'Mục tiêu',
  Activity: 'Hoạt động',
  'Based On': 'Dựa trên',
  'Part Of': 'Thuộc về',
  Code: 'Mã',
  Focus: 'Đối tượng',
  Effective: 'Thời điểm đo',
  'Body Site': 'Vị trí trên cơ thể',
  Method: 'Phương pháp',
  Specimen: 'Mẫu xét nghiệm',
  Device: 'Thiết bị',
  Component: 'Thành phần',
  'Data Absent Reason': 'Lý do không có dữ liệu',
  Extension: 'Thông tin mở rộng',
  Text: 'Nội dung',

  // Status values
  active: 'đang áp dụng',
  completed: 'hoàn thành',
  cancelled: 'đã hủy',
  stopped: 'đã dừng',
  draft: 'bản nháp',
  unknown: 'không rõ',
  'on hold': 'tạm dừng',
  'on-hold': 'tạm dừng',
  revoked: 'đã thu hồi',
  'entered in error': 'nhập nhầm',
  'entered-in-error': 'nhập nhầm',
  'not done': 'chưa thực hiện',
  'not-done': 'chưa thực hiện',
  final: 'chính thức',
  preliminary: 'sơ bộ',
  amended: 'đã điều chỉnh',
  corrected: 'đã sửa',
  registered: 'đã tiếp nhận',
  partial: 'một phần',
};

const ATTRIBUTES = ['placeholder', 'aria-label', 'title'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function translateText(text: string): string {
  const key = text.trim().replaceAll(/\s+/g, ' ');
  let translated = Object.hasOwn(translations, key) ? translations[key] : undefined;
  const [month, year] = key.split(' ');
  if (MONTHS.includes(month) && /^\d{4}$/.test(year) && key === `${month} ${year}`) {
    translated = `Tháng ${MONTHS.indexOf(month) + 1}, ${year}`;
  } else if (key.startsWith('Add Group: ')) {
    translated = key.replace('Add Group: ', 'Thêm: ');
  }
  return translated ? text.replace(text.trim(), () => translated) : text;
}

function translateNode(node: Node): void {
  if (node instanceof Text) {
    const translated = translateText(node.data);
    if (translated !== node.data) {
      node.data = translated;
    }
  } else if (node instanceof Element) {
    for (const name of ATTRIBUTES) {
      const value = node.getAttribute(name);
      const translated = value && translateText(value);
      if (translated && translated !== value) {
        node.setAttribute(name, translated);
      }
    }
    node.childNodes.forEach(translateNode);
  }
}

/**
 * Translates library text under an element, now and whenever it changes.
 * @param root - The element to watch.
 * @returns A function that stops translating.
 */
export function translateLibraryText(root: HTMLElement): () => void {
  translateNode(root);
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === 'childList') {
        mutation.addedNodes.forEach(translateNode);
      } else {
        translateNode(mutation.target);
      }
    }
  });
  observer.observe(root, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRIBUTES,
  });
  return () => observer.disconnect();
}
