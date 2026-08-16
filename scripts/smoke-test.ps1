$ErrorActionPreference = "Stop"

$base = "http://127.0.0.1:3000"
$email = "smoke@notescan.local"
$password = "SmokeTest!123"
$name = "Smoke Test User"

$tmp = Join-Path $env:TEMP "notescan-smoke"
New-Item -ItemType Directory -Force -Path $tmp | Out-Null
$jar = Join-Path $tmp "cookies.txt"
$pngPath = Join-Path $tmp "note.png"
$regJson = Join-Path $tmp "register.json"
$verifyJson = Join-Path $tmp "verify.json"
$pngBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="

Remove-Item $jar -ErrorAction SilentlyContinue
[System.IO.File]::WriteAllBytes($pngPath, [Convert]::FromBase64String($pngBase64))
@{ name = $name; email = $email; password = $password } | ConvertTo-Json -Compress | Out-File -FilePath $regJson -Encoding ascii -NoNewline

function Step([string]$label) {
  Write-Host ""
  Write-Host "=== $label ===" -ForegroundColor Cyan
}

function Pg([string]$sql) {
  $sql | docker exec -i notemaker-postgres-1 psql -U notescan -d notescan_db -t -A
}

$failures = 0
function Assert([bool]$condition, [string]$message) {
  if ($condition) {
    Write-Host "PASS: $message" -ForegroundColor Green
  } else {
    Write-Host "FAIL: $message" -ForegroundColor Red
    $script:failures++
  }
}

Step "Reset smoke-test user (idempotency)"
Pg "DELETE FROM `"User`" WHERE email = '$email';" | Out-Null
Write-Host "Removed any previous smoke user."

Step "1. Register via POST /api/auth/register"
$reg = curl.exe -s -m 30 -X POST "$base/api/auth/register" -H "Content-Type: application/json" --data-binary "@$regJson"
$regOk = ($reg | ConvertFrom-Json).ok
Assert ($regOk -eq $true) "registration returned ok:true (body: $reg)"

Step "2. Fetch CSRF token (NextAuth v5)"
$csrfJson = curl.exe -s -m 30 -c $jar "$base/api/auth/csrf"
$csrf = ($csrfJson | ConvertFrom-Json).csrfToken
Assert ($null -ne $csrf -and $csrf.Length -gt 10) "csrfToken retrieved"

Step "3. Login via /api/auth/callback/credentials"
$loginHeaders = curl.exe -s -m 30 -i -b $jar -c $jar -X POST "$base/api/auth/callback/credentials" `
  --data-urlencode "csrfToken=$csrf" `
  --data-urlencode "email=$email" `
  --data-urlencode "password=$password"
Assert ([bool]($loginHeaders -match "302")) "credentials callback returned 302 redirect (session established)"

Step "4. Pull verification code from pg-boss job payload"
$code = (Pg "SELECT data->>'code' FROM pgboss.job WHERE name = 'send-verification-email' AND data->>'email' = '$email' ORDER BY created_on DESC LIMIT 1;").Trim()
if (-not $code) {
  $code = (Pg "SELECT data->>'code' FROM pgboss.archive WHERE name = 'send-verification-email' AND data->>'email' = '$email' ORDER BY created_on DESC LIMIT 1;").Trim()
}
Assert ($code -match '^\d{6}$') "verification code found in pg-boss ($code)"

Step "5. Verify email via POST /api/auth/verify-email"
@{ code = $code } | ConvertTo-Json -Compress | Out-File -FilePath $verifyJson -Encoding ascii -NoNewline
$verify = curl.exe -s -m 30 -b $jar -H "Content-Type: application/json" --data-binary "@$verifyJson" "$base/api/auth/verify-email"
Assert (($verify | ConvertFrom-Json).ok -eq $true) "email verified (body: $verify)"

Step "6. Create document with image upload (POST /api/documents)"
$doc = curl.exe -s -m 30 -b $jar -F "title=Smoke Test Notes" -F "files=@$pngPath;type=image/png;filename=note.png" "$base/api/documents"
$docId = ($doc | ConvertFrom-Json).documentId
Assert ($null -ne $docId) "document created (id: $docId)"

Step "7. Wait for pg-boss to process the transcribe job"
Start-Sleep -Seconds 20
Pg "SELECT name, state, retry_count FROM pgboss.job WHERE name = 'transcribe-page' ORDER BY created_on DESC LIMIT 5;"

Step "8. Verify DB state (page + user)"
Pg "SELECT id, status, `"imageKey`" FROM `"Page`" WHERE `"documentId`" = '$docId';"
Pg "SELECT email, `"emailVerified`", plan, `"pagesUsedThisPeriod`" FROM `"User`" WHERE email = '$email';"

Step "9. Verify object was written to MinIO"
$minio = cmd /c "docker compose run --rm --no-deps --entrypoint /bin/sh minio-init -c `"mc alias set local http://minio:9000 minioadmin minioadmin >/dev/null 2>&1 && mc ls --recursive local/notescan-uploads`" 2>&1"
$hasObject = [bool]($minio -match "$docId")
Assert $hasObject "uploaded image present in MinIO bucket"

Step "10. Cleanup (delete smoke user, cascades to documents/pages/uploads)"
Pg "DELETE FROM `"User`" WHERE email = '$email';" | Out-Null
Write-Host "Smoke user removed."

Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue

Write-Host ""
if ($failures -gt 0) {
  Write-Host "SMOKE TEST FAILED ($failures failures)" -ForegroundColor Red
  exit 1
}
Write-Host "SMOKE TEST PASSED" -ForegroundColor Green
exit 0
