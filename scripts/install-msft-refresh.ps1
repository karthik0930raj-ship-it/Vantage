$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
$action=New-ScheduledTaskAction -Execute (Get-Command node.exe).Source -Argument 'server.js --refresh-msft' -WorkingDirectory $root
$trigger=New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Hours 1)
$settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 15)
Register-ScheduledTask -TaskName 'VANTAGE Microsoft OpenBB' -Action $action -Trigger $trigger -Settings $settings -Description 'Update the local Microsoft public market snapshot hourly while signed in.' -Force
