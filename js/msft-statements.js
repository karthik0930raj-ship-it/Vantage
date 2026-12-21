export const policies=()=>Array.from({length:10},()=>[.045,.025,.30,0,0,0,0]);
export const policyLabels=['Borrowing rate','Liquidity yield','Dividend payout','New borrowing','Principal repaid','Buybacks','Net lease financing'];
export const opening={34:64509,35:121628,36:346844,37:17751,38:119646,39:109025,40:779403,41:42625,42:35481,43:70973,44:159815,45:308894,46:354795,47:115714,48:470509,49:779403};
export const groups=[
  [11,'Income statement',['Revenue','Operating costs before D&A','EBITDA','D&A','Operating income','Interest expense','Treasury income','Pretax profit','Tax','Net income']],
  [22,'Cash flow',['Net income','D&A','Working capital impact','Operating cash flow','Economic capex','Net issuance','Dividends','Buybacks','Net lease financing','Financing cash flow','Liquidity change']],
  [34,'Balance sheet',['Cash + short-term investments','Other current assets','Net PP&E','Intangibles','Goodwill','Other long-term assets','Total assets','Payables','Borrowings','Finance leases','Other liabilities','Total liabilities','Retained earnings','Other equity','Total equity','Liabilities + equity']],
  [51,'Reconciliation',['Balance sheet difference','Cash difference','PP&E difference','Unlevered FCFF','FCFF less DCF','Funding warning','Equity bridge difference','Input warning']]
];
export function statements(input,result){
  const tax=input.assumptions[4];
  let prev=opening;
  if(input.policy?.length!==10)throw Error('Expected ten financing periods.');
  return result.years.map(([a,b,u,v,wc,fcff],i)=>{
    const row=input.policy[i],year=2027+i;
    if(row.length!==7||row.some((n,j)=>!Number.isFinite(n)||(j<6&&n<0)||(j<3&&n>1)))
      throw Error('FY'+year+': use 0–100% rates and nonnegative borrowing, repayments and buybacks.');
    const [rate,yieldRate,payout,issue,repay,buyback,lease]=row;
    const {dep,amort,da,net}=result.assets.years[i];
    const stub=i?0:1,period=1-stub/4;
    const r={2:period,11:a+b-92279*stub,14:12100*stub-da,15:u+v-45915*stub,
      16:-(prev[42]+prev[43])*rate*period,17:prev[34]*yieldRate*period,
      24:-wc-4820*stub,26:44559*stub-input.drivers[i][5],27:issue-repay,29:-buyback,30:lease};
    row.forEach((n,j)=>r[j+3]=n);
    r[13]=r[15]-r[14];r[12]=r[15]-r[13];
    r[18]=r[15]+r[16]+r[17];r[19]=-r[18]*tax;r[20]=r[18]+r[19];
    r[22]=r[20];r[23]=-r[14];r[25]=r[22]+r[23]+r[24];
    r[28]=-Math.max(0,r[20])*payout;r[31]=r[27]+r[28]+r[29]+lease;r[32]=r[25]+r[26]+r[31];
    r[34]=prev[34]+r[32];r[35]=prev[35]-r[24];r[36]=prev[36]-r[26]-dep;
    r[37]=prev[37]-amort+1000*stub;r[38]=prev[38];r[39]=prev[39];
    r[40]=r[34]+r[35]+r[36]+r[37]+r[38]+r[39];
    r[41]=prev[41];r[42]=prev[42]+r[27];r[43]=prev[43]+lease;r[44]=prev[44];
    r[45]=r[41]+r[42]+r[43]+r[44];r[46]=prev[46]+r[20]+r[28];r[47]=prev[47]-buyback;
    r[48]=r[46]+r[47];r[49]=r[45]+r[48];
    const round=n=>Math.round(n*1e6)/1e6;
    r[51]=round(r[40]-r[49]);r[52]=round(r[34]-prev[34]-r[25]-r[26]-r[31]);
    r[53]=round(r[36]-net);r[54]=r[25]+r[26]-(r[16]+r[17])*(1-tax);
    r[55]=round(r[54]-fcff+(45915*(1-tax)+12100-44559+4820)*stub);
    r[56]=Number(Math.min(r[34],r[35],r[36],r[37],r[38],r[39],r[42],r[43])<0);
    r[57]=round(r[32]-(r[48]-prev[48]+r[23]+r[24]+r[26]+r[27]+lease));r[58]=0;
    if(!Object.values(r).every(Number.isFinite))throw Error('Invalid statement amount in FY'+year);
    prev=r;
    return r;
  });
}
export function statementsView(input,result,table,field){
  const rows=statements(input,result);
  const periods=rows.map((_,i)=>i?'FY'+(2027+i):'FY27 · 9M');
  const fmt=n=>n.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1});
  const bad=rows.flatMap((r,i)=>[51,52,53,55,56,57,58].some(k=>r[k])?[periods[i]]:[]);
  const grid=([start,label,lines])=>'<details><summary>'+label+'</summary>'+table(['USD m',...(start===34?['Sep 2026']:[]),...periods],
    lines.map((name,j)=>[name,...(start===34?[fmt(opening[start+j])]:[]),...rows.map((r,i)=>'<span data-period="'+i+'" data-line="'+(start+j)+'">'+fmt(r[start+j])+'</span>')]))+'</details>';
  return '<div id="ms-statements"><h3>Base · Three statements</h3><p>FY28 net income $'+fmt(rows[1][20])+'m · Operating cash $'+fmt(rows[1][25])+'m · Closing liquidity $'+fmt(rows[1][34])+'m</p>'+
    '<p role="note">'+(bad.length?'Review funding or reconciliation in '+bad.join(', '):'All ten periods reconcile')+'. FY27 covers October through June. Interest uses opening balances. Financing changes earnings and liquidity, leaving unlevered valuation unchanged.</p>'+
    groups.map(grid).join('')+'<details><summary>Edit financing and distributions</summary>'+table(['Period',...policyLabels],input.policy.map((row,i)=>[periods[i],...row.map((n,j)=>field(n,periods[i]+' '+policyLabels[j],j<3))]))+'</details></div>';
}
