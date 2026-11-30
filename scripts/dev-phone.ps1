<#
.SYNOPSIS
  Builds the debug APK, installs it on the phone over adb and restarts the app.
  With no phone on adb, it shows a QR code for Developer options > Wireless debugging > Pair device with QR code
  (Android 11+, phone and computer on the same network); pairing is remembered, so later runs connect on their own.
.EXAMPLE
  .\scripts\dev-phone.ps1              # build, pair by QR when needed, install, open
  .\scripts\dev-phone.ps1 -Watch       # again on every saved change under android\app\src\main
  .\scripts\dev-phone.ps1 -Uninstall   # once, to replace a release install signed with another key (erases the app's data)
#>
param([string]$Serial, [switch]$Watch, [switch]$Uninstall)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$package = 'net.oxog.phonebox.deskpanel'
$apk = Join-Path $root 'android\app\build\outputs\apk\debug\app-debug.apk'
. (Join-Path $PSScriptRoot 'install-apk.ps1')

$sdk = $env:ANDROID_HOME, $env:ANDROID_SDK_ROOT, (Join-Path $env:LOCALAPPDATA 'Android\Sdk') | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
$adb = if ($sdk -and (Test-Path "$sdk\platform-tools\adb.exe")) { "$sdk\platform-tools\adb.exe" } else { (Get-Command adb -ErrorAction SilentlyContinue).Source }
if (-not $adb) { throw 'adb not found: install the Android SDK platform-tools or run winget install Google.PlatformTools' }
$env:ADB_MDNS_OPENSCREEN = '1'

function Get-Phones { @(& $adb devices | Select-Object -Skip 1 | Where-Object { $_ -match '\tdevice$' } | ForEach-Object { ($_ -split '\t')[0] }) }

function Find-MdnsService([string]$Type, [string]$Name) {
    & $adb mdns services 2>$null | ForEach-Object { if ($_ -match "^(\S+)\s+$([regex]::Escape($Type))\.?\s+(\S+)$" -and (-not $Name -or $Matches[1] -eq $Name)) { $Matches[2] } } | Select-Object -First 1
}

function Connect-ByQr {
    $name = 'phonebox-' + -join ((48..57) + (97..102) | Get-Random -Count 6 | ForEach-Object { [char]$_ })
    $password = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 10 | ForEach-Object { [char]$_ })
    [Console]::OutputEncoding = [Text.Encoding]::UTF8
    $env:PYTHONIOENCODING = 'utf-8'
    python -c "import qrcode,sys; q=qrcode.QRCode(border=2); q.add_data(sys.argv[1]); q.print_ascii(invert=True)" "WIFI:T:ADB;S:$name;P:$password;;"
    if ($LASTEXITCODE) { throw 'The QR code needs the qrcode package: pip install qrcode' }
    Write-Host 'Phone: Developer options > Wireless debugging > Pair device with QR code'
    $deadline = (Get-Date).AddMinutes(3)
    while (-not ($pairing = Find-MdnsService '_adb-tls-pairing._tcp' $name)) {
        if ((Get-Date) -gt $deadline) { throw 'No phone answered the QR code: check that both are on the same network' }
        Start-Sleep -Milliseconds 700
    }
    & $adb pair $pairing $password | Out-Host
    $hostAddress = $pairing.Split(':')[0]
    $deadline = (Get-Date).AddSeconds(30)
    while (-not (Get-Phones)) {
        if ((Get-Date) -gt $deadline) { throw 'Paired, but the phone did not connect' }
        $address = & $adb mdns services 2>$null | ForEach-Object { if ($_ -match "_adb-tls-connect\._tcp\.?\s+($([regex]::Escape($hostAddress)):\d+)$") { $Matches[1] } } | Select-Object -First 1
        if ($address) { & $adb connect $address | Out-Null }
        Start-Sleep -Seconds 1
    }
}

function Get-Phone {
    if ($Serial) { return $Serial }
    $phones = @(Get-Phones)
    if (-not $phones) { Connect-ByQr; $phones = @(Get-Phones) }
    if ($phones.Count -gt 1) { throw "More than one phone on adb ($($phones -join ', ')): pass -Serial" }
    $phones[0]
}

function Invoke-Build {
    Push-Location (Join-Path $root 'android')
    try { .\gradlew.bat assembleDebug --console=plain -q } finally { Pop-Location }
    if ($LASTEXITCODE) { throw 'Build failed' }
}

function Send-Apk([string]$Phone) {
    if ($Uninstall) { & $adb -s $Phone uninstall $package | Out-Host; $script:Uninstall = $false }
    Install-PhoneBoxApk -Adb $adb -ApkPath $apk -Serial $Phone | Out-Host
    & $adb -s $Phone shell am force-stop $package
    & $adb -s $Phone shell monkey -p $package -c android.intent.category.LAUNCHER 1 | Out-Null
}

$started = Get-Date
Write-Host '==> Build (in the background)'
$build = Start-Job -ScriptBlock { param($dir) Set-Location $dir; .\gradlew.bat assembleDebug --console=plain -q 2>&1; if ($LASTEXITCODE) { throw 'Build failed' } } -ArgumentList (Join-Path $root 'android')
try { $phone = Get-Phone } finally { $build | Wait-Job | Receive-Job | Out-Host }
if ($build.State -ne 'Completed') { throw 'Build failed' }
Write-Host "==> Install on $phone"
Send-Apk $phone
Write-Host ("==> Running ({0:n0} s)" -f ((Get-Date) - $started).TotalSeconds)
if (-not $Watch) { return }

$watcher = [IO.FileSystemWatcher]::new((Join-Path $root 'android\app\src\main'))
$watcher.IncludeSubdirectories = $true
Write-Host 'Watching android\app\src\main (Ctrl+C to stop)'
try {
    while ($true) {
        if ($watcher.WaitForChanged([IO.WatcherChangeTypes]::All, 1000).TimedOut) { continue }
        while (-not $watcher.WaitForChanged([IO.WatcherChangeTypes]::All, 800).TimedOut) {}
        $started = Get-Date
        try { Invoke-Build; Send-Apk (Get-Phone); Write-Host ("==> Running ({0:n0} s)" -f ((Get-Date) - $started).TotalSeconds) }
        catch { Write-Warning $_ }
    }
} finally { $watcher.Dispose() }
