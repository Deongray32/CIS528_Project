# CIS 528 Serverless Todo (CI/CD on AWS)

A small todo app that GitHub Actions tests and deploys to AWS on every push to `main`.

**Live URL:** https://rj7z2de316.execute-api.us-east-2.amazonaws.com

> **Current mode: `EnableCloudFront=false`.** AWS has not yet verified this account for CloudFront (see
> [Region and account limits](#region-and-account-limits)). For now the Lambda function also serves the frontend, and the site runs
> directly on the API Gateway HTTPS URL above. The full CloudFront design below is still in the template and can
> be turned on with one setting: see [Turning CloudFront on](#turning-cloudfront-on).

## Architecture

Target design (`EnableCloudFront=true`):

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

Temporary mode (`EnableCloudFront=false`, what is live now):

```
Browser ──HTTPS──► API Gateway HTTP API ─► Lambda ─┬─ GET /, GET /{file} ─► frontend bundled in the package
                                                   └─ /api/todos...      ─► DynamoDB
```

- The CloudFront distribution, the origin access control and the S3 bucket and its policy are not created.
- `sam build` runs the backend's npm `prepack` hook (`backend/scripts/copy-frontend.js`), which copies `frontend/`
  into `backend/public/`, so the function package always contains the current UI.
- `GET /` and `GET /{proxy+}` serve only top-level files in `public/` with known extensions (HTML, JS, CSS and
  images), looked up by exact name, so paths like `../` cannot escape the folder. The site and API still share
  one origin, so no CORS is needed.
- `WebsiteUrl` and `ApiUrl` point at the API Gateway URL. The `BucketName` and `DistributionId` outputs do not
  exist, and the workflow skips the config rewrite, S3 sync and invalidation steps.

### Region and account limits

Everything runs in **us-east-2 (Ohio)**. This account is a new AWS Free plan account, and its AWS Organization
applies a service control policy (SCP) that denies requests in other regions, including us-east-1. A denied call
fails with `... with an explicit deny in a service control policy`. Check the region in the resource ARN of the
error before assuming that a service is blocked. CloudFront, IAM and Budgets are global and are unaffected.

New accounts may also be unable to create CloudFront distributions. The error reads "Your account must be
verified before you can add new CloudFront resources". If you see it, open an AWS Support case (Account and
billing) that quotes the error. This account is waiting on that verification, which is why it currently runs with
`EnableCloudFront=false`.

### Turning CloudFront on

After AWS Support confirms the account is verified for CloudFront:

1. In `samconfig.toml`, change `parameter_overrides = "EnableCloudFront=false"` to `"EnableCloudFront=true"`.
2. Commit and push to `main`, or run `sam build` and then `sam deploy` locally. CloudFormation creates the S3 bucket, the
   origin access control and the distribution. The pipeline then rewrites `config.js`, syncs the frontend to S3
   and invalidates the cache.
3. Wait about 5-15 minutes for the distribution to deploy, then use the new `WebsiteUrl` output (`https://<id>.cloudfront.net`).
   Update the live URL in this README and in `docs/slides/live-url.txt`.

The API Gateway URL keeps working afterwards, because the static routes stay on the function.

## Repo layout

| Path | Purpose |
| --- | --- |
| `backend/src/handlers/todos.js` | Lambda handler (routing, validation, DynamoDB access) |
| `backend/src/static.js` | Serves the bundled frontend when CloudFront is disabled |
| `backend/scripts/copy-frontend.js` | npm `prepack` hook that copies `frontend/` into the function package |
| `backend/tests/` | Jest unit tests (`aws-sdk-client-mock` for DynamoDB, plus static serving) |
| `frontend/` | Vanilla JS UI. With CloudFront on, the pipeline rewrites `config.js` |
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
   the `main` branch of this repository can assume. GitHub's OIDC subject embeds the owner and repository IDs
   (`repo:Deongray32@258336672/CIS528_Project@1478456155:ref:refs/heads/main`), which the `GitHubOwnerId` and
   `GitHubRepoId` parameters supply; get them from `https://api.github.com/repos/<owner>/<repo>` (`owner.id`, `id`):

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
   4. Writes `frontend/config.js` with the API URL. Skipped when CloudFront is off.
   5. `aws s3 sync frontend/ s3://<bucket> --delete`. Skipped when CloudFront is off.
   6. Creates a CloudFront invalidation for `/*`. Skipped when CloudFront is off.
   7. Prints the website URL in the log and the job summary.
   8. Smoke test: `curl` the website root and `GET /api/todos`.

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
- With CloudFront off, the site is served over API Gateway's HTTPS endpoint, which accepts TLS only. No bucket exists.
  The function serves a fixed list of bundled files only.

## Cleanup

```powershell
aws s3 rm s3://<BucketName> --recursive   # only if CloudFront was enabled
sam delete --stack-name cis528-todo --region us-east-2
aws cloudformation delete-stack --stack-name cis528-github-oidc --region us-east-2
```
