from pathlib import Path
import xlsxwriter as x
out=Path(__file__).resolve().parents[1]/'reports'/'WD40-template-build.xlsx'
w=x.Workbook(out); s=w.add_worksheet('Underwriting')
blue=w.add_format({'font_color':'blue','num_format':'0.000'}); num=w.add_format({'num_format':'0.000'}); pct=w.add_format({'num_format':'0.00%'}); head=w.add_format({'bold':True,'bg_color':'#214737','font_color':'white'})
s.set_column('A:A',49);s.set_column('B:K',15);s.freeze_panes(1,1)
inputs=[('WD-40 | USD millions | FY2026 baseline',None),('Reported revenue',687.993),('Reported operating income',108.937),('Reported depreciation and amortization',10.371),('Base annual growth',.04),('Downside annual growth',-.03),('Downside margin haircut (points)',.035),('Cash interest rate',.08),('Max gross debt / EBITDA',4),('Minimum EBITDA / cash interest',3),('Leverage cushion below covenant (turns)',.5),('Sponsor hurdle',.20),('Cash tax rate',.25),('Capital spending / revenue',.09),('Operating NWC / sales',164.53/687.993),('Deal fees / entry EV',.02),('Funded minimum cash',10),('Exit fee / exit EV',.01)]
for i,(label,v) in enumerate(inputs):
 s.write(i,0,label,head if not i else None)
 if v!=None:s.write(i,1,v,blue if i in [1,2,3,8,9,10,16] else w.add_format({'num_format':'0.00%','font_color':'blue'}))
s.write('A19','Coverage cushion above floor (turns)')
s.write('B19',.5,blue)
for row,label in enumerate(['Revenue','EBITDA','D&A','Capex','Change in operating NWC','Cash interest','Cash tax','Cash flow after interest','Closing cash','Leverage headroom ($m)','Coverage headroom ($m)'],21):s.write('A'+str(row),label)
for j,c in enumerate('BCDEFGHIJK'):
 down=j>=5;y=j%5+1;prev=chr(ord(c)-1);g='$B$6' if down else '$B$5';prior='$B$2' if y==1 else prev+'21'
 s.write(c+'20',('Stress ' if down else 'Base ')+str(y),head)
 fs=[prior+'*(1+'+g+')',c+'21*(($B$3+$B$4)/$B$2'+('-$B$7' if down else '')+')',c+'21*$B$4/$B$2',c+'21*$B$14','('+c+'21-'+prior+')*$B$15','$B$33*$B$8','MAX(0,'+c+'22-'+c+'23-'+c+'26)*$B$13',c+'22-SUM('+c+'24:'+c+'27)',('$B$17' if y==1 else prev+'29')+'+'+c+'28',c+'22*$B$9-$B$33',c+'22-'+c+'26*$B$10']
 for n,f in enumerate(fs,21):s.write_formula(c+str(n),'='+f,num)
for row,label,f in [(33,'Debt at maximum bid','=IF(Sizing!B3=1,Sizing!A46,NA())'),(34,'Base exit sponsor proceeds','=MAX(0,F22*B35/(B3+B4)*(1-B18)+F29-B17-B33)'),(35,'Highest EV meeting both return floors','=IF(Sizing!B3=1,MIN(Sizing!N47:O47),NA())'),(36,'Sponsor equity at close','=B35*(1+B16)+B17-B33'),(37,'Base sponsor IRR','=(B34/B36)^(1/5)-1'),(38,'Minimum stress liquidity above floor','=MIN(G29:K29)-B17'),(39,'Feasibility check','=IFERROR(IF(AND(B38>=-0.000001,MIN(B29:F29)>=B17-0.000001,MIN(B30:K31)>=-0.000001,B71>=-0.0000001,B36>0,B80>=B84-1E-10,B37>=B12-0.00000001,B65>=1-0.00000001),"PASS","INFEASIBLE"),"INFEASIBLE")')]:
 s.write('A'+str(row),label,head);s.write_formula('B'+str(row),f,pct if row==37 else num)
for i,t in enumerate(['Source: WD-40 FY2026 Form 10-K, income and cash-flow statements; USD thousands converted to millions.','https://www.sec.gov/Archives/edgar/data/105132/000010513226000091/wdfc-20260831.htm','Blue cells editable. Rows 5–18 are sponsor assumptions. No lender commitment or verified exit comparable.','Cash-free/debt-free entry; interest-only fixed-rate bullet repaid at year-five sale; cash retained; no dividends or management dilution.','Debt ceiling checks entry leverage and both annual paths. Sizing tests liquidity and repayment before selecting debt. If infeasible, do not use the displayed ceiling.','Base return target; downside requires full debt repayment and 1x MOIC. Price is enterprise value, not a per-share offer.'],41):s.write('A'+str(i),t)

# Each annual liquidity constraint is monotone in debt, including the zero-tax floor.
z=w.add_worksheet('Sizing')
z.set_column('A:X',18)
z.write('A1','USD m',head)
z.write('A2','Policy limit')
z.write_formula('B2','=MIN((Underwriting!B3+Underwriting!B4)*(Underwriting!B9-Underwriting!B11),MIN(Underwriting!B22:K22)*MIN(Underwriting!B9-Underwriting!B11,1/(Underwriting!B8*(Underwriting!B10+Underwriting!B19))))',num)
z.write('A3','Valid inputs')
z.write_formula('B3','=--AND(ISNUMBER(Underwriting!B84),Underwriting!B84>0,Underwriting!B84<=1,COUNT(Underwriting!B2:B19)=18,Underwriting!B19>=0,Underwriting!B10+Underwriting!B19>0,Underwriting!B2>0,Underwriting!B3>0,Underwriting!B4>=0,MIN(Underwriting!B5:B6)>-1,MIN(Underwriting!B7:B18)>=0,Underwriting!B8>0,Underwriting!B9>Underwriting!B11,Underwriting!B13<1,Underwriting!B18<1,B2>0,E1>0,H1<1+Underwriting!B16,Underwriting!B53>=0,MIN(D5:M5)>=0)')
z.write_row('A4',['Fundable','Upper bound','Trial debt']+['Base '+str(i) for i in range(1,6)]+['Stress '+str(i) for i in range(1,6)],head)
z.write_formula('B1','=1/(1+Underwriting!B12)^5',num)
z.write_formula('E1','=1+Underwriting!B16-Underwriting!F22*(1-Underwriting!B18)*B1/SUM(Underwriting!B3:B4)',num)
z.write_formula('H1','=Underwriting!K22*(1-Underwriting!B18)/SUM(Underwriting!B3:B4)',num)
z.write_row('N4',['Hurdle EV','1x EV','Debt lower','Debt upper','Debt trial','Equity buffer','Stress 1','Stress 2','Stress 3','Stress 4','Stress 5'],head)
def trial_row(n):
    for j,c in enumerate('BCDEFGHIJK'):
        prev='0' if j%5==0 else chr(67+j)+str(n)
        interest=f'C{n}*Underwriting!B8'
        z.write_formula(chr(68+j)+str(n),f'={prev}+Underwriting!{c}22-Underwriting!{c}24-Underwriting!{c}25-{interest}-MAX(0,Underwriting!{c}22-Underwriting!{c}23-{interest})*Underwriting!B13',num)
    z.write_formula(f'N{n}',f'=(C{n}-Underwriting!B17+(H{n}-C{n})*$B$1)/$E$1',num)
    available=f'(M{n}-Underwriting!B17)'
    z.write_formula(f'O{n}',f'=MAX({available}/(1+Underwriting!B16),({available}-H1*SUM(Underwriting!B3:B4)*Underwriting!B53)/(1+Underwriting!B16-H1))',num)

for n in range(5,48):
    prev=n-1
    accept=f'AND(MIN(D{prev}:M{prev})>=0,N{prev}<=O{prev},C{prev}<=(1-Underwriting!B84)*(N{prev}*(1+Underwriting!B16)+Underwriting!B17),1/B1>1+5*Underwriting!B8*(1-Underwriting!B13))'
    z.write_formula('A'+str(n),'=0' if n==5 else f'=IF({accept},C{prev},A{prev})',num)
    z.write_formula('B'+str(n),'=B2' if n==5 else f'=IF({accept},B{prev},C{prev})',num)
    z.write_formula('C'+str(n),'=A46' if n==47 else '=0' if n==5 else '=B2' if n==6 else f'=(A{n}+B{n})/2',num)
    trial_row(n)
    if n==47:
        break
    prev=n-1
    ok=f'AND(S{prev}>=0,MIN(D{prev+45}:M{prev+45})>=0)'
    z.write_formula(f'P{n}','=0' if n==5 else f'=IF({ok},R{prev},P{prev})',num)
    z.write_formula(f'Q{n}','=B2' if n==5 else f'=IF({ok},Q{prev},R{prev})',num)
    z.write_formula(f'R{n}',f'=(P{n}+Q{n})/2',num)
    capacity=n+45
    z.write_formula(f'C{capacity}',f'=R{n}',num)
    trial_row(capacity)
    z.write_formula(f'S{n}',f'=(MIN(N{capacity}:O{capacity})*(1+Underwriting!B16)+Underwriting!B17)*(1-Underwriting!B84)-R{n}',num)
z.write('A48','A46 sizes debt at maximum bid. P46 maximizes debt across feasible bids. Rows 50-91 test both cash paths.')
z.write_formula('C92','=P46',num)
trial_row(92)
s.write('A84','Minimum sponsor equity / total uses')
s.write('B84',.30,w.add_format({'font_color':'blue','num_format':'0.00%'}))
s.write('A80','Sponsor equity / total uses')
s.write_formula('B80','=B36/B58',pct)
s.write('A81','Maximum debt at selected floor')
s.write_formula('B81','=Sizing!P46',num)
s.write('A82','EV at maximum debt')
s.write_formula('B82','=MIN(Sizing!N92:O92)',num)
s.write('A83','Sponsor equity at maximum debt')
s.write_formula('B83','=B82*(1+B16)+B17-B81',num)
s.write('A48','Purchase price and exit | USD millions',head)
for n,(label,v) in enumerate([('Cash at Aug 31',70.607),('Borrowings at Aug 31',86.049),('FY diluted shares m',13.497),('Dec 16 close USD',222.53),('Stress exit compression (turns)',1)],49):
    s.write('A'+str(n),label)
    s.write('B'+str(n),v,blue)
metrics=[
('Entry multiple','=B35/(B3+B4)'),
('Equity offer proxy','=B35+B49-B50'),
('Price / diluted share','=B55/B51'),
('Premium / (discount)','=B56/B52-1'),
('Total uses','=B35*(1+B16)+B17'),
('Sources less uses','=B36+B33-B58'),
('Minimum stress leverage cushion','=B9-B33/MIN(G22:K22)'),
('Minimum stress coverage cushion','=IF(B33=0,"N/A",MIN(G22:K22)/(B33*B8)-B10)'),
('Base MOIC','=B34/B36'),
('Stress exit multiple','=MAX(0,B54-B53)'),
('Stress proceeds','=IF(B71<1E-8,0,B71)'),
('Stress MOIC','=B64/B36'),
('Stress IRR','=B65^(1/5)-1'),
('EBITDA growth contribution','=(F22-B3-B4)*B54'),
('Cash accumulation','=F29-2*B17'),
('Entry and exit costs','=-B35*B16-F22*B54*B18'),
('Return bridge residual','=B34-B36-SUM(B67:B69)'),
('Stress equity after cash reserve','=K22*B63*(1-B18)+K29-B17-B33'),
('Market EV at proxy share count','=B52*B51+B50-B49'),
('IRR at market EV, flat multiple','=(MAX(0,F22*B72/(B3+B4)*(1-B18)+F29-B17-B33)/(B72*(1+B16)+B17-B33))^(1/5)-1')]
for n,(label,f) in enumerate(metrics,54):
    s.write('A'+str(n),label)
    s.write_formula('B'+str(n),f,pct if n in (57,66,73) else num)
s.write('A75','NWC proxy = (122.657 receivables + 83.292 inventory - 41.419 payables) / 687.993 sales.')
s.write('A76','https://stockanalysis.com/stocks/wdfc/history/')
s.write('A77','Annual maintenance tests before sale. Sizing requires full repayment from net stress proceeds plus retained cash, excluding the operating floor at sale.')
s.write('A78','Price proxy uses August balances and weighted shares. Confirm closing cash, debt, awards and refinancing costs.')
w.close()
# Independent forward return search for the published case.
import json
import shutil

def project(growth, haircut, debt):
    sales = 687.993
    cash = 10
    for year in range(5):
        prior = sales
        sales *= 1 + growth
        profit = sales * (108.937 / 687.993 - haircut)
        ebitda = profit + sales * 10.371 / 687.993
        interest = debt * .08
        cash += ebitda - interest - max(0, profit - interest) * .25
        cash -= sales * .025 + (sales - prior) * 164.53 / 687.993
        if cash < 10 or debt > 3.5 * ebitda or interest * 3.5 > ebitda:
            return None
    return ebitda, cash

def ceiling(feasible):
    low, high = 0, 5000
    for _ in range(70):
        trial = (low + high) / 2
        if feasible(trial):
            low = trial
        else:
            high = trial
    return low

def bid_at(debt):
    earnings, cash = project(.04, 0, debt)
    stress, downside = project(-.02, .035, debt)
    def clears(ev):
        equity = ev * 1.02 + 10 - debt
        base = earnings * ev / 119.308 * .99 + cash - 10 - debt
        recovery = stress * max(0, ev / 119.308 - 1) * .99 + downside - 10 - debt
        return base >= equity * 1.2**5 and recovery >= equity
    price = ceiling(clears)
    return price if debt <= .70 * (1.02 * price + 10) else -debt

limit = ceiling(lambda d: project(-.02,.035,d) and project(.04,0,d))
debt = ceiling(lambda d: d <= limit and bid_at(d) >= bid_at(max(0,d-.00001)))
bid = bid_at(debt)
result = dict(price=round(bid,2), debt=round(debt,2), multiple=round(bid/119.308,2),
              offer=round((bid-15.442)/13.497,2))
root = out.parents[1]
(root/'js'/'wd40-result.js').write_text('export default '+json.dumps(result)+';\n')
shutil.copyfile(out, root/'examples'/out.name)
print(result)


# Share the exact Excel formulas with the browser export.
from xml.etree import ElementTree as ET
from zipfile import ZipFile

def worksheet_rows(archive, index, strings):
    sheet = ET.fromstring(archive.read(f'xl/worksheets/sheet{index}.xml'))
    rows = []
    for row in sheet.findall('.//{*}row'):
        while len(rows) < int(row.get('r')):
            rows.append([])
        for cell in row.findall('{*}c'):
            column = ord(cell.get('r')[0]) - ord('A')
            while len(rows[-1]) < column:
                rows[-1].append(None)
            formula = cell.findtext('{*}f')
            value = cell.findtext('{*}v')
            if formula:
                entry = {'f': formula}
            elif cell.get('t') == 's':
                entry = strings[int(value)]
            else:
                entry = float(value)
            rows[-1].append(entry)
    return rows

with ZipFile(out) as archive:
    strings = [''.join(item.itertext()) for item in ET.fromstring(archive.read('xl/sharedStrings.xml'))]
    rows = [worksheet_rows(archive, i, strings) for i in (1,2)]
(root/'js'/'wd40-template.js').write_text('export default '+json.dumps(rows)+';')