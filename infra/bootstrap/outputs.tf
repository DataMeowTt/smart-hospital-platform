output "tfstate_bucket" {
  value = aws_s3_bucket.tfstate.bucket
}

output "ecr_repository_url" {
  value = aws_ecr_repository.server.repository_url
}

output "data_bucket" {
  value = aws_s3_bucket.data.bucket
}

output "github_actions_role_arn" {
  description = "Đặt vào secret AWS_ROLE_ARN của repo GitHub."
  value       = one(aws_iam_role.github_actions[*].arn)
}

output "super_admin_password_parameter" {
  description = "Xem mật khẩu admin@example.com: aws ssm get-parameter --with-decryption --name <giá trị này>"
  value       = aws_ssm_parameter.super_admin_password.name
}
