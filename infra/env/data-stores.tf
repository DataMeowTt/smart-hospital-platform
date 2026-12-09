# --- PostgreSQL --------------------------------------------------------------
# Không cần parameter group riêng: server tự đặt statement_timeout và
# default_transaction_isolation cho từng kết nối (packages/server/src/database.ts).

resource "aws_db_subnet_group" "main" {
  name       = local.name
  subnet_ids = aws_subnet.private[*].id
}

resource "aws_db_instance" "main" {
  identifier     = local.name
  engine         = "postgres"
  engine_version = var.db_engine_version
  instance_class = var.db_instance_class
  multi_az       = var.db_multi_az

  # Khi khôi phục từ snapshot, AWS bỏ qua db_name và username (lấy theo snapshot)
  snapshot_identifier = var.db_snapshot_identifier
  db_name             = var.db_snapshot_identifier == null ? "medplum" : null
  username            = var.db_snapshot_identifier == null ? "medplum" : null
  password            = data.aws_ssm_parameter.db_password.value # snapshot dùng cùng mật khẩu (giữ ở bootstrap)

  allocated_storage = 20
  storage_type      = "gp3"
  storage_encrypted = true

  db_subnet_group_name   = aws_db_subnet_group.main.name
  vpc_security_group_ids = [aws_security_group.db.id]
  publicly_accessible    = false

  # PITR trong lúc môi trường đang chạy. Dữ liệu giữa các buổi được giữ bằng
  # snapshot thủ công do scripts/aws/env-down.sh tạo trước khi destroy.
  backup_retention_period = 1
  skip_final_snapshot     = true
  deletion_protection     = false
  copy_tags_to_snapshot   = true
  apply_immediately       = true

  auto_minor_version_upgrade   = true
  performance_insights_enabled = false

  lifecycle {
    # Đổi các giá trị này sẽ khiến Terraform xóa DB và tạo lại. Bỏ qua chúng để các lần apply
    # sau khi đã dựng (pipeline deploy) không bao giờ thay DB đang chạy.
    ignore_changes = [snapshot_identifier, db_name, username]
  }
}

# --- Valkey (ElastiCache) ----------------------------------------------------

resource "aws_elasticache_subnet_group" "main" {
  name       = local.name
  subnet_ids = aws_subnet.private[*].id
}

# BullMQ yêu cầu noeviction: hàng đợi không được bị xóa khi đầy bộ nhớ
resource "aws_elasticache_parameter_group" "valkey" {
  name   = "${local.name}-valkey8"
  family = "valkey8"

  parameter {
    name  = "maxmemory-policy"
    value = "noeviction"
  }
}

resource "aws_elasticache_replication_group" "main" {
  replication_group_id = local.name
  description          = "Cache, rate limit va hang doi BullMQ"
  engine               = "valkey"
  engine_version       = "8.0"
  node_type            = var.redis_node_type
  num_cache_clusters   = 1 # 1 node: Redis không phải nơi lưu dữ liệu chuẩn (ADR-06)
  port                 = 6379
  parameter_group_name = aws_elasticache_parameter_group.valkey.name

  subnet_group_name  = aws_elasticache_subnet_group.main.name
  security_group_ids = [aws_security_group.redis.id]

  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
  auth_token                 = data.aws_ssm_parameter.redis_password.value

  apply_immediately = true
}
