import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {syncBook} from '../lib/msft-sync.mjs';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vantage-sync-'));
const book=path.join(dir,'MSFT-Live.xlsx'),lock=path.join(dir,'~$MSFT-Live.xlsx');
try{
 fs.copyFileSync('reports/MSFT-Rolling.xlsx',book);
 const start=await syncBook(dir);
 assert.equal(Object.keys(start.values).length,313);
 const edit={version:start.version,values:{...start.values,'Base!G16':190000,'Downside!C44':7,'Upside!E28':.29,'Statements!D6':10000}};
 fs.writeFileSync(lock,'');
 assert.equal((await syncBook(dir,edit)).locked,true);
 fs.unlinkSync(lock);
 assert.equal((await syncBook(dir)).version,start.version);
 const results=await Promise.allSettled([syncBook(dir,edit),syncBook(dir,{...edit,values:{...edit.values,'Base!G16':195000}})]);
 assert.equal(results.filter(r=>r.status==='fulfilled'&&!r.value.conflict).length,1);
 const state=await syncBook(dir);
 assert.equal(state.values['Downside!C44'],7);
 assert.equal(state.values['Upside!E28'],.29);
 assert.equal(state.values['Statements!D6'],10000);
 assert.equal((await syncBook(dir,start)).conflict,true);
 await assert.rejects(syncBook(dir,{version:state.version,values:{...state.values,'Base!B2':0}}));
 assert.equal((await syncBook(dir)).version,state.version);
 assert.deepEqual(fs.readFileSync(path.join(dir,'tmp/msft-before-sync.xlsx')),fs.readFileSync('reports/MSFT-Rolling.xlsx'));
 console.log('PASS Microsoft sync, lock, stale version, validation and competing saves');
}finally{fs.rmSync(dir,{recursive:true,force:true});}
