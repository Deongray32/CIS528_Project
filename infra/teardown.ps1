<#
.SYNOPSIS
  Removes every AWS resource created for the CIS 528 Deployment Tracker project.

.DESCRIPTION
  Deletes, in order:
    1. The CloudFront frontend bucket (only exists with EnableCloudFront=true): emptied, then deleted.
    2. The application stack (API Gateway, Lambda, DynamoDB table, log group, CloudFront if enabled).
    3. The SAM-managed artifact bucket (all object versions) and the aws-sam-cli-managed-default stack.
    4. The GitHub OIDC bootstrap stack (OIDC provider and deploy role).
    5. The monthly budget.
    6. Any leftover Lambda log groups for the application stack.
  Missing items are skipped, so the script can be re-run safely.
  IAM users and access keys are NOT touched; see the checklist printed at the end.

.EXAMPLE
  .\infra\teardown.ps1          # asks for confirmation
  .\infra\teardown.ps1 -Force   # no prompt
#>
[CmdletBinding()]
param(
  [switch]$Force,
  [string]$Region = 'us-east-2',
  [string]$StackName = 'cis528-todo',
  [string]$OidcStackName = 'cis528-github-oidc',
  [string]$SamStackName = 'aws-sam-cli-managed-default',
  [string]$BudgetName = 'cis528-monthly-1usd',
  [string]$Aws = 'C:\Program Files\Amazon\AWSCLIV2\aws.exe'
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path $Aws)) {
  throw "AWS CLI not found at '$Aws'. Pass -Aws <path>."
}

# Runs the AWS CLI without letting stderr become a terminating PowerShell error,
# so callers can treat a non-zero exit code as "not found" and move on.
function Invoke-Aws {
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $out = & $Aws @args --region $Region 2>&1
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $previous
  }
  $text = ($out | ForEach-Object { "$_" }) -join "`n"
  [pscustomobject]@{ Ok = ($code -eq 0); Output = $text.Trim() }
}

function Write-Step([string]$Message) { Write-Host "`n==> $Message" -ForegroundColor Cyan }
function Write-Skip([string]$Message) { Write-Host "    skipped: $Message" -ForegroundColor DarkGray }
function Write-Done([string]$Message) { Write-Host "    $Message" -ForegroundColor Green }
function Write-Fail([string]$Message) { Write-Host "    FAILED: $Message" -ForegroundColor Red; $script:Failures++ }

$script:Failures = 0

function Test-Stack([string]$Name) {
  $r = Invoke-Aws cloudformation describe-stacks --stack-name $Name --query 'Stacks[0].StackStatus' --output text
  return $r.Ok
}

function Get-StackOutput([string]$Name, [string]$Key) {
  $r = Invoke-Aws cloudformation describe-stacks --stack-name $Name `
    --query "Stacks[0].Outputs[?OutputKey=='$Key'].OutputValue" --output text
  if ($r.Ok -and $r.Output -and $r.Output -ne 'None') { return $r.Output }
  return $null
}

function Test-Bucket([string]$Bucket) {
  return (Invoke-Aws s3api head-bucket --bucket $Bucket).Ok
}

# Deletes every object version and delete marker, so versioned buckets
# (like the SAM artifact bucket) can be removed.
function Clear-Bucket([string]$Bucket) {
  $tmp = New-TemporaryFile
  try {
    while ($true) {
      $r = Invoke-Aws s3api list-object-versions --bucket $Bucket --max-items 1000 `
        --query '{Objects: [Versions, DeleteMarkers][][].{Key: Key, VersionId: VersionId}}' --output json
      if (-not $r.Ok) { throw "list-object-versions failed: $($r.Output)" }
      $page = $r.Output | ConvertFrom-Json
      $objects = @($page.Objects | Where-Object { $_ })
      if ($objects.Count -eq 0) { break }
      @{ Objects = $objects; Quiet = $true } | ConvertTo-Json -Depth 4 -Compress |
        Set-Content -Path $tmp -Encoding ascii
      $d = Invoke-Aws s3api delete-objects --bucket $Bucket --delete "file://$tmp"
      if (-not $d.Ok) { throw "delete-objects failed: $($d.Output)" }
      Write-Done "deleted $($objects.Count) object version(s)"
    }
  } finally {
    Remove-Item $tmp -ErrorAction SilentlyContinue
  }
}

function Remove-Bucket([string]$Bucket) {
  if (-not $Bucket) { return }
  if (-not (Test-Bucket $Bucket)) { Write-Skip "bucket $Bucket does not exist"; return }
  try {
    Clear-Bucket $Bucket
    $r = Invoke-Aws s3api delete-bucket --bucket $Bucket
    if ($r.Ok) { Write-Done "deleted bucket $Bucket" } else { Write-Fail $r.Output }
  } catch {
    Write-Fail $_.Exception.Message
  }
}

function Remove-Stack([string]$Name) {
  if (-not (Test-Stack $Name)) { Write-Skip "stack $Name does not exist"; return }
  $r = Invoke-Aws cloudformation delete-stack --stack-name $Name
  if (-not $r.Ok) { Write-Fail $r.Output; return }
  Write-Host "    waiting for $Name to be deleted..."
  $w = Invoke-Aws cloudformation wait stack-delete-complete --stack-name $Name
  if ($w.Ok) { Write-Done "deleted stack $Name" } else { Write-Fail "$Name did not delete cleanly: $($w.Output)" }
}

# --- Confirm ---------------------------------------------------------------
$identity = Invoke-Aws sts get-caller-identity --query '[Account, Arn]' --output text
if (-not $identity.Ok) { throw "Not signed in to AWS: $($identity.Output)" }
$accountId, $callerArn = $identity.Output -split '\s+'

Write-Host "This permanently deletes the CIS 528 project resources in account $accountId ($Region):" -ForegroundColor Yellow
Write-Host "  - stacks $StackName, $SamStackName, $OidcStackName (and their buckets, table, API, function, role)"
Write-Host "  - budget $BudgetName and leftover /aws/lambda/$StackName-* log groups"
Write-Host "  Signed in as $callerArn"
if (-not $Force) {
  $answer = Read-Host "Type DELETE to continue"
  if ($answer -cne 'DELETE') { Write-Host 'Aborted.'; exit 1 }
}

# --- 1. Frontend bucket ----------------------------------------------------
Write-Step "Frontend bucket (only exists with EnableCloudFront=true)"
$frontendBucket = Get-StackOutput $StackName 'BucketName'
if ($frontendBucket) { Remove-Bucket $frontendBucket } else { Write-Skip 'no BucketName output' }

# --- 2. Application stack --------------------------------------------------
Write-Step "Application stack $StackName"
Remove-Stack $StackName

# --- 3. SAM artifact bucket and managed stack ------------------------------
Write-Step "SAM artifact bucket and stack $SamStackName"
$samBucket = Get-StackOutput $SamStackName 'SourceBucket'
if ($samBucket) { Remove-Bucket $samBucket } else { Write-Skip 'no SAM SourceBucket output' }
Remove-Stack $SamStackName

# --- 4. OIDC bootstrap stack -----------------------------------------------
Write-Step "GitHub OIDC stack $OidcStackName"
Remove-Stack $OidcStackName

# --- 5. Budget -------------------------------------------------------------
Write-Step "Budget $BudgetName"
$b = Invoke-Aws budgets describe-budget --account-id $accountId --budget-name $BudgetName --query 'Budget.BudgetName' --output text
if ($b.Ok) {
  $r = Invoke-Aws budgets delete-budget --account-id $accountId --budget-name $BudgetName
  if ($r.Ok) { Write-Done "deleted budget $BudgetName" } else { Write-Fail $r.Output }
} else {
  Write-Skip "budget $BudgetName does not exist"
}

# --- 6. Leftover log groups ------------------------------------------------
Write-Step "Log groups /aws/lambda/$StackName-*"
$lg = Invoke-Aws logs describe-log-groups --log-group-name-prefix "/aws/lambda/$StackName-" `
  --query 'logGroups[].logGroupName' --output text
$groups = @($lg.Output -split '\s+' | Where-Object { $_ -and $_ -ne 'None' })
if (-not $lg.Ok) {
  Write-Fail $lg.Output
} elseif ($groups.Count -eq 0) {
  Write-Skip 'no log groups left'
} else {
  foreach ($g in $groups) {
    $r = Invoke-Aws logs delete-log-group --log-group-name $g
    if ($r.Ok) { Write-Done "deleted $g" } else { Write-Fail $r.Output }
  }
}

# --- Checklist -------------------------------------------------------------
Write-Host ''
if ($script:Failures -gt 0) {
  Write-Host "$($script:Failures) step(s) failed - fix the errors above and re-run this script." -ForegroundColor Red
} else {
  Write-Host 'All project resources are deleted.' -ForegroundColor Green
}
Write-Host @"

Manual checklist (AWS console):
  [ ] IAM > Users > cis528project-admin > Security credentials: delete the access key used by this machine,
      then delete the user (do this last; this script needs it). Remove the local profile with
      'aws configure' or by editing ~/.aws/credentials.
  [ ] Billing and Cost Management > Bills and Cost Explorer: confirm there are no ongoing charges.
  [ ] Optional: close the unused old AWS account 510258802949 (Account settings > Close account).
  [ ] Optional: delete the GitHub repository variables AWS_ROLE_ARN and AWS_REGION, or disable the workflow,
      so later pushes don't fail trying to deploy.
"@
if ($script:Failures -gt 0) { exit 1 }
