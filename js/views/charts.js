import { analysisFor } from '../analysis.js';
import { $, fN, clamp, mulberry, hsh, stats6 } from '../utils.js';
import { S, baseFor } from '../state.js';
import { byTicker } from '../data.js';
import { dcf, sensGrid, reverse, monteCarlo } from '../engines.js';
import { precedents, histBins } from './tabs-valuation.js';
import { toastMsg } from '../settings.js';
import { render } from './shell.js';

// Read the active palette once per chart, including after theme changes.
let printing=false;
function chartPalette(){
  if(printing||window.matchMedia?.('print').matches)return {grid:'#d5d9d7',label:'#424b46',text:'#17221b',accent:'#116548',bar:'#357c60',fill:'#d9e8df'};
  const style=getComputedStyle(document.documentElement);
  return Object.fromEntries(['grid','label','text','accent','bar','fill'].map(key=>[key,style.getPropertyValue('--chart-'+key).trim()]));
}
window.addEventListener('themechange',()=>{
  if(S.view!=='co')return;
  drawMCHist();drawPx(document.querySelector('[data-tf].on')?.dataset.tf||'1Y');
});
export function drawPx(tf){
  const colors=chartPalette();
  const cv=$('#pxchart');if(!cv)return;
  const n=tf==='1M'?22:tf==='3M'?66:252;
  const co=byTicker(S.t),r=mulberry(hsh(co.ticker+'px'));
  if(co.prov!=='DEMO'){const x=cv.getContext('2d');x.clearRect(0,0,cv.width,cv.height);x.fillStyle=colors.label;x.font='12px sans-serif';x.fillText('Historical price series unavailable; no synthetic live chart.',12,30);return;}
  let p=co.price;const ser=[];
  for(let i=0;i<n;i++){p/= (1+(r()-0.485)*0.02);ser.unshift(p)}
  const dpr=devicePixelRatio||1,W=cv.clientWidth,H=300;cv.width=W*dpr;cv.height=H*dpr;
  const x=cv.getContext('2d');x.scale(dpr,dpr);x.clearRect(0,0,W,H);
  const lo=Math.min(...ser)*0.98,hi=Math.max(...ser)*1.02;
  const X=i=>i/(ser.length-1)*(W-10)+5,Y=v=>H-20-(v-lo)/(hi-lo)*(H-40);
  x.strokeStyle=colors.grid;for(let i=0;i<5;i++){const y=20+i*(H-40)/4;x.beginPath();x.moveTo(0,y);x.lineTo(W,y);x.stroke()}
  x.beginPath();ser.forEach((v,i)=>i?x.lineTo(X(i),Y(v)):x.moveTo(X(i),Y(v)));
  x.strokeStyle=colors.accent;x.lineWidth=1.6;x.stroke();
  x.lineTo(W-5,H-20);x.lineTo(5,H-20);x.closePath();x.fillStyle=colors.fill;x.fill();
  x.fillStyle=colors.label;x.font='10px IBM Plex Mono';x.fillText(fN(hi,1),6,14);x.fillText(fN(lo,1),6,H-8);
}

export function drawMCHist(){
  const colors=chartPalette();
  const cv=$('#mchist');if(!cv||!S.mc.res?.runs)return;
  const r=S.mc.res,co=byTicker(S.t),{bins,mn,mx}=histBins(r.px);
  const dpr=devicePixelRatio||1,W=cv.clientWidth,H=230;cv.width=W*dpr;cv.height=H*dpr;
  const x=cv.getContext('2d');x.scale(dpr,dpr);x.clearRect(0,0,W,H);
  const mb=Math.max(...bins),bw=(W-20)/bins.length;
  bins.forEach((b2,i)=>{const h2=b2/mb*(H-46);const px0=10+i*bw;
    x.fillStyle=b2?colors.bar:'transparent';if(b2)x.fillRect(px0,H-24-h2,bw-1,h2)});
  const X=v=>10+(v-mn)/(mx-mn)*(W-20);
  x.strokeStyle=colors.accent;x.setLineDash([4,3]);x.beginPath();x.moveTo(X(co.price),6);x.lineTo(X(co.price),H-24);x.stroke();x.setLineDash([]);
  x.fillStyle=colors.accent;x.font='10px IBM Plex Mono';x.fillText('PX '+fN(co.price,1),X(co.price)+3,14);
  x.fillStyle=colors.label;x.fillText(fN(mn,1),10,H-8);x.fillText(fN(r.p25,1)+' — P25',10+(r.p25-mn)/(mx-mn)*(W-20),H-8);x.fillText(fN(mx,1),W-50,H-8);
}

export function afterTab(){
  if(S.tab==='markets'){drawPx('1Y')}
  if(S.tab==='valuation'){requestAnimationFrame(()=>{if(S.mc.res)drawMCHist()});
    if(!S.mc.res && !S.mc.running)doMC(5000,false)}
}

// Preset simulation volatilities — disclosed assumptions, not estimated distributions;
// the Monte Carlo note renders these exact values so the UI never quotes a stale figure.
export const MC_DEFAULTS={growthSd:0.015,mSd:0.02,waccSd:0.01,gMean:null,gSd:0.005,seed:202601};
export function doMC(runs,toast=true){
  if(S.mc.running) return;
  if(dcf(baseFor(S.t)).error)return;
  const b=baseFor(S.t);
  S.mc.running=true;S.mc.runs=runs;S.mc.res=null;render();
  const ticker=S.t,generation=S.mc.generation||0;
  setTimeout(()=>{baseFor(ticker);if(S.t!==ticker||generation!==(S.mc.generation||0))return;S.mc.res=monteCarlo(b,{...MC_DEFAULTS,gMean:b.tgr},runs);
    S.mc.running=false;
    if(toast)toastMsg(`Monte Carlo complete — ${S.mc.res.runs.toLocaleString()} valid runs`, 'ok');render();},30);
}

window.addEventListener('beforeprint',()=>{printing=true;drawMCHist();});
window.addEventListener('afterprint',()=>{printing=false;drawMCHist();});
window.matchMedia?.('print').addEventListener('change',e=>{printing=e.matches;drawMCHist();});
