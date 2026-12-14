# Windows PowerShell 5.1 / PowerShell 7. No administrator rights required.
[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Invoke-Checked {
    param([string]$Executable, [string[]]$Arguments)
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Command failed (exit $LASTEXITCODE). Setup stopped." }
}

function Find-Python313 {
    foreach ($candidate in @(
        @{ Name = 'py.exe'; Prefix = @('-3.13') },
        @{ Name = 'python.exe'; Prefix = @() }
    )) {
        $command = Get-Command $candidate.Name -ErrorAction SilentlyContinue
        if ($null -eq $command) { continue }
        $prefix = $candidate.Prefix
        try { $version = & $command.Source @prefix -c 'import sys; print(str(sys.version_info.major)+chr(46)+str(sys.version_info.minor))' 2>$null }
        catch { continue }
        if ($LASTEXITCODE -eq 0 -and "$version".Trim() -eq '3.13') {
            return @{ Executable = $command.Source; Prefix = $prefix }
        }
    }
    throw 'Python 3.13.x was not found. Install Python 3.13 for Windows, then reopen PowerShell.'
}

function Copy-EnvironmentIfMissing {
    param([string]$Directory)
    $destination = Join-Path $Directory '.env'
    if (Test-Path -LiteralPath $destination) {
        if (-not (Test-Path -LiteralPath $destination -PathType Leaf)) {
            throw 'An .env path exists but is not a file. Resolve it before setup.'
        }
        Write-Host "Keeping existing $([IO.Path]::GetFileName($Directory))/.env"
        return
    }
    # File.Copy(overwrite:false) also protects against a concurrent setup creating .env.
    try { [IO.File]::Copy((Join-Path $Directory '.env.example'), $destination, $false) }
    catch [IO.IOException] {
        if (-not (Test-Path -LiteralPath $destination -PathType Leaf)) { throw }
        Write-Host 'An .env file was created concurrently; keeping it.'
    }
}

try {
    if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) {
        throw 'This script supports Windows. Use the component READMEs on other systems.'
    }
    $projectRoot = $PSScriptRoot
    $backendDirectory = Join-Path $projectRoot 'backend'
    $frontendDirectory = Join-Path $projectRoot 'frontend'
    foreach ($relative in @('backend/requirements-dev.txt', 'backend/.env.example', 'frontend/package-lock.json', 'frontend/.env.example')) {
        if (-not (Test-Path -LiteralPath (Join-Path $projectRoot $relative) -PathType Leaf)) {
            throw "Missing project file: $relative. Run this script from a complete checkout."
        }
    }
    $nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
    $npmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if ($null -eq $nodeCommand -or $null -eq $npmCommand) {
        throw 'Node.js 24.x with npm was not found. Install it and reopen PowerShell.'
    }
    $nodeVersion = & $nodeCommand.Source --version
    if ($LASTEXITCODE -ne 0 -or "$nodeVersion" -notmatch '^v24\.') {
        throw 'Node.js 24.x is required for this Windows setup.'
    }
    $python = Find-Python313
    Write-Host 'Python 3.13 and Node.js 24 verified.'

    $venvDirectory = Join-Path $backendDirectory '.venv'
    $venvPython = Join-Path $venvDirectory 'Scripts/python.exe'
    if (Test-Path -LiteralPath $venvDirectory) {
        if (-not (Test-Path -LiteralPath $venvPython -PathType Leaf)) {
            throw 'backend/.venv exists but is incomplete. Review or rename it manually, then rerun setup.'
        }
        $venvVersion = & $venvPython -c 'import sys; print(str(sys.version_info.major)+chr(46)+str(sys.version_info.minor))'
        if ($LASTEXITCODE -ne 0 -or "$venvVersion".Trim() -ne '3.13') {
            throw 'Existing backend/.venv is not Python 3.13. Review or rename it manually; setup will not overwrite it.'
        }
        Write-Host 'Keeping existing Python 3.13 virtual environment.'
    }
    else {
        $creationArguments = @($python.Prefix) + @('-X', 'utf8', '-m', 'venv', $venvDirectory)
        Invoke-Checked -Executable $python.Executable -Arguments $creationArguments
    }
    Copy-EnvironmentIfMissing -Directory $backendDirectory
    Copy-EnvironmentIfMissing -Directory $frontendDirectory

    Write-Host 'Installing backend dependencies from the hashed development lockfile...'
    Invoke-Checked -Executable $venvPython -Arguments @('-X', 'utf8', '-m', 'pip', 'install', '--disable-pip-version-check', '--index-url', 'https://pypi.org/simple', '--require-hashes', '-r', (Join-Path $backendDirectory 'requirements-dev.txt'))
    Write-Host 'Installing frontend dependencies from package-lock.json...'
    Push-Location -LiteralPath $frontendDirectory
    try { Invoke-Checked -Executable $npmCommand.Source -Arguments @('ci', '--no-audit', '--no-fund') }
    finally { Pop-Location }
    Write-Host ''
    Write-Host 'Setup complete. Fill only the Publishable Key in backend/.env and frontend/.env.'
    Write-Host 'Then run: powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\start.ps1'
    Write-Host 'No database migration, Supabase MCP, PostgreSQL server or Service Role Key is needed.'
}
catch {
    Write-Error -Message $_.Exception.Message -ErrorAction Continue
    exit 1
}
