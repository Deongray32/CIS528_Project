# CIS 528 Serverless Todo (CI/CD on AWS)

A small todo app that GitHub Actions tests and deploys to AWS on every push to `main`.

**Live URL:** _TBD after first deploy_ (`https://<distribution>.cloudfront.net`)

## Architecture

```
Browser ──HTTPS──► CloudFront ──/*────────► S3 bucket (private, Origin Access Control)
                              └─/api/*────► API Gateway HTTP API ─► Lambda (Node.js 24) ─► DynamoDB
                                                                        └─► CloudWatch Logs
GitHub push (main) ─► GitHub Actions ─OIDC─► IAM deploy role ─► sam deploy / s3 sync / invalidation
```

- **CloudFront** is the single public entry point. The default behavior serves the static
  frontend from a private S3 bucket through Origin Access Control. The `/api/*` behavior forwards
  to the HTTP API with caching disabled. The site and the API share one origin, so the app needs no CORS.
- **API Gateway HTTP API** has routes `GET/POST /api/todos` and `PUT/DELETE /api/todos/{id}`, with
  throttling of 10 requests per second and a burst of 20.
- **Lambda** runs Node.js 24.x on arm64 with 128 MB. It uses AWS SDK v3 (provided by the runtime), and its `DynamoDBCrudPolicy` is
  scoped to the one table.
- **DynamoDB** uses on-demand billing and is encrypted at rest.
- **CloudWatch Logs** keeps the Lambda logs for 14 days.

### Region

Everything runs in **us-east-2 (Ohio)**. This account is a new AWS Free plan account, and its AWS Organization
applies a service control policy (SCP) that denies requests in other regions, including us-east-1. A denied call
fails with `... with an explicit deny in a service control policy`. Check the region in the resource ARN of the
error before assuming that a service is blocked. CloudFront, IAM and Budgets are global and are unaffected.

New accounts may also be unable to create CloudFront distributions. The error reads "Your account must be
verified before you can add new CloudFront resources". If you see it, open an AWS Support case (Account and
billing) that quotes the error, then redeploy once AWS confirms.

## Repo layout

| Path | Purpose |
| --- | --- |
| `backend/src/handlers/todos.js` | Lambda handler (routing, validation, DynamoDB access) |
| `backend/tests/todos.test.js` | Jest unit tests with `aws-sdk-client-mock` |
| `frontend/` | Vanilla JS UI. `config.js` is rewritten by the pipeline |
| `template.yaml` | SAM template for the whole app stack (`cis528-todo`) |
| `samconfig.toml` | SAM defaults (stack name, `us-east-2`, `--resolve-s3`) |
| `infra/github-oidc-role.yaml` | One-time bootstrap: GitHub OIDC provider and deploy role |
| `.github/workflows/deploy.yml` | CI/CD pipeline |

## One-time setup

Prerequisites: an AWS account (with MFA on root and an IAM admin user), the AWS CLI v2, the AWS SAM CLI, Node.js 24 or later, and git.

1. **Sign in to AWS locally** as the admin user:

   ```powershell
   aws login            # or: aws configure
   aws configure set region us-east-2
   aws sts get-caller-identity
   ```

2. **Deploy the OIDC bootstrap stack.** It creates the GitHub OIDC provider and the deploy role, which only
   `repo:Deongray32/CIS528_Project:ref:refs/heads/main` can assume:

   ```powershell
   aws cloudformation deploy `
     --template-file infra/github-oidc-role.yaml `
     --stack-name cis528-github-oidc `
     --capabilities CAPABILITY_NAMED_IAM `
     --region us-east-2 `
     --parameter-overrides CreateOIDCProvider=true
   ```

   If the account already has a `token.actions.githubusercontent.com` provider, use
   `CreateOIDCProvider=false`. To check, run `aws iam list-open-id-connect-providers`.

3. **Get the role ARN:**

   ```powershell
   aws cloudformation describe-stacks --stack-name cis528-github-oidc --region us-east-2 `
     --query "Stacks[0].Outputs[?OutputKey=='RoleArn'].OutputValue" --output text
   ```

4. **Set the GitHub repository variables.** These are variables, not secrets, because they are not sensitive.
   You can set them in the web UI under Settings → Secrets and variables → Actions → Variables, or with the GitHub CLI:

   ```powershell
   gh variable set AWS_ROLE_ARN --repo Deongray32/CIS528_Project --body "<RoleArn from step 3>"
   gh variable set AWS_REGION   --repo Deongray32/CIS528_Project --body "us-east-2"
   ```

5. **Push to `main`.** The pipeline deploys everything else.

## How the pipeline works

`.github/workflows/deploy.yml` runs on every push and pull request to `main`:

1. **`test` job:** `npm ci`, `npm run lint` (ESLint), and `npm test` (Jest).
2. **`deploy` job:** runs only on pushes to `main`, and only after `test` passes:
   1. `aws-actions/configure-aws-credentials` exchanges the GitHub OIDC token for short-lived
      credentials on the deploy role. No AWS keys are stored in GitHub.
   2. `sam build` and `sam deploy`. The SAM-managed artifact bucket is created automatically with `resolve_s3`.
   3. Reads the stack outputs (`ApiUrl`, `WebsiteUrl`, `BucketName`, `DistributionId`).
   4. Writes `frontend/config.js` with the API URL.
   5. `aws s3 sync frontend/ s3://<bucket> --delete`.
   6. Creates a CloudFront invalidation for `/*`.
   7. Prints the website URL in the log and the job summary.

## Local development

```powershell
cd backend
npm ci
npm run lint
npm test
```

Validate and build the template from the repo root:

```powershell
sam validate --lint
sam build
```

## Security notes

- GitHub OIDC replaces long-lived keys. The deploy role trusts only the `main` branch of this repo.
- The deploy role is scoped to the `cis528-todo` stack. It can create and pass IAM roles only with the
  `cis528-todo-*` prefix, and only to Lambda.
- The Lambda function can access only its own DynamoDB table.
- The S3 bucket is private, with Block Public Access on. Only CloudFront can read it, through Origin Access Control, and the bucket policy denies non-TLS requests.
- CloudFront redirects HTTP to HTTPS. API Gateway throttling caps runaway cost.

## Cleanup

```powershell
aws s3 rm s3://<BucketName> --recursive
sam delete --stack-name cis528-todo --region us-east-2
aws cloudformation delete-stack --stack-name cis528-github-oidc --region us-east-2
```
