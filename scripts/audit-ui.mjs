// Audit the delegated controls implemented in app.js. This reads templates,
// never executes the application, contacts a server, or submits a form.
import {readFile, readdir} from 'node:fs/promises';

const web=new URL('../web/',import.meta.url);
const files=(await readdir(web)).filter(f=>f==='index.html'||f.endsWith('.js')).sort();
const sources=Object.fromEntries(await Promise.all(files.map(async f=>[f,await readFile(new URL(f,web),'utf8')])));
const app=sources['app.js'];
const lineAt=(source,offset)=>source.slice(0,offset).split('\n').length;
const locations=(list,key,location)=>(list[key]??=[]).push(location);
const table=()=>Object.create(null);
const literal=table(),dynamic=[],forms=table(),submitters=table(),views=table(),steps=table(),handlers=table(),submits=table();
const keys=obj=>Object.keys(obj).sort();
const problem=[];

// A leading space avoids counting query selectors such as [data-action="…"].
// Expressions are intentionally listed for runtime checks, even if one
// branch looks like a known action. They may be assembled by several helpers.
for(const [file,code] of Object.entries(sources)){
  const where=at=>file+':'+lineAt(code,at);
  for(const m of code.matchAll(/\sdata-(action|step|view)\s*=\s*(["'])([^\n]*?)\2/g)){
    const [,kind,,value]=m;
    const place=where(m.index);
    if(!/^[\w-]+$/.test(value)){
      dynamic.push({kind,place,expression:value.slice(0,120)});
      continue;
    }
    locations(({action:literal,view:views,step:steps})[kind],value,place);
  }
  const found=[...code.matchAll(/<form\b[^>]*?\sid=["']([\w-]+)["']/gi)];
  for(const m of found)locations(forms,m[1],where(m.index));
  // A self-contained module like douyin.js owns a single form and binds
  // onsubmit locally. With multiple forms do not guess the binding.
  if(file!=='app.js'&&found.length===1){
    const local=/\bform\.onsubmit\s*=/.exec(code);
    if(local)locations(submits,found[0][1],{file,fn:'form.onsubmit',line:lineAt(code,local.index)});
  }
  for(const m of code.matchAll(/\sform=["']([\w-]+)["']/gi))locations(submitters,m[1],where(m.index));
}

// Limit matches to the actual dispatchers. An unrelated condition, test or
// selector mentioning an action does not mean it has a registered handler.
const starts=[...app.matchAll(/^(?:async\s+)?function\s+([\w$]+)\s*\(/gm)];
const body=fn=>{
  const i=starts.findIndex(m=>m[1]===fn);
  if(i<0){problem.push('缺少分发函数 '+fn);return {offset:0,code:''};}
  return {offset:starts[i].index,code:app.slice(starts[i].index,starts[i+1]?.index)};
};
const eventBody=body('initEvents').code;
if(!/handleAction\(\w+\.dataset\.action/.test(eventBody))problem.push('未找到全局点击分发');
if(!/handleSubmit\(form\)/.test(eventBody))problem.push('未找到全局提交分发');
for(const fn of ['handleAction','handleDirectorAction','handleSimpleAction','handleSubmit']){
  const {offset,code}=body(fn);
  const register=(action,i)=>locations(fn==='handleSubmit'?submits:handlers,action,
    {fn,line:lineAt(app,offset+i)});
  for(const m of code.matchAll(/(?:\bcase\s+|\baction\s*===?\s*)['"]([\w-]+)['"]/g))register(m[1],m.index);
  for(const list of code.matchAll(/\[([^\[\]]+)\]\s*\.includes\(\s*action\s*\)/g))
    for(const m of list[1].matchAll(/['"]([\w-]+)['"]/g))register(m[1],list.index);
}
const unbound=(found,registered)=>keys(found).filter(key=>!Object.hasOwn(registered,key));
for(const name of unbound(literal,handlers))problem.push('待核对动作 '+name+' @ '+literal[name].join(', '));
for(const name of unbound(submitters,forms))problem.push('缺少表单 '+name+' @ '+submitters[name].join(', '));
for(const name of unbound(submitters,submits))problem.push('待核对跨区提交 '+name+' @ '+submitters[name].join(', '));

// A form may contain only type=button actions, and a handler may be reached
// by a dynamic button. Neither condition is an error by itself.
const report={
  counts:{
    literalActionNames:keys(literal).length,
    literalActionSites:Object.values(literal).reduce((sum,sites)=>sum+sites.length,0),
    matchedActionNames:keys(literal).length-unbound(literal,handlers).length,
    dynamicSites:dynamic.length,
    formIds:keys(forms).length,formIdsWithHandler:keys(forms).length-unbound(forms,submits).length
  },
  problem,views,steps,literal,handlers,forms,submits,submitters,
  manual:{dynamic,handlersWithoutLiteral:unbound(handlers,literal),formsWithoutSubmitCase:unbound(forms,submits)}
};
const c=report.counts;
if(process.argv.includes('--json'))console.log(JSON.stringify(report,null,2));
else {
  console.log('静态动作 '+c.matchedActionNames+'/'+c.literalActionNames+' 个匹配，引用 '+c.literalActionSites+' 处。');
  console.log('表单 '+c.formIds+' 个，提交处理匹配 '+c.formIdsWithHandler+' 个。外部提交目标 '+keys(submitters).length+' 个。');
  console.log('页面标记 '+keys(views).join('、')+'。阶段标记 '+keys(steps).join('、')+'。');
  console.log('另需实测动态入口 '+c.dynamicSites+' 处，无独立提交分支的表单 '+(report.manual.formsWithoutSubmitCase.join('、')||'无')+'。');
  for(const issue of problem)console.log(issue);
}
if(problem.length)process.exitCode=1;
