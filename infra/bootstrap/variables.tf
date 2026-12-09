variable "project" {
  description = "Tiền tố đặt tên cho mọi tài nguyên. Phải giống biến project của lớp env."
  type        = string
  default     = "smart-hospital"
}

variable "region" {
  type    = string
  default = "ap-southeast-1"
}

variable "alert_email" {
  description = "Email nhận cảnh báo (alarm và ngân sách)."
  type        = string
}

variable "monthly_budget_usd" {
  description = "Ngân sách tháng. Email ở 50% và 100%."
  type        = number
  default     = 10
}

variable "github_repository" {
  description = "Repo GitHub dạng owner/name, cho phép CI assume role. Để trống nếu không dùng CI."
  type        = string
  default     = ""
}
