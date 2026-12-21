import {capital} from './msft-capital.js';
import {screen} from './msft-screen.js';
import {xlsxBuild} from './office.js';

const labels=['Close ($)','Cash + investments','Reported EBIT','Sales','Common shares','Borrowings','Operating leases','Finance leases','Other financing','Preferred + minority','EPS latest','EPS prior quarter','EPS two quarters ago','EPS three quarters ago','Debt incl. finance leases','Net claims','Enterprise value','Trailing EPS','EV / EBIT','EV / sales','P / E'];
const basis='December 16, 2026 · USD millions except per-share data. Operating rents reduce EBIT, so row 8 is informational. Adobe shares use the basic quarterly average. Amazon other financing includes a rounded $9.3bn. Alphabet uses the Class A price for all common shares.';
const model=screen.map(([ticker,price,cash,ebit,sales],i)=>{
  const [shares,borrow,op,fin,other,pref,eps]=capital[ticker];
  const debt=borrow+fin+other, claims=debt+pref-cash, ev=price*shares+claims;
  const trailing=eps.reduce((a,b)=>a+b);
  const formula=(f,v)=>({f:f.replaceAll('@','BCDEFG'[i]),v,style:5});
  return [price,cash,ebit,sales,shares,borrow,op,fin,other,pref,...eps].map(number=>({number,style:2})).concat([
    formula('@7+@9+@10',debt),formula('@16+@11-@3',claims),formula('@2*@6+@17',ev),
    formula('SUM(@12:@15)',trailing),formula('@18/@4',ev/ebit),formula('@18/@5',ev/sales),formula('@2/@19',price/trailing)
  ]);
});
const rows=[['MSFT | Trading screen',...screen.map(r=>r[0])],...labels.map((l,i)=>[l,...model.map(c=>c[i])])];
const median=i=>model.slice(1).map(c=>c[i].v).sort((a,b)=>a-b)[2];
export function peerBook(){
  const summary=['EBIT','sales','EPS'].map((name,i)=>{
    const v=median(18+i),r=20+i;
    return [name+' median and implied $/share',{f:'MEDIAN(C'+r+':G'+r+')',v,style:5},
      {f:i===2?'B25*B19':'(B'+(23+i)+'*B'+(4+i)+'-B17)/B6',v:i===2?v*model[0][17].v:(v*screen[0][i+3]-model[0][15].v)/capital.MSFT[0],style:5}];
  });
  return xlsxBuild([{name:'Peers',widths:[39,...screen.map(()=>16)],rows:[...rows,...summary]},
    {name:'Basis',widths:[130],rows:[[basis.slice(0,basis.indexOf('Amazon'))],[basis.slice(basis.indexOf('Amazon'))],
    ['Blue inputs. Rows 23–25 use peer medians excluding MSFT in B and implied USD/share in C.'],
    ['Zero indicates no separate amount identified. Adobe finance leases are not separately disclosed.'],
    ['https://github.com/karthik0930raj-ship-it/Vantage/blob/main/reports/MSFT-AUDIT.md']]}]);
}
export function peerView(){
  return '<p>'+basis+'</p><div style="overflow:auto"><table class="dt">'+rows.map((row,i)=>'<tr>'+row.map(c=>{
    const tag=i?'td':'th';
    return '<'+tag+'>'+(typeof c==='string'?c:(c.number??c.v).toLocaleString('en-US',{maximumFractionDigits:2}))+'</'+tag+'>';
  }).join('')+'</tr>').join('')+'</table></div><button id="ms-peer-export" class="abtn">Export peer Excel</button>';
}
