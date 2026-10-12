/* ---------------- utilities ---------------- */
export function hsh(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
export function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export const $=q=>document.querySelector(q), $$=q=>[...document.querySelectorAll(q)];
export const safeDiv=(n,d)=>(n==null||d==null||d===0||!isFinite(n/d))?null:n/d;
export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const sum=a=>a.reduce((s,x)=>s+(x||0),0);
export function fM(v,c){if(v==null||!isFinite(v))return'N/A';const s=v<0?'−':'';v=Math.abs(v);
  let u,b;if(v>=1e12){u='T';b=v/1e12}else if(v>=1e9){u='B';b=v/1e9}else if(v>=1e6){u='M';b=v/1e6}else if(v>=1e3){u='K';b=v/1e3}else{u='';b=v}
  const sym=c==='INR'?'₹':c==='USD'?'$':c==='GBP'?'£':c==='EUR'?'€':c==='JPY'?'¥':null;
  return s+(sym?sym:c?c+' ':'')+(b>=100?b.toFixed(0):b>=10?b.toFixed(1):b.toFixed(2))+u}
export function fS(v){if(v==null||!isFinite(v))return'N/A';const s=v<0?'−':'';v=Math.abs(v);
  return s+(v>=1e9?(v/1e9).toFixed(1)+'B':v>=1e6?(v/1e6).toFixed(1)+'M':v>=1e3?(v/1e3).toFixed(1)+'K':v.toFixed(0))}
export function fP(v,d=1){return(v==null||!isFinite(v))?'N/A':(v*100).toFixed(d)+'%'}
export function fX(v,d=1){return(v==null||!isFinite(v))?'N/A':v.toFixed(d)+'x'}
export function fN(v,d=2){return(v==null||!isFinite(v))?'N/A':v.toLocaleString('en-US',{maximumFractionDigits:d,minimumFractionDigits:d})}
export function cagr(b,e,y){if(!b||!e||y<=0||b<=0||e<=0)return null;return Math.pow(e/b,1/y)-1}
export function qtile(xs,p){const s=xs.filter(Number.isFinite).sort((a,b)=>a-b);if(!s.length)return null;const i=clamp(p,0,1)*(s.length-1),lo=Math.floor(i);return s[lo]+(s[Math.ceil(i)]-s[lo])*(i-lo)}
export function stats6(xs){if(!xs.length)return null;const s=[...xs].sort((a,b)=>a-b);
  return{min:s[0],p25:qtile(xs,.25),median:qtile(xs,.5),mean:sum(xs)/xs.length,p75:qtile(xs,.75),max:s[s.length-1]}}
export function bisect(f,lo,hi){let l=lo,h=hi,fl=f(l),fh=f(h);if(!Number.isFinite(fl)||!Number.isFinite(fh)||fl*fh>0)return NaN;if(fl===0)return l;if(fh===0)return h;for(let i=0;i<200;i++){const m=(l+h)/2,fm=f(m);if(!Number.isFinite(fm))return NaN;if(Math.abs(fm)<1e-12)return m;if(fl*fm<=0)h=m;else{l=m;fl=fm}}return(l+h)/2}
export const escapeHTML=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Single source of the pre-registered neutral scenario prior (IRM §8/§12): both the
// scenario engine and the probability ledger consume this constant — no parallel 30/50/20 hardcodes.
export const SCEN_PRIOR={bear:0.30,base:0.50,bull:0.20};
export const provTag=p=>({REPORTED:'<span class="prov p-rep">REPORTED</span>',CALC:'<span class="prov p-calc">CALC</span>',
  EST:'<span class="prov p-est">EST</span>',AS:'<span class="prov p-as">ASSUM</span>',DEMO:'<span class="prov p-demo">DEMO</span>',
  MGMT:'<span class="prov p-est">GUIDANCE</span>',CNS:'<span class="prov p-est">CONSENSUS</span>',
  NA:'<span class="prov p-na">N/A</span>',
  UNAVAILABLE:'<span class="prov p-na">UNAVAILABLE</span>'})[p]||'';

export function getProvTag(co, field, defaultTag) {
  if (!co) return provTag(defaultTag);
  if(co.prov==='UNAVAILABLE')return provTag('UNAVAILABLE');
  if (co.prov === 'LIVE') {
    if (co.provMap && co.provMap[field]) {
      return provTag(co.provMap[field]);
    }
    if (defaultTag === 'CALC') return provTag('CALC');
    if (defaultTag === 'EST') return provTag('EST');
    if (defaultTag === 'AS' || defaultTag === 'ASSUM') return provTag('AS');
    return provTag('REPORTED');
  }
  // DEMO MODE
  if (defaultTag === 'REPORTED' || defaultTag === 'DEMO') return provTag('DEMO');
  return provTag(defaultTag);
}
