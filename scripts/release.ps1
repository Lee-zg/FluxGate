param(
  [string]$TagName = "",
  [switch]$SkipChecks
)

$ErrorActionPreference = "Stop"

function Assert-Command {
  param([string]$CommandName)

  if (-not (Get-Command $CommandName -ErrorAction SilentlyContinue)) {
    throw "缺少命令：$CommandName"
  }
}

function Read-JsonFile {
  param([string]$Path)

  return Get-Content -LiteralPath $Path -Raw | ConvertFrom-Json
}

Assert-Command git
Assert-Command gh
Assert-Command pnpm

$packageJson = Read-JsonFile "package.json"
$tauriConfig = Read-JsonFile "src-tauri/tauri.conf.json"
$packageVersion = [string]$packageJson.version
$tauriVersion = [string]$tauriConfig.version

if ($packageVersion -ne $tauriVersion) {
  throw "版本不一致：package.json=$packageVersion, tauri.conf.json=$tauriVersion"
}

if ([string]::IsNullOrWhiteSpace($TagName)) {
  $TagName = "v$packageVersion"
}

if ($TagName -notmatch '^v\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$') {
  throw "TagName 必须形如 v0.1.0 或 v0.1.0-beta.1，当前为：$TagName"
}

$status = git status --porcelain
if ($status) {
  throw "工作区存在未提交变更。请先提交后再发布，避免 Release 构建出不可追溯的版本。"
}

gh auth status | Out-Null

if (-not $SkipChecks) {
  pnpm install --frozen-lockfile
  pnpm typecheck
  pnpm build
  cargo test --workspace
}

$existingTag = git tag --list $TagName
if (-not $existingTag) {
  git tag -a $TagName -m "发布 $TagName"
}

git push origin $TagName

Write-Host "已推送标签并触发 GitHub Release 构建：$TagName"
