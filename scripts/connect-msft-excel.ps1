param([string]$Source='reports/MSFT-Rolling.xlsx',[string]$Output='MSFT-Live.xlsx')
$ErrorActionPreference='Stop'
Push-Location (Split-Path $PSScriptRoot)
try {
 $target=[IO.Path]::GetFullPath((Join-Path (Get-Location) $Output))
 if(Test-Path -LiteralPath $target){throw 'Choose a new output name to preserve existing scenarios.'}
 node scripts/msft-excel.mjs --connect
 if($LASTEXITCODE){throw 'Run node server.js --refresh-msft first.'}
 $csv=(Resolve-Path tmp/msft-excel.csv).Path
 $grids=Get-Content tmp/msft-grids.json -Raw -Encoding UTF8 | ConvertFrom-Json
 $excel=New-Object -ComObject Excel.Application
 $excel.DisplayAlerts=$false
 $excel.AutomationSecurity=3
 $book=$excel.Workbooks.Open((Resolve-Path $Source).Path,0,$true)
 $excel.Calculation=-4135
 $feed=$book.Worksheets.Add()
 $feed.Name='MarketFeed'
 $feed.Range('A1').Value2='OpenBB field'
 $feed.Range('B1').Value2='Latest value'
 $feed.Range('D1').Value2='Hourly local OpenBB feed | Data > Refresh All'
 $feed.Columns.Item(1).ColumnWidth=25
 $feed.Columns.Item(2).ColumnWidth=30
 $feed.Range('A1:B1').Font.Bold=$true
 $query=$feed.QueryTables.Add("TEXT;$csv",$feed.Range('A2'))
 $query.TextFileParseType=1
 $query.TextFileCommaDelimiter=$true
 $query.TextFileColumnDataTypes=@(2,2)
 $query.RefreshStyle=0
 $query.AdjustColumnWidth=$false
 $query.BackgroundQuery=$false
 $query.RefreshOnFileOpen=$true
 $query.RefreshPeriod=5
 if(!$query.Refresh($false)){throw 'Market query failed'}
 $targets=@('Street','Rebased')
 for($i=0;$i -lt 2;$i++){
   $tab=$book.Worksheets.Item($targets[$i])
   $block=New-Object 'object[,]' 90,11
   $r=0
   foreach($row in $grids[$i]){
     for($j=0;$j -lt $row.Count;$j++){$block[$r,$j]=$row[$j]}
     $r++
   }
   $tab.Range('A1:K90').Formula=$block
 }
 $line=1
 foreach($pair in (Get-Content $csv)){
   $line++
   $field,$value=$pair.Split(',')
   $sheet,$address=$field.Split('!')
   $ref="MarketFeed!B$line"
   $expr=if($sheet -eq 'Both' -and $address -match '^(B[12]|A\d+)$'){$ref}else{"IF($ref="""","""",NUMBERVALUE($ref,""."","",""))"}
   $names=if($sheet -eq 'Both'){$targets}else{@($sheet)}
   foreach($name in $names){$book.Worksheets.Item($name).Range($address).Formula="=IF(MarketFeed!A$line=""$field"",$expr,NA())"}
 }
 $book.Worksheets.Item('OpenBB').Range('B32').Formula='=F7-Rebased!B50'
 . "$PSScriptRoot/msft-history.ps1"
 $history=Join-Path (Get-Location) '.vantage/microsoft/versions.csv'
 if(!(Test-Path $history)){
   New-Item -ItemType Directory -Force (Split-Path $history) | Out-Null
   node --input-type=module -e "import {assumptions} from './js/msft-inputs.js';import {appliedCases} from './js/msft.js';import fs from 'node:fs';fs.writeFileSync('.vantage/microsoft/versions.csv',['Version','UTC','Source','Changes','Restored from',...Object.keys(assumptions(appliedCases()))].join(','),{flag:'wx'})"
 }
 Add-ScenarioHistory $book $history
 . "$PSScriptRoot/msft-approvals.ps1"
 Add-ScenarioReview $book (Join-Path (Split-Path $history) 'reviews.csv')
 $book.Worksheets.Item('Decision').Activate()
 $excel.Calculation=-4105
 $excel.CalculateFullRebuild()
 foreach($name in $targets){
   $v=$book.Worksheets.Item($name).Range('B12').Value2
   if($v -isnot [double]){throw "Invalid $name value $v"}
   "$name $v"
 }
 $book.SaveAs($target,51)
 $target
}finally{
 if($book){$book.Close($false)}
 if($excel){$excel.Quit()}
 Pop-Location
}
