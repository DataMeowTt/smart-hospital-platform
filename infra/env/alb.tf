# ALB internal: không có IP public. Chỉ CloudFront (qua VPC Origin) đi vào được,
# nên mọi request đều phải qua WAF. Đoạn CloudFront -> ALB nằm trong VPC nên dùng HTTP.

resource "aws_lb" "api" {
  name               = "${local.name}-api"
  internal           = true
  load_balancer_type = "application"
  subnets            = aws_subnet.private[*].id
  security_groups    = [aws_security_group.alb.id]
  idle_timeout       = 120 # WebSocket và streaming AI ($ai)
}

resource "aws_lb_target_group" "api" {
  name                 = "${local.name}-api"
  port                 = 8103
  protocol             = "HTTP"
  target_type          = "ip"
  vpc_id               = aws_vpc.main.id
  deregistration_delay = 30

  health_check {
    path                = "/healthcheck"
    matcher             = "200"
    interval            = 15
    timeout             = 5
    healthy_threshold   = 2
    unhealthy_threshold = 3
  }
}

resource "aws_lb_listener" "http" {
  load_balancer_arn = aws_lb.api.arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }
}
