import {provision} from '../lib/msft-review.mjs';
if(process.argv[2]==='--enable-archive'){
 if(!process.env.VANTAGE_WORM_BUCKET)throw Error('Set archive bucket and retention first');
 const {history}=await import('../lib/msft-history.mjs');
 console.log('Archived versions',history(process.cwd()).length);
 process.exit(0);
}
const [name,role]=process.argv.slice(2);
console.log('Personal credential shown once. Store it in a password manager.');
console.log(provision(process.cwd(),name,role));
