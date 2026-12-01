# CIS 528 Deployment Tracker: a CI/CD Pipeline for a Web Application on AWS

CIS 528 final project, topic #5: **CI/CD Pipeline for a Web Application**
(Developer → Git repo → CI/CD → AWS → Application).

Every push to `main` is linted, unit tested and deployed to AWS by GitHub Actions, with no AWS keys stored in
GitHub. The deployed web app is a **Deployment Tracker** that shows what the pipeline did: which commit is live,
when it was deployed, by which pipeline run, and the history of every deployment.

**Live URL:** https://tzhxjh5wk0.execute-api.us-east-2.amazonaws.com

## Problem

Deploying by hand (console clicks, copying files, running commands from a laptop) is slow, inconsistent and
easy to get wrong, and afterwards nobody can say for sure which version is running or when it changed. Many
CI/CD setups also store long-lived cloud keys as CI secrets, which can leak. This project automates the whole path
from `git push` to a running app on AWS, uses short-lived OIDC credentials, and makes each deployment visible in
the app itself.

## The app

The homepage shows:

- **Currently live:** the short commit SHA (linked to the commit on GitHub), the commit message and author, the
  deployment time ("deployed N minutes ago"), a link to the GitHub Actions run, the environment and region, and
  the app version.
- **Deployment history:** every recorded deployment, newest first, with the run number, commit, message, author,
  time, duration and status. The live deployment is highlighted.
- **Pipeline flow:** Developer → GitHub → GitHub Actions → AWS → App, with what each stage does.

The API is public and read-only. There is no write endpoint.

| Route                          | Returns                                                                                                                                                                       |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/health`              | `{ "status": "ok", "time": ... }`                                                                                                                                             |
| `GET /api/version`             | The live deployment: `commitSha`, `shortSha`, `commitMessage`, `commitAuthor`, `deployedAt`, `runId`, `runNumber`, `runUrl`, `repoUrl`, `environment`, `region`, `appVersion` |
| `GET /api/deployments?limit=N` | Deployment history from DynamoDB, newest first (default and maximum 50)                                                                                                       |

`/api/version` reads Lambda environment variables that the pipeline sets at deploy time through SAM parameter
overrides (`CommitSha`, `CommitMessage`, `CommitAuthor`, `DeployedAt`, `RunId`, `RunNumber`, `RunUrl`). A local
`sam deploy` without overrides reports `local`. `appVersion` comes from `backend/package.json`.

### How deployments are recorded

After a successful deploy and smoke test on a push to `main`, the pipeline writes one item to the DynamoDB table
with `aws dynamodb put-item`. The deploy role has `dynamodb:PutItem` on that table only, and the Lambda function
can only read it.

| Attribute                                                                        | Example                                                 |
| -------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `pk` (partition key)                                                             | always `DEPLOY`                                         |
| `sk` (sort key)                                                                  | `2026-11-30T23:59:00Z#123456789` (deploy time + run ID) |
| `commitSha`, `shortSha`, `commitMessage`, `commitAuthor`, `branch`               | from git and GitHub                                     |
| `runId`, `runNumber`, `runUrl`                                                   | the GitHub Actions run                                  |
| `status`, `deployedAt`, `durationSeconds`, `environment`, `region`, `appVersion` | `success`, ...                                          |

Because every record shares one partition key and the sort key starts with an ISO timestamp, a single `Query`
with `ScanIndexForward=false` returns the newest deployments first. No scan or sort is needed.

## Architecture

![Architecture](docs/architecture.png)

Target design (`EnableCloudFront=true`):

```
Browser ──HTTPS──► CloudFront ──/*────────► S3 bucket (private, Origin Access Control)
                              └─/api/*────► API Gateway HTTP API ─► Lambda (Node.js 24) ─► DynamoDB (read)
                                                                        └─► CloudWatch Logs
GitHub push (main) ─► GitHub Actions ─OIDC─► IAM deploy role ─► sam deploy, smoke test, DynamoDB PutItem
```

- **CloudFront** is the single public entry point. The default behavior serves the static frontend from a
  private S3 bucket through Origin Access Control. The `/api/*` behavior forwards GET requests to the HTTP API with
  caching disabled. The site and the API share one origin, so the app needs no CORS.
- **API Gateway HTTP API** has only `GET` routes (`/api/health`, `/api/version`, `/api/deployments`, plus the
  static routes below), with throttling of 10 requests per second and a burst of 20.
- **Lambda** runs Node.js 24.x on arm64 with 128 MB. It uses AWS SDK v3 (provided by the runtime), and its
  `DynamoDBReadPolicy` is scoped to the one table.
- **DynamoDB** uses on-demand billing and is encrypted at rest.
- **CloudWatch Logs** keeps the Lambda logs for 14 days.

Current mode (`EnableCloudFront=false`, what is live now):

```
Browser ──HTTPS──► API Gateway HTTP API ─► Lambda ─┬─ GET /, GET /{file} ─► frontend bundled in the package
                                                   └─ GET /api/...       ─► DynamoDB (read-only)
```

- AWS has not yet verified this new account for CloudFront (see [Region and account limits](#region-and-account-limits)),
  so the CloudFront distribution, origin access control, S3 bucket and bucket policy are not created.
- `sam build` runs the backend's npm `prepack` hook (`backend/scripts/copy-frontend.js`), which copies `frontend/`
  into `backend/public/`, so the function package always contains the current UI.
- `GET /` and `GET /{proxy+}` serve only top-level files in `public/` with known extensions (HTML, JS, CSS and
  images), looked up by exact name, so paths like `../` cannot escape the folder. The site and API still share
  one origin, so no CORS is needed.
- `WebsiteUrl` and `ApiUrl` point at the API Gateway URL. The `BucketName` and `DistributionId` outputs do not
  exist, and the workflow skips the config rewrite, S3 sync and invalidation steps.

### Why there is no VPC

Every component is an AWS-managed serverless service (API Gateway, Lambda, DynamoDB, and CloudFront/S3 when
enabled). There are no servers, databases or other private network resources to place in subnets, and no inbound
ports or security groups to manage. A VPC would only be needed for resources such as RDS or EC2, or if the Lambda
function had to reach private resources.

### Region and account limits

Everything runs in **us-east-2 (Ohio)**. This is a new AWS Free plan account, and its AWS Organization applies a
service control policy (SCP) that denies requests in other regions, including us-east-1. A denied call fails with
`... with an explicit deny in a service control policy`. Check the region in the resource ARN of the error before
assuming that a service is blocked. CloudFront, IAM and Budgets are global and are unaffected.

New accounts may also be unable to create CloudFront distributions. The error reads "Your account must be
verified before you can add new CloudFront resources". The fix is an AWS Support case (Account and billing) that
quotes the error. This account is waiting on that verification, which is why it currently runs with
`EnableCloudFront=false`.

### Turning CloudFront on

After AWS Support confirms the account is verified for CloudFront:

1. In `samconfig.toml`, change `parameter_overrides = "EnableCloudFront=false"` to `"EnableCloudFront=true"`.
   The workflow reads this value from `samconfig.toml`.
2. Commit and push to `main`. CloudFormation creates the S3 bucket, the origin access control and the
   distribution. The pipeline then rewrites `config.js`, syncs the frontend to S3 and invalidates the cache.
3. Wait about 5-15 minutes for the distribution to deploy, then use the new `WebsiteUrl` output
   (`https://<id>.cloudfront.net`). Update the live URL in this README and in `docs/slides/live-url.txt`.

The API Gateway URL keeps working afterwards, because the static routes stay on the function.

## Repo layout

| Path                               | Purpose                                                                                                                   |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `backend/src/handlers/api.js`      | Lambda handler: routing, `/api/health`, `/api/version`, `/api/deployments`                                                |
| `backend/src/static.js`            | Serves the bundled frontend when CloudFront is disabled                                                                   |
| `backend/scripts/copy-frontend.js` | npm `prepack` hook that copies `frontend/` into the function package                                                      |
| `backend/tests/`                   | Jest unit tests (`aws-sdk-client-mock` for DynamoDB, plus static serving)                                                 |
| `frontend/`                        | Vanilla JS Deployment Tracker UI. With CloudFront on, the pipeline rewrites `config.js`                                   |
| `template.yaml`                    | SAM template for the app stack. The stack keeps its original name, `cis528-todo`, because the deploy role is scoped to it |
| `samconfig.toml`                   | SAM defaults (stack name, `us-east-2`, `--resolve-s3`, `EnableCloudFront`)                                                |
| `infra/github-oidc-role.yaml`      | One-time bootstrap: GitHub OIDC provider and deploy role                                                                  |
| `infra/teardown.ps1`               | Deletes everything after the course (see [Cleanup](#cleanup))                                                             |
| `.github/workflows/deploy.yml`     | CI/CD pipeline                                                                                                            |
| `docs/`                            | Architecture diagram and the slide generator                                                                              |

## One-time setup

Prerequisites: an AWS account with an IAM admin user (enable MFA on the root user and the admin user), the AWS CLI
v2, the AWS SAM CLI, Node.js 24 or later, and git.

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
   Set them in the web UI under Settings → Secrets and variables → Actions → Variables, or with the GitHub CLI:

   ```powershell
   gh variable set AWS_ROLE_ARN --repo Deongray32/CIS528_Project --body "<RoleArn from step 3>"
   gh variable set AWS_REGION   --repo Deongray32/CIS528_Project --body "us-east-2"
   ```

5. **Push to `main`.** The pipeline deploys everything else and records the first deployment.

## How the pipeline works

`.github/workflows/deploy.yml` runs on every push and pull request to `main`. All actions use their Node 24
majors (`actions/checkout@v7`, `actions/setup-node@v7`, `aws-actions/configure-aws-credentials@v6`,
`aws-actions/setup-sam@v3`).

1. **`test` job:** `npm ci`, `npm run lint` (ESLint), and `npm test` (Jest).
2. **`deploy` job:** runs only on pushes to `main`, and only after `test` passes:
   1. `aws-actions/configure-aws-credentials` exchanges the GitHub OIDC token for short-lived
      credentials on the deploy role. No AWS keys are stored in GitHub.
   2. Collects the deployment metadata from git and the run (commit message and author are read with
      `git log`, not interpolated into the script).
   3. `sam build` and `sam deploy`, passing the commit SHA, message, author, deploy time and run ID/number/URL as
      parameter overrides, so the new Lambda version knows exactly what it is.
   4. Reads the stack outputs (`ApiUrl`, `WebsiteUrl`, `TableName`, `BucketName`, `DistributionId`).
   5. With CloudFront on only: writes `frontend/config.js`, runs `aws s3 sync`, and invalidates the cache.
   6. **Smoke test:** `GET /`, `GET /api/health`, and `GET /api/version`, which must report the pushed commit SHA.
   7. **Record deployment:** `aws dynamodb put-item` writes the deployment record (only on push to `main`, only
      after the smoke test passes).
   8. Writes a job summary with the commit and website URL.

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

- GitHub OIDC replaces long-lived keys. The deploy role trusts only the `main` branch of this repo, matched by the
  ID-based subject claim (owner and repository IDs).
- The deploy role is scoped to the `cis528-todo` stack. It can create and pass IAM roles only with the
  `cis528-todo-*` prefix, and only to Lambda. Its only data-plane permission is `dynamodb:PutItem` on the
  deployments table.
- The Lambda function has read-only access to its own DynamoDB table.
- The public API is read-only (`GET` only), so there is no public write surface. API Gateway throttling caps
  abuse and runaway cost.
- HTTPS only: API Gateway accepts TLS only, and CloudFront (when enabled) redirects HTTP to HTTPS. The function
  serves a fixed list of bundled files only.
- With CloudFront enabled, the S3 bucket is private with Block Public Access on. Only CloudFront can read it,
  through Origin Access Control, and the bucket policy denies non-TLS requests.
- DynamoDB is encrypted at rest. Lambda logs are kept in CloudWatch for 14 days.
- A $1 monthly AWS Budget (`cis528-monthly-1usd`) emails an alert.
- Not done yet: MFA is not yet enabled on the root user or the `cis528project-admin` IAM user; enable it on both.
  The local AWS CLI uses a long-lived access key for `cis528project-admin`; delete it at teardown.

## Cleanup

**Rule: tear everything down within 24 hours after the final demo.**

`infra/teardown.ps1` deletes all project resources in us-east-2. It skips anything that is already gone, so it is
safe to re-run:

1. empties and deletes the frontend S3 bucket (only exists with CloudFront enabled);
2. deletes the `cis528-todo` stack (API, function, table, log group, CloudFront) and waits;
3. empties (all versions) and deletes the SAM artifact bucket, then deletes the `aws-sam-cli-managed-default` stack;
4. deletes the `cis528-github-oidc` stack (OIDC provider and deploy role) and waits;
5. deletes the `cis528-monthly-1usd` budget;
6. deletes leftover `/aws/lambda/cis528-todo-*` log groups.

```powershell
.\infra\teardown.ps1          # asks you to type DELETE
.\infra\teardown.ps1 -Force   # no prompt
```

It ends with a manual checklist: delete the `cis528project-admin` access key and user in the IAM console, check
Billing and Cost Explorer for remaining charges, and optionally close the unused old account `510258802949`.
