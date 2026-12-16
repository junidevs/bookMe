# bookMe on AWS

A plan for moving bookMe from local k3d to AWS. The application, images and manifests stay the same; we only replace the parts that imitate production locally. Region: Frankfurt (`eu-central-1`), because we expect customers from Poland.

Status as of **16 December 2026**. None of this has been deployed or run on AWS: this is a description and a cost estimate, not a tested configuration.

## Architecture

```
browser ──► CloudFront (Free plan) ──► S3: /mfe/<module>/v1/<version>/index.js, manifest.json
     │
     └──► ALB (ACM, TLS 1.3 + ML-KEM, AWS WAF) ──► EKS Auto Mode, namespace bookme
                                                   ├─ web (Next)     ──► api
                                                   ├─ panel (nginx)
                                                   └─ api (NestJS)   ──► RDS for PostgreSQL 18 (Multi-AZ, KMS)
                                                                     └──► Cognito (OIDC)
GitHub Actions ──OIDC──► IAM role ──► ECR, S3, kubectl apply -k infra/k8s/aws
```

| Locally today                 | On AWS                                                  | Why                                                                                        |
| ----------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| modules in nginx              | S3 and CloudFront                                       | old versions stay in S3, so a deployment does not break open pages or other people's sites |
| k3d                           | EKS Auto Mode and the `infra/k8s/aws` overlay           | the same manifests, AWS manages the nodes                                                  |
| Traefik                       | Application Load Balancer                               | traffic in two zones, certificate from ACM                                                 |
| Postgres in the cluster       | RDS for PostgreSQL 18, Multi-AZ                         | backups, PITR, failover                                                                    |
| `dev-idp`                     | Cognito (or another OIDC provider)                      | a change only in the `OIDC_*` variables                                                    |
| secrets in the manifest       | Secrets Manager                                         | rotation and access log                                                                    |
| rate limit in the API         | AWS WAF in front of the ALB, the limit in the API stays | cuts off a flood of requests before it reaches the pods                                    |
| `kubectl apply` from a laptop | GitHub Actions via OIDC                                 | no long-lived AWS keys                                                                     |

### What changes in the repo

- **`infra/k8s/aws`**: an overlay on `infra/k8s/production`. It replaces the Traefik ingress with an ALB ingress (`ingressClassName: alb`, annotations `alb.ingress.kubernetes.io/certificate-arn`, `ssl-policy`, `wafv2-acl-arn`), removes `tls.yaml` (TLS terminates at the ALB, certificate from ACM), removes Postgres (RDS takes its place) and points to images in ECR. The NetworkPolicies from `production` stay, with the ALB and RDS subnet ranges.
- **`infra/aws`**: Terraform for the VPC (two zones, public and private subnets), EKS Auto Mode, RDS, S3 and CloudFront, WAF, Cognito, Secrets Manager, KMS, ECR, Route 53 and IAM roles for GitHub. Not written yet: Terraform is not on the list of tools I am allowed to download, so it could not be checked even with `terraform validate`.
- **Secrets**: External Secrets Operator or Secrets Store CSI Driver reads `DATABASE_URL`, `OIDC_CLIENT_SECRET` and `BACKUP_KEY` from Secrets Manager; only the secret names stay in the repo.
- **`TRUST_PROXY`**: the ranges of the public subnets where the ALB runs (e.g. `10.0.0.0/24,10.0.1.0/24`). Never a hop count (see `docs/security-audit.md`, P0).

Protection against double booking requires `btree_gist`. [It is on the list of RDS for PostgreSQL 18 extensions](https://docs.aws.amazon.com/AmazonRDS/latest/PostgreSQLReleaseNotes/postgresql-extensions.html), at version 1.8 for versions 18.1 to 18.7 (checked 16.12.2026).

## Stages

| Stage             | What runs                                                                                                   | When it is worth it                                |
| ----------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 0. Local          | k3d on a laptop (`pnpm start`)                                                                              | now                                                |
| 1. First customer | one EC2 with k3s and the `production` overlay, RDS Single-AZ, modules on CloudFront                         | when someone really books                          |
| 2. No downtime    | EKS Auto Mode in two zones, RDS Multi-AZ, ALB and WAF, deployments from GitHub                              | when an hour of outage costs more than the cluster |
| 3. Many teams     | an environment for every PR, autoscaling, separate AWS accounts (dev, prod, logs) through AWS Organizations | when several teams develop the modules             |

In stage 1, TLS terminates at Traefik in k3s, with `TLSOption` and cert-manager from `infra/k8s/production` (checked locally in P2). Images are then also built for `linux/arm64` (Graviton): `PLATFORMS=linux/amd64,linux/arm64 docker buildx bake -f infra/docker/docker-bake.hcl`, and the `release` workflow does this on its own ([decision 0023](../decisions/0023-arm64-images-for-graviton.md)). Checked locally under QEMU emulation: the arm64 images of the API and the site started, the API read the salon from Postgres, and the site rendered the booking card. They have not been run on a real Graviton. If something failed, the fallback is `t3.medium` at 0.048 USD/h.

I do not propose App Runner: AWS [closed it to new customers](https://docs.aws.amazon.com/apprunner/latest/dg/apprunner-availability-change.html) and points them to ECS Express Mode.

## Costs

### Where the prices come from

All prices come from the public [AWS Price List API](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/index.json), which is the same data that AWS Pricing Calculator uses. The region is `eu-central-1`, prices are in USD, on demand, excluding tax. I downloaded the files on 16.12.2026. I did not use the calculator because it is an interactive application (more in question 1).

| Service            | Pricing page                                                                                        | Price file (publication date)                                                                                                               |
| ------------------ | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| EC2, EBS, NAT      | [aws.amazon.com/ec2/pricing/on-demand](https://aws.amazon.com/ec2/pricing/on-demand/)               | [AmazonEC2](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonEC2/current/eu-central-1/index.json) (14.12.2026)                 |
| EKS, Auto Mode     | [aws.amazon.com/eks/pricing](https://aws.amazon.com/eks/pricing/)                                   | [AmazonEKS](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonEKS/current/eu-central-1/index.json) (15.12.2026)                 |
| RDS for PostgreSQL | [aws.amazon.com/rds/postgresql/pricing](https://aws.amazon.com/rds/postgresql/pricing/)             | [AmazonRDS](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRDS/current/eu-central-1/index.json) (15.12.2026)                 |
| ALB                | [aws.amazon.com/elasticloadbalancing/pricing](https://aws.amazon.com/elasticloadbalancing/pricing/) | [AWSELB](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSELB/current/eu-central-1/index.json) (10.12.2026)                       |
| Public IPv4        | [aws.amazon.com/vpc/pricing](https://aws.amazon.com/vpc/pricing/)                                   | [AmazonVPC](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonVPC/current/eu-central-1/index.json) (14.12.2026)                 |
| WAF                | [aws.amazon.com/waf/pricing](https://aws.amazon.com/waf/pricing/)                                   | [awswaf](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/awswaf/current/eu-central-1/index.json) (03.12.2026)                       |
| CloudFront         | [aws.amazon.com/cloudfront/pricing](https://aws.amazon.com/cloudfront/pricing/)                     | [AmazonCloudFront](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonCloudFront/current/eu-central-1/index.json) (19.10.2026)   |
| S3                 | [aws.amazon.com/s3/pricing](https://aws.amazon.com/s3/pricing/)                                     | [AmazonS3](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonS3/current/eu-central-1/index.json) (14.12.2026)                   |
| Secrets Manager    | [aws.amazon.com/secrets-manager/pricing](https://aws.amazon.com/secrets-manager/pricing/)           | [AWSSecretsManager](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSSecretsManager/current/eu-central-1/index.json) (10.12.2026) |
| KMS                | [aws.amazon.com/kms/pricing](https://aws.amazon.com/kms/pricing/)                                   | [awskms](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/awskms/current/eu-central-1/index.json) (10.12.2026)                       |
| Route 53           | [aws.amazon.com/route53/pricing](https://aws.amazon.com/route53/pricing/)                           | [AmazonRoute53](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRoute53/current/index.json) (10.12.2026)                      |
| ECR                | [aws.amazon.com/ecr/pricing](https://aws.amazon.com/ecr/pricing/)                                   | [AmazonECR](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonECR/current/eu-central-1/index.json) (10.12.2026)                 |
| CloudWatch Logs    | [aws.amazon.com/cloudwatch/pricing](https://aws.amazon.com/cloudwatch/pricing/)                     | [AmazonCloudWatch](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonCloudWatch/current/eu-central-1/index.json) (11.12.2026)   |
| Cognito            | [aws.amazon.com/cognito/pricing](https://aws.amazon.com/cognito/pricing/)                           | [AmazonCognito](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonCognito/current/eu-central-1/index.json) (19.11.2026)         |
| Data transfer      | [aws.amazon.com/ec2/pricing/on-demand](https://aws.amazon.com/ec2/pricing/on-demand/)               | [AWSDataTransfer](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSDataTransfer/current/eu-central-1/index.json) (10.12.2026)     |

### Unit prices, Frankfurt, 16.12.2026

| Item                                                           | Price (USD)                                                                                 |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| EKS, cluster on standard support                               | 0.10 / h (approx. 73 / month)                                                               |
| EKS, extended support surcharge (after 14 months on a version) | +0.50 / h, 0.60 / h in total                                                                |
| EKS Auto Mode, fee for t4g.medium / t4g.large / m7g.large      | 0.00461 / 0.00922 / 0.01174 per node-hour                                                   |
| EC2 t4g.medium / t4g.large / m7g.large / t3.medium (Linux)     | 0.0384 / 0.0768 / 0.0978 / 0.048 per hour                                                   |
| EBS gp3                                                        | 0.0952 per GB-month                                                                         |
| NAT Gateway                                                    | 0.052 / h and 0.052 per GB processed                                                        |
| Public IPv4 address in use                                     | 0.005 / h                                                                                   |
| ALB                                                            | 0.027 / h and 0.008 per LCU-hour                                                            |
| RDS PostgreSQL db.t4g.micro / small / medium, Single-AZ        | 0.019 / 0.037 / 0.074 per hour                                                              |
| RDS PostgreSQL db.t4g.small / medium / m7g.large, Multi-AZ     | 0.074 / 0.149 / 0.401 per hour                                                              |
| RDS gp3, Single-AZ / Multi-AZ                                  | 0.137 / 0.274 per GB-month                                                                  |
| RDS backups beyond the free allowance                          | 0.103 per GB-month                                                                          |
| WAF                                                            | 5 per web ACL / month, 1 per rule / month, 0.60 per million requests                        |
| CloudFront, flat-rate plans                                    | Free 0, Pro 15, Business 200, Premium from 1000 per distribution / month                    |
| CloudFront, pay-as-you-go (Europe)                             | first 1 TB and 10 million requests free, then 0.085 per GB, 0.012 per 10,000 HTTPS requests |
| S3 Standard                                                    | 0.0245 per GB-month                                                                         |
| Secrets Manager                                                | 0.40 per secret / month, 0.05 per 10,000 calls                                              |
| KMS                                                            | 1 per key version / month (the first two rotations are charged)                             |
| Route 53                                                       | 0.50 per zone / month                                                                       |
| ECR                                                            | 0.10 per GB-month                                                                           |
| CloudWatch Logs                                                | 0.63 per GB of ingested logs, 0.0324 per GB-month of storage                                |
| Cognito Essentials / Plus                                      | 10,000 MAU free (Essentials only), then 0.015 / 0.020 per MAU                               |
| Transfer from AWS to the internet                              | 100 GB / month free for all services combined, then 0.09 per GB                             |

The prices in the plan match today's. EKS costs 0.10 USD/h, and 0.60 USD/h after 14 months. The Auto Mode fee in Frankfurt is 12% of the node price: 0.00922 for a t4g.large at 0.0768 USD/h. CloudFront has a Free plan at 0 USD (1 million requests, 100 GB, 5 WAF rules) and Pro at 15 USD (10 million requests, 50 TB, 25 rules). The Free and Pro plans do not support servers in a private VPC; only the Business plan can do that. Flat-rate plans [have no overage charges](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/flat-rate-pricing-plan.html). With constant, large overuse, AWS may degrade delivery.

### Stage 1: one server

| Item                                                 | USD / month    |
| ---------------------------------------------------- | -------------- |
| EC2 t4g.medium (k3s, all pods except the database)   | 28.03          |
| EBS gp3 30 GB                                        | 2.86           |
| Public IPv4 address of the server                    | 3.65           |
| RDS db.t4g.small, Single-AZ                          | 27.01          |
| RDS gp3 20 GB                                        | 2.74           |
| RDS backups: upper bound, 20 GB beyond the allowance | 2.06           |
| CloudFront, Free plan (modules)                      | 0.00           |
| S3 1 GB (modules, all versions)                      | 0.02           |
| Secrets Manager, 4 secrets                           | 1.60           |
| KMS, 1 key                                           | 1.00           |
| Route 53, 1 zone                                     | 0.50           |
| ECR, 3 GB of images                                  | 0.30           |
| CloudWatch Logs, 1 GB                                | 0.66           |
| Cognito Essentials (below 10,000 MAU)                | 0.00           |
| Transfer to the internet (below 100 GB)              | 0.00           |
| **Total**                                            | **approx. 70** |

### Stage 2: no downtime

| Item                                      | USD / month     |
| ----------------------------------------- | --------------- |
| EKS, cluster                              | 73.00           |
| EC2, 2 × t4g.large (one in each zone)     | 112.13          |
| EKS Auto Mode, fee for 2 × t4g.large      | 13.46           |
| EBS gp3, 2 × 20 GB (nodes)                | 3.81            |
| NAT Gateway, 1 unit                       | 37.96           |
| NAT, 20 GB processed                      | 1.04            |
| Public IPv4: 2 for the ALB and 1 for NAT  | 10.95           |
| ALB, hours                                | 19.71           |
| ALB, 1 LCU on average                     | 5.84            |
| RDS db.t4g.medium, Multi-AZ               | 108.77          |
| RDS gp3 Multi-AZ, 20 GB                   | 5.48            |
| RDS backups: upper bound                  | 2.06            |
| WAF: web ACL, 5 rules, 5 million requests | 13.00           |
| CloudFront, Free plan (modules)           | 0.00            |
| S3, Secrets Manager, KMS, Route 53, ECR   | 3.42            |
| CloudWatch Logs, 5 GB                     | 3.31            |
| Cognito Essentials (below 10,000 MAU)     | 0.00            |
| **Total**                                 | **approx. 414** |

The assumptions that change the result the most:

- **One NAT instead of two:** an outage of its zone cuts off outbound internet access (Cognito, Sentry), but not traffic to the site. A second NAT is +38 USD.
- **Traffic** up to a few million requests a month. With more traffic, LCU, WAF, logs and transfer grow.
- **No Savings Plans or Reserved Instances.** A one-year commitment usually lowers EC2 and RDS costs, but I did not price those rates.
- **Auto Mode node disks** I assumed at 20 GB each; I did not check how much Auto Mode allocates by default.

## Answers to the open questions

### 1. How much do stages 1 and 2 cost per month in Frankfurt according to AWS Pricing Calculator?

**Stage 1 approx. 70 USD, stage 2 approx. 414 USD a month** (breakdown above). Calculated from AWS Price List API, which the calculator also uses, but not in the calculator itself. The calculator is a browser application: a saved estimate gets a public link, and I am not allowed to publish anything. To get an official estimate, enter the items from the tables at [calculator.aws](https://calculator.aws/), region EU (Frankfurt). Differences should come only from rounding and from items the calculator does not include by default (public IPv4, RDS backups).

### 2. Does the cheap CloudFront plan allow limiting the number of requests from one IP address?

**Yes, according to the [plan description](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/flat-rate-pricing-plan.html) (16.12.2026).** The Free and Pro plans have "IP-based rate limiting", which blocks an address after it exceeds a set number of requests in a 5-minute window. The documentation does not say whether this is a full AWS WAF rate-based rule with its options: windows of 1, 2, 5 or 10 minutes, a minimum of 10 requests and counting by header. This needs to be checked in the console after setting up the plan.

For bookMe this matters little. CloudFront serves only the static modules from S3. The API, login and bookings go through the ALB with a regional WAF, where a [rate-based rule](https://docs.aws.amazon.com/waf/latest/developerguide/waf-rule-statement-type-rate-based-high-level-settings.html) has the full options. Hence the second half of the answer: the Free plan does not support servers in a private VPC, so the site and the API could not be hidden behind it. That needs the Business plan at 200 USD.

Proposed WAF rules on the ALB:

1. A limit of 300 requests per 5 minutes per address for `/api/`.
2. A limit of 20 per 5 minutes per address for `POST /api/v1/businesses/*/bookings` and `/api/auth/`.
3. `AWSManagedRulesCommonRuleSet`.
4. `AWSManagedRulesKnownBadInputsRuleSet`.
5. `AWSManagedRulesAmazonIpReputationList`.

The limit in the API (`@nestjs/throttler` with a counter in Postgres) stays as a second line of defence, also per account.

### 3. How much data may be lost after a database failure and how long may a restore take?

This is a business decision. I propose the following targets and state what they are based on:

|                                 | Stage 1 (Single-AZ)                                                                | Stage 2 (Multi-AZ)                            |
| ------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------- |
| Database server or zone failure | RPO up to 5 min, RTO up to 1 h                                                     | RPO 0 for committed transactions, RTO 1–2 min |
| Human error, bad migration      | RPO up to 5 min (PITR), RTO up to 1 h                                              | the same                                      |
| Loss of a region                | out of scope (manual backup `pnpm db:backup`, once a day, to S3 in another region) | the same                                      |

What this rests on:

- **Multi-AZ:** RDS [keeps a synchronous copy in another zone](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZSingleStandby.html), and [failover usually takes 60–120 seconds](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZ.Failover.html), longer with large transactions. I infer RPO 0 from synchronous replication; the page does not state it directly. The API survives failover: it has timeouts on connections, and the pool reconnects.
- **PITR:** RDS [uploads the transaction log to S3 every 5 minutes](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_PIT.html). A restore creates a new instance, and then `DATABASE_URL` has to be repointed through Secrets Manager and the API restarted. AWS does not give a restore time, so 1 h is a target to verify with a drill, not a fact.
- **Retention:** [from 0 to 35 days](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_WorkingWithAutomatedBackups.BackupRetention.html). I propose 14 days.
- **Restore drill:** once a quarter, restore PITR to a new instance and run `pnpm db:backup verify` on it, which compares the row counts in the tables.

### 4. Is Cognito enough when there are many salons, each with a few staff members?

**Yes, one user pool is enough, because the application, not Cognito, keeps salons apart.** The API links the account (`sub`) to a salon in its own database, and every owner panel query filters by the salon of the logged-in owner. Cognito only confirms identity. Of the [Cognito multi-tenancy options](https://docs.aws.amazon.com/cognito/latest/developerguide/multi-tenant-application-best-practices.html) (a pool, app client, group or attribute per salon) we need none. A pool per salon would hit the [limit of 1000 pools per region](https://docs.aws.amazon.com/cognito/latest/developerguide/quotas.html), and one pool can have at most 10,000 groups.

What is missing and what needs doing:

- **Staff:** done in the application, with no changes in Cognito ([decision 0021](../decisions/0021-salon-team.md)). The owner invites a staff member by e-mail address in the panel. The invitation is accepted by the first login with that address verified. A staff member sees the agenda and cancels visits, but only the owner manages the team. In Cognito it is enough that the pool requires e-mail address verification and the `email_verified` attribute goes into the token.
- **Cost:** on the Essentials plan [10,000 MAU free, then 0.015 USD per MAU](https://aws.amazon.com/cognito/pricing/). A thousand salons with five people each is 5000 MAU, i.e. 0 USD.
- **When Cognito stops being enough:** a need for corporate login for salon chains (SAML) or separate domains. SAML and OIDC federation costs 0.015 USD per MAU above 50. Changing the provider means changing only the `OIDC_*` variables.

## Login: Cognito, MFA and passkeys (P0 requirement)

The application does not store passwords; the OIDC provider does. In production we require owners to use MFA or a passkey:

1. A user pool on the **Essentials plan**: [passkeys are in all plans except Lite](https://docs.aws.amazon.com/cognito/latest/developerguide/amazon-cognito-user-pools-authentication-flow-methods.html), and e-mail MFA only in Essentials and Plus.
2. **MFA enforcement: Require MFA** (`MfaConfiguration: ON`), TOTP and e-mail methods, no SMS: SMS is paid and vulnerable to number hijacking. [Instructions](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-settings-mfa.html). A note from that page: MFA cannot be enforced in a pool that allows signing in with a one-time code alone. Sign-in with a code from an e-mail therefore stays disabled.
3. **Passkeys:** enable them, with user verification `required`. A passkey with verification satisfies the MFA requirement as the first factor when `FactorConfiguration` is `MULTI_FACTOR_WITH_USER_VERIFICATION`. The documentation does not describe how to enforce a passkey for everyone; the choice between a passkey and a password with MFA remains.
4. **Verified e-mail:** the `email` attribute is required and verified. The API binds a salon only when `email_verified: true`.
5. **App client:** confidential (with a secret), authorization code flow, scopes `openid email`, callback `https://<domain>/api/auth/callback`. Cognito [supports PKCE only with S256 and passes `nonce` into the ID token](https://docs.aws.amazon.com/cognito/latest/developerguide/authorization-endpoint.html), which is what the API uses. The documentation does not say directly whether PKCE works together with a client secret; check this during the first setup.
6. **Variables:** `OIDC_ISSUER=https://cognito-idp.eu-central-1.amazonaws.com/<pool-id>`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` (from Secrets Manager), `OIDC_ID_TOKEN_ALG=RS256`.

## Security on AWS

### TLS (P2)

- **ALB:** the [`ELBSecurityPolicy-TLS13-1-2-Res-PQ-2025-09`](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/describe-ssl-policies.html) policy, which AWS recommends. It gives TLS 1.3 with hybrid ML-KEM key exchange, and older clients TLS 1.3 or 1.2 with classic key exchange. Hybrid exchange works only in TLS 1.3. Note: the default policy in the console is exactly this one, but in the CLI, CloudFormation and CDK the default is the old `ELBSecurityPolicy-2016-08`. In Terraform it therefore has to be set explicitly.
- **Certificates:** ACM with DNS validation in Route 53 renews them on its own. Alarm: the EventBridge event `ACM Certificate Approaching Expiration`. In stage 1, cert-manager and the `CronJob` from `infra/k8s/production/tls.yaml` do this.
- **CloudFront:** a certificate from ACM in `us-east-1` and the minimum policy `TLSv1.2_2021`. I did not check whether CloudFront negotiates ML-KEM with the client.

### Data at rest and keys (P2)

| Data                              | Encryption                     | Key                                           | Rotation                                                |
| --------------------------------- | ------------------------------ | --------------------------------------------- | ------------------------------------------------------- |
| RDS and its backups               | enabled at creation            | KMS, key `bookme-data`                        | automatic every 365 days (default), enable manually     |
| S3 (modules, `db:backup` backups) | SSE-KMS or SSE-S3              | `bookme-data` for backups, SSE-S3 for modules | as above                                                |
| Secrets Manager                   | always                         | `bookme-data`                                 | database secret: Secrets Manager rotation every 30 days |
| Node EBS                          | account default encryption     | AWS key                                       | AWS                                                     |
| `pnpm db:backup` file             | AES-256-GCM in the application | `BACKUP_KEY` in Secrets Manager               | manually once a year; old backups require the old key   |

[RDS encryption cannot be enabled later](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Overview.Encryption.html) on an existing instance. It has to be set at creation. [KMS key rotation](https://docs.aws.amazon.com/kms/latest/developerguide/rotate-keys.html) is optional and happens every 365 days by default. The first two rotations are charged, each +1 USD a month.

### Network and access

- **NetworkPolicy:** EKS Auto Mode [enforces NetworkPolicy](https://docs.aws.amazon.com/eks/latest/userguide/auto-net-pol.html) once the controller is enabled. This is done with the `amazon-vpc-cni` ConfigMap in `kube-system` with `enable-network-policy-controller: "true"`. Without it, the policies from the repo do nothing. With `DefaultDeny` in the NodeClass, DNS has to be allowed explicitly, which `infra/k8s/base/network-policies.yaml` already does.
- **RDS:** only in private subnets. The security group accepts 5432 only from the security group of the API pods (Security Groups for Pods) or from the node subnets.
- **GitHub Actions:** an IAM role that trusts `token.actions.githubusercontent.com`, restricted to the repository and the `main` branch (`sub: repo:<org>/bookme:ref:refs/heads/main`). Permissions: push to ECR, write to the modules bucket, access to the cluster through an EKS access entry with a role restricted to the `bookme` namespace.
- **Modules in S3:** the files under `/<module>/v1/<version>/` are immutable (`Cache-Control: immutable`), and `manifest.json` has a short cache. The bucket is private, accessible only through CloudFront OAC. Old versions are never deleted.

### Monitoring (P4, once there is traffic)

- Pod logs go to CloudWatch Logs through Fluent Bit, with 30-day retention.
- Alarms:
  - 5xx on the ALB,
  - `TargetResponseTime`,
  - RDS CPU and free space,
  - requests blocked by WAF,
  - failed `CronJob` jobs.
- Tracing (X-Ray, OpenTelemetry) and application metrics only once logs with `x-request-id` are no longer enough.

## What has to be done manually

- Create an AWS account and AWS Organizations, with MFA on the root account and a budget with an alert (AWS Budgets).
- Buy a domain or move its DNS to Route 53.
- Write and review the Terraform in `infra/aws`, then run `terraform plan`.
- Configure Cognito as described in the "Login" section and add the owner's account.
- Generate `OIDC_CLIENT_SECRET` and `BACKUP_KEY` and store them in Secrets Manager.
- Set GitHub variables with the role ARN and the cluster name. Do not store AWS keys.

## What I did not check

- None of these configurations has been run on AWS. There was no account, and the plan forbids creating accounts and deployments.
- The prices come from the Price List files of 16.12.2026, not from the calculator (question 1).
- Whether the IP rule in the CloudFront Free plan is a full WAF rate-based rule.
- The default node disk size in Auto Mode.
- The size of the free allowance for RDS backups: the pricing page does not give it in the text I was able to read, so the estimate uses the upper bound.
- Whether Cognito accepts PKCE together with a client secret.
- The arm64 images on a real Graviton (checked only under QEMU).
- Whether CloudFront negotiates ML-KEM with the browser.
