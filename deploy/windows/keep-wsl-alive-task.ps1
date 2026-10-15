# Server PC (Windows host). Starts the Ubuntu WSL distro at Windows boot and keeps it running with no one logged in
# or SSH'd in, so systemd user services (board + server runner) stay up. Run in an ELEVATED PowerShell.
# Adjust $Distro / $LinuxUser to the values from `wsl -l -v` and `whoami` inside WSL.
$ErrorActionPreference = "Stop"
$Distro = "Ubuntu"
$LinuxUser = "iamnaym0ri"
$Action    = New-ScheduledTaskAction -Execute "wsl.exe" -Argument "-d $Distro -u $LinuxUser --exec /bin/sh -c `"exec sleep infinity`""
$Trigger   = New-ScheduledTaskTrigger -AtStartup
$Settings  = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -Hidden
# Runs as the Windows account that owns the WSL distro, whether or not it is logged on (stores the password).
$Cred = Get-Credential -Message "Windows account that owns the WSL distro"
Register-ScheduledTask -TaskName "rora-relay-keep-wsl" -Action $Action -Trigger $Trigger -Settings $Settings -User $Cred.UserName -Password $Cred.GetNetworkCredential().Password -RunLevel Limited -Force | Out-Null
Start-ScheduledTask -TaskName "rora-relay-keep-wsl"
Get-ScheduledTask -TaskName "rora-relay-keep-wsl" | Select-Object TaskName, State
