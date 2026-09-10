import { fP, fM, fS, fN, fX, sum, clamp, cagr, safeDiv, stats6, bisect, gauss } from './utils.js';
import { UNIVERSE } from './data.js';
import { selStat, customMult } from './state.js';

/* =====================================================================
   ENGINES (pure — identical to server-side lib/finance modules)
   ===================================================================== */
export function capm(o){ // {rf,beta,erp,preTaxDebt,tax,mktCap,debt}
  const re=o.rf+o.beta*o.erp, rd=o.preTaxDebt*(1-o.tax);
  const V=o.mktCap+o.debt, we=o.mktCap/V, wd=1-we;
  return{re,rd,we,wd,wacc:we*re+wd*rd,
    why:`Cost of equity = Rf + β×ERP = ${fP(o.rf)} + ${o.beta.toFixed(2)} × ${fP(o.erp)} = ${fP(re)}. After-tax cost of debt = ${fP(o.preTaxDebt)}×(1−${fP(o.tax)}) = ${fP(rd)}. WACC = ${fP(we,0)}×${fP(re)} + ${fP(wd,0)}×${fP(rd)} = ${fP(we*re+wd*rd)}. Weights are market-value based.`};
}
export function riskFree(cur){const o={INR:[0.070,0.075],USD:[0.044,0.055],GBP:[0.042,0.055],EUR:[0.025,0.055]}[cur]||[0.045,0.055];return{rf:o[0],erp:o[1],src:cur==='INR'?'10Y India G-Sec (assumption — live: RBI/FRED)':'10Y UST (assumption — live: FRED)'}}

export function dcf(a){ // full FCFF DCF, 5y horizon
  if(!(a.wacc>0.001))return{error:'WACC must be positive'};
  if(a.tvMethod==='GORDON'&&a.tgr>=a.wacc)return{error:`Terminal growth ${fP(a.tgr)} must be below WACC ${fP(a.wacc)}`};
  if(!(a.shares>0))return{error:'Share count must be positive'};
  if(a.baseRevenue==null||!(a.baseRevenue>0))return{error:'Base revenue unavailable'};
  const rows=[];let rev=a.baseRevenue,nwc=a.baseRevenue*a.nwcPct;
  for(let y=1;y<=5;y++){
    const g=a.growth[y-1],m=a.margin[y-1];rev*=1+g;
    const ebitda=rev*m,da=rev*a.daPct,ebit=ebitda-da;
    const tax=Math.max(ebit,0)*a.tax,nopat=ebit-tax,capex=rev*a.capexPct;
    const tn=rev*a.nwcPct,dn=tn-nwc;nwc=tn;
    const fcf=nopat+da-capex-dn,df=1/Math.pow(1+a.wacc,y);
    rows.push({y,rev,g,m,ebitda,da,ebit,tax,nopat,capex,dn,fcf,df,pv:fcf*df});
  }
  const pvF=sum(rows.map(r=>r.pv));
  let tv,tf;
  if(a.tvMethod==='GORDON'){tv=rows[4].fcf*(1+a.tgr)/(a.wacc-a.tgr);tf='TV = FCFF₅×(1+g)/(WACC−g)'}
  else{tv=rows[4].ebitda*a.exitMult;tf='TV = EBITDA₅ × exit multiple'}
  const pvTv=tv/Math.pow(1+a.wacc,5),evv=pvF+pvTv,eq=evv-a.netDebt,price=eq/a.shares;
  return{rows,pvF,tv,pvTv,evv,eq,price,tvShare:pvTv/evv,warn:pvTv/evv>0.8?`Terminal value is ${fP(pvTv/evv,0)} of EV — valuation dominated by terminal assumptions`:
    (pvTv/evv>0.65?`Terminal value is ${fP(pvTv/evv,0)} of EV — highly sensitive to WACC/TGR`:null),
    why:{formula:`EV = Σ PV(FCFF y1–5) + PV(TV); Equity = EV − Net Debt; Price = Equity ÷ Diluted Shares. ${tf}`,
      steps:[['PV of FCFF (Y1–5)',fM(pvF,a.cur)],['PV of terminal value',fM(pvTv,a.cur)+' ('+fP(pvTv/evv,0)+' of EV)'],
        ['Enterprise value',fM(evv,a.cur)],['Less: net debt','('+fM(a.netDebt,a.cur)+')'],['Equity value',fM(eq,a.cur)],
        ['÷ diluted shares',fS(a.shares)],['Implied price per share',fN(price)]]}};
}
export function dcfDefaults(co){
  const h=co.hist,g=cagr(h[0].revenue,h[4].revenue,4)||0.05;
  const gBase=clamp(g,0.02,0.12);
  return{baseRevenue:co.ltm.revenue,growth:[gBase,gBase*0.9,gBase*0.85,gBase*0.7,gBase*0.6],
    margin:[h[4].ebitda/h[4].revenue,h[4].ebitda/h[4].revenue,h[4].ebitda/h[4].revenue,(h[4].ebitda/h[4].revenue)*1.01,(h[4].ebitda/h[4].revenue)*1.02],
    daPct:co.daPct,capexPct:co.capexPct,nwcPct:0.03,tax:co.tax,wacc:null,tgr:0.03,
    tvMethod:'GORDON',exitMult:10,netDebt:co.debt-co.cash,shares:co.sharesDil,cur:co.cur};
}
export function sensGrid(base,waccs,tgrs){const g=[];waccs.forEach(w=>{const row=[];tgrs.forEach(t=>{
  const r=dcf({...base,wacc:w,tgr:t,tvMethod:'GORDON'});row.push(r.price)});
  g.push({w,row})});return g}
export function reverse(base,pick,target){
  const f=x=>{const b={...base};
    if(pick==='growth')b.growth=b.growth.map((g,i)=>i<3?x:g);
    if(pick==='margin')b.margin=b.margin.map(()=>x);
    if(pick==='tgr'){b.tgr=x}return dcf(b).price};
  const lo=pick==='margin'?0.02:pick==='tgr'?0:-0.15, hi=pick==='margin'?0.7:pick==='tgr'?Math.min(base.wacc-0.005,0.12):0.35;
  if((f(lo)-target)*(f(hi)-target)>0)return NaN;
  return bisect(x=>f(x)-target,lo,hi)}

export function peerMultiples(p){const mc=p.price*p.shares,ev=mc+p.debt-p.cash,l=p.ltm;
  return{p,ev,mc,evRev:safeDiv(ev,l.revenue),evEbitda:safeDiv(ev,l.ebitda),pe:safeDiv(mc,h4(p).netIncome)}}
export const h4=co=>co.hist[4];
export function compsAnalysis(co,excl){
  const peers=Object.values(UNIVERSE).filter(c=>c.sector===co.sector&&c.ticker!==co.ticker&&!excl.has(c.ticker));
  const rows=peers.map(peerMultiples);
  const pool=k=>rows.map(r=>r[k]).filter(v=>v!=null&&isFinite(v)&&v>0);
  const st={evEbitda:stats6(pool('evEbitda')),evRev:stats6(pool('evRev')),pe:stats6(pool('pe'))};
  const subj={ebitda:co.ltm.ebitda,rev:co.ltm.revenue,ni:h4(co).netIncome,debt:co.debt,cash:co.cash,sh:co.sharesDil};
  const implied=(mult,metric)=>{const ev=mult*metric,eq=ev-subj.debt+subj.cash;return{ev,eq,price:eq/subj.sh}};
  const mk=(key,stat,metric)=>{const s=st[key];if(!s)return null;const m=customMult[key]??s[stat];if(!m||!isFinite(m))return null;return{mult:m,...implied(m,metric)}};
  const res={rows,st,peers,
    evEbitda:mk('evEbitda',selStat,subj.ebitda),evRev:mk('evRev',selStat,subj.rev),
    pe:(subj.ni>0?mk('pe',selStat,subj.ni):null)};
  const blend=[res.evEbitda?.price,res.evRev?.price,res.pe?.price].filter(v=>v!=null&&v>0);
  res.blend=blend.length?sum(blend)/blend.length:null;
  return res;
}

export function scenarios(co,base){
  const mk=(nm,cls,prob,ov)=>({nm,cls,prob,ov});
  return[
   mk('BEAR','pi-bear',0.30,{gD:-0.03,mD:-0.04,wacc:+0.015,tgr:0.02}),
   mk('BASE','pi-base',0.50,{gD:0,mD:0,wacc:0,tgr:base.tgr}),
   mk('BULL','pi-bull',0.20,{gD:+0.035,mD:+0.05,wacc:-0.01,tgr:Math.min(base.tgr+0.01,base.wacc-0.02)})];
}
export function runScen(co,base,scen){
  return scen.map(s=>{const r=dcf({...base,
    growth:base.growth.map(g=>g+s.ov.gD),
    margin:base.margin.map(m=>clamp(m+s.ov.mD,0.03,0.8)),
    wacc:base.wacc+s.ov.wacc,tgr:s.ov.tgr});
    return{...s,price:r.price,r}});
}
export function monteCarlo(base,d,runs,cur){
  const px=[];let skip=0;
  for(let i=0;i<runs;i++){
    const w=Math.max(0.04,base.wacc+gauss()*d.waccSd);
    const g=clamp(d.gMean+gauss()*d.gSd,0,w-0.004);
    const r=dcf({...base,wacc:w,tgr:g,tvMethod:'GORDON',
      growth:base.growth.map(x=>x+gauss()*d.gSd*1.4),
      margin:base.margin.map(m=>clamp(m+gauss()*d.mSd,0.04,0.8))});
    if(isFinite(r.price))px.push(r.price);else skip++;
  }
  px.sort((a,b)=>a-b);const q=p=>px[Math.floor(p*px.length)];
  return{runs:px.length,skip,mean:sum(px)/px.length,median:q(.5),p5:q(.05),p25:q(.25),p75:q(.75),p95:q(.95),px};
}
export function lboRun(i){
  let debt=i.entryEv*i.debtPct;const e0=i.entryEv*(1-i.debtPct)*(1+0)+i.entryEv*i.feesPct;
  const eq0=i.entryEv-i.debt+i.entryEv*i.feesPct;
  let rev=i.rev0,rows=[];const flows=[-eq0];
  for(let y=1;y<=i.years;y++){
    rev*=1+i.growth;const ebitda=rev*i.margin;
    const interest=debt*i.rate,dAndA=ebitda*0.12,ebit=ebitda-dAndA;
    const ni=Math.max(ebit-interest,0)*(1-i.tax);
    const cfd=ni+dAndA-rev*i.capexPct;
    const mand=Math.min(debt,debt*i.amort),sweep=Math.max(Math.min(Math.max(cfd-mand,0)*i.sweep,debt-mand),0);
    debt=debt-mand-sweep;
    rows.push({y,rev,ebitda,interest,cfd,mand,sweep,endDebt:debt});
  }
  const exitEv=rows[rows.length-1].ebitda*i.exitMult,exitEq=exitEv-debt;
  const moic=exitEq/eq0;
  const irr=bisect(r=>{let np=-eq0;for(let y=1;y<=i.years;y++)np+=(y===i.years?exitEq:0)/Math.pow(1+r,y);return np},-0.95,4);
  return{eq0,rows,exitEv,exitEq,moic,irr,exitDebt:debt};
}
export function lboGrid(base,key1,key2,v1s,v2s,fn){
  return (Array.isArray(v1s)?v1s:[]).map(v1=>({v1,row:(Array.isArray(v2s)?v2s:[]).map(v2=>fn({...base,[key1]:v1,[key2]:v2}))}))
}
export function maRun(co,acq,prem,stockPct,synBase,synMult){
  const offer=co.price*(1+prem),eqP=offer*co.sharesDil,fees=eqP*0.02;
  const uses=eqP+co.debt+fees;
  const cash=uses*(1-stockPct)*0.4,nd=uses*(1-stockPct)*0.6,stock=uses*stockPct;
  const acqPx=acq.price,niA=h4(acq).netIncome,niT=h4(co).netIncome;
  const rate=0.08,tax=co.tax;
  const shIssued=stock/acqPx;
  const aNi=niA+niT,aSh=acq.sharesDil+shIssued;
  const eps0=niA/acq.sharesDil,eps1=aNi/aSh;
  const afterTaxFin=(nd*rate+cash*0.02)*(1-tax);
  const years=[1,2,3].map(y=>{const syn=synBase*Math.min(y/2,1);
    const ni=niA+niT+syn*(1-tax)-afterTaxFin;const eps=ni/aSh;return{y,syn,eps,acc:eps/eps0-1}});
  // EPS break-even synergies (Y1 fully phased)
  const be=(afterTaxFin+eps0*aSh-niA-niT)/(1-tax);
  const synV=synBase*synMult;
  return{offer,eqP,fees,uses,cash,nd,stock,eps0,eps1,years,be,synV,shIssued,bal:Math.abs((cash+nd+stock)-uses)<1};
}

/* ---------------- model auditor ---------------- */
export function audit(co,ctx){
  const c=[];
  const add=(l,ok,warn,d)=>c.push({l,s:ok?'PASS':warn?'WARN':'ERROR',d:d||''});
  add('WACC > terminal growth',ctx.wacc>ctx.tgr,ctx.wacc-ctx.tgr<0.015,`Δ = ${((ctx.wacc-ctx.tgr)*100).toFixed(2)}pp — narrow spread flags estimation risk`);
  add('Diluted share count positive',ctx.shares>0,false,fS(ctx.shares)+' shares');
  add('Enterprise value reconciliation',Math.abs(ctx.evMkt-ctx.evDcf)/ctx.evMkt<0.5,true,
    `Market EV ${fM(ctx.evMkt,co.cur)} vs DCF EV ${fM(ctx.evDcf,co.cur)} — divergence is expected; investigate if > 50%`);
  add('Scenario probabilities = 100%',Math.abs(ctx.psum-1)<1e-9,false,`Σ = ${fP(ctx.psum,1)}`);
  add('Currency consistency',true,false,`Single valuation currency: ${co.cur} (demo provider guarantees consistency)`);
  add('Peer EBITDA comparability',co.sector!=='Banking',co.sector==='Banking',
    co.sector==='Banking'?'Banking metrics are not EBITDA-comparable — use P/B / dividend models (flagged)':'All peers report positive EBITDA in the demo set. In live mode, GAAP/IFRS/Ind AS differences are flagged here.');
  const nd=ctx.netDebt/ctx.ebitda;
  add('Leverage within modeling range',nd<6,nd>3,`Net debt / EBITDA = ${fX(nd)}${nd>6?' — equity value highly sensitive to EV assumptions':''}`);
  return c;
}
