param([switch]$Background,[switch]$BuildOnly,[switch]$OpenBrowser)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
Set-Location -LiteralPath $root
$run=Join-Path $root '.forestmate'
[void][IO.Directory]::CreateDirectory($run)
function Check([string]$step){ if($LASTEXITCODE -ne 0){ throw "$step failed ($LASTEXITCODE)" } }
$jdk=@($env:JAVA_HOME,[Environment]::GetEnvironmentVariable('JAVA_HOME','User'),[Environment]::GetEnvironmentVariable('JAVA_HOME','Machine')) | Where-Object {$_ -and (Test-Path (Join-Path $_ 'bin\javac.exe'))} | Select-Object -First 1
if(!$jdk){$jc=Get-Command javac.exe -ErrorAction SilentlyContinue;if($jc){$jdk=Split-Path (Split-Path $jc.Source)}}
if(!$jdk){throw 'Please install JDK 21 and set JAVA_HOME.'}
$env:JAVA_HOME=$jdk
$env:Path="$jdk\bin;$env:Path"
$java=Join-Path $jdk 'bin\java.exe'
$port=if($env:FORESTMATE_PORT){[int]$env:FORESTMATE_PORT}else{8087}
$jar=Join-Path $root 'server\target\forestmate-1.0.0.jar'
$running=$false
if(!$BuildOnly -and (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)){
  $listener=Get-NetTCPConnection -State Listen -LocalPort $port | Select-Object -First 1
  $service=Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
  if(!$service.CommandLine -or $service.CommandLine.IndexOf($jar,[StringComparison]::OrdinalIgnoreCase) -lt 0){
    throw "Port $port belongs to another process or project folder. Stop that service before starting this copy."
  }
  $info=& node scripts/check-health.mjs $port
  if($info -ne 'ForestMate'){throw "Port $port is in use. Set FORESTMATE_PORT to another local port."}
  $bindings=@(Get-NetTCPConnection -State Listen -LocalPort $port | Select-Object -ExpandProperty LocalAddress)
  if(!($bindings | Where-Object {$_ -notin '127.0.0.1','::1'})){
    throw "An older ForestMate service is listening on loopback only. Stop that ForestMate Java process and start this launcher again."
  }
  $running=$true
}
if(!$running){
$mvn=Join-Path $run 'tools\apache-maven-3.9.11\bin\mvn.cmd'
if(!(Test-Path -LiteralPath $mvn)){
  $installed=Get-Command mvn.cmd -ErrorAction SilentlyContinue
  if($installed){$mvn=$installed.Source}else{
    $toolsDir=Join-Path $run 'tools'
    [void][IO.Directory]::CreateDirectory($toolsDir)
    $url='https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/3.9.11/apache-maven-3.9.11-bin.zip'
    $zip=Join-Path $toolsDir 'maven.zip'
    Invoke-WebRequest -UseBasicParsing $url -OutFile $zip
    $checksum=(Invoke-RestMethod ($url+'.sha512')).Trim()
    if((Get-FileHash $zip -Algorithm SHA512).Hash -ne $checksum){throw 'Maven checksum mismatch'}
    Expand-Archive $zip $toolsDir -Force
  }
}
if(!(Test-Path 'node_modules\.bin\vite.cmd')){& npm.cmd ci;Check 'npm ci'}
& node scripts/export-plant-sites.mjs;Check 'Build planting catalog'
& npm.cmd run build;Check 'Frontend build'
& $mvn -q -f server/pom.xml ("-Dmaven.repo.local="+(Join-Path $run 'm2')) clean package;Check 'Backend build'
if($BuildOnly){return}
}
& {
  $pg=Get-Command pg_ctl.exe -ErrorAction SilentlyContinue
  $bin=if($pg){Split-Path $pg.Source}else{
    @(([Environment]::GetEnvironmentVariable('Path','Machine')+';'+[Environment]::GetEnvironmentVariable('Path','User')).Split(';')) | Where-Object {$_ -and (Test-Path -LiteralPath (Join-Path $_ 'pg_ctl.exe'))} | Select-Object -First 1
  }
  if(!$bin){throw 'Add the PostgreSQL bin directory to PATH.'}
  $data=Join-Path $run 'pgdata'
  $secret=Join-Path $run 'db-password.local'
  $dbListening=Get-NetTCPConnection -State Listen -LocalPort 15437 -ErrorAction SilentlyContinue
  if($dbListening){
    if(!(Test-Path -LiteralPath (Join-Path $data 'PG_VERSION'))){throw 'Database port 15437 is in use. Stop the other PostgreSQL instance first.'}
    & "$bin\pg_ctl.exe" status -D $data | Out-Null
    if($LASTEXITCODE -ne 0){throw 'Database port 15437 belongs to another instance. Stop that instance first.'}
  }
  if(!(Test-Path -LiteralPath (Join-Path $data 'PG_VERSION'))){
    if(!(Test-Path $secret)){[IO.File]::WriteAllText($secret,([Guid]::NewGuid().ToString('N')+[Guid]::NewGuid().ToString('N')))}
    & "$bin\initdb.exe" -D $data -U forestmate -A scram-sha-256 "--pwfile=$secret" -E UTF8 --locale=C;Check 'Initialize project database'
  }
  $env:FORESTMATE_DB_USER='forestmate'
  $env:FORESTMATE_DB_PASSWORD=[IO.File]::ReadAllText($secret).Trim()
  $env:FORESTMATE_DB_URL='jdbc:postgresql://127.0.0.1:15437/forestmate'
  & "$bin\pg_ctl.exe" status -D $data | Out-Null
  if($LASTEXITCODE -ne 0){
    $log=Join-Path $run ('postgres-'+(Get-Date -Format 'yyyyMMdd-HHmmss-fff')+'.log')
    $argsLine='start -D "'+$data+'" -o "-h 127.0.0.1 -p 15437" -l "'+$log+'" -w'
    $startDb=Start-Process -FilePath "$bin\pg_ctl.exe" -ArgumentList $argsLine -WindowStyle Hidden -PassThru
    $startDb.WaitForExit()
    if($startDb.ExitCode -ne 0){if(Test-Path $log){Get-Content -LiteralPath $log -Tail 8};throw "Database startup failed. Log: $log"}
  }
  $oldPass=$env:PGPASSWORD
  try{
    $env:PGPASSWORD=$env:FORESTMATE_DB_PASSWORD
    $exists=& "$bin\psql.exe" -X -w -h 127.0.0.1 -p 15437 -U forestmate -d postgres -tAc "select 1 from pg_database where datname='forestmate'"
    Check 'Check project database'
    if($exists -ne '1'){& "$bin\createdb.exe" -w -h 127.0.0.1 -p 15437 -U forestmate forestmate;Check 'Create database'}
  }finally{$env:PGPASSWORD=$oldPass}
}
$localUrl="http://127.0.0.1:$port/"
$lanAddresses=@(Get-NetIPConfiguration -ErrorAction SilentlyContinue |
  Where-Object {$_.NetAdapter.Status -eq 'Up'} |
  Sort-Object @{Expression={if($_.IPv4DefaultGateway){0}else{1}}} |
  ForEach-Object {$_.IPv4Address} |
  Where-Object {$_.IPAddress -and $_.IPAddress -notmatch '^(127\.|169\.254\.)'} |
  ForEach-Object {"http://$($_.IPAddress):$port/"} | Select-Object -Unique)
$lines=@("This computer: $localUrl") + @($lanAddresses | ForEach-Object {"Same network: $_"})
if(!$lanAddresses.Count){$lines+="No LAN IPv4 address found. Connect to Wi-Fi or Ethernet, then run the same launcher again."}
$lines | Set-Content -LiteralPath (Join-Path $run 'lan-address.txt') -Encoding UTF8
$lines | ForEach-Object {Write-Host $_}
if(!$running -and $Background){
  $proc=Start-Process -FilePath $java -ArgumentList '-jar',('"'+$jar+'"') -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $run 'server.log') -RedirectStandardError (Join-Path $run 'server-error.log')
  Write-Host "Java PID $($proc.Id)"
}elseif(!$running){& $java -jar $jar;Check 'ForestMate';return}
$ready=$false
for($i=0;$i -lt 30;$i++){
  if($proc -and $proc.HasExited){throw "ForestMate stopped before startup. Check $run\server.log and $run\server-error.log"}
  if((& node scripts/check-health.mjs $port --ready) -eq 'ForestMate'){$ready=$true;break}
  Start-Sleep -Milliseconds 500
}
if(!$ready){throw "ForestMate login service did not become ready. Check $run for server and database logs."}
if($OpenBrowser){Start-Process "http://127.0.0.1:$port/"}
