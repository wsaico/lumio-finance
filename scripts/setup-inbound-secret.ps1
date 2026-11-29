# Crea la clave que une el Worker de correo de Cloudflare con Kolqi y la deja puesta en:
#   1) el Worker kolqi-email (Cloudflare)
#   2) .env.local (para probar en tu PC)
#   3) el portapapeles, para pegarla en Vercel
# Uso:  powershell -ExecutionPolicy Bypass -File scripts/setup-inbound-secret.ps1

$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$secret = -join ($bytes | ForEach-Object { $_.ToString("x2") })

Write-Host "1/3 Guardando la clave en el Worker de Cloudflare..." -ForegroundColor Cyan
$secret | npx wrangler secret put INBOUND_EMAIL_SECRET --config cloudflare/wrangler.toml
if ($LASTEXITCODE -ne 0) { throw "No se pudo guardar en Cloudflare" }

Write-Host "2/3 Guardando la clave en .env.local..." -ForegroundColor Cyan
$envFile = ".env.local"
$lines = @()
if (Test-Path $envFile) { $lines = Get-Content $envFile | Where-Object { $_ -notmatch '^INBOUND_EMAIL_SECRET=' } }
$lines += "INBOUND_EMAIL_SECRET=$secret"
Set-Content -Path $envFile -Value $lines -Encoding utf8

Set-Clipboard -Value $secret
Write-Host ""
Write-Host "3/3 La clave quedo COPIADA. Ahora en Vercel:" -ForegroundColor Green
Write-Host "   Settings > Environment Variables > Add"
Write-Host "   Key:   INBOUND_EMAIL_SECRET"
Write-Host "   Value: (Ctrl+V)"
Write-Host "   Guardar y luego Deployments > ... > Redeploy"
