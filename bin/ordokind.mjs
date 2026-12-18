#!/usr/bin/env node
import {lstatSync,readdirSync,realpathSync,readFileSync} from 'node:fs';
import {basename,join,relative,resolve} from 'node:path';
import {homedir} from 'node:os';
const usage = `OrdoKind | Local Agent Skills audit
ordokind skills audit [directory] [--json] [--max-mib N] [--top N]
Default: ~/.agents/skills, 50 MiB per skill, 5 largest files.
Exit: 0 clean, 1 findings, 2 usage or incomplete scan.
Read-only. No network, file content inspection or script execution.`;
const mib=1024**2;
const fmt=n=>(n/mib).toFixed(2)+' MiB';
const ignore=new Set(['.git','.private']);
function run(args){
  if (!args.length || args.includes('--help') || args.includes('-h')) return console.log(usage);
  if (args.length===1 && args[0]==='--version')
    return console.log(JSON.parse(readFileSync(new URL('../package.json',import.meta.url))).version);
  if(args.shift()!=='skills'||args.shift()!=='audit') throw Error(usage);
  let dir, limit=50, top=5, json=false;
  while(args.length){
    const a=args.shift();
    if(a==='--json') json=true;
    else if(a==='--max-mib'||a==='--top'){
      const n=Number(args.shift());
      if(!Number.isFinite(n)||n<=0 || (a==='--top'&&(!Number.isInteger(n)||n>100))) throw Error('Invalid value for '+a);
      if(a==='--top') top=n; else limit=n;
    } else if(!a.startsWith('-') && !dir) dir=a;
    else throw Error('Unexpected argument: '+a);
  }
  const input=resolve(dir||join(homedir(),'.agents','skills'));
  if(!lstatSync(input).isDirectory()) throw Error('Use a real directory, not a file or symlink.');
  const root=realpathSync(input);
  const report={limitMiB:limit,skills:[],largest:[],skippedLinks:0,errors:[],findings:[]};
  const rel=p=>relative(root,p)||'.';
  const stack=[[root,null]];
  while(stack.length){
    const [path,parent]=stack.pop();
    try{
      const stat=lstatSync(path);
      if(stat.isSymbolicLink()){report.skippedLinks++;continue;}
      if(stat.isDirectory()){
        const entries=readdirSync(path,{withFileTypes:true});
        let current=parent;
        if(entries.some(e=>e.name==='SKILL.md'&&e.isFile())){
          current={name:basename(path),path:rel(path),bytes:0,files:0,csvBytes:0,csvFiles:0};
          report.skills.push(current);
        }
        for(const e of entries) if(!ignore.has(e.name)) stack.push([join(path,e.name),current]);
      }else if(stat.isFile()&&parent){
        parent.bytes+=stat.size;parent.files++;
        if(/\.csv$/i.test(path)){parent.csvBytes+=stat.size;parent.csvFiles++;}
        const list=report.largest;
        if(list.length<top||stat.size>list.at(-1).bytes){
          list.push({path:rel(path),bytes:stat.size});
          list.sort((a,b)=>b.bytes-a.bytes);
          if(list.length>top)list.pop();
        }
      }
    }catch(e){report.errors.push({path:rel(path),code:e.code||'ERROR'});}
  }
  report.skills.sort((a,b)=>b.bytes-a.bytes||a.path.localeCompare(b.path));
  const names=new Map();
  for(const s of report.skills){
    if(s.bytes>limit*mib) report.findings.push({type:'oversize',path:s.path});
    const key=s.name.toLowerCase();
    if(names.has(key)) report.findings.push({type:'duplicate-folder',path:s.path,other:names.get(key)});
    else names.set(key,s.path);
  }
  if(!report.skills.length) report.errors.push({path:'.',code:'NO_SKILLS'});
  process.exitCode=report.errors.length?2:report.findings.length?1:0;
  if(json)return console.log(JSON.stringify(report,null,2));
  for(const s of report.skills) console.log(fmt(s.bytes),s.files+' files',s.csvFiles+' CSV ('+fmt(s.csvBytes)+')',JSON.stringify(s.path));
  for(const f of report.largest) console.log('TOP',fmt(f.bytes),JSON.stringify(f.path));
  for(const f of [...report.findings,...report.errors]) console.log(JSON.stringify(f));
  console.log(report.skills.length+' skills, '+report.skippedLinks+' skipped links, '+report.findings.length+' findings, '+report.errors.length+' errors');
}
try{run(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=2;}
