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
 # Market overlay is separate from the original three scenarios.
 $live=$w.Sheets.Add([Type]::Missing,$w.Sheets.Item($w.Sheets.Count));$live.Name='OpenBB'
 $base.Copy([Type]::Missing,$live);$overlay=$w.Sheets.Item($w.Sheets.Count);$overlay.Name='Street'
 $live.Columns.Item(1).ColumnWidth=34;$live.Range('B1:L38').ColumnWidth=17
 Put $live A1 'OpenBB  /  USD m except EPS'
 Put $live A2 'Retrieved UTC (Excel serial)'
 Put $live A3 'Close date'
 Put $live A4 'FY26 end'
 foreach($r in 2..4){Put $live "B$r" 0}
 $live.Range('B2').NumberFormat='yyyy-mm-dd hh:mm';$live.Range('B3:B4').NumberFormat='yyyy-mm-dd'
 $j=65;foreach($label in 'Issuer','Close','Shares (m)','FY0 EPS','FY1 EPS','FY0 sales','FY1 sales','FY0 P/E','FY1 P/E','FY0 P/S','FY1 P/S','Share date'){
 Put $live "$([char]$j)6" $label;$j++}
 $r=7
 foreach($symbol in 'MSFT','CRM','ORCL','GOOGL','AMZN','ADBE'){
 Put $live "A$r" $symbol
 foreach($c in 'B','C','D','E','F','G','L'){Put $live "$c$r" 0}
 foreach($pair in 'HD','IE','JF','KG'){
 $num=if($pair[0] -in 'J','K'){"B$r*C$r"}else{"B$r"}
 $den="$($pair[1])$r"
 Put $live "$($pair[0])$r" "=IF(AND($num>0,$den>0),$num/$den,`"`")"
 }
 $r++
 }
 $live.Range('B7:K12').NumberFormat='#,##0.00;[Red](#,##0.00);"-"'
 $live.Range('L7:L12').NumberFormat='yyyy-mm-dd;[Red]yyyy-mm-dd;"-"'
 Put $live A13 'Peer median (ex MSFT)'
 foreach($c in 'H','I','J','K'){Put $live "${c}13" "=IF(COUNT(${c}8:${c}12)>=3,MEDIAN(${c}8:${c}12),`"`")"}
 Put $live A14 'Implied MSFT from P/E'
 Put $live H14 '=IF(AND(ISNUMBER(H13),D7>0),H13*D7,"")'
 Put $live I14 '=IF(AND(ISNUMBER(I13),E7>0),I13*E7,"")'
 $live.Range('H13:K14').NumberFormat='0.00'
 Put $live A16 'MSFT FY26 actuals';Put $live B16 'Yahoo';Put $live C16 'SEC';Put $live D16 'Difference'
 $r=17
 foreach($label in 'Revenue','Operating income','Net income','Diluted EPS','Assets','Common equity','Cash','Operating cash flow','Investing cash flow','Financing cash flow','PP&E purchases'){
 Put $live "A$r" $label;Put $live "B$r" 0;Put $live "C$r" 0;Put $live "D$r" "=IF(COUNT(B$r:C$r)=2,B$r-C$r,`"`")";$r++
 }
 $live.Range('B17:D27').NumberFormat='#,##0.00'
 Put $live A29 'Street DCF at Dec 16 anchor'
 Put $live B29 '=IF(B2>0,Street!B12,"Refresh in app")'
 Put $live A30 'Base vs refreshed price'
 Put $live B30 '=IF(B7>0,Base!B12/B7-1,"")'
 Put $live A31 'Street vs refreshed price'
 Put $live B31 '=IF(B7>0,B29/B7-1,"")'
 Put $live A32 'FY27 vs house ($m)'
 Put $live B32 '=IF(F7>0,F7-Base!I15-Base!J15,"")'
 $live.Range('B30:B31').NumberFormat='0.00%'
 Put $live A34 'Refresh in VANTAGE, then export. Zero placeholders for missing peer inputs are excluded. FY0 and FY1 differ by issuer.'
 Put $live A35 'Street applies FY27 and FY28 sales to Agents, holding Base consumer sales fixed. Dec 16 discount dates and claims remain unchanged.'
 Put $live A36 'Without a refresh Street mirrors Base. The OpenBB snapshot is separate from the historical Peers and Decision benchmarks.'
 foreach($r in 1,6,16){Band $live "A${r}:L$r"}
 foreach($r in 2..8){Put $overlay "B$r" "=Base!B$r"}
 foreach($r in 15..24){foreach($c in 'B','C','D','E','G','H'){Put $overlay "$c$r" "=Base!$c$r"}}
 foreach($c in 'B','C','D','E','F','G'){Put $overlay "${c}44" "=Base!${c}44"}
 foreach($r in 28,29){foreach($c in 'E','F','G','H'){Put $overlay "$c$r" "=Base!$c$r"}}
 foreach($r in 16..24){Put $overlay "N$r" "=(K$r+L$r)*(1-B6)+F$r-G$r-M$r"}
 Put $overlay B15 '=IF(OpenBB!B2>0,(OpenBB!F7-J15-76795)/206455-1,Base!B15)'
 Put $overlay B16 '=IF(OpenBB!B2>0,(OpenBB!G7-J16)/I15-1,Base!B16)'
 Put $overlay M15 '=(I15+J15-IF(OpenBB!B2>0,OpenBB!C17,331839))*H15'
 Put $overlay B84 '=IF(OpenBB!B2>0,OpenBB!B7,Base!B84)'
 Put $overlay B41 '=IF(OpenBB!B2>0,OpenBB!F7,396000)-I15-J15'
 Put $overlay C1 'Linked to Base and OpenBB. Edit assumptions on Base.'
 $overlay.Copy([Type]::Missing,$overlay)
 $house=$w.Sheets.Item($w.Sheets.Count);$house.Name='Rebased'
 Put $house B15 '=Base!B15'
 Put $house B16 '=Base!B16'
 Put $live A35 'Street and Rebased use the refreshed trade date. Street holds consumer sales fixed and fits FY27–28 Agents to consensus.'
 Put $live B30 '=IF(B7>0,Rebased!B12/B7-1,"")'
 Put $live A38 'SEC capital / USD m'
 Band $live A38:D38
 $r=39
 foreach($label in 'Period end','Filed','Cash','Short investments','Current borrowings','Long borrowings','Finance leases','Basic weighted (m)','Diluted weighted (m)'){
   Put $live "A$r" $label;Put $live "B$r" 0;$r++
 }
 $live.Range('B39:B40').NumberFormat='yyyy-mm-dd'
 $r=48
 foreach($label in 'Days since filing period','Diluted proxy (m)','Opening debt','Opening liquidity','Net interest after tax','Debt and lease movement','Buybacks','Dividend paid','Ex-dividend payable','Operating reserve','Estimated debt','Liquidity before FCFF','Rebased Base DCF','Base liquidity','Street liquidity','Base net claims','Street net claims'){
   Put $live "A$r" $label;$r++
 }
 Put $live B48 '=B3-B39'
 Put $live B49 '=C7+B47-B46'
 Put $live B50 '=SUM(B43:B45)'
 Put $live B51 '=B41+B42'
 Put $live B52 '=(B51*Statements!C4-B50*Statements!C3)*(1-Base!B6)*B48/365'
 Put $live B53 '=(Statements!C6-Statements!C7+Statements!C9)*B48/273'
 Put $live B54 '=Statements!C8*B48/273'
 Put $live B55 '=IF(B3>=DATE(2026,12,10),C7*0.98,0)'
 Put $live B56 '=IF(AND(B3>=DATE(2026,11,19),B3<DATE(2026,12,10)),C7*0.98,0)'
 Put $live B57 4000
 Put $live B58 '=B50+B53'
 Put $live B59 '=B51+B52+B53-B54-B55'
 Put $live B60 '=IF(B2>0,Rebased!B12,"Refresh in app")'
 Put $live B61 '=IF(B2>0,B59+Rebased!B78,"")'
 Put $live B62 '=IF(B2>0,B59+Street!B78,"")'
 Put $live B63 '=IF(B2>0,Rebased!B79,"")'
 Put $live B64 '=IF(B2>0,Street!B79,"")'
 $live.Range('B41:B64').NumberFormat='#,##0.00'
 Put $live A66 'Estimate only. Latest SEC common shares plus weighted dilution. Financing spread evenly through June. Dividend estimated at $0.98 per share.'
 Put $live A67 'Only the known November ex-date and December payment are modeled. No later corporate actions inferred.'
 foreach($case in @($house,$overlay)){
   Put $case A1 'Trade date'
   Put $case B1 '=IF(OpenBB!B2>0,OpenBB!B3,DATE(2026,12,16))'
   $case.Range('B1').NumberFormat='yyyy-mm-dd'
   Put $case A7 'Claims before payable / FCFF'
   Put $case B7 '=IF(OpenBB!B2>0,OpenBB!B58+OpenBB!B57-OpenBB!B59,Base!B7)'
   Put $case B8 '=IF(OpenBB!B2>0,OpenBB!B49,Base!B8)'
   Put $case A76 'Pre-FCFF claims'
   Put $case A77 'Unpaid ex-dividend claim'
   Put $case B77 '=IF(OpenBB!B2>0,OpenBB!B56,7279)'
   Put $case A79 'Trade-date claims'
   Put $case A80 'Estimated balances. See OpenBB rows 39–67.'
   Put $case A84 'Reference close'
   Put $case C26 'Actual days'
   Put $case I27 'Full FCFF'
   foreach($n in 28..39){
     $dt=if($n -eq 28){'DATE(2026,12,31)'}elseif($n -eq 29){'DATE(2027,3,31)'}else{"DATE($($n+1997),6,30)"}
     Put $case "B$n" "=MAX(0,$dt-B1)"
     if($n -le 30){
       $days=@(92,90,91)[$n-28]
       Put $case "I$n" "=((K15+L15-45915)*(1-B6)*E$n+(F15-12100)*F$n-(G15-44559)*G$n-(M15+4820)*H$n)"
       Put $case "C$n" "=I$n*MIN(1,B$n/$days)"
     }
   }
   Put $case B78 '=SUM(I28:I30)-SUM(C28:C30)'
 }
 Put $d A31 'OpenBB rebased Base'
 Put $d B31 '=OpenBB!B60'
 Put $d A32 'OpenBB trade date'
 Put $d B32 '=IF(OpenBB!B2>0,OpenBB!B3,"")'
 $d.Range('B32').NumberFormat='yyyy-mm-dd'
 Put $d A29 'OpenBB Street DCF'
 Put $d B29 '=OpenBB!B29'
 Put $d A30 'Forward FY1 P/E indication'
 Put $d B30 '=OpenBB!I14'
 $d.Range('B29:B30').NumberFormat='0.00'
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
