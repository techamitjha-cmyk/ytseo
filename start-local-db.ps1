$pgCtl = "C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe"
$dataDir = Join-Path $PSScriptRoot ".pgdata"
$logFile = Join-Path $PSScriptRoot "postgres.log"

& $pgCtl -D $dataDir -l $logFile start
