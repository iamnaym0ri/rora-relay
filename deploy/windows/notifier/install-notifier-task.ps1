# rora-relay owner notifier on the Windows laptop. Run in PowerShell as YOUR user (not elevated).
# Creates a Scheduled Task that starts the notifier at logon (interactive, so it can ring and show its window), re-fires
# every minute if it ever exits (IgnoreNew skips it while running), and runs with no console window.
# It uses this laptop's existing relay config and credential; no new secret is created or copied.
# Remove with:  Unregister-ScheduledTask -TaskName "rora-relay-notifier" -Confirm:$false
$ErrorActionPreference = "Stop"
$Script = Join-Path $HOME "rora-relay\deploy\windows\notifier\rora-relay-notifier.ps1"
if (-not (Test-Path $Script)) { throw "missing $Script (update the relay checkout first)" }
$Ps = Join-Path $env:WINDIR "System32\WindowsPowerShell\v1.0\powershell.exe"
$Action   = New-ScheduledTaskAction -Execute $Ps -Argument "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$Script`"" -WorkingDirectory (Split-Path $Script)
$Every    = (New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 1)).Repetition
$Trigger  = @((New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME), (New-ScheduledTaskTrigger -Once -At (Get-Date)))
foreach ($t in $Trigger) { $t.Repetition = $Every }
$Settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -StartWhenAvailable
$Principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName "rora-relay-notifier" -Action $Action -Trigger $Trigger -Settings $Settings -Principal $Principal -Force | Out-Null
Start-ScheduledTask -TaskName "rora-relay-notifier"
Start-Sleep 5
Get-ScheduledTask -TaskName "rora-relay-notifier" | Select-Object TaskName, State
Get-Content (Join-Path $env:LOCALAPPDATA "rora-relay-notifier\notifier.log") -Tail 3
