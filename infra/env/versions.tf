terraform {
  required_version = ">= 1.10"

  # Cấu hình còn lại (bucket, key, region) do scripts/aws/env-up.sh truyền vào lúc init.
  backend "s3" {
    use_lockfile = true
  }

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = ">= 5.82, < 7.0" # aws_cloudfront_vpc_origin có từ 5.82
    }
    http = {
      source  = "hashicorp/http"
      version = "~> 3.4"
    }
  }
}

locals {
  tags = {
    Project   = var.project
    Env       = var.env
    ManagedBy = "terraform"
  }
}

provider "aws" {
  region = var.region
  default_tags {
    tags = local.tags
  }
}

# WAF gắn với CloudFront bắt buộc tạo ở us-east-1
provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"
  default_tags {
    tags = local.tags
  }
}
