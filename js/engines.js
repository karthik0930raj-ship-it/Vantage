import { fP, fM, fS, fN, fX, sum, clamp, cagr, safeDiv, stats6, bisect, mulberry, qtile, SCEN_PRIOR } from './utils.js';
import { UNIVERSE } from './data.js';
import { selStat, customMult } from './state.js';

/* =====================================================================
   ENGINES (pure — identical to server-side lib/finance modules)
   ===================================================================== */
export function capm(o){ // {rf,beta,erp,preTaxDebt,tax,mktCap,debt,debtMarket?,sizePremium?,crp?,betaProv?}
  if(!['rf','beta','erp','preTaxDebt','tax','mktCap','debt'].every(k=>Number.isFinite(o[k]))||o.mktCap<=0||o.debt<0||o.tax<0||o.tax>=1)return{error:'Valid capital structure, tax and discount-rate inputs required',wacc:null,re:null,why:'Discount rate unavailable'};
  const sp=Number.isFinite(o.sizePremium)?o.sizePremium:0,crp=Number.isFinite(o.crp)?o.crp:0;
  const debtUsed=Number.isFinite(o.debtMarket)&&o.debtMarket>0?o.debtMarket:o.debt;
  const re=o.rf+o.beta*o.erp+sp+crp, rd=o.preTaxDebt*(1-o.tax);
  const V=o.mktCap+debtUsed, we=o.mktCap/V, wd=1-we;
  return{re,rd,we,wd,debtUsed,wacc:we*re+wd*rd,
    why:`Cost of equity = Rf + β×ERP${sp?` + size premium ${fP(sp)}`:''}${crp?` + country risk ${fP(crp)}`:''} = ${fP(o.rf)} + ${o.beta.toFixed(2)}${o.betaProv?` (${o.betaProv})`:''} × ${fP(o.erp)}${sp?` + ${fP(sp)}`:''}${crp?` + ${fP(crp)}`:''} = ${fP(re)}. After-tax cost of debt = ${fP(o.preTaxDebt)}×(1−${fP(o.tax)}) = ${fP(rd)}. WACC = ${fP(we,0)}×${fP(re)} + ${fP(wd,0)}×${fP(rd)} = ${fP(we*re+wd*rd)} at market-value weights${Number.isFinite(o.debtMarket)&&o.debtMarket>0?' (debt at approximated market value = interest ÷ market yield)':' (book debt as proxy — review market value for material debt)'}. Size premium ${sp?`of ${fP(sp)} per ${SIZE_PREMIUM_SOURCE.name} (${SIZE_PREMIUM_SOURCE.asOf})`:'omitted — review for micro-cap subjects'}. Review debt fair value and target leverage.`};
}
// Duff & Phelps style size premium buckets — an explicit, disclosed premium instead of an omitted one.
export function sizePremiumFor(mktCap){if(!Number.isFinite(mktCap)||mktCap<=0)return 0;
  if(mktCap>10e9)return 0;if(mktCap>2e9)return 0.005;if(mktCap>300e6)return 0.015;return 0.025}
// Size-premium buckets are an approximation of the Duff & Phelps / Kroll Cost of
// Capital size study. They are NOT licensed data: verify against the study at the
// valuation date before any external use.
export const SIZE_PREMIUM_SOURCE={name:'Duff & Phelps / Kroll Cost of Capital — size-study buckets (approximation)',asOf:'static approximation; re-verify at valuation date',buckets:'>10B: 0bps · 2–10B: 50bps · 300M–2B: 150bps · <300M: 250bps'};
// Bottom-up beta: un-lever EVERY peer at its own tax rate and capital structure, take
// the median asset beta, then re-lever to the subject at the subject's tax and D/E.
export function equityBeta(co,peers=[]){
  const raw=co.beta;
  const usable=peers.filter(p=>Number.isFinite(p.beta)&&p.beta>0);
  if(!usable.length||!Number.isFinite(co.tax)||!(co.price*co.shares>0)||!Number.isFinite(co.debt))return{beta:Number.isFinite(raw)?raw:null,prov:Number.isFinite(raw)?'REPORTED':'UNAVAILABLE',n:0};
  const assetBetas=usable.map(p=>{
    const tax=Number.isFinite(p.tax)?p.tax:co.tax;
    const de=Number.isFinite(p.debt)&&p.price*p.shares>0?p.debt/(p.price*p.shares):null;
    return de==null?null:p.beta/(1+(1-tax)*de);
  }).filter(Number.isFinite).sort((a,b)=>a-b);
  if(!assetBetas.length)return{beta:Number.isFinite(raw)?raw:null,prov:Number.isFinite(raw)?'REPORTED':'UNAVAILABLE',n:0};
  const betaU=assetBetas[Math.floor(assetBetas.length/2)];
  const de=co.debt/(co.price*co.shares);
  return{beta:clamp(betaU*(1+(1-co.tax)*de),0.3,2.5),prov:`BOTTOM-UP · median of ${assetBetas.length} peer asset betas (each un-levered at its own tax/leverage) re-levered to subject (Hamada)`,n:assetBetas.length};
}
// Financial-institution equity value: justified P/B and Gordon DDM from ROE and payout.
// opts: {normalizedRoe} overrides reported ROE (reviewer judgment, disclosed);
// {requiredEquityPct} adds back capital above the requirement at book (excess-capital
// treatment); {wPB,wDDM} are EXPLICIT method weights — equal weighting is a reviewer
// choice, not a default (the DDM is a cross-check unless weighted in).
export function bankEquity(co,re,opts={}){
  const h=co.hist?.[4],ni=Number.isFinite(co.ltm?.netIncome)?co.ltm.netIncome:h?.netIncome,eq=h?.equity;
  if(!Number.isFinite(re)||re<=0||!Number.isFinite(ni)||ni<=0||!Number.isFinite(eq)||eq<=0||!(co.sharesDil>0))return{error:'Bank valuation requires reported net income, book equity and diluted shares'};
  const histRoes=(co.hist||[]).map(x=>Number.isFinite(x?.netIncome)&&Number.isFinite(x?.equity)&&x.equity>0?x.netIncome/x.equity:null).filter(Number.isFinite);
  const roe=Number.isFinite(opts.normalizedRoe)?opts.normalizedRoe
    :histRoes.length>=3?histRoes.sort((a,b)=>a-b)[Math.floor(histRoes.length/2)]
    :ni/eq;
  const excess=Number.isFinite(opts.requiredEquityPct)&&Number.isFinite(h?.assets)&&h.assets>0?Math.max(0,eq-h.assets*opts.requiredEquityPct):0;
  const eqAdj=eq-excess,bvps=eqAdj/co.sharesDil,eps=ni/co.sharesDil;
  const dps=Number.isFinite(co.divYield)&&co.divYield>0&&co.price>0?co.divYield*co.price:null;
  const payout=Number.isFinite(dps)&&dps>0?clamp(dps/eps,0,0.95):null;
  const g=payout!=null?clamp(roe*(1-payout),0,Math.max(0.001,re-0.005)):null;
  const pb=re>g?(roe-g)/(re-g):null; // justified P/B is well-defined whenever Re > g, including ROE ≥ Re
  const pbPrice=Number.isFinite(pb)?(pb*eqAdj+excess)/co.sharesDil:null;
  const ddmPrice=dps!=null&&g!=null&&re>g?dps*(1+g)/(re-g):null;
  const wPB=Number.isFinite(opts.wPB)?opts.wPB:1,wDDM=Number.isFinite(opts.wDDM)?opts.wDDM:0;
  const parts=[[pbPrice,wPB],[ddmPrice,wDDM]].filter(([v,w])=>Number.isFinite(v)&&w>0);
  const wSum=parts.reduce((s,[,w])=>s+w,0);
  const value=wSum>0&&parts.length?parts.reduce((s,[v,w])=>s+v*w,0)/wSum:null;
  return{roe,normalized:Boolean(Number.isFinite(opts.normalizedRoe)||histRoes.length>=3),g:g!=null?g:null,payout,bvps,pb,ddmPrice,pbPrice,excess,wPB,wDDM,value,
    why:`ROE ${Number.isFinite(opts.normalizedRoe)?`= ${fP(opts.normalizedRoe)} (reviewer-normalized)`:histRoes.length>=3?`= ${fP(roe)} (median of ${histRoes.length} reported years)`:`= ${fP(ni/eq)} (reported FY — supply normalizedROE or 3+ years of history)`}; payout ${payout!=null?fP(payout):'N/A'} → g = ${g!=null?fP(g):'N/A'}. Justified P/B ${pb!=null?fN(pb,2):'N/A'}× franchise BVPS ${fN(bvps,2)}${excess?` + excess capital ${fM(excess,co.cur)} at book (requirement ${(opts.requiredEquityPct*100).toFixed(1)}% of assets)`:''} → ${fN(pbPrice,2)}/sh. DDM cross-check ${fN(ddmPrice,2)}/sh. Weights P/B ${wPB} : DDM ${wDDM} — a reviewer choice, disclosed. ${pb==null?'Re ≤ g — no finite justified multiple; DDM requires a sustainable-growth review.':''}`};
}
export function riskFree(cur){const o={INR:[0.070,0.075],USD:[0.044,0.055],GBP:[0.042,0.055],EUR:[0.025,0.055]}[cur]||[0.045,0.055];return{rf:o[0],erp:o[1],src:({INR:'India',USD:'US',GBP:'UK',EUR:'Euro area'}[cur]||cur)+' 10-year sovereign yield (assumption; verify currency and date)'}}

export function dcf(a){ // full FCFF DCF, 5y horizon
  if(/bank|financial|insurance/i.test(a.sector||''))return{error:'FCFF DCF is not supported for financial institutions. Use a reviewed equity cash-flow or tangible-book model.'};
  if(!['baseRevenue','daPct','capexPct','nwcPct','tax','wacc','netDebt','shares'].every(k=>Number.isFinite(a[k]))||!Array.isArray(a.growth)||!Array.isArray(a.margin)||a.growth.length!==5||a.margin.length!==5||!a.growth.every(g=>Number.isFinite(g)&&g>-1)||!a.margin.every(m=>Number.isFinite(m)&&m<=1))return{error:'Complete finite operating assumptions are required'};
  if(a.tax<0||a.tax>=1||a.daPct<0||a.capexPct<0||!['GORDON','EXIT'].includes(a.tvMethod))return{error:'Invalid tax, reinvestment or terminal method'};
  if(a.tvMethod==='GORDON'&&(!Number.isFinite(a.tgr)||a.tgr<=-1))return{error:'Valid terminal growth required'};
  if(a.tvMethod==='EXIT'&&!(a.exitMult>0))return{error:'Positive exit multiple required'};
  if(!(a.wacc>0.001))return{error:'WACC must be positive'};
  if(a.waccPath&&(!Array.isArray(a.waccPath)||a.waccPath.length!==5||!a.waccPath.every(w=>Number.isFinite(w)&&w>0.001)))return{error:'A WACC path requires five positive annual rates'};
  if(a.midYear!=null&&typeof a.midYear!=='boolean')return{error:'midYear must be boolean when supplied'};
  if(a.tvMethod==='GORDON'&&a.tgr>=a.wacc)return{error:`Terminal growth ${fP(a.tgr)} must be below WACC ${fP(a.wacc)}`};
  if(!(a.shares>0))return{error:'Share count must be positive'};
  if(a.baseRevenue==null||!(a.baseRevenue>0))return{error:'Base revenue unavailable'};
  const rows=[];let rev=a.baseRevenue,nwc=a.baseRevenue*a.nwcPct;
  const wFor=y=>Number.isFinite(a.waccPath?.[y-1])?a.waccPath[y-1]:a.wacc;
  for(let y=1;y<=5;y++){
    const g=a.growth[y-1],m=a.margin[y-1];rev*=1+g;
    const ebitda=rev*m,da=rev*a.daPct,ebit=ebitda-da;
    const tax=Math.max(ebit,0)*a.tax,nopat=ebit-tax,capex=rev*a.capexPct;
    const tn=rev*a.nwcPct,dn=tn-nwc;nwc=tn;
    const w=wFor(y),fcf=nopat+da-capex-dn,df=1/Math.pow(1+w,a.midYear?y-0.5:y);
    rows.push({y,rev,g,m,ebitda,da,ebit,tax,nopat,capex,dn,fcf,df,pv:fcf*df});
  }
  if(a.forecastRows){
    if(a.forecastRows.length!==5||a.forecastRows.some(r=>!Number.isFinite(r.fcff)||!Number.isFinite(r.ebitda)))return{error:'Five valid linked forecast years required'};
    a.forecastRows.forEach((r,i)=>{const df=1/Math.pow(1+wFor(i+1),a.midYear?i+0.5:i+1),nopat=r.fcff-r.da-r.cfi+r.deltaNwc;rows[i]={...rows[i],rev:r.revenue,g:r.revenue/(i?a.forecastRows[i-1].revenue:a.baseRevenue)-1,m:r.ebitda/r.revenue,ebitda:r.ebitda,da:r.da,ebit:r.ebit,tax:r.ebit-nopat,nopat,fcf:r.fcff,dn:r.deltaNwc,capex:-r.cfi,df,pv:r.fcff*df};});
  }
  const pvF=sum(rows.map(r=>r.pv));
  let tv,tf;
  if(a.tvMethod==='GORDON'){if(rows[4].fcf<=0)return{error:'Negative terminal FCFF requires an explicit recovery forecast; perpetuity valuation blocked',rows};tv=rows[4].fcf*(1+a.tgr)/(a.wacc-a.tgr);tf='TV = FCFF₅×(1+g)/(WACC−g)'}
  else{if(rows[4].ebitda<=0)return{error:'Nonpositive terminal EBITDA cannot carry an exit-multiple terminal value; model a recovery or use the Gordon method',rows};tv=rows[4].ebitda*a.exitMult;tf='TV = EBITDA₅ × exit multiple'}
  // Mid-year convention: explicit FCFFs discount at t−0.5; a Gordon TV (a perpetuity of
  // mid-year flows) discounts at 4.5; an exit-multiple TV is a year-end transaction at t=5.
  const tvT=a.tvMethod==='GORDON'&&a.midYear?4.5:5;
  const pvTv=tv/Math.pow(1+a.wacc,tvT),evv=pvF+pvTv,eq=evv-a.netDebt,price=Math.max(0,eq)/a.shares;
  return{rows,pvF,tv,pvTv,evv,eq,price,equityShortfall:Math.max(0,-eq),tvShare:pvTv/evv,warn:eq<0?'Enterprise value does not cover net claims; common equity floored at zero. Recovery analysis required.':pvTv/evv>0.8?`Terminal value is ${fP(pvTv/evv,0)} of EV — valuation dominated by terminal assumptions`:
    (pvTv/evv>0.65?`Terminal value is ${fP(pvTv/evv,0)} of EV — highly sensitive to WACC/TGR`:null),
    why:{formula:`EV = Σ PV(FCFF y1–5) + PV(TV); Equity = EV − Net Claims; Price = Equity ÷ Diluted Shares. ${tf}${a.midYear?' Mid-year convention (FCFF at t−0.5; Gordon TV at 4.5, exit TV at 5.0).':' End-year discounting.'}${a.waccPath?' Year-varying WACC path applied.':''}`,
      steps:[['PV of FCFF (Y1–5)',fM(pvF,a.cur)],['PV of terminal value',fM(pvTv,a.cur)+' ('+fP(pvTv/evv,0)+' of EV)'],
        ['Enterprise value',fM(evv,a.cur)],['Less: net claims','('+fM(a.netDebt,a.cur)+')'],['Equity value',fM(eq,a.cur)],
        ['÷ diluted shares',fS(a.shares)],['Implied price per share',fN(price)]]}};
}
export function dcfDefaults(co){
  const h=co.hist,g=cagr(h[0]?.revenue,h[4]?.revenue,4);
  const gBase=g??0,margin=safeDiv(co.ltm?.ebitda,co.ltm?.revenue)??safeDiv(h[4]?.ebitda,h[4]?.revenue)??0;
  // Defaults derive from observable data where it exists: the exit multiple from the
  // same-sector peer median (UNIVERSE), and a margin path that glides halfway to the
  // historical median instead of holding LTM flat. Both remain analyst-editable.
  const peerEvs=Object.values(UNIVERSE).filter(c=>c.sector===co.sector&&c.ticker!==co.ticker&&c.ltm?.ebitda>0&&Number.isFinite(c.debt)&&Number.isFinite(c.cash))
    .map(c=>(c.price*c.shares+c.debt-c.cash)/c.ltm.ebitda).filter(v=>Number.isFinite(v)&&v>0).sort((a,b)=>a-b);
  const peerExit=peerEvs.length?Math.round(clamp(peerEvs[Math.floor(peerEvs.length/2)],5,25)*2)/2:null;
  const mHist=[...(h||[])].map(x=>x?.revenue>0&&Number.isFinite(x?.ebitda)?x.ebitda/x.revenue:null).filter(Number.isFinite).sort((a,b)=>a-b);
  const mTarget=mHist.length?margin+(mHist[Math.floor(mHist.length/2)]-margin)/2:margin;
  return{sector:co.sector,baseRevenue:co.ltm?.revenue??h[4]?.revenue,growth:[gBase,gBase*0.9,gBase*0.85,gBase*0.7,gBase*0.6],
    margin:Array.from({length:5},(_,i)=>+(margin+(mTarget-margin)*(i+1)/5).toFixed(4)),
    daPct:co.daPct,capexPct:co.capexPct,nwcPct:0.03,tax:co.tax,wacc:null,tgr:0.03,
    tvMethod:'GORDON',exitMult:peerExit??10,exitMultProv:peerExit!=null?`ASSUM · ${peerEvs.length}-peer median EV/EBITDA (${peerExit}x), rounded`:'ASSUM · default 10x — no same-sector peer data',
    netDebt:netClaims(co),shares:co.sharesDil,cur:co.cur};
}
export function netClaims(co){
  if(!Number.isFinite(co.debt)||!Number.isFinite(co.cash))return null;
  return co.debt-(co.unrestrictedCash??co.cash)+(co.preferred??0)+(co.minorityInterest??0)+(co.pensionDeficit??0)+(co.leaseAdjustment??0)-(co.nonOperatingAssets??0);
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

export function peerMultiples(p){const mc=p.price*p.shares,claims=netClaims(p),ev=claims==null?null:mc+claims,l=p.ltm;
  return{p,ev,mc,evRev:safeDiv(ev,l.revenue),evEbitda:safeDiv(ev,l.ebitda),pe:safeDiv(mc,l.netIncome),pb:safeDiv(mc,h4(p).equity)}}
export const h4=co=>co.hist[4];
export function compsAnalysis(co,excl){
  const peers=Object.values(UNIVERSE).filter(c=>c.sector===co.sector&&c.ticker!==co.ticker&&!excl.has(c.ticker)&&c.prov===co.prov&&c.ltm?.basis===co.ltm?.basis&&(!co.ltm?.asOf||c.ltm?.asOf&&Math.abs(Date.parse(c.ltm.asOf)-Date.parse(co.ltm.asOf))<=100*86400000));
  const rows=peers.map(peerMultiples);
  // Comparability score: 100 = identical scale, decaying one point per 1% of a
  // decade of size difference. Peers are ordered by it — sector membership alone
  // is too broad a screen for comp sets.
  rows.forEach(r=>{const mc=r.p&&Number.isFinite(r.p.price)&&r.p.shares>0?r.p.price*r.p.shares:null;
    const sc=mc&&co.price>0&&Number.isFinite(co.shares)?Math.abs(Math.log(mc/(co.price*co.shares))):null;
    r.comparability=sc==null?null:Math.max(0,Math.round((1-sc/Math.LN10)*100));});
  rows.sort((a,b)=>(b.comparability??-1)-(a.comparability??-1));
  const pool=k=>rows.map(r=>r[k]).filter(v=>v!=null&&isFinite(v)&&v>0);
  const st={evEbitda:stats6(pool('evEbitda')),evRev:stats6(pool('evRev')),pe:stats6(pool('pe'))};
  const subj={ebitda:co.ltm.ebitda,rev:co.ltm.revenue,ni:co.ltm.netIncome,claims:netClaims(co),sh:co.sharesDil};
  const implied=(mult,metric,equity)=>{const value=mult*metric,eq=equity?value:value-subj.claims,ev=equity?null:value;return{ev,eq,price:Math.max(0,eq)/subj.sh}};
  const bank=/bank|financial|insurance/i.test(co.sector);
  const mk=(key,stat,metric)=>{const s=st[key];if(!s||!(metric>0)||!(subj.sh>0)||(subj.claims==null&&key!=='pe')||bank&&key!=='pe')return null;const m=customMult[key]??s[stat];if(!m||!isFinite(m))return null;return{mult:m,...implied(m,metric,key==='pe'),p25:implied(s.p25,metric,key==='pe'),p75:implied(s.p75,metric,key==='pe')}};
  const res={rows,st,peers,
    evEbitda:mk('evEbitda',selStat,subj.ebitda),evRev:mk('evRev',selStat,subj.rev),
    pe:(subj.ni>0?mk('pe',selStat,subj.ni):null)};
  // The blend no longer averages across bases: EV/EBITDA and EV/Revenue share the
  // enterprise basis (median of the available pair); P/E is an equity-basis method and
  // is reported separately instead of being averaged in (banks: P/E is the blend).
  const evPrices=[res.evEbitda?.price,res.evRev?.price].filter(v=>Number.isFinite(v)&&v>=0).sort((x,y)=>x-y);
  res.blendBasis=bank?'P/E':'median of EV-method implied prices';
  res.blend=bank?(Number.isFinite(res.pe?.price)?res.pe.price:null)
    :(evPrices.length?evPrices[Math.floor(evPrices.length/2)]:null);
  return res;
}

export function scenarios(co,base){
  // Scenario geometry is anchored to the company's own history, not a universal shock:
  // growth deltas from the dispersion of realized revenue growth, margin deltas from the
  // historical trough/peak, WACC deltas from observed beta. Probabilities are the shared
  // pre-registered neutral prior (SCEN_PRIOR) — see also industryPrior (IRM §8).
  const hs=(co?.hist||[]).map(h=>h&&Number.isFinite(h.revenue)&&h.revenue>0?h.revenue:null).filter(Number.isFinite);
  const gArr=[];for(let i=1;i<hs.length;i++)gArr.push(hs[i]/hs[i-1]-1);
  const ms=(co?.hist||[]).map(h=>h&&Number.isFinite(h.revenue)&&h.revenue>0&&Number.isFinite(h.ebitda)?h.ebitda/h.revenue:null).filter(Number.isFinite);
  const mNow=Number.isFinite(base.margin?.at(-1))?base.margin.at(-1):(ms.at(-1)??0.2);
  const s6=gArr.length>=2?stats6(gArr):null,m6=ms.length?stats6(ms):null;
  const gDn=s6?clamp(s6.median-s6.p25,0.02,0.15):0.03;      // bear growth: left-tail dispersion, floored at 2pp
  const gUp=s6?clamp(s6.p75-s6.median,0.01,0.10):0.02;      // bull growth: right-tail dispersion
  const mDn=Math.min(-0.02,m6?m6.min-mNow:-0.04);           // bear margin: revert toward historical trough
  const mUp=Math.max(0.02,m6?m6.max-mNow:0.05);             // bull margin: toward historical peak
  const beta=Number.isFinite(co?.beta)?co.beta:1;
  const wDn=clamp(0.005+0.015*Math.max(0,beta-1),0.005,0.03);
  const wUp=-clamp(0.004+0.008*Math.max(0,beta-1),0.004,0.015);
  const mk=(nm,cls,prob,ov)=>({nm,cls,prob,ov,nObs:gArr.length});
  return[
   mk('BEAR','pi-bear',SCEN_PRIOR.bear,{gD:-gDn,mD:clamp(mDn,-0.20,-0.02),wacc:wDn,tgr:0.02}),
   mk('BASE','pi-base',SCEN_PRIOR.base,{gD:0,mD:0,wacc:0,tgr:base.tgr}),
   mk('BULL','pi-bull',SCEN_PRIOR.bull,{gD:gUp,mD:clamp(mUp,0.02,0.15),wacc:wUp,tgr:Math.min(base.tgr+0.01,base.wacc-0.02)})];
}
export function runScen(co,base,scen){
  // Linked base forecasts retain accounting identities. Scenario forecasts are rebuilt
  // from the same opening accounts by analysisFor; standalone defaults use ratio drivers.
  return scen.map(s=>{const r=dcf({...base,
    growth:base.growth.map(g=>g+s.ov.gD),
    margin:base.margin.map(m=>clamp(m+s.ov.mD,-1,0.8)),
    wacc:base.wacc+s.ov.wacc,tgr:s.ov.tgr});
    return{...s,price:r.price,r}});
}
export function monteCarlo(base,d,runs,cur){
  const random=mulberry(d.seed??202601),normal=()=>Math.sqrt(-2*Math.log(Math.max(random(),1e-12)))*Math.cos(2*Math.PI*random());
  if(!Number.isInteger(runs)||runs<1||runs>100000)return{error:'Simulation count must be 1–100000',px:[],runs:0};
  const rhoRate=d.rateCorr??0.5; // WACC and TGR are both rate-driven; shared factor with disclosed correlation
  const px=[];let skip=0;
  for(let i=0;i<runs;i++){
    // Conditional resampling of the rate pair keeps TGR < WACC instead of discarding the
    // whole draw, which truncated the price distribution and biased the tails.
    let w,g,tries=0;
    do{const zr=normal(),ze=normal();
      w=base.wacc+zr*d.waccSd; // zr is the shared rate factor; TGR loads on it with correlation rhoRate
      g=d.gMean+(rhoRate*zr+Math.sqrt(1-rhoRate*rhoRate)*ze)*d.gSd;
      if(++tries>50)break;
    }while(!(g<w-0.002));
    const z=normal(),growthShock=z*(d.growthSd??0.015),marginShock=(0.5*z+Math.sqrt(0.75)*normal())*d.mSd;
    const r=dcf({...base,wacc:w,tgr:Math.min(g,w-0.002),tvMethod:'GORDON',
      growth:base.growth.map(x=>x+growthShock),
      margin:base.margin.map(m=>m+marginShock)});
    if(isFinite(r.price))px.push(r.price);else skip++;
  }
  px.sort((a,b)=>a-b);const q=p=>qtile(px,p);
  return{runs:px.length,skip,seed:d.seed??202601,mean:px.length?sum(px)/px.length:null,median:q(.5),p5:q(.05),p25:q(.25),p75:q(.75),p95:q(.95),px};
}
function npv(flows,r){return flows.reduce((s,f,i)=>s+f/Math.pow(1+r,i),0)}
function irrFlows(flows){let lo=-0.9999,hi=10,flo=npv(flows,lo);const fhi=npv(flows,hi);
  if(!Number.isFinite(flo)||!Number.isFinite(fhi)||flo*fhi>0)return null;
  for(let i=0;i<200;i++){const m=(lo+hi)/2,fm=npv(flows,m);if(Math.abs(fm)<1e-9)return m;if(flo*fm<=0)hi=m;else{lo=m;flo=fm}}
  return(lo+hi)/2}
export function lboRun(i){
  const required=['entryEv','debtPct','feesPct','rev0','tax','capexPct','rate','amort','sweep','years','exitMult','growth','margin','daPct','nwcPct'];
  if(!required.every(k=>Number.isFinite(i[k]))||i.entryEv<=0||i.rev0<=0||i.years<1||i.years>20||!Number.isInteger(i.years)||i.growth<=-1||i.exitMult<=0||['debtPct','feesPct','tax','capexPct','rate','amort','sweep','daPct'].some(k=>i[k]<0||i[k]>1)||i.debtPct>=1||i.tax>=1)return{error:'Complete valid LBO operating and financing assumptions required',rows:[],irr:null,moic:null};
  const openingDebt=i.entryEv*i.debtPct,minCash=i.minCash??0,revolverLimit=i.revolverLimit??0;
  const targetCash0=Number.isFinite(i.targetCash0)&&i.targetCash0>=0?i.targetCash0:null;
  const distPct=Number.isFinite(i.distributionPct)?clamp(i.distributionPct,0,1):0; // share of post-sweep excess cash distributed annually
  if(!Number.isFinite(minCash)||minCash<0||!Number.isFinite(revolverLimit)||revolverLimit<0)return{error:'Invalid liquidity assumptions',rows:[],irr:null,moic:null};
  // Cash-free/debt-free option: acquired cash stays in the business and offsets the sponsor's
  // minimum-cash funding; sponsor equity only tops up to the required minimum (never funds twice).
  const cash0=targetCash0!=null?Math.max(minCash,targetCash0):minCash;
  const topUp=targetCash0!=null?Math.max(0,minCash-targetCash0):minCash;
  let debt=openingDebt,cash=cash0,revolver=0,breached=false,distTotal=0;
  const eq0=i.entryEv-openingDebt+i.entryEv*i.feesPct+topUp;
  let rev=i.rev0,nwc=rev*i.nwcPct,rows=[];
  for(let y=1;y<=i.years;y++){
    rev*=1+i.growth;const ebitda=rev*i.margin;
    const interest=(debt+revolver)*i.rate,dAndA=rev*i.daPct,ebit=ebitda-dAndA,ebt=ebit-interest;
    const taxes=Math.max(ebt,0)*i.tax,ni=ebt-taxes,dn=rev*i.nwcPct-nwc;nwc=rev*i.nwcPct;
    const cfd=ni+dAndA-rev*i.capexPct-dn,mandDue=Math.min(debt,openingDebt*i.amort);
    let available=cash+cfd,draw=Math.min(Math.max(0,minCash+mandDue-available),Math.max(0,revolverLimit-revolver));
    available+=draw;revolver+=draw;
    const shortfall=Math.max(0,minCash+mandDue-available),mand=Math.min(mandDue,Math.max(0,available-minCash));
    available-=mand;debt-=mand;
    const revolverPay=Math.min(revolver,Math.max(0,available-minCash));revolver-=revolverPay;available-=revolverPay;
    const sweep=Math.min(debt,Math.max(0,available-minCash)*i.sweep);debt-=sweep;cash=available-sweep;
    // Optional distribution schedule: pay out a fixed share of post-sweep excess cash
    // each year — a dividend-recap path that single-exit IRR cannot represent.
    const dist=Math.max(0,cash-minCash)*distPct;cash-=dist;distTotal+=dist;
    const totalDebt=debt+revolver,leverage=ebitda>0?totalDebt/ebitda:null,coverage=interest>0?ebitda/interest:null;
    const covenantBreach=(i.maxLeverage!=null&&(leverage==null||leverage>i.maxLeverage))||(i.minCoverage!=null&&interest>0&&(coverage==null||coverage<i.minCoverage));
    breached=breached||shortfall>1e-8||covenantBreach;
    rows.push({y,rev,ebitda,interest,dAndA,ebit,taxes,ni,dn,cfd,mand,mandDue,sweep,draw,revolverPay,revolver,cash,dist,shortfall,leverage,coverage,covenantBreach,endDebt:totalDebt});
  }
  const exitEv=rows.at(-1).ebitda*i.exitMult,exitDebt=debt+revolver,exitEq=Math.max(0,exitEv-exitDebt+cash);
  const moic=breached?null:exitEq/eq0,moicTotal=breached?null:(exitEq+distTotal)/eq0;
  // IRR from the dated cash-flow schedule (equity in, distributions y1..T−1, then the
  // final year's distribution together with the exit at t=T). With no distributions
  // this reduces to MOIC^(1/n)−1 exactly.
  const irr=breached?null:irrFlows([-eq0,...rows.slice(0,-1).map(r=>r.dist),exitEq+(rows.at(-1).dist??0)]);
  const entryEbitda=i.rev0*i.margin,entryMultiple=entryEbitda>0?i.entryEv/entryEbitda:null;
  const attribution=entryMultiple==null?null:{operatingGrowth:(rows.at(-1).ebitda-entryEbitda)*entryMultiple,multipleChange:rows.at(-1).ebitda*(i.exitMult-entryMultiple),deleveraging:openingDebt-exitDebt,cashBuild:cash-cash0,acquiredCash:targetCash0??0,fees:-i.entryEv*i.feesPct};
  return{eq0,rows,exitEv,exitEq,moic,moicTotal,distTotal,irr,exitDebt,openingDebt,exitCash:cash,breached,attribution,warning:breached?'Returns withheld: liquidity shortfall or covenant breach. Model refinancing, restructuring or additional equity.':null};
}
export function maRun(co,acq,prem,stockPct,synBase,synMult,options={}){
  if(!co||!acq||co.cur!==acq.cur)return{error:'Select an acquirer in the same currency. Cross-currency transactions require a reviewed FX and funding model.'};
  if(![prem,stockPct,synBase,synMult,co.price,co.sharesDil,co.debt,acq.price,acq.sharesDil,h4(co)?.netIncome,h4(acq)?.netIncome,h4(co)?.interest].every(Number.isFinite)||co.price<=0||acq.price<=0||co.sharesDil<=0||acq.sharesDil<=0||prem<0||stockPct<0||stockPct>1||synBase<0||synMult<0)return{error:'Valid prices, shares, earnings, target interest and transaction inputs are required'};
  const offer=co.price*(1+prem),eqP=offer*co.sharesDil,fees=eqP*0.02;
  const uses=eqP+co.debt+fees;
  // Funding mix is explicit: cash share of external funding, target cash applied against
  // uses (capped at available unrestricted cash), remainder in new debt.
  const cashShare=Number.isFinite(options.cashShare)?clamp(options.cashShare,0,1):0.4;
  const targetCashUsed=Number.isFinite(options.targetCashUsed)?Math.max(0,Math.min(options.targetCashUsed,co.unrestrictedCash??co.cash??0,uses*(1-stockPct))):0;
  const external=Math.max(0,uses*(1-stockPct)-targetCashUsed);
  const cash=external*cashShare,nd=external-cash,stock=uses*stockPct;
  const acqPx=acq.price,niA=h4(acq).netIncome,niT=h4(co).netIncome;
  const rate=options.rate??0.08,tax=options.tax??co.tax,cashYield=options.cashYield??0.02,ppaAmort=options.ppaAmort??0,integrationCost=options.integrationCost??0;
  if(![rate,tax,cashYield,ppaAmort,integrationCost].every(Number.isFinite)||tax<0||tax>=1||rate<0||cashYield<0||ppaAmort<0||integrationCost<0)return{error:'Invalid financing or purchase-accounting assumptions'};
  const shIssued=stock/acqPx;
  const aNi=niA+niT,aSh=acq.sharesDil+shIssued;
  const eps0=niA/acq.sharesDil,eps1=aNi/aSh;
  const afterTaxFin=(nd*rate+cash*cashYield)*(1-tax),interestAddback=h4(co).interest*(1-tax);
  const phase1=Math.min(1/2,1); // Y1 synergy realization per the min(y/2,1) phasing below
  const years=[1,2,3].map(y=>{const syn=synBase*Math.min(y/2,1);
    const cost=y===1?integrationCost:0,ni=niA+niT+interestAddback+(syn-ppaAmort-cost)*(1-tax)-afterTaxFin;const eps=ni/aSh;return{y,syn,cost,ni,eps,acc:eps0>0?eps/eps0-1:null}});
  // EPS break-even synergies (Y1 at the Y1 realization rate)
  const be=((afterTaxFin+eps0*aSh-niA-niT-interestAddback)/(1-tax)+ppaAmort+integrationCost)/phase1;
  const synV=synBase*synMult;
  return{offer,eqP,fees,uses,cash,nd,stock,targetCashUsed,cashShare,eps0,eps1,years,be,synV,shIssued,interestAddback,afterTaxFin,bal:Math.abs((cash+nd+stock+targetCashUsed)-uses)<Math.max(1e-8,uses*1e-10),warning:cash>(acq.unrestrictedCash??acq.cash)?'Required acquirer cash exceeds available cash; financing is not feasible as modeled.':null};
}

/* ---------------- model auditor ---------------- */
export function audit(co,ctx){
  const c=[];
  const add=(l,ok,warn,d)=>c.push({l,s:!ok?'ERROR':warn?'WARN':'PASS',d:d||''});
  add('WACC > terminal growth',ctx.wacc>ctx.tgr,ctx.wacc-ctx.tgr<0.015,`Δ = ${((ctx.wacc-ctx.tgr)*100).toFixed(2)}pp — narrow spread flags estimation risk`);
  add('Diluted share count positive',ctx.shares>0,false,fS(ctx.shares)+' shares');
  add('Market versus modeled enterprise value',Number.isFinite(ctx.evMkt)&&Number.isFinite(ctx.evDcf),Math.abs(ctx.evMkt-ctx.evDcf)/ctx.evMkt>=0.5,
    `Market EV ${fM(ctx.evMkt,co.cur)} vs DCF EV ${fM(ctx.evDcf,co.cur)} — divergence is expected; investigate if > 50%`);
  add('Scenario probabilities = 100%',Math.abs(ctx.psum-1)<1e-9,false,`Σ = ${fP(ctx.psum,1)}`);
  add('Currency evidence',Boolean(co.cur),co.prov==='DEMO'||!co.hist?.every(h=>h.currency===co.cur),`Valuation currency: ${co.cur}; confirm statement and quotation units in the source register.`);
  add('Peer EBITDA comparability',co.sector!=='Banking',co.sector==='Banking',
    co.sector==='Banking'?'Banking metrics are not EBITDA-comparable — use a reviewed equity or book-value model':'Accounting differences and normalized earnings require documented source review; the application does not automatically reconcile GAAP/IFRS/Ind AS.');
  const nd=ctx.netDebt/ctx.ebitda;
  add('Leverage within modeling range',Number.isFinite(nd)&&nd<6,nd>3,`Net debt / EBITDA = ${fX(nd)}${nd>6?' — equity value highly sensitive to EV assumptions':''}`);
  // Earnings quality from reported cash flow: the data already exists in hist.
  const hq=co.hist?.[4];
  const cfoNi=hq&&Number.isFinite(hq.cfo)&&Number.isFinite(hq.netIncome)&&hq.netIncome>0?hq.cfo/hq.netIncome:null;
  add('Cash conversion (CFO / net income)',Number.isFinite(cfoNi)&&cfoNi>=0.8,cfoNi!=null&&cfoNi<0.5,`CFO/NI = ${fX(cfoNi)} — sustained conversion below 1x flags accrual-heavy earnings`);
  const accruals=hq&&Number.isFinite(hq.cfo)&&Number.isFinite(hq.netIncome)&&Number.isFinite(hq.assets)&&hq.assets>0?(hq.netIncome-hq.cfo)/hq.assets:null;
  add('Accrual ratio ((NI − CFO)/assets)',Number.isFinite(accruals)&&accruals<=0.05,accruals!=null&&accruals>0.10,`= ${fP(accruals)} — high positive accruals are an earnings-quality warning`);
  return c;
}
