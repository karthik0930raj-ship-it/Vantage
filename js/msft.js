import {connectScenarios} from './msft-sync.js';
import {marketPanel,refreshMarket,loadBackground} from './msft-market.js';
import {policies,statements,statementsView} from './msft-statements.js';
import data from './msft-data.js';

import {assetLabels,assetDefaults,schedule,assetRows} from './msft-assets.js';
const names = ['Base','Downside','Upside'];
const sources = [data.base,data.down,data.up];
const labels = ['WACC','Terminal growth','Terminal ROIC','Terminal EBIT margin','Tax','Sep net claims ($m)','Diluted shares (m)'];
const headings = ['Agents growth','Consumer growth','Agents margin','Consumer margin','D&A ($m)','Capex ($m)','ΔNWC / Δsales'];
const weights = [[.33,.30,.32,.25],[.31,.33,.33,.25],[.36,.37,.35,.50]];
const defaults = sources.map(s=>({
  assets:assetDefaults.slice(),
  assumptions:[s.wacc,s.check.g,s.check.roic,s.check.margin,s.tax,data.claims,data.shares],
  drivers:s.years.map((y,i)=>[
    s.growth+(.05-s.growth)*i/9,s.deviceGrowth+(.02-s.deviceGrowth)*i/9,
    s.margin,s.deviceMargin,y.da,y.capex,.01
  ]),
  weights:weights.slice(0,2).map(row=>row.slice())
}));
defaults[0].policy=policies();
const cases = structuredClone(defaults);
export const appliedCases=()=>structuredClone(cases);
let selected=0;
const total = values=>values.reduce((a,b)=>a+b,0);
const price = n=>'$'+n.toFixed(2);
const issues = [
  'FY27 growth applies to Q2–Q4. Segment consensus is inferred from consolidated sales.',
  'Validate quarterly weights, capacity spending, asset lives and terminal returns.',
  'September claims and Q1 weighted shares need December cash and award records.',
  'Close verified with Stock Analysis. Confirm archived consensus. Human approval pending.'
];
export function calculateMicrosoft(input){
  const {assumptions,drivers,weights}=input;
  const [wacc,g,roic,margin,tax,claims,shares]=assumptions;
  const split=[...weights,weights[0].map((x,i)=>1-x-weights[1][i])];
  if(![...assumptions,...drivers.flat(),...split.flat()].every(Number.isFinite) ||
    !(wacc>0 && g>=0 && wacc>g && roic>g && shares>0 && margin>=0 && margin<=1 && tax>=0 && tax<=1) ||
    split.flat().some(v=>v<0)) throw Error('Check rates, shares and quarter weights. WACC and ROIC must exceed terminal growth.');
  const assets=schedule(input);
  let agents=206455, consumer=47711, sales=input.actualRevenue??331839;
  const years=drivers.map(([ag,cg,am,cm,priorDa,capex,wc],i)=>{
    const da=assets.years[i].da;
    if(ag<=-1 || cg<=-1 || am>1 || cm>1 || da<(i?0:12100) || capex<(i?0:44559))
      throw Error('Check FY'+(2027+i)+' growth, margins and spending. FY27 includes Q1 actuals.');
    agents=agents*(1+ag)+(i?0:76795);
    consumer=consumer*(1+cg)+(i?0:15484);
    const adjustment=priorDa-da;
    const aShare=agents/(agents+consumer);
    const aProfit=adjustment*aShare+(i?agents*am:40558+(agents-76795)*am);
    const cProfit=adjustment*(1-aShare)+(i?consumer*cm:5357+(consumer-15484)*cm);
    const investment=(agents+consumer-sales)*wc;
    sales=agents+consumer;
    const cash=(aProfit+cProfit)*(1-tax)+da-capex-investment;
    return [agents,consumer,aProfit,cProfit,investment,cash];
  });
  const first=years[0];
  const remaining=[(first[2]+first[3]-45915)*(1-tax),assets.years[0].da-12100,44559-drivers[0][5],-4820-first[4]];
  const trade=input.trade?.date??data.trade;
  let preTradeCash=0;
  const flows=data.base.flows.map(({end},i)=>{
    const days=Math.max(0,(Date.parse(end)-Date.parse(trade))/86400000);
    const start=i?data.base.flows[i-1].end:'2026-09-30';
    const span=(Date.parse(end)-Date.parse(start))/86400000;
    const full=i<3?total(remaining.map((v,j)=>v*split[i][j])):years[i-2][5];
    const cash=full*Math.min(1,days/span);
    preTradeCash+=full-cash;
    return {end,days,cash,pv:cash/(1+wacc)**(days/365)};
  });
  const revenue=years[9][0]+years[9][1];
  const terminal=revenue*(1+g)*margin*(1-tax)*(1-g/roic)/(wacc-g);
  const pv=terminal/(1+wacc)**(flows.at(-1).days/365);
  const ev=total(flows.map(r=>r.pv))+pv;

  const tradeClaims=claims+(input.trade?0:7279)-preTradeCash;
  const value=(ev-tradeClaims)/shares;
  if(!Number.isFinite(value))throw Error('Forecast exceeds the supported range.');
  const implied=((input.trade?.quote??data.quote)*shares+tradeClaims-total(flows.map(p=>p.pv)))*(1+wacc)**(flows.at(-1).days/365)*(wacc-g)/(revenue*(1+g)*(1-tax)*(1-g/roic));
  return {implied,preTradeCash,tradeClaims,assets,years,flows,revenue,terminal,pv,ev,value,split};
}

const outputLabels=['Agents sales','Consumer sales','Agents EBIT','Consumer EBIT','ΔNWC','FCFF'];
export function caseSheets(){
  const result=calculateMicrosoft(cases[0]);
  return [
    {name:'MSFT Case',widths:[52,22],rows:[['Microsoft | '+data.trade,'Frozen USD'],...cases.map((c,i)=>[names[i],calculateMicrosoft(c).value]),
      ...labels.map((label,i)=>[label,cases[0].assumptions[i]]),['Partial Dec claims',result.tradeClaims],['Original bridge · unedited',data.opening],...data.changes,
      ['Original revised value',data.base.perShare],...issues.map(x=>[x]),...[data.source,data.annual,data.estimates,'https://stockanalysis.com/stocks/msft/history/?period=daily'].map(url=>[url])]},
    {name:'MSFT Forecast',widths:Array(14).fill(20),rows:[['FY',...headings,...outputLabels],...result.years.map((y,i)=>[2027+i,...cases[0].drivers[i].map((v,j)=>j===4?result.assets.years[i].da:v),...y])]},
    {name:'MSFT PV',widths:Array(4).fill(21),rows:[['End','Days','FCFF USD m','PV USD m'],...result.flows.map(Object.values),['Terminal','',result.terminal,result.pv],['EV','','',result.ev]]}
  ];
}
const formula=(f,v)=>({f,v});
export function formulaSheets(inputs=cases){
  const sheets=inputs.map((input,index)=>{
    const r=calculateMicrosoft(input);
    const rows=[
      ['MSFT '+data.trade,'USD millions','Edit blue inputs including asset assumptions B44:G44. Enter rates as decimals.'],
      ...labels.map((label,i)=>[label,input.assumptions[i]]),
      ['FY36 sales',formula('I24+J24',r.revenue)],
      ['Terminal value',formula('B9*(1+B3)*B5*(1-B6)*(1-B3/B4)/(B2-B3)',r.terminal)],
      ['Enterprise value',formula('SUM(D28:D39)+B10/(1+B2)^(B39/365)',r.ev)],
      ['USD / share',formula('IF(B13=1,(B11-B79)/B8,NA())',r.value)],
      ['Valid inputs (1 = yes)',{f:'IF(AND(B2>B3,B3>=0,B4>B3,B5>=0,B5<=1,B6>=0,B6<=1,B8>0,MIN(B15:C24)>-1,MAX(D15:E24)<=1,MIN(F15:G24)>=0,F15>=12100,G15>=44559,MIN(E28:H30)>=0,B44>=0,B44<=1,COUNT(B44:G44)=6,MIN(C44:G44)>=1,MAX(C44:G44)<=100,SUMPRODUCT(--(INT(C44:G44)=C44:G44))=5,COUNT(B2:B8,B15:H24,E28:H29)=85),1,0)',v:1}],
      ['FY',...headings,...outputLabels]
    ];
    input.drivers.forEach((driver,i)=>{
      const n=i+15;
      const formulas=[
        i?`I${n-1}*(1+B${n})`:'76795+206455*(1+B15)',
        i?`J${n-1}*(1+C${n})`:'15484+47711*(1+C15)',
        i?`I${n}*D${n}`:'40558+(I15-76795)*D15',
        i?`J${n}*E${n}`:'5357+(J15-15484)*E15',
        `(I${n}+J${n}-${i?'I'+(n-1)+'-J'+(n-1):'331839'})*H${n}`,
        `(K${n}+L${n})*(1-B$6)+F${n}-G${n}-M${n}`
      ];
      const col='EFGHIJKLMN'[i];
      const adjustment='('+col+'71-F'+n+')';
      formulas[2]+='+'+adjustment+'*I'+n+'/(I'+n+'+J'+n+')';
      formulas[3]+='+'+adjustment+'*J'+n+'/(I'+n+'+J'+n+')';
      const linked=driver.slice();
      linked[4]=formula(col+'70',r.assets.years[i].da);
      rows.push([2027+i,...linked,...formulas.map((f,j)=>formula(f,r.years[i][j]))]);
    });
    rows.push([],['Quarter weights','Q4 = residual','Q2 stub = 15/92'],['End','Days','FCFF','PV','EBIT weight','D&A weight','Capex weight','NWC weight']);
    r.flows.forEach(({end,days,cash,pv},i)=>{
      const n=28+i;
      const f=i<3?`((K15+L15-45915)*(1-B6)*E${n}+(F15-12100)*F${n}-(G15-44559)*G${n}-(M15+4820)*H${n})`+(i?'':'*15/92'):'N'+(i+13);
      const allocation=i===2?[...'EFGH'].map((c,j)=>formula('1-'+c+'28-'+c+'29',r.split[2][j])):r.split[i]||[];
      rows.push([end,days,formula(f,cash),formula(`C${n}/(1+B$2)^(B${n}/365)`,pv),...allocation]);
    });
    rows.push(['PV terminal / EV',formula('1-SUM(D28:D39)/B11',r.pv/r.ev)],['FY27 sales gap vs Street',formula('396000-I15-J15',396000-r.years[0][0]-r.years[0][1])]);
    assetRows(rows,input,r,formula);
    rows.push(['September claims',formula('B7',input.assumptions[5])],
      ['Dec 10 declared dividend',7279],['Estimated pre-trade FCFF',formula('C28*77/15',r.preTradeCash)],
      ['Partial Dec claims',formula('B76+B77-B78',r.tradeClaims)],
      ['Pre-close FCFF approximates cash after investment. Financing costs, buybacks and other cash movements unverified.'],
      ['Forecast + edits per share',formula('(B11-B7)/B8-B82',(r.ev-input.assumptions[5])/input.assumptions[6]-sources[index].perShare)],
      ['Previous case per share',sources[index].perShare],
      ['Claims change per share',formula('(B7-B79)/B8',(input.assumptions[5]-r.tradeClaims)/input.assumptions[6])]);
    rows.push(['Dec 16 reference close',data.quote],
      ['Implied terminal margin',formula('IFERROR((B84*B8+B79-SUM(D28:D39))*(1+B2)^(B39/365)*(B2-B3)/(B9*(1+B3)*(1-B6)*(1-B3/B4)),NA())',r.implied)],
      ['FY36 EBIT margin',formula('(K24+L24)/B9',(r.years[9][2]+r.years[9][3])/r.revenue)],
      ['Market premium to plan (pts)',formula('100*(B85-B5)',100*(r.implied-input.assumptions[3]))],
      ['WACC','Value / share','All other drivers held constant']);
    for(const shift of [-.01,0,.01]){
      const n=rows.length+1;
      const rate=input.assumptions[0]+shift;
      const changed=structuredClone(input);
      changed.assumptions[0]=rate;
      const value=rate>input.assumptions[1]?calculateMicrosoft(changed).value:0;
      const explicit=r.flows.map((_,i)=>'C'+(28+i)+'/(1+A'+n+')^(B'+(28+i)+'/365)').join('+');
      rows.push([formula('B2+'+shift,rate),formula('IF(AND(B13=1,A'+n+'>B3),('+explicit+'+B10*(B2-B3)/(A'+n+'-B3)/(1+A'+n+')^(B39/365)-B79)/B8,NA())',value)]);
    }
    for(const n of [1,14,27,43,45]){
      rows[n-1]=rows[n-1].map(text=>({text,style:1}));
    }
    for(const [first,last,start,end] of [[2,8,1,1],[15,24,1,4],[15,24,6,7],[44,44,1,6],[28,29,4,7]]){
      for(let n=first;n<=last;n++){
        for(let j=start;j<=end;j++)rows[n-1][j]={number:rows[n-1][j],style:2};
      }
    }
    return {name:names[index],rows,widths:[31,...Array(13).fill(23)]};
  });
  return [...sheets,{name:'Review',widths:[64,22],rows:[['Original bridge · USD per share',data.opening],...data.changes,['Original revised value',data.base.perShare],['FY27 Q1 actuals fixed. FY27 growth and margins apply to Q2–Q4.'],['Input checks equal 1 when valid. Each scenario is independent.'],...issues.map(x=>[x]),...[data.source,data.annual,data.estimates,'https://stockanalysis.com/stocks/msft/history/?period=daily'].map(url=>[url])]}];
}
const table=(headers,rows)=>`<div style="overflow:auto"><table><thead><tr>${headers.map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
function field(value,label,percent){
  const scale=percent?100:1;
  return `<input type="number" required step="any" aria-label="${label}" data-scale="${scale}" style="width:8rem;color:inherit;background:transparent;border:1px solid currentColor;padding:6px" value="${Number((value*scale).toPrecision(12))}">${percent?'%':''}`;
}
export function microsoftPanel(open=false){
  const input=cases[selected];
  const r=calculateMicrosoft(input);
  const sales=r.years[0][0]+r.years[0][1];
  return `<section class="panel" id="msft-editor"><div class="hd">Microsoft · ${data.trade} · Scenario review</div>
  <div class="bd"><h3>${names[selected]} · ${price(r.value)} per share · ${(100*(r.value/data.quote-1)).toFixed(2)}% vs ${price(data.quote)}</h3>
  <p>${cases.map((c,i)=>names[i]+' '+price(calculateMicrosoft(c).value)).join(' · ')} · Terminal PV / EV ${r.ev?(100*r.pv/r.ev).toFixed(1)+'%':'unavailable'}</p>
  <p>At the reference close, implied terminal EBIT margin is ${Number.isFinite(r.implied)?(100*r.implied).toFixed(2)+"%":"unavailable"} versus ${(100*input.assumptions[3]).toFixed(2)}% modeled, holding all other inputs fixed.</p>
  <p>FY27 sales $${(sales/1000).toFixed(2)}bn · Consensus less forecast $${((data.street-sales)/1000).toFixed(2)}bn. Agents and Infra explains the gap if consumer estimates match.</p>
  <button class="btn" data-act="msftexcel">Download applied scenarios (.xlsx)</button>
  <button class="btn" data-act="msftmaster">Export master Excel</button>
  <div id="ms-sync" role="status">${sync?.status()??""}</div>
  <details id="ms-review"><summary>Review and approval · <span id="ms-review-status">Checking record</span></summary><div></div></details>
  <details id="ms-versions"><summary>Scenario history · compare and restore</summary><div></div></details>
  <div id="ms-market">${marketPanel(cases[0],calculateMicrosoft,table)}</div>
  <p id="master-status" role="status">Master workbook uses applied scenarios. Statements follow Base.</p>
  <details ${open?'open':''}><summary>Edit forecast and review cash flows · Three statements</summary>
  <p>Each scenario is independent. Apply edits before switching or exporting. Applied changes are stored in this browser. ${storageNotice} USD millions.</p>
  ${names.map((name,i)=>`<button class="btn" data-scenario="${i}" ${i===selected?'disabled':''}>${name}</button>`).join(' ')}
  <form id="msft-form"><div style="display:flex;flex-wrap:wrap;gap:12px;margin:16px 0">${labels.map((label,i)=>`<label>${label}<br>${field(input.assumptions[i],label,i<5)}</label>`).join('')}</div>
  <h4>Asset lives and depreciation</h4>
  <div style="display:flex;flex-wrap:wrap;gap:12px">${input.assets.map((v,i)=>'<label>'+assetLabels[i]+'<br>'+field(v,assetLabels[i],i===0)+'</label>').join('')}</div>
  <p>September net PP&E includes $10,665m of land excluded from depreciation. Accumulated depreciation allocated by gross depreciable cost. Midpoint commissioning, straight-line lives. EBIT adjusts for changes from planned D&A by sales share.</p>
  <p>FY27 growth and margins apply to Q2–Q4. Annual D&A and capex include Q1 actuals.</p>
  ${table(['FY',...headings],input.drivers.map((row,i)=>[2027+i,...row.map((v,j)=>j===4?r.assets.years[i].da.toFixed(1):field(v,(2027+i)+' '+headings[j],j!==4&&j!==5))]))}
  <p>Remaining FY27 allocation · Q4 takes the residual. Q2 includes 15 of 92 days in the DCF.</p>
  ${table(['Period','EBIT','D&A','Capex','NWC'],input.weights.map((row,i)=>['Q'+(i+2),...row.map((v,j)=>field(v,'Q'+(i+2)+' '+['EBIT','D&A','Capex','NWC'][j],true))]))}
  ${selected===0?statementsView(input,r,table,field):''}
  <button class="btn" type="submit">Apply and recalculate</button> <button class="btn" type="button" data-reset-case>Reset scenario</button><p role="status"></p></form>
  <details><summary>Depreciation by asset vintage and net PP&E</summary>
  ${table(['Asset','Cost','Life',...r.years.map((_,i)=>2027+i)],r.assets.cohorts.map(c=>[c.label,c.cost.toFixed(1),c.life,...c.expense.map(v=>v.toFixed(1))]))}
  ${table(['FY','Post-Sep depreciation','Amortization','Total D&A incl. Q1','Net PP&E'],r.assets.years.map((y,i)=>[2027+i,...Object.values(y).map(v=>v.toFixed(1))]))}</details>
  ${table(['FY',...outputLabels],r.years.map((row,i)=>[2027+i,...row.map(v=>v.toFixed(1))]))}
  ${table(['End','Days','FCFF','PV'],r.flows.map(p=>[p.end,p.days,p.cash.toFixed(1),p.pv.toFixed(1)]))}
  <p>Terminal PV ${r.pv.toFixed(1)} · EV ${r.ev.toFixed(1)} · Equity ${(r.ev-r.tradeClaims).toFixed(1)}</p>
  <p>Partial December claims ($m) · September ${input.assumptions[5].toFixed(1)} + declared Dec 10 dividend 7,279 − estimated Oct 1–Dec 16 FCFF ${r.preTradeCash.toFixed(1)} = ${r.tradeClaims.toFixed(1)}. Financing costs, repurchases and other movements unverified.</p>
  <h4>Original bridge · ${price(data.opening)} to ${price(data.base.perShare)}</h4>
  ${table(['Driver','USD/share'],data.changes.map(([label,n])=>[label,n.toFixed(4)]))}
  <ul>${issues.map(x=>'<li>'+x+'</li>').join('')}</ul>
  <a href="https://stockanalysis.com/stocks/msft/history/?period=daily">Close history</a> · <a href="${data.source}">Q1 filing</a> · <a href="${data.annual}">Annual recast</a> · <a href="${data.estimates}">Consensus</a></details>
  <p class="note">The general workspace below uses separate assumptions and ratings.</p></div></section>`;
}
const storageKey='vantage.msft.2026-12-16.assets.v1';
let storageNotice='',sync,baseline,hasSaved=false,lastStored;
function persist(){
  try{
    hasSaved=true;
    const current=localStorage.getItem(storageKey);
    const payload=JSON.stringify({cases,selected,baseline});
    if(current!==lastStored&&current!==null){
      sessionStorage.setItem(storageKey+'.pending',payload);
      storageNotice='Another tab saved edits. This draft is retained in this tab.';
      return;
    }
    localStorage.setItem(storageKey,payload);
    lastStored=payload;
    sessionStorage.removeItem(storageKey+'.pending');
    storageNotice='Saved on this browser.';
  }catch{
    storageNotice='Browser storage unavailable. Export to keep edits.';
  }
}
if(typeof document!=='undefined'){
  try{
    lastStored=localStorage.getItem(storageKey);
    const saved=JSON.parse(sessionStorage.getItem(storageKey+'.pending')||lastStored);
    if(saved){
      if(!Number.isInteger(saved.selected)||!defaults[saved.selected]||saved.cases.length!==3)throw Error();
      const restored=structuredClone(defaults);
      restored.forEach((item,i)=>{
        const stored=saved.cases[i];
        for(const key of ['assumptions','assets','drivers','weights']){
          if(!Array.isArray(stored[key])||stored[key].length!==item[key].length)throw Error();
          if(key==='drivers'||key==='weights'){
            item[key].forEach((row,j)=>{
              if(stored[key][j].length!==row.length)throw Error();
              row.forEach((_,k)=>{
                if(key!=='drivers'||k!==4)row[k]=stored[key][j][k];
              });
            });
          }else item[key]=stored[key];
        }
        if(i===0){
          item.policy=stored.policy??policies();
          statements(item,calculateMicrosoft(item));
        }else calculateMicrosoft(item);
      });
      cases.splice(0,3,...restored);
      selected=saved.selected;
      hasSaved=true;
      baseline=saved.baseline;
      storageNotice='Saved scenarios restored.';
    }
  }catch{storageNotice='Could not restore saved inputs. Showing defaults.';}
  document.addEventListener('submit',event=>{
    const form=event.target;
    if(form.id!=='msft-form')return;
    event.preventDefault();
    const fields=Array.from(form.querySelectorAll('input'));
    const draft=structuredClone(cases[selected]);
    for(const row of [draft.assumptions,draft.assets,...draft.drivers,...draft.weights,...(draft.policy||[])]){
      row.forEach((value,i)=>{
        if(draft.drivers.includes(row)&&i===4)return;
        const field=fields.shift();
        if(field.value!==field.defaultValue)row[i]=field.valueAsNumber/Number(field.dataset.scale);
      });
    }
    try{const result=calculateMicrosoft(draft);if(!selected)statements(draft,result);}
    catch(error){form.querySelector('[role=status]').textContent=error.message;return;}
    cases[selected]=draft;
    persist();
    form.closest('section').outerHTML=microsoftPanel(true);
    sync?.tick();
    document.querySelector('#msft-editor').scrollIntoView({block:'start'});
  });
  function renderMarket(){
    const panel=document.querySelector('#ms-market');
    if(panel)panel.innerHTML=marketPanel(cases[0],calculateMicrosoft,table);
  }
  if(typeof window!=='undefined'&&window.setInterval){
    sync=connectScenarios({cases,baseline,calculate:calculateMicrosoft,hasSaved:()=>hasSaved,save(next){baseline=next;persist();},render(){
      const section=document.getElementById('msft-editor');
      if(section)section.outerHTML=microsoftPanel(!!section.querySelector('#msft-form')?.closest('details')?.open);
    }});
    loadBackground(renderMarket);
    window.setInterval(()=>loadBackground(renderMarket),60000);
  }
  document.addEventListener('click',event=>{
    if(event.target.id==='ms-refresh'){
      refreshMarket(renderMarket);
      return;
    }
    const button=event.target.closest('#msft-editor [data-scenario], #msft-editor [data-reset-case]');
    if(!button)return;
    if(button.hasAttribute('data-reset-case'))cases[selected]=structuredClone(defaults[selected]);
    else selected=Number(button.dataset.scenario);
    persist();
    button.closest('section').outerHTML=microsoftPanel(true);
    sync?.tick();
  });
}
