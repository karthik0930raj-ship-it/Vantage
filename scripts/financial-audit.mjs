/** Independent arithmetic for the dated portfolio. Run read-financial-audit.ps1 first. */
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {solveWD40} from '../js/wd40.js';
import {calculateMicrosoft,appliedCases} from '../js/msft.js';
import {rolling} from '../js/msft-roll.js';
const load=name=>JSON.parse(fs.readFileSync('tmp/'+name+'.json','utf8').replace(/^\uFEFF/,''));
const sum=a=>a.reduce((x,y)=>x+y,0);
let count=0;
function check(a,b,label){
 assert(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-5,label+' '+a+' vs '+b);
 count++;
}
check(load('MSFT-recast-DCF').Base[11][1],calculateMicrosoft(appliedCases()[0]).value,'default DCF');
check(load('MSFT-2026-12-18').Rebased[11][1],load('MSFT-Rolling').Rebased[11][1],'dated copy');
const m=load('MSFT-Rolling'), plan=appliedCases();
plan[0].drivers[1][5]=180000;
plan[0].assets[1]=5;
for(const name of ['MSFT-interview','MSFT-Master','MSFT-Rolling']){
 const book=load(name);
 for(const [i,key] of ['Base','Downside','Upside'].entries()){
  const sheet=book[key],v=n=>sheet[n-1][1];
  const pv=(cash,date)=>cash/(1+v(2))**((Date.parse(date)-Date.parse('2026-12-16'))/31536000000);
  const tv=v(9)*(1+v(3))*v(5)*(1-v(6))*(1-v(3)/v(4))/(v(2)-v(3));
  const ev=sum(sheet.slice(27,39).map(r=>pv(r[2],r[0])))+pv(tv,'2036-06-30');
  check(ev,v(11),key+' enterprise');
  check((ev-45945-7279+v(78))/v(8),v(12),key+' equity');
  check(calculateMicrosoft(plan[i]).value,v(12),key+' browser');
 }
 if(book.Decision){
  check(book.Decision[7][1],0,'controls');
  check(book.Decision[10][2],394.414593,'trading');
  const deals=book.Deals.slice(1,6).map(r=>r[3]/(r[4]+r[5]-r[6])).sort((a,b)=>a-b);
  check((deals[2]*346445-41945)/7427,book.Decision[13][2],'precedents');
 }
}
for(const p of [m.Peers,load('MSFT-Peers').Peers]){
 const multiples=[1,2,3,4,5,6].map(i=>{
  const v=n=>p[n-1][i];
  const ev=v(2)*v(6)+v(7)+v(9)+v(10)+v(11)-v(3);
  check(ev,v(18),'EV');
  return ev/v(4);
 });
 check((multiples.slice(1).sort((a,b)=>a-b)[2]*163191-41945)/7427,p[22][2],'implied price');
}
for(const t of [m.Merger,load('MSFT-Activision').Merger]){
 const v=n=>t[n-1][1];
 check(75408-15479-21969+13041,v(35),'goodwill');
 const net=72361+2166+(310-400-3058.625-75408*.04)*.79;
 check(net/7472,v(53),'cash EPS');
 check(71383-net,v(84),'unattributed');
}
const quarters=[[45057,28541],[35758,36206],[46679,34885],[55441,40924]];
const snapshot={date:'2026-12-18',peers:[{shares:7426.194552,sales:m.OpenBB[6].slice(5,7)}],
 capital:{end:'2026-09-30',fy:2027,annual:false,segments:[76795,15484,40558,5357,206455,47711],
 quarters:quarters.map(q=>['',...q]),cash:20281,investments:44228,current:4391,long:31090,leases:70973,
 diluted:7446,basic:7426,revenue:92279,ebit:45915,income:36629,cfo:58000,cfi:-41965,cff:-16640,
 capex:39367,leaseAdds:5192,depreciation:11100,amort:1000,assets:779403,liabilities:308894,equity:470509,ppe:346844,wcRelease:4820},
 actuals:[['2026-06-30',331839]]};
for(const key of ['Street','Rebased']){
 const tab=m[key],street=key==='Street';
 const browser=rolling(plan[0],calculateMicrosoft(plan[0]),snapshot,street);
 let a=206455,c=47711,prior=331839,explicit=0;
 const assets=[[177627.05116889338,4,.25],[158551.94883110662,17,.25]];
 const discount=date=>1.09**(-(date-Date.parse('2026-12-18'))/31536000000);
 for(let i=0;i<10;i++){
  const [,ag,cg,am,cm,,spend]=m.Base[14+i];
  const capex=spend-(i?0:44559),start=i?i+.5:.625;
  assets.push([capex*2/3,5,start],[capex/3,20,start]);
  const depreciation=sum(assets.map(([cost,life,s])=>cost/life*Math.max(0,Math.min(i+1,s+life)-Math.max(i,s))));
  const da=depreciation+([3144,2173,1962,1490,1141][i]??884.1)+(i?0:11100);
  c=c*(1+cg)+(i?0:15484);
  a=street&&i<2?[396087.41552,478369.34681][i]-c:a*(1+ag)+(i?0:76795);
  const ebit=(a-(i?0:76795))*am+(c-(i?0:15484))*cm+m.Base[70][4+i]-da;
  const cash=ebit*.8+da-(i?0:12100+4820)-(a+c-prior)*.01;
  const q=quarters.slice(i?0:1);
  for(const [j,[op,inv]] of q.entries()){
   const flow=cash*op/sum(q.map(r=>r[0]))-capex*inv/sum(q.map(r=>r[1]));
   explicit+=flow*discount(Date.UTC(2027+i,6-3*(q.length-1-j),0));
  }
  prior=a+c;
  for(const [row,value] of [[44,0],[45,cash-capex],[50,prior],[57,a],[58,c]]){
   check(tab[row-1][i+1],value,key+' row '+row);
   check(browser.periods[i][row],value,key+' JS '+row);
  }
 }
 const terminal=prior*1.03*.44*.8*.8/.06*discount(Date.UTC(2036,5,30));
 const value=(explicit+terminal-53224)/7446.194552;
 check(terminal,tab[54][1],'terminal');
 check(explicit,tab[55][1],'explicit');
 check(value,tab[11][1],key);
 check(value,browser.value,key+' JS');
}
const app=solveWD40();
function cash(d,stress){
 let sales=687.993,total=0;
 for(let i=0;i<5;i++){
  const prev=sales;
  sales*=stress ? .97:1.04;
  const ebit=sales*(108.937/687.993-(stress ? .035:0));
  total+=(ebit-d*.08)*.75+sales*(10.371/687.993-.09)-(sales-prev)*.2391448750205307;
  assert(total>=0);
  const ebitda=ebit+sales*10.371/687.993;
  assert(d<=3.5*ebitda && d*.08*3.5<=ebitda);
 }
 return total;
}
// In this stress case the exit multiple floors at zero and interest is fully deductible.
const bid=d=>(cash(d,true)-10)/1.02;
for(const name of ['WD40-equity-floors','WD40-editable-LBO']){
 const b=load(name);
 assert.equal(b.Underwriting[38][1],'PASS');
 check(bid(0),b.Underwriting[34][1],'maximum EV');
 for(const [floor,d,price,equity,top,draw] of b.Floors.slice(1,5)){
  const max=cash(0,true)/(1/(1-floor)+5*.08*.75);
  check(max,d,'debt');check(bid(max),price,'bid');check(cash(max,true)-max,equity,'equity');
  check(bid(0),top,'all equity');check(draw,0,'optimal borrowing');
 }
 for(const [d,status] of b.Sensitivity.slice(10,22)){
  assert(d>cash(0,true)/(1/.7+5*.08*.75));
  assert.equal(status,'Infeasible');
 }
 for(const [i,r] of b.Sensitivity.slice(1,10).entries()){
  const d=r[0],ev=bid(d),equity=ev*1.02+10-d;
  assert(ev<119.308 && equity>=.3*(equity+d)-1e-6);
  const irr=((ev*1.04**5*.99+cash(d,false)-d)/equity)**.2-1;
  assert(irr>=.2);
  [d,ev,equity,irr,(cash(d,true)-d)/equity,10,equity/(equity+d)].forEach((v,j)=>{
   check(v,r[j],'WD Excel');check(v,[app.sensitivity[i].amount,...app.sensitivity[i].results][j],'WD browser');
  });
 }
}
console.log(count+' numerical comparisons passed');
