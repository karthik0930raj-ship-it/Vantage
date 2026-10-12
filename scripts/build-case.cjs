#!/usr/bin/env node
/* Builds an UNREVIEWED screening draft. Provider data and mechanical forecasts
   are not independently reconciled company research or completed diligence. */
const fs=require('fs'),path=require('path');
const {peerCandidateIssues}=require('../lib/data-quality.cjs');
const root=path.join(__dirname,'..');
const env={};for(const line of fs.readFileSync(path.join(root,'.env'),'utf8').split('\n')){const m=line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);if(m)env[m[1]]=m[2].trim();}
const FMP=process.env.FMP_API_KEY||env.FMP_API_KEY||'';
const TICKER=(process.argv[2]||'MSFT').toUpperCase();
const CIKS={MSFT:'0000789019',AAPL:'0000320193',NVDA:'0001045810'};
const CIK=CIKS[TICKER];
if(!CIK){console.error('Unknown CIK for '+TICKER+' - add it to CIKS.');process.exit(1);}
const PEERS=['GOOGL','META','AMD','INTC','NVDA',TICKER,'AAPL'].filter(x=>x!==TICKER).slice(0,4);
if(!FMP){console.error('FMP_API_KEY missing — the case must be built from sourced data, not invented.');process.exit(1);}
const UA='VANTAGE research terminal case builder (contact: research@vantage.local)';
const TODAY=new Date().toISOString().slice(0,10);
async function jget(url,sec){const r=await fetch(url,{headers:sec?{'User-Agent':UA}:{}});if(!r.ok)throw new Error(`HTTP ${r.status} ${url.split('?')[0]}`);return r.json()}
const fmp=(ep,tk)=>jget(`https://financialmodelingprep.com/stable/${ep}?symbol=${tk}&limit=5&apikey=${FMP}`);
(async()=>{
  const src={};
  const isAll=await fmp('income-statement',TICKER);src.is=isAll[0];
  src.bs=(await fmp('balance-sheet-statement',TICKER))[0];
  src.cf=(await fmp('cash-flow-statement',TICKER))[0];
  if(!src.is?.date||src.bs?.date!==src.is.date||src.cf?.date!==src.is.date)throw new Error('Statement fiscal dates do not align.');
  const facts=await jget(`https://data.sec.gov/api/xbrl/companyfacts/CIK${CIK}.json`,true);
  const nl=(facts.facts['us-gaap'].NetIncomeLoss.units.USD||[]).filter(u=>u.form==='10-K'&&u.end);const niEnd=src.is.date;const ni=nl.filter(u=>u.end===niEnd).sort((a,b)=>Date.parse(a.start||a.end)-Date.parse(b.start||b.end))[0];
  if(!ni)throw new Error('No SEC annual fact matches provider fiscal year.');
  const accn=ni.accn;
  // Peers: real live multiples, dated and endpoint-attributed. Candidate set is what the
  // FMP plan covers (402s are skipped with a printed reason — never substituted by hand).
  const peers=[],excludedPeers=[];
  for(const tk of PEERS){
    let is=null,bs=null,prof=null;
    try{is=(await fmp('income-statement',tk))[0];bs=(await fmp('balance-sheet-statement',tk))[0];prof=await fetch(`https://financialmodelingprep.com/stable/profile?symbol=${tk}&apikey=${FMP}`).then(r=>r.json()).then(p=>Array.isArray(p)?p[0]:p).catch(()=>null);}catch(e){console.error(tk+': peer skipped ('+e.message+')');continue;}
    const price=prof?.price??null,mc=prof?.marketCap??(price&&prof?.sharesOutstanding?price*prof.sharesOutstanding:null);
    const debt=bs?.totalDebt,cash=bs?.cashAndCashEquivalents;
    const issues=peerCandidateIssues(src.is,is,bs,prof);
    if(issues.length){excludedPeers.push({ticker:tk,period:is?.date||null,issues});console.error(`${tk}: peer excluded (${issues.join(' ')})`);continue;}
    if(!(mc>0&&is?.ebitda>0&&Number.isFinite(debt)&&Number.isFinite(cash))){console.error(`${tk}: peer skipped (insufficient sourced fields or plan-restricted endpoint)`);continue}
    const ev=mc+debt-cash;
    peers.push({ticker:tk,name:tk,price,marketCap:mc,ev,evEbitda:+(ev/is.ebitda).toFixed(2),evRevenue:+(ev/is.revenue).toFixed(2),pe:+(mc/is.netIncome).toFixed(2),period:is.date,rationale:'',differences:'',sourceId:'fmp-peer-multiples',status:'CANDIDATE — NOT APPROVED',source:'FMP stable API (profile, income-statement, balance-sheet-statement)',accessedAt:TODAY});
  }
  if(peers.length<2)throw new Error('Fewer than two period/currency-compatible sourced candidates. Calendarize statements or expand the candidate universe before rebuilding.');
  // Opening balance sheet strictly from fetched accounts; residuals disclosed, never plugged.
  const bs=src.bs;
  const cash=bs.cashAndCashEquivalents,receivables=bs.accountsReceivables??bs.netReceivables,inventory=bs.inventory,ppe=bs.propertyPlantEquipmentNet;
  const payables=bs.accountPayables??bs.accountsPayable,debt=bs.totalDebt,equity=bs.totalStockholdersEquity,assets=bs.totalAssets;
  if(![cash,receivables,inventory,ppe,payables,debt,equity,assets,bs.totalLiabilities].every(Number.isFinite))throw new Error('Opening accounts incomplete; missing fields are not zero.');
  const otherAssets=assets-cash-receivables-inventory-ppe,otherLiab=bs.totalLiabilities-payables-debt; // each residual = its side's remainder; identity holds by construction
  if(!(otherAssets>=0&&otherLiab>=0)){console.error('Opening balance sheet cannot be composed from fetched fields without a plug — three-statement withheld.');return}
  const rev0=src.is.revenue,ebitda0=src.is.ebitda,ebitdaMargin=+(ebitda0/rev0).toFixed(4);
  const dso=+(receivables/rev0*365).toFixed(1),dio=+(inventory/(src.is.costOfRevenue||rev0)*365).toFixed(1),dpo=+(payables/(src.is.costOfRevenue||rev0)*365).toFixed(1);
  const cogsPct=+(src.is.costOfRevenue/rev0).toFixed(4);
  const taxRate=+(src.is.incomeTaxExpense/src.is.incomeBeforeTax).toFixed(4);
  const interestRate=+(src.is.interestExpense/debt).toFixed(4);
  const cagr5=isAll[4]&&isAll[4].revenue>0?Math.pow(src.is.revenue/isAll[4].revenue,0.25)-1:0.08;const g0=Math.min(0.30,Math.max(0.03,+cagr5.toFixed(3)));// history-derived, capped, disclosed as judgment
  const growth=[g0,g0*0.8,g0*0.65,g0*0.55,g0*0.5];
  const capex0=Math.abs(src.cf.capitalExpenditure),div0=Math.abs(src.cf.commonDividendsPaid??src.cf.paymentsDividendsCommonStock??0);
  const years=growth.map((g,i)=>({growth:g,ebitdaMargin,cogsPct,tax:taxRate,interestRate,
    da:Math.round(src.cf.depreciationAndAmortization*(1+g)**(i+1)),capex:Math.round(capex0*(1+g)**(i+1)),
    dso,dio,dpo,debtDraw:0,debtRepay:0,dividends:Math.round(div0*(1+g)**(i+1)),equityRaise:0}));
  const dossier={
    analyst:'VANTAGE Research',valuationDate:TODAY,
    sources:[
      {id:'sec-10k-fy2026',url:`https://www.sec.gov/Archives/edgar/data/${parseInt(CIK,10)}/${accn.replace(/-/g,'')}/${accn}-index.htm`,period:`FY ended ${src.is.date}`,accessedAt:TODAY},
      {id:'sec-xbrl-companyfacts',url:`https://data.sec.gov/api/xbrl/companyfacts/CIK${CIK}.json`,period:`FY ended ${src.is.date}; reconciliation pending`,accessedAt:TODAY},
      {id:'fmp-company-statements',url:`https://financialmodelingprep.com/stable/income-statement?symbol=${TICKER}`,period:`FY ended ${src.is.date}`,accessedAt:TODAY},
      {id:'fmp-peer-multiples',url:'https://financialmodelingprep.com/stable/profile',period:'live quotes '+TODAY,accessedAt:TODAY},
    ],
    notes:{
      thesis:`${TICKER}: unreviewed screening draft from provider statements for ${src.is.date}; independently reconcile before forming a company-specific thesis.`,
      variantView:'OPEN: guidance, dated consensus, house estimates and differentiated thesis required.',
      valuationRationale:`Historical ratios are starting points. Carrying margin, DSO ${dso}, DIO ${dio}, DPO ${dpo}, taxes, capex, financing and dividends forward is an assumption, not a reported fact. Growth is a mechanically capped historical fade.`,
      downside:'OPEN: customer, competitive, pricing, regulation, capital intensity and liquidity diligence required.',
      catalysts:'OPEN: company-specific dated catalysts and disconfirming evidence required.',
      alternatives:'OPEN: evaluate alternative uses of capital and no-investment case.',
      recommendation:'WITHHELD — screening draft; no independently supported investment conclusion.',
      nextSteps:'Reconcile source accounts, justify peers, build segment drivers, compare estimates and obtain independent review.',
    },
    adjustments:[], // no sourced non-recurring items identified in the fetched statements — QoE shows reported = normalized pending diligence
    diligence:[{question:`Validate ${TICKER} growth, margins and cash conversion against operating evidence`,owner:'VANTAGE Research',priority:'HIGH',status:'OPEN',resolution:'',sourceId:''}],
    companyEvidence:{debtMaturities18m:null,goingConcern:null,sourceId:'sec-10k-fy2026'},
    threeStatement:{opening:{revenue:rev0,cash,receivables,inventory,ppe,otherAssets,payables,debt,otherLiabilities:otherLiab,equity},years},
    peers,excludedPeers,
    process:[],
    meta:{built:TODAY,by:'scripts/build-case.cjs',status:'UNREVIEWED SCREENING DRAFT',growthNote:'All forward drivers are assumptions, including unchanged historical ratios. No transaction execution, source reconciliation or commercial diligence is certified.'},
  };
  const {chainVersion,validateDossier,threeStatement:tsModel}=await import('../js/research.js');
  const ts=tsModel(dossier.threeStatement);
  if(!ts.passed){console.error('Three-statement failed: '+JSON.stringify(ts.error||ts.checks));return}
  const chained=chainVersion(dossier,'VANTAGE Research','CASE CREATED','examples/case-'+TICKER+'.json');
  validateDossier(chained);
  fs.writeFileSync(path.join(root,'examples','case-'+TICKER+'.json'),JSON.stringify(chained,null,2)+'\n');
  console.log(`case-${TICKER}.json draft written: ${peers.length} live peers, 5-year linked model (passed=${ts.passed}), ${chained.sources.length} sources, 1 version entry.`);
})().catch(e=>{console.error('CASE BUILD UNAVAILABLE: '+e.message);process.exit(1)});
