# Observability tối giản: log + metrics có sẵn của AWS, 2 business metric từ log, 1 dashboard, 4 alarm.
# Không cần agent: OpenTelemetry của server chỉ bật khi có OTLP_*_ENDPOINT, ở đây để trống.

locals {
  metric_namespace = "SmartHospital/${var.env}"
  alb_dim          = aws_lb.api.arn_suffix
  tg_dim           = aws_lb_target_group.api.arn_suffix
}

# --- Business metrics từ log JSON của server ---------------------------------

# Mỗi request POST /booking trả 201 là một lịch hẹn mới (log "Request served" của packages/server/src/app.ts)
resource "aws_cloudwatch_log_metric_filter" "bookings_created" {
  name           = "bookings-created"
  log_group_name = aws_cloudwatch_log_group.api.name
  pattern        = "{ $.msg = \"Request served\" && $.method = \"POST\" && $.path = \"/booking\" && $.status = 201 }"

  metric_transformation {
    name          = "BookingsCreated"
    namespace     = local.metric_namespace
    value         = "1"
    default_value = "0"
    unit          = "Count"
  }
}

# Worker log "Booking maintenance" kèm số lịch tự hủy vì quá hạn (packages/server/src/workers/booking.ts)
resource "aws_cloudwatch_log_metric_filter" "bookings_expired" {
  name           = "bookings-expired"
  log_group_name = aws_cloudwatch_log_group.worker.name
  pattern        = "{ $.msg = \"Booking maintenance\" && $.expired > 0 }"

  metric_transformation {
    name          = "BookingsExpired"
    namespace     = local.metric_namespace
    value         = "$.expired"
    default_value = "0"
    unit          = "Count"
  }
}

# --- Alarms ------------------------------------------------------------------

resource "aws_cloudwatch_metric_alarm" "api_5xx_rate" {
  alarm_name          = "${local.name}-api-5xx-rate"
  alarm_description   = "Hon 1% request tra loi 5xx trong 5 phut"
  comparison_operator = "GreaterThanThreshold"
  threshold           = 1
  evaluation_periods  = 1
  treat_missing_data  = "notBreaching"
  alarm_actions       = [data.aws_sns_topic.alerts.arn]
  ok_actions          = [data.aws_sns_topic.alerts.arn]

  metric_query {
    id          = "rate"
    expression  = "100 * errors / MAX([errors, requests])"
    label       = "5xx %"
    return_data = true
  }
  metric_query {
    id = "errors"
    metric {
      namespace   = "AWS/ApplicationELB"
      metric_name = "HTTPCode_Target_5XX_Count"
      dimensions  = { LoadBalancer = local.alb_dim }
      period      = 300
      stat        = "Sum"
    }
  }
  metric_query {
    id = "requests"
    metric {
      namespace   = "AWS/ApplicationELB"
      metric_name = "RequestCount"
      dimensions  = { LoadBalancer = local.alb_dim }
      period      = 300
      stat        = "Sum"
    }
  }
}

resource "aws_cloudwatch_metric_alarm" "api_p95_latency" {
  alarm_name          = "${local.name}-api-p95-latency"
  alarm_description   = "p95 thoi gian phan hoi cua API vuot 800ms trong 2 chu ky 1 phut"
  namespace           = "AWS/ApplicationELB"
  metric_name         = "TargetResponseTime"
  dimensions          = { LoadBalancer = local.alb_dim }
  extended_statistic  = "p95"
  period              = 60
  evaluation_periods  = 2
  threshold           = 0.8
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [data.aws_sns_topic.alerts.arn]
  ok_actions          = [data.aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "api_no_healthy_host" {
  alarm_name          = "${local.name}-api-no-healthy-host"
  alarm_description   = "Khong con task api nao khoe"
  namespace           = "AWS/ApplicationELB"
  metric_name         = "HealthyHostCount"
  dimensions          = { LoadBalancer = local.alb_dim, TargetGroup = local.tg_dim }
  statistic           = "Minimum"
  period              = 60
  evaluation_periods  = 2
  threshold           = 1
  comparison_operator = "LessThanThreshold"
  treat_missing_data  = "breaching"
  alarm_actions       = [data.aws_sns_topic.alerts.arn]
  ok_actions          = [data.aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "db_low_storage" {
  alarm_name          = "${local.name}-db-low-storage"
  alarm_description   = "RDS con duoi 2 GB dung luong trong"
  namespace           = "AWS/RDS"
  metric_name         = "FreeStorageSpace"
  dimensions          = { DBInstanceIdentifier = aws_db_instance.main.identifier }
  statistic           = "Minimum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 2 * 1024 * 1024 * 1024
  comparison_operator = "LessThanThreshold"
  alarm_actions       = [data.aws_sns_topic.alerts.arn]
  ok_actions          = [data.aws_sns_topic.alerts.arn]
}

# --- Dashboard ---------------------------------------------------------------

resource "aws_cloudwatch_dashboard" "main" {
  dashboard_name = local.name
  dashboard_body = jsonencode({
    widgets = [
      {
        type = "metric", x = 0, y = 0, width = 12, height = 6
        properties = {
          title  = "API: request va loi"
          region = var.region
          stat   = "Sum"
          period = 60
          metrics = [
            ["AWS/ApplicationELB", "RequestCount", "LoadBalancer", local.alb_dim, { label = "Request" }],
            [".", "HTTPCode_Target_5XX_Count", ".", ".", { label = "5xx" }],
            [".", "HTTPCode_Target_4XX_Count", ".", ".", { label = "4xx" }],
          ]
        }
      },
      {
        type = "metric", x = 12, y = 0, width = 12, height = 6
        properties = {
          title  = "API: thoi gian phan hoi (giay)"
          region = var.region
          period = 60
          metrics = [
            ["AWS/ApplicationELB", "TargetResponseTime", "LoadBalancer", local.alb_dim, { stat = "p50", label = "p50" }],
            ["...", { stat = "p95", label = "p95" }],
            ["...", { stat = "p99", label = "p99" }],
          ]
          annotations = { horizontal = [{ value = 0.5, label = "NFR p95 500ms" }] }
        }
      },
      {
        type = "metric", x = 0, y = 6, width = 8, height = 6
        properties = {
          title  = "Task api khoe"
          region = var.region
          stat   = "Minimum"
          period = 60
          metrics = [
            ["AWS/ApplicationELB", "HealthyHostCount", "TargetGroup", local.tg_dim, "LoadBalancer", local.alb_dim],
            [".", "UnHealthyHostCount", ".", ".", ".", "."],
          ]
        }
      },
      {
        type = "metric", x = 8, y = 6, width = 8, height = 6
        properties = {
          title  = "ECS CPU / RAM (%)"
          region = var.region
          stat   = "Average"
          period = 60
          metrics = [
            ["AWS/ECS", "CPUUtilization", "ClusterName", aws_ecs_cluster.main.name, "ServiceName", "api", { label = "api CPU" }],
            [".", "MemoryUtilization", ".", ".", ".", ".", { label = "api RAM" }],
            [".", "CPUUtilization", ".", ".", ".", "worker", { label = "worker CPU" }],
            [".", "MemoryUtilization", ".", ".", ".", ".", { label = "worker RAM" }],
          ]
        }
      },
      {
        type = "metric", x = 16, y = 6, width = 8, height = 6
        properties = {
          title  = "RDS"
          region = var.region
          period = 60
          metrics = [
            ["AWS/RDS", "CPUUtilization", "DBInstanceIdentifier", aws_db_instance.main.identifier, { stat = "Average", label = "CPU %" }],
            [".", "DatabaseConnections", ".", ".", { stat = "Maximum", label = "Connections", yAxis = "right" }],
          ]
        }
      },
      {
        type = "metric", x = 0, y = 12, width = 12, height = 6
        properties = {
          title  = "Nghiep vu: lich hen"
          region = var.region
          stat   = "Sum"
          period = 300
          metrics = [
            [local.metric_namespace, "BookingsCreated", { label = "Lich moi" }],
            [".", "BookingsExpired", { label = "Tu huy vi qua han" }],
          ]
        }
      },
      {
        type = "alarm", x = 12, y = 12, width = 12, height = 6
        properties = {
          title = "Canh bao"
          alarms = [
            aws_cloudwatch_metric_alarm.api_5xx_rate.arn,
            aws_cloudwatch_metric_alarm.api_p95_latency.arn,
            aws_cloudwatch_metric_alarm.api_no_healthy_host.arn,
            aws_cloudwatch_metric_alarm.db_low_storage.arn,
          ]
        }
      },
    ]
  })
}
