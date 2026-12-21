import assert from 'node:assert/strict';
import {verifyArchive} from '../scripts/msft-s3.mjs';
const env={AWS_REGION:'us-east-1',VANTAGE_WORM_ACCOUNT:'123456789012',VANTAGE_WORM_BUCKET:'fixture-only',VANTAGE_WORM_DAYS:'14'};
const upload={Key:'microsoft/test',Body:Buffer.from('fixture')};
let stored,invalid=false;
const clients={sts:{send:async()=>({Account:'123456789012'})},s3:{send:async cmd=>{
 const {input}=cmd;
 assert.equal(input.ExpectedBucketOwner,'123456789012');
 switch(cmd.constructor.name){
 case 'GetBucketVersioningCommand':return {Status:'Enabled'};
 case 'GetObjectLockConfigurationCommand':return {ObjectLockConfiguration:{ObjectLockEnabled:'Enabled'}};
 case 'GetPublicAccessBlockCommand':return {PublicAccessBlockConfiguration:{BlockPublicAcls:true,IgnorePublicAcls:true,BlockPublicPolicy:true,RestrictPublicBuckets:true}};
 case 'PutObjectCommand':stored=input;assert.equal(input.IfNoneMatch,'*');assert.equal(input.ObjectLockMode,'COMPLIANCE');return {VersionId:'one'};
 case 'HeadObjectCommand':assert.equal(input.VersionId,'one');return {...stored,ChecksumSHA256:invalid?'invalid':stored.ChecksumSHA256};
 default:throw Error('Unexpected request');
 }
}}};
await verifyArchive(env,clients);
assert.equal(stored,undefined);
await assert.rejects(verifyArchive({...env,VANTAGE_WORM_ACCOUNT:'000000000000'},clients,upload));
assert.equal(stored,undefined);
assert.equal((await verifyArchive(env,clients,upload)).VersionId,'one');
invalid=true;
await assert.rejects(verifyArchive(env,clients,upload),/checksum/);
console.log('PASS simulated S3 preflight, account guard, Compliance retention and checksum checks');
