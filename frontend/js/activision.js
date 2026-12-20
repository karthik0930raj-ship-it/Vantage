import { xlsxBuild } from './office.js';

// All monetary amounts and share counts in millions, except per-share figures.
export const fields = [
  ['Purchase consideration',75408],['Debt funding %',0],['Stock funding %',0],
  ['Issue price ($)',330],['New debt rate %',5.5],['Cash yield lost %',4],
  ['Marginal tax %',21],['Annual cost savings',500],['Incremental sales',300],
  ['Contribution margin %',40],['Year 1 realization %',50],['Year 1 integration costs',400],
  ['Marketing life (years)',24],['Technology life (years)',4],['Customer life (years)',4],
  ['Legacy annual amortization removed',13]
];
export const defaults = fields.map(f=>f[1]);
export const sources = [
  ['Microsoft FY23 • statements','https://www.microsoft.com/investor/reports/ar23/'],
  ['Microsoft FY25 • Note 7, final allocation','https://www.microsoft.com/investor/reports/ar25/'],
  ['Activision FY22 • net income','https://www.sec.gov/Archives/edgar/data/718877/000162828023004842/atvi-20221231.htm'],
  ['Activision H1 2023 and H1 2022','https://www.sec.gov/Archives/edgar/data/718877/000162828023026269/atvi-20230630.htm']
];
export const notes = [
  'Closed October 13, 2023, primarily cash. All funding mixes are illustrative. Amounts in USD millions except EPS and share price.',
  'June 2023 Microsoft balances plus final acquired fair values. Target book equity is eliminated. Cash includes short-term investments.',
  'Full-year June 2023 earnings held flat. Run rate assumes full synergies and no integration charge during the same amortization period.',
  'Straight-line amortization by class. Legacy PPA reversal = FY22 13 + H1 2023 4 less H1 2022 4. Tax effects include deferred taxes, not cash deductions.',
  'Funding rates, issue price, savings, sales lift, realization and integration costs are assumptions. No issuance fees or debt repricing.',
  'Rows 74–81 reconcile to FY23 Note 7 pro forma income (FY25 report). Rows 85–86 are separate sensitivities on the residual, not reported adjustments.',
  'Edit blue inputs. Enter percentage points (25 means 25%). Debt plus stock must be at most 100%. Use results only when checks are zero.'
];
export const cases = ['Custom','All cash','All debt','All stock','50/25/25'];

export function scenario(inputs=defaults,index=0){
  const v=inputs.slice();
  if(index) [v[1],v[2]]=[[0,0],[100,0],[0,100],[25,25]][index-1];
  if(v.length!==fields.length || fields.some(([label],i)=>!Number.isFinite(v[i]) || v[i]<0 ||
    (label.endsWith('%') && v[i]>100)) || v[1]+v[2]>100 || !v[3] || v[6]>=100 ||
    v.slice(12,15).some(n=>n<1) || v[0]<24407 || v[0]*(1-(v[1]+v[2])/100)>111262)
    throw Error('Check funding, consideration, tax, issue price and lives. Cash cannot exceed buyer liquidity. Bargain purchases are excluded.');
  const rows=[];
  const line=(label,value,formula,percent=false)=>rows.push({label,value,formula,percent});
  const section=label=>line(label);
  section('MSFT + ACTIVISION  /  USD m');
  fields.forEach(([label],i)=>line(label,v[i],index && ![1,2].includes(i)?'$B'+(i+2):undefined));
  const [price,debtPct,stockPct,issue,rate,yieldLost,tax,savings,sales,margin,ramp,cost,marketing,tech,customer,legacy]=v;
  const debt=price*debtPct/100,stock=price*stockPct/100,cash=price-debt-stock;
  section('01   Funding');
  line('Buyer cash used',cash,'@2-@20-@21');
  line('New debt',debt,'@2*@3/100');
  line('New stock',stock,'@2*@4/100');
  line('Shares issued (m)',stock/issue,'@21/@5');
  line('Sources less uses',cash+debt+stock-price,'ROUND(@19+@20+@21-@2,6)');
  section('02   Final fair values • FY25 Note 7');
  line('Cash acquired',12976);
  line('Other assets acquired',2503);
  line('Marketing rights',11619);
  line('Technology',9689);
  line('Customer relationships',661);
  line('Assumed debt',2799);
  line('Long-term tax liability',1946);
  line('Deferred tax liability',4676);
  line('Other liabilities',3620);
  const net=12976+2503+21969-2799-1946-4676-3620;
  line('Net identifiable assets',net,'SUM(@25:@29)-SUM(@30:@33)');
  line('Residual goodwill',price-net,'@2-@34');
  const amort=11619/marketing+9689/tech+661/customer-legacy;
  line('Net annual amortization',amort,'@27/@14+@28/@15+@29/@16-@17');
  section('03   Full-year earnings bridge');
  line('Microsoft FY23 net income',72361);
  line('Microsoft diluted shares (m)',7472);
  line('Activision FY22 net income',1513);
  line('Add H1 2023',1328);
  line('Less H1 2022',675);
  const target=1513+1328-675,shares=7472+stock/issue,eps=72361/7472;
  line('Target LTM net income',target,'@40+@41-@42');
  line('Standalone EPS',eps,'@38/@39');
  line('Combined diluted shares (m)',shares,'@39+@22');
  const interest=debt*rate/100,lost=cash*yieldLost/100,synergy=savings+sales*margin/100;
  const burden=interest+lost+amort,after=1-tax/100;
  line('Incremental interest',interest,'@20*@6/100');
  line('Lost treasury income',lost,'@19*@7/100');
  line('Full annual EBIT synergies',synergy,'@9+@10*@11/100');
  line('Realized EBIT synergies',synergy*ramp/100,'@48*@12/100');
  const adj=synergy*ramp/100-cost-burden;
  line('Year 1 pretax adjustment',adj,'@49-@13-@46-@47-@36');
  line('Tax benefit / (expense)',-adj*tax/100,'-@50*@8/100');
  const income=72361+target+adj*after,run=(72361+target+(synergy-burden)*after)/shares;
  line('Year 1 net income',income,'@38+@43+@50+@51');
  line('Year 1 EPS',income/shares,'@52/@45');
  line('Year 1 accretion / (dilution)',income/shares/eps-1,'@53/@44-1',true);
  line('Run-rate EPS',run,'(@38+@43+(@48-@46-@47-@36)*(1-@8/100))/@45');
  line('Run-rate accretion / (dilution)',run/eps-1,'@55/@44-1',true);
  line('Break-even realized Y1 EBIT synergy',cost+burden+(eps*stock/issue-target)/after,'@13+@46+@47+@36+(@44*@22-@43)/(1-@8/100)');
  line('EPS vs disclosed FY23 pro forma',income/shares-9.55,'@53-9.55');
  section('04   Combined opening balance sheet');
  line('Cash and short-term investments',111262+12976-cash,'111262+@25-@19');
  line('Goodwill',67886+price-net,'67886+@35');
  line('Intangibles',9366+21969,'9366+SUM(@27:@29)');
  line('Other assets',411976-111262-67886-9366+2503,'411976-111262-67886-9366+@26');
  const total=(first,last)=>rows.slice(first-1,last).reduce((sum,r)=>sum+r.value,0);
  line('Total assets',total(60,63),'SUM(@60:@63)');
  line('Debt including current maturities',47237+2799+debt,'5247+41990+@30+@20');
  line('Long-term and deferred taxes',25560+433+1946+4676,'25560+433+@31+@32');
  line('Remaining liabilities',205753-47237-25560-433+3620,'205753-5247-41990-25560-433+@33');
  line('Total liabilities',total(65,67),'SUM(@65:@67)');
  line('Equity including share issuance',206223+stock,'206223+@21');
  line('Liabilities and equity',total(68,69),'@68+@69');
  line('Balance sheet residual',rows[63].value-rows[69].value,'ROUND(@64-@70,6)');
  line('Invalid inputs (1 = stop)',0,'IF(OR(COUNT(@2:@17)<>16,MIN(@2:@17)<0,@3+@4>100,@5<=0,MAX(@6:@7,@11:@12)>100,@8>=100,MIN(@14:@16)<1,@35<0,@19>111262),1,0)');
  section('05   FY23 pro forma reconciliation');
  line('Reported pro forma net income',71383);
  line('Implied net adjustment vs combined',71383-72361-target,'@74-@38-@43');
  line('Modeled net adjustment',adj*after,'@50+@51');
  line('Income delta per modeled share',(71383-income)/shares,'(@75-@76)/@45');
  line('Reverse modeled dilution at filed NI',71383/7472-71383/shares,'@74/@39-@74/@45');
  line('Share basis / rounding to disclosure',9.55-71383/7472,'9.55-@74/@39');
  line('Bridged EPS',9.55,'@53+SUM(@77:@79)');
  line('Residual vs disclosed EPS',0,'ROUND(@80-9.55,8)');
  section('06   Income variance • USD m')
  line('Legacy PPA benefit after tax',legacy*after,'@17*(1-@8/100)')
  line('Published less modeled income',71383-income,'@74-@52')
  line('If integration expense excluded',71383-income-cost*after,'@84-@13*(1-@8/100)')
  line('If no lost yield instead',71383-income+(-lost)*after,'@84-@47*(1-@8/100)')
  return rows;
}

export function mergerWorkbook(inputs=defaults){
  const columns=cases.map((_,i)=>scenario(inputs,i));
  const title=text=>({text,style:1});
  const rows=columns[0].map(({label,value},r)=>[
    value===undefined?title(label):label,
    ...columns.map((col,i)=>{
      if(value===undefined)return title(cases[i]);
      const cell=col[r],letter='BCDEF'[i];
      if(!i && r<=16)return {number:cell.value,style:2};
      const formula=cell.formula || (i && r>16?'$B'+(r+1):null);
      if(!formula)return cell.value;
      const raw=formula.replaceAll('@',letter);
      return {f:r>=51 && r<=57?'IF('+letter+'72=0,'+raw+',NA())':raw,
        v:cell.value,style:cell.percent?4:5};
    })
  ]);
  return xlsxBuild([{name:'Merger',rows,widths:[44,18,18,18,18,18]},
    {name:'Basis',widths:[144],rows:[[title('Microsoft × Activision Blizzard   /   Model guide')],...notes.map(n=>[n]),
      ['50/25/25 = cash / debt / stock. Debt and stock percentages apply to gross consideration.'],
      ['Buyer balance sheet inputs appear directly in Merger rows 60–67. All other liabilities exclude taxes and debt shown separately.'],
      ...sources.flatMap(([label,url])=>[[title(label)],[url]])]}]);
}
