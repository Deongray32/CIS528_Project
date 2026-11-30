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
pptx.title = "CIS 528 Final Project - Serverless CI/CD Todo App on AWS";

pptx.defineSlideMaster({
  title: "CONTENT",
  background: { color: C.white },
  objects: [
    { rect: { x: 0, y: 0, w: W, h: 1.0, fill: { color: C.navy } } },
    { rect: { x: 0, y: 1.0, w: W, h: 0.06, fill: { color: C.accent } } },
    { line: { x: 0.5, y: H - 0.45, w: W - 1.0, h: 0, line: { color: C.border, width: 1 } } },
    {
      text: {
        text: "CIS 528 Cloud Computing  |  Deon Gray  |  Serverless CI/CD on AWS",
        options: { x: 0.5, y: H - 0.42, w: 9, h: 0.35, fontFace: FONT, fontSize: 10, color: C.muted },
      },
    },
  ],
  slideNumber: { x: W - 1.2, y: H - 0.42, w: 0.7, h: 0.35, fontFace: FONT, fontSize: 10, color: C.muted, align: "right" },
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
  s.addText("Serverless CI/CD Todo App on AWS", {
    x: 0.8, y: 1.5, w: W - 1.6, h: 1.2, fontFace: FONT, fontSize: 44, bold: true, color: C.white,
  });
  s.addText("GitHub Actions + OIDC  |  AWS SAM  |  API Gateway, Lambda, DynamoDB, S3, CloudFront", {
    x: 0.8, y: 2.7, w: W - 1.6, h: 0.6, fontFace: FONT, fontSize: 20, color: "C9D6E8",
  });
  s.addText("CIS 528 Cloud Computing - Final Project", {
    x: 0.8, y: 3.5, w: W - 1.6, h: 0.5, fontFace: FONT, fontSize: 18, color: C.accent, bold: true,
  });
  s.addText(
    [
      { text: "Deon Gray", options: { fontSize: 22, bold: true, color: C.white, breakLine: true } },
      { text: REPO_URL, options: { fontSize: 14, color: "C9D6E8", hyperlink: { url: REPO_URL } } },
    ],
    { x: 0.8, y: 4.9, w: W - 1.6, h: 1.1, fontFace: FONT }
  );
  s.addNotes(
    "Introduce myself and the project: a todo web app whose entire infrastructure is defined as code and " +
      "deployed automatically to AWS by a GitHub Actions pipeline every time I push to the main branch. " +
      "Everything runs on serverless, pay-per-use services so it costs effectively nothing on the Free Tier."
  );
}

// 2. Problem Statement
{
  const s = contentSlide(
    "Problem Statement",
    "Manual deployments are slow and error prone, servers cost money even when idle, and storing long-lived " +
      "cloud keys in CI is a common security mistake. My goal was to build a small but realistic app that shows a " +
      "production-style workflow: infrastructure as code, automated tests, keyless deployments and cost controls."
  );
  s.addText(
    bullets([
      "Manual deployments (console clicks, copying files) are slow, inconsistent and hard to repeat",
      "Always-on servers (EC2) cost money even when nobody is using the app",
      "Many CI/CD setups store long-lived AWS access keys as secrets - a major leak risk",
      "Students need a cloud project that stays within the AWS Free Tier",
    ]),
    { x: 0.6, y: 1.4, w: 7.0, h: 4.8, fontFace: FONT, valign: "top" }
  );
  card(s, {
    x: 8.0, y: 1.4, w: 4.8, h: 4.8,
    title: "Project Goals",
    body: bullets(
      [
        "Every push to main is tested and deployed automatically",
        "100% infrastructure as code (SAM / CloudFormation)",
        "No stored AWS keys - GitHub OIDC only",
        "Secure by default: private S3, HTTPS, least privilege",
        "Monthly cost of about $0.00",
      ],
      { size: 16, space: 10 }
    ),
  });
}

// 3. Architecture
{
  const s = contentSlide(
    "Architecture",
    "Walk left to right. I push to main on GitHub, which triggers the GitHub Actions workflow. The test job runs " +
      "the unit tests; if they pass, the deploy job assumes an IAM role through OIDC, runs sam deploy to update the " +
      "CloudFormation stack, syncs the frontend to S3 and invalidates the CloudFront cache. At runtime, the user's " +
      "browser only talks to CloudFront over HTTPS. CloudFront serves the frontend from the private S3 bucket through " +
      "Origin Access Control and forwards /api/* requests to the API Gateway HTTP API, which invokes Lambda, which reads " +
      "and writes DynamoDB and logs to CloudWatch."
  );
  if (fs.existsSync(ARCH_PNG)) {
    s.addImage(fitImage(ARCH_PNG, { x: 0.4, y: 1.3, w: W - 0.8, h: 4.9 }));
  } else {
    s.addText("architecture.png not found - render docs/architecture.mmd first", {
      x: 0.5, y: 3, w: W - 1, h: 1, align: "center", fontFace: FONT, fontSize: 20, color: C.muted,
    });
  }
  s.addText("Stack: cis528-todo  |  Region: us-east-2  |  Defined in template.yaml (AWS SAM)", {
    x: 0.5, y: 6.35, w: W - 1, h: 0.4, align: "center", fontFace: FONT, fontSize: 14, italic: true, color: C.muted,
  });
}

// 4. Architecture Decisions
{
  const s = contentSlide(
    "Architecture Decisions",
    "Four key decisions. Serverless instead of EC2 because a todo app has spiky, tiny traffic and I don't want to " +
      "patch or pay for an idle server. SAM because it is CloudFormation with shortcuts for serverless resources, so " +
      "the whole stack is reproducible. GitHub Actions with OIDC rather than CodePipeline because my code already lives " +
      "on GitHub, it is free, and OIDC removes the need for stored keys. us-east-2 because my account's organization policy only " +
      "allows that region; it has every service I need at the same low prices, and CloudFront is global anyway."
  );
  const cw = 5.95, ch = 2.4, x1 = 0.55, x2 = 0.55 + cw + 0.33, y1 = 1.35, y2 = 1.35 + ch + 0.25;
  card(s, {
    x: x1, y: y1, w: cw, h: ch, title: "Serverless instead of EC2",
    body: "Lambda + API Gateway + DynamoDB scale to zero: no servers to patch, no idle cost, automatic scaling. " +
      "EC2 would bill 24/7 and require OS maintenance for a low-traffic app.",
  });
  card(s, {
    x: x2, y: y1, w: cw, h: ch, title: "AWS SAM for Infrastructure as Code",
    body: "One template.yaml defines the API, function, table, bucket and CDN. SAM expands into CloudFormation, " +
      "so deployments are repeatable, reviewable in Git and easy to tear down.",
  });
  card(s, {
    x: x1, y: y2, w: cw, h: ch, title: "GitHub Actions + OIDC vs. CodePipeline",
    body: "Code already lives on GitHub; Actions is free and simple. OIDC gives short-lived credentials per run, " +
      "so no AWS keys are stored. CodePipeline would add cost and a CodeStar connection.",
  });
  card(s, {
    x: x2, y: y2, w: cw, h: ch, title: "Region: us-east-2 (Ohio)",
    body: "The account's organization SCP only allows us-east-2. It offers every service used here at the same " +
      "low prices; CloudFront and IAM are global. Single region keeps the design simple.",
  });
}

// 5. Services Used & Why
{
  const s = contentSlide(
    "Services Used & Why",
    "Briefly go through each service and the reason it is in the design. Emphasize that each one is managed and " +
      "pay-per-use, so there is nothing to run or maintain between deployments."
  );
  table(
    s,
    ["Service", "Role in this project", "Why"],
    [
      ["GitHub Actions", "CI/CD: test job + deploy job on push to main", "Free, integrated with the repo"],
      ["IAM + OIDC", "Deploy role assumed by GitHub; Lambda execution role", "No stored keys, least privilege"],
      ["CloudFormation / SAM", "Stack cis528-todo defines all resources", "Repeatable infrastructure as code"],
      ["API Gateway (HTTP API)", "Routes /api/todos with throttling (10 rps, burst 20)", "Cheaper and simpler than REST API"],
      ["Lambda (Node.js 24)", "CRUD logic for todos (arm64, 128 MB)", "No servers, pay per request"],
      ["DynamoDB (on-demand)", "Stores todo items", "Serverless NoSQL, encrypted at rest"],
      ["S3", "Hosts the static frontend (private bucket)", "Durable, cheap static storage"],
      ["CloudFront + OAC", "HTTPS entry point: S3 for /*, API for /api/*", "TLS, caching, private bucket, no CORS"],
      ["CloudWatch Logs", "Lambda logs (14-day retention)", "Troubleshooting and monitoring"],
      ["Budgets / Cost Explorer", "$1 budget alarm, cost reporting", "Prevents surprise bills"],
    ],
    { x: 0.5, y: 1.3, w: W - 1.0, colW: [2.8, 5.5, 4.033], rowH: 0.44, fontSize: 13 }
  );
}

// 6. CI/CD Pipeline
{
  const s = contentSlide(
    "CI/CD Pipeline Walkthrough",
    "Walk through .github/workflows/deploy.yml. The test job runs on every push and pull request. The deploy job " +
      "needs the test job and only runs for pushes to main. It requests an OIDC token from GitHub, exchanges it with " +
      "AWS STS for temporary credentials for the deploy role, runs sam build and sam deploy, reads the stack outputs, " +
      "writes the API URL into frontend/config.js, syncs the frontend to S3 and invalidates CloudFront so users get the " +
      "new version immediately."
  );
  const steps = [
    ["1", "git push", "to main"],
    ["2", "Test job", "npm ci, ESLint, Jest"],
    ["3", "OIDC login", "AssumeRole via STS"],
    ["4", "sam build", "+ sam deploy"],
    ["5", "config.js", "API URL injected"],
    ["6", "s3 sync", "upload frontend"],
    ["7", "Invalidate", "CloudFront cache"],
  ];
  const bw = 1.55, gap = 0.2, startX = (W - (steps.length * bw + (steps.length - 1) * gap)) / 2, by = 1.45, bh = 1.45;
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
        { text: sub, options: { fontSize: 11, color: fg } },
      ],
      { x, y: by, w: bw, h: bh, align: "center", valign: "middle", fontFace: FONT }
    );
    if (i < steps.length - 1) {
      s.addShape(pptx.ShapeType.rightArrow, {
        x: x + bw + 0.02, y: by + bh / 2 - 0.08, w: gap - 0.04, h: 0.16,
        fill: { color: C.accent }, line: { color: C.accent, width: 0 },
      });
    }
  });
  s.addText("Test job (every push / PR)", {
    x: startX + bw + gap - 0.1, y: by + bh + 0.05, w: bw + 0.2, h: 0.3, align: "center",
    fontFace: FONT, fontSize: 10, italic: true, color: C.muted,
  });
  s.addText("Deploy job (main only, needs: test)", {
    x: startX + 2 * (bw + gap), y: by + bh + 0.05, w: 5 * bw + 4 * gap, h: 0.3, align: "center",
    fontFace: FONT, fontSize: 10, italic: true, color: C.muted,
  });
  s.addText(
    bullets(
      [
        "Trigger: push to main (pull requests run tests only)",
        "Deploy job only starts if every unit test passes - broken code never reaches AWS",
        "aws-actions/configure-aws-credentials exchanges the GitHub OIDC token for ~1 hour STS credentials",
        "sam deploy creates or updates CloudFormation stack cis528-todo (change sets, automatic rollback on failure)",
        "Stack outputs (ApiUrl, BucketName, DistributionId) drive the frontend upload and cache invalidation",
      ],
      { size: 18, space: 8 }
    ),
    { x: 0.6, y: 3.45, w: W - 1.2, h: 3.4, fontFace: FONT, valign: "top" }
  );
}

// 7. Security Configuration
{
  const s = contentSlide(
    "Security Configuration",
    "Security was built in from the start. Root has MFA and is not used day to day. GitHub never holds AWS keys; the " +
      "role trust policy only accepts tokens from my repo's main branch. Lambda can only access its own table. The " +
      "bucket is private and only CloudFront can read it through Origin Access Control. Everything is HTTPS. Because the " +
      "site and API share the CloudFront origin, no CORS is opened to other sites. Throttling limits abuse, data is " +
      "encrypted at rest, and a $1 budget alarm emails me."
  );
  const items = [
    ["Account protection", "MFA on root; daily work as an IAM admin user (cis528-admin) that also has MFA"],
    ["Keyless CI/CD", "GitHub OIDC - no AWS keys stored; role trusts only the main branch of Deongray32/CIS528_Project (pinned by immutable repo ID)"],
    ["Least privilege", "Lambda role scoped to one DynamoDB table; deploy role limited to the services in this stack"],
    ["Private S3 + OAC", "Block Public Access on; only CloudFront can read objects via Origin Access Control"],
    ["Encryption in transit", "HTTPS everywhere: CloudFront redirects HTTP to HTTPS; API Gateway is TLS only"],
    ["Same origin + throttling", "Site and API share one CloudFront origin, so no CORS is opened; throttling at 10 rps / burst 20"],
    ["Encryption at rest", "DynamoDB and S3 encrypt data at rest by default (AWS-managed keys)"],
    ["Cost guardrail", "AWS Budget alarm at $1 sends an email alert; CloudWatch Logs for auditing"],
  ];
  const cw = 5.95, ch = 1.18, x1 = 0.55, x2 = x1 + cw + 0.33;
  items.forEach(([t, b], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    card(s, { x: col ? x2 : x1, y: 1.3 + row * (ch + 0.12), w: cw, h: ch, title: t, body: b, titleSize: 15, bodySize: 13 });
  });
}

// 8. Cost Analysis
{
  const s = contentSlide(
    "Cost Analysis",
    "Every service is pay-per-use and my usage is tiny, so it sits well inside the Free Tier limits. Expected monthly " +
      "cost is about $0.00; DynamoDB on-demand and S3 requests round to fractions of a cent. Note: accounts created " +
      "after July 2025 use the new Free Tier with credits, but the always-free limits for Lambda, DynamoDB storage, " +
      "CloudFront and CloudWatch still apply. The screenshot shows actual spend from Cost Explorer, and the $1 budget " +
      "alarm would warn me long before any real charge."
  );
  table(
    s,
    ["Service", "Free Tier limit (per month)", "Expected usage", "Est. cost"],
    [
      ["Lambda", "1M requests + 400K GB-s", "< 5K requests", "$0.00"],
      ["API Gateway HTTP", "1M calls (12-mo Free Tier)", "< 5K calls", "$0.00"],
      ["DynamoDB", "25 GB storage", "< 1 MB, < 5K req", "~$0.00"],
      ["S3", "5 GB, 20K GET, 2K PUT", "< 5 MB", "$0.00"],
      ["CloudFront", "1 TB out, 10M requests", "< 1 GB", "$0.00"],
      ["CloudWatch Logs", "5 GB ingest + storage", "< 50 MB", "$0.00"],
      ["CloudFormation", "Free for AWS resources", "1 stack", "$0.00"],
      ["GitHub Actions", "Free (public) / 2,000 min", "~3 min per run", "$0.00"],
      ["Budgets / Cost Explorer", "Budgets free; CE console free", "1 budget", "$0.00"],
      ["Total", "", "", "~$0.00"],
    ],
    { x: 0.45, y: 1.3, w: 7.3, colW: [1.95, 2.55, 1.75, 1.05], rowH: 0.44, fontSize: 11.5 }
  );
  const box = { x: 8.0, y: 1.3, w: 4.9, h: 5.4 };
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

// 9. Live Demo
{
  const liveUrl = readLiveUrl();
  const s = contentSlide(
    "Live Demo",
    "Open the live URL. Add a todo, mark it done, delete one, and refresh to show it persisted in DynamoDB. Then make " +
      "a small visible change, push to main, and show the GitHub Actions run going through test and deploy. If time " +
      "is short, show a completed run and the CloudFormation stack in the console instead. Mention that the demo " +
      "currently runs on the API Gateway HTTPS URL because CloudFront is waiting on AWS account verification; " +
      "the CloudFront design is in the template behind the EnableCloudFront switch."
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
        "Create, complete and delete todos - data persists in DynamoDB",
        "Show the GitHub Actions run: test job, then deploy job",
        "Push a small change to main and watch it deploy automatically",
        "Show the CloudFormation stack cis528-todo and its resources in the AWS console",
      ],
      { size: 18, space: 10 }
    ),
    { x: 0.6, y: 3.55, w: W - 1.2, h: 2.5, fontFace: FONT, valign: "top" }
  );
  s.addText([{ text: `Source: ${REPO_URL}`, options: { hyperlink: { url: REPO_URL } } }], {
    x: 0.6, y: 6.2, w: W - 1.2, h: 0.4, fontFace: FONT, fontSize: 14, color: C.muted,
  });
}

// 10. Challenges & Lessons Learned
{
  const s = contentSlide(
    "Challenges & Lessons Learned",
    "The biggest challenge was that the AWS Academy Learner Lab does not allow creating IAM users, roles or OIDC " +
      "providers, which made keyless CI/CD impossible, so I moved to a personal Free Tier account with a budget alarm. " +
      "New Free plan accounts are placed in an AWS Organization whose service control policy restricts which regions " +
      "can be used: us-east-1 was denied and us-east-2 allowed. Because the errors named CloudFormation, Lambda and " +
      "DynamoDB, I first misread it as a ban on those services and almost rewrote the app for EC2. Re-reading the SCP " +
      "error and the region in the resource ARN, then testing the same call per region, showed the real cause. " +
      "Then CloudFront refused to create the distribution until AWS Support verifies the new account, so I added an " +
      "EnableCloudFront parameter: while it is false, the Lambda function also serves the frontend through the API " +
      "Gateway HTTPS URL, and switching it to true restores the CloudFront design with no other changes. " +
      "The IAM console wording around console access and MFA was confusing at first. Pointing the frontend at the API " +
      "created a potential circular dependency between CloudFront and API CORS that I had to design around. Users kept " +
      "seeing old files until I added a CloudFront invalidation step. Overall lesson: short-lived credentials are " +
      "both safer and easier to manage than long-lived keys."
  );
  table(
    s,
    ["Challenge", "What I did / learned"],
    [
      ["AWS Academy Learner Lab blocked IAM user and OIDC provider creation",
        "Switched to a personal AWS Free Tier account, protected by MFA and a $1 budget alarm"],
      ["Free plan account's Organization SCP denied us-east-1 (allowed us-east-2) - first misread as a ban on CloudFormation, Lambda and DynamoDB",
        "Read the SCP error and resource ARN carefully, re-ran the same call per region, and deployed to us-east-2 unchanged"],
      ["CloudFront refused new distributions until AWS Support verifies the account",
        "Opened a Support case; added an EnableCloudFront switch so Lambda serves the UI over API Gateway HTTPS meanwhile"],
      ["IAM console UI confusion over console access and MFA setup",
        "Learned the difference between console passwords, access keys and MFA devices; set up a dedicated admin user"],
      ["Circular CORS dependency: API needs the CloudFront domain, CloudFront needs the API",
        "Served the API through CloudFront under /api/* - same origin, so no CORS config is needed at all"],
      ["Users saw stale files after deploys",
        "Added a CloudFront cache invalidation step to the pipeline after s3 sync"],
      ["Temporary credentials vs long-lived access keys",
        "OIDC + STS gives ~1 hour credentials per run - nothing to rotate or leak"],
    ],
    { x: 0.5, y: 1.3, w: W - 1.0, colW: [5.0, 7.333], rowH: 0.66, fontSize: 12 }
  );
}

// 11. Q&A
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
  s.addNotes("Thank the audience and invite questions about the architecture, pipeline, security or cost.");
}

pptx.writeFile({ fileName: OUT_FILE }).then((f) => {
  console.log(`Wrote ${f}`);
  console.log(`  architecture.png : ${fs.existsSync(ARCH_PNG) ? "embedded" : "MISSING"}`);
  console.log(`  cost-explorer.png: ${fs.existsSync(COST_PNG) ? "embedded" : "placeholder"}`);
  console.log(`  live URL         : ${readLiveUrl() || "TBD"}`);
});
