// Dated capital evidence is separate from provider screening fields. This validates
// completeness and arithmetic; source authenticity and instrument terms need review.
export const CLAIM_FIELDS=['debt','cash','restrictedCash','preferred','minorityInterest','pensionDeficit','leaseAdjustment','nonOperatingAssets'];
const text=x=>typeof x==='string'&&x.trim()&&!/^(OPEN|TBD|TODO|PENDING|CANDIDATE)\b/i.test(x.trim());
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
export function capitalStructure(co,dossier){
 const issues=[],x=dossier?.capitalStructure;
 const fail=()=>({supported:false,status:'UNAVAILABLE — capital claims and dilution are not completely evidenced',issues,basicShares:null,dilutedShares:null,netClaims:null,valuationDebt:null,rows:[]});
 if(!x){issues.push('Dated capitalStructure with complete claims, share register and instrument-universe evidence required.');return fail();}
 if(typeof co.cur!=='string'||!/^[A-Z]{3}$/.test(co.cur))issues.push('A supported three-letter valuation currency is required; missing currency is not USD.');
 if(typeof co.sector!=='string'||!co.sector.trim()||/^(UNAVAILABLE|UNKNOWN|UNCLASSIFIED|N\/A)\b/i.test(co.sector.trim()))issues.push('Reported sector classification is required; missing sector is not Software.');
 const statementCurrencies=[co.ltm?.currency,Array.isArray(co.hist)?co.hist.at(-1)?.currency:null];
 if(co.currencyMismatch||statementCurrencies.some(c=>typeof c==='string'&&c.trim()&&!/^(UNAVAILABLE|UNKNOWN|N\/A|NONE)$/i.test(c.trim())&&c!==co.cur))issues.push('Statement and valuation currencies differ; a reviewed source correction/FX bridge is required before applying this capital register.');
 const sources=new Set((Array.isArray(dossier.sources)?dossier.sources:[]).filter(s=>s?.id&&/^https?:\/\//.test(s.url||'')&&s.period&&date(s.accessedAt)).map(s=>s.id));
 if(!date(x.asOf)||x.asOf!==dossier.valuationDate||x.currency!==co.cur)issues.push('Capital currency and as-of date must match the valuation dossier.');
 if(!Number.isFinite(co.price)||!(co.price>0))issues.push('Positive finite reference share price required for treasury-stock dilution.');
 const supported=r=>r&&sources.has(r.sourceId)&&text(r.rationale)&&!(/^(UNAVAILABLE|UNKNOWN|INCOMPLETE|UNREVIEWED|OPEN|PENDING|ASSUM|ASSUMED)(?:\b|_)/i.test(String(r.status||'').trim()));
 if(!supported(x.commonShares)||!Number.isFinite(x.commonShares?.value)||x.commonShares.value<=0)issues.push('Sourced point-in-time common shares required; weighted-average EPS shares are not a share register.');
 if(!supported(x.instrumentUniverse))issues.push('Source and conclusion confirming completeness of options, warrants, RSUs and convertibles required, including a supported absence.');
 if(!Array.isArray(x.instruments))issues.push('Explicit instrument array required; [] requires instrument-universe evidence.');
 const policy=x.materialityPolicy,policyValid=supported(policy)&&Number.isFinite(policy.maxAmount)&&policy.maxAmount>=0;
 const amounts={},exceptions=[],claimRows=[];
 for(const key of CLAIM_FIELDS){
  const r=x.claims?.[key];
  if(!supported(r)){issues.push(`${key}: source and rationale required; missing is not zero.`);continue;}
  if(r.status&&!['SUPPORTED','REPORTED','CALCULATED','IMMATERIAL'].includes(r.status)){issues.push(`${key}: unavailable or assumed claims cannot become sourced amounts.`);continue;}
  if(r.status==='IMMATERIAL'){
   if(['debt','cash'].includes(key)||!policyValid||!Number.isFinite(r.upperBound)||r.upperBound<0){issues.push(`${key}: immateriality needs a documented policy and finite nonnegative bound; debt/cash need amounts.`);continue;}
   amounts[key]=0;exceptions.push({key,upperBound:r.upperBound,sourceId:r.sourceId,rationale:r.rationale});
  }else if(Number.isFinite(r.value)&&r.value>=0)amounts[key]=r.value;
  else{issues.push(`${key}: explicit nonnegative amount or supported bounded immateriality required.`);continue;}
  claimRows.push({key,amount:amounts[key],sourceId:r.sourceId,status:r.status==='IMMATERIAL'?'IMMATERIAL — assumed zero within disclosed bound':r.value===0?'SOURCED ZERO':'SOURCE-LINKED AMOUNT',upperBound:r.upperBound??null});
 }
 const uncertainty=exceptions.reduce((n,r)=>n+r.upperBound,0);
 if(exceptions.length&&uncertainty>policy.maxAmount)issues.push('Aggregate omitted-claim upper bounds exceed the materiality policy.');
 if(Number.isFinite(amounts.cash)&&Number.isFinite(amounts.restrictedCash)&&amounts.restrictedCash>amounts.cash)issues.push('Restricted cash exceeds total cash.');
 for(const key of ['debt','cash'])if(Number.isFinite(co[key])&&Number.isFinite(amounts[key])&&Math.abs(co[key]-amounts[key])>Math.max(.01,Math.abs(co[key])*1e-8))issues.push(`${key}: sourced claim does not reconcile to provider/reference accounts; record an explicit source correction first.`);
 let incrementalShares=0,convertedDebt=0;const rows=[],ids=new Set();
 for(const r of Array.isArray(x.instruments)?x.instruments:[]){
  if(!r?.id||ids.has(r.id)||!supported(r)||!['OPTION','WARRANT','RSU','CONVERTIBLE'].includes(r.type)){issues.push('Every instrument needs a unique ID, supported type, source and treatment rationale.');continue;}
  ids.add(r.id);let incremental=0;
  if(r.type==='CONVERTIBLE'){
   if(!Number.isFinite(r.face)||r.face<0||!['DEBT','IF_CONVERTED'].includes(r.treatment)){issues.push(`${r.id}: face and DEBT/IF_CONVERTED treatment required.`);continue;}
   if(r.treatment==='IF_CONVERTED'){
    if(!(r.conversionPrice>0)||co.price<r.conversionPrice){issues.push(`${r.id}: in-the-money if-converted treatment requires a positive conversion price no higher than reference price.`);continue;}
    incremental=r.face/r.conversionPrice;convertedDebt+=r.face;
   }
  }else{
   if(!Number.isFinite(r.units)||r.units<0){issues.push(`${r.id}: nonnegative instrument units required.`);continue;}
   if(r.type==='RSU')incremental=r.units;
   else if(!Number.isFinite(r.exercisePrice)||r.exercisePrice<0){issues.push(`${r.id}: nonnegative exercise price required.`);continue;}
   else incremental=r.units*Math.max(0,1-r.exercisePrice/co.price);
  }
  incrementalShares+=incremental;rows.push({...r,incrementalShares:incremental});
 }
 if(Number.isFinite(amounts.debt)&&convertedDebt>amounts.debt+.01)issues.push('If-converted principal exceeds total reported debt; debt would be counted twice or go negative.');
 if(issues.length)return{...fail(),rows,claimRows,exceptions};
 const valuationDebt=amounts.debt-convertedDebt,unrestrictedCash=amounts.cash-amounts.restrictedCash;
 const netClaims=valuationDebt-unrestrictedCash+amounts.preferred+amounts.minorityInterest+amounts.pensionDeficit+amounts.leaseAdjustment-amounts.nonOperatingAssets;
 if(![netClaims,incrementalShares+x.commonShares.value,valuationDebt,unrestrictedCash].every(Number.isFinite)){issues.push('Capital totals overflow or are non-finite.');return{...fail(),rows,claimRows,exceptions};}
 const downsideBound=exceptions.filter(r=>['cash','nonOperatingAssets'].includes(r.key)).reduce((n,r)=>n+r.upperBound,0),upsideBound=uncertainty-downsideBound;
 return{supported:true,status:exceptions.length?'SOURCE-LINKED WITH BOUNDED IMMATERIALITY EXCEPTIONS':'SOURCE-LINKED — independent verification outstanding',asOf:x.asOf,currency:x.currency,basicShares:x.commonShares.value,dilutedShares:x.commonShares.value+incrementalShares,incrementalShares,convertedDebt,valuationDebt,unrestrictedCash,netClaims,netClaimsRange:[netClaims-downsideBound,netClaims+upsideBound],claims:amounts,claimRows,rows,exceptions,issues:[],referencePrice:co.price,convention:'Options/warrants: units × max(0, 1 − exercise/reference price); RSUs: units; if-converted debt: face/conversion price added to shares and face removed from claims once. All amounts in currency units; shares in units. This is a valuation dilution bridge, not GAAP diluted EPS.'};
}
export function applyCapitalStructure(co,dossier){
 if(co.prov==='DEMO'||!co.prov)return co;
 const capitalBridge=capitalStructure(co,dossier);
 return{...co,capitalBridge,shares:capitalBridge.basicShares,sharesDil:capitalBridge.dilutedShares};
}
export function resolvedNetClaims(co){
 if(co.capitalBridge?.supported)return co.capitalBridge.netClaims;
 if(co.prov&&co.prov!=='DEMO')return null;
 if(!Number.isFinite(co.debt)||!Number.isFinite(co.cash))return null;
 return co.debt-(co.unrestrictedCash??co.cash)+(co.preferred??0)+(co.minorityInterest??0)+(co.pensionDeficit??0)+(co.leaseAdjustment??0)-(co.nonOperatingAssets??0);
}
