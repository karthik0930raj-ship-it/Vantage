import { fN, fX } from '../utils.js';
import { dcf } from '../engines.js';
function footballFieldSVG(co, bars, minP, maxP, D) {
  const W = 580, padL = 145, padR = 25, padT = 20, padB = 25;
  bars=bars.filter(b=>Number.isFinite(b.lo)&&Number.isFinite(b.hi));
  const H = Math.max(190, padT + padB + bars.length * 22);
  const range = Math.max(0.01, maxP - minP);
  const X = v => Math.round(padL + ((v - minP) / range) * (W - padL - padR));
  const pxX = Math.max(padL, Math.min(W - padR, X(co.price)));

  const ticks = [0, 0.33, 0.66, 1.0].map(frac => {
    const v = minP + frac * (maxP - minP);
    const x = X(v);
    return `<line x1="${x}" y1="${padT}" x2="${x}" y2="${H - padB}" stroke="var(--chart-grid)" stroke-width="1"/>
            <text x="${x}" y="${H - 8}" fill="var(--chart-label)" font-family="IBM Plex Mono" font-size="9" text-anchor="middle">${fN(v, 1)}</text>`;
  }).join('');

  const rowH = 22;
  const barSvg = bars.map((b, i) => {
    const y = padT + i * rowH + 2;
    const x1 = Math.max(padL, X(b.lo));
    const x2 = Math.min(W - padR, X(b.hi));
    const w = Math.max(x2 - x1, 0);
    const fill = 'var(--chart-bar)' ;
    return `
      <g>
        <text x="10" y="${y + 11}" fill="var(--chart-label)" font-family="IBM Plex Sans" font-size="10">${b.name}</text>
        ${b.lo===b.hi ? `<circle cx="${x1}" cy="${y+7}" r="3" fill="${fill}"/>` : `<rect x="${x1}" y="${y}" width="${w}" height="14" rx="3" fill="${fill}" fill-opacity="0.85"/>`}
        <text x="${Math.max(padL, x1 - 4)}" y="${y + 11}" fill="var(--chart-label)" font-family="IBM Plex Mono" font-size="9" text-anchor="end">${fN(b.lo, 1)}</text>
        <text x="${Math.min(W - 4, x2 + 4)}" y="${y + 11}" fill="var(--chart-text)" font-family="IBM Plex Mono" font-size="9" text-anchor="start">${fN(b.hi, 1)}</text>
      </g>`;
  }).join('');

  return `
    <div style="margin-top:14px">
      <div style="font-size:11px;font-weight:600;color:var(--faint);margin-bottom:4px">TRIANGULATION FOOTBALL FIELD (DISPERSION D = ${fX(D, 1)})</div>
      <svg role="img" aria-label="Valuation football field" width="100%" height="${H}" viewBox="0 0 ${W} ${H}" style="display:block;background:var(--bg2);border:1px solid var(--border);border-radius:4px">
        ${ticks}
        ${barSvg}
        <line x1="${pxX}" y1="10" x2="${pxX}" y2="${H - padB}" stroke="var(--chart-accent)" stroke-width="1.5" stroke-dasharray="4 3"/>
        <text x="${Math.min(W - 45, pxX + 4)}" y="16" fill="var(--chart-accent)" font-family="IBM Plex Mono" font-size="10" font-weight="700">PX ${fN(co.price, 1)}</text>
      </svg>
    </div>`;
}

export function footballField(a){
  const {co,base,dcfRes,compsRes,scen,ledgerRes,precPx,cwRes,D}=a;
  const values=[-.01,0,.01].flatMap(w=>[-.005,0,.005].map(g=>dcf({...base,wacc:base.wacc+w,tgr:base.tgr+g}).price)).filter(Number.isFinite);
  const scenario=scen.map(s=>s.price).filter(Number.isFinite);
  const bars=[
    ...['evEbitda','evRev','pe'].map(key=>({name:({evEbitda:'EV/EBITDA P25–P75',evRev:'EV/Revenue P25–P75',pe:'P/E P25–P75'})[key],lo:compsRes[key]?.p25?.price,hi:compsRes[key]?.p75?.price})),
    {name:'Precedent point',lo:precPx,hi:precPx},
    {name:'DCF assumption grid',lo:values.length?Math.min(...values):null,hi:values.length?Math.max(...values):null},
    {name:'Scenario range',lo:scenario.length?Math.min(...scenario):null,hi:scenario.length?Math.max(...scenario):null},
    {name:'Probability-weighted',lo:ledgerRes.v_pw,hi:ledgerRes.v_pw},
    {name:'Confidence-weighted',lo:cwRes.v_cw,hi:cwRes.v_cw}
  ].filter(b=>Number.isFinite(b.lo)&&Number.isFinite(b.hi));
  if(!bars.length)return '<p class="note">No supported valuation outputs.</p>';
  const all=[co.price,...bars.flatMap(b=>[b.lo,b.hi])].filter(Number.isFinite),min=Math.min(...all),max=Math.max(...all),padding=Math.max(1,(max-min)*.15);
  return footballFieldSVG(co,bars,min-padding,max+padding,D)+'<p class="note">DCF range: base WACC ±1 percentage point and terminal growth ±0.5 point (growth inactive for exit-multiple models). Invalid cells omitted. Trading comps show peer-multiple interquartile ranges. Circles denote point estimates; scenario range is not a statistical confidence interval. All outputs inherit the underlying calibration and review status.</p>';
}
