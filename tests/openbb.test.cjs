const assert=require('node:assert/strict');
const {forward,reconcile}=require('../lib/openbb.cjs');
const end='2025-06-30',issued={form:'10-K',accn:'a',filed:'2025-08-01',end,val:100};
const annual={...issued,start:'2024-07-01'};
const usd=(...rows)=>({units:{USD:rows}});
const sec={facts:{'us-gaap':{
 Assets:usd(issued),
 Revenues:usd(annual,{...annual,form:'10-K/A',filed:'2025-09-01',val:120},{...annual,start:'2025-04-01',filed:'2025-10-01',val:15}),
 PaymentsToAcquirePropertyPlantAndEquipment:usd(annual)
}}};
const raw={symbol:'MSFT',income:[{period_ending:end,total_revenue:100}],cashflow:[{period_ending:end,investments_in_property_plant_and_equipment:-100}],
 prices:[{date:end,close:240}],eps:[{symbol:'MSFT',mean:12,currency:'USD',period:'+1y',number_of_analysts:10}]};
const {lines}=reconcile(raw,sec)[0];
assert.equal(lines[0].status,'Review');
assert.equal(lines[0].delta,-20);
assert.equal(lines[4].status,'Missing');
assert.equal(lines.at(-1).status,'Match');
assert.equal(forward(raw,Date.parse(end+'T21:00Z'))[1].pe,20);
assert.equal(forward(raw,Date.parse('2025-08-01'))[1].pe,null);
for(const change of [{mean:0},{currency:'EUR'},{symbol:'AAPL'},{number_of_analysts:0}]){
 assert.equal(forward({...raw,eps:[{...raw.eps[0],...change}]},Date.parse(end+'T21:00Z'))[1].pe,null);
}
console.log('PASS SEC periods, amendments, units, signs and forward estimate controls');
const counts={facts:{dei:{EntityCommonStockSharesOutstanding:{units:{shares:[{end,form:'10-Q',filed:end,val:50}]}}}}};
const company={...raw,sales:[{...raw.eps[0],mean:1000}]};
assert.equal(forward(company,Date.parse(end+'T21:00Z'),counts)[1].ps,12);
counts.facts.dei.EntityCommonStockSharesOutstanding.units.shares[0].filed='2025-07-02';
assert.equal(forward(company,Date.parse(end+'T21:00Z'),counts)[1].ps,null);
const {microsoftCapital}=require('../lib/openbb.cjs');
const facts={};
for(const tag of 'Assets CashAndCashEquivalentsAtCarryingValue ShortTermInvestments LongTermDebtCurrent LongTermDebtNoncurrent FinanceLeaseLiability PropertyPlantAndEquipmentNet Liabilities StockholdersEquity'.split(' '))
 facts[tag]=usd({...issued,val:tag==='Assets'?200:100});
for(const tag of 'RevenueFromContractWithCustomerExcludingAssessedTax OperatingIncomeLoss NetIncomeLoss NetCashProvidedByUsedInOperatingActivities NetCashProvidedByUsedInInvestingActivities NetCashProvidedByUsedInFinancingActivities PaymentsToAcquirePropertyPlantAndEquipment RightOfUseAssetObtainedInExchangeForFinanceLeaseLiability Depreciation AmortizationOfIntangibleAssets'.split(' '))
 facts[tag]=usd(annual);
for(const tag of ['WeightedAverageNumberOfSharesOutstandingBasic','WeightedAverageNumberOfDilutedSharesOutstanding'])
 facts[tag]={units:{shares:[annual]}};
const filing={facts:{'us-gaap':facts}};
assert.equal(microsoftCapital(filing,end),null);
assert.equal(microsoftCapital(filing,issued.filed).fy,2025);
facts.Assets.units.USD.push({...issued,form:'10-Q',end:'2025-09-30',filed:'2025-10-31',accn:'b'});
assert.equal(microsoftCapital(filing,'2025-10-30').annual,true);
assert.equal(microsoftCapital(filing,'2025-10-31'),null);
