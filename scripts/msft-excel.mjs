import fs from 'node:fs';
import {marketCells} from '../js/msft-master.js';
import {normalize} from '../js/msft-market.js';
import {appliedCases,calculateMicrosoft} from '../js/msft.js';
import {rolling} from '../js/msft-roll.js';

// Fixed schema. Excel refreshes a two-column text query, never scenario inputs.
export function publish(snapshot,file){
 const c=snapshot.capital;
 const cells=Object.entries(marketCells(snapshot)).map(([ref,v])=>['OpenBB!'+ref,v]);
 const values=[c.end,c.accession,c.revenue,c.ebit,c.income,c.cfo,c.cfi,c.cff,c.capex+c.leaseAdds,c.depreciation+c.amort];
 for(const [i,v] of values.entries())cells.push(['Both!B'+(i+1),v]);
 for(const [i,v] of [c.assets,c.liabilities,c.equity,c.ppe].entries())cells.push(['Both!B'+(15+i),v]);
 c.segments.forEach((v,i)=>cells.push(['Both!B'+(80+i),v]));
 c.quarters.forEach((q,i)=>q.forEach((v,j)=>cells.push(['Both!'+'ABC'[j]+(87+i),v])));
 cells.push(['Both!B75',c.annual?0:c.wcRelease??(c.end==='2026-09-30'?4820:NaN)]);
 const csv=cells.map(([key,v])=>{
   if(typeof v==='string'&&!/^\d[\d-]+$/.test(v))throw Error('Invalid filing identifier');
   return key+','+(typeof v==='string'||Number.isFinite(v)?v:'');
 }).join('\r\n');
 const temp=file+'.'+process.pid;
 fs.writeFileSync(temp,csv+'\r\n');
 fs.renameSync(temp,file);
}

if(process.argv[2]==='--connect'){
 const snap=normalize(JSON.parse(fs.readFileSync('tmp/msft-market.json')));
 publish(snap,'tmp/msft-excel.csv');
 const base=appliedCases()[0];
 const plan=calculateMicrosoft(base);
 // Convert the export's date-specific formulas into a permanent rolling grid.
 const grids=[true,false].map(street=>{
   const rows=rolling(base,plan,snap,street).rows;
   for(let i=0;i<10;i++){
     const x='BCDEFGHIJK'[i],at=(n,f)=>rows[n-1][i+1]={f};
     at(21,'YEAR(OpenBB!$B$4)+1+'+i);
     at(53,'DATE('+x+'21,6,30)-'+(i?'DATE('+x+'21-1,6,30)':'OpenBB!B39'));
     if(!i){
       const stub=n=>'IF(OpenBB!B39=OpenBB!B4,0,B'+n+')';
       at(25,'B50-'+stub(3));at(26,'B51-'+stub(4));
       at(30,'MAX(0,Base!F15-'+stub(10)+')');at(33,'-MAX(0,B52-'+stub(9)+')');
       const paid=[],future=[];
       for(let q=0;q<4;q++){
         const j=62+3*q,t=87+q;
         const weight=k=>k+t+'/SUM(INDEX('+k+'87:'+k+'90,1+B74):'+k+'90)';
         at(j,'IF(B74>'+q+',0,(B45-B33)*'+weight('B')+'+B33*'+weight('C')+')');
         at(j+1,'IF(B74>'+q+',0,DATE(B21-1,'+(10+3*q)+',0)-OpenBB!B3)');
         at(j+2,'IF(B'+(j+1)+'>0,B'+j+'/(1+Base!B2)^(B'+(j+1)+'/365),0)');
         future.push('IF(B'+(j+1)+'>0,B'+j+',0)');
         paid.push('IF(AND(B74<='+q+',B'+(j+1)+'<=0),'+weight('B')+',0)');
       }
       at(47,future.join('+'));at(54,'(B27*(1-Base!B6)+B35)*('+paid.join('+')+')');
       rows[73]=['Reported quarters',{f:'MOD(MONTH(OpenBB!B39)/3+2,4)'}];
     }
     const index='MAX(1,MIN(10,'+x+'21-2026))';
     for(let n=22;n<=73;n++){
       const cell=rows[n-1]?.[i+1];
       if(!cell?.f)continue;
       cell.f=cell.f.replace(/Base!([B-H])(?:1[5-9]|2[0-4])\b/g,(_,k)=>'INDEX(Base!'+k+'15:'+k+'24,'+index+')')
        .replace(/Base![E-N]71/g,'INDEX(Base!E71:N71,1,'+index+')')
        .replace(/Statements![C-L]([3-9])\b/g,(_,r)=>'INDEX(Statements!C'+r+':L'+r+',1,'+index+')');
     }
   }
   return rows.map(row=>row?.map(v=>v?.f?'='+v.f:v));
 });
 fs.writeFileSync('tmp/msft-grids.json',JSON.stringify(grids));
}
