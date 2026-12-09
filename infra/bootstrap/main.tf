# Lớp bootstrap: dựng một lần, giữ lâu dài, gần như không tốn tiền.
# Chứa những thứ phải sống qua các lần dựng/gỡ môi trường: state của Terraform,
# image, file binary của bệnh nhân, mật khẩu, kênh cảnh báo, ngân sách và quyền cho CI.
# State của lớp này để ở máy local (có mật khẩu bên trong): không commit.

terraform {
  required_version = ">= 1.10"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = ">= 5.82, < 7.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }
}

provider "aws" {
  region = var.region
  default_tags {
    tags = {
      Project   = var.project
      Env       = "bootstrap"
      ManagedBy = "terraform"
    }
  }
}

data "aws_caller_identity" "current" {}

locals {
  account_id = data.aws_caller_identity.current.account_id
  github_sub_prefixes = compact([
    "repo:${var.github_repository}",
    var.github_oidc_subject_prefix,
  ])
}

# ---------------------------------------------------------------------------
# Terraform state của lớp env (S3 native locking, không cần DynamoDB)
# ---------------------------------------------------------------------------
resource "aws_s3_bucket" "tfstate" {
  bucket = "${var.project}-tfstate-${local.account_id}"
}

resource "aws_s3_bucket_versioning" "tfstate" {
  bucket = aws_s3_bucket.tfstate.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_public_access_block" "tfstate" {
  bucket                  = aws_s3_bucket.tfstate.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_lifecycle_configuration" "tfstate" {
  bucket = aws_s3_bucket.tfstate.id
  rule {
    id     = "expire-old-versions"
    status = "Enabled"
    filter {}
    noncurrent_version_expiration {
      noncurrent_days = 30
    }
  }
}

# ---------------------------------------------------------------------------
# Image của server
# ---------------------------------------------------------------------------
resource "aws_ecr_repository" "server" {
  name                 = "${var.project}/server"
  image_tag_mutability = "MUTABLE" # tag "latest" được ghi đè sau mỗi lần build
  force_delete         = true
  image_scanning_configuration {
    scan_on_push = true # basic scan, miễn phí
  }
}

resource "aws_ecr_lifecycle_policy" "server" {
  repository = aws_ecr_repository.server.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Giữ 5 image mới nhất"
      selection    = { tagStatus = "any", countType = "imageCountMoreThan", countNumber = 5 }
      action       = { type = "expire" }
    }]
  })
}

# ---------------------------------------------------------------------------
# File binary (Binary của FHIR) và các bản dump DB: phải sống cùng snapshot của RDS
# ---------------------------------------------------------------------------
resource "aws_s3_bucket" "data" {
  bucket = "${var.project}-data-${local.account_id}"
}

resource "aws_s3_bucket_public_access_block" "data" {
  bucket                  = aws_s3_bucket.data.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "data" {
  bucket = aws_s3_bucket.data.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# Trình duyệt tải file qua presigned URL của S3. URL đã ký nên cho mọi origin;
# domain của CloudFront đổi sau mỗi lần dựng lại môi trường.
resource "aws_s3_bucket_cors_configuration" "data" {
  bucket = aws_s3_bucket.data.id
  cors_rule {
    allowed_methods = ["GET", "HEAD", "PUT"]
    allowed_origins = ["*"]
    allowed_headers = ["*"]
    max_age_seconds = 3600
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "data" {
  bucket = aws_s3_bucket.data.id
  rule {
    id     = "expire-db-dumps"
    status = "Enabled"
    filter {
      prefix = "db-dumps/"
    }
    expiration {
      days = 30
    }
  }
}

# ---------------------------------------------------------------------------
# Mật khẩu: sinh một lần, giữ nguyên qua các lần dựng lại (DB restore từ snapshot dùng lại)
# ---------------------------------------------------------------------------
resource "random_password" "db" {
  length  = 32
  special = false
}

resource "random_password" "redis" {
  length  = 32
  special = false # auth token của ElastiCache không nhận một số ký tự đặc biệt
}

resource "random_password" "super_admin" {
  length  = 24
  special = false
}

resource "aws_ssm_parameter" "db_password" {
  name  = "/${var.project}/db-password"
  type  = "SecureString"
  value = random_password.db.result
}

resource "aws_ssm_parameter" "redis_password" {
  name  = "/${var.project}/redis-password"
  type  = "SecureString"
  value = random_password.redis.result
}

resource "aws_ssm_parameter" "super_admin_password" {
  name  = "/${var.project}/super-admin-password"
  type  = "SecureString"
  value = random_password.super_admin.result
}

# ---------------------------------------------------------------------------
# Cảnh báo và ngân sách
# ---------------------------------------------------------------------------
resource "aws_sns_topic" "alerts" {
  name = "${var.project}-alerts"
}

# AWS gửi email xác nhận: phải bấm link trong email thì mới nhận được cảnh báo.
resource "aws_sns_topic_subscription" "alerts_email" {
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

resource "aws_budgets_budget" "monthly" {
  name         = "${var.project}-monthly"
  budget_type  = "COST"
  limit_amount = tostring(var.monthly_budget_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  # Lưới an toàn khi quên gỡ môi trường (~$5/ngày)
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 50
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.alert_email]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.alert_email]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.alert_email]
  }
}

# ---------------------------------------------------------------------------
# Quyền cho GitHub Actions qua OIDC: không có access key lâu dài
# ---------------------------------------------------------------------------
resource "aws_iam_openid_connect_provider" "github" {
  count           = var.github_repository == "" ? 0 : 1
  url             = "https://token.actions.githubusercontent.com"
  client_id_list  = ["sts.amazonaws.com"]
  thumbprint_list = ["6938fd4d98bab03faadb97b34396831e3780aea1"] # AWS không còn kiểm tra giá trị này với GitHub
}

data "aws_iam_policy_document" "github_assume" {
  count = var.github_repository == "" ? 0 : 1
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.github[0].arn]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    # Chỉ nhánh main và các job gắn GitHub Environment "aws" của đúng repo.
    # Repo mới của GitHub dùng subject bất biến (có ID chủ repo và ID repo), repo cũ dùng tên.
    condition {
      test     = "StringLike"
      variable = "token.actions.githubusercontent.com:sub"
      values = flatten([
        for prefix in local.github_sub_prefixes : [
          "${prefix}:ref:refs/heads/main",
          "${prefix}:environment:aws",
        ]
      ])
    }
  }
}

resource "aws_iam_role" "github_actions" {
  count              = var.github_repository == "" ? 0 : 1
  name               = "${var.project}-github-actions"
  assume_role_policy = data.aws_iam_policy_document.github_assume[0].json
}

# Terraform cần tạo/xóa VPC, IAM role, CloudFront, WAF... nên CI dùng quyền quản trị.
# Rủi ro được giới hạn bằng điều kiện trust ở trên (đúng repo, đúng nhánh hoặc environment có người duyệt).
resource "aws_iam_role_policy_attachment" "github_actions_admin" {
  count      = var.github_repository == "" ? 0 : 1
  role       = aws_iam_role.github_actions[0].name
  policy_arn = "arn:aws:iam::aws:policy/AdministratorAccess"
}
