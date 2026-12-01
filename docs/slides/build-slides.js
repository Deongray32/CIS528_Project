/*
 * Builds CIS528_Final_Presentation.pptx.
 *
 * Optional inputs (picked up automatically when present, next to this script):
 *   cost-explorer.png  -> embedded on the Cost Analysis slide
 *   live-url.txt       -> first line is used as the live demo URL
 *
 * Usage: npm install && node build-slides.js
 */
const fs = require("fs");
const path = require("path");
const PptxGenJS = require("pptxgenjs");

const HERE = __dirname;
const ARCH_PNG = path.join(HERE, "..", "architecture.png");
const COST_PNG = path.join(HERE, "cost-explorer.png");
const LIVE_URL_FILE = path.join(HERE, "live-url.txt");
const OUT_FILE = path.join(HERE, "CIS528_Final_Presentation.pptx");

const REPO_URL = "https://github.com/Deongray32/CIS528_Project";

const C = {
  navy: "1F3A5F",
  navyDark: "142840",
  accent: "FF9900",
  text: "1E1E1E",
  muted: "5A6573",
  light: "F3F5F8",
  border: "D0D7E2",
  white: "FFFFFF",
};
const FONT = "Segoe UI";
const W = 13.333;
const H = 7.5;

function pngSize(file) {
  const buf = fs.readFileSync(file);
  if (buf.toString("ascii", 1, 4) !== "PNG") throw new Error(`${file} is not a PNG`);
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

// Fit an image inside a box, centered, preserving aspect ratio.
function fitImage(file, box) {
  const { w, h } = pngSize(file);
  const scale = Math.min(box.w / w, box.h / h);
  const iw = w * scale;
  const ih = h * scale;
  return { path: file, x: box.x + (box.w - iw) / 2, y: box.y + (box.h - ih) / 2, w: iw, h: ih };
}

function readLiveUrl() {
  if (!fs.existsSync(LIVE_URL_FILE)) return null;
  const line = fs.readFileSync(LIVE_URL_FILE, "utf8").split(/\r?\n/).map((s) => s.trim()).find(Boolean);
  return line || null;
}

const pptx = new PptxGenJS();
pptx.layout = "LAYOUT_WIDE";
pptx.author = "Deon Gray";
pptx.title = "CIS 528 Final Project - Deployment Tracker: CI/CD Pipeline for a Web Application on AWS";

pptx.defineSlideMaster({
  title: "CONTENT",
  background: { color: C.white },
  objects: [
    { rect: { x: 0, y: 0, w: W, h: 1.0, fill: { color: C.navy } } },
    { rect: { x: 0, y: 1.0, w: W, h: 0.06, fill: { color: C.accent } } },
    { line: { x: 0.5, y: H - 0.45, w: W - 1.0, h: 0, line: { color: C.border, width: 1 } } },
    {
      text: {
        text: "CIS 528 Cloud Computing  |  Deon Gray  |  Topic #5: CI/CD Pipeline for a Web Application",
        options: { x: 0.5, y: H - 0.42, w: 10, h: 0.35, fontFace: FONT, fontSize: 12, color: C.muted },
      },
    },
  ],
  slideNumber: { x: W - 1.2, y: H - 0.42, w: 0.7, h: 0.35, fontFace: FONT, fontSize: 12, color: C.muted, align: "right" },
});

function contentSlide(title, notes) {
  const s = pptx.addSlide({ masterName: "CONTENT" });
  s.addText(title, {
    x: 0.5, y: 0.12, w: W - 1.0, h: 0.76,
    fontFace: FONT, fontSize: 28, bold: true, color: C.white, valign: "middle",
  });
  if (notes) s.addNotes(notes);
  return s;
}

function bullets(items, opts = {}) {
  return items.map((it) => {
    const isSub = typeof it === "object" && it.sub;
    const text = isSub ? it.text : it;
    return {
      text,
      options: {
        bullet: isSub ? { indent: 18 } : { code: "25A0", indent: 18 },
        indentLevel: isSub ? 1 : 0,
        fontSize: isSub ? (opts.subSize || 15) : (opts.size || 18),
        color: isSub ? C.muted : C.text,
        breakLine: true,
        paraSpaceAfter: opts.space ?? 8,
      },
    };
  });
}

function card(s, { x, y, w, h, title, body, titleSize = 18, bodySize = 16 }) {
  s.addShape(pptx.ShapeType.rect, { x, y, w, h, fill: { color: C.light }, line: { color: C.border, width: 1 } });
  s.addShape(pptx.ShapeType.rect, { x, y, w: 0.08, h, fill: { color: C.accent }, line: { color: C.accent, width: 0 } });
  s.addText(title, {
    x: x + 0.2, y: y + 0.08, w: w - 0.3, h: 0.45,
    fontFace: FONT, fontSize: titleSize, bold: true, color: C.navy, valign: "middle",
  });
  s.addText(body, {
    x: x + 0.2, y: y + 0.52, w: w - 0.3, h: h - 0.6,
    fontFace: FONT, fontSize: bodySize, color: C.text, valign: "top", paraSpaceAfter: 4,
  });
}

// Lays out cards in a grid inside the content area.
function cardGrid(s, items, { cols, top = 1.3, bottom = 6.9, gap = 0.2, titleSize = 16, bodySize = 14 }) {
  const rows = Math.ceil(items.length / cols);
  const left = 0.55, right = W - 0.55;
  const cw = (right - left - gap * (cols - 1)) / cols;
  const ch = (bottom - top - gap * (rows - 1)) / rows;
  items.forEach(([title, body], i) => {
    const col = i % cols, row = Math.floor(i / cols);
    card(s, { x: left + col * (cw + gap), y: top + row * (ch + gap), w: cw, h: ch, title, body, titleSize, bodySize });
  });
}

function table(s, header, rows, opts) {
  const hdr = header.map((t) => ({
    text: t,
    options: { bold: true, color: C.white, fill: { color: C.navy } },
  }));
  const body = rows.map((r, i) =>
    r.map((t, j) => ({
      text: t,
      options: {
        fill: { color: i % 2 === 0 ? C.white : C.light },
        bold: j === 0,
        color: j === 0 ? C.navy : C.text,
      },
    }))
  );
  s.addTable([hdr, ...body], {
    fontFace: FONT, fontSize: 12, valign: "middle",
    border: { type: "solid", pt: 0.75, color: C.border },
    margin: [3, 6, 3, 6],
    ...opts,
  });
}

// 1. Title
{
  const s = pptx.addSlide();
  s.background = { color: C.navy };
  s.addShape(pptx.ShapeType.rect, { x: 0, y: 4.55, w: W, h: 0.08, fill: { color: C.accent }, line: { color: C.accent, width: 0 } });
  s.addText("CI/CD Pipeline for a Web Application on AWS", {
    x: 0.8, y: 1.0, w: W - 1.6, h: 0.9, fontFace: FONT, fontSize: 36, bold: true, color: C.white, fit: "shrink",
  });
  s.addText("Deployment Tracker: every push to main is tested, deployed and recorded", {
    x: 0.8, y: 2.0, w: W - 1.6, h: 0.6, fontFace: FONT, fontSize: 22, color: C.white,
  });
  s.addText("GitHub Actions + OIDC  |  AWS SAM  |  API Gateway, Lambda, DynamoDB  |  us-east-2", {
    x: 0.8, y: 2.75, w: W - 1.6, h: 0.5, fontFace: FONT, fontSize: 18, color: "C9D6E8",
  });
  s.addText("CIS 528 Cloud Computing - Final Project (Topic #5)", {
    x: 0.8, y: 3.6, w: W - 1.6, h: 0.5, fontFace: FONT, fontSize: 18, color: C.accent, bold: true,
  });
  s.addText(
    [
      { text: "Deon Gray", options: { fontSize: 22, bold: true, color: C.white, breakLine: true } },
      { text: REPO_URL, options: { fontSize: 14, color: "C9D6E8", hyperlink: { url: REPO_URL } } },
    ],
    { x: 0.8, y: 4.9, w: W - 1.6, h: 1.1, fontFace: FONT }
  );
  s.addNotes(
    "Introduce myself and the project. My topic is #5, a CI/CD pipeline for a web application: Developer, Git repo, " +
      "CI/CD, AWS, application. Every time I push to main, GitHub Actions tests the code, deploys it to AWS with " +
      "short-lived credentials, checks it, and records the deployment. The web app itself is a Deployment Tracker, so " +
      "the app shows the pipeline's work: which commit is live and the history of every deployment."
  );
}

// 2. Problem Statement
{
  const s = contentSlide(
    "Problem Statement",
    "Deploying by hand is slow and error prone, and afterwards it is hard to say what is actually running. Storing " +
      "long-lived cloud keys in CI is a common security mistake. My goal was a production-style workflow: infrastructure " +
      "as code, automated tests, keyless deployments, a post-deploy check, and visibility into what is deployed."
  );
  s.addText(
    bullets([
      "Manual deployments (console clicks, copying files, running commands from a laptop) are slow, inconsistent and hard to repeat",
      "No visibility: which commit is live? When did it change? Which run deployed it?",
      "Broken code can reach production when tests are skipped",
      "Many CI/CD setups store long-lived AWS access keys as secrets - a major leak risk",
      "A student project must stay within the AWS Free Tier",
    ], { size: 18, space: 10 }),
    { x: 0.6, y: 1.4, w: 7.0, h: 5.2, fontFace: FONT, valign: "top" }
  );
  card(s, {
    x: 8.0, y: 1.4, w: 4.8, h: 5.2,
    title: "Project Goals",
    body: bullets(
      [
        "Every push to main is tested and deployed automatically",
        "The app shows the live commit and the deployment history",
        "100% infrastructure as code (AWS SAM / CloudFormation)",
        "No stored AWS keys - GitHub OIDC only",
        "Least privilege, HTTPS, read-only public API",
        "Monthly cost of about $0.00",
      ],
      { size: 16, space: 8 }
    ),
  });
}

// 3. Architecture
{
  const s = contentSlide(
    "Architecture",
    "Top row: I push to main on GitHub, which triggers the GitHub Actions workflow. The test job runs lint and unit " +
      "tests; if they pass, the deploy job assumes an IAM role through OIDC, runs sam deploy with the commit SHA and run " +
      "ID as parameters, smoke-tests the new version and writes a deployment record to DynamoDB. Bottom: in AWS, the " +
      "browser calls API Gateway over HTTPS; Lambda serves the page and the read-only API and reads DynamoDB. " +
      "CloudFront with a private S3 bucket is built into the template behind a switch and waits on account verification. " +
      "There is no VPC because everything is a managed serverless service."
  );
  if (fs.existsSync(ARCH_PNG)) {
    s.addImage(fitImage(ARCH_PNG, { x: 0.4, y: 1.2, w: W - 0.8, h: 5.25 }));
  } else {
    s.addText("architecture.png not found - render docs/architecture.mmd first", {
      x: 0.5, y: 3, w: W - 1, h: 1, align: "center", fontFace: FONT, fontSize: 20, color: C.muted,
    });
  }
  s.addText("Stack: cis528-todo  |  Region: us-east-2  |  Defined in template.yaml (AWS SAM)", {
    x: 0.5, y: 6.5, w: W - 1, h: 0.4, align: "center", fontFace: FONT, fontSize: 14, italic: true, color: C.muted,
  });
}

// 4. Architecture Decisions
{
  const s = contentSlide(
    "Architecture Decisions",
    "Six decisions. Serverless instead of EC2 because the traffic is tiny and I don't want to patch or pay for an idle " +
      "server. SAM because it is CloudFormation with shortcuts for serverless resources. GitHub Actions with OIDC rather " +
      "than CodePipeline because the code is on GitHub, it is free, and OIDC removes stored keys. us-east-2 because the " +
      "account's organization policy only allows that region. CloudFront is behind a switch while AWS verifies the " +
      "account. And no VPC, because there are no servers or private resources to put in one."
  );
  cardGrid(s, [
    ["Serverless instead of EC2",
      "Lambda, API Gateway and DynamoDB scale to zero: no servers to patch, no idle cost. EC2 would bill 24/7 and need OS maintenance."],
    ["Infrastructure as code (SAM)",
      "One template.yaml defines the API, function, table and CDN. Deployments are repeatable, reviewed in Git and easy to tear down."],
    ["GitHub Actions + OIDC",
      "Code already lives on GitHub; Actions is free. OIDC gives short-lived credentials per run. CodePipeline adds cost and a connection."],
    ["Region: us-east-2 (Ohio)",
      "The Free plan account's Organization SCP only allows us-east-2. Same services and prices; CloudFront, IAM and Budgets are global."],
    ["CloudFront behind a switch",
      "EnableCloudFront adds CloudFront + private S3. New accounts need AWS verification first, so today API Gateway serves over HTTPS."],
    ["No VPC needed",
      "All components are managed serverless services: no servers, no private network resources, no inbound ports. RDS or EC2 would need one."],
  ], { cols: 3, titleSize: 17, bodySize: 16 });
}

// 5. Services Used & Why
{
  const s = contentSlide(
    "Services Used & Why",
    "Briefly go through each service and the reason it is in the design. Emphasize that each one is managed and " +
      "pay-per-use, so there is nothing to run or maintain between deployments. S3 and CloudFront are in the template " +
      "but switched off until AWS verifies the account for CloudFront."
  );
  table(
    s,
    ["Service", "Role in this project", "Why"],
    [
      ["GitHub Actions", "CI/CD: test job, then deploy job on push to main", "Free, integrated with the repo"],
      ["IAM + OIDC", "Deploy role assumed by GitHub; Lambda execution role", "No stored keys, least privilege"],
      ["CloudFormation / SAM", "Stack cis528-todo defines all resources", "Repeatable infrastructure as code"],
      ["API Gateway (HTTP API)", "Read-only GET routes, throttled (10 rps, burst 20)", "Cheaper and simpler than REST API"],
      ["Lambda (Node.js 24)", "Version + history API and the web page (arm64, 128 MB)", "No servers, pay per request"],
      ["DynamoDB (on-demand)", "Deployment records, written by the pipeline", "Serverless NoSQL, encrypted at rest"],
      ["CloudWatch Logs", "Lambda logs (14-day retention)", "Troubleshooting and monitoring"],
      ["Budgets / Cost Explorer", "$1 budget alarm, cost reporting", "Prevents surprise bills"],
      ["S3 + CloudFront (switch)", "Private frontend bucket behind a CDN (EnableCloudFront)", "Off until account verification"],
    ],
    { x: 0.5, y: 1.3, w: W - 1.0, colW: [2.9, 5.6, 3.833], rowH: 0.5, fontSize: 14 }
  );
}

// 6. CI/CD Pipeline
{
  const s = contentSlide(
    "CI/CD Pipeline Walkthrough",
    "Walk through .github/workflows/deploy.yml. The test job runs on every push and pull request. The deploy job " +
      "needs the test job and only runs for pushes to main. It exchanges a GitHub OIDC token for temporary credentials, " +
      "runs sam build and sam deploy with the commit SHA, message, author, time and run ID as parameters, then " +
      "smoke-tests the site: /api/version must report the SHA that was just pushed. Only then does it write the " +
      "deployment record to DynamoDB, which the tracker page shows."
  );
  const steps = [
    ["1", "git push", "to main"],
    ["2", "Test job", "ESLint + Jest"],
    ["3", "OIDC login", "STS AssumeRole"],
    ["4", "sam deploy", "with SHA + run ID"],
    ["5", "Smoke test", "/api/version = SHA"],
    ["6", "Record", "DynamoDB PutItem"],
    ["7", "Tracker", "shows new version"],
  ];
  const bw = 1.6, gap = 0.18, startX = (W - (steps.length * bw + (steps.length - 1) * gap)) / 2, by = 1.4, bh = 1.5;
  steps.forEach(([n, t, sub], i) => {
    const x = startX + i * (bw + gap);
    s.addShape(pptx.ShapeType.roundRect, {
      x, y: by, w: bw, h: bh, rectRadius: 0.1,
      fill: { color: i === 1 ? C.light : C.navy }, line: { color: C.navy, width: 1.5 },
    });
    const fg = i === 1 ? C.navy : C.white;
    s.addText(
      [
        { text: n, options: { fontSize: 20, bold: true, color: C.accent, breakLine: true } },
        { text: t, options: { fontSize: 15, bold: true, color: fg, breakLine: true } },
        { text: sub, options: { fontSize: 12, color: fg } },
      ],
      { x, y: by, w: bw, h: bh, align: "center", valign: "middle", fontFace: FONT, margin: 2 }
    );
    if (i < steps.length - 1) {
      s.addShape(pptx.ShapeType.rightArrow, {
        x: x + bw + 0.02, y: by + bh / 2 - 0.08, w: gap - 0.04, h: 0.16,
        fill: { color: C.accent }, line: { color: C.accent, width: 0 },
      });
    }
  });
  s.addText("Test job (every push / PR)", {
    x: startX + bw + gap - 0.3, y: by + bh + 0.05, w: bw + 0.6, h: 0.32, align: "center",
    fontFace: FONT, fontSize: 12, italic: true, color: C.muted,
  });
  s.addText("Deploy job (push to main only, needs: test)", {
    x: startX + 2 * (bw + gap), y: by + bh + 0.05, w: 4 * bw + 3 * gap, h: 0.32, align: "center",
    fontFace: FONT, fontSize: 12, italic: true, color: C.muted,
  });
  s.addText(
    bullets(
      [
        "The deploy job only starts if lint and every unit test pass - broken code never reaches AWS",
        "configure-aws-credentials exchanges the GitHub OIDC token for ~1 hour STS credentials",
        "sam deploy updates stack cis528-todo with change sets and automatic rollback on failure",
        "The smoke test fails the run unless the live /api/version reports the pushed commit SHA",
        "The deployment is recorded only after the smoke test passes; all actions run on Node 24",
      ],
      { size: 17, space: 8 }
    ),
    { x: 0.6, y: 3.45, w: W - 1.2, h: 3.4, fontFace: FONT, valign: "top" }
  );
}

// 7. The application
{
  const s = contentSlide(
    "The Application: Deployment Tracker",
    "The app is deliberately about the pipeline. The homepage shows the live commit with a link to it on GitHub, the " +
      "message, author, how long ago it was deployed and a link to the Actions run, plus the full history. The API is " +
      "public but read-only: there is no write endpoint at all. Only the pipeline can add records, through its IAM role " +
      "with PutItem on this one table. Version details come from Lambda environment variables set at deploy time."
  );
  card(s, {
    x: 0.55, y: 1.3, w: 6.0, h: 5.55, title: "What the homepage shows",
    body: bullets([
      "Currently live: short commit SHA (links to GitHub), message, author",
      "Deployed at + \"deployed N minutes ago\"",
      "Link to the GitHub Actions run, environment, region and app version",
      "History table of every deployment, newest first, live one highlighted",
      "Pipeline flow: Developer > GitHub > Actions > AWS > App",
    ], { size: 16, space: 8 }),
  });
  table(
    s,
    ["Read-only API", "Returns"],
    [
      ["GET /api/health", "Status check"],
      ["GET /api/version", "Live commit SHA, message, author, deploy time, run ID/URL (Lambda env vars set at deploy)"],
      ["GET /api/deployments", "History from DynamoDB, newest first (max 50)"],
    ],
    { x: 6.85, y: 1.3, w: 5.95, colW: [2.2, 3.75], fontSize: 13 }
  );
  card(s, {
    x: 6.85, y: 4.15, w: 5.95, h: 2.7, title: "How a deployment is recorded",
    body: bullets([
      "Pipeline runs aws dynamodb put-item after the smoke test",
      "Key: pk = DEPLOY, sk = <timestamp>#<run id>",
      "One Query, newest first - no scan or sort",
      "No public write surface; Lambda can only read",
    ], { size: 14, space: 4 }),
    titleSize: 16,
  });
}

// 8-9. Security Configuration
{
  const s = contentSlide(
    "Security Configuration (1/2): Identity and Access",
    "GitHub never holds AWS keys. The deploy role's trust policy only accepts OIDC tokens for the main branch of my " +
      "repo, matched by the ID-based subject that includes the owner and repository IDs. The deploy role can only " +
      "manage this stack, and its only data permission is PutItem on the deployments table. The Lambda role can only " +
      "read that table, and the public API has no write routes. Day-to-day work uses the IAM user cis528project-admin, " +
      "not root. MFA is not enabled yet - that is a planned next step."
  );
  cardGrid(s, [
    ["Keyless CI/CD (OIDC)",
      "No AWS keys stored in GitHub. Each run gets ~1 hour STS credentials for the deploy role."],
    ["Trust limited to main",
      "Role trusts only repo:Deongray32@258336672/CIS528_Project@1478456155:ref:refs/heads/main (ID-based subject)."],
    ["Least-privilege deploy role",
      "Scoped to stack cis528-todo resources; can pass roles only to Lambda. Data access: dynamodb:PutItem on the deployments table only."],
    ["Read-only Lambda role",
      "DynamoDBReadPolicy on its own table: the app cannot change deployment records."],
    ["Read-only public API",
      "GET routes only - no public write surface. API Gateway throttling: 10 requests/s, burst 20."],
    ["Account access",
      "Daily work as IAM user cis528project-admin, not root. Planned: enable MFA on root and the IAM admin."],
  ], { cols: 2, titleSize: 17, bodySize: 16 });
}
{
  const s = contentSlide(
    "Security Configuration (2/2): Network, Data and Cost",
    "Everything is HTTPS: API Gateway only accepts TLS, and CloudFront redirects HTTP to HTTPS once it is enabled. " +
      "No VPC is used because there are no servers or private resources - every component is a managed serverless " +
      "service with no inbound ports to manage. DynamoDB encrypts data at rest and logs are kept 14 days. A $1 budget " +
      "alarm emails me. One known gap: my local CLI uses a long-lived access key for the admin user, which I delete " +
      "at teardown."
  );
  cardGrid(s, [
    ["HTTPS only",
      "API Gateway endpoints accept TLS only. With CloudFront enabled, HTTP redirects to HTTPS and S3 denies non-TLS."],
    ["No VPC (by design)",
      "All components are AWS-managed serverless services: no servers, no private network resources, no inbound ports. A VPC is only needed for RDS/EC2."],
    ["Encryption at rest",
      "DynamoDB server-side encryption (AWS-managed keys). S3 encryption when the CloudFront bucket is enabled."],
    ["Logging",
      "Lambda logs in CloudWatch Logs with 14-day retention; CloudFormation events record every stack change."],
    ["Cost guardrail",
      "AWS Budget cis528-monthly-1usd emails graydeveloper31@gmail.com when spend passes $1."],
    ["Known gap",
      "The local AWS CLI uses a long-lived access key for cis528project-admin. It is deleted at teardown."],
  ], { cols: 2, titleSize: 17, bodySize: 16 });
}

// 10. Cost Analysis
{
  const s = contentSlide(
    "Cost Analysis",
    "Every service is pay-per-use and my usage is tiny, so it sits well inside the Free Tier limits. Expected monthly " +
      "cost is about $0.00. CloudFront and S3 are not deployed yet. Accounts created after July 2025 use the new Free " +
      "Tier with credits, but the always-free limits for Lambda, DynamoDB storage and CloudWatch still apply. The " +
      "screenshot shows actual spend from Cost Explorer, and the $1 budget alarm would warn me long before any real " +
      "charge. Everything is torn down within 24 hours after the demo."
  );
  table(
    s,
    ["Service", "Free Tier (per month)", "Expected usage", "Est. cost"],
    [
      ["Lambda", "1M requests + 400K GB-s", "< 5K requests", "$0.00"],
      ["API Gateway HTTP", "1M calls (12-mo Free Tier)", "< 5K calls", "$0.00"],
      ["DynamoDB", "25 GB storage", "< 1 MB, < 5K req", "~$0.00"],
      ["CloudWatch Logs", "5 GB ingest + storage", "< 50 MB", "$0.00"],
      ["CloudFormation", "Free for AWS resources", "3 stacks", "$0.00"],
      ["GitHub Actions", "Free for public repos", "~3 min per run", "$0.00"],
      ["Budgets / Cost Explorer", "Budgets free; CE console free", "1 budget", "$0.00"],
      ["S3 + CloudFront", "Not deployed (switch off)", "-", "$0.00"],
      ["Total", "", "", "~$0.00"],
    ],
    { x: 0.45, y: 1.3, w: 7.35, colW: [2.05, 2.55, 1.75, 1.0], rowH: 0.46, fontSize: 12 }
  );
  s.addText("Teardown rule: all resources are deleted within 24 hours after the demo (infra/teardown.ps1).", {
    x: 0.45, y: 6.25, w: 7.35, h: 0.55, fontFace: FONT, fontSize: 13, bold: true, color: C.navy, valign: "middle",
  });
  const box = { x: 8.0, y: 1.3, w: 4.9, h: 5.5 };
  if (fs.existsSync(COST_PNG)) {
    s.addShape(pptx.ShapeType.rect, { ...box, fill: { color: C.white }, line: { color: C.border, width: 1 } });
    s.addImage(fitImage(COST_PNG, { x: box.x + 0.1, y: box.y + 0.1, w: box.w - 0.2, h: box.h - 0.55 }));
    s.addText("AWS Cost Explorer - actual spend", {
      x: box.x, y: box.y + box.h - 0.42, w: box.w, h: 0.38, align: "center",
      fontFace: FONT, fontSize: 12, italic: true, color: C.muted,
    });
  } else {
    s.addShape(pptx.ShapeType.rect, {
      ...box, fill: { color: C.light }, line: { color: C.accent, width: 2, dashType: "dash" },
    });
    s.addText(
      [
        { text: "PLACEHOLDER", options: { fontSize: 14, bold: true, color: C.accent, breakLine: true } },
        { text: "Insert AWS Cost Explorer screenshot here", options: { fontSize: 20, bold: true, color: C.navy, breakLine: true } },
        { text: "Save it as docs/slides/cost-explorer.png and re-run node build-slides.js", options: { fontSize: 12, color: C.muted } },
      ],
      { ...box, align: "center", valign: "middle", fontFace: FONT }
    );
  }
}

// 11. Live Demo
{
  const liveUrl = readLiveUrl();
  const s = contentSlide(
    "Live Demo",
    "Open the live URL and point out the current commit, how long ago it was deployed, and the history table. Then make " +
      "a small visible change, push to main, and show the GitHub Actions run going through test, deploy, smoke test " +
      "and record. Refresh the tracker: the new SHA is live and a new row appears at the top. If time is short, show a " +
      "completed run and the CloudFormation stack instead. The site runs on the API Gateway HTTPS URL because " +
      "CloudFront is waiting on AWS account verification."
  );
  s.addText("Live application URL", {
    x: 0.6, y: 1.4, w: W - 1.2, h: 0.5, fontFace: FONT, fontSize: 18, bold: true, color: C.muted,
  });
  s.addShape(pptx.ShapeType.rect, {
    x: 0.6, y: 1.95, w: W - 1.2, h: 1.1, fill: { color: C.light }, line: { color: C.navy, width: 1.5 },
  });
  s.addText(liveUrl || "TBD", {
    x: 0.8, y: 1.95, w: W - 1.6, h: 1.1, fontFace: FONT, fontSize: liveUrl && liveUrl.length > 45 ? 22 : 30,
    bold: true, color: C.navy, valign: "middle", align: "center",
    ...(liveUrl ? { hyperlink: { url: liveUrl } } : {}),
  });
  s.addText("Served over API Gateway HTTPS while CloudFront awaits AWS account verification (EnableCloudFront=false)", {
    x: 0.6, y: 3.1, w: W - 1.2, h: 0.35, fontFace: FONT, fontSize: 13, italic: true, color: C.muted, align: "center",
  });
  s.addText(
    bullets(
      [
        "Show the live commit, \"deployed N minutes ago\" and the deployment history",
        "Push a small change to main and watch the GitHub Actions run: test, deploy, smoke test, record",
        "Refresh the tracker: the new SHA is live and a new row is at the top of the history",
        "Show the CloudFormation stack cis528-todo and the DynamoDB items in the AWS console",
      ],
      { size: 18, space: 10 }
    ),
    { x: 0.6, y: 3.55, w: W - 1.2, h: 2.6, fontFace: FONT, valign: "top" }
  );
  s.addText([{ text: `Source: ${REPO_URL}`, options: { hyperlink: { url: REPO_URL } } }], {
    x: 0.6, y: 6.25, w: W - 1.2, h: 0.4, fontFace: FONT, fontSize: 14, color: C.muted,
  });
}

// 12-13. Challenges & Lessons Learned
const challengeTable = { x: 0.5, y: 1.3, w: W - 1.0, colW: [5.0, 7.333], fontSize: 15, rowH: [0.5, 1.2, 1.2, 1.2, 1.2] };
{
  const s = contentSlide(
    "Challenges & Lessons Learned (1/2): Accounts and Regions",
    "The AWS Academy Learner Lab does not allow creating IAM roles or OIDC providers, which made keyless CI/CD " +
      "impossible, so I moved to a new account. The first new account sat in an AWS Organization with a restrictive " +
      "service control policy. The second, a Free plan account, is region-locked: us-east-1 is denied and us-east-2 " +
      "allowed. Because the errors named CloudFormation, Lambda and DynamoDB, I first misread it as a service ban. " +
      "Reading the SCP error and the region in the resource ARN, then testing the same call per region, showed the real " +
      "cause. Then CloudFront refused to create a distribution until AWS Support verifies the account, so I added the " +
      "EnableCloudFront switch."
  );
  table(
    s,
    ["Challenge", "What I did / learned"],
    [
      ["AWS Academy Learner Lab blocked IAM role and OIDC provider creation",
        "Moved to my own AWS account, protected by a $1 budget alarm"],
      ["First new account was in an AWS Organization with a restrictive SCP",
        "Learned how SCPs override IAM permissions; moved to a Free plan account"],
      ["Free plan account is region-locked (us-east-1 denied, us-east-2 allowed); first misread as a ban on CloudFormation, Lambda and DynamoDB",
        "Read the SCP error and the region in the resource ARN, re-ran the same call per region, and deployed to us-east-2 unchanged"],
      ["CloudFront requires account verification on new accounts",
        "Opened a Support case; added an EnableCloudFront switch so Lambda serves the site over API Gateway HTTPS meanwhile"],
    ],
    challengeTable
  );
}
{
  const s = contentSlide(
    "Challenges & Lessons Learned (2/2): Pipeline and App",
    "GitHub changed the OIDC subject claim to include immutable owner and repository IDs, so the role's trust policy " +
      "rejected the old repo:owner/repo format until I updated it. The nodejs20.x Lambda runtime was deprecated, so the " +
      "function runs Node.js 24, and I moved every GitHub Action to its Node 24 major to remove deprecation warnings. " +
      "Finally, my first app was a todo list, which overlapped with another course topic, so I turned it into a " +
      "Deployment Tracker that shows the pipeline's own work. Overall lesson: short-lived credentials are both safer " +
      "and easier than long-lived keys."
  );
  table(
    s,
    ["Challenge", "What I did / learned"],
    [
      ["GitHub's OIDC subject now embeds owner and repo IDs (repo:owner@id/repo@id:...); AssumeRole failed",
        "Updated the trust policy to match the ID-based subject, still restricted to the main branch"],
      ["Deprecated runtimes: nodejs20.x Lambda runtime and Node 20 GitHub Actions",
        "Upgraded the function to Node.js 24 and every action to its Node 24 major version"],
      ["The first app (a todo list) overlapped with another course topic",
        "Pivoted to a Deployment Tracker that puts the CI/CD pipeline itself on screen"],
      ["Temporary credentials vs long-lived access keys",
        "OIDC + STS gives ~1 hour credentials per run - nothing to rotate or leak"],
    ],
    challengeTable
  );
}

// 14. Next Steps & Teardown
{
  const s = contentSlide(
    "Next Steps & Teardown",
    "Planned next steps: enable MFA on the root user and the IAM admin user, switch CloudFront on once AWS verifies " +
      "the account, and add the Cost Explorer screenshot. Within 24 hours after the demo I run infra/teardown.ps1, " +
      "which deletes every stack, bucket, the budget and leftover logs, then delete the admin access key and user."
  );
  card(s, {
    x: 0.55, y: 1.3, w: 6.0, h: 5.55, title: "Planned next steps",
    body: bullets([
      "Enable MFA on the root user and on IAM admin cis528project-admin",
      "Turn on CloudFront (EnableCloudFront=true) once AWS Support verifies the account",
      "Add the AWS Cost Explorer screenshot to the cost slide",
      "Optional: a staging environment with a manual approval before production",
    ], { size: 16, space: 10 }),
  });
  card(s, {
    x: 6.85, y: 1.3, w: 5.95, h: 5.55, title: "Teardown: within 24 hours after the demo",
    body: bullets([
      "Run infra/teardown.ps1 (asks for confirmation; the Force switch skips it)",
      "Deletes the app stack, the SAM artifact bucket and stack, the OIDC stack, the $1 budget and leftover log groups",
      "Idempotent: skips anything already gone",
      "Then in the console: delete the cis528project-admin access key and user, and check Billing / Cost Explorer",
    ], { size: 16, space: 10 }),
  });
}

// 15. Q&A
{
  const liveUrl = readLiveUrl();
  const s = pptx.addSlide();
  s.background = { color: C.navy };
  s.addText("Questions?", {
    x: 0.8, y: 2.0, w: W - 1.6, h: 1.4, fontFace: FONT, fontSize: 60, bold: true, color: C.white, align: "center",
  });
  s.addShape(pptx.ShapeType.rect, {
    x: W / 2 - 1.5, y: 3.5, w: 3.0, h: 0.06, fill: { color: C.accent }, line: { color: C.accent, width: 0 },
  });
  s.addText(
    [
      { text: "Thank you!  -  Deon Gray", options: { fontSize: 22, color: C.white, bold: true, breakLine: true } },
      { text: REPO_URL, options: { fontSize: 16, color: "C9D6E8", breakLine: true, hyperlink: { url: REPO_URL } } },
      { text: `Live app: ${liveUrl || "TBD"}`, options: { fontSize: 16, color: "C9D6E8" } },
    ],
    { x: 0.8, y: 3.8, w: W - 1.6, h: 1.6, fontFace: FONT, align: "center" }
  );
  s.addNotes("Thank the audience and invite questions about the pipeline, the architecture, security or cost.");
}

pptx.writeFile({ fileName: OUT_FILE }).then((f) => {
  console.log(`Wrote ${f}`);
  console.log(`  architecture.png : ${fs.existsSync(ARCH_PNG) ? "embedded" : "MISSING"}`);
  console.log(`  cost-explorer.png: ${fs.existsSync(COST_PNG) ? "embedded" : "placeholder"}`);
  console.log(`  live URL         : ${readLiveUrl() || "TBD"}`);
});
