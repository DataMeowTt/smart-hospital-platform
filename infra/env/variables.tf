variable "project" {
  description = "Phải giống biến project của lớp bootstrap."
  type        = string
  default     = "smart-hospital"
}

variable "env" {
  description = "Tên môi trường, dùng trong tên tài nguyên và tag Env."
  type        = string
  default     = "demo"
}

variable "region" {
  type    = string
  default = "ap-southeast-1"
}

variable "vpc_cidr" {
  type    = string
  default = "10.20.0.0/16"
}

# --- Image -----------------------------------------------------------------
variable "image_tag" {
  description = "Tag của image server trên ECR."
  type        = string
  default     = "latest"
}

# --- Compute ---------------------------------------------------------------
variable "api_cpu" {
  type    = number
  default = 1024
}

variable "api_memory" {
  type    = number
  default = 2048
}

variable "api_desired_count" {
  description = "Task đầu tiên chạy FARGATE (on-demand), các task sau chạy FARGATE_SPOT."
  type        = number
  default     = 2
}

variable "api_max_count" {
  type    = number
  default = 4
}

variable "worker_cpu" {
  type    = number
  default = 512
}

variable "worker_memory" {
  type    = number
  default = 2048
}

variable "worker_desired_count" {
  type    = number
  default = 1
}

# --- Dữ liệu ----------------------------------------------------------------
variable "db_instance_class" {
  type    = string
  default = "db.t4g.small"
}

variable "db_engine_version" {
  type    = string
  default = "16"
}

variable "db_multi_az" {
  description = "Bật trong buổi demo để trình diễn failover. Thêm ~$0.06/giờ."
  type        = bool
  default     = false
}

variable "db_snapshot_identifier" {
  description = "Snapshot để khôi phục DB. Để null thì tạo DB trống (server tự tạo bảng ở lần chạy đầu)."
  type        = string
  default     = null
}

variable "redis_node_type" {
  type    = string
  default = "cache.t4g.micro"
}

# --- Ứng dụng ---------------------------------------------------------------
variable "super_admin_email" {
  description = "Tài khoản super admin tạo ở lần chạy đầu trên DB trống."
  type        = string
  default     = "admin@example.com"
}

variable "log_retention_days" {
  type    = number
  default = 14
}

# --- WAF --------------------------------------------------------------------
variable "auth_rate_limit_per_5min" {
  description = "Số request tối đa mỗi IP trong 5 phút tới /auth/* và /oauth2/*."
  type        = number
  default     = 300
}
