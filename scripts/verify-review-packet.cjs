const fs=require('node:fs'),crypto=require('node:crypto');
const packet=JSON.parse(fs.readFileSync(process.argv[2]||'reports/MSFT-REVIEW-PACKET.json','utf8'));
const record=packet.independentReview?.stateJson?packet.independentReview:packet;
if(typeof record.stateJson!=='string'||!/^[0-9a-f]{64}$/.test(record.stateSha256||''))throw new Error('Exact-state JSON and SHA-256 required');
const actual=crypto.createHash('sha256').update(record.stateJson).digest('hex');
if(actual!==record.stateSha256)throw new Error('State digest mismatch — do not review this packet');
JSON.parse(record.stateJson);
console.log('PASS exact-state digest '+actual+'. This does not verify source truth or human review.');
