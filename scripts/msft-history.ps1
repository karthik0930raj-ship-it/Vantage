function Add-ScenarioHistory($book,$csv){
 $data=$book.Worksheets.Add()
 $data.Name='VersionData'
 $query=$data.QueryTables.Add("TEXT;$csv",$data.Range('A1'))
 $query.TextFileParseType=1
 $query.TextFileCommaDelimiter=$true
 $query.TextFileDecimalSeparator='.'
 $query.TextFileThousandsSeparator=','
 $query.RefreshStyle=0
 $query.AdjustColumnWidth=$false
 $query.BackgroundQuery=$false
 $query.RefreshOnFileOpen=$true
 $query.RefreshPeriod=1
 if(!$query.Refresh($false) -or !$data.Cells.Item(1,318).Value2){throw 'Incomplete version feed'}
 $tab=$book.Worksheets.Add()
 $tab.Name='Versions'
 $tab.Range('A1').Value2='MICROSOFT  /  SCENARIO HISTORY'
 $tab.Range('A2').Value2='Compare version'
 $tab.Range('A3').Value2='With version'
 $tab.Range('A4').Value2='Latest recorded'
 $tab.Range('A5').Value2='Restore request'
 $tab.Range('B2').Formula='=MAX(1,B4-1)'
 $tab.Range('B3').Formula='=B4'
 $tab.Range('B4').Formula='=MAX(VersionData!A:A)'
 $tab.Range('C2').Value2='Enter two version numbers in blue. Refresh All for recent changes.'
 $tab.Range('C3').Value2='Filter column D to Changed. VersionData contains the full log in UTC.'
 $tab.Range('C4').Value2='To restore the first version, type the text below in B5 while VANTAGE is running.'
 $tab.Range('C5').Formula='=IF(AND(B2>=1,B2<B4,INT(B2)=B2),"RESTORE "&B2&" FROM "&B4,"Select an earlier version")'
 $tab.Range('A7').Value2='Input'
 $tab.Range('B7').Value2='First'
 $tab.Range('C7').Value2='Second'
 $tab.Range('D7').Value2='Comparison'
 $tab.Range('E7').Value2='Change'
 $tab.Range('A8').Formula='=INDEX(VersionData!$F$1:$LF$1,1,ROW()-7)'
 $tab.Range('B8').Formula='=IFERROR(INDEX(VersionData!$F$2:$LF$100000,MATCH(B$2,VersionData!$A$2:$A$100000,0),ROW()-7),"Invalid version")'
 $tab.Range('C8').Formula=$tab.Range('B8').Formula.Replace('B$2','B$3')
 $tab.Range('D8').Formula='=IF(COUNT(B8:C8)<2,"Check selection",IF(B8=C8,"","Changed"))'
 $tab.Range('E8').Formula='=IF(D8="Changed",C8-B8,"")'
 $tab.Range('A8:E320').FillDown() | Out-Null
 $tab.Range('A7:E320').AutoFilter() | Out-Null
 $tab.Range('A1:E320').ColumnWidth=24
 $tab.Columns.Item(1).ColumnWidth=36
 $tab.Range('B2:B3,B5').Font.Color=16711680
 $tab.Range('B2:B3,B5').Interior.Color=16773860
 $tab.Range('A1:E1,A7:E7').Interior.Color=5454368
 $tab.Range('A1:E1,A7:E7').Font.Color=16777215
 $tab.Range('A1:E1,A7:E7').Font.Bold=$true
 $tab.Range('A1:E7').RowHeight=21
 $data.Range('A1:E1').Font.Bold=$true
 $data.Range('A1:E1').ColumnWidth=22
 $data.Columns.Item(2).ColumnWidth=30
 $data.Range('F1:LF1').ColumnWidth=18
}
