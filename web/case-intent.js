// Shared by the home form and the worker. This classifies the subject only.
// The caller still decides whether the author wants to discuss or to write.
export const CloudCaseIntent=(()=>{
  function matches(value){
    const text=String(value||'').normalize('NFKC').replace(/\s+/g,'');
    if(!/(?:普法|税案|涉税案件|稽查|案件还原|以案说法|案件改编)/u.test(text))return false;
    if(!/(?:短剧|情景剧|漫剧|剧本|案例改编|案件改编|案件还原|还原案情|演出来)/u.test(text))return false;
    if(/(?:不要|不是|不写|不做|不拍|别写|别拍)(?:税务|财税|涉税)?(?:普法|稽查|税案|案件还原)/u.test(text))return false;
    return /(?:虚开|骗税|逃税|偷税|少缴|隐匿收入|空壳|走逃|涉案|查处|查获|立案|违法所得|移送|处罚决定|调查发现|经查)/u.test(text);
  }
  return {matches};
})();
if(typeof window!=='undefined')window.CloudCaseIntent=CloudCaseIntent;
