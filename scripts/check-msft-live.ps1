$ErrorActionPreference='Stop'
node scripts/check-msft-live.mjs
if($LASTEXITCODE){throw 'Missing or invalid OpenBB snapshot'}
$e=New-Object -ComObject Excel.Application
$e.DisplayAlerts=$false
try{
 $w=$e.Workbooks.Open((Resolve-Path MSFT-Live.xlsx).Path,0,$true)
 $q=$w.Sheets.Item('MarketFeed').QueryTables.Item(1)
 if(!$q.RefreshOnFileOpen -or $q.RefreshPeriod -ne 5){throw 'Refresh configuration mismatch'}
 foreach($capex in "saved",180000,190000){
  if($capex -ne 'saved'){$w.Sheets.Item('Base').Range('G16').Value2=[double]$capex}
  $w.RefreshAll()
  $e.CalculateFullRebuild()
  $data=@{}
  foreach($n in 'Street','Rebased'){$data[$n]=$w.Sheets.Item($n).Range('A1:K90').Value2}
  $checks=Get-Content "tmp/check$capex.json" -Raw | ConvertFrom-Json
  foreach($item in $checks){
    $v=$data[$item[0]][$item[1],$item[2]]
    if($v -isnot [double] -or [Math]::Abs($v-$item[3]) -gt .00001){throw "Mismatch $item actual $v"}
  }
  "Matched $($checks.Count) formulas at $capex"
 }
}finally{if($w){$w.Close($false)};$e.Quit()}
