@echo off
rem Build the APK and the PC agent, install on the phone: the same parameters as scripts\dev-phone.ps1
rem   build                        build -Address 192.168.11.59:36385
rem   build -Watch                 build -SkipAgent
powershell -NoProfile -File "%~dp0scripts\dev-phone.ps1" %*
