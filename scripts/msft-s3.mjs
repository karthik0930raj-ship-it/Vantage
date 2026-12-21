import {S3Client,GetBucketVersioningCommand,GetObjectLockConfigurationCommand,GetPublicAccessBlockCommand,PutObjectCommand,HeadObjectCommand} from '@aws-sdk/client-s3';
import {STSClient,GetCallerIdentityCommand} from '@aws-sdk/client-sts';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export async function verifyArchive(env,clients,upload){
 const {AWS_REGION:region,VANTAGE_WORM_BUCKET:Bucket,VANTAGE_WORM_ACCOUNT:ExpectedBucketOwner}=env;
 const days=Number(env.VANTAGE_WORM_DAYS);
 if(!Number.isInteger(days)||days<1)throw Error('Set retention days');
 if(!region||!Bucket||!/^\d{12}$/.test(ExpectedBucketOwner))throw Error('Expected region, bucket and 12-digit AWS account');
 const options={region,ignoreConfiguredEndpointUrls:true};
 const {s3,sts}=clients??{s3:new S3Client(options),sts:new STSClient(options)};
 const {Account}=await sts.send(new GetCallerIdentityCommand({}));
 if(Account!==ExpectedBucketOwner)throw Error('Unexpected AWS account');
 const target={Bucket,ExpectedBucketOwner};
 const {Status}=await s3.send(new GetBucketVersioningCommand(target));
 const {ObjectLockConfiguration:lock}=await s3.send(new GetObjectLockConfigurationCommand(target));
 const {PublicAccessBlockConfiguration:block}=await s3.send(new GetPublicAccessBlockCommand(target));
 if(Status!=='Enabled'||lock?.ObjectLockEnabled!=='Enabled'||!['BlockPublicAcls','IgnorePublicAcls','BlockPublicPolicy','RestrictPublicBuckets'].every(k=>block?.[k]===true))throw Error('Require versioning, Object Lock and all public access blocks');
 if(!upload)return {Account,Bucket,region,days};
 const {Key,Body}=upload;
 const ChecksumSHA256=createHash('sha256').update(Body).digest('base64');
 const until=new Date(Date.now()+days*86400000);
 const {VersionId}=await s3.send(new PutObjectCommand({...target,Key,Body,ChecksumSHA256,IfNoneMatch:'*',ObjectLockMode:'COMPLIANCE',ObjectLockRetainUntilDate:until}));
 if(!VersionId||VersionId==='null')throw Error('Missing immutable version');
 const head=await s3.send(new HeadObjectCommand({...target,Key,VersionId,ChecksumMode:'ENABLED'}));
 if(head.ObjectLockMode!=='COMPLIANCE'||!(head.ObjectLockRetainUntilDate>=until.getTime()-1000)||head.ChecksumSHA256!==ChecksumSHA256)throw Error('Compliance retention or checksum mismatch');
 return {Bucket,Key,VersionId,ChecksumSHA256,until:head.ObjectLockRetainUntilDate};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [, ,file,Key]=process.argv;
 try{console.log(JSON.stringify(await verifyArchive(process.env,null,file?{Key,Body:readFileSync(file)}:null)));}
 catch(e){console.error(e.name,e.message);process.exitCode=1;}
}
