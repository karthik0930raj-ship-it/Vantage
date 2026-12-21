import template from './wd40-template.js';
import {xlsxBuild} from './office.js';

const inputRows=template[0].flatMap((row,i)=>typeof row[1]==='number'?[i+1]:[]);
const defaults=Object.fromEntries(inputRows.map(n=>[n,template[0][n-1][1]]));
// Portfolio stress policy. Existing browser edits remain user-owned.
Object.assign(defaults,{6:-.03,14:.09});
const rates=new Set([5,6,7,8,12,13,14,15,16,18,84]);
const storage='vantage.wd40.fy26.v1';
let applied={...defaults};
let notice='';

export function solveWD40(x=defaults){
  if(!(x[84]>0 && x[84]<=1))throw Error('Sponsor equity floor must be above 0% and at most 100%.');
  const debtShare=1-x[84];
  if(!inputRows.every(n=>Number.isFinite(x[n]) && ([5,6].includes(n)?x[n]>-1:x[n]>=0)) ||
    !x[2] || !x[3] || !x[8] || !x[51] || !x[52] || x[9]<=x[11] || !(x[10]+x[19]) ||
    x[13]>=1 || x[18]>=1)
    throw Error('Check inputs. Growth must exceed −100%, tax and exit fees must be below 100%, and debt limits, interest, shares and price must be positive.');
  const entry=x[3]+x[4];
  function forecast(stress,debt){
    let sales=x[2],cash=x[17];
    return Array.from({length:5},()=>{
      const previous=sales;
      sales*=1+x[stress?6:5];
      const earnings=sales*(entry/x[2]-(stress?x[7]:0));
      const da=sales*x[4]/x[2];
      const capex=sales*x[14];
      const wc=(sales-previous)*x[15];
      const interest=debt*x[8];
      const tax=Math.max(0,earnings-da-interest)*x[13];
      const free=earnings-capex-wc-interest-tax;
      cash+=free;
      return [sales,earnings,da,capex,wc,interest,tax,free,cash,earnings*x[9]-debt,earnings-interest*x[10]];
    });
  }
  const paths=d=>[...forecast(false,d),...forecast(true,d)];
  const worst=Math.min(...paths(0).map(y=>y[1]));
  const limit=Math.min(Math.min(entry,worst)*(x[9]-x[11]),worst/(x[8]*(x[10]+x[19])));
  const discount=(1+x[12])**5;
  const denominator=1+x[16]-paths(0)[4][1]/entry*(1-x[18])/discount;
  if(!(denominator>0))throw Error('No finite bid at this hurdle and growth rate.');
  // At 1x MOIC the debt principal cancels against the lower equity cheque.
  const stressSlope=paths(0)[9][1]/entry*(1-x[18]);
  if(stressSlope>=1+x[16])throw Error('Stress exit economics require a lower stress growth assumption.');
  function bidLimits(projected,debt){
    const baseBid=((projected[4][8]-x[17]-debt)/discount+debt-x[17])/denominator;
    const available=projected[9][8]-2*x[17];
    const stressBid=Math.max(available/(1+x[16]),
      (available-stressSlope*entry*x[53])/(1+x[16]-stressSlope));
    return [baseBid,stressBid];
  }
  // Search for the intersection of the rising hurdle bid and falling recovery bid.
  // Total uses include fees and the initial cash reserve.
  const uses=bid=>bid*(1+x[16])+x[17];
  function debtTest(amount){
    const path=paths(amount);
    const cash=path.map(y=>y[8]-x[17]);
    const caps=bidLimits(path,amount);
    const bid=Math.min(...caps);
    const buffer=debtShare*uses(bid)-amount;
    return {amount,cash,caps,bid,buffer};
  }
  const trials=[];
  const sizing=[];
  let low=0,high=limit,lower=0,upper=limit;
  for(let i=0;i<42;i++){
    const trial=i===0?0:i===1?limit:(low+high)/2;
    const projected=paths(trial);
    const liquidity=projected.map(y=>y[8]-x[17]);
    const [baseBid,stressBid]=bidLimits(projected,trial);
    const capacity=(lower+upper)/2;
    const test=debtTest(capacity);
    trials.push(test);
    sizing.push([low,high,trial,...liquidity,baseBid,stressBid,lower,upper,capacity,test.buffer]);
    if(test.bid>0 && test.bid+x[49]>x[50] && test.buffer>=0 && Math.min(...test.cash)>=0)lower=capacity;
    else upper=capacity;
    if(Math.min(...liquidity)<0 || baseBid>stressBid || trial>debtShare*uses(baseBid) || discount<=1+5*x[8]*(1-x[13])){
      high=trial;
    }else low=trial;
  }
  if(worst<=0)throw Error('Nonpositive EBITDA cannot support covenant sizing.');
  const debt=sizing.at(-1)[0];
  const maximum=debtTest(sizing.at(-1)[15]);
  trials.push(maximum);
  const years=paths(debt);
  const base=years[4],stress=years[9];
  const bids=bidLimits(years,debt);
  const ev=Math.min(...bids);
  const equity=ev*(1+x[16])+x[17]-debt;
  if(!(debt<=debtShare*uses(ev) && denominator>0 && equity>0 && ev>0))throw Error('No finite positive bid at this hurdle and growth rate.');
  const multiple=ev/entry;
  const proceeds=base[1]*multiple*(1-x[18])+base[8]-x[17]-debt;
  const stressedMultiple=Math.max(0,multiple-x[53]);
  const recovery=stress[1]*stressedMultiple*(1-x[18])+stress[8]-x[17]-debt;
  if(recovery+1e-8<equity || Math.min(...years.map(y=>y[8]))<x[17] || proceeds+1e-8<equity*discount)throw Error('No feasible bid meets liquidity and return requirements.');
  const stressEquity=recovery<1e-8?0:recovery;
  const seller=ev+x[49]-x[50];
  const market=x[52]*x[51]+x[50]-x[49];
  const marketEquity=market*(1+x[16])+x[17]-debt;
  if(seller<=0 || marketEquity<=0)throw Error('Check the purchase price, cash, borrowings and share count.');
  const minStress=Math.min(...years.slice(5).map(y=>y[1]));
  const metrics=[multiple,seller,seller/x[51],seller/x[51]/x[52]-1,ev*(1+x[16])+x[17],0,
    x[9]-debt/minStress,debt?minStress/(debt*x[8])-x[10]:0,proceeds/equity,stressedMultiple,
    stressEquity,stressEquity/equity,(stressEquity/equity)**.2-1,(base[1]-entry)*multiple,
    base[8]-2*x[17],-ev*x[16]-base[1]*multiple*x[18],0,recovery,market,
    (Math.max(0,base[1]*market/entry*(1-x[18])+base[8]-x[17]-debt)/marketEquity)**.2-1];
  const values=[debt,proceeds,ev,equity,(proceeds/equity)**.2-1,Math.min(...years.slice(5).map(y=>y[8]))-x[17]];
  if(![...metrics,...values,...years.flat()].every(Number.isFinite))throw Error('Inputs exceed the supported range.');
  const sensitivity=[0,10,20,30,40,45,45.25,45.40,maximum.amount,45.41,46,50,55,60,61,70,100,150,200,250,300].map((amount,index)=>{
    const {cash,caps,bid,buffer}=debtTest(amount);
    const check=uses(bid)-amount;
    const feasible=amount<=limit && Math.min(...cash)>=0 && buffer>=0 && check>0 && bid>0 && bid+x[49]>x[50];
    const baseExit=base[1]*bid/entry*(1-x[18])+cash[4]-amount;
    const stressExit=stress[1]*Math.max(0,bid/entry-x[53])*(1-x[18])+cash[9]-amount;
    const results=feasible?[bid,check,(baseExit/check)**.2-1,stressExit/check,x[17],check/uses(bid)]:Array(6).fill(null);
    return {amount,cash,caps,results,maximum:index===8};
  });
  return {years,limit,sizing,values,metrics,bids,sensitivity,trials,maximum};
}

const columns=['Debt','Max EV','Sponsor equity','Base IRR','Stress MOIC','Exit cash retained','Equity / uses'];
function sensitivitySheet(grid,points){
  const rows=[columns.map(text=>({text,style:1}))];
  points.forEach(({amount,cash,caps,results,maximum},i)=>{
    const n=i+2, g=grid.length+1;
    // Reuse the annual cash and bid-limit formulas from the sizing sheet.
    const trial=grid[46].slice(3,15).map(({f},j)=>({
      f:f.replace(/([C-M])47/g,(_,col)=>col+g),v:[...cash,...caps][j]
    }));
    grid.push([null,null,{f:'Sensitivity!A'+n,v:amount},...trial]);
    const bound=`MIN(Sizing!N${g}:O${g})`;
    const valid=`AND(Sizing!B3=1,A${n}>=0,A${n}<=Sizing!B2,MIN(Sizing!D${g}:M${g})>=0,${bound}>0,${bound}+Underwriting!B49>Underwriting!B50,(1-Underwriting!B84)*(${bound}*(1+Underwriting!B16)+Underwriting!B17)>=A${n})`;
    const multiple=`B${n}/SUM(Underwriting!B3:B4)`;
    const formulas=[
      `IF(${valid},${bound},"Infeasible")`,
      `B${n}*(1+Underwriting!B16)+Underwriting!B17-A${n}`,
      `((Underwriting!F22*${multiple}*(1-Underwriting!B18)+Sizing!H${g}-A${n})/C${n})^(1/5)-1`,
      `(Underwriting!K22*MAX(0,${multiple}-Underwriting!B53)*(1-Underwriting!B18)+Sizing!M${g}-A${n})/C${n}`,
      'Underwriting!B17',
      `C${n}/(C${n}+A${n})`
    ];
    rows.push([maximum?{f:'Underwriting!B81',v:amount}:{number:amount,style:2},...formulas.map((expr,j)=>{
      const f=j?`IF(ISNUMBER(B${n}),${expr},"-")`:expr;
      return results[j]===null?{f,resultText:j?'-':'Infeasible'}:{f,v:results[j],style:j===2||j===5?4:5};
    })]);
  });
  rows.push([],['USD millions. Change blue debt levels to test other amounts.'],['Row 10 links to maximum borrowing. Equity must fund the minimum in Underwriting B84. Each maximum bid meets the base hurdle and 1x stress floor after reserving minimum cash.']);
  return {name:'Sensitivity',rows,widths:[18,20,21,18,20,24,20]};
}

function sensitivityTable(points){
  const rows=points.map(({amount,results,maximum})=>{
    const [bid,equity,irr,moic,reserve,ratio]=results;
    const cells=bid===null?'<td colspan="6">Infeasible</td>':
      [fmt(bid),fmt(equity),percent(irr),fmt(moic)+'×',fmt(reserve),percent(ratio)].map(v=>'<td>'+v+'</td>').join('');
    return '<tr><td>'+(maximum?'Limit '+amount.toFixed(6):fmt(amount))+'</td>'+cells+'</tr>';
  });
  return `<h4>Maximum bid by debt level · USD millions</h4>
    <div style="overflow:auto"><table><thead><tr>${columns.map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

const floorHeaders=['Equity floor','Maximum debt','EV at max debt','Sponsor equity at max debt','Maximum EV','Debt at max EV'];
function floorCases(x){
  return [0.2,0.3,0.4,0.5].map(floor=>{
    const result=solveWD40({...x,84:floor});
    const {amount,bid}=result.maximum;
    const equity=bid*(1+x[16])+x[17]-amount;
    return {result,values:[floor,amount,bid,equity,result.values[2],result.values[0]]};
  });
}
function floorTable(x){
  const rows=floorCases(x).map(({values})=>{
    const cells=values.map((v,i)=>'<td>'+(i?fmt(v):percent(v))+'</td>');
    return '<tr>'+cells.join('')+'</tr>';
  });
  return `<h4>Equity floor comparison (USD millions)</h4>
    <div style="overflow:auto"><table><thead><tr>${floorHeaders.map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

export function wdWorkbook(x=applied){
  const r=solveWD40(x);
  const [main,grid]=structuredClone(template);
  main[38][1].f=main[38][1].f.replace('AND(','AND(B35>0,B55>0,B60>=B11-1E-8,OR(B33=0,B61>=B19-1E-8),');
  main[42][0]='Sponsor inputs in rows 5–19, 53 and 84. No financing commitment. Reference shares are weighted averages.';
  main[44][0]='Read B39 first. The debt ceiling also requires positive seller proceeds and a positive enterprise value.';
  for(const n of inputRows)main[n-1][1]={number:x[n],style:rates.has(n)?3:2};
  function cache(sheet,row,col,value){
    const cell=sheet[row-1][col-1];
    cell.v=value;
    if(sheet===main)cell.style=[37,57,66,73].includes(row)?4:5;
  }
  r.years.forEach((year,j)=>year.forEach((v,i)=>cache(main,i+21,j+2,v)));
  r.values.forEach((v,i)=>cache(main,i+33,2,v));
  r.metrics.forEach((v,i)=>cache(main,i+54,2,v));
  if(!r.values[0])main[60][1].resultText='N/A';
  main[38][1].resultText='PASS';
  function populate(grid,r){
    for(let j=6;j<=46;j++)for(const col of [15,16]){
      const cell=grid[j-1][col],n=j+44;
      cell.f=cell.f.replace('AND(', 'AND(MIN(N'+n+':O'+n+')>MAX(0,Underwriting!B50-Underwriting!B49),');
    }
    cache(grid,1,2,1/(1+x[12])**5);
    cache(grid,1,5,1+x[16]-r.years[4][1]/(x[3]+x[4])*(1-x[18])/(1+x[12])**5);
    cache(grid,1,8,r.years[9][1]/(x[3]+x[4])*(1-x[18]));
    cache(grid,2,2,r.limit);
    cache(grid,3,2,1);
    r.sizing.forEach((row,i)=>row.forEach((v,j)=>cache(grid,i+5,j+1,v)));
    r.trials.forEach(({amount,cash,caps},i)=>{
      [amount,...cash,...caps].forEach((value,j)=>cache(grid,i+50,j+3,value));
    });
    const last=r.sizing.at(-1);
    [last[0],last[1],r.values[0],...r.years.map(y=>y[8]-x[17]),...r.bids].forEach((v,i)=>cache(grid,47,i+1,v));
  }
  populate(grid,r);
  const comparison=[floorHeaders.map(text=>({text,style:1}))];
  const scenarios=floorCases(x).map(({values,result},i)=>{
    const name='Floor'+Math.round(values[0]*100);
    const n=i+2;
    const rows=structuredClone(template[1]);
    populate(rows,result);
    for(const row of rows){
      for(const cell of row){
        if(cell?.f)cell.f=cell.f.replaceAll('Underwriting!B84','Floors!A'+n);
      }
    }
    const formulas=[name+'!P46',`MIN(${name}!N92:O92)`,`C${n}*(1+Underwriting!B16)+Underwriting!B17-B${n}`,
      `MIN(${name}!N47:O47)`,name+'!A46'];
    comparison.push([{number:values[0],style:4},...formulas.map((f,j)=>({f,v:values[j+1],style:5}))]);
    return {name,rows,widths:Array(19).fill(18)};
  });
  comparison.push([],['USD millions. Change Underwriting B84 for the active floor. These four scenarios hold all other assumptions constant.']);
  const max=r.maximum;
  [r.values[3]/r.metrics[4],max.amount,max.bid,max.bid*(1+x[16])+x[17]-max.amount].forEach((value,i)=>cache(main,80+i,2,value));
  main[79][1].style=4;
  for(const n of [1,20,48])main[n-1]=main[n-1].map(text=>({text:text??"Period",style:1}));
  return xlsxBuild([{name:'Underwriting',rows:main,widths:[50,...Array(10).fill(16)]},
    {name:'Floors',rows:comparison,widths:[18,20,22,32,20,20]},
    sensitivitySheet(grid,r.sensitivity),
    {name:'Sizing',rows:grid,widths:Array(24).fill(18)},...scenarios]);
}

if(typeof document!=='undefined'){
  try{
    const saved=JSON.parse(localStorage.getItem(storage));
    if(saved){
      saved[84]??=defaults[84];
      solveWD40(saved);
      applied=saved;
      notice='Saved assumptions restored.';
    }
  }catch{notice='Saved inputs unavailable. Showing FY2026 defaults.';}
}
const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:2,minimumFractionDigits:2});
const percent=n=>fmt(n*100)+'%';
function group(title,rows){
  const fields=rows.map(n=>{
    const label=template[0][n-1][0];
    const scale=rates.has(n)?100:1;
    return `<label>${label}${scale===100?' (%)':''}<input required type="number" step="any" name="wd${n}" value="${Number((applied[n]*scale).toPrecision(13))}" style="display:block;background:transparent;color:inherit;border:1px solid var(--dim);padding:7px;width:100%;box-sizing:border-box"></label>`;
  });
  return `<h4>${title}</h4><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(205px,100%),1fr));gap:12px">${fields.join('')}</div>`;
}
export function wdPanel(open=false){
  const {metrics:m,values:v,years,maximum,sensitivity}=solveWD40(applied);
  const rows=years.map((y,i)=>`<tr><td>${i<5?'Base':'Stress'} Y${i%5+1}</td>${y.slice(0,9).map(n=>'<td>'+fmt(n)+'</td>').join('')}<td>${fmt(v[0]/y[1])}×</td><td>${y[5]?fmt(y[1]/y[5]):"N/A"}×</td></tr>`).join('');
  return `<section id="wd-editor"><h3>$${fmt(v[2])}m maximum EV · $${fmt(v[0])}m debt · ${percent(v[4])} base IRR</h3>
  <p>Equity check $${fmt(v[3])}m · Entry and base exit ${fmt(m[0])}× · Base MOIC ${fmt(m[8])}×</p>
  <p>Bid $${fmt(m[2])} per share vs $${fmt(applied[52])} reference (${percent(m[3])}). At the reference price, IRR is ${percent(m[19])}.</p>
  <p>Stress exit ${fmt(m[9])}× · ${fmt(m[11])}× MOIC · ${percent(m[12])} IRR · Minimum cash above floor $${fmt(v[5])}m</p>
  <p>Both exits retain $${fmt(applied[17])}m minimum cash. Downside equity after debt $${fmt(m[17])}m. Required MOIC 1.00x.</p>
  <p>Debt at maximum bid $${fmt(v[0])}m. Maximum debt ${fmt(maximum.amount)}m at ${fmt(maximum.bid)}m EV. Sponsor equity must cover at least ${percent(applied[84])} of total uses including fees and funded cash. Leverage cushion ${fmt(m[6])}x, coverage cushion ${v[0]?fmt(m[7])+'x':'N/A'}.</p>
  <button class="btn" data-act="wdexcel">Download WD-40 LBO (.xlsx)</button>
  ${floorTable(applied)}
  ${sensitivityTable(sensitivity)}
  <details ${open?'open':''}><summary>Edit WD-40 assumptions and review cash flows</summary>
  <p>USD millions except per-share amounts. Five-year bullet debt, retained cash and annual covenant tests. Financing terms are illustrative. Apply edits to save in this browser.</p>
  <form id="wd-form">${group('Operating scenarios',[5,6,7,14,15,13,53])}
  ${group('Financing and purchase terms',[84,8,9,10,11,19,12,16,17,18])}
  ${group('FY2026 financials and December 16 reference',[2,3,4,49,50,51,52])}
  <p><button class="btn" type="submit">Apply and recalculate</button> <button class="btn" type="button" data-wd-reset>Reset WD-40</button></p>
  <p role="status">${notice}</p></form>
  <div style="overflow:auto"><table><thead><tr>${['Year','Sales','EBITDA','D&A','Capex','ΔNWC','Interest','Tax','FCF','Cash','Leverage','Coverage'].map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${rows}</tbody></table></div>
  <p>Equity gain ($m) · EBITDA growth ${fmt(m[13])} + cash accumulation ${fmt(m[14])} + fees (${fmt(-m[15])}).</p>
  <a href="${template[0][41][0]}">FY2026 filing</a> · <a href="${template[0][75][0]}">Price history</a></details></section>`;
}

function apply(x){
  applied=x;
  try{
    localStorage.setItem(storage,JSON.stringify(x));
    notice='Saved in this browser.';
  }catch{notice='Storage unavailable. Export to keep this case.';}
  const editor=document.getElementById('wd-editor');
  editor.outerHTML=wdPanel(true);
  document.getElementById('wd-editor').scrollIntoView({block:'start'});
}
if(typeof document!=='undefined'){
  document.addEventListener('input',event=>{
    const form=event.target.closest('#wd-form');
    if(!form)return;
    document.querySelector('#wd-editor [data-act=wdexcel]').disabled=true;
    form.querySelector('[role=status]').textContent='Apply edits before exporting.';
  });
  document.addEventListener('submit',event=>{
    const form=event.target;
    if(form.id!=='wd-form')return;
    event.preventDefault();
    const draft={...applied};
    for(const n of inputRows){
      const field=form.elements.namedItem('wd'+n);
      if(field.value!==field.defaultValue)draft[n]=field.valueAsNumber/(rates.has(n)?100:1);
    }
    try{solveWD40(draft);}
    catch(error){form.querySelector('[role=status]').textContent=error.message;return;}
    apply(draft);
  });
  document.addEventListener('click',event=>{
    if(event.target.closest('#wd-editor [data-wd-reset]'))apply({...defaults});
  });
}
