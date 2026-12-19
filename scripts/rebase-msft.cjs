/* USD millions, shares millions. Preserve the historical underwriting separately. */
const fs=require('node:fs'),assert=require('node:assert/strict');
const model=require('../reports/MSFT-ISSUER-MODEL.json');
const trade='2026-12-16', quote=422.29, street=396000;
const source='https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/msft-20260930.htm';
const estimates='https://kaplio.com/ticker/MSFT/estimates';
const recast=[
 {segment:'Agents and Infra',sales:76795,priorSales:61672,ebit:40558,priorEbit:32718},
 {segment:'Devices and Consumer',sales:15484,priorSales:16001,ebit:5357,priorEbit:5243}
];
for(const [key,total] of Object.entries({sales:92279,priorSales:77673,ebit:45915,priorEbit:37961}))assert.equal(recast.reduce((a,r)=>a+r[key],0),total);
const claims=4391+31090+70973-(64509-4000);
const shares = 7446;
const annual = 'https://www.sec.gov/Archives/edgar/data/789019/000119312526436149/msft-ex99_1.htm';
const priorAgents = 268127 - 61672;
const priorDevices = 63712 - 16001;
const wcRelease = 17104 - 436 - 1903 + 525 - 5942 - 4528;
const additions = 39367 + 5192;
const sum = (rows,key) => rows.reduce((total,row)=>total+row[key],0);
function forecast(c, growth, deviceGrowth, margin, deviceMargin) {
  const {tax,wacc} = c.parameters;
  const discount = end => (1+wacc)**((Date.parse(trade)-Date.parse(end))/31536000000);
  const flows = [];
  const years = [];

  const q1 = 45915*(1-tax)+12100+wcRelease-additions;
  let agents = 76795 + priorAgents*(1+growth);
  let devices = 15484 + priorDevices*(1+deviceGrowth);
  for (const [i,row] of c.rows.entries()) {
    if (i) {

      agents *= 1 + growth + (0.05-growth)*i/(c.rows.length-1);
      devices *= 1 + deviceGrowth + (0.02-deviceGrowth)*i/(c.rows.length-1);
    }
    const agentsEbit = i ? agents*margin : 40558+(agents-76795)*margin;
    const devicesEbit = i ? devices*deviceMargin : 5357+(devices-15484)*deviceMargin;
    const revenue = agents+devices;
    const ebit = agentsEbit+devicesEbit;
    const deltaNwc = 0.01*(revenue-(years.at(-1)?.revenue ?? 331839));
    const fcff = ebit*(1-tax)+row.da-row.capex-deltaNwc;
    years.push({year:row.fiscalYear,agents,devices,agentsEbit,devicesEbit,revenue,ebit,deltaNwc,da:row.da,capex:row.capex,fcff});
    if (i) {
      flows.push({end:row.fiscalYear+'-06-30',fcff});
      continue;
    }
    for (const [j,end] of ['2026-12-31','2027-03-31','2027-06-30'].entries()) {
      const operating = (ebit-45915)*(1-tax)*[0.33,0.31,0.36][j];
      const da = (row.da-12100)*[0.30,0.33,0.37][j];
      const capex = (row.capex-additions)*[0.32,0.33,0.35][j];
      const wc = (deltaNwc+wcRelease)*[0.25,0.25,0.50][j];
      const full = operating+da-capex-wc;
      flows.push({end,operating,da,capex,wc,full,fcff:full*(j===0?15/92:1)});
    }
    assert.ok(Math.abs(sum(flows,'full')+q1-fcff)<1e-6);
  }
  const last = years.at(-1);
  const tv = c.tv*last.revenue/c.rows.at(-1).revenue;
  const pvTerminal = tv*discount(flows.at(-1).end);
  const ev = flows.reduce((total,row)=>total+row.fcff*discount(row.end),pvTerminal);
  return {growth,deviceGrowth,margin,deviceMargin,tax,wacc,q1,years,flows,tv,pvTerminal,ev,perShare:(ev-claims)/shares};
}
const growth = (model.base.rows[0].revenue-92279-priorDevices)/priorAgents-1;
const base = forecast(model.base,growth,0,.49,.28);
const down = forecast(model.downside,growth-.08,-.05,.40,.23);
const up = forecast(model.upside,growth+.05,.03,.53,.32);
const first = base.years[0];
const bridge = [-.05,0,.05].map(change=>{
  const deviceGap = priorDevices*change;
  return {change,deviceGap,agentsGap:street-first.revenue-deviceGap};
});
assert.ok(down.perShare<base.perShare && base.perShare<up.perShare);
assert.ok(Math.abs(first.revenue-model.base.rows[0].revenue)<1e-6);
const f = n=>n.toFixed(2);
const bn = n=>f(n/1000);
const memo = `# Microsoft | December 16, 2026
Base $ ${f(base.perShare)} per share versus $422.29 close (${f(100*(base.perShare/quote-1))}%). Downside $ ${f(down.perShare)}, upside $ ${f(up.perShare)}. Terminal value contributes ${f(100*base.pvTerminal/base.ev)}% of base EV. Independent review pending.

## Revenue bridge in USD billions
[December 16 consensus](${estimates}) reports $396bn consolidated. Holding Devices and Consumer flat year over year for Q2–Q4 after its Q1 decline gives FY27 sales of $${bn(first.devices)}bn. Preserving the original $${bn(first.revenue)}bn house total implies Agents and Infra sales of $${bn(first.agents)}bn and ${f(100*growth)}% remaining growth versus Q1 growth of 24.5%. Matching consensus with identical consumer assumptions requires ${f(100*((street-92279-priorDevices)/priorAgents-1))}% Agents and Infra growth. The allocation is inferred. Published segment estimates were unavailable.

|Assumed Street consumer growth Q2–Q4 YoY|Agents gap|Consumer gap|
|---|---:|---:|
${bridge.map(r=>'|'+100*r.change+'%|'+bn(r.agentsGap)+'|'+bn(r.deviceGap)+'|').join('\n')}

[Recast FY26](${annual}) sales 268.127 + 63.712 = 331.839 and EBIT 136.365 + 18.872 = 155.237. [Q1 filing](${source}) sales 76.795 + 15.484 = 92.279 and EBIT 40.558 + 5.357 = 45.915.

|FY|Agents sales|Consumer sales|Agents EBIT|Consumer EBIT|FCFF|
|---|---:|---:|---:|---:|---:|
${base.years.map(y=>'|'+y.year+'|'+[y.agents,y.devices,y.agentsEbit,y.devicesEbit,y.fcff].map(bn).join('|')+'|').join('\n')}

## Cash flow and review
Q1 normalized FCFF of $${bn(base.q1)}bn uses EBIT after 20% house tax plus 11.1 depreciation, 1.0 intangible amortization and ${bn(wcRelease)} operating working capital release less 39.367 cash PP&E and 5.192 lease additions. Working capital includes receivables, inventories, other current assets, payables, deferred revenue and other current liabilities. Annual investment equals 1% of incremental sales. Q2–Q4 reverse the release and fund annual needs. Remaining EBIT, D&A, additions and working capital use assumed quarterly weights of 33/31/36, 30/33/37, 32/33/35 and 25/25/50 percent. Only 15/92 of Q2 enters the DCF. Verify seasonality and pre-trade cash changes.

September net claims are $45.945bn including finance leases and excluding $4bn restricted investments. Q1 reported diluted weighted shares of 7,446m include 20m dilutive awards. Verify December debt, cash, repurchases and award-level dilution. Exact trade-date diluted shares remain unavailable.

Base margins of 49% and 28% from Q2 allow for infrastructure and consumer pressure versus FY26. Growth fades linearly to 5% and 2% by FY36. Downside and upside shift initial growth by −8/+5 points for Agents and −5/+3 for Consumer with respective margins of 40/23 and 53/32 percent. Review these judgments, inherited annual capital spending and depreciation, and terminal economics. Terminal value scales with final revenue at each original scenario's terminal conversion and discount assumptions. Reconcile the $422.29 close independently.
`;
fs.writeFileSync('reports/MSFT-TRADE-DATE.md',memo);

console.log(memo.slice(0,880));

const prior = model.base;
const firstOld = prior.rows[0];
const oldQ1 = 45915*(1-prior.parameters.tax)+firstOld.da/4-additions-firstOld.deltaNwc/4;
const oldShares = 7446.194552;
const pv = (amount,end) => amount / Math.pow(1+prior.parameters.wacc,
  (Date.parse(end)-Date.parse(trade))/86400000/365);
const oldStub = pv((firstOld.fcff-oldQ1)*196/273,'2027-06-30');
const oldLater = prior.rows.slice(1).reduce((v,r)=>v+pv(r.fcff,r.fiscalYear+'-06-30'),0);
const oldTerminal = pv(prior.tv,'2036-06-30');
const opening = (oldStub+oldLater+oldTerminal-claims)/oldShares;
assert.equal(opening.toFixed(2),'366.69');
function verify(scenario,original) {
  const {terminalGrowth:g,terminalRoic:roic,terminalEbitMargin:margin,wacc,tax}=original.parameters;
  assert.ok(wacc>g && roic>g);
  const terminalRevenue = scenario.years.at(-1).revenue*(1+g);
  const terminalCash = terminalRevenue*margin*(1-tax)*(1-g/roic);
  const terminal = terminalCash/(wacc-g);
  const periods = scenario.flows.map((flow,i)=>{
    const year = scenario.years[i-2];
    const cash = i<3 ? (flow.operating+flow.da-flow.capex-flow.wc)*(i===0?15/92:1)
      : (year.agentsEbit+year.devicesEbit)*(1-tax)+year.da-year.capex-year.deltaNwc;
    const days = (Date.parse(flow.end)-Date.parse(trade))/86400000;
    return {days,cash,present:cash/Math.pow(1+wacc,days/365)};
  });
  const terminalPv = terminal/Math.pow(1+wacc,periods.at(-1).days/365);
  const value = (sum(periods,'present')+terminalPv-45945)/7446;
  assert.ok(Math.abs(value-scenario.perShare)<1e-8);
  return {g,roic,margin,terminalRevenue,terminalCash,terminal,periods,terminalPv,value};
}
for(const [scenario,original] of [[base,prior],[down,model.downside],[up,model.upside]]) {
  scenario.check=verify(scenario,original);
}
const periods=base.check.periods;
const changes=[
  ['FY27 cash flow and timing',(sum(periods.slice(0,3),'present')-oldStub)/oldShares],
  ['FY28–36 operating cash flows',(sum(periods.slice(3),'present')-oldLater)/oldShares],
  ['Terminal revenue reset',(base.check.terminalPv-oldTerminal)/oldShares],
  ['Share denominator',base.perShare-(base.ev-claims)/oldShares]
];
assert.ok(Math.abs(opening+changes.reduce((v,row)=>v+row[1],0)-base.perShare)<1e-8);
const output={trade,quote,street,recast,claims,shares,source,annual,estimates,bridge,base,down,up,opening,changes};
fs.writeFileSync('js/msft-data.js','// Generated by scripts/rebase-msft.cjs\nexport default '+JSON.stringify(output,null,2)+';\n');
fs.writeFileSync('reports/MSFT-TRADE-DATE.json',JSON.stringify(output,null,2));
fs.appendFileSync('reports/MSFT-TRADE-DATE.md','\n## Sequential bridge per share\n\nOpening $'+f(opening)+'\n\n'+changes.map(([name,n])=>'- '+name+' '+n.toFixed(4)).join('\n')+'\n\nClosing $'+f(base.perShare)+'. Claims and WACC held constant. The small denominator change reflects a switch in measurement basis.\n');
console.log(changes);
