$ErrorActionPreference='Stop'
New-Item -ItemType Directory -Force tmp | Out-Null
$e=New-Object -ComObject Excel.Application
$e.DisplayAlerts=$false
try{
foreach($file in 'MSFT-Rolling','MSFT-2026-12-18','MSFT-recast-DCF','MSFT-Master','MSFT-interview','MSFT-Activision','MSFT-Peers','WD40-equity-floors','WD40-editable-LBO'){
 $w=$e.Workbooks.Open((Resolve-Path "reports/$file.xlsx").Path,0,$true)
 $e.CalculateFullRebuild()
 $result=@{}
 foreach($s in $w.Worksheets){
  $err=$null
  try{$err=$s.UsedRange.SpecialCells(-4123,16)}catch{}
  if($err){throw "ERROR $file $($s.Name) $($err.Address())"}
  $a=$s.UsedRange.Value2
  if($a -is [array]){
   $data=@()
   for($i=1;$i -le $a.GetLength(0);$i++){
    $row=@()
    for($j=1;$j -le $a.GetLength(1);$j++){$row+=$a[$i,$j]}
    $data+=,$row
   }
   $result[$s.Name]=$data
  }
 }
 $result | ConvertTo-Json -Depth 6 -Compress | Set-Content "tmp/$file.json"
 "$file $($result.Keys -join ',')"
 $w.Close($false)
}
}finally{$e.Quit()}
