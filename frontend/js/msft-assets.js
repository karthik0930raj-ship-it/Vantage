export const assetLabels=['Equipment share','Equipment life','Facilities life','Existing equipment life','Existing facilities life','Amortization tail years'];
export const assetDefaults=[2/3,6,20,4,17,10];
const equipment=244840*336179/(474052-10665);
const opening=[equipment,336179-equipment];
const amortization=[3144,2173,1962,1490,1141];

export function schedule({assets,drivers}){
  const [mix,short,long,oldShort,oldLong,tail]=assets;
  if(assets.length!==6 || !Number.isFinite(mix) || mix<0 || mix>1 ||
    assets.slice(1).some(x=>!Number.isInteger(x)||x<1||x>100))
    throw Error('Use 0–100% equipment and whole lives of 1–100 years.');
  const cohorts=[];
  function add(label,cost,life,start){
    const expense=drivers.map((_,i)=>{
      const service=Math.max(0,Math.min(i+1,start+life)-Math.max(i,start));
      return cost*service/life;
    });
    cohorts.push({label,cost,life,start,expense});
  }
  add('Sep 26 equipment',opening[0],oldShort,.25);
  add('Sep 26 facilities',opening[1],oldLong,.25);
  drivers.forEach((row,i)=>{
    const cost=row[5]-(i?0:44559);
    const start=i?i+.5:.625;
    add((2027+i)+' equipment',cost*mix,short,start);
    add((2027+i)+' facilities',cost*(1-mix),long,start);
  });
  let net=346844;
  const years=drivers.map((row,i)=>{
    const dep=cohorts.reduce((v,c)=>v+c.expense[i],0);
    const amort=amortization[i]??(i-5<tail?8841/tail:0);
    net+=row[5]-(i?0:44559)-dep;
    return {dep,amort,da:dep+amort+(i?0:11100),net};
  });
  return {cohorts,years};
}

export function assetRows(rows,input,result,formula){
  const {cohorts,years}=result.assets;
  rows.push([],['Asset assumptions',...assetLabels],['Blue inputs',...input.assets],
    ['Vintage','Cost','Life','Start (years)',...years.map((_,i)=>2027+i)]);
  cohorts.forEach((c,i)=>{
    const n=i+46;
    const year=15+Math.floor(i/2)-1;
    const cost=i<2?['244840*336179/(474052-10665)','336179-B46'][i]:
      '(G'+year+(year===15?'-44559':'')+')*'+(i%2?'(1-B44)':'B44');
    const life=i<2?['E44','F44'][i]:i%2?'D44':'C44';
    rows.push([c.label,formula(cost,c.cost),formula(life,c.life),c.start,
      ...c.expense.map((v,j)=>formula(`B${n}/C${n}*MAX(0,MIN(${j+1},D${n}+C${n})-MAX(${j},D${n}))`,v))]);
  });
  const line=(name,fn)=>rows.push([name,null,null,null,...years.map((y,i)=>fn(y,i,'EFGHIJKLMN'[i]))]);
  line('Post-Sep depreciation',(y,i,c)=>formula(`SUM(${c}46:${c}67)`,y.dep));
  line('Intangible amortization',(y,i)=>i<5?y.amort:formula(`IF(G44>${i-5},8841/G44,0)`,y.amort));
  line('Full year D&A',(y,i,c)=>formula(`${c}68+${c}69${i?'':'+11100'}`,y.da));
  line('Prior D&A in EBIT plan',(_,i)=>input.drivers[i][4]);
  line('Net PP&E incl. land',(y,i,c)=>formula(`${i?'EFGHIJKLMN'[i-1]+'72':'346844-44559'}+G${15+i}-${c}68`,y.net));
  rows.push(['Sep 2026 opening net PP&E excludes land from depreciation. Accumulated depreciation allocated pro rata.'],
    ['Q1 actuals fixed. FY27 future additions enter at midpoint of remaining nine months.'],
    ['EBIT margins are before the D&A adjustment. Row 71 less row 70 adjusts EBIT by segment sales share.']);
}
