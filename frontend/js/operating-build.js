// Analyst indices are causal proxies, never disclosed seats, tokens, MW or prices.
// Opening asset cohorts are house approximations, not a company fixed-asset register.
export function operatingBuild(actual,drivers,stress={}){
  const n=drivers.targetUtilization.length,finite=v=>Number.isFinite(v),sum=xs=>xs.reduce((s,v)=>s+v,0);
  if(!Array.isArray(actual.segments)||actual.segments.length!==3||!actual.segments.every(s=>[s.revenue,s.costRevenue,s.operatingExpense].every(finite)))throw Error('Three sourced segment revenue, cost-of-revenue and operating-expense observations required.');
  if(!(actual.ppe>0)||!(drivers.openingCapacityIndex>0)||!(drivers.openingActivityIndex>0))throw Error('Positive sourced PP&E and explicitly assumed opening capacity/activity indices required.');
  const series=['activityGrowth','priceGrowth','mixGrowth','resourceIntensityGrowth','unitCostInflation','resourceGrowth','resourceCostGrowth'];
  for(const s of drivers.segments)for(const key of series)if(!Array.isArray(s[key])||s[key].length!==n||!s[key].every(v=>finite(v)&&v>-1))throw Error('Complete valid driver series required: '+key);
  for(const key of ['capacityCostInflation','capacityEfficiencyGain','nonCloudCapex'])if(!Array.isArray(drivers[key])||drivers[key].length!==n||!drivers[key].every(finite))throw Error('Complete capital driver series required: '+key);
  if(!(drivers.shortLife>0&&drivers.longLife>0)||drivers.shortAssetShare<0||drivers.shortAssetShare>1||!(drivers.replacementValueMultiple>0)||!(drivers.openingShortBookShare>=0&&drivers.openingShortBookShare<=1))throw Error('Valid asset-life, asset-mix and replacement-cost assumptions required.');
  if(!(drivers.openingShortRemainingLife>0&&drivers.openingLongRemainingLife>0)||(stress.capacityFulfilment??1)<0||(stress.capacityFulfilment??1)>1||(stress.capitalCostShock||0)<=-1||(stress.unitCostShock||0)<=-1)throw Error('Valid remaining lives and operating stresses required.');
  const baseIndex=drivers.openingActivityIndex;
  const state=drivers.segments.map(()=>({activity:baseIndex,served:baseIndex,price:1,mix:1,intensity:1,unitCost:1,resource:1,resourceCost:1}));
  const depreciation=[];
  const openingShort=actual.ppe*drivers.openingShortBookShare,openingLong=actual.ppe-openingShort;
  depreciation.push({label:'Opening short-lived asset proxy',amount:openingShort,life:drivers.openingShortRemainingLife,start:0,halfYear:false},{label:'Opening long-lived asset proxy',amount:openingLong,life:drivers.openingLongRemainingLife,start:0,halfYear:false});
  const openingDa=openingShort/drivers.openingShortRemainingLife+openingLong/drivers.openingLongRemainingLife;
  const variableCost=actual.segments.map((s,i)=>s.costRevenue-openingDa*drivers.daAllocation[i]);
  if(variableCost.some(v=>v<0)||Math.abs(sum(drivers.daAllocation)-1)>1e-9)throw Error('Opening D&A allocation cannot exceed reported segment costs and must sum to one.');
  let capacity=drivers.openingCapacityIndex,capacityUnitCost=actual.ppe*drivers.replacementValueMultiple/capacity,previousRevenue=sum(actual.segments.map(s=>s.revenue));
  const rows=[];
  for(let y=0;y<n;y++){
    const allocation=drivers.daAllocation;
    for(let i=0;i<3;i++){
      const d=drivers.segments[i],s=state[i];
      for(const [key,input] of [['activity','activityGrowth'],['price','priceGrowth'],['mix','mixGrowth'],['intensity','resourceIntensityGrowth'],['unitCost','unitCostInflation'],['resource','resourceGrowth'],['resourceCost','resourceCostGrowth']]){
        const delta=key==='activity'?(stress.activityGrowthShift||0):key==='price'?(stress.monetizationGrowthShift||0):0;
        const rate=d[input][y]+delta;if(rate<=-1)throw Error('A stressed driver would be nonpositive.');s[key]*=1+rate;
      }
    }
    const utilization=drivers.targetUtilization[y]+(stress.utilizationShift||0);
    if(!(utilization>0&&utilization<=1))throw Error('Target utilization must be within (0,1].');
    capacityUnitCost*=1+drivers.capacityCostInflation[y];capacityUnitCost*=1-drivers.capacityEfficiencyGain[y];
    const requiredCapacity=state[1].activity/utilization,capacityAdded=Math.max(0,requiredCapacity-capacity)*(stress.capacityFulfilment??1);
    capacity+=capacityAdded;
    state[1].served=Math.min(state[1].activity,capacity*utilization);
    state[0].served=state[0].activity;state[2].served=state[2].activity;
    const replacementCost=capacity*capacityUnitCost;
    const expansionCapex=capacityAdded*capacityUnitCost;
    const maintenanceCapex=replacementCost*(drivers.shortAssetShare/drivers.shortLife+(1-drivers.shortAssetShare)/drivers.longLife);
    const nonCloudCapex=drivers.nonCloudCapex[y];
    const capex=(expansionCapex+maintenanceCapex+nonCloudCapex)*(1+(stress.capitalCostShock||0));
    depreciation.push({label:'FY'+(2027+y)+' short-lived additions',amount:capex*drivers.shortAssetShare,life:drivers.shortLife,start:y,halfYear:true},{label:'FY'+(2027+y)+' long-lived additions',amount:capex*(1-drivers.shortAssetShare),life:drivers.longLife,start:y,halfYear:true});
    const da=sum(depreciation.map(c=>{const age=y-c.start;if(age<0||age>c.life||!c.halfYear&&age===c.life)return 0;return c.amount/c.life*(c.halfYear&&(age===0||age===c.life)?.5:1);}));
    const segmentRows=actual.segments.map((source,i)=>{
      const s=state[i],revenue=source.revenue*(s.served/baseIndex)*s.price*s.mix;
      const nonDaCost=variableCost[i]*(s.served/baseIndex)*s.intensity*s.unitCost*(1+(stress.unitCostShock||0));
      const operatingExpense=source.operatingExpense*s.resource*s.resourceCost,segmentDa=da*allocation[i],ebit=revenue-nonDaCost-segmentDa-operatingExpense;
      return {name:source.name,activityIndex:s.activity,servedIndex:s.served,priceIndex:s.price,mixIndex:s.mix,revenue,nonDaCost,da:segmentDa,operatingExpense,ebit,margin:ebit/revenue};
    });
    const revenue=sum(segmentRows.map(s=>s.revenue)),ebit=sum(segmentRows.map(s=>s.ebit)),deltaNwc=(revenue-previousRevenue)*drivers.incrementalNwc;
    rows.push({fiscalYear:2027+y,revenue,segmentRevenue:segmentRows.map(s=>s.revenue),segmentEbit:segmentRows.map(s=>s.ebit),segments:segmentRows,ebit,margin:ebit/revenue,da,capex,expansionCapex,maintenanceCapex,nonCloudCapex,capacityIndex:capacity,servedIndex:state[1].served,demandIndex:state[1].activity,utilization:state[1].served/capacity,capacityAdded,capacityUnitCost,deltaNwc,assetCohorts:depreciation.map(c=>({...c}))});
    previousRevenue=revenue;
  }
  return {rows,openingDa,variableCost,convention:'Revenue = actual segment revenue × served activity index / 100 × price index × mix index. Cloud served activity is capped by installed capacity × utilization. Non-D&A cost of revenue follows activity, resource intensity and unit input costs; operating expense follows resource and compensation indices. Capex = capacity expansion + replacement cycle + other capital; cohorts determine D&A. Indices, allocations, lifetimes, costs and all forward inputs are assumptions.'};
}
