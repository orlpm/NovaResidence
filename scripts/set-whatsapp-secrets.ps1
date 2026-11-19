<#
.SYNOPSIS
  Guarda en user-secrets los datos de Meta para probar WhatsApp en local.

.DESCRIPTION
  Pide cada valor con entrada oculta y lo guarda en el almacén local del API.
  No escribe nada en el repositorio ni lo imprime completo.

  Ten abiertas estas dos pantallas de Meta for Developers:
    1. Configuración de la app > Básica: Clave secreta de la app.
       No uses el Identificador de la app.
    2. Casos de uso > Paso 1. Pruébalo:
       Phone Number ID (debajo del número +1 555) y el token,
       después de pulsar Generar token.
       No uses el número +1 555 ni el Identificador de la cuenta de mensajes.
    3. El celular es el tuyo, el que recibe la prueba. No es el +1 555.

  El token temporal caduca en unas horas. Cuando caduque, vuelve a correr este script.

.EXAMPLE
  ./scripts/set-whatsapp-secrets.ps1
#>
param(
    [string]$ApiProject = 'src/Backend/NovaResidence.Api/NovaResidence.Api.csproj'
)

$ErrorActionPreference = 'Stop'

function Read-HiddenValue([string]$Prompt) {
    $secure = Read-Host -Prompt $Prompt -AsSecureString
    return [System.Net.NetworkCredential]::new('', $secure).Password.Trim()
}

function Test-GraphId([string]$Value) {
    return $Value -match '^[0-9]{1,32}$'
}

function Convert-ToE164([string]$Value) {
    $digits = -join ($Value.ToCharArray() | Where-Object { [char]::IsDigit($_) })
    if ($digits.Length -eq 10) {
        $digits = "52$digits"
    }
    if ($digits.StartsWith('1555')) {
        throw 'Ese es el número de prueba de Meta (+1 555), el que envía. Escribe tu celular, 10 dígitos.'
    }
    if ($digits.Length -lt 11 -or $digits.Length -gt 15) {
        throw 'El celular debe tener 10 dígitos de México o el número completo con clave de país.'
    }
    return $digits
}

Write-Host @'

Antes de empezar, copia estos cuatro datos desde Meta. No los pegues en el chat.

  Clave secreta       Configuración de la app > Básica > Clave secreta de la app
  Phone number ID     Paso 1. Pruébalo, debajo del +1 555
  Token               el mismo paso, botón azul Generar token
  Celular             el tuyo. No pongas el +1 555 ni el identificador de la cuenta

'@

$appSecret = Read-HiddenValue 'Clave secreta de la app (no se mostrará)'
if ($appSecret.Length -lt 16 -or $appSecret.Contains(' ')) {
    throw 'La clave secreta no es válida.'
}

$phoneNumberId = -join ((Read-HiddenValue 'Phone Number ID de Paso 1, solo dígitos (no se mostrará)').ToCharArray() | Where-Object { [char]::IsDigit($_) })
if (-not (Test-GraphId $phoneNumberId)) {
    throw 'El Phone number ID debe ser numérico, como aparece en el panel de Meta.'
}

$accessToken = Read-HiddenValue 'Token temporal de acceso (no se mostrará)'
if ($accessToken.StartsWith('Bearer ')) {
    $accessToken = $accessToken.Substring(7).Trim()
}
if ($accessToken.Length -lt 20 -or $accessToken.Contains(' ')) {
    throw 'El token no es válido. Cópialo completo desde el panel, sin la palabra Bearer.'
}

$recipientRaw = Read-HiddenValue 'Tu celular, 10 dígitos. No el +1 555 (no se mostrará)'
$recipient = Convert-ToE164 $recipientRaw

$enableReal = Read-Host 'Escribe SI para llamar a Meta. Enter deja el envío real apagado y la prueba automática sigue en captura'
$disableSending = if ($enableReal -eq 'SI') { 'false' } else { 'true' }

$random = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$randomBytes = New-Object 'byte[]' 32
$random.GetBytes($randomBytes)
$verifyToken = -join ($randomBytes | ForEach-Object { $_.ToString('x2') })
$random.Dispose()
$randomBytes = $null

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
Push-Location $repoRoot
try {
    $pairs = [ordered]@{
        'WhatsApp:AppSecret' = $appSecret
        'WhatsApp:VerifyToken' = $verifyToken
        'WhatsApp:Platform:PhoneNumberId' = $phoneNumberId
        'WhatsApp:Platform:AccessToken' = $accessToken
        'WhatsApp:TestRecipient' = $recipient
        'WhatsApp:DisableSending' = $disableSending
        'WhatsApp:CaptureOutbox' = 'true'
    }

    foreach ($name in $pairs.Keys) {
        dotnet user-secrets set $name $pairs[$name] --project $ApiProject | Out-Null
        if ($LASTEXITCODE -ne 0) {
            throw "dotnet user-secrets no pudo guardar $name."
        }
    }
} finally {
    Pop-Location
    $appSecret = $null
    $accessToken = $null
    $verifyToken = $null
    $pairs = $null
}

Write-Host "Guardado. Celular de prueba terminado en $($recipient.Substring($recipient.Length - 4)). Phone number ID de $($phoneNumberId.Length) dígitos." -ForegroundColor Green
if ($disableSending -eq 'false') {
    Write-Host 'Envío real encendido. Reinicia la API, entra como superadmin y llama POST /api/dev/whatsapp/probe.' -ForegroundColor Yellow
    Write-Host 'Para volver a la prueba automática, corre este script otra vez y no escribas SI.' -ForegroundColor Yellow
} else {
    Write-Host 'Envío real apagado. La prueba automática sigue capturando sin llamar a Meta.' -ForegroundColor Green
}

Write-Host 'Token del webhook guardado en esta computadora. No lo copies: Meta solo lo pide cuando la API tenga una dirección pública.' -ForegroundColor Green
