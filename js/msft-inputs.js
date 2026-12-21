// Only these hardcoded cells are shared. Derived D&A and Q4 residuals stay formulas.
export function scenarioCells(cases){
 const cells={};
 const bind=(name,ref,row,i)=>{cells[name+'!'+ref]={row,i};};
 cases.forEach((c,k)=>{
   const name=['Base','Downside','Upside'][k];
   c.assumptions.forEach((_,i)=>bind(name,'B'+(2+i),c.assumptions,i));
   c.assets.forEach((_,i)=>bind(name,'BCDEFG'[i]+'44',c.assets,i));
   c.drivers.forEach((r,j)=>r.forEach((_,i)=>{if(i!==4)bind(name,'BCDEFGH'[i]+(15+j),r,i);}));
   c.weights.forEach((r,j)=>r.forEach((_,i)=>bind(name,'EFGH'[i]+(28+j),r,i)));
   if(!k)c.policy.forEach((r,j)=>r.forEach((_,i)=>bind('Statements','CDEFGHIJKL'[j]+(3+i),r,i)));
 });
 return cells;
}
export function assumptions(cases){
 return Object.fromEntries(Object.entries(scenarioCells(cases)).map(([key,{row,i}])=>[key,Number(row[i].toPrecision(15))]));
}
export function applyInputs(cases,values){
 const draft=structuredClone(cases);
 for(const [key,{row,i}] of Object.entries(scenarioCells(draft))){
   if(!Number.isFinite(values[key]))throw Error('Invalid '+key);
   row[i]=values[key];
 }
 return draft;
}
export const differences=(a,b)=>Object.keys(a).filter(key=>a[key]!==b[key]);
