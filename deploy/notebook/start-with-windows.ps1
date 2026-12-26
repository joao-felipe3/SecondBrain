# Prepara o Windows para ser o servidor: liga o app na partida, antes de alguem entrar na conta, nao dorme na tomada e
# mantem o relogio certo.
# Rode uma vez, num PowerShell aberto como administrador. Pode repetir. Guia em Project/DEPLOY.md.
#Requires -RunAsAdministrator
param([string]$Distro = 'Ubuntu-22.04')
$ErrorActionPreference = 'Stop'

# Nem com a tampa fechada
powercfg /change standby-timeout-ac 0
powercfg /change hibernate-timeout-ac 0
powercfg /setacvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0
powercfg /setactive SCHEME_CURRENT
# Com a inicializacao rapida, "Desligar" so hiberna o Windows, e ligar de novo pode nao disparar a tarefa abaixo
Set-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Power' -Name HiberbootEnabled -Value 0 -Type DWord

# O Windows desliga o Ubuntu (WSL) em menos de um minuto sem uso, e o app para junto: esta tarefa o mantem ligado.
# Para desfazer: Unregister-ScheduledTask -TaskName 'SecondBrain'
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

# O servico que acerta o relogio pela internet so liga sozinho em computador de empresa. Aqui, passa a ligar com a rede:
# sem ele, a hora se afasta da certa, e os lembretes vao junto
sc.exe triggerinfo w32time start/networkon stop/networkoff | Out-Null
Start-Service -Name w32time
Start-Sleep -Seconds 5
w32tm /resync | Out-Null
if ($LASTEXITCODE) { 'Relogio: sem resposta da internet agora. O Windows tenta de novo sozinho.' } else { 'Relogio: certo' }
