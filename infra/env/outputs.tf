output "api_url" {
  value = local.api_url
}

output "admin_url" {
  value = local.admin_url
}

output "patient_url" {
  value = "${local.patient_url}/"
}

output "doctor_url" {
  value = "${local.doctor_url}/"
}

output "web_bucket" {
  value = aws_s3_bucket.web.bucket
}

output "spa_distribution_ids" {
  value = { for k, d in aws_cloudfront_distribution.spa : k => d.id }
}

output "ecs_cluster" {
  value = aws_ecs_cluster.main.name
}

output "db_identifier" {
  value = aws_db_instance.main.identifier
}

output "task_subnets" {
  value = aws_subnet.public[*].id
}

output "task_security_group" {
  value = aws_security_group.tasks.id
}

output "db_load_task_definition" {
  value = aws_ecs_task_definition.db_load.family
}

output "dashboard_url" {
  value = "https://${var.region}.console.aws.amazon.com/cloudwatch/home?region=${var.region}#dashboards/dashboard/${local.name}"
}

# Hai giá trị đang áp dụng, để scripts/aws/deploy.sh apply lại mà không đổi chúng
output "image_tag" {
  value = var.image_tag
}

output "db_multi_az" {
  value = var.db_multi_az
}
