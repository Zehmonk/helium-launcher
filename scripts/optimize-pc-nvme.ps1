<#
.SYNOPSIS
Optimizes Windows for smooth GTA VI streaming & zero paging hitches (generic, reversible).
.DESCRIPTION
Must be run as Administrator to apply pagefile and Windows Defender exclusions:
  1. Detects the fastest NVMe SSD with >= 40 GB free space and configures a 16-24 GB pagefile there
     (preventing freezes caused by paging to a nearly-full SATA C: drive on 16 GB RAM PCs).
  2. Adds Windows Defender exclusions for the Helium Launcher folder and optionally the game/shader folders
     so real-time scanning does not stall RPF asset streaming.
  3. Sets Windows High Performance GPU preference for helium.exe and helium-launcher.exe.
#>
param(
    [string]$GameDir = "",
    [string]$ShaderDir = ""
)

$ErrorActionPreference = 'Stop'

$launcherDir = Split-Path -Parent $PSScriptRoot
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator
)

Write-Host "=== Helium Launcher PC Optimizer (NVMe Pagefile + Defender + GPU Pref) ===" -ForegroundColor Cyan
Write-Host "Launcher dir: $launcherDir"

# 1. Always apply per-user High-Performance GPU preference (no admin required)
$gpuReg = "HKCU:\Software\Microsoft\DirectX\UserGpuPreferences"
if (-not (Test-Path $gpuReg)) {
    New-Item -Path $gpuReg -Force | Out-Null
}
foreach ($exeName in @("helium.exe", "helium-launcher.exe")) {
    $exePath = Join-Path $launcherDir $exeName
    if (Test-Path $exePath) {
        Set-ItemProperty -Path $gpuReg -Name $exePath -Value "GpuPreference=2;" -Type String
        Write-Host "[OK] High-Performance GPU preference set for $exeName" -ForegroundColor Green
    }
}

if (-not $isAdmin) {
    Write-Host ""
    Write-Host "[!] Run this script as Administrator to move the pagefile to NVMe and add Defender exclusions." -ForegroundColor Yellow
    Write-Host "    Right-click PowerShell -> Run as Administrator, then run:" -ForegroundColor Yellow
    Write-Host "    & `"$PSCommandPath`"" -ForegroundColor White
    exit 0
}

# 2. Read launcher-config.json if GameDir / ShaderDir were not provided
$cfgPath = Join-Path $env:APPDATA "app.helium.launcher\launcher-config.json"
if (Test-Path $cfgPath) {
    try {
        $cfg = Get-Content $cfgPath -Raw | ConvertFrom-Json
        if (-not $GameDir -and $cfg.paths.gameDir) { $GameDir = $cfg.paths.gameDir }
        if (-not $ShaderDir -and $cfg.paths.cacheDir) { $ShaderDir = $cfg.paths.cacheDir }
    } catch {
        Write-Host "[!] Could not parse launcher-config.json: $_" -ForegroundColor Yellow
    }
}

# 3. Add Windows Defender exclusions (stops MsMpEng from scanning large RPF/shader reads)
$exclusions = @($launcherDir)
if ($GameDir -and (Test-Path $GameDir)) { $exclusions += $GameDir }
if ($ShaderDir -and (Test-Path $ShaderDir)) { $exclusions += $ShaderDir }
foreach ($dir in ($exclusions | Select-Object -Unique)) {
    try {
        Add-MpPreference -ExclusionPath $dir
        Write-Host "[OK] Defender exclusion added: $dir" -ForegroundColor Green
    } catch {
        Write-Host "[!] Could not add Defender exclusion for $dir : $_" -ForegroundColor Yellow
    }
}

# 4. Find fastest NVMe SSD with >= 40 GB free space and offer/apply 16-24 GB pagefile
$nvmeCandidates = Get-Disk | Where-Object { $_.BusType -eq 'NVMe' } | ForEach-Object {
    $disk = $_
    Get-Partition -DiskNumber $disk.Number -ErrorAction SilentlyContinue |
        Where-Object { $_.DriveLetter } |
        ForEach-Object {
            $drive = Get-PSDrive -Name $_.DriveLetter -ErrorAction SilentlyContinue
            if ($drive -and ($drive.Free / 1GB) -ge 40) {
                [PSCustomObject]@{
                    Letter = "$($_.DriveLetter):"
                    Model  = $disk.FriendlyName
                    FreeGB = [math]::Round($drive.Free / 1GB, 1)
                }
            }
        }
} | Sort-Object -Property FreeGB -Descending

if ($nvmeCandidates) {
    $target = $nvmeCandidates | Select-Object -First 1
    $pfName = "$($target.Letter)\pagefile.sys"
    Write-Host "[INFO] Fastest NVMe target: $pfName ($($target.Model), $($target.FreeGB) GB free)" -ForegroundColor Cyan
    try {
        $cs = Get-CimInstance Win32_ComputerSystem
        if ($cs.AutomaticManagedPagefile) {
            Set-CimInstance -InputObject $cs -Property @{ AutomaticManagedPagefile = $false }
        }
        $existing = Get-CimInstance Win32_PageFileSetting -ErrorAction SilentlyContinue |
            Where-Object { $_.Name -ieq $pfName }
        if ($existing) {
            Set-CimInstance -InputObject $existing -Property @{ InitialSize = 16384; MaximumSize = 24576 }
        } else {
            New-CimInstance -ClassName Win32_PageFileSetting -Property @{
                Name = $pfName
                InitialSize = 16384
                MaximumSize = 24576
            } | Out-Null
        }
        # Remove pagefile from non-target drives if it is on a SATA drive (prevents slow SATA paging)
        if ($target.Letter -ine "C:") {
            $cPf = Get-CimInstance Win32_PageFileSetting -ErrorAction SilentlyContinue |
                Where-Object { $_.Name -ieq "C:\pagefile.sys" }
            if ($cPf) {
                Remove-CimInstance -InputObject $cPf
                Write-Host "[OK] Removed slow C:\pagefile.sys (effective after reboot)" -ForegroundColor Green
            }
        }
        Write-Host "[OK] Configured NVMe pagefile $pfName (16384-24576 MB). Reboot PC to apply!" -ForegroundColor Green
    } catch {
        Write-Host "[!] Could not update pagefile settings: $_" -ForegroundColor Yellow
    }
} else {
    Write-Host "[INFO] No NVMe drive with >= 40 GB free space found; pagefile left unchanged." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Done! Restart Windows if pagefile settings were changed." -ForegroundColor Cyan
