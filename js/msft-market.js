const symbols=['MSFT','CRM','ORCL','GOOGL','AMZN','ADBE'];
const key='vantage.openbb.msft.v1';
const fmt=v=>Number.isFinite(v)?v.toFixed(2):'—';
let snapshot=null,message='',busy=false;
export function normalize(items){
  const ms=items[0],year=ms?.statements?.find(p=>p.end==='2026-06-30');
  const quote=ms?.forward?.[0];
  if(!/^\d{4}-\d{2}-\d{2}$/.test(quote?.date)||ms?.symbol!=='MSFT'||year?.lines?.length!==11||year.lines.some(l=>l.status!=='Match')||
    year.lines[0].sec!==331839000000||quote.sales?.year_ago_revenue!==year.lines[0].sec||
    !quote.pe||!ms.forward[1]?.sales?.mean||!Number.isFinite(Date.parse(ms.asOf)))
    throw Error('Need reconciled FY26 financials, a fresh MSFT quote and aligned FY27–28 estimates.');
  const c=ms.capital;
  if(c?.end!=='2026-09-30'||c.filed>quote.date||quote.date>'2027-06-30'||quote.date<c.end||
     ![c.cash,c.investments,c.current,c.long,c.leases,c.basic,c.diluted,quote.shares].every(n=>Number.isFinite(n)&&n>=0)||
     !quote.shares||!c.basic||c.diluted<c.basic||quote.shareDate>quote.date)
    throw Error('Capital filing or forecast period unavailable');
  const actuals=year.lines.map(l=>[l.vendor,l.sec].map(n=>n/(l.unit==='USD'?1e6:1)));
  const peers=symbols.map((ticker,i)=>{
    const data=items[i], [a,b]=data?.forward||[];
    if(data?.symbol!==ticker||!a||!b||a.date!==quote.date||(!a.pe&&!b.pe&&!a.ps&&!b.ps))return {ticker};
    return {ticker,price:a.price,shares:a.shares/1e6,shareDate:a.shareDate,
      eps:[a.eps?.mean,b.eps?.mean],sales:[a.sales?.mean/1e6,b.sales?.mean/1e6],
      pe:[a.pe,b.pe],ps:[a.ps,b.ps]};
  });
  return {capital:c,actuals,peers,date:quote.date,asOf:new Date(ms.asOf).toISOString()};
}
try{
  const items=JSON.parse(localStorage.getItem(key));
  if(items)snapshot=normalize(items);
}catch{/* No valid saved market snapshot. */}
export function marketSnapshot(){return snapshot;}
export function rebase(base,snap){
  const input=structuredClone(base);
  const {capital:c,date,peers:[ms]}=snap;
  const elapsed=(Date.parse(date)-Date.parse(c.end))/86400000;
  const [rate,yieldRate,,issue,repay,buybacks,leases]=input.policy[0];
  const debt=c.current+c.long+c.leases;
  const liquid=c.cash+c.investments;
  const interest=(liquid*yieldRate-debt*rate)*(1-input.assumptions[4])*elapsed/365;
  const ratio=elapsed/273;
  const dividend=ms.shares*.98;
  const cashBeforeFCFF=liquid+interest+(issue-repay+leases-buybacks)*ratio-(date>='2026-12-10'?dividend:0);
  const payable=date>='2026-11-19'&&date<'2026-12-10'?dividend:0;
  const grossDebt=debt+(issue-repay+leases)*ratio;
  const diluted=ms.shares+c.diluted-c.basic;
  input.trade={date,quote:ms.price,grossDebt,cashBeforeFCFF,payable,interest,diluted};
  input.assumptions[5]=grossDebt+4000+payable-cashBeforeFCFF;
  input.assumptions[6]=diluted;
  return input;
}
export function streetCase(base,snap){
  const input=rebase(base,snap);
  const [fy27,fy28]=snap.peers[0].sales;
  const consumer=15484+47711*(1+input.drivers[0][1]);
  const agents=fy27-consumer;
  input.drivers[0][0]=(agents-76795)/206455-1;
  input.drivers[1][0]=(fy28-consumer*(1+input.drivers[1][1]))/agents-1;
  input.actualRevenue=snap.actuals[0][1];
  return input;
}
export function median(peers,k,i){
  const a=peers.slice(1).map(p=>p[k]?.[i]).filter(Number.isFinite).sort((a,b)=>a-b);
  return a.length<3?null:(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;
}
export function marketPanel(base,calc,table){
  let html='<button type="button" class="btn" id="ms-refresh" '+(busy?'disabled':'')+'>Refresh OpenBB</button> <span role="status">'+message+'</span>';
  if(!snapshot)return html+'<p>Compare saved Base with a separate FY27–28 consensus DCF and five peers. Refresh does not change your scenarios.</p>';
  const {actuals,peers,date,asOf}=snapshot,ms=peers[0];
  try{
    const street=calc(streetCase(base,snapshot)),live=rebase(base,snapshot),house=calc(live),t=live.trade;
    const pe=median(peers,'pe',1);
    html+='<h3>Street DCF $'+fmt(street.value)+' · Rebased Base $'+fmt(house.value)+' · Close $'+fmt(ms.price)+'</h3>'+
      '<p>Close '+date+' · Retrieved '+asOf+' · Street vs close '+fmt(100*(street.value/ms.price-1))+'%. ACT/365 · First three discount periods '+house.flows.slice(0,3).map(f=>f.days).join(' / ')+' days.</p>'+
      '<p>Estimated at close ($m) · Liquidity '+fmt(t.cashBeforeFCFF+house.preTradeCash)+' · Debt incl. finance leases '+fmt(t.grossDebt)+' · Base claims '+fmt(house.tradeClaims)+' · Street claims '+fmt(street.tradeClaims)+' · Diluted shares '+fmt(t.diluted)+'m.</p>'+
      '<p>SEC '+snapshot.capital.end+' balances rolled with scenario FCFF, net interest, financing and the $0.98 dividend. $4bn operating reserve. Common shares at '+ms.shareDate+' plus quarterly dilution. Trade-date estimates, not reported balances.</p>'+
      '<p>FY26 revenue $'+fmt(actuals[0][1]/1000)+'bn · Operating income $'+fmt(actuals[1][1]/1000)+'bn · 11/11 annual checks matched. FY27 / FY28 consensus $'+ms.sales.map(n=>fmt(n/1000)).join('bn / $')+'bn.</p>'+
      '<p>Next fiscal year peer median P/E '+fmt(pe)+'× · Implied MSFT '+(pe&&ms.eps[1]?'$'+fmt(pe*ms.eps[1]):'unavailable')+'. Fiscal years vary. Medians require three peers. Missing values excluded.</p>'+
      table(['Issuer','FY0 P/E','FY1 P/E','FY0 P/S','FY1 P/S'],peers.map(p=>[p.ticker,...['pe','ps'].flatMap(k=>[0,1].map(i=>fmt(p[k]?.[i])))]));
  }catch{html+='<p>Street sensitivity unavailable for these assumptions.</p>';}
  return html;
}
export async function refreshMarket(render){
  if(busy)return;
  busy=true;
  try{
    const items=[];
    for(const ticker of symbols){
      message='Refreshing '+ticker+'…';render();
      const res=await fetch('/api/openbb/'+ticker+'?refresh=1',{cache:'no-store'});
      if(!res.ok&&ticker==='MSFT')throw Error();
      const item=res.ok?await res.json():null;
      items.push(item&&{symbol:item.symbol,capital:item.capital,forward:item.forward,asOf:item.asOf,statements:ticker==='MSFT'?item.statements:[]});
      if(ticker==='MSFT')normalize(items);
    }
    const next=normalize(items);
    if(next.peers.filter(p=>p.price).length<4)throw Error();
    snapshot=next;
    message='Refreshed. Export master Excel for the OpenBB and Street tabs.';
    try{localStorage.setItem(key,JSON.stringify(items));}catch{message='Refreshed for this session only.';}
  }catch{message='Refresh incomplete. Check SEC, FY26 alignment and provider coverage. Prior data retained.';}
  finally{busy=false;render();}
}
