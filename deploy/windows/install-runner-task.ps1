# rora-relay runner on native Windows (the laptop). Run in PowerShell as YOUR user (not elevated is fine).
# Creates a Scheduled Task that starts the runner at logon, restarts it on failure, and runs hidden.
# Remove with:  Unregister-ScheduledTask -TaskName "rora-relay-runner" -Confirm:$false
$ErrorActionPreference = "Stop"
$Node   = (Get-Command node).Source                     # must be >= 22.13
$Relay  = Join-Path $HOME "rora-relay"
$Config = Join-Path $HOME ".config\rora-relay\config.json"
$Log    = Join-Path $HOME ".local\state\rora-relay\runner.log"
New-Item -ItemType Directory -Force -Path (Split-Path $Log) | Out-Null
# cmd /c is only used to redirect output to a log file.
$Action   = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c `"`"$Node`" `"$Relay\src\runner.js`" --config `"$Config`" >> `"$Log`" 2>&1`"" -WorkingDirectory $Relay
# RestartCount only covers launch failures, not a runner that exits, so re-fire every minute (IgnoreNew skips it while running).
# A logon trigger's repetition only begins at the next logon; the Once trigger covers the current session.
$Every    = (New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 1)).Repetition
$Trigger  = @((New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME), (New-ScheduledTaskTrigger -Once -At (Get-Date)))
foreach ($t in $Trigger) { $t.Repetition = $Every }
$Settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -Hidden
$Principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName "rora-relay-runner" -Action $Action -Trigger $Trigger -Settings $Settings -Principal $Principal -Force | Out-Null
Start-ScheduledTask -TaskName "rora-relay-runner"
Start-Sleep 5
Get-ScheduledTask -TaskName "rora-relay-runner" | Select-Object TaskName, State
Get-Content $Log -Tail 5
