const {spawnSync}=require('node:child_process');
for(const file of ['tests/finance.test.js','tests/provider.test.cjs','tests/irm.test.js','tests/irm.multiticker.test.js','tests/explorer.test.js','tests/diligence.test.js']){const result=spawnSync(process.execPath,[file],{stdio:'inherit'});if(result.status!==0)process.exit(result.status||1);}
const mirror=spawnSync(process.execPath,['scripts/sync-frontend.cjs','--check'],{stdio:'inherit'});process.exit(mirror.status??1);
