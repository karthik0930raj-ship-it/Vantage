import {rolling} from './msft-roll.js';
const symbols=['MSFT','CRM','ORCL','GOOGL','AMZN','ADBE'];
const key='vantage.openbb.msft.v1';
const fmt=v=>Number.isFinite(v)?v.toFixed(2):'—';
let snapshot=null,message='',busy=false;
export function normalize(items){
  const ms=items[0],c=ms?.capital,annualEnd=(c?.fy-Number(!c?.annual))+'-06-30';
  const year=ms?.statements?.find(p=>p.end===annualEnd);
  const quote=ms?.forward?.[0];
  if(!/^\d{4}-\d{2}-\d{2}$/.test(quote?.date)||ms?.symbol!=='MSFT'||year?.lines?.length!==11||year.lines.some(l=>l.status!=='Match')||
    quote.sales?.year_ago_revenue!==year.lines[0].sec||
    !quote.pe||!ms.forward[1]?.sales?.mean||!Number.isFinite(Date.parse(ms.asOf)))
    throw Error('Need reconciled annual financials, a fresh MSFT quote and aligned two-year estimates.');
  if(!c?.accession||c.segments?.length!==6||!c.segments.every(Number.isFinite)||
     c.quarters?.length!==4||!c.quarters.every(q=>/^\d{4}-\d{2}-\d{2}$/.test(q[0])&&[q[1],q[2]].every(v=>Number.isFinite(v)&&v>0))||
     !/^10-[KQ](\/A)?$/.test(c.form)||c.annual!==c.form.startsWith('10-K')||
     ![c.end,c.filed].every(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d)))||
     ![c.assets,c.liabilities,c.equity,c.ppe,c.revenue,c.ebit,c.income,c.cfo,c.cfi,c.cff,c.capex,c.leaseAdds,c.depreciation,c.amort].every(Number.isFinite)||
     c.filed<c.end||c.filed>quote.date||Date.parse(quote.date)-Date.parse(c.end)>170*86400000||quote.date<c.end||
     ![c.cash,c.investments,c.current,c.long,c.leases,c.basic,c.diluted,quote.shares].every(n=>Number.isFinite(n)&&n>=0)||
     !quote.shares||!c.basic||c.diluted<c.basic||quote.shareDate>quote.date)
    throw Error('Capital filing or forecast period unavailable');
  if(!c.annual&&c.end!=='2026-09-30'&&!Number.isFinite(c.wcRelease))throw Error('Incomplete cash flow bridge');
  const actuals=year.lines.map(l=>[l.vendor,l.sec].map(n=>n/(l.unit==='USD'?1e6:1)));
  const peers=symbols.map((ticker,i)=>{
    const data=items[i], [a,b]=data?.forward||[];
    if(data?.symbol!==ticker||!a||!b||a.date!==quote.date||(!a.pe&&!b.pe&&!a.ps&&!b.ps))return {ticker};
    return {ticker,price:a.price,shares:a.shares/1e6,shareDate:a.shareDate,
      eps:[a.eps?.mean,b.eps?.mean],sales:[a.sales?.mean/1e6,b.sales?.mean/1e6],
      pe:[a.pe,b.pe],ps:[a.ps,b.ps]};
  });
  return {annualEnd,capital:c,actuals,peers,date:quote.date,asOf:new Date(ms.asOf).toISOString()};
}
try{
  const items=JSON.parse(localStorage.getItem(key));
  if(items){
    const saved=normalize(items);
    // Older sessions could save an intraday tick as a close.
    if(Date.parse(saved.asOf)>=Date.parse(saved.date+'T20:00:00Z'))snapshot=saved;
  }
}catch{/* No valid saved market snapshot. */}
export function marketSnapshot(){return snapshot;}
export function median(peers,k,i){
  const a=peers.slice(1).map(p=>p[k]?.[i]).filter(Number.isFinite).sort((a,b)=>a-b);
  return a.length<3?null:(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;
}
export function marketPanel(base,calc,table){
  let html='<button type="button" class="btn" id="ms-refresh" '+(busy?'disabled':'')+'>Refresh OpenBB</button> <span role="status">'+message+'</span>';
  if(!snapshot)return html+'<p>Compare saved Base with a separate two-year consensus DCF and five peers. Refresh does not change your scenarios.</p>';
  const {actuals,peers,date,asOf}=snapshot,ms=peers[0];
  try{

    const plan=calc(base),house=rolling(base,plan,snapshot),street=rolling(base,plan,snapshot,true);
    const c=snapshot.capital;
    html+='<h3>Street DCF $'+fmt(street.value)+' · Rebased Base $'+fmt(house.value)+' · Close $'+fmt(ms.price)+'</h3>'+
      '<p>SEC '+c.form+' through '+c.end+' · Filed '+c.filed+' · Close '+date+' · Retrieved '+asOf+'</p>'+
      '<p>Reported YTD ($m) · Sales '+fmt(c.revenue)+' · EBIT '+fmt(c.ebit)+' · Net income '+fmt(c.income)+' · Operating cash '+fmt(c.cfo)+'</p>'+
      '<p>Opening liquidity '+fmt(c.cash+c.investments)+' · Debt including leases '+fmt(c.current+c.long+c.leases)+' · Estimated diluted shares '+fmt(ms.shares+c.diluted-c.basic)+'m · Base net claims '+fmt(house.claims)+'m.</p>'+
      '<p>YTD working capital release '+fmt(house.rows[74][1])+'m · Dividend bridge '+fmt(house.rows[75][1].v)+'m. 11 annual checks matched. Segment growth and margins apply to unreported sales. Street assigns the sales gap to Agents. Quarter-end forecasts use the last fiscal year’s operating cash and investment patterns.</p>'+
      table(['Actual quarter','CFO ($m)','Capex incl. leases ($m)'],c.quarters);
    for(const [title,result] of [['Rebased',house],['Street',street]]){
      html+='<details><summary>'+title+' · Rolling statements and DCF</summary>'+table(['USD m',...result.periods.map(r=>'FY'+r[21])],result.rows.slice(21,73).flatMap((row,i)=>i>=33&&i<=34?[]:[[row[0],...result.periods.map(r=>fmt(r[i+22]))]]))+'</details>';
    }
    const pe=median(peers,'pe',1);
    html+=      '<p>Next fiscal year peer median P/E '+fmt(pe)+'× · Implied MSFT '+(pe&&ms.eps[1]?'$'+fmt(pe*ms.eps[1]):'unavailable')+'. Fiscal years vary. Medians require three peers. Missing values excluded.</p>'+
      table(['Issuer','FY0 P/E','FY1 P/E','FY0 P/S','FY1 P/S'],peers.map(p=>[p.ticker,...['pe','ps'].flatMap(k=>[0,1].map(i=>fmt(p[k]?.[i])))]));
  }catch{html+='<p>Street sensitivity unavailable for these assumptions.</p>';}
  return html;
}
export async function loadBackground(render){
  try{
    const res=await fetch('/api/msft-background',{cache:'no-store'});
    if(!res.ok)return;
    const items=await res.json();
    if(!items)return;
    const next=normalize(items);
    if(busy||next.peers.filter(p=>p.price).length<4||snapshot&&(next.asOf<=snapshot.asOf||next.date<snapshot.date||next.capital.end<snapshot.capital.end))return;
    snapshot=next;
    message='Loaded background refresh.';
    render();
    localStorage.setItem(key,JSON.stringify(items));
  }catch{/* Keep the last validated snapshot when offline. */}
}
export async function refreshMarket(render){
  if(busy)return;
  busy=true;
  try{
    message='Refreshing OpenBB and the Excel feed…';render();
    const res=await fetch('/api/msft-background',{method:'POST',headers:{'X-Vantage-Refresh':'1'}});
    if(!res.ok)throw Error();
    const items=await res.json();
    const next=normalize(items);
    if(next.peers.filter(p=>p.price).length<4)throw Error();
    if(snapshot&&(next.capital.end<snapshot.capital.end||next.date<snapshot.date))throw Error();
    snapshot=next;
    message='Updated the local Excel feed. Connected workbooks refresh within five minutes.';
    try{localStorage.setItem(key,JSON.stringify(items));}catch{message='Refreshed for this session only.';}
  }catch{message='Refresh incomplete. Check SEC, fiscal alignment and provider coverage. Prior data retained.';}
  finally{busy=false;render();}
}
