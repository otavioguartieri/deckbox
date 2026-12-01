<#
.SYNOPSIS
  Builds the debug APK, installs it on the phone over adb and restarts the app. The PC agent is built at the same time
  (into a folder of its own, so the running one keeps serving) and swapped in just before the install, so the editor's
  preview and widget catalog follow the same code as the phone. Three status lines follow the APK build (Gradle task by
  task), the agent and the phone (connect, install, open).
  With no phone on adb, it tries the last address that worked, then a paired phone announcing itself on the network,
  then shows a QR code for Developer options > Wireless debugging > Pair device with QR code (Android 11+).
.EXAMPLE
  .\scripts\dev-phone.ps1              # build APK and agent, connect, install, open
  .\scripts\dev-phone.ps1 -Watch       # again on every saved change under android\app\src\main
  .\scripts\dev-phone.ps1 -Address 192.168.0.5:41234   # the IP address & port shown under Wireless debugging, when the
                                                       # network hides the phone (remembered for the next runs)
  .\scripts\dev-phone.ps1 -SkipAgent   # only the phone
  .\scripts\dev-phone.ps1 -Uninstall   # once, to replace a release install signed with another key (erases the app's data)
#>
param([string]$Serial, [string]$Address, [switch]$Watch, [switch]$Uninstall, [switch]$SkipAgent)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$package = 'net.oxog.phonebox.deskpanel'
$apk = Join-Path $root 'android\app\build\outputs\apk\debug\app-debug.apk'
$taskCountFile = Join-Path $root 'android\app\build\dev-phone-tasks.txt' # tasks of the last build: the 100% of the next one
$addressFile = Join-Path $root 'android\app\build\dev-phone-address.txt' # the last -Address that connected
$agentDir = Join-Path $root 'agent\PhoneBox.Agent'
$agentBin = Join-Path $agentDir 'bin\Release\net10.0-windows10.0.19041.0'
$agentStage = Join-Path $agentDir 'bin\dev-phone' # built here while the running agent keeps its files
$dotnet = if (Get-Command dotnet -ErrorAction SilentlyContinue) { 'dotnet' } else { 'C:\Program Files\dotnet\dotnet.exe' }
. (Join-Path $PSScriptRoot 'install-apk.ps1')

$sdk = $env:ANDROID_HOME, $env:ANDROID_SDK_ROOT, (Join-Path $env:LOCALAPPDATA 'Android\Sdk') | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
$adb = if ($sdk -and (Test-Path "$sdk\platform-tools\adb.exe")) { "$sdk\platform-tools\adb.exe" } else { (Get-Command adb -ErrorAction SilentlyContinue).Source }
if (-not $adb) { throw 'adb not found: install the Android SDK platform-tools or run winget install Google.PlatformTools' }
$env:ADB_MDNS_OPENSCREEN = '1'
[Console]::OutputEncoding = [Text.Encoding]::UTF8

# ---------------------------------------------------------------- status lines (redrawn in place, no progress pane)
$esc = [char]27
$full = [string][char]0x2501; $tip = [string][char]0x2578; $rest = [string][char]0x2500; $dot = [string][char]0x25CF
$status = [ordered]@{ APK = @{ p = 0; text = 'starting Gradle' }; Agent = @{ p = 0; text = 'waiting' }; Phone = @{ p = 0; text = 'looking for it' } }
if ($SkipAgent) { $status.Remove('Agent') }
$script:drawn = 0

function Set-Status([string]$Line, [int]$Percent, [string]$Text) { $status[$Line].p = $Percent; $status[$Line].text = $Text; Show-Status }

function Show-Status {
    $cols = try { [Console]::WindowWidth } catch { 120 }
    $width = [Math]::Max(10, [Math]::Min(28, $cols - 60))
    $out = [Text.StringBuilder]::new()
    if ($script:drawn) { [void]$out.Append("$esc[$($script:drawn)A") }
    foreach ($name in $status.Keys) {
        $s = $status[$name]
        $filled = [int][Math]::Floor($width * $s.p / 100)
        $color = if ($s.p -ge 100) { '32' } elseif ($s.text -like 'failed*') { '31' } else { '36' }
        $bar = "$esc[${color}m" + ($full * $filled) + $(if ($filled -lt $width) { $tip + "$esc[90m" + ($rest * ($width - $filled - 1)) } else { '' }) + "$esc[0m"
        $mark = if ($s.p -ge 100) { "$esc[32m$dot$esc[0m" } else { "$esc[90m$dot$esc[0m" }
        $text = $s.text
        $room = $cols - $width - 22
        if ($text.Length -gt $room) { $text = $text.Substring(0, [Math]::Max(0, $room - 1)) + '...' }
        [void]$out.Append(("$esc[2K  $mark $esc[1m{0,-6}$esc[0m $bar {1,4}  $esc[90m{2}$esc[0m`n" -f $name, "$($s.p)%", $text))
    }
    [Console]::Write($out.ToString())
    $script:drawn = $status.Count
}

# anything printed under the status lines: they are drawn again below it
function Write-Out($lines) { $lines | Out-Host; $script:drawn = 0 }

# ---------------------------------------------------------------- APK build
function Start-Build {
    $script:tasksDone = 0
    $script:buildLog = [Collections.Generic.List[string]]::new()
    $script:tasksTotal = if (Test-Path $taskCountFile) { [int](Get-Content $taskCountFile) } else { 40 }
    $script:build = Start-Job -ArgumentList (Join-Path $root 'android') -ScriptBlock {
        param($dir)
        Set-Location $dir
        .\gradlew.bat assembleDebug --console=plain 2>&1
        if ($LASTEXITCODE) { throw 'Build failed' }
    }
}

# -Quiet: only reads the job and returns a short text (under the QR code nothing is redrawn)
function Update-Build([switch]$Quiet) {
    foreach ($line in @(Receive-Job $script:build -ErrorAction SilentlyContinue)) {
        $script:buildLog.Add("$line")
        if ("$line" -match '^> Task (\S+)') { $script:tasksDone++; $status.APK.text = $Matches[1] }
    }
    $done = $script:build.State -eq 'Completed'
    $status.APK.p = if ($done) { 100 } else { [Math]::Min(99, [int](100 * $script:tasksDone / [Math]::Max(1, $script:tasksTotal))) }
    if ($done) { $status.APK.text = "built ($($script:tasksDone) tasks)" }
    Update-Agent
    if ($Quiet) { return "APK $($status.APK.p)%" }
    Show-Status
}

function Wait-Build {
    while ($script:build.State -eq 'Running') { Update-Build; Start-Sleep -Milliseconds 250 }
    Update-Build
    $state = $script:build.State
    Remove-Job $script:build -Force
    if ($state -ne 'Completed') { Set-Status APK $status.APK.p 'failed'; Write-Out ($script:buildLog | Select-Object -Last 40); throw 'Build failed' }
    Set-Content $taskCountFile $script:tasksDone
}

# ---------------------------------------------------------------- PC agent
function Start-AgentBuild {
    $script:agentBuild = $null
    if ($SkipAgent) { return }
    $script:agentLog = [Collections.Generic.List[string]]::new()
    $script:agentStarted = Get-Date
    $script:agentBuild = Start-Job -ArgumentList $agentDir, $agentStage, $dotnet -ScriptBlock {
        param($dir, $out, $dotnet)
        Set-Location $dir
        # only the Windows target: the plain net10.0 one would write its deps.json (without NAudio) over it in the same folder
        & $dotnet build -c Release -f net10.0-windows10.0.19041.0 --nologo -v q "-p:OutDir=$out\" 2>&1
        if ($LASTEXITCODE) { throw 'Agent build failed' }
    }
}

function Update-Agent {
    if (-not $script:agentBuild) { return }
    foreach ($line in @(Receive-Job $script:agentBuild -ErrorAction SilentlyContinue)) { $script:agentLog.Add("$line") }
    if ($script:agentBuild.State -eq 'Running') {
        $seconds = ((Get-Date) - $script:agentStarted).TotalSeconds
        $status.Agent.p = [Math]::Min(90, [int]($seconds * 3)) # about 30 s
        $status.Agent.text = 'building ({0:n0} s)' -f $seconds
    } else { $status.Agent.p = 90; $status.Agent.text = 'built, swapped in after the APK' }
}

# the new agent takes over: the running one stops, the build replaces its files and starts
function Restart-Agent {
    if (-not $script:agentBuild) { return }
    while ($script:agentBuild.State -eq 'Running') { Update-Build; Start-Sleep -Milliseconds 250 }
    Update-Agent
    $state = $script:agentBuild.State
    Remove-Job $script:agentBuild -Force
    $script:agentBuild = $null
    if ($state -ne 'Completed') { Set-Status Agent $status.Agent.p 'failed'; Write-Out ($script:agentLog | Select-Object -Last 40); throw 'Agent build failed' }
    Set-Status Agent 95 'restarting'
    Get-Process PhoneBoxAgent -ErrorAction SilentlyContinue | ForEach-Object { $_ | Stop-Process -Force; $_.WaitForExit(10000) | Out-Null }
    Copy-Item (Join-Path $agentStage '*') $agentBin -Recurse -Force
    # created by WMI, not as a child of this console: closing the terminal (or a tool that ends its process tree) leaves it running
    $exe = Join-Path $agentBin 'PhoneBoxAgent.exe'
    $null = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = "`"$exe`""; CurrentDirectory = $agentBin }
    $deadline = (Get-Date).AddSeconds(15)
    while (-not (Get-Process PhoneBoxAgent -ErrorAction SilentlyContinue)) {
        if ((Get-Date) -gt $deadline) { Set-Status Agent 95 'failed to start'; throw "The agent did not start: run $exe" }
        Start-Sleep -Milliseconds 300
    }
    Set-Status Agent 100 'running'
}

# ---------------------------------------------------------------- phone
function Get-Phones { @(& $adb devices | Select-Object -Skip 1 | Where-Object { $_ -match '\tdevice$' } | ForEach-Object { ($_ -split '\t')[0] }) }

function Find-MdnsService([string]$Type, [string]$Name) {
    & $adb mdns services 2>$null | ForEach-Object { if ($_ -match "^(\S+)\s+$([regex]::Escape($Type))\.?\s+(\S+)$" -and (-not $Name -or $Matches[1] -eq $Name)) { $Matches[2] } } | Select-Object -First 1
}

function Connect-ByQr {
    $name = 'phonebox-' + -join ((48..57) + (97..102) | Get-Random -Count 6 | ForEach-Object { [char]$_ })
    $password = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 10 | ForEach-Object { [char]$_ })
    $env:PYTHONIOENCODING = 'utf-8'
    python -c "import qrcode,sys; q=qrcode.QRCode(border=2); q.add_data(sys.argv[1]); q.print_ascii(invert=True)" "WIFI:T:ADB;S:$name;P:$password;;" | Out-Host
    if ($LASTEXITCODE) { throw 'The QR code needs the qrcode package: pip install qrcode' }
    Write-Host 'Phone: Developer options > Wireless debugging > Pair device with QR code'
    $deadline = (Get-Date).AddMinutes(3)
    while (-not ($pairing = Find-MdnsService '_adb-tls-pairing._tcp' $name)) {
        if ((Get-Date) -gt $deadline) { throw 'No phone answered the QR code: check that both are on the same network' }
        Write-Host ("`rwaiting for the QR code: {0:n0} s left - {1}      " -f ($deadline - (Get-Date)).TotalSeconds, (Update-Build -Quiet)) -NoNewline
        Start-Sleep -Milliseconds 700
    }
    Write-Host
    $script:drawn = 0
    Set-Status Phone 20 'pairing'
    Write-Out (& $adb pair $pairing $password)
    $hostAddress = $pairing.Split(':')[0]
    $deadline = (Get-Date).AddSeconds(30)
    while (-not (Get-Phones)) {
        if ((Get-Date) -gt $deadline) { throw 'Paired, but the phone did not connect' }
        Set-Status Phone 25 'connecting'
        $found = & $adb mdns services 2>$null | ForEach-Object { if ($_ -match "_adb-tls-connect\._tcp\.?\s+($([regex]::Escape($hostAddress)):\d+)$") { $Matches[1] } } | Select-Object -First 1
        if ($found) { & $adb connect $found | Out-Null }
        Update-Build
        Start-Sleep -Seconds 1
    }
}

# Where mDNS does not get through (a Public network on Windows, the phone's Wi-Fi on another subnet): the address shown
# on the phone's Wireless debugging screen, given now or the one that worked last time.
function Connect-Address {
    $target = if ($Address) { $Address } elseif (Test-Path $addressFile) { (Get-Content $addressFile -Raw).Trim() }
    if (-not $target) { return }
    Set-Status Phone 8 "connecting to $target"
    $answer = "$(& $adb connect $target 2>&1)"
    if (Get-Phones) { Set-Content $addressFile $target; return }
    if ($Address) { throw "Could not connect to $Address ($answer): check the IP address & port under Wireless debugging" }
}

# A phone paired before announces itself on the network while Wireless debugging is on: connect to it, no QR code.
function Connect-Paired {
    $deadline = (Get-Date).AddSeconds(15)
    while ((Get-Date) -lt $deadline -and -not (Get-Phones)) {
        $status.Phone.p = 8; $status.Phone.text = 'looking for a paired phone ({0:n0} s)' -f ($deadline - (Get-Date)).TotalSeconds
        & $adb mdns services 2>$null | ForEach-Object { if ($_ -match '_adb-tls-connect\._tcp\.?\s+(\S+)$') { & $adb connect $Matches[1] | Out-Null } }
        Update-Build
        Start-Sleep -Seconds 1
    }
}

function Get-PhoneName([string]$Phone) { $Phone -replace '\._adb-tls-connect\._tcp$', '' -replace '-[A-Za-z0-9]{6}$', '' }

function Get-Phone {
    if ($Serial) { return $Serial }
    Set-Status Phone 5 'looking for the phone on adb'
    $phones = @(Get-Phones)
    if (-not $phones) { Connect-Address; $phones = @(Get-Phones) }
    if (-not $phones) { Connect-Paired; $phones = @(Get-Phones) }
    if (-not $phones) { Connect-ByQr; $phones = @(Get-Phones) }
    if ($phones.Count -gt 1) { throw "More than one phone on adb ($($phones -join ', ')): pass -Serial" }
    $phones[0]
}

function Send-Apk([string]$Phone) {
    if ($Uninstall) { Set-Status Phone 40 'removing the old app'; Write-Out (& $adb -s $Phone uninstall $package); $script:Uninstall = $false }
    Set-Status Phone 60 'installing'
    $null = Install-PhoneBoxApk -Adb $adb -ApkPath $apk -Serial $Phone
    Set-Status Phone 90 'opening the app'
    # monkey reports on stderr, which Windows PowerShell turns into an error under Stop
    $ErrorActionPreference = 'Continue'
    & $adb -s $Phone shell am force-stop $package 2>&1 | Out-Null
    & $adb -s $Phone shell monkey -p $package -c android.intent.category.LAUNCHER 1 2>&1 | Out-Null
    $ErrorActionPreference = 'Stop'
    Set-Status Phone 100 "running on $(Get-PhoneName $Phone)"
}

function Deploy {
    $started = Get-Date
    $script:drawn = 0
    foreach ($s in $status.Values) { $s.p = 0 }
    $status.APK.text = 'starting Gradle'
    if ($status.Contains('Agent')) { $status.Agent.text = 'waiting' }
    Start-Build
    Start-AgentBuild
    try {
        $phone = Get-Phone
        $status.Phone.p = 30; $status.Phone.text = "found $(Get-PhoneName $phone), waiting for the build"
        Wait-Build
        Restart-Agent
        Send-Apk $phone
    } catch {
        foreach ($s in $status.Values) { if ($s.p -lt 100 -and $s.text -notlike 'failed*') { $s.text = 'stopped' } }
        Show-Status
        throw
    } finally {
        foreach ($job in $script:build, $script:agentBuild) { if ($job -and (Get-Job -Id $job.Id -ErrorAction SilentlyContinue)) { Stop-Job $job; Remove-Job $job -Force } }
    }
    Write-Host ("$esc[32m  done$esc[0m in {0:n0} s" -f ((Get-Date) - $started).TotalSeconds)
}

Deploy
if (-not $Watch) { return }

$watcher = [IO.FileSystemWatcher]::new((Join-Path $root 'android\app\src\main'))
$watcher.IncludeSubdirectories = $true
Write-Host 'Watching android\app\src\main (Ctrl+C to stop)'
try {
    while ($true) {
        if ($watcher.WaitForChanged([IO.WatcherChangeTypes]::All, 1000).TimedOut) { continue }
        while (-not $watcher.WaitForChanged([IO.WatcherChangeTypes]::All, 800).TimedOut) {}
        try { Deploy } catch { Write-Warning $_ }
    }
} finally { $watcher.Dispose() }
