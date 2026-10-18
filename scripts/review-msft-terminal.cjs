// Reproduce the stored annual forecast without inventing a live price or calibrated WACC.
const fs=require('node:fs'),crypto=require('node:crypto');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
(async()=>{
 await import('../tests/browser-stub.js');
 const {threeStatement}=await import('../js/research.js'),{dcf}=await import('../js/engines.js');
 const dossier=JSON.parse(fs.readFileSync('examples/case-MSFT.json','utf8')),model=threeStatement(dossier.threeStatement);
 if(!model.passed)throw new Error('Stored MSFT forecast failed reconciliation');
 const years=dossier.threeStatement.years,last=model.rows.at(-1);
 // Net claims and one placeholder share do not affect enterprise value or TV/EV.
 // Suppress all equity-price outputs in this diagnostic-only package.
 const base={sector:'Software',cur:'USD',baseRevenue:dossier.threeStatement.opening.revenue,growth:years.map(y=>y.growth),margin:years.map(y=>y.ebitdaMargin),daPct:0,capexPct:0,nwcPct:0,tax:years.at(-1).tax,forecastRows:model.rows,wacc:.083,tgr:.03,tvMethod:'GORDON',netDebt:0,shares:1};
 const rates=[.073,.078,.083,.093],roics=[.1,.15,.2];
 const normalized={ebitMargin:last.ebit/last.revenue,tax:years.at(-1).tax,daPct:last.da/last.revenue,nwcPct:Math.max(0,(last.receivables+last.inventory-last.payables)/last.revenue)};
 const inputs=[];
 for(const wacc of rates){inputs.push({name:'Unnormalized last-year FCFF',...base,wacc});for(const roic of roics)inputs.push({name:`Normalized ROIC ${(roic*100).toFixed(0)}%`,...base,wacc,terminal:{...normalized,roic}});}
 const results=inputs.map(input=>{const r=dcf(input);if(r.error)throw new Error(r.error);return{name:input.name,wacc:input.wacc,tgr:input.tgr,enterpriseValue:r.evv,tvShare:r.tvShare,tvImpliedExitMultiple:r.tvImpliedExitMultiple,tvTrigger:r.tvTrigger,terminal:r.terminal};});
 const paths=['examples/case-MSFT.json','js/engines.js','js/research.js','js/capital-structure.js','js/forward-comps.js','scripts/review-msft-terminal.cjs'];
 const sourceHashes=Object.fromEntries(paths.map(p=>[p,hash(fs.readFileSync(p))]));
 const state={scope:'Stored MSFT annual forecast — diagnostic enterprise valuation only',rating:'NO RATING — generic defaults; company-calibrated underwriting required',dossier,inputs,results,sourceHashes,limitations:['WACC points are user-requested sensitivities, not calibrated estimates.','Terminal ROIC values are illustrative sensitivities, not observed forward returns.','Normalized EBIT margin, tax, D&A and NWC start from the stored final forecast; they are not independent evidence.','No eligible MSFT comp median is available after period quarantine.','No fresh quote, market weights or dated discount-rate evidence has been verified.','No real second-human review has been performed.']};
 const stateJson=JSON.stringify(state),stateSha256=hash(stateJson),packet={capturedAt:new Date().toISOString(),stateSha256,stateJson,independentReview:{status:'NOT PERFORMED',reviewer:null,completedAt:null,findings:[],releaseAuthorized:false}};
 fs.mkdirSync('reports',{recursive:true});
 fs.writeFileSync('reports/MSFT-REVIEW-PACKET.json',JSON.stringify(packet,null,2)+'\n');
 fs.writeFileSync('reports/MSFT-REVIEW-RESPONSE.template.json',JSON.stringify({status:'NOT PERFORMED',stateSha256,reviewer:null,affiliation:null,independentOfPreparer:null,completedAt:null,testsPerformed:[],findings:[],terminalAssumptionAssessment:null,discountRateAssessment:null,decision:null},null,2)+'\n');
 const n=x=>Number.isFinite(x)?x.toFixed(2):'Unavailable';
 const lines=['# MSFT terminal-value exception review','','**NO RATING — generic defaults; company-calibrated underwriting required.**','',`Exact-state SHA-256: \`${stateSha256}\`. Independent human review: **NOT PERFORMED**.`, '',
 'The stored five-year linked model is reproduced below. The WACC points include the requested 7.3–7.8% range and 8.3%/9.3% comparisons. None is presented as the correct MSFT WACC. Values are enterprise values in USD billions; no share-price target is calculated.','',
 '| Terminal basis | WACC | TV / EV | TV / FY2031E EBITDA | EV ($bn) | >65% trigger |','|---|---:|---:|---:|---:|---|',
 ...results.map(r=>`| ${r.name} | ${n(r.wacc*100)}% | ${n(r.tvShare*100)}% | ${n(r.tvImpliedExitMultiple)}× | ${n(r.enterpriseValue/1e9)} | ${r.tvTrigger?'BREACH':'Clear'} |`),'',
 '## What the normalization does','',
 'Normalized next-year FCFF = terminal NOPAT × (1 − growth / ROIC). Total reinvestment is allocated between change in operating working capital and net capex; capex = D&A + reinvestment − ΔNWC. The 10%, 15% and 20% ROIC cases are a sensitivity range, not a company estimate. Final forecast operating ratios are held for this comparison. Lowering reinvestment can increase terminal value and concentration; it does not cure an unsupported terminal assumption. See [Damodaran, growth and reinvestment](https://pages.stern.nyu.edu/adamodar/New_Home_Page/valquestions/a11.htm).','',
 '## Evidence required before a company conclusion','',
 '- Risk-free rate: dated USD maturity reference; ERP: dated methodology and market; beta: estimation window, benchmark and leverage treatment; borrowing cost: current instrument yields/spreads, not book interest/debt. Reconcile market capital weights and cash/debt treatment. The app accepts source-linked discountRate records; it does not infer them from a credit label.',
 '- Terminal ROIC, EBIT margin, tax and replacement/expansion investment must follow a company-specific operating and capital-capacity build. Capex = D&A is not imposed. Microsoft’s [FY2026 filing](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/msft-20260630.htm) discusses elevated property/equipment investment; a steady-state assumption needs a supported transition.',
 '- Calendarized, economically justified peer multiples are missing. TV-implied multiples are shown, but a peer-median sanity check remains UNAVAILABLE. The four incompatible observations remain quarantined.',
 '- A separate human must inspect the packet, repeat the calculations, assess these assumptions and retain a dated response identifying this state hash. The response template is empty by design.','',
 '## Reproduce and review','',
 '`node scripts/review-msft-terminal.cjs` reproduces this report and the packet. `node scripts/verify-review-packet.cjs reports/MSFT-REVIEW-PACKET.json` verifies its embedded state hash. Verification proves internal byte consistency only, not source truth, reviewer identity or independent approval. Complete a copy of `MSFT-REVIEW-RESPONSE.template.json`; retain it outside the preparer’s control. No second-person review has been simulated.','',
 'Current provider retrieval failed; these are stored artifacts, not freshly observed financial or market data.'];
 fs.writeFileSync('reports/MSFT-TERMINAL-REVIEW.md',lines.join('\n')+'\n');
 console.log('Generated stored-case terminal sensitivities and an unreviewed exact-state packet: '+stateSha256);
})().catch(e=>{console.error(e.message);process.exitCode=1});
