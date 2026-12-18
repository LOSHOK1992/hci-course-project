param(
  [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'

try {
  $projectRoot = $PSScriptRoot
  $sourceRoot = Join-Path $projectRoot 'SourceCode'
  $packagePath = Join-Path $sourceRoot 'package.json'
  $lockPath = Join-Path $sourceRoot 'package-lock.json'
  $versionPath = Join-Path $sourceRoot '.nvmrc'

  if (!(Test-Path -LiteralPath $packagePath) -or !(Test-Path -LiteralPath $lockPath)) {
    throw '未找到 SourceCode 项目目录。请确保启动脚本与 SourceCode 文件夹位于同一项目根目录。'
  }

  $requiredNodeVersion = (Get-Content -LiteralPath $versionPath -Raw).Trim()
  $package = Get-Content -LiteralPath $packagePath -Raw | ConvertFrom-Json
  $requiredNpmVersion = ($package.packageManager -replace '^npm@', '')
  $nodeCandidates = @()

  if ($env:NVM_HOME) {
    $nodeCandidates += Join-Path $env:NVM_HOME "v$requiredNodeVersion\node.exe"
    $nodeCandidates += Join-Path $env:NVM_HOME "$requiredNodeVersion\node.exe"
  }
  if ($env:APPDATA) {
    $nvmHome = Join-Path $env:APPDATA 'nvm'
    $nodeCandidates += Join-Path $nvmHome "v$requiredNodeVersion\node.exe"
    $nodeCandidates += Join-Path $nvmHome "$requiredNodeVersion\node.exe"
  }
  if ($env:NVM_SYMLINK) {
    $nodeCandidates += Join-Path $env:NVM_SYMLINK 'node.exe'
  }

  $pathNode = Get-Command node.exe -ErrorAction SilentlyContinue
  if (!$pathNode) {
    $pathNode = Get-Command node -ErrorAction SilentlyContinue
  }
  if ($pathNode -and $pathNode.Source) {
    $nodeCandidates += $pathNode.Source
  }
  if ($env:ProgramFiles) {
    $nodeCandidates += Join-Path $env:ProgramFiles 'nodejs\node.exe'
  }
  if (${env:ProgramFiles(x86)}) {
    $nodeCandidates += Join-Path ${env:ProgramFiles(x86)} 'nodejs\node.exe'
  }

  $nodePath = $nodeCandidates |
    Select-Object -Unique |
    Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Leaf) } |
    Select-Object -First 1
  if (!$nodePath) {
    throw "未检测到 Node.js。请安装 Node.js $requiredNodeVersion 后重新启动。"
  }

  $nodeDirectory = Split-Path -Parent $nodePath
  $env:PATH = "$nodeDirectory;$env:PATH"
  $nodeVersion = (& $nodePath --version | Out-String).Trim()
  if ($nodeVersion -ne "v$requiredNodeVersion") {
    Write-Warning "项目建议使用 Node.js $requiredNodeVersion；当前检测到 $nodeVersion，将尝试继续启动。"
  }

  $npmPath = Join-Path $nodeDirectory 'npm.cmd'
  if (!(Test-Path -LiteralPath $npmPath -PathType Leaf)) {
    $pathNpm = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if ($pathNpm) {
      $npmPath = $pathNpm.Source
    } else {
      throw "在 Node.js 目录及 PATH 中均未找到 npm.cmd。请修复 Node.js 安装后重试。"
    }
  }

  $npmVersion = (& $npmPath --version | Out-String).Trim()
  if ($requiredNpmVersion -and $npmVersion -ne $requiredNpmVersion) {
    Write-Warning "项目建议使用 npm $requiredNpmVersion；当前检测到 npm $npmVersion。"
  }

  $viteCommand = Join-Path $sourceRoot 'node_modules\.bin\vite.cmd'
  $installedLockPath = Join-Path $sourceRoot 'node_modules\.package-lock.json'
  $needsInstall = !(Test-Path -LiteralPath $viteCommand -PathType Leaf) -or
    !(Test-Path -LiteralPath $installedLockPath -PathType Leaf)
  if (!$needsInstall) {
    $needsInstall = (Get-Item -LiteralPath $lockPath).LastWriteTimeUtc -gt
      (Get-Item -LiteralPath $installedLockPath).LastWriteTimeUtc
  }

  Push-Location $sourceRoot
  try {
    if ($needsInstall) {
      Write-Host '首次启动或依赖锁文件有更新，正在按 package-lock.json 安装依赖...'
      & $npmPath ci
      if ($LASTEXITCODE -ne 0) {
        throw "npm ci 失败，退出代码：$LASTEXITCODE"
      }
    } else {
      Write-Host '依赖已就绪，跳过安装。'
    }

    Write-Host "项目目录：$sourceRoot"
    Write-Host "Node.js：$nodeVersion；npm：$npmVersion"
    Write-Host '正在启动开发服务器。按 Ctrl+C 停止。'
    $devArguments = @('run', 'dev', '--', '--host', '127.0.0.1')
    if (!$NoBrowser) {
      $devArguments += @('--open', '/#/today')
    }
    & $npmPath @devArguments
    exit $LASTEXITCODE
  } finally {
    Pop-Location
  }
} catch {
  Write-Host "启动失败：$($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
