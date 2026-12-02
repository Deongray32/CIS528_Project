# Presentation notes

Glance while you talk. The bold line is the answer. Use the bullets only if they ask more.

## How do the web app, GitHub, and AWS fit together, and which AWS services are used and why?

**Say:** GitHub stores the code. A push to main deploys it. AWS runs the site in us-east-2. The page is a Deployment Tracker. API Gateway is the public HTTPS address. Lambda runs the page and the API, so there's no server. DynamoDB stores the history.

- Live site: https://tzhxjh5wk0.execute-api.us-east-2.amazonaws.com
- Account `383818667995`. Region `us-east-2`. Stack `cis528-todo`.
- The page calls `/api/health`, `/api/version`, and `/api/deployments`.
- `/api/version` comes from the Lambda environment. That's the commit the site is serving right now.
- `/api/deployments` is the DynamoDB history. The row whose commit matches `/api/version` is marked LIVE.
- Visitors can only read. The pipeline writes one row, and only after a success.
- GitHub variables: `AWS_ROLE_ARN` and `AWS_REGION=us-east-2`. Those are the only AWS settings in GitHub.
- Push to `main` runs `.github/workflows/deploy.yml`. Pull requests run tests only.

**If they ask why each service:**

- **API Gateway:** public HTTPS.
- **Lambda:** runs the page and the API. No server to leave on.
- **DynamoDB:** the history.
- **CloudFormation:** updates the stack from `template.yaml`.
- **S3:** holds the deploy zip. The public site is API Gateway and Lambda.
- **IAM:** a deploy role, and a separate Lambda role that can only read the table.
- **STS:** short-lived credentials for the deploy job.
- **CloudWatch Logs:** Lambda logs, kept 14 days.
- **Budgets:** $1 budget. Email graydeveloper31@gmail.com at 80 cents and at $1.

## How do deployment, security, and cost work?

**Deployment.** Checks run first. If they fail, nothing deploys. If they pass, the job signs in with OIDC, runs `sam deploy`, smoke-tests the live site, and then writes one history row.

- Smoke test: the page loads, and `/api/version` matches the new commit.

**Security.** The deploy role only trusts main. It can update this stack and add one row. Lambda can only read the table. The public API is read-only, over HTTPS. DynamoDB is encrypted at rest.

- There's no VPC, because there's no server.
- Admin user: `cis528project-admin`. MFA is off.
- The pipeline signs in with the deploy role. The admin access key stays out of GitHub.

**Cost.** June through October was $0.00. The Cost Explorer console shows $0.00 for November because it rounds to the nearest cent. The finer breakdown is from the AWS assistant: November was about $0.0102.

- About $0.0100 of that (about 98%) is Cost Explorer API calls, including the analysis.
- S3 about $0.000138.
- API Gateway about $0.000015.
- DynamoDB and Secrets Manager: a fraction of a cent.
- Lambda, CloudWatch, and CloudFormation: $0.00 inside the free tier.
- Nothing is billed by the hour. There's no EC2 instance, no public IP, and no NAT gateway.

## What is OIDC, and what is a CloudFormation stack?

**OIDC.** GitHub gives the job a short-lived token that says which repo and which branch. AWS checks it. The role only accepts main. The credentials expire when the job ends.

**CloudFormation stack.** It's one set of resources, managed from `template.yaml`. The stack `cis528-todo` holds API Gateway, Lambda, and DynamoDB. `sam deploy` updates them together.

## What are ESLint and Jest, what is the smoke test, and where are the unit tests?

**Say:** ESLint and Jest are steps in the Lint and test job. They're not separate jobs. ESLint reads the JavaScript for mistakes. Jest runs the unit tests. DynamoDB is faked. If either fails, the deploy never starts. The smoke test comes later, on the live site. The history row is written only after that passes.

- Workflow: `.github/workflows/deploy.yml`.
- ESLint: `backend/eslint.config.js`, command `npm run lint`. It only reads the JavaScript.
- Jest: `npm test`. Files: `backend/tests/api.test.js` and `backend/tests/static.test.js`.
- Smoke test, after `sam deploy`: the home page loads, and `/api/version` returns the commit just pushed.

## Why does a row stay LIVE after the GitHub run is finished?

**Say:** LIVE means that commit is the one the site is serving. The GitHub run is already finished. The row stays LIVE until a newer successful deploy replaces it. Older rows say SUCCESS.

## What else could we do next, besides CloudFront and a health check before we record a deploy?

CloudFront, and a health check before recording a deploy, are already in the talk. If they ask what else:

**Say:** First, roll the stack back if the smoke test fails. If they want more, use the list.

- Roll back the stack if the smoke test fails.
- Record failed deploys in the history too.
- Don't run two deploys at once.
- Deploy only when `backend`, `frontend`, or `template.yaml` change.
- Require a pull request before `main`, so tests pass before a deploy.
- Add `npm audit` so a bad dependency fails the run before deploy.

## Can cleared history be recovered?

Only if they ask.

**Say:** No. The DynamoDB delete is permanent. This table has no backup and no point-in-time recovery. The four rows were rebuilt from successful GitHub Actions runs: runs 7, 6, 5, and 4.

## 30-second spoken order

Read straight through. About 30 seconds.

1. **Problem.** It shows the live commit and the deploy history, with no server left on.
2. **Diagram.** GitHub, then API Gateway, Lambda, and DynamoDB.
3. **What a push does.** A push tests, signs in, updates the stack, smoke-tests, then writes one row.
4. **Live site.** That commit stays LIVE. Visitors can only read.
5. **Security.** The role only trusts main. Credentials expire when the job ends.
6. **Cost.** Through October, $0. November was about a cent, mostly Cost Explorer.
7. **One challenge.** MFA is off on the admin user.
8. **One next step.** Roll back if the smoke test fails.
