const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),check=process.argv.includes('--check');
function sync(relative){const source=path.join(root,relative),target=path.join(root,'frontend',relative);if(fs.statSync(source).isDirectory()){for(const file of fs.readdirSync(source))sync(path.join(relative,file));return;}const bytes=fs.readFileSync(source),matches=fs.existsSync(target)&&bytes.equals(fs.readFileSync(target));if(check){if(!matches)throw new Error(`Frontend mirror differs: ${relative}`);}else if(!matches){fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,bytes);}}
for(const relative of ['index.html','js','css','examples'])sync(relative);
console.log(check?'Frontend mirror verified.':'Frontend mirror synchronized from canonical root assets.');
