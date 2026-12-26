// Keep all actor inputs in one form. Changing section never discards a value,
// and native form validation can bring a hidden invalid field back into view.
window.XiaoduPeople=(()=>{
  'use strict';
  const $=selector=>document.querySelector(selector);
  function section(){return $('.actor-nav [aria-pressed="true"]')?.dataset.personPanel||'profile';}
  function search(text){
    const query=text.trim().toLowerCase();
    let hits=0;
    for(const row of document.querySelectorAll('#actorManageList [data-search]')){
      row.hidden=!row.dataset.search.toLowerCase().includes(query);
      if(!row.hidden)hits++;
    }
    const notice=$('#actorNone');
    if(notice)notice.hidden=hits>0;
  }
  function mount(value){
    const form=$('#actorForm'),list=$('#actorManageList');
    if(!form||!list)return;
    const tabs=Array.from(document.querySelectorAll('.actor-nav [data-person-panel]'));
    const editor=$('#dialogBody');
    function show(name){
      for(const tab of tabs){
        const selected=tab.dataset.personPanel===name;
        tab.setAttribute('aria-pressed',String(selected));
        document.getElementById(tab.getAttribute('aria-controls')).hidden=!selected;
      }
      $('#actorVoiceCompare').hidden=name!=='voice';
      if(name!=='voice')editor.querySelectorAll('audio').forEach(track=>track.pause());
      editor.scrollTop=0;
    }
    for(const tab of tabs)tab.addEventListener('click',()=>show(tab.dataset.personPanel));
    show(value);
    const selected=list.querySelector('[aria-current=true]');
    if(selected)list.scrollTop=selected.offsetTop;
    // A hidden invalid control cannot receive focus. Reveal its section before
    // the browser performs its own interactive validity check on the fields.
    let firstInvalid=false;
    form.addEventListener('invalid',event=>{
      const part=event.target.closest('section[id^="person-"]');
      if(!part||firstInvalid)return;
      firstInvalid=true;
      show(part.id.slice('person-'.length));
      queueMicrotask(()=>{firstInvalid=false;});
    },true);
    $('#actorManageSearch').addEventListener('keydown',event=>{
      if(event.key==='Escape'&&!event.isComposing&&event.target.value){
        event.stopPropagation();
        event.preventDefault();
        event.target.value='';
        search('');
      }
    });
  }
  // Keep the IME's input node until the user accepts their Chinese text.
  document.addEventListener('compositionend',event=>{
    const input=event.target;
    if(input.id==='actorSearch'||input.id==='worksSearch')queueMicrotask(()=>{
      if(input.isConnected)input.dispatchEvent(new Event('input',{bubbles:true}));
    });
  });
  return {mount,search,section};
})();
