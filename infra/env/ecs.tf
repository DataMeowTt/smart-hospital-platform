# Một image, hai vai trò:
# - api:    phục vụ HTTP sau ALB, tắt worker nền.
# - worker: chạy BullMQ (tự hủy lịch quá hạn, nhắc lịch, subscription, bot), chạy hoàn toàn trên Spot.
# Server đọc toàn bộ config từ biến môi trường ("env"); mật khẩu lấy từ SSM lúc khởi động task.

locals {
  api_url     = "https://${aws_cloudfront_distribution.api.domain_name}/"
  admin_url   = "https://${aws_cloudfront_distribution.spa["admin"].domain_name}/"
  patient_url = "https://${aws_cloudfront_distribution.spa["patient"].domain_name}"
  doctor_url  = "https://${aws_cloudfront_distribution.spa["doctor"].domain_name}"

  image = "${data.aws_ecr_repository.server.repository_url}:${var.image_tag}"

  server_environment = [
    { name = "MEDPLUM_PORT", value = "8103" },
    { name = "MEDPLUM_BASE_URL", value = local.api_url },
    { name = "MEDPLUM_APP_BASE_URL", value = local.admin_url },
    { name = "MEDPLUM_ALLOWED_ORIGINS", value = "${local.patient_url},${local.doctor_url}" },
    { name = "MEDPLUM_AWS_REGION", value = var.region },
    { name = "MEDPLUM_BINARY_STORAGE", value = "s3:${data.aws_s3_bucket.data.bucket}" },
    { name = "MEDPLUM_EMAIL_PROVIDER", value = "none" },
    { name = "MEDPLUM_SUPPORT_EMAIL", value = "\"Smart Hospital\" <no-reply@example.com>" },
    # Phải bật: cổng bệnh nhân tự đăng ký qua /auth/newuser, bị chặn nếu đặt false
    { name = "MEDPLUM_REGISTER_ENABLED", value = "true" },
    { name = "MEDPLUM_RATE_LIMITS_ENABLED", value = "true" },
    # Sau CloudFront + ALB, server thấy IP của CloudFront (trust proxy = 1), nên mọi người dùng
    # chung một hạn mức đăng nhập (mặc định 5 lần/phút). Nâng lên; chống dò mật khẩu theo IP thật do WAF lo.
    { name = "MEDPLUM_DEFAULT_LOGIN_RATE_LIMIT", value = "1000" },
    { name = "MEDPLUM_LOG_REQUESTS", value = "true" },
    { name = "MEDPLUM_LOG_AUDIT_EVENTS", value = "true" },
    { name = "MEDPLUM_LOG_LEVEL", value = "info" },
    { name = "MEDPLUM_VM_CONTEXT_BOTS_ENABLED", value = "true" },
    { name = "MEDPLUM_DEFAULT_BOT_RUNTIME_VERSION", value = "vmcontext" },
    { name = "MEDPLUM_VM_CONTEXT_BASE_URL", value = "http://127.0.0.1:8103/" },
    { name = "MEDPLUM_DEFAULT_SUPER_ADMIN_EMAIL", value = var.super_admin_email },

    { name = "MEDPLUM_DATABASE_HOST", value = aws_db_instance.main.address },
    { name = "MEDPLUM_DATABASE_PORT", value = tostring(aws_db_instance.main.port) },
    { name = "MEDPLUM_DATABASE_DBNAME", value = "medplum" },
    { name = "MEDPLUM_DATABASE_USERNAME", value = "medplum" },
    { name = "MEDPLUM_DATABASE_SSL_REQUIRE", value = "true" },
    { name = "MEDPLUM_DATABASE_SSL_CA", value = data.http.rds_ca_bundle.response_body },

    { name = "MEDPLUM_REDIS_HOST", value = aws_elasticache_replication_group.main.primary_endpoint_address },
    { name = "MEDPLUM_REDIS_PORT", value = "6379" },
    { name = "MEDPLUM_REDIS_TLS", value = "{}" },

    { name = "NODE_OPTIONS", value = "--max-old-space-size=1536" },
  ]

  server_secrets = [
    { name = "MEDPLUM_DATABASE_PASSWORD", valueFrom = data.aws_ssm_parameter.db_password.arn },
    { name = "MEDPLUM_REDIS_PASSWORD", valueFrom = data.aws_ssm_parameter.redis_password.arn },
    { name = "MEDPLUM_DEFAULT_SUPER_ADMIN_PASSWORD", valueFrom = data.aws_ssm_parameter.super_admin_password.arn },
  ]

  container_healthcheck = {
    command     = ["CMD", "node", "-e", "fetch('http://127.0.0.1:8103/healthcheck').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
    interval    = 15
    timeout     = 5
    retries     = 3
    startPeriod = 300 # lần đầu trên DB trống, server tạo bảng và nạp dữ liệu FHIR mất vài phút
  }
}

resource "aws_ecs_cluster" "main" {
  name = local.name
}

resource "aws_ecs_cluster_capacity_providers" "main" {
  cluster_name       = aws_ecs_cluster.main.name
  capacity_providers = ["FARGATE", "FARGATE_SPOT"]
}

resource "aws_cloudwatch_log_group" "api" {
  name              = "/ecs/${local.name}/api"
  retention_in_days = var.log_retention_days
}

resource "aws_cloudwatch_log_group" "worker" {
  name              = "/ecs/${local.name}/worker"
  retention_in_days = var.log_retention_days
}

resource "aws_cloudwatch_log_group" "db_load" {
  name              = "/ecs/${local.name}/db-load"
  retention_in_days = var.log_retention_days
}

# --- IAM: 1 execution role, 1 task role -------------------------------------

data "aws_iam_policy_document" "ecs_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}

# Kéo image, ghi log, đọc đúng 3 mật khẩu trong SSM
resource "aws_iam_role" "execution" {
  name               = "${local.name}-ecs-execution"
  assume_role_policy = data.aws_iam_policy_document.ecs_assume.json
}

resource "aws_iam_role_policy_attachment" "execution_managed" {
  role       = aws_iam_role.execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

data "aws_iam_policy_document" "execution_ssm" {
  statement {
    actions = ["ssm:GetParameters"]
    resources = [
      data.aws_ssm_parameter.db_password.arn,
      data.aws_ssm_parameter.redis_password.arn,
      data.aws_ssm_parameter.super_admin_password.arn,
    ]
  }
}

resource "aws_iam_role_policy" "execution_ssm" {
  name   = "read-secrets"
  role   = aws_iam_role.execution.id
  policy = data.aws_iam_policy_document.execution_ssm.json
}

# Quyền của chính ứng dụng: chỉ đọc/ghi bucket dữ liệu
resource "aws_iam_role" "task" {
  name               = "${local.name}-ecs-task"
  assume_role_policy = data.aws_iam_policy_document.ecs_assume.json
}

data "aws_iam_policy_document" "task" {
  statement {
    actions   = ["s3:ListBucket"]
    resources = [data.aws_s3_bucket.data.arn]
  }
  statement {
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject", "s3:PutObjectTagging", "s3:GetObjectTagging"]
    resources = ["${data.aws_s3_bucket.data.arn}/*"]
  }
}

resource "aws_iam_role_policy" "task" {
  name   = "app"
  role   = aws_iam_role.task.id
  policy = data.aws_iam_policy_document.task.json
}

# --- Task definitions --------------------------------------------------------

resource "aws_ecs_task_definition" "api" {
  family                   = "${local.name}-api"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = var.api_cpu
  memory                   = var.api_memory
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.task.arn
  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "X86_64" # Fargate Spot chỉ hỗ trợ x86_64
  }

  container_definitions = jsonencode([{
    name         = "api"
    image        = local.image
    command      = ["env"]
    essential    = true
    portMappings = [{ containerPort = 8103, protocol = "tcp" }]
    environment  = concat(local.server_environment, [{ name = "MEDPLUM_WORKERS_ENABLED", value = "[]" }])
    secrets      = local.server_secrets
    healthCheck  = local.container_healthcheck
    stopTimeout  = 60 # server cần tới 30s để dừng êm khi nhận SIGTERM (Spot bị thu hồi, deploy)
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.api.name
        awslogs-region        = var.region
        awslogs-stream-prefix = "api"
      }
    }
  }])
}

resource "aws_ecs_task_definition" "worker" {
  family                   = "${local.name}-worker"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = var.worker_cpu
  memory                   = var.worker_memory
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.task.arn
  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "X86_64"
  }

  container_definitions = jsonencode([{
    name        = "worker"
    image       = local.image
    command     = ["env"]
    essential   = true
    environment = concat(local.server_environment, [{ name = "MEDPLUM_WORKERS_ENABLED", value = "[\"*\"]" }])
    secrets     = local.server_secrets
    healthCheck = local.container_healthcheck
    stopTimeout = 60
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.worker.name
        awslogs-region        = var.region
        awslogs-stream-prefix = "worker"
      }
    }
  }])
}

# Task chạy một lần: nạp bản pg_dump (từ máy local) vào RDS. Do scripts/aws/load-db-dump.sh gọi,
# truyền DUMP_URL (presigned URL của S3) qua container override.
resource "aws_ecs_task_definition" "db_load" {
  family                   = "${local.name}-db-load"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = 1024
  memory                   = 2048
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.task.arn
  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "X86_64"
  }

  container_definitions = jsonencode([{
    name      = "db-load"
    image     = "public.ecr.aws/docker/library/postgres:16"
    essential = true
    command = ["bash", "-ceu", join(" && ", [
      "apt-get update -qq && apt-get install -y -qq --no-install-recommends curl ca-certificates redis-tools >/dev/null",
      "curl -fsSL \"$DUMP_URL\" -o /tmp/medplum.dump",
      "psql -d postgres -v ON_ERROR_STOP=1 -c 'DROP DATABASE IF EXISTS medplum WITH (FORCE)' -c 'CREATE DATABASE medplum'",
      # pg_restore trả mã lỗi cả với cảnh báo vô hại (ví dụ quyền sở hữu extension), nên kiểm tra kết quả bằng truy vấn
      "(pg_restore --no-owner --no-acl --jobs=2 -d medplum /tmp/medplum.dump || echo 'pg_restore reported warnings')",
      "psql -d medplum -v ON_ERROR_STOP=1 -tAc 'SELECT count(*) FROM \"Project\"'",
      # Cache và hàng đợi trong Valkey thuộc về DB cũ: xóa để server không đọc dữ liệu cũ
      "redis-cli --tls -h \"$REDIS_HOST\" -p 6379 FLUSHALL",
      "echo DB_LOAD_DONE",
    ])]
    environment = [
      { name = "PGHOST", value = aws_db_instance.main.address },
      { name = "PGPORT", value = tostring(aws_db_instance.main.port) },
      { name = "PGUSER", value = "medplum" },
      { name = "PGSSLMODE", value = "require" },
      { name = "REDIS_HOST", value = aws_elasticache_replication_group.main.primary_endpoint_address },
    ]
    secrets = [
      { name = "PGPASSWORD", valueFrom = data.aws_ssm_parameter.db_password.arn },
      { name = "REDISCLI_AUTH", valueFrom = data.aws_ssm_parameter.redis_password.arn },
    ]
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.db_load.name
        awslogs-region        = var.region
        awslogs-stream-prefix = "db-load"
      }
    }
  }])
}

# --- Services ----------------------------------------------------------------

resource "aws_ecs_service" "api" {
  name                              = "api"
  cluster                           = aws_ecs_cluster.main.id
  task_definition                   = aws_ecs_task_definition.api.arn
  desired_count                     = var.api_desired_count
  health_check_grace_period_seconds = 600
  enable_execute_command            = false

  # Task đầu tiên on-demand để luôn có ít nhất 1 task không bị thu hồi; phần còn lại chạy Spot
  capacity_provider_strategy {
    capacity_provider = "FARGATE"
    base              = 1
    weight            = 0
  }
  capacity_provider_strategy {
    capacity_provider = "FARGATE_SPOT"
    weight            = 1
  }

  network_configuration {
    subnets          = aws_subnet.public[*].id
    security_groups  = [aws_security_group.tasks.id]
    assign_public_ip = true
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.api.arn
    container_name   = "api"
    container_port   = 8103
  }

  deployment_minimum_healthy_percent = 100
  deployment_maximum_percent         = 200
  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  depends_on = [aws_lb_listener.http, aws_ecs_cluster_capacity_providers.main]

  lifecycle {
    ignore_changes = [desired_count] # autoscaling và load-db-dump.sh có thể đổi số task
  }
}

resource "aws_ecs_service" "worker" {
  name            = "worker"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.worker.arn
  desired_count   = var.worker_desired_count

  capacity_provider_strategy {
    capacity_provider = "FARGATE_SPOT"
    weight            = 1
  }

  network_configuration {
    subnets          = aws_subnet.public[*].id
    security_groups  = [aws_security_group.tasks.id]
    assign_public_ip = true
  }

  deployment_minimum_healthy_percent = 0 # chỉ 1 task, chấp nhận gián đoạn ngắn: lần chạy sau làm bù
  deployment_maximum_percent         = 100
  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  depends_on = [aws_ecs_cluster_capacity_providers.main]

  lifecycle {
    ignore_changes = [desired_count]
  }
}

# --- Autoscaling cho api ----------------------------------------------------

resource "aws_appautoscaling_target" "api" {
  service_namespace  = "ecs"
  resource_id        = "service/${aws_ecs_cluster.main.name}/${aws_ecs_service.api.name}"
  scalable_dimension = "ecs:service:DesiredCount"
  min_capacity       = var.api_desired_count # giữ đủ 2 task ở 2 AZ, chỉ scale ra khi tải cao
  max_capacity       = var.api_max_count
}

resource "aws_appautoscaling_policy" "api_cpu" {
  name               = "cpu-60"
  policy_type        = "TargetTrackingScaling"
  service_namespace  = aws_appautoscaling_target.api.service_namespace
  resource_id        = aws_appautoscaling_target.api.resource_id
  scalable_dimension = aws_appautoscaling_target.api.scalable_dimension

  target_tracking_scaling_policy_configuration {
    target_value       = 60
    scale_out_cooldown = 60
    scale_in_cooldown  = 300
    predefined_metric_specification {
      predefined_metric_type = "ECSServiceAverageCPUUtilization"
    }
  }
}
