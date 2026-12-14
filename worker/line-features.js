// Observable style signals only. Do not infer legal or factual correctness.
export const CloudLineFeatures=(()=>{
  const signals=[
    /经过|核实|梳理|进一步|应当|建议|谨慎|务必|规范|相关|首先|其次|最后|不应该|不应|按照|及时|需要|合理|明确|正确|处理|妥善|避免/,
    /金额|差异|存在|风险|严重|管理|情况|方面|行为|权益|合规|性质|问题|流程|责任|损失|操作|费用|注意|教训|影响/,
    /肯定|一定|全部|马上|完全|绝对|保证|毫无|必然|即可|直接|立刻|全都|肯定是|不用管|没事/,
    /[？?]/, /您|你|咱|我|他|她/, /谁|咋|啥|怎么|哪|几|什么|多少/,
    /[呢呀吗呗吧啊啦嘛着了]/, /这|那|刚|今|昨天|明天|上次|回去|上回/,
    /手|拿|翻|打|换|签|写|画|指|看|交|给|问|找|接|送|拉|推|摁|拍|贴|取|带|抹|借/,
    /[一二两三四五六七八九十\d]/, /[，、]/, /。.+[。？]/,
  ];
  const keys=t=>new Set((String(t||'').match(/[\p{Script=Han}\d]/gu)||[]));
  const common=(a,b)=>[...a].filter(x=>b.has(x)).length/Math.max(1,a.size);
  function vector(text,previous='',next=''){
    const t=String(text||'').trim(),words=keys(t);
    return [...signals.map(pattern=>Number(pattern.test(t))),Math.min(t.length,50)/50,common(words,keys(previous)),common(words,keys(next))];
  }
  return {vector};
})();
