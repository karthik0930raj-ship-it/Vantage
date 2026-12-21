const members=['AgentsAndInfra','DevicesAndConsumer'];
function segments(html,end){
 const contexts=new Map(),out=[];
 for(const [,id,body] of html.matchAll(/<xbrli:context id="([^"]+)">([\s\S]*?)<\/xbrli:context>/gi)){
  const member=body.match(/StatementBusinessSegmentsAxis">msft:(\w+)Member</)?.[1];
  const j=members.indexOf(member);
  if(j<0||body.split('<xbrldi:explicitMember').length!==2)continue;
  const year=body.match(/startDate>(\d{4})-07-01</)?.[1];
  if(!year)continue;
  const offset=+end.slice(0,4)-Number(end.slice(5,7)<='06')-Number(year);
  if([0,1].includes(offset)&&body.includes('endDate>'+(+end.slice(0,4)-offset)+end.slice(4)+'<'))contexts.set(id,j+4*offset);
 }
 for(const [,attrs,value] of html.matchAll(/<ix:nonFraction ([^>]+)>([\d,]+)<\/ix:nonFraction>/gi)){
  const j=contexts.get(attrs.match(/contextRef="([^"]+)"/)?.[1]);
  if(j===undefined||!attrs.includes('scale="6"'))continue;
  const k=['RevenueFromContractWithCustomerExcludingAssessedTax','OperatingIncomeLoss'].findIndex(t=>attrs.includes('name="us-gaap:'+t+'"'));
  if(k>=0)out[j+2*k]=Number(value.replaceAll(',',''))*(attrs.includes('sign="-"')?-1:1);
 }
 return out;
}
async function enrich(c,sec,fetchHtml){
 const read=async f=>segments(await fetchHtml('https://www.sec.gov/Archives/edgar/data/789019/'+f.accession.replaceAll('-','')+'/msft-'+f.end.replaceAll('-','')+'.htm'),f.end);
 const a=await read(c);
 if(a[0]+a[1]!==c.revenue||a[2]+a[3]!==c.ebit)throw Error('Segment tie failed');
 const fy=c.fy-Number(!c.annual),g=sec.facts['us-gaap'];
 const ends=[(fy-1)+'-09-30',(fy-1)+'-12-31',fy+'-03-31',fy+'-06-30'];
 const facts=(tag,end)=>g[tag].units.USD.filter(x=>x.start===(fy-1)+'-07-01'&&x.end===end&&x.filed<=c.filed&&/^10-[KQ]/.test(x.form)).sort((a,b)=>b.filed.localeCompare(a.filed));
 const annual=facts('RevenueFromContractWithCustomerExcludingAssessedTax',ends[3])[0];
 const prior=c.annual?a:fy===2026?[268127,63712]:await read({end:ends[3],accession:annual.accn});
 if(prior[0]+prior[1]!==annual.val/1e6)throw Error('Annual segment mismatch');
 c.segments=c.annual?[0,0,0,0,...prior.slice(0,2)]:[...a.slice(0,4),prior[0]-a[4],prior[1]-a[5]];
 let previous=[0,0];
 c.quarters=ends.map(end=>{
  const value=t=>facts(t,end)[0]?.val/1e6;
  const totals=[value('NetCashProvidedByUsedInOperatingActivities'),value('PaymentsToAcquirePropertyPlantAndEquipment')+value('RightOfUseAssetObtainedInExchangeForFinanceLeaseLiability')];
  const q=totals.map((v,i)=>v-previous[i]);previous=totals;
  return [end,...q];
 });
 return c;
}
module.exports={segments,enrich};
