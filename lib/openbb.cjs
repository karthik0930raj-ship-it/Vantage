const {execFile}=require('node:child_process');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const fields=[
 ['income','Revenue','total_revenue','RevenueFromContractWithCustomerExcludingAssessedTax|Revenues|SalesRevenueNet'],
 ['income','Operating income','operating_income','OperatingIncomeLoss'],
 ['income','Net income','net_income','NetIncomeLoss'],
 ['income','Diluted EPS','diluted_earnings_per_share','EarningsPerShareDiluted'],
 ['balance','Assets','total_assets','Assets'],
 ['balance','Common equity','total_common_equity','StockholdersEquity'],
 ['balance','Cash','cash_and_cash_equivalents','CashAndCashEquivalentsAtCarryingValue'],
 ['cashflow','Operating cash flow','operating_cash_flow','NetCashProvidedByUsedInOperatingActivities'],
 ['cashflow','Investing cash flow','investing_cash_flow','NetCashProvidedByUsedInInvestingActivities'],
 ['cashflow','Financing cash flow','financing_cash_flow','NetCashProvidedByUsedInFinancingActivities'],
 ['cashflow','PP&E purchases','investments_in_property_plant_and_equipment','PaymentsToAcquirePropertyPlantAndEquipment']
];
function reconcile(raw,sec){
 const facts=sec?.facts?.['us-gaap']||{};
 const periods=new Set();
 const series=fields.map(([group,label,key,tags])=>{
   const unit=label==='Diluted EPS'?'USD/shares':'USD';
   const annual=tags.split('|').flatMap(tag=>(facts[tag]?.units?.[unit]||[]).filter(f=>{
     const days=(Date.parse(f.end)-Date.parse(f.start))/86400000;
     return /^10-K(\/A)?$/.test(f.form)&&Number.isFinite(f.val)&&(group==='balance'?!f.start:days>=350&&days<=380);
   }).map(f=>({...f,tag}))).sort((a,b)=>b.filed.localeCompare(a.filed));
   for(const f of annual)periods.add(f.end);
   for(const r of raw[group]||[])if(r.period_ending)periods.add(r.period_ending.slice(0,10));
   return {group,label,key,unit,annual};
 });
 return [...periods].sort().reverse().slice(0,3).map(end=>({end,lines:series.map(({group,label,key,unit,annual})=>{
   const f=annual.find(f=>f.end===end);
   const value=raw[group]?.find(r=>r.period_ending?.slice(0,10)===end)?.[key];
   const vendor=Number.isFinite(value)?(key==='investments_in_property_plant_and_equipment'?Math.abs(value):value):null;
   const delta=f&&vendor!==null?vendor-f.val:null;
   const status=delta===null?'Missing':Math.abs(delta)<=(unit==='USD'?1:0.005)?'Match':'Review';
   return {group,label,unit,vendor,sec:f?.val??null,delta,status,tag:f?.tag,filed:f?.filed,accession:f?.accn};
 })}));
}
function forward(raw,now,sec){
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 const hour=Number(new Intl.DateTimeFormat('en-US',{hour:'numeric',hourCycle:'h23',timeZone:'America/New_York'}).format(now));
 const close=raw.prices?.filter(r=>r.close>0&&(r.date<today||r.date===today&&hour>=16)).sort((a,b)=>b.date.localeCompare(a.date))[0];
 const age=now-Date.parse(close?.date);
 const fresh=age>=0&&age<=7*86400000;
 const shareFacts=sec?.facts?.dei?.EntityCommonStockSharesOutstanding?.units?.shares||[];
 const shares=shareFacts.filter(f=>['10-Q','10-K'].includes(f.form)&&f.val>0&&f.filed<=close?.date&&f.end<=close?.date&&now-Date.parse(f.end)<130*86400000).sort((a,b)=>b.end.localeCompare(a.end))[0];
 return ['0y','+1y'].map(period=>{
   const estimate=k=>raw[k]?.find(e=>e.period===period&&e.symbol===raw.symbol);
   const eps=estimate('eps'),sales=estimate('sales');
   const ok=e=>e?.mean>0&&e.number_of_analysts>0&&e.currency==='USD';
   return {period,price:close?.close,date:close?.date,eps:ok(eps)?eps:null,sales:ok(sales)?sales:null,
     shares:shares?.val,shareDate:shares?.end,
     ps:fresh&&ok(sales)&&shares?close.close*shares.val/sales.mean:null,
     pe:fresh&&ok(eps)?close.close/eps.mean:null,
     reason:!fresh?'Missing or stale close':!ok(eps)?'Missing EPS coverage':!ok(sales)?'Missing sales coverage':!shares?'No recent SEC share count':null};
 });
}
function worker(symbol){
 const exe=process.env.OPENBB_PYTHON||path.join(root,'tmp','obb',process.platform==='win32'?'Scripts/python.exe':'bin/python');
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(PATH|SYSTEMROOT|TEMP|TMP|HOME|USERPROFILE|LOCALAPPDATA|APPDATA|WINDIR|LANG|SSL_CERT_FILE)$/i.test(k)));
 return new Promise(resolve=>execFile(exe,[path.join(root,'scripts/openbb_import.py'),symbol],{env,timeout:60000,windowsHide:true},(err,out)=>{
   if(!err)try{const data=JSON.parse(out.trim().split('\n').at(-1));if(data.symbol===symbol)return resolve(data);}catch{}
   resolve({symbol,errors:[err?.code==='ENOENT'?'OpenBB not installed':'OpenBB worker unavailable']});
 }));
}
module.exports={worker,forward,reconcile};
// Match every balance and the earnings dilution to one filing available at the close.
function microsoftCapital(sec,date){
 const g=sec?.facts?.['us-gaap'];
 const latest=g?.Assets?.units.USD.filter(f=>/^10-[KQ](\/A)?$/.test(f.form)&&f.filed<=date&&f.end<=date)
   .sort((a,b)=>b.end.localeCompare(a.end)||b.filed.localeCompare(a.filed))[0];
 if(!latest)return null;
 const {end,filed,accn:accession,form}=latest;
 const month=+end.slice(5,7),year=+end.slice(0,4),annual=form.startsWith('10-K');
 if(![3,6,9,12].includes(month)||annual!==(month===6))return null;
 const fy=year+Number(month>6),start=(fy-1)+'-07-01';
 const read=(tag,from,unit='USD')=>g[tag]?.units[unit]?.find(f=>f.accn===accession&&f.end===end&&f.start===from)?.val/1e6;
 const wc=['AccountsReceivable','Inventories','OtherCurrentAssets','AccountsPayable','ContractWithCustomerLiability','OtherCurrentLiabilities'];
 const wcRelease=annual?0:wc.reduce((sum,key,i)=>sum+(i<3?-1:1)*read('IncreaseDecreaseIn'+key,start),0);
 const capital={end,filed,accession,form,fy,annual,wcRelease,
   cash:read('CashAndCashEquivalentsAtCarryingValue'),investments:read('ShortTermInvestments'),
   current:read('LongTermDebtCurrent'),long:read('LongTermDebtNoncurrent'),leases:read('FinanceLeaseLiability'),
   basic:read('WeightedAverageNumberOfSharesOutstandingBasic',start,'shares'),
   diluted:read('WeightedAverageNumberOfDilutedSharesOutstanding',start,'shares'),
   assets:read('Assets'),ppe:read('PropertyPlantAndEquipmentNet'),liabilities:read('Liabilities'),equity:read('StockholdersEquity'),
   revenue:read('RevenueFromContractWithCustomerExcludingAssessedTax',start),ebit:read('OperatingIncomeLoss',start),
   income:read('NetIncomeLoss',start),cfo:read('NetCashProvidedByUsedInOperatingActivities',start),
   cfi:read('NetCashProvidedByUsedInInvestingActivities',start),cff:read('NetCashProvidedByUsedInFinancingActivities',start),
   capex:read('PaymentsToAcquirePropertyPlantAndEquipment',start),leaseAdds:read('RightOfUseAssetObtainedInExchangeForFinanceLeaseLiability',start),
   depreciation:read('Depreciation',start),amort:read('AmortizationOfIntangibleAssets',start)};
 if(Math.abs(capital.assets-capital.liabilities-capital.equity)>1)return null;
 return Object.values(capital).some(v=>typeof v==='number'&&!Number.isFinite(v))?null:capital;
}
module.exports.microsoftCapital=microsoftCapital;
