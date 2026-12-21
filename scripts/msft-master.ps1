$ErrorActionPreference='Stop'
$root=(Resolve-Path reports).Path
$e=New-Object -ComObject Excel.Application
$e.DisplayAlerts=$false
function Put($sheet,$address,$value){
 $cell=$sheet.Range($address)
 if("$value".StartsWith('=')){$cell.Formula=$value}
 elseif($value -is [string]){$cell.Value2=[string]$value}else{$cell.Value2=[double]$value}
}
function Band($sheet,$addr){
 $x=$sheet.Range($addr)
 $x.Interior.Color=4869908
 $x.Font.Color=16777215
 $x.Font.Bold=$true
 $x.RowHeight=23
}
try{
 $w=$e.Workbooks.Open("$root/MSFT-interview.xlsx",0,$true)
 foreach($file in 'Peers','Activision'){
  $src=$e.Workbooks.Open("$root/MSFT-$file.xlsx",0,$true)
  $src.Sheets.Item('Basis').Name=$file+' notes'
  $src.Sheets.Copy([Type]::Missing,$w.Sheets.Item($w.Sheets.Count))
  $src.Close($false)
 }
 $base=$w.Sheets.Item('Base')
 $s=$w.Sheets.Add($base);$s.Name='Statements'
 $d=$w.Sheets.Add($s);$d.Name='Decision'
 $t=$w.Sheets.Add($base);$t.Name='Deals'
 $a=$w.Sheets.Add($base);$a.Name='Basis'
 $labels=@('Microsoft  /  USD m','Period fraction','Borrowing rate','Liquidity yield','Dividend payout','New borrowings','Debt principal repaid','Buybacks','Net new lease financing','INCOME STATEMENT','Revenue','Operating costs before D&A','EBITDA','Depreciation and amortization','Operating income','Interest on opening debt','Interest on opening liquidity','Pretax profit','Income taxes','Net income','CASH FLOW','Net income','D&A','Change in operating capital','Cash from operations','Capital investment incl. leases','Net issuance / (repayment)','Dividends','Buybacks','Net lease financing','Cash from financing','Net liquidity change','BALANCE SHEET','Cash + short-term investments','Operating current assets','Net PP&E','Net intangible assets','Goodwill','Other noncurrent assets','Total assets','Accounts payable','Borrowings','Finance leases','Other liabilities','Total liabilities','Retained earnings','Other equity incl. treasury','Total equity','Liabilities and equity','CHECKS   /   zero = pass','Balance sheet','Cash roll-forward','Fixed asset roll-forward','Unlevered FCFF','FCFF less DCF','Invalid financing or asset balance','Cash bridge via equity and debt','Dividend or interest input error')
 for($i=0;$i -lt $labels.Count;$i++){Put $s "A$($i+1)" $labels[$i]}
 Put $s B1 'Sep 2026'
 $open=@{34=64509;35=121628;36=346844;37=17751;38=119646;39=109025;41=42625;42=35481;43=70973;44=159815;46=354795;47=115714;40='=SUM(B34:B39)';45='=SUM(B41:B44)';48='=B46+B47';49='=B45+B48';51='=B40-B49'}
 foreach($k in $open.Keys){Put $s "B$k" $open[$k]}
 for($i=0;$i -lt 10;$i++){
  $c='CDEFGHIJKL'[$i];$p='BCDEFGHIJK'[$i];$x='EFGHIJKLMN'[$i];$n=15+$i
  $stub=if($i){0}else{1}
  $forms=@(("FY$(2027+$i)"+$(if(!$i){' 9M'})),(1-.25*$stub),0.045,0.025,0.3,0,0,0,0,'',
   "=Base!I$n+Base!J$n-92279*$stub",'=@15-@13','=@15-@14',"=-Base!F$n+12100*$stub","=Base!K$n+Base!L$n-45915*$stub",'=-(~42+~43)*@3*@2','=~34*@4*@2','=SUM(@15:@17)','=-@18*Base!B6','=@18+@19','',
   '=@20','=-@14',"=-Base!M$n-4820*$stub",'=SUM(@22:@24)',"=-Base!G$n+44559*$stub",'=@6-@7','=-MAX(0,@20)*@5','=-@8','=@9','=SUM(@27:@30)','=SUM(@25:@26)+@31','',
   '=~34+@32','=~35-@24',"=~36-@26-Base!${x}68","=~37-Base!${x}69+1000*$stub",'=~38','=~39','=SUM(@34:@39)','=~41','=~42+@27','=~43+@30','=~44','=SUM(@41:@44)','=~46+@20+@28','=~47+@29','=@46+@47','=@45+@48','',
   '=ROUND(@40-@49,6)','=ROUND(@34-~34-@25-@26-@31,6)',"=ROUND(@36-Base!${x}72,6)",'=@25+@26-(@16+@17)*(1-Base!B6)',"=ROUND(@54-Base!N$n+(45915*(1-Base!B6)+12100-44559+4820)*$stub,6)",'=IF(MIN(@34:@39,@42:@43,@6:@8)<0,1,0)','=ROUND(@32-(@48-~48+@23+@24+@26+@27+@30),6)','=IF(OR(MIN(@3:@5)<0,MAX(@3:@5)>1,COUNT(@3:@9)<>7),1,0)')
  for($r=0;$r -lt $forms.Count;$r++){
   $v=$forms[$r];if($v -is [string]){$v=$v.Replace('@',"$c").Replace('~',"$p")}
   if("$v" -ne ''){Put $s "$c$($r+1)" $v}
  }
  if($i){Put $base "N$n" "=Statements!${c}54"}
 }
 $s.Range('B2:L58').NumberFormat='#,##0.0;[Red](#,##0.0);"-"'
 $s.Range('C2:L5').NumberFormat='0.0%'
 $s.Range('C3:L9').Font.Color=12209940
 foreach($r in 1,10,21,33,50){Band $s "A${r}:L$r"}
 $deals=node -p "JSON.stringify(require('./scripts/msft-deals.cjs'))" | ConvertFrom-Json
 $r=1
 foreach($h in 'Target','Buyer','Announced','EV','FY sales','YTD','Prior YTD','LTM sales','EV / sales','MSFT value'){Put $t "$([char](64+$r))1" $h;$r++}
 $r=2
 foreach($deal in $deals){
  $v=@($deal.target,$deal.buyer,$deal.date,$deal.ev,$deal.fy,0,0,"=E$r+F$r-G$r","=D$r/H$r","=(I$r*Peers!B5-Peers!B17)/Peers!B6")
  if($deal.ytd){$v[5]=$deal.ytd[0];$v[6]=$deal.ytd[1]}
  for($j=0;$j -lt 10;$j++){Put $t "$([char](65+$j))$r" $v[$j]}
  $r++
 }
 Band $t 'A1:J1';$t.Range('D2:G6').Font.Color=12209940;$t.Range('D2:J6').NumberFormat='#,##0.00'
 $lines=@('MICROSOFT   /   16 DEC 2026','Reference close|=Peers!B2','Base DCF|=Base!B12','Implied return|=B3/B2-1','Downside DCF|=Downside!B12','Upside DCF|=Upside!B12','Terminal margin at close|=Base!B85','Controls (zero = pass)|=SUMPRODUCT(ABS(Statements!B51:L53))+SUMPRODUCT(ABS(Statements!C55:L58))+3-Base!B13-Downside!B13-Upside!B13+SUMPRODUCT(ABS(Merger!B71:F72))+SUMPRODUCT(ABS(Merger!B81:F81))+SUMPRODUCT(ABS(Merger!B23:F23))','VALUATION   /   USD per share|Low|Central|High','DCF  /  WACC|=Base!B91|=Base!B90|=Base!B89','EV / EBIT','EV / sales','P / E','Deal EV / sales','ACTIVISION   /   FY23','Standalone EPS|=Merger!B44','Custom EPS|=Merger!B53','Accretion / dilution|=Merger!B54','Unattributed income gap ($m)|=Merger!B84','Read Basis for inputs and limits')
 $r=1;foreach($l in $lines){$j=65;foreach($v in $l.Split('|')){Put $d "$([char]$j)$r" $v;$j++};$r++}
 foreach($r in 11..14){foreach($q in 1..3){
 $range=if($r -eq 14){'Deals!I2:I6'}else{"Peers!C$($r+9):G$($r+9)"}
 $m="QUARTILE($range,$q)"
 $f=if($r -eq 13){"=$m*Peers!B19"}else{"=($m*Peers!B$(if($r -eq 11){4}else{5})-Peers!B17)/Peers!B6"}
 Put $d "$([char](65+$q))$r" $f
 }}
 $d.Range('B2:D19').NumberFormat='#,##0.00';foreach($r in 4,7,18){$d.Range("B$r").NumberFormat='0.00%'}
 foreach($r in 1,9,15){Band $d "A${r}:D$r"}
 $notes=@('MICROSOFT  /  Model guide','Edit blue cells. Base drives Statements. Downside and Upside remain independent cases. USD millions unless noted.','Sep 30, 2026 opening balances from Microsoft Q1 10-Q. FY27 covers Oct–Jun only. The DCF separately discounts from Dec 16.','Opening liquidity includes short investments. Operating current assets = 62084 + 1835 + 57709. Other assets = 30178 + 37808 + 41039.','Other liabilities exclude AP, borrowings and finance leases. Other equity = 119571 less 3857 AOCI.','Incremental operating capital goes to current assets. AP and other balances stay flat. DCF models Q1 working capital release of 4820.','Illustrative annual interest of 4.5% on opening debt including finance leases, 2.5% on liquidity and 30% dividend payout.','Debt rolls at par. No buybacks or net new leases by default. Economic capex includes lease additions. Row 9 finances noncash capex.','No acquisitions, FX, OCI changes, separate SBC, deferred tax roll or new intangible assets. Cash taxes equal book tax.','Base N16:N24 takes FCFF from Statements. FY27 N15 is full year. Row 55 removes Q1 from that comparison.','DCF row 10 uses WACC 10/9/8 percent at default. Relative rows are inclusive quartiles. Deal EV includes control.','Peer and merger assumptions and source URLs appear in their notes tabs. See reports/MSFT-AUDIT.md and MSFT-COMPS.md for support.','https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/msft-20260930.htm')
 $r=1;foreach($l in $notes){Put $a "A$r" $l;$r++}
 foreach($sheet in @($d,$s,$t,$a)){
  $sheet.UsedRange.Font.Name='Calibri';$sheet.UsedRange.Columns.ColumnWidth=16;$sheet.Columns.Item(1).ColumnWidth=42
  $sheet.Activate();$e.ActiveWindow.DisplayGridlines=$false;$e.ActiveWindow.SplitRow=1;$e.ActiveWindow.SplitColumn=1;$e.ActiveWindow.FreezePanes=$true
 }
 $a.Columns.Item(1).ColumnWidth=138;Band $a A1
 foreach($name in 'Base','Downside','Upside'){Put ($w.Sheets.Item($name)) B84 '=Peers!B2'}
 Put $d A21 'FY27 consensus ($m)'
 Put $d B21 396000
 $d.Range('B21').Font.Color=12209940
 Put $d A22 'FY27 house sales'
 Put $d B22 '=Base!I15+Base!J15'
 Put $d A23 'Consumer sales at Street ($m)'
 Put $d B23 '=Base!J15'
 Put $d A24 'Implied Agents gap'
 Put $d B24 '=B21-B23-Base!I15'
 Put $d A25 'Implied Agents remaining growth'
 Put $d B25 '=(B21-B23-76795)/((Base!I15-76795)/(1+Base!B15))-1'
 $d.Range('B21:B24').NumberFormat='#,##0.00'
 $d.Range('B25').NumberFormat='0.00%'
 Put $d A27 'Forecast control'
 Put $d B27 '=IF(B8=0,"PASS","REVIEW")'
 Put $a A15 'Decision B21 uses the rounded Kaplio benchmark. B23 assumes consumer sales in line with house. Edit to test a different split.'
 $d.Activate();$e.CalculateFullRebuild()
 foreach($r in 3,8,10,11,12,13,14,19){"$r "+$d.Range("B$r").Text+' '+$d.Range("C$r").Text}
 if($d.Range('B8').Value2 -ne 0 -or [math]::Abs($d.Range('B3').Value2-381.54) -gt .005){throw 'Base check failed'}
 $base.Range('G16').Value2=190000.0;$e.CalculateFullRebuild()
 if($d.Range('B8').Value2 -ne 0 -or $d.Range('B3').Text -eq '381.54'){throw 'Sensitivity failed'}
 $base.Range('G16').Value2=180000.0;$e.CalculateFullRebuild()
 foreach($r in 11,15,20,25,34){$r; $s.Range("C${r}:G${r}").Value2 -join ','}
 $out=Join-Path $root ("Master-"+[guid]::NewGuid()+".xlsx")
 $w.SaveAs($out,51)
 $w.Close($false)
 Move-Item -LiteralPath $out -Destination "$root/MSFT-Master.xlsx" -Force
 Copy-Item "$root/MSFT-Master.xlsx" examples/MSFT-Master.xlsx -Force
 node scripts/sync-frontend.cjs
}finally{$e.Quit()}
