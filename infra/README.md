# Triển khai lên AWS

Môi trường demo **tạm thời**: dựng bằng một lệnh khi cần, gỡ hẳn sau khi dùng. Lúc đang chạy tốn khoảng **$0.22/giờ** (ap-southeast-1); gỡ xong gần như $0. Dữ liệu được giữ giữa các buổi bằng snapshot RDS.

```text
                 Người dùng
                     │ HTTPS (*.cloudfront.net)
   ┌──────────── CloudFront ─────────────────────────────┐
   │ admin / patient / doctor        api (+ WAF)         │
   │ S3 (OAC)                        VPC Origin          │
   └─────────────────────────────────────┬───────────────┘
 VPC (2 AZ, không NAT)                   │
   private: ALB internal ◄───────────────┘
              │
   public:  ECS Fargate  api ×2 (1 on-demand + 1 Spot), worker ×1 (Spot)
              │          (public IP chỉ để đi ra; SG chỉ nhận từ ALB)
   private: RDS PostgreSQL 16 (db.t4g.small)   ElastiCache Valkey 8 (t4g.micro)
```

| Thư mục | Nội dung |
|---|---|
| `infra/bootstrap/` | Dựng **một lần**, giữ lâu dài: state Terraform, ECR, bucket dữ liệu (file đính kèm, dump DB), mật khẩu trong SSM, SNS cảnh báo, Budgets, role cho GitHub Actions. State để ở máy local. |
| `infra/env/` | Dựng/gỡ mỗi buổi: VPC, ALB, ECS, RDS, ElastiCache, CloudFront, WAF, CloudWatch. State trên S3. |
| `scripts/aws/` | `build-image.sh`, `deploy.sh`, `env-up.sh`, `env-down.sh`, `load-db-dump.sh`, `deploy-frontends.sh`, `smoke-test.sh` |
| `.github/workflows/` | `ci-cd` (tự chạy khi push), `env-up`, `env-down` (bấm tay), `terraform-check` |

## Chuẩn bị (một lần)

Cần: AWS CLI đăng nhập vào tài khoản (quyền admin), Terraform ≥ 1.10, Node 24, Docker.

1. **Bootstrap:**

   ```sh
   cp infra/bootstrap/terraform.tfvars.example infra/bootstrap/terraform.tfvars   # điền email, repo GitHub
   terraform -chdir=infra/bootstrap init
   terraform -chdir=infra/bootstrap apply
   ```

   Mở email và bấm link xác nhận của AWS SNS, nếu không sẽ không nhận được cảnh báo.
   `terraform.tfstate` của bootstrap chứa mật khẩu: giữ ở máy, không commit (đã có trong `.gitignore`).

2. **GitHub** (nếu dùng CI): thêm secret `AWS_ROLE_ARN` = output `github_actions_role_arn`, và tạo Environment tên `aws` (Settings → Environments). Nếu đặt *Required reviewers* cho environment này thì env-up, env-down **và mỗi lần deploy tự động** đều phải có người bấm duyệt; muốn deploy hoàn toàn tự động thì không đặt.

3. **Image server:** chạy tay workflow `ci-cd` (Actions → ci-cd → Run workflow), hoặc `scripts/aws/build-image.sh` (trên Mac Apple Silicon build amd64 rất chậm, nên dùng CI).

## CI/CD

Workflow [`ci-cd`](../.github/workflows/ci-cd.yml) chạy mỗi lần push lên `main` và chỉ làm phần việc ứng với phần code đã đổi:

| Phần đổi | Test | Build | Deploy (khi môi trường đang bật) |
|---|---|---|---|
| Server (`packages/server`, `core`, `fhir-router`, Dockerfile...) | Test nghiệp vụ của server: `booking`, `primarydoctor`, `consent`, `config`, trên PostgreSQL và Redis thật | Image mới, tag = git SHA và `latest` | Rolling update api và worker: task mới khỏe thì mới thay task cũ; lỗi thì ECS tự rollback và job báo đỏ |
| Web (`apps/*`, `packages/app`, `packages/react`...) | Test của cổng bệnh nhân và ứng dụng bác sĩ | | Build lại 3 app, đưa lên S3, xóa cache CloudFront |
| Hạ tầng (`infra/env`) | `terraform-check` | | `terraform apply` |

- **Môi trường đang tắt:** chỉ test và build image, bước deploy báo "không có gì để deploy". Lần `env-up` sau tự dùng image `latest` và code mới nhất.
- **Pull request:** chỉ chạy test, không đụng tới AWS.
- **Chạy tay** (Run workflow): làm tất cả các bước, dùng khi muốn deploy lại toàn bộ.
- Test lỗi thì không build, không deploy. Sau mỗi lần deploy đều chạy `smoke-test.sh`.
- Deploy không bao giờ chạy cùng lúc với `env-up`/`env-down` (chung nhóm `concurrency`).
- Deploy giữ nguyên Multi-AZ và không bao giờ thay DB đang chạy.

Deploy bằng tay từ máy: `scripts/aws/deploy.sh [--image-tag <tag>] [--infra] [--web]`.

## Buổi chạy thử

```sh
npm ci
scripts/aws/env-up.sh --fresh       # DB trống, server tự tạo bảng (~30-45 phút toàn bộ)
scripts/aws/load-db-dump.sh         # nạp dữ liệu demo từ PostgreSQL local (đã chạy scripts/demo/setup.sh)
# ... đi luồng đặt lịch, chạy k6, kill task, xem dashboard ...
scripts/aws/env-down.sh             # chụp snapshot rồi gỡ hết
```

`load-db-dump.sh` thay toàn bộ DB trên AWS bằng bản local, nên mật khẩu mọi tài khoản (kể cả `admin@example.com`) giống máy local, xem [scripts/demo/README.md](../scripts/demo/README.md).

## Buổi demo

Bắt đầu sớm khoảng 1 tiếng:

```sh
scripts/aws/env-up.sh --multi-az    # khôi phục từ snapshot mới nhất, bật Multi-AZ để demo failover
# ... demo ...
scripts/aws/env-down.sh
```

Hoặc chạy workflow `env-up` / `env-down` trên GitHub. Thời gian `env-up` in ra cuối cùng chính là số đo RTO (dựng lại toàn bộ từ snapshot).

URL của các ứng dụng là domain `*.cloudfront.net`, **đổi sau mỗi lần dựng**; `env-up.sh` in ra ở cuối.

## Cấu hình server

Server đọc toàn bộ config từ biến môi trường `MEDPLUM_*` (xem `infra/env/ecs.tf`). Mật khẩu DB, Valkey và super admin nằm trong SSM Parameter Store (`/smart-hospital/*`), ECS đọc lúc khởi động task. Một số lựa chọn:

- `MEDPLUM_EMAIL_PROVIDER=none`: không gửi email; thông báo vẫn lưu thành `Communication` trong app.
- `MEDPLUM_REGISTER_ENABLED=true`: bắt buộc, vì cổng bệnh nhân tự đăng ký qua `/auth/newuser`.
- Kết nối PostgreSQL bằng TLS có kiểm tra chứng chỉ (CA bundle của RDS), Valkey bằng TLS + AUTH.
- File đính kèm lưu trong bucket `smart-hospital-data-<account>` (key `binary/...`), sống qua các lần dựng lại.
- reCAPTCHA và Google login tắt trên bản build demo.

## Observability

Dashboard CloudWatch `smart-hospital-demo` (link in ra sau `env-up`): request, 5xx, p50/p95/p99, task khỏe, CPU/RAM ECS, RDS, và 2 business metric lấy từ log (lịch mới, lịch tự hủy vì quá hạn). 4 alarm gửi email qua SNS: 5xx > 1%, p95 > 800ms, không còn task khỏe, RDS sắp đầy.

Log: CloudWatch Logs `/ecs/smart-hospital-demo/{api,worker,db-load}`, giữ 14 ngày.

## Chi phí và an toàn

- Budgets gửi email khi chi phí tháng vượt $5 và $10. Quên `env-down` tốn khoảng $5/ngày.
- Snapshot giữ 2 bản mới nhất (`env-down.sh --keep <n>`).
- Sau `env-down`, script liệt kê tài nguyên còn mang tag `Env=demo` để kiểm tra.

## Hạn chế đã biết

- Server đặt `trust proxy = 1` (`packages/server/src/app.ts`). Sau CloudFront và ALB có 2 lớp proxy, nên server thấy IP của CloudFront thay vì IP người dùng: mọi người dùng chung một hạn mức rate limit, và IP lưu trong lịch sử đăng nhập là IP nội bộ. Vì vậy hạn mức đăng nhập được nâng từ 5 lên 1000 lần/phút (`MEDPLUM_DEFAULT_LOGIN_RATE_LIMIT`), còn chống dò mật khẩu theo IP thật do rule rate-based của WAF đảm nhận (300 request/5 phút mỗi IP tới `/auth/*`, `/oauth2/*`).
- Đoạn CloudFront → ALB dùng HTTP bên trong VPC (không mua domain nên không có chứng chỉ cho ALB).
- Lần `env-up --fresh` đầu tiên, server tạo bảng và nạp dữ liệu FHIR mất vài phút; health check đã chừa 10 phút.
- Nếu `terraform destroy` báo subnet hoặc security group còn phụ thuộc (ENI của VPC Origin chưa được giải phóng), chờ vài phút rồi chạy lại `env-down.sh --no-snapshot`.
