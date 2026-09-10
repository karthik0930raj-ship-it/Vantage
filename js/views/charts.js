import { $, fN, clamp, sum, mulberry, hsh, stats6 } from '../utils.js';
import { S, baseFor, scenFor } from '../state.js';
import { byTicker } from '../data.js';
import { dcf, compsAnalysis, runScen, sensGrid, reverse, monteCarlo } from '../engines.js';
import { precedents, histBins } from './tabs-valuation.js';
import { toastMsg } from '../settings.js';
import { render } from './shell.js';

/* ---------------- football field & charts ---------------- */
export function drawFF(){
  const cv=$('#ff');if(!cv)return;
  const co=byTicker(S.t),b=baseFor(S.t),d=dcf(b);if(d.error)return;
  const C=compsAnalysis(co,S.excl),scen=runScen(co,b,scenFor(S.t)),wv=sum(scen.map(s=>s.price*s.prob));
  const m=stats6(precedents(co).map(t=>t.m)),precLo=co.ltm.ebitda*(m.p25)-co.debt+co.cash,precHi=co.ltm.ebitda*(m.p75)-co.debt+co.cash;
  const waccs=[.10,.105,.11,.115,.12,.125,.13,.135,.14,.145,.15],tgrs=[.01,.02,.03,.04];
  const g=sensGrid(b,waccs,tgrs);const all=g.flatMap(r=>r.row);
  const compsLo=Math.min(C.evEbitda?.p25?.price??C.evEbitda.price,C.evRev?.p25?.price??C.evRev.price),compsHi=Math.max(C.evEbitda?.p75?.price??C.evEbitda.price,C.evRev?.p75?.price??C.evRev.price);
  const rg=reverse(b,'tgr',co.price);
  const bars=[
   ['Trading comps',clamp(compsLo,0,null),compsHi],
   ['Precedent txns',precLo/co.sharesDil,precHi/co.sharesDil],
   ['DCF (sensitivity)',Math.min(...all),Math.max(...all)],
   ['Reverse DCF ±1pp',...(()=>{const lo=dcf({...b,tgr:clamp((isFinite(rg)?rg:b.tgr)-0.01,0,b.wacc-0.005)}).price;const hi=dcf({...b,tgr:clamp((isFinite(rg)?rg:b.tgr)+0.01,0,b.wacc-0.005)}).price;return[Math.min(lo,hi),Math.max(lo,hi)]})()],
   ['Scenarios (bear–bull)',scen[0].price,scen[2].price],
   ['Prob-weighted',wv*0.97,wv*1.03]];
  if(S.mc.res){const r2=S.mc.res;bars.splice(5,0,['Monte Carlo (P25–P75)',r2.p25,r2.p75])}
  const dpr=devicePixelRatio||1,W=cv.clientWidth,H=360;cv.width=W*dpr;cv.height=H*dpr;
  const x=cv.getContext('2d');x.scale(dpr,dpr);x.clearRect(0,0,W,H);
  const padL=130,padR=24,padT=14,padB=30;
  const lo=Math.min(...bars.map(b2=>b2[1]),co.price)*0.9,hi=Math.max(...bars.map(b2=>b2[2]),co.price)*1.06;
  const X=v=>padL+(v-lo)/(hi-lo)*(W-padL-padR);
  x.font='10px IBM Plex Mono';
  for(let i=0;i<=5;i++){const v=lo+(hi-lo)*i/5;x.strokeStyle='#1c242e';x.beginPath();x.moveTo(X(v),padT);x.lineTo(X(v),H-padB);x.stroke();
    x.fillStyle='#5b6b7c';x.fillText(fN(v,1),X(v)-10,H-12)}
  x.strokeStyle='#d9a441';x.setLineDash([5,4]);x.beginPath();x.moveTo(X(co.price),padT);x.lineTo(X(co.price),H-padB);x.stroke();x.setLineDash([]);
  x.fillStyle='#d9a441';x.fillText('PX '+fN(co.price,1),X(co.price)+4,padT+9);
  const bh=22,gap=(H-padT-padB)/bars.length;
  bars.forEach((b2,i)=>{const y=padT+gap*i+(gap-bh)/2;
    x.fillStyle='#8494a5';x.font='10px IBM Plex Sans';x.fillText(b2[0],8,y+bh/2+3);
    x.fillStyle='#2e5c8a';x.beginPath();x.roundRect(X(b2[1]),y,Math.max(X(b2[2])-X(b2[1]),2),bh,3);x.fill();
    x.fillStyle='#c9d3de';x.font='10px IBM Plex Mono';x.fillText(fN(b2[1],1),X(b2[1])-2,y-4);
    x.fillText(fN(b2[2],1),X(b2[2])-18,y-4)});
}

export function drawPx(tf){
  const cv=$('#pxchart');if(!cv)return;
  const n=tf==='1M'?22:tf==='3M'?66:252;
  const co=byTicker(S.t),r=mulberry(hsh(co.ticker+'px'));
  let p=co.price;const ser=[];
  for(let i=0;i<n;i++){p/= (1+(r()-0.485)*0.02);ser.unshift(p)}
  const dpr=devicePixelRatio||1,W=cv.clientWidth,H=300;cv.width=W*dpr;cv.height=H*dpr;
  const x=cv.getContext('2d');x.scale(dpr,dpr);x.clearRect(0,0,W,H);
  const lo=Math.min(...ser)*0.98,hi=Math.max(...ser)*1.02;
  const X=i=>i/(ser.length-1)*(W-10)+5,Y=v=>H-20-(v-lo)/(hi-lo)*(H-40);
  x.strokeStyle='#1c242e';for(let i=0;i<5;i++){const y=20+i*(H-40)/4;x.beginPath();x.moveTo(0,y);x.lineTo(W,y);x.stroke()}
  x.beginPath();ser.forEach((v,i)=>i?x.lineTo(X(i),Y(v)):x.moveTo(X(i),Y(v)));
  x.strokeStyle='#d9a441';x.lineWidth=1.6;x.stroke();
  x.lineTo(W-5,H-20);x.lineTo(5,H-20);x.closePath();x.fillStyle='rgba(217,164,65,.07)';x.fill();
  x.fillStyle='#5b6b7c';x.font='10px IBM Plex Mono';x.fillText(fN(hi,1),6,14);x.fillText(fN(lo,1),6,H-8);
}

export function drawMCHist(){
  const cv=$('#mchist');if(!cv||!S.mc.res)return;
  const r=S.mc.res,co=byTicker(S.t),{bins,mn,mx}=histBins(r.px);
  const dpr=devicePixelRatio||1,W=cv.clientWidth,H=230;cv.width=W*dpr;cv.height=H*dpr;
  const x=cv.getContext('2d');x.scale(dpr,dpr);x.clearRect(0,0,W,H);
  const mb=Math.max(...bins),bw=(W-20)/bins.length;
  bins.forEach((b2,i)=>{const h2=b2/mb*(H-46);const px0=10+i*bw;
    const inRange=(r.p25<=co.price&&co.price<=r.p75);
    x.fillStyle=b2?'#2e5c8a':'transparent';if(b2)x.fillRect(px0,H-24-h2,bw-1,h2)});
  const X=v=>10+(v-mn)/(mx-mn)*(W-20);
  x.strokeStyle='#d9a441';x.setLineDash([4,3]);x.beginPath();x.moveTo(X(co.price),6);x.lineTo(X(co.price),H-24);x.stroke();x.setLineDash([]);
  x.fillStyle='#d9a441';x.font='10px IBM Plex Mono';x.fillText('PX '+fN(co.price,1),X(co.price)+3,14);
  x.fillStyle='#5b6b7c';x.fillText(fN(mn,1),10,H-8);x.fillText(fN(r.p25,1)+' — P25',10+(r.p25-mn)/(mx-mn)*(W-20),H-8);x.fillText(fN(mx,1),W-50,H-8);
}

export function afterTab(){
  if(S.tab==='markets'){drawPx('1Y')}
  if(S.tab==='valuation'){requestAnimationFrame(()=>{drawFF();if(S.mc.res)drawMCHist()});
    if(!S.mc.res && !S.mc.running)doMC(5000,false)}
  if(S.tab==='comps'){}
}

export function doMC(runs,toast=true){
  if(S.mc.running) return;
  const co=byTicker(S.t),b=baseFor(S.t);
  S.mc.running=true;S.mc.runs=runs;S.mc.res=null;render();
  setTimeout(()=>{S.mc.res=monteCarlo(b,{gSd:0.015,mSd:0.02,waccSd:0.01,gMean:b.tgr,gSd:0.005},runs);
    S.mc.running=false;
    if(toast)toastMsg(`Monte Carlo complete — ${S.mc.res.runs.toLocaleString()} valid runs`, 'ok');render();
    if(S.tab==='valuation')requestAnimationFrame(()=>{drawFF();drawMCHist()})},30);
}
