// Explicit-input workbenches. These do not infer market evidence or approve an investment.
const finite=Number.isFinite;
const fail=error=>({error});
const sum=xs=>xs.reduce((a,b)=>a+b,0);
function evidence(x){
  if(!x||!x.name||!x.currency||!/^\d{4}-\d{2}-\d{2}$/.test(x.asOf||'')||!Number.isFinite(Date.parse(x.asOf)))return 'Name, currency and as-of date required.';
  if(!['SOURCED','SYNTHETIC'].includes(x.provenance))return 'Declare SOURCED or SYNTHETIC provenance.';
  if(!Array.isArray(x.sources)||!x.sources.length||x.sources.some(s=>!s?.id||!s.description||x.provenance==='SOURCED'&&!/^https?:\/\//.test(s.url||'')))return 'Document source IDs, descriptions and source URLs (for sourced cases).';
  return null;
}
const sourced=(x,items)=>items.every(i=>i&&x.sources.some(s=>s.id===i.sourceId));
const balance=b=>b.cash+b.otherAssets-b.debt-b.otherLiabilities-b.equity;
export function purchaseAccounting(x){
  const e=evidence(x);if(e)return fail(e);
  const numbers=['equityPurchasePrice','newDebt','newEquity','fees','taxRate','existingGoodwill'];
  if(!numbers.every(k=>finite(x[k])&&x[k]>=0)||x.taxRate>=1)return fail('Explicit nonnegative consideration, financing, fees, existing goodwill and tax rate required.');
  if(!Array.isArray(x.stepUps)||x.stepUps.some(s=>!s||!finite(s.amount)||s.amount<0||!finite(s.taxBasisStepUp)||s.taxBasisStepUp<0||s.taxBasisStepUp>s.amount||!finite(s.life)||s.life<=0)||!sourced(x,[x,...x.stepUps]))return fail('Each asset step-up needs a source, book amount, tax-basis step-up and positive useful life.');
  for(const b of [x.acquirer,x.target])if(!b||!['cash','otherAssets','debt','otherLiabilities','equity'].every(k=>finite(b[k]))||['cash','otherAssets','debt','otherLiabilities'].some(k=>b[k]<0)||Math.abs(balance(b))>Math.max(.01,(b.cash+b.otherAssets)*1e-8))return fail('Both explicit opening balance sheets must balance without plugs.');
  if(x.existingGoodwill>x.target.otherAssets)return fail('Target goodwill exceeds target noncash assets.');
  const stepUp=sum(x.stepUps.map(s=>s.amount)),dtl=sum(x.stepUps.map(s=>(s.amount-s.taxBasisStepUp)*x.taxRate));
  const identifiableNetAssets=x.target.equity-x.existingGoodwill+stepUp-dtl;
  const residual=x.equityPurchasePrice-identifiableNetAssets;
  const goodwill=Math.max(0,residual),bargainGain=Math.max(0,-residual);
  const combined={cash:x.acquirer.cash+x.target.cash+x.newDebt+x.newEquity-x.equityPurchasePrice-x.fees,otherAssets:x.acquirer.otherAssets+x.target.otherAssets-x.existingGoodwill+stepUp+goodwill,debt:x.acquirer.debt+x.target.debt+x.newDebt,otherLiabilities:x.acquirer.otherLiabilities+x.target.otherLiabilities+dtl,equity:x.acquirer.equity+x.newEquity-x.fees+bargainGain};
  return {goodwill,bargainGain,stepUp,dtl,identifiableNetAssets,incrementalAnnualAmortization:sum(x.stepUps.map(s=>s.amount/s.life)),combined,balanceCheck:balance(combined),funded:combined.cash>=0,convention:'100% share acquisition; target debt retained; target equity and old goodwill eliminated. Fees expensed without tax benefit. Straight-line step-up amortization with equal book/tax useful lives. Use mergerIntegration for annual DTL runoff, EPS and combined balance sheets. No partial ownership. Bargain gains require reassessment before recognition.'};
}

// A single PPA now drives the EPS and balance-sheet projection. No analyst-entered
// amortization override, financing plug or invented standalone operating forecast.
export function mergerIntegration(x,projection=x?.mergerProjection){
  const p=purchaseAccounting(x);if(p.error)return p;
  if(!projection||!finite(projection.acquirerShares)||projection.acquirerShares<=0||!finite(projection.issuePrice)||projection.issuePrice<=0||!finite(projection.debtRate)||projection.debtRate<0||!finite(projection.cashYield)||projection.cashYield<0||!Array.isArray(projection.years)||!projection.years.length||projection.years.length>10)return fail('Supply positive acquirer diluted shares / issue price, financing rates and 1–10 annual merger forecasts.');
  const keys=['acquirerNetIncome','targetNetIncome','synergies','integrationCosts','baseDa','capex','deltaOperatingAssets','deltaOperatingLiabilities','debtDraw','debtRepay','dividends','equityRaise'];
  if(projection.years.some(y=>!y||!keys.every(k=>finite(y[k]))||y.equityRaise!==0||['integrationCosts','baseDa','capex','debtDraw','debtRepay','dividends'].some(k=>y[k]<0)||!sourced(x,[y])))return fail('Every forecast needs source-linked standalone NI, synergies, integration costs and explicit cash/noncash/debt/dividend movements. Future equity raises require a separate share schedule and are blocked here.');
  const shares=projection.acquirerShares+x.newEquity/projection.issuePrice;
  let combined={...p.combined},dtl=p.dtl,debtForFinancing=x.newDebt;
  const rows=[],remaining=x.stepUps.map(s=>({book:s.amount,tax:s.taxBasisStepUp,life:s.life}));
  const cashFunding=Math.max(0,x.equityPurchasePrice+x.fees-x.newDebt-x.newEquity);
  for(const [index,y] of projection.years.entries()){
    if(y.debtRepay>debtForFinancing+y.debtDraw+1e-8)return fail('Debt repayments exceed the incremental acquisition debt; retained standalone debt is fixed in this bridge.');
    const opening={...combined},dtlOpening=dtl;
    let bookAmortization=0,taxAmortization=0;
    remaining.forEach((s,i)=>{const book=Math.min(s.book,x.stepUps[i].amount/s.life),tax=Math.min(s.tax,x.stepUps[i].taxBasisStepUp/s.life);s.book-=book;s.tax-=tax;bookAmortization+=book;taxAmortization+=tax;});
    const dtlRelease=(bookAmortization-taxAmortization)*x.taxRate;dtl=Math.max(0,dtl-dtlRelease);
    const financingCost=debtForFinancing*projection.debtRate+cashFunding*projection.cashYield;
    const incrementalNetIncome=(y.synergies-y.integrationCosts-financingCost-bookAmortization)*(1-x.taxRate);
    const netIncome=y.acquirerNetIncome+y.targetNetIncome+incrementalNetIncome;
    const cfo=netIncome+y.baseDa+bookAmortization-dtlRelease-y.deltaOperatingAssets+y.deltaOperatingLiabilities;
    const cfi=-y.capex,cff=y.debtDraw-y.debtRepay-y.dividends+y.equityRaise;
    combined={cash:opening.cash+cfo+cfi+cff,otherAssets:opening.otherAssets+y.capex-y.baseDa-bookAmortization+y.deltaOperatingAssets,debt:opening.debt+y.debtDraw-y.debtRepay,otherLiabilities:opening.otherLiabilities-dtlRelease+y.deltaOperatingLiabilities,equity:opening.equity+netIncome-y.dividends+y.equityRaise};
    const balanceCheck=balance(combined),cashCheck=combined.cash-(opening.cash+cfo+cfi+cff),eps=netIncome/shares,standaloneEps=y.acquirerNetIncome/projection.acquirerShares;
    rows.push({year:index+1,bookAmortization,taxAmortization,dtlOpening,dtlRelease,dtlClosing:dtl,financingCost,incrementalNetIncome,netIncome,shares,eps,standaloneEps,accretion:standaloneEps>0?eps/standaloneEps-1:null,cfo,cfi,cff,combined:{...combined},balanceCheck,cashCheck,funded:combined.cash>=0});
    debtForFinancing+=y.debtDraw-y.debtRepay;
  }
  return {purchaseAccounting:p,closing:p.combined,shares,rows,passed:p.funded&&rows.every(r=>r.funded&&r.combined.otherAssets>=0&&r.combined.otherLiabilities>=0&&Math.abs(r.balanceCheck)<Math.max(.01,Math.abs(r.combined.otherAssets)*1e-8)),convention:'Annual acquisition-date projection; target debt retained. PPA book amortization, tax-basis amortization and DTL release feed NI, cash flow and combined balance sheets. Tax losses receive an unrestricted statutory benefit in this EPS bridge; jurisdictional NOL limits require separate underwriting. New acquisition debt interest uses beginning balances; debt movements change only incremental acquisition debt at the supplied rate. Retained standalone debt is fixed. No acquisition stub or future equity-raise dilution; nonzero future equity raises are blocked.'};
}
export function creditAnalysis(x){
  const e=evidence(x);if(e)return fail(e);
  if(!['ebitda','cashAvailableBeforeInterest','minimumCash','cash'].every(k=>finite(x[k]))||x.minimumCash<0||x.cash<0||!Array.isArray(x.debt)||!x.debt.length||!Array.isArray(x.shocks)||!x.shocks.length||x.shocks.some(s=>!finite(s)))return fail('Operating cash available after taxes/capex/WC, cash, minimum cash, debt instruments and rate shocks required.');
  if(x.debt.some(d=>!d||!['face','coupon','marketYield','matchedRiskFree','maturityYears','refinanceFraction'].every(k=>finite(d[k]))||d.face<=0||d.coupon<0||d.marketYield<0||d.matchedRiskFree<0||d.maturityYears<=0||d.refinanceFraction<0||d.refinanceFraction>1)||!sourced(x,[x,...x.debt]))return fail('Each debt instrument requires face, coupon, observed yield, same-currency/maturity risk-free yield, years to maturity, refinanced fraction and source.');
  const debt=sum(x.debt.map(d=>d.face)),interest=sum(x.debt.map(d=>d.face*d.coupon)),coverage=interest>0?x.ebitda/interest:null;
  const rows=x.shocks.map(shock=>{const refinancingInterest=sum(x.debt.map(d=>d.face*(d.maturityYears<=1?d.refinanceFraction*Math.max(0,d.marketYield+shock):d.coupon)));const principal=sum(x.debt.filter(d=>d.maturityYears<=1).map(d=>d.face*(1-d.refinanceFraction)));const cashAfter=x.cash+x.cashAvailableBeforeInterest-refinancingInterest-principal;return{shock,interest:refinancingInterest,principal,cashAfter,headroom:cashAfter-x.minimumCash,coverage:refinancingInterest>0?x.ebitda/refinancingInterest:null};});
  let indicativeBand=null;
  if(x.coverageBands){const bands=x.coverageBands;if(!bands.methodology||!sourced(x,[bands])||!Array.isArray(bands.rows)||!bands.rows.length||bands.rows.some((b,i)=>!b||!b.label||!finite(b.minCoverage)||i&&b.minCoverage>=bands.rows[i-1].minCoverage))return fail('Rating proxy requires a sourced methodology and strictly descending coverage thresholds.');indicativeBand=coverage==null?null:bands.rows.find(b=>coverage>=b.minCoverage)?.label||'Below supplied bands';}
  return {debt,interest,coverage,netLeverage:x.ebitda>0?(debt-x.cash)/x.ebitda:null,indicativeBand,instruments:x.debt.map(d=>({...d,spreadBps:(d.marketYield-d.matchedRiskFree)*10000})),rows,convention:'Yield-minus-matched-risk-free spread, not OAS. Annual run-rate refinancing stress assumes in-year maturities refinance at the start of the year; explicit unrefinanced principal is paid. Cash available is analyst supplied after taxes, capex and working capital. Optional coverage band is an analyst proxy, never an agency rating or covenant compliance opinion.'};
}
export function sotpValuation(x){
  const e=evidence(x);if(e)return fail(e);
  if(!Array.isArray(x.segments)||!x.segments.length||!sourced(x,[x,...x.segments]))return fail('Source-linked operating segments and group bridge required.');
  if(!['consolidatedRevenue','revenueEliminations','corporateCost','corporateMultiple','netDebt','otherClaims','nonOperatingAssets','shares'].every(k=>finite(x[k]))||x.consolidatedRevenue<=0||x.revenueEliminations<0||x.corporateCost<0||x.corporateMultiple<0||x.otherClaims<0||x.nonOperatingAssets<0||x.shares<=0)return fail('Explicit revenue reconciliation, corporate costs, net debt, other claims, nonoperating assets and positive diluted shares required.');
  if(x.segments.some(s=>!s.name||!['EV/EBITDA','EV/Revenue'].includes(s.method)||!['revenue','ebitda','multiple'].every(k=>finite(s[k]))||s.revenue<0||s.multiple<=0||(s.method==='EV/EBITDA'&&s.ebitda<=0)))return fail('Each segment requires positive multiple, revenue and EBITDA; EBITDA methods require positive earnings. Financial segments need a separate equity valuation and are outside this EV-only worksheet.');
  const reconciliation=sum(x.segments.map(s=>s.revenue))-x.revenueEliminations-x.consolidatedRevenue;
  if(Math.abs(reconciliation)>Math.max(.01,x.consolidatedRevenue*1e-6))return fail('Segment revenue less intersegment eliminations does not reconcile to consolidated revenue.');
  const segments=x.segments.map(s=>({...s,ev:s.multiple*(s.method==='EV/EBITDA'?s.ebitda:s.revenue)})),corporateDeduction=x.corporateCost*x.corporateMultiple,ev=sum(segments.map(s=>s.ev))-corporateDeduction,equity=ev-x.netDebt-x.otherClaims+x.nonOperatingAssets;
  return {segments,corporateDeduction,ev,equity,price:Math.max(0,equity)/x.shares,reconciliation,convention:'100% enterprise values; deduct group net debt, minority/preferred claims once in the bridge. Segment earnings must exclude group corporate costs and intersegment profit. All segments and claims use one currency and valuation date. No ownership scaling, banking or insurance segment model.'};
}
export const workbenchModels={purchaseAccounting:x=>{const p=purchaseAccounting(x);if(p.error||!x.mergerProjection)return p;const m=mergerIntegration(x);return m.error?m:{...p,mergerProjection:m};},credit:creditAnalysis,sotp:sotpValuation};
