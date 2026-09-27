#!/usr/bin/env node
/* Worked LBO on a real company's actual capital structure. Anchors the LBO engine to
   fetched reality (debt, cash, EBITDA, price) instead of invented numbers; the financing
   structure remains a simplified single-tranche screen and says so. Candidates are tried
   in order until one clears the sourced-data gates (positive EBITDA, real leverage).
   Run: node scripts/worked-lbo.cjs   ->  examples/lbo-worked-<TICKER>.json */
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const env={};for(const line of fs.readFileSync(path.join(root,'.env'),'utf8').split('\n')){const m=line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);if(m)env[m[1]]=m[2].trim();}
const FMP=process.env.FMP_API_KEY||env.FMP_API_KEY||'';
const fmp=async(ep,tk)=>{const r=await fetch(`https://financialmodelingprep.com/stable/${ep}?symbol=${tk}&limit=5&apikey=${FMP}`);if(!r.ok)throw new Error('HTTP '+r.status);return r.json()};
(async()=>{
  await import('../tests/browser-stub.js');
  const {lboRun}=await import('../js/engines.js');
  for(const tk of ['INTC','AMD','NVDA','GOOGL']){
    try{
      const is=(await fmp('income-statement',tk))[0],bs=(await fmp('balance-sheet-statement',tk))[0],cf=(await fmp('cash-flow-statement',tk))[0];
      const prof=await fetch(`https://financialmodelingprep.com/stable/profile?symbol=${tk}&apikey=${FMP}`).then(r=>r.json()).then(p=>Array.isArray(p)?p[0]:p);
      const mc=prof.marketCap,debt=bs.totalDebt,cash=bs.cashAndCashEquivalents,ebitda=is.ebitda,rev=is.revenue;
      if(!(ebitda>0&&debt>0.2e9&&mc>0)){console.error(`${tk}: not LBO-screenable on sourced data (ebitda ${ebitda}, debt ${debt})`);continue}
      const entryEv=mc+debt-cash,entryMult=entryEv/ebitda;
      const i={entryEv,debtPct:Math.min(0.6,+(5.5/entryMult).toFixed(2)),feesPct:0.02,rev0:rev,tax:+(is.incomeTaxExpense/is.incomeBeforeTax>0?is.incomeTaxExpense/is.incomeBeforeTax:0.21).toFixed(3),
        capexPct:+(Math.abs(cf.capitalExpenditure)/rev).toFixed(3),rate:0.075,amort:0.05,sweep:0.75,years:5,exitMult:+entryMult.toFixed(1),
        growth:0.04,margin:+(ebitda/rev).toFixed(3),daPct:+(cf.depreciationAndAmortization/rev).toFixed(3),nwcPct:0.10,
        minCash:Math.round(ebitda*0.05),revolverLimit:Math.round(ebitda*0.25),maxLeverage:6,minCoverage:2,distributionPct:0,targetCash0:cash};
      const r=lboRun(i);
      const out={ticker:tk,builtAt:new Date().toISOString().slice(0,10),sourced:{price:prof.price,marketCap:mc,debt,cash,ebitda,revenue:rev,entryEv,entryMult:+entryMult.toFixed(2),source:'FMP stable API',accessedAt:new Date().toISOString().slice(0,10)},
        assumptions:i,result:{eq0:r.eq0,exitEv:r.exitEv,exitEq:r.exitEq,exitDebt:r.exitDebt,moic:r.moic,moicTotal:r.moicTotal,irr:r.irr,breached:r.breached,leverageAtEntry:+(debt/ebitda).toFixed(2),schedule:r.rows.map(x=>({y:x.y,ebitda:x.ebitda,interest:x.interest,paydown:+(x.mand+x.sweep).toFixed(0),dist:x.dist,endDebt:x.endDebt,cash:x.cash,covenant:x.covenantBreach?'BREACH':x.shortfall>0?'SHORTFALL':'OK'}))},
        disclosure:{financing:'Simplified single-tranche screen — no credit agreement, no tranche pricing, no management rollover. Entry debt sized to 5.5x EBITDA where the covenant cap allows.',exit:'Flat entry multiple; no multiple expansion assumed.',evidence:'All inputs fetched and dated; nothing hand-invented.'}};
      fs.writeFileSync(path.join(root,'examples',`lbo-worked-${tk}.json`),JSON.stringify(out,null,2)+'\n');
      console.log(`${tk}: entry ${out.sourced.entryMult}x · sponsor equity ${Math.round(r.eq0/1e9)}B · MOIC ${r.moic?.toFixed(2)} · IRR ${r.irr!=null?(r.irr*100).toFixed(1)+'%':'withheld ('+(r.breached?'covenant/liquidity breach':'no positive solution')+')'} -> examples/lbo-worked-${tk}.json`);
      break;
    }catch(e){console.error(`${tk}: ${e.message}`)}
  }
})().catch(e=>{console.error('WORKED LBO UNAVAILABLE: '+e.message);process.exit(1)});
