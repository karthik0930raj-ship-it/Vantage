// Only aligns provider observations. Forecast ratios remain explicit assumptions.
const {matchPeriod}=require('./data-quality.cjs');
function diagnosticInputs(income,balance,cashflow,profile){
  const latest=income?.[0],currency=latest?.reportedCurrency;
  if(!currency||currency!==profile?.currency||balance?.date!==latest.date||balance.reportedCurrency!==currency)throw new Error('Statement dates or quote/statement currencies do not align.');
  if(income.some(s=>s.reportedCurrency!==currency))throw new Error('Historical statement currencies differ.');
  const hist=income.slice(0,5).reverse().map(s=>{
    const cf=matchPeriod(cashflow||[],s),same=cf.reportedCurrency===currency;
    return {date:s.date,revenue:s.revenue,ebitda:s.ebitda,netIncome:s.netIncome,
      interest:Number.isFinite(s.interestExpense)?Math.abs(s.interestExpense):null,
      cfo:same&&Number.isFinite(cf.netCashProvidedByOperatingActivities)?cf.netCashProvidedByOperatingActivities:null,
      capex:same&&Number.isFinite(cf.capitalExpenditure)?Math.abs(cf.capitalExpenditure):null};
  });
  const divYield=Number.isFinite(profile.lastDiv)&&profile.lastDiv>=0&&profile.price>0?profile.lastDiv/profile.price:null;
  return{hist,cur:currency,divYield};
}
module.exports={diagnosticInputs};
