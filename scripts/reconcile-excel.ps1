$ErrorActionPreference='Stop'
node scripts/excel-fixtures.cjs
if($LASTEXITCODE -ne 0){throw 'Fixture generation failed'}
$excel=$null;$book=$null;$results=@()
try {
  $excel=New-Object -ComObject Excel.Application
  foreach($fixture in (Get-Content tmp/excel-reconciliation/fixtures.json -Raw | ConvertFrom-Json)){
    $book=$excel.Workbooks.Open((Join-Path $PWD $fixture.path),0,$true)
    $excel.CalculateFullRebuild()
    $sheet=$book.Worksheets.Item('DCF');$checks=@()
    foreach($cell in $fixture.cells.PSObject.Properties){
      $actual=$sheet.Range($cell.Name).Value2;$expected=[double]$cell.Value
      $tolerance=[Math]::Max(1e-8,[Math]::Abs($expected)*1e-9)
      if($null -eq $actual -or $actual -is [string] -or [Math]::Abs($actual-$expected) -gt $tolerance){throw "$($fixture.name) $($cell.Name): Excel=$actual application=$expected"}
      $checks+=@{cell=$cell.Name;excel=$actual;application=$expected;difference=$actual-$expected}
    }
    $results+=@{case=$fixture.name;currency=$fixture.currency;units=$fixture.units;inputSha256=$fixture.inputSha256;workbookSha256=$fixture.workbookSha256;checks=$checks};$book.Close($false);$book=$null
  }
  $sourceHashes=@{}
  foreach($source in @('js/engines.js','js/office.js','js/research.js','scripts/excel-fixtures.cjs','scripts/reconcile-excel.ps1')){$sourceHashes[$source]=(Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLowerInvariant()}
  @{at=[DateTime]::UtcNow.ToString('o');engine='Microsoft Excel CalculateFullRebuild';excelVersion=$excel.Version;scope='Unit-consistent synthetic fixtures only; not source verification or full transaction validation';sourceHashes=$sourceHashes;results=$results} | ConvertTo-Json -Depth 8 | Set-Content reports/excel-reconciliation.json
  Write-Output "PASS $($results.Count) Excel cases, $((($results | ForEach-Object {$_.checks.Count}) | Measure-Object -Sum).Sum) independently recalculated DCF cells."
} finally {
  if($null -ne $book){$book.Close($false)}
  if($null -ne $excel){$excel.Quit();[void][Runtime.InteropServices.Marshal]::ReleaseComObject($excel)}
}
