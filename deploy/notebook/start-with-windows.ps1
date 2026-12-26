# Cria a tarefa que liga o Ubuntu (WSL) com o Windows, antes de alguem entrar na conta, e o mantem ligado.
# Sem ela o Windows desliga o Ubuntu em menos de um minuto sem uso, e o app para junto.
# Rode uma vez, num PowerShell aberto como administrador. Para desfazer: Unregister-ScheduledTask -TaskName 'SecondBrain'
#Requires -RunAsAdministrator
param([string]$Distro = 'Ubuntu-22.04')
$ErrorActionPreference = 'Stop'

$action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\wsl.exe" -Argument "-d $Distro --exec sleep infinity"
# S4U: roda sem ninguem na conta e sem guardar a senha do Windows
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType S4U -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
    -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)

Register-ScheduledTask -TaskName 'SecondBrain' -Description 'Mantem ligado o Ubuntu (WSL) que roda o SecondBrain.' `
    -Action $action -Trigger (New-ScheduledTaskTrigger -AtStartup) -Principal $principal -Settings $settings -Force | Out-Null
Start-ScheduledTask -TaskName 'SecondBrain'
Start-Sleep -Seconds 5
"Tarefa SecondBrain: $((Get-ScheduledTask -TaskName 'SecondBrain').State)"
