// Used by both the comparison screen and the text service. The model never
// rewrites the tail. Keep the original spaces and line endings for the splice.
export const OpeningTools=(()=>{
  const invalid=/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\u202A-\u202E\u2066-\u2069]/u;
  const lines=/[^\r\n\u2028\u2029]+/gu;
  const words=s=>s.normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,'');
  const hasLink=s=>/(?:https?:\/\/|www\.|(?:[\w-]{1,64}\.){1,6}(?:com|cn|net|org|tv|me|co|io)\b)/iu.test(s.normalize('NFKC'));
  function readLine(line){
    const m=line.match(/^([^:：]{1,20})[：:]\s*(.+)$/u);
    if(!m)return null;
    const name=m[1].trim();
    if(!/\p{L}/u.test(name)||!words(m[2]))return null;
    return {name,body:m[2]};
  }
  function infer(text){
    const rows=(String(text||'').match(lines)||[]).map(s=>s.trim()).filter(Boolean);
    const names=rows.map(line=>readLine(line)?.name);
    const prose=/^(?:我(?:心想|说|想|问|发现|才发现)|提示|注意|原因|结论|时间|地点|地址|标题|正文|例如|比如|第.+步|首先|其次|最后|(?:凌晨|早上|上午|中午|下午|晚上)\d{1,2})$/u;
    return names.every(n=>n&&!prose.test(n))&&new Set(names).size>1?'短剧':'口播';
  }
  function sentenceEnd(line){
    // Do not stop in the middle of a quoted question, a clock or a price.
    const closers={'“':'”','‘':'’','「':'」','『':'』','（':'）','(':')','"':'"'};
    const stack=[];
    for(let i=0;i<line.length;i++){
      const c=line[i];
      if(stack.length&&stack.at(-1)===c){stack.pop();continue;}
      if(closers[c]){stack.push(closers[c]);continue;}
      if(!/[。！？!?…]/u.test(c)&&!(c==='.'&&/\s/u.test(line[i+1]||'')))continue;
      while(/[。！？!?…]/u.test(line[i+1]||''))i++;
      while(/["”’」』）)]/u.test(line[i+1]||'')){
        if(stack.at(-1)===line[i+1])stack.pop();
        i++;
      }
      if(!stack.length&&words(line.slice(0,i+1)))return i+1;
    }
    return line.length;
  }
  function split(text,format){
    if(typeof text!=='string')throw Error('先贴一份有开头和经过的稿子。');
    if(text.length>6000||invalid.test(text))throw Error('请检查原稿，最多 6000 字。');
    if(!words(text))throw Error('先贴一份有开头和经过的稿子。');
    if(!['口播','图文','短剧'].includes(format))throw Error('请选择口播、图文或短剧。');
    const rows=[...text.matchAll(lines)].filter(m=>m[0].trim());
    const start=text.length-text.trimStart().length;
    let end,roles=[];
    if(format==='短剧'){
      const names=rows.map(m=>readLine(m[0].trim())?.name);
      if(!names.every(Boolean))throw Error('短剧请每句写一行，前面加上角色名和冒号。');
      const count=new Set(names).size;
      if(count<2||count>6)throw Error('短剧支持 2 到 6 位角色。单人讲述请选口播。');
      roles=names.slice(0,2);
      end=rows[1].index+rows[1][0].trimEnd().length;
    }else{
      end=start+sentenceEnd(rows[0][0].trim());
    }
    const rest=text.slice(end).trimStart();
    return {format,roles,leading:text.slice(0,start),opening:text.slice(start,end),
      joiner:text.slice(end,text.length-rest.length),rest};
  }
  const speech=(text,format)=>format==='短剧'?(text.match(lines)||[])
    .map(l=>l.trim()).filter(Boolean).map(l=>readLine(l)?.body||l).join('\n'):text;
  function validate(text,format){
    if(typeof text==='string'&&text.length<=6000&&hasLink(text))throw Error('请去掉分享链接，贴上要讲的正文或字幕。');
    const parts=split(text,format);
    const material=words(speech(text,format)).replace(/请|帮我|给我|生成|改写|写一段|写一个|改一下|这(?:条|份|个)|视频|文案|脚本|开头|口播|短剧|图文|爆款|吸引人|大白话/gu,'');
    if(material.length<12||new Set(material).size<5||!/\p{L}/u.test(material))
      throw Error('材料还太少。把谁碰上了什么事写清楚，正文至少 12 字。');
    return parts;
  }
  function merge(parts,opening){
    const {format,leading='',joiner,rest,roles}=parts;
    if(typeof opening!=='string'||!words(opening)||invalid.test(opening))throw Error('请写下要替换的开头。');
    const head=opening.trim();
    if(head===parts.opening)return leading+head+joiner+rest;
    if(format==='短剧'){
      const turns=(head.match(lines)||[]).map(s=>s.trim()).filter(Boolean).map(readLine);
      const nested=body=>body.split(/[。！？!?]+/u).some(s=>{
        const label=readLine(s.trim())?.name;
        return label&&!/(?:问|答|说|想|时间|提示|发现|提醒|例如|比如|\d)$/u.test(label);
      });
      if(head.length>300||turns.length!==2||turns.some((r,i)=>!r||r.name!==roles[i]||r.body.length>120||nested(r.body)))
        throw Error('请按原来的顺序写两行，先写「'+roles[0]+'」，再写「'+roles[1]+'」，每句台词最多 120 字。');
    }else{
      const limit=format==='图文'?180:120;
      if(head.length>limit||/[\n\r\u2028\u2029]/u.test(head))throw Error(format+'开头请写在一行，最多 '+limit+' 字。');
    }
    // A manual line without punctuation still needs a boundary before an
    // untouched sentence from the same paragraph.
    const gap=rest&&!joiner&&!/[。！？，；：、…—.,!?:;"”’」』）)]$/u.test(head)?'。':joiner;
    const result=leading+head+gap+rest;
    if(result.length>6000)throw Error('换完开头全文超过 6000 字，请再精简一点。');
    return result;
  }
  function stats(opening,format){
    const body=speech(String(opening||''),format);
    const chars=Array.from(words(body)).length;
    const tips=[];
    if(!chars)return {seconds:0,chars,tips:['先写一句想让观众听到的话。']};
    const pauses=(body.match(/[，。！？、；,!?…\n]+/gu)||[]).length;
    const seconds=Math.round(10*(chars/4.6+pauses*0.18))/10;
    if(/(?:大家好|各位好|小伙伴们|欢迎来到|今天(?:给|和|跟)大家|这期视频|今天我们来)/u.test(body))
      tips.push('试着去掉寒暄，先说发生了什么。');
    if(/(?:综上所述|有关部门|为了进一步|切实|赋能|进行全方位|不断提升|形成闭环|以下简称)/u.test(body))
      tips.push('换成跟朋友说话的口气，说清谁做了什么。');
    if((body.match(/\d+(?:\.\d+)?/gu)||[]).length>=3)tips.push('数字有点密，把最要紧的留下，其他的往后放。');
    if(body.split(/[，。！？、；,!?…\n]/u).some(s=>words(s).length>24)||seconds>(format==='短剧'?10:6))
      tips.push(format==='图文'?'首屏有点挤，试着只讲一件事。':'一口气念完有点长，找个能换气的地方断句。');
    if(!tips.length)tips.push(format==='图文'?'遮住后文，看看第一句能否说清这页讲什么。':'连着下一句读一遍，听听两句能不能接上。');
    return {seconds,chars,tips:tips.slice(0,2)};
  }
  return {infer,split,validate,merge,stats,hasLink};
})();
if(typeof window!=='undefined')window.OpeningTools=OpeningTools;
