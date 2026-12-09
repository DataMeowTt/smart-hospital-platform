# Tài nguyên của lớp bootstrap, tìm theo tên quy ước: lớp env không cần đọc state của bootstrap.

data "aws_caller_identity" "current" {}

data "aws_availability_zones" "available" {
  state = "available"
}

data "aws_ecr_repository" "server" {
  name = "${var.project}/server"
}

data "aws_s3_bucket" "data" {
  bucket = "${var.project}-data-${data.aws_caller_identity.current.account_id}"
}

data "aws_ssm_parameter" "db_password" {
  name = "/${var.project}/db-password"
}

data "aws_ssm_parameter" "redis_password" {
  name = "/${var.project}/redis-password"
}

data "aws_ssm_parameter" "super_admin_password" {
  name = "/${var.project}/super-admin-password"
}

data "aws_sns_topic" "alerts" {
  name = "${var.project}-alerts"
}

# Chứng chỉ CA của RDS trong region, để server kiểm tra chứng chỉ khi kết nối TLS tới DB
data "http" "rds_ca_bundle" {
  url = "https://truststore.pki.rds.amazonaws.com/${var.region}/${var.region}-bundle.pem"
}

locals {
  name = "${var.project}-${var.env}"
  azs  = slice(data.aws_availability_zones.available.names, 0, 2)
}
