// Shared by the preview and the board builder. These cues are suggestions
// for a performer. Never insert them into the words to speak.
export const ShotRhythm=(()=>{
  const pair=/[？?][”’）」』]*$/u;
  function plan(lines,format){
    const solo=format==='口播',target=solo?'镜头':'对方';
    return lines.map(({text},index)=>{
      const start=index===0,end=index===lines.length-1;
      const question=pair.test(text),answer=index>0&&pair.test(lines[index-1].text);
      const turn=/^(没想到|可偏偏|但|没等|其实|结果|直到|原来|可是|谁知道|怪就怪|偏偏|问题是|万万没想到|后来才|等等|且慢|别急|慢着|不对)/u.test(text);
      const force=/[！!][”’）」』]*$/u.test(text);
      const count=/^(第一|第二|第三|最后一步|一是|二是|三是|先看|再看|接下来)/u.test(text);
      let beat,action,framing;
      if(start){
        beat=question?'开场追问':'开场';framing=solo?'中近景':'双人中景';
        action=question?'身体稍前倾，抬眼看向'+target+'，说到疑问处稳住目光':'从动作中抬眼看向'+target+'，第一句马上开口，句尾收住动作';
      }else if(turn){
        beat='转折';framing='近景';action='手上的动作突然停下，视线移回'+target+'，把后半句压实';
      }else if(question){
        beat='追问';framing=solo?'近景':'过肩近景';action='眉梢微抬，视线落在'+target+'，问完停半拍，等回应';
      }else if(end){
        beat='收尾';framing='中近景';action='看向'+target+'说完最后几个字，收回手势，留一拍表情再切走';
      }else if(count){
        beat='分步说';framing='中景';action='在胸前用手指轻点一下，重读这一步的动作，随后放下手';
      }else if(answer){
        beat='回应';framing='中近景';action='先轻吸气，接住上句的疑问，略点头后直视'+target+'回答';
      }else if(force){
        beat='强调';framing='近景';action='语速稍提，重音处用短促手势点一下，句尾干脆收住';
      }else if(index%2){
        beat='接话';framing='中景';action='顺着上一个动作接话，掌心向上轻抬，讲完重点再落下';
      }else{
        beat='推进';framing='中近景';action='目光短暂下移，抬眼看向'+target+'，后半句说得更坚定';
      }
      return {beat,action,framing};
    });
  }
  return {plan};
})();
if(typeof window!=='undefined')window.ShotRhythm=ShotRhythm;
