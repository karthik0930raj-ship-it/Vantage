const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const tests=fs.readdirSync(path.join(root,'tests')).filter(f=>/\.test\.(js|cjs)$/.test(f)&&!f.includes('ui.')).map(f=>'tests/'+f);
const run=spawnSync(process.execPath,['--test','--test-reporter=tap','--experimental-test-coverage','--test-coverage-include=js/**/*.js',...tests],{cwd:root,encoding:'utf8',maxBuffer:20*1024*1024});
const output=(run.stdout||'')+(run.stderr||'');fs.mkdirSync(path.join(root,'tmp'),{recursive:true});fs.writeFileSync(path.join(root,'tmp','coverage-full.txt'),output);
const start=output.indexOf('# start of coverage report'),end=output.indexOf('# end of coverage report',start),report=start>=0?output.slice(start,end>=0?end:undefined):'No coverage report produced.';
const concise=report.split('\n').map(line=>line.split('|').slice(0,4).join('|').trimEnd()).join('\n');
fs.writeFileSync(path.join(root,'reports','TEST-COVERAGE.md'),`# Measured JavaScript coverage\n\nGenerated ${new Date().toISOString()} with Node ${process.version}. Exit status: ${run.status}.\n\nRun \`npm run test:coverage\`. Includes assertion-based Node suites and the 1,000 seeded property cases. Coverage covers executed application modules matching \`js/**/*.js\`; browser interactions and server VM code are verified separately and are not included in these percentages. Unloaded modules are not an all-repository coverage denominator. Property sampling is not proof over all inputs. Full output and uncovered lines: \`tmp/coverage-full.txt\`.\n\n\`\`\`text\n${concise}\n\`\`\`\n`);
console.log(concise);if(run.status!==0)console.error(output.slice(-5000));process.exit(start<0?1:(run.status??1));
