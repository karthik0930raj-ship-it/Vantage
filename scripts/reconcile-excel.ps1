$ErrorActionPreference='Stop'
node scripts/excel-fixtures.cjs
if($LASTEXITCODE -ne 0){throw 'Fixture generation failed'}
$excel=$null;$book=$null;$results=@()
try {
  $excel=New-Object -ComObject Excel.Application
  foreach($fixture in (Get-Content tmp/excel-reconciliation/fixtures.json -Raw | ConvertFrom-Json)){
    $book=$excel.Workbooks.Open((Join-Path $PWD $fixture.path),0,$true)
    $excel.CalculateFullRebuild()
    $checks=@()
    foreach($expectedSheet in $fixture.sheets){
      $sheet=$book.Worksheets.Item($expectedSheet.name)
      foreach($cell in $expectedSheet.cells.PSObject.Properties){
        $actual=$sheet.Range($cell.Name).Value2;$expected=[double]$cell.Value
        $tolerance=[Math]::Max(1e-8,[Math]::Abs($expected)*1e-9)
        if($null -eq $actual -or $actual -is [string] -or [Math]::Abs($actual-$expected) -gt $tolerance){throw "$($fixture.name) $($expectedSheet.name)!$($cell.Name): Excel=$actual application=$expected"}
        $checks+=@{sheet=$expectedSheet.name;cell=$cell.Name;excel=$actual;application=$expected;difference=$actual-$expected}
      }
    }
    $before=$book.Worksheets.Item('DCF').Range('B21').Value2
    if($fixture.editCell){$inputCell=$book.Worksheets.Item('Assumptions').Range($fixture.editCell);$inputCell.Value2=[double]$inputCell.Value2+0.01;$excel.CalculateFullRebuild()}
    $after=$book.Worksheets.Item('DCF').Range('B21').Value2
    if($after -ne $before){throw "$($fixture.name): frozen snapshot changed after an assumption-cell edit"}
    $results+=@{case=$fixture.name;mode='FROZEN SNAPSHOT';currency=$fixture.currency;units=$fixture.units;inputSha256=$fixture.inputSha256;workbookSha256=$fixture.workbookSha256;checks=$checks;editIsolation=@{cell=$fixture.editCell;priceBefore=$before;priceAfter=$after;passed=($before -eq $after)}};$book.Close($false);$book=$null
  }
  $sourceHashes=@{}
  foreach($source in @('js/engines.js','js/office.js','js/research.js','js/state.js','js/analysis.js','js/capital-structure.js','js/forward-comps.js','scripts/excel-fixtures.cjs','scripts/reconcile-excel.ps1')){$sourceHashes[$source]=(Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLowerInvariant()}
  @{at=[DateTime]::UtcNow.ToString('o');engine='Microsoft Excel frozen-snapshot roundtrip and edit isolation';excelVersion=$excel.Version;scope='All numeric cells across supplied snapshot sheets checked against application output. Assumption edit must not change frozen DCF price. This verifies Office preservation, not independent financial-model recalculation, data authenticity or investment validity.';sourceHashes=$sourceHashes;results=$results} | ConvertTo-Json -Depth 8 | Set-Content reports/excel-reconciliation.json
  Write-Output "PASS $($results.Count) Excel snapshots, $((($results | ForEach-Object {$_.checks.Count}) | Measure-Object -Sum).Sum) preserved numeric cells, and assumption-edit isolation. No financial recalculation claim."
} finally {
  if($null -ne $book){$book.Close($false)}
  if($null -ne $excel){$excel.Quit();[void][Runtime.InteropServices.Marshal]::ReleaseComObject($excel)}
}
