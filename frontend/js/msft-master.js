import {marketSnapshot,streetCase,rebase} from './msft-market.js';
import {zip} from './office.js';
import {statements} from './msft-statements.js';
import {calculateMicrosoft,formulaSheets} from './msft.js';
import {scenario} from './activision.js';

// The local template is the desktop Excel build, with ordinary (non-ZIP64) entries.
async function unpack(bytes){
  const view=new DataView(bytes.buffer),decoder=new TextDecoder(),files=[];
  const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
  const end=bytes.length-22;
  if(u32(end)!==0x06054b50)throw Error('Invalid master workbook');
  let pos=u32(end+16);
  for(let i=0;i<u16(end+10);i++){
    const offset=u32(pos+42),start=offset+30+u16(offset+26)+u16(offset+28);
    const name=decoder.decode(bytes.slice(pos+46,pos+46+u16(pos+28)));
    let data=bytes.slice(start,start+u32(pos+20));
    if(u16(pos+10)===8){
      const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      data=new Uint8Array(await new Response(stream).arrayBuffer());
    }
    if(data.length!==u32(pos+24))throw Error('Invalid sheet data');
    files.push({name,data});
    pos+=46+u16(pos+28)+u16(pos+30)+u16(pos+32);
  }
  return files;
}
function update(xml,values){
  return xml.replace(/<c r="([A-Z]+\d+)"[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g,(cell,ref)=>{
    if(Number.isFinite(values[ref]))return cell.replace(/<v>[^<]*<\/v>/,'<v>'+values[ref]+'</v>');
    // Avoid showing stale template calculations in readers without recalculation.
    return cell.includes('<f')?cell.replace(/<v>[^<]*<\/v>/,''):cell;
  });
}
export async function masterBook(cases,merger,bytes){
  const files=await unpack(bytes);
  const sheet=(n,values)=>{
    const file=files.find(f=>f.name==='xl/worksheets/sheet'+n+'.xml');
    file.data=update(new TextDecoder().decode(file.data),values);
  };
  const base=calculateMicrosoft(cases[0]),forecast=statements(cases[0],base);
  const cells={};
  forecast.forEach((row,i)=>Object.entries(row).forEach(([n,v])=>cells['CDEFGHIJKL'[i]+n]=v));
  sheet(2,cells);
  formulaSheets(cases).slice(0,3).forEach(({rows},i)=>{
    const values={};
    rows.forEach((row,r)=>row.forEach((cell,c)=>{
      const ref='ABCDEFGHIJKLMN'[c]+(r+1);
      if(cell?.f)values[ref]=cell.v;
      else if(/^B[2-8]$|^[B-EGH](1[5-9]|2[0-4])$|^[E-H]2[89]$|^[B-G]44$/.test(ref))values[ref]=cell;
    }));
    sheet(5+i,values);
  });
  const deal={};
  for(let i=0;i<5;i++)scenario(merger,i).forEach((row,r)=>deal['BCDEF'[i]+(r+1)]=row.value);
  sheet(11,deal);
  sheet(1,{B3:base.value,B5:calculateMicrosoft(cases[1]).value,B6:calculateMicrosoft(cases[2]).value,
    B7:base.implied,C10:base.value,B16:deal.B44,B17:deal.B53,B18:deal.B54,B19:deal.B84});
  const snapshot=marketSnapshot();
  if(snapshot){
    const {actuals,peers,date,asOf}=snapshot;
    const serial=s=>Date.parse(s)/86400000+25569;
    const live={B2:serial(asOf),B3:serial(date),B4:serial('2026-06-30')};
    actuals.forEach(([vendor,sec],i)=>{
      live['B'+(17+i)]=vendor;live['C'+(17+i)]=sec;
    });
    peers.forEach((p,i)=>{
      if(!p.price)return;
      [p.price,p.shares,...p.eps,...p.sales,serial(p.shareDate)].forEach((v,j)=>{
        live['BCDEFGL'[j]+(7+i)]=v;
      });
    });
    const street=calculateMicrosoft(streetCase(cases[0],snapshot));
    const rebased=calculateMicrosoft(rebase(cases[0],snapshot));
    const c=snapshot.capital;
    Object.assign(live,{B39:serial(c.end),B40:serial(c.filed),B41:c.cash,B42:c.investments,
      B43:c.current,B44:c.long,B45:c.leases,B46:c.basic,B47:c.diluted,B60:rebased.value});
    live.B29=street.value;
    sheet(13,live);
    sheet(14,{B12:street.value});
    sheet(15,{B12:rebased.value});
  }else for(const n of [14,15])sheet(n,{B12:base.value});
  const wb=files.find(f=>f.name==='xl/workbook.xml');
  wb.data=new TextDecoder().decode(wb.data).replace(/<calcPr [^>]*\/>/,'<calcPr calcId="0" fullCalcOnLoad="1" calcMode="auto"/>');
  return zip(files);
}
