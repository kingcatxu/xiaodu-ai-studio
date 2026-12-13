import { CloudDrama } from './drama.js';
// Recover only a complete top-level string, never guessed delimiters, inner
// objects, hidden reasoning or an incomplete utterance. No project mutation here.
export function closedDialogue(input){
  if(typeof input!=='string'||input.length>160000)return null;
  const start=input.replace(/^\s*(?:```(?:json)?\s*)?/i,'');
  if(!start.startsWith('{'))return null;
  const field=/\s*"([a-z_]+)"\s*:\s*("(?:[^"\\\x00-\x1f]|\\(?:["\\\/bfnrt]|u[\da-fA-F]{4}))*")\s*([,}])/y;
  const out=Object.create(null);
  field.lastIndex=1;
  for(let i=0;i<3;i++){
    const m=field.exec(start);
    if(!m||!['assistant_note','title','body'].includes(m[1])||Object.hasOwn(out,m[1]))return null;
    const value=JSON.parse(m[2]);
    if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff]/u.test(value))return null;
    out[m[1]]=value;
    if(m[1]==='body')return value.length<=10000?out:null;
    if(m[3]==='}')break;
  }
  return null;
}

// Rebuild staging from the script, keeping penned actions out of voice tracks.
export function stageOriginal(original,lines){
  const setting=original.match(/^(?:场景|地点)[：:]\s*([^。；\r\n]{2,110})/mu)?.[1]?.trim()||'同一经营现场，维持前后镜头的物件位置和光线';
  const title=original.match(/《([^》\r\n]{1,100})》/)?.[1]||'短剧原稿';
  const cues=[...original.matchAll(/^[ \t]*[^：:\n]{1,36}[：:][ \t]*[（(]([^）)\n]{1,110})[）)][ \t]*([^\r\n]{2,})/gmu)];
  const order=[...new Set(lines.map(x=>x.speaker))];
  const paragraphs=CloudDrama.stageParagraphs(original).cues;
  const spoken=paragraphs.length?CloudDrama.parse(original):[];
  const scene_directions=lines.map(({speaker,text},i)=>{
    const other=[lines[i-1],lines[i+1],...lines].find(x=>x&&x.speaker!==speaker);
    const cueIndex=paragraphs.findIndex(c=>c.words===text&&c.speaker===spoken[i]?.speaker);
    const action=cueIndex>=0?paragraphs.splice(cueIndex,1)[0].action:cues.find(m=>text.startsWith(m[2].trim().slice(0,10)))?.[1];
    const question=/[?？]/.test(text);
    const focus=(text.match(/[\d一二三四五六七八九十百千万亿两]{2,}[年月日号箱笔块元单]?/u)||text.match(/[“「]([^”」]+)[”」]/u))?.[0]||text.split(/[。？！，、；]/u).find(s=>s.length>=3)?.slice(-10);
    return {line:i+1,actor_id:speaker,visible_actor_ids:other?order.filter(id=>id===speaker||id===other.speaker):[speaker],setting,
      camera:i===0?'从手边关键道具抬到人物目光，两人同框':question?'过肩近景，跟随目光停在听者表情':'双人中近景，保持视线轴，让动作落稳',
      action:action||(question?'话到关键处停下手中动作，抬眼等对方开口':i%2?'听完上句才开口，视线从对方移向眼前物件':'轻吸气后接过话头，说到句末才看向对方'),
      interaction:'对方听到'+(focus?'“'+focus+'”':'这句的落点')+(question?'时欲言又止，留一拍再接话':'后手上动作一顿，目光跟着说话人移动')};
  });
  return {title,body:lines.map(({speaker,text})=>speaker+'：'+text).join('\n'),scene_directions};
}
