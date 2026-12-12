// Generates a self-contained reference for the director. Uses only shipped
// character images and the same planner used for the shot and audio requests.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {CloudGuestCast} from '../worker/guest-cast.js';
import {CloudSeries} from '../worker/series.js';
import {CloudSeed} from '../worker/seed.js';
import {CloudCharacterStyles} from '../worker/character-styles.js';
import {CloudXiaoduCinema,CloudSupportingCinema} from '../worker/character-cinema.js';
import {CloudPerformance as acting} from '../worker/performance.js';

const people=CloudCharacterStyles.map(style=>CloudSeed.actors.find(a=>a.id===style.id)).concat(CloudGuestCast.actors);
const cards=[],profiles=[];
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
for(const [index,actor] of people.entries()){
 const style=actor.id==='xiaodu'?CloudXiaoduCinema:CloudSupportingCinema.find(x=>x.actor_id===actor.id)||CloudCharacterStyles[index]||CloudGuestCast.assets.find(a=>a.actor_id===actor.id);
 const image=await readFile(new URL('../assets/'+style.url.slice('/media/'.length),import.meta.url));
 const name=actor.name.split('（')[0],job=actor.id==='xiaodu'?'财税顾问':actor.role;
 const src='data:'+(style.mime||'image/webp')+';base64,'+image.toString('base64');
 const other=actor.id==='xiaodu'?'chefZhou':'xiaodu';
 const lines=acting.emotions.map(emotion=>{
   const shot={actor_id:actor.id,direction:{emotion,intensity:3}};
   const [speaking]=acting.plan([shot],people);
   const [listening]=acting.plan([{...shot,actor_id:other,visible_actor_ids:[other,actor.id]}],people);
   return [speaking.motivation,speaking.action,speaking.tone,listening.reaction.replace(/，全程闭口无声。?$/,'')];
 });
 profiles.push({name,job,relationship:CloudSeries.relationship(actor.id),...acting.profile(actor.id),lines});
 cards.push(`<button type="button" data-index="${index}"><img alt="" src="${src}"><span><b>${esc(name)}</b><small>${esc(job)}</small></span></button>`);
}
const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>小都 · 全员表演手册</title>
<style>
*{box-sizing:border-box}body{background:#f6f3ec;color:#282420;margin:0 auto;padding:24px 4vw 36px;max-width:1500px;font:16px/1.6 "Microsoft YaHei",sans-serif}
header,.top,button span{display:flex;justify-content:space-between;align-items:center;gap:6px}header{padding-bottom:16px;border-bottom:1px solid #c7c0b6;margin-bottom:20px;align-items:end}
h1,h2,p,dl,dd{margin:0}h1,h2{font:700 clamp(24px,2.5vw,36px)/1.3 "Songti SC",SimSun,serif;letter-spacing:.06em}
em,dt{color:#994629;font:700 12px/1.8 system-ui,sans-serif;letter-spacing:.14em}header p,small{color:#6e635b;font-size:13px}
main{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:16px}
button,select{font:inherit;cursor:pointer;color:inherit}button{border:0;background:#ebe4d9;padding:0;border-radius:12px;overflow:hidden}
button:nth-child(3n+2){background:#e1e5df}button:nth-child(3n+3){background:#eddcd1}
button:is(:hover,:focus-visible){outline:2px solid #a7421d;outline-offset:3px}button img{display:block;width:100%;height:clamp(128px,13vw,200px);object-fit:cover;object-position:50% 0%}
button span{background:#fffdf9;padding:10px 12px;line-height:1.35}button b{white-space:nowrap}button small{text-align:right;font-size:12px}
dialog{padding:0;background:#fffcf7;color:inherit;border:0;max-width:min(860px,94vw);width:100%;border-radius:16px}dialog::backdrop{background:#221a15b8}
article{display:grid;grid-template-columns:33% 1fr}section{padding:28px}.portrait{object-fit:contain;width:100%;height:100%;max-height:640px;background:#eae2d6}
.top button{background:transparent;padding:4px 10px;font-size:20px}h2{margin:0 0 8px}.voice{color:#746458;font-size:14px;margin-top:4px}
label{display:block;border-top:1px solid #dfd7ca;padding-top:16px;margin:18px 0}select{padding:6px 20px;border-radius:9px;background:#fffcf7;border:1px solid #bbad9f;margin:0 8px}dl{display:grid;grid-template-columns:58px 1fr;gap:12px}dt{line-height:2}
@media(max-width:1060px){main{grid-template-columns:repeat(4,minmax(0,1fr))}button img{height:19vw}}
@media(max-width:710px){body{padding:16px}main{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}header,article{display:block}header p{margin-top:8px}button img{height:42vw}button span{display:grid;text-align:left;gap:3px}button small{text-align:left}section{padding:18px}dialog .portrait{height:24vh;object-fit:contain}label small{display:block;margin-top:8px}}
</style>
<header><div><em>小都说财税　 /　常驻演员手册</em><h1>25 位演员的表演课</h1></div><p>点开定妆照，切换情绪，看看每个人怎么说、怎么听。</p></header>
<main>${cards.join('')}</main>
<dialog aria-labelledby="name"><article><img class="portrait" alt=""><section>
<div class="top"><em id="job"></em><button type="button" aria-label="关闭">×</button></div>
<h2 id="name"></h2><p id="trait"></p><p class="voice" id="voice"></p><p class="voice" id="relationship"></p>
<label>试演<select>${acting.emotions.map(e=>'<option>'+esc(e)+'</option>').join('')}</select><small>中等强度 · 文字示例</small></label>
<dl aria-live="polite"><dt>动机</dt><dd></dd><dt>动作</dt><dd></dd><dt>语气</dt><dd></dd><dt>倾听</dt><dd></dd><dt>分寸</dt><dd id="restraint"></dd></dl>
</section></article></dialog>
<script>
const profiles=${JSON.stringify(profiles).replaceAll('<','\\u003c')};
const modal=document.querySelector('dialog'),select=document.querySelector('select');
let person;
function show(){const parts=person.lines[select.selectedIndex];document.querySelectorAll('dd').forEach((d,i)=>d.textContent=parts[i]||person.restraint)}
select.value='喜悦';
select.onchange=show;
document.querySelectorAll('main button').forEach(b=>b.onclick=()=>{
 person=profiles[+b.dataset.index];
 for(const k of ['name','job','trait','voice','relationship'])document.getElementById(k).textContent=person[k];
 document.querySelector('.portrait').src=b.querySelector('img').src;
 show();modal.showModal();
});
modal.querySelector('button').onclick=()=>modal.close();
modal.onclick=e=>{if(e.target===modal)modal.close()};
</script></html>`;
const output=resolve(process.argv[2]||'小都-25人表演手册.html');
await writeFile(output,html);
console.log(output,profiles.length,'actors',acting.emotions.length,'emotions');
