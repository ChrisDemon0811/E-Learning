# Opens two interactive server terminals. The scripts never run migrations.
[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Read-PublishableKey {
    param([string]$FilePath, [string]$VariableName)
    if (-not (Test-Path -LiteralPath $FilePath -PathType Leaf)) {
        throw 'Missing .env file. Run setup.ps1 and fill the Publishable Key first.'
    }
    $pattern = '^\s*' + [regex]::Escape($VariableName) + '\s*=\s*(.*?)\s*$'
    $keyValue = $null
    foreach ($line in [IO.File]::ReadAllLines($FilePath)) {
        if ($line -match $pattern) { $keyValue = $Matches[1].Trim().Trim('"').Trim("'") }
    }
    if ($null -eq $keyValue -or $keyValue -notmatch '^sb_publishable_[A-Za-z0-9_-]+$' -or
        $keyValue -match '(?i)replace_with|placeholder|your_key') {
        throw "Fill $VariableName with the project's Publishable Key. Its value is never printed."
    }
    return $keyValue
}

function Quote-Literal {
    param([string]$Value)
    return "'" + $Value.Replace("'", "''") + "'"
}

function Open-ServerTerminal {
    param([string]$ShellPath, [string]$Directory, [string]$Command)
    $script = "Set-Location -LiteralPath $(Quote-Literal $Directory)`r`n$Command`r`n"
    $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($script))
    # EncodedCommand preserves Vietnamese/spaces/apostrophes without command interpolation.
    return Start-Process -FilePath $ShellPath -ArgumentList @('-NoLogo', '-NoProfile', '-NoExit', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', $encoded) -WindowStyle Normal -PassThru
}

try {
    if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { throw 'start.ps1 supports Windows.' }
    $backendDirectory = Join-Path $PSScriptRoot 'backend'
    $frontendDirectory = Join-Path $PSScriptRoot 'frontend'
    $venvPython = Join-Path $backendDirectory '.venv/Scripts/python.exe'
    if (-not (Test-Path -LiteralPath $venvPython -PathType Leaf) -or
        -not (Test-Path -LiteralPath (Join-Path $frontendDirectory 'node_modules/.bin/vite.cmd') -PathType Leaf)) {
        throw 'Dependencies are missing. Run setup.ps1 first.'
    }
    $backendKey = Read-PublishableKey -FilePath (Join-Path $backendDirectory '.env') -VariableName 'SUPABASE_PUBLISHABLE_KEY'
    $frontendKey = Read-PublishableKey -FilePath (Join-Path $frontendDirectory '.env') -VariableName 'VITE_SUPABASE_PUBLISHABLE_KEY'
    if (-not [string]::Equals($backendKey, $frontendKey, [StringComparison]::Ordinal)) {
        throw 'Backend and frontend Publishable Keys differ. Use the same project key in both .env files.'
    }
    foreach ($port in @(8000, 5173)) {
        $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $port)
        try { $listener.Start() }
        catch { throw "Port $port is busy. Stop the intended old server manually; this script never terminates other processes." }
        finally { $listener.Stop() }
    }
    $shellPath = Join-Path $PSHOME 'powershell.exe'
    if (-not (Test-Path -LiteralPath $shellPath)) { $shellPath = Join-Path $PSHOME 'pwsh.exe' }
    if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) { throw 'npm.cmd is not on PATH. Install Node.js 24 and reopen PowerShell.' }
    $nodeVersion = & node.exe --version
    if ($LASTEXITCODE -ne 0 -or "$nodeVersion" -notmatch '^v24\.') { throw 'Node.js 24.x is required.' }
    & $venvPython -c 'import sys, fastapi, uvicorn; sys.exit(0 if sys.version_info[:2] == (3, 13) else 1)'
    if ($LASTEXITCODE -ne 0) { throw 'Backend dependencies/Python version are invalid. Run setup.ps1.' }
    $backendTerminal = Open-ServerTerminal -ShellPath $shellPath -Directory $backendDirectory -Command "& $(Quote-Literal $venvPython) -X utf8 -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log"
    $frontendTerminal = Open-ServerTerminal -ShellPath $shellPath -Directory $frontendDirectory -Command '& npm.cmd run dev'
    Write-Host 'Opened FastAPI and Vite in separate terminals.'
    Write-Host "Terminal PIDs: backend=$($backendTerminal.Id), frontend=$($frontendTerminal.Id)"
    Write-Host 'Website: http://127.0.0.1:5173'
    Write-Host 'API docs: http://127.0.0.1:8000/docs'
    Write-Host 'Use Ctrl+C in EACH server terminal to stop. Startup status is shown in those terminals.'
}
catch {
    Write-Error -Message $_.Exception.Message -ErrorAction Continue
    exit 1
}
