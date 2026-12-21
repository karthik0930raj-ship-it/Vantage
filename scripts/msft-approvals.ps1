function Add-ScenarioReview($book,$csv){
 if(!(Test-Path $csv)){'Event,Version,UTC,Status,Account or source,Reason' | Set-Content $csv -Encoding ascii}
 $tab=$book.Worksheets.Add()
 $tab.Name='Approvals'
 $query=$tab.QueryTables.Add("TEXT;$csv",$tab.Range('A10'))
 $query.TextFileParseType=1
 $query.TextFileCommaDelimiter=$true
 $query.TextFilePlatform=65001
 $query.RefreshStyle=0
 $query.AdjustColumnWidth=$false
 $query.BackgroundQuery=$false
 $query.RefreshOnFileOpen=$true
 $query.RefreshPeriod=1
 if(!$query.Refresh($false)){throw 'Review feed failed'}
 $tab.Range('A1').Value2='MSFT  /  SCENARIO APPROVALS'
 $tab.Range('A2').Value2='Recorded version'
 $tab.Range('B2').Formula='=MAX(B11:B100000)'
 $tab.Range('A3').Value2='Last recorded status'
 $tab.Range('B3').Formula='=IFERROR(IF(OR(B2=0,B2<>Versions!B4,COUNTIF(H11:H323,1)<>313),"Unverified",INDEX(D11:D100000,COUNT(A11:A100000))),"Unverified")'
 $tab.Range('A4').Value2='Account or source'
 $tab.Range('B4').Formula='=IF(B3="Unverified","",INDEX(E11:E100000,COUNT(A11:A100000)))'
 $tab.Range('A5').Value2='Review server'
 $tab.Range('B5').Value2='http://localhost:3195'
 $tab.Range('A6').Formula='=HYPERLINK(B5&"/#ms-review","Sign in and review in VANTAGE")'
 $tab.Range('A7').Value2='Use Refresh All. This local report is cached. Verify the current decision in VANTAGE before relying on it.'
 $tab.Range('A8').Value2='Approval covers the 313 scenario inputs only. Market data, valuation outputs and deal terms are outside review.'
 $tab.Range('H10').Value2='Matches saved input'
 $tab.Range('H11').Formula='=IFERROR(--AND(ISNUMBER(INDIRECT(Versions!A8)),ABS(INDIRECT(Versions!A8)-INDEX(VersionData!$F$2:$LF$100000,$B$2,ROW()-10))<1E-9),0)'
 $tab.Range('H11:H323').FillDown() | Out-Null
 $tab.Range('A1:H1,A10:H10').Interior.Color=5454368
 $tab.Range('A1:H1,A10:H10').Font.Color=16777215
 $tab.Range('A1:H1,A10:H10').Font.Bold=$true
 $tab.Range('A1:H10').RowHeight=21
 $tab.Range('A1:H1').ColumnWidth=24
 $tab.Columns.Item(1).ColumnWidth=36
 $tab.Columns.Item(3).ColumnWidth=31
 $tab.Columns.Item(6).ColumnWidth=55
}
