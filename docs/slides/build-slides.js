/*
 * Builds CIS528_Final_Presentation.pptx.
 *
 * Optional inputs (picked up automatically when present, next to this script):
 *   cost-breakdown.png -> Cost Explorer breakdown screenshot
 *   cost-overview.png  -> Cost Explorer overview screenshot
 *   live-url.txt       -> first line is used as the live demo URL
 *
 * Usage: npm install && node build-slides.js
 */
const fs = require("fs");
const path = require("path");
const PptxGenJS = require("pptxgenjs");

const HERE = __dirname;
const ARCH_PNG = path.join(HERE, "..", "architecture.png");
const COST_BREAKDOWN_PNG = path.join(HERE, "cost-breakdown.png");
const COST_OVERVIEW_PNG = path.join(HERE, "cost-overview.png");
const LIVE_URL_FILE = path.join(HERE, "live-url.txt");
const OUT_FILE = path.join(HERE, "CIS528_Final_Presentation.pptx");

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
pptx.author = "CIS 528";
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
        text: "CIS 528 Cloud Computing  |  Topic #5: CI/CD Pipeline for a Web Application",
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
  s.addShape(pptx.ShapeType.rect, { x: 0, y: 6.85, w: W, h: 0.08, fill: { color: C.accent }, line: { color: C.accent, width: 0 } });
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
  s.addNotes(
    "This is my CIS 528 final project. Topic #5 is a CI/CD pipeline for a web app. When I push to main, GitHub Actions " +
      "tests the code, deploys it to AWS with short-lived credentials, checks it, and records the deployment. The app " +
      "is a Deployment Tracker. It shows which commit is live and the history of every deploy."
  );
}

// 2. Problem Statement
{
  const s = contentSlide(
    "Problem Statement",
    "Deploys by hand are slow, and then I can't tell what's actually running. Storing long-lived AWS keys in CI is a " +
      "bad idea. I wanted infrastructure as code, tests on every push, deploys without stored keys, a check after " +
      "deploy, and a page that shows what's live."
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
    "I push to main. GitHub Actions runs lint and unit tests. If they pass, the deploy job uses OIDC to get " +
      "short-lived credentials, runs sam deploy with the commit SHA and run ID, smoke-tests the version, and writes " +
      "a row to DynamoDB. The browser calls API Gateway over HTTPS. Lambda serves the page and the read-only API, " +
      "and it reads DynamoDB. There's no VPC. These are all managed services."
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
    "Six choices. I used serverless because the traffic is tiny and I don't want to patch a server or pay for one " +
      "that's idle. SAM is CloudFormation with shortcuts for Lambda and API Gateway. The code is already on GitHub, " +
      "Actions is free, and OIDC means I don't store AWS keys. This Free plan account only allows us-east-2. " +
      "CloudFront stays behind a switch until AWS verifies the account. I didn't add a VPC because there's nothing " +
      "private to put in one."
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
    "I'll go through each service and why it's here. They're all managed, and I only pay for what I use, so there's " +
      "nothing to keep running between deploys. S3 and CloudFront are in the template, but the switch is off until " +
      "AWS verifies the account."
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

// 5b. Pros and cons of the service choice, as a group
{
  const s = contentSlide(
    "Services: Pros and Cons",
    "This is the tradeoff of the whole setup, not a score for each service. The upside is I don't run a server, I " +
      "only pay when something happens, and one template updates the app together. GitHub never stores an AWS key. " +
      "The downside is I can't log into a machine when something breaks. I have to read logs. A new account can also " +
      "be blocked from a service I want, and the code is tied to AWS. This account can only deploy in us-east-2."
  );
  card(s, {
    x: 0.55, y: 1.35, w: 6.0, h: 5.4, title: "What works well",
    body: bullets([
      "No server to patch, start, or leave running",
      "I pay when someone visits or a deploy runs, not by the hour",
      "One template updates the app in one step",
      "GitHub deploys with a short-lived sign-in, not a stored key",
    ], { size: 18, space: 14 }),
    titleSize: 22,
    bodySize: 18,
  });
  card(s, {
    x: 6.8, y: 1.35, w: 6.0, h: 5.4, title: "What I give up",
    body: bullets([
      "I can't sign in to a machine. Logs are how I see a failure",
      "A new account can be blocked from a service I planned to use",
      "The app is tied to these AWS pieces. Moving it means rewriting them",
      "This account can only deploy in us-east-2",
    ], { size: 18, space: 14 }),
    titleSize: 22,
    bodySize: 18,
  });
}

// 6. CI/CD Pipeline
{
  const s = contentSlide(
    "CI/CD Pipeline Walkthrough",
    "This is the workflow file. The test job runs on every push and pull request. The deploy job waits for tests " +
      "and only runs when I push to main. It trades the GitHub OIDC token for temporary credentials, runs sam build " +
      "and sam deploy, and passes in the commit SHA, message, author, time, and run ID. Then it checks that " +
      "/api/version matches the SHA I just pushed. Only then does it write the deployment to DynamoDB."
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
    "The app is about the pipeline. The homepage shows the live commit, the message, the author, how long ago it " +
      "went out, and a link to the Actions run, plus the history. The API is public, but it's read-only. There's no " +
      "write endpoint. Only the pipeline can add records, with PutItem on this one table. The version details come " +
      "from Lambda environment variables set at deploy time."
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
    "GitHub never holds AWS keys. The deploy role only trusts OIDC tokens for the main branch. The subject includes " +
      "the owner and repo IDs. The role can only change this stack, and its only data permission is PutItem on the " +
      "deployments table. Lambda can only read that table. The public API has no write routes. Day to day I use the " +
      "IAM user cis528project-admin, not root."
  );
  cardGrid(s, [
    ["Keyless CI/CD (OIDC)",
      "No AWS keys stored in GitHub. Each run gets ~1 hour STS credentials for the deploy role."],
    ["Trust limited to main",
      "The role only trusts the main branch. The OIDC subject includes the owner and repo IDs."],
    ["Least-privilege deploy role",
      "Scoped to stack cis528-todo resources; can pass roles only to Lambda. Data access: dynamodb:PutItem on the deployments table only."],
    ["Read-only Lambda role",
      "DynamoDBReadPolicy on its own table: the app cannot change deployment records."],
    ["Read-only public API",
      "GET routes only - no public write surface. API Gateway throttling: 10 requests/s, burst 20."],
    ["Account access",
      "Day-to-day work uses IAM user cis528project-admin, not the root user."],
  ], { cols: 2, titleSize: 17, bodySize: 16 });
}
{
  const s = contentSlide(
    "Security Configuration (2/2): Network, Data and Cost",
    "It's all HTTPS. API Gateway only accepts TLS, and CloudFront will redirect HTTP to HTTPS once it's on. I don't " +
      "use a VPC. There are no servers and no private resources, so there are no inbound ports to manage. DynamoDB " +
      "encrypts data at rest, and I keep logs for 14 days. A $1 budget alarm emails me. One gap: my local CLI uses " +
      "a long-lived access key for the admin user. I delete that key when I tear the project down."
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

// 10. Cost Analysis (console screenshots)
{
  const s = contentSlide(
    "Cost Analysis (1/2): Console",
    "This is the Cost Explorer console for June through November 2026. The overview says the total is $0.00, the " +
      "average month is $0.00, and it counted 11 services. The breakdown table is $0.00 for every service, every " +
      "month. The console rounds to the nearest cent, so a one-cent charge does not show up here. The AWS assistant " +
      "is where that charge shows up. That is the next slide."
  );
  s.addText("Cost Explorer console, June through November 2026. It shows $0.00 because it rounds to the nearest cent.", {
    x: 0.45, y: 1.15, w: 12.4, h: 0.4, fontFace: FONT, fontSize: 16, color: C.text, valign: "middle",
  });
  if (fs.existsSync(COST_OVERVIEW_PNG)) {
    const overview = fitImage(COST_OVERVIEW_PNG, { x: 0.45, y: 1.6, w: 12.4, h: 0.85 });
    s.addShape(pptx.ShapeType.rect, {
      x: overview.x - 0.03, y: overview.y - 0.03, w: overview.w + 0.06, h: overview.h + 0.06,
      fill: { color: C.white }, line: { color: C.border, width: 1 },
    });
    s.addImage(overview);
  }
  if (fs.existsSync(COST_BREAKDOWN_PNG)) {
    const breakdown = fitImage(COST_BREAKDOWN_PNG, { x: 0.45, y: 2.58, w: 12.4, h: 4.25 });
    s.addShape(pptx.ShapeType.rect, {
      x: breakdown.x - 0.03, y: breakdown.y - 0.03, w: breakdown.w + 0.06, h: breakdown.h + 0.06,
      fill: { color: C.white }, line: { color: C.border, width: 1 },
    });
    s.addImage(breakdown);
  }
}

// 11. Cost Analysis (AWS assistant detail)
{
  const s = contentSlide(
    "Cost Analysis (2/2): AWS Assistant",
    "This information is from AWS assistant. It covers June 1 through November 30, 2026. The console table shows " +
      "$0.00 because it rounds to the nearest cent. The assistant is where the one-cent Cost Explorer charge shows " +
      "up. The only measurable charges are in November, about $0.0102. Cost Explorer was $0.0100, about 98 percent. " +
      "Those are API calls, including this analysis. S3 was $0.000138. API Gateway was $0.000015. Secrets Manager " +
      "and DynamoDB were fractions of a cent. CloudFormation, KMS, Lambda, SNS, SQS, and CloudWatch were $0.00, " +
      "inside the free tier. No anomalies. The $1 budget alarm is still on. I still delete everything within 24 " +
      "hours after the demo."
  );
  s.addText("This information is from AWS assistant. June 1 through November 30, 2026. The console rounds to the nearest cent and shows $0.00. These are the finer numbers.", {
    x: 0.45, y: 1.18, w: 12.4, h: 0.7, fontFace: FONT, fontSize: 16, color: C.text, valign: "top",
  });
  table(
    s,
    ["Service", "Amount"],
    [
      ["AWS Cost Explorer", "$0.0100 (about 98%)"],
      ["Amazon S3", "$0.000138"],
      ["API Gateway", "$0.000015"],
      ["Secrets Manager", "fraction of a cent"],
      ["DynamoDB", "fraction of a cent"],
      ["CloudFormation, KMS, Lambda, SNS, SQS, CloudWatch", "$0.00 (free tier)"],
      ["November total", "about $0.0102"],
    ],
    { x: 0.45, y: 1.95, w: 12.4, colW: [8.3, 4.1], rowH: 0.48, fontSize: 16 }
  );
  s.addText("Only November had a measurable charge. Cost Explorer is API calls, including this report. No anomalies. The $1 budget alarm is still on.", {
    x: 0.45, y: 5.9, w: 12.4, h: 0.45, fontFace: FONT, fontSize: 15, color: C.text, valign: "middle",
  });
  s.addText("Teardown rule: all resources are deleted within 24 hours after the demo (infra/teardown.ps1).", {
    x: 0.45, y: 6.4, w: 12.4, h: 0.4, fontFace: FONT, fontSize: 14, bold: true, color: C.navy, valign: "middle",
  });
}

// 12. Live Demo
{
  const liveUrl = readLiveUrl();
  const s = contentSlide(
    "Live Demo",
    "I'll open the live URL and show the current commit, how long ago it went out, and the history. Then I'll push " +
      "a small change and watch the Actions run: test, deploy, smoke test, record. After a refresh, the new SHA is " +
      "live and there's a new row at the top. If I'm short on time, I'll show a finished run and the CloudFormation " +
      "stack. The site is on the API Gateway HTTPS URL because CloudFront is still waiting on account verification."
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
}

// 13-14. Challenges & Lessons Learned
{
  const s = contentSlide(
    "Challenges & Lessons Learned (1/2): Region and CloudFront",
    "This Free plan account only allows us-east-2. Calls in us-east-1 are denied. The error names the service, so " +
      "at first I thought CloudFormation, Lambda, and DynamoDB were blocked. The region in the ARN was the real " +
      "clue. I tried the same call in each region and deployed to us-east-2. CloudFront also won't create a " +
      "distribution until AWS verifies the account, so I added a switch and the site is served from API Gateway for now."
  );
  table(
    s,
    ["Challenge", "What I did / learned"],
    [
      ["Free plan account is region-locked. us\u2011east\u20111 is denied, and us\u2011east\u20112 works.",
        "I first read the errors as a ban on CloudFormation, Lambda, and DynamoDB. The SCP message and the region in the ARN showed the real cause. I retried the same call in each region and deployed to us-east-2."],
      ["CloudFront needs the account to be verified.",
        "I opened a Support case and added an EnableCloudFront switch. Lambda serves the site over API Gateway HTTPS until AWS verifies the account."],
    ],
    { x: 0.5, y: 1.35, w: W - 1.0, colW: [4.6, 7.733], fontSize: 16, rowH: [0.55, 2.15, 2.15] }
  );
}
{
  const s = contentSlide(
    "Challenges & Lessons Learned (2/2): Pipeline",
    "GitHub's OIDC subject includes the owner and repo IDs, so AssumeRole failed until I updated the trust policy. " +
      "I still limit it to main. The first deploy of the new API failed because the role was missing " +
      "apigateway:TagResource. I added that permission and deployed again. Node.js 20 is deprecated, so the " +
      "function and the GitHub Actions are on Node 24 now."
  );
  table(
    s,
    ["Challenge", "What I did / learned"],
    [
      ["GitHub's OIDC subject includes the owner and repo IDs, so AssumeRole failed.",
        "I updated the trust policy to the ID-based subject and kept it limited to the main branch."],
      ["The first deploy of the new API was missing apigateway:TagResource.",
        "I added that permission to the deploy role and deployed again."],
      ["Node.js 20 is deprecated for Lambda and for GitHub Actions.",
        "I moved the function to Node.js 24 and every action to its Node 24 major version."],
    ],
    { x: 0.5, y: 1.35, w: W - 1.0, colW: [5.3, 7.033], fontSize: 16, rowH: [0.5, 1.55, 1.55, 1.55] }
  );
}

// 15. Next Steps
{
  const s = contentSlide(
    "Next Steps",
    "Two things I still want to build. After AWS verifies the account, I'll turn CloudFront on so the site is " +
      "served from the CDN and the S3 bucket stays private. I also want another check in the pipeline. A health " +
      "check should have to pass before the deploy is recorded."
  );
  cardGrid(s, [
    ["Turn CloudFront on",
      "After AWS verifies the account, I'll set EnableCloudFront=true. The site will be served from the CDN, and the S3 bucket stays private."],
    ["Add a health check",
      "The deploy job already checks that /api/version matches the SHA. I'll add a health check that has to pass before the deployment is recorded."],
  ], { cols: 2, top: 1.45, bottom: 6.7, titleSize: 22, bodySize: 20 });
}

// 16. Q&A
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
      { text: "Thank you!", options: { fontSize: 22, color: C.white, bold: true, breakLine: true } },
      { text: `Live app: ${liveUrl || "TBD"}`, options: { fontSize: 16, color: "C9D6E8" } },
    ],
    { x: 0.8, y: 3.8, w: W - 1.6, h: 1.6, fontFace: FONT, align: "center" }
  );
  s.addNotes("Thanks. I'm happy to take questions about the pipeline, the architecture, security, or cost.");
}

pptx.writeFile({ fileName: OUT_FILE }).then((f) => {
  console.log(`Wrote ${f}`);
  console.log(`  architecture.png : ${fs.existsSync(ARCH_PNG) ? "embedded" : "MISSING"}`);
  console.log(`  cost-breakdown.png: ${fs.existsSync(COST_BREAKDOWN_PNG) ? "embedded" : "MISSING"}`);
  console.log(`  cost-overview.png : ${fs.existsSync(COST_OVERVIEW_PNG) ? "embedded" : "MISSING"}`);
  console.log(`  live URL         : ${readLiveUrl() || "TBD"}`);
});
