import test from 'node:test';
import assert from 'node:assert/strict';
import {harness,job,plain,deferred,reached} from './creative-ui-harness.mjs';

const first='第一镜先看原始订单。',second='第二镜再问清交付范围。',third='第三镜回到付款约定。';
const body=first+second+third,note='先围绕老板实际遇到的交付问题组织这条内容。';

function setup({reply=body,sourceRevision=4}={}){
  const source=job('job_quote_source',{kind:'creative',status:'completed',project_revision:2,result:{reply,assistant_note:note,output_revision:sourceRevision}});
  const topics=job('job_quote_topics',{kind:'topics',status:'completed',created_at:'2026-12-12T02:50:00Z',project_revision:3,result:{topics:[{id:'topic_quote_1',title:'报价以后再问一句',conflict:'先确认交付范围'}]}});
  const h=harness({jobs:[source,topics]});
  h.box.quoteScript={title:'当前文案',body:[`小都：${first}`,`小都：${second}`,`店主：${third}`].join('\n')};
  h.run(`state.actors=[{id:'xiaodu',name:'小都'},{id:'owner',name:'店主'}];
    state.project.script=quoteScript;
    state.project.scenes=[{id:'scene_1',actor_id:'xiaodu',text:'${first}',duration:3},{id:'scene_2',actor_id:'xiaodu',text:'${second}',duration:3},{id:'scene_3',actor_id:'owner',text:'${third}',duration:3}];
    state.chatDrafts.current='接下来要说的修改要求';renderCreatePage();initEvents();`);
  h.serverProjects.set('current',h.plain('state.project'));
  h.node('#chatQuoteMenu').hidden=true;h.node('#conversationMenu').hidden=true;
  return h;
}
function field(h,name='body',{jobId='job_quote_source',role='assistant'}={}){
  const node=h.node('#simpleChatMessages').querySelector(`[data-chat-source-job="${jobId}"][data-chat-source-role="${role}"] [data-quote-field="${name}"]`);
  assert(node,`Expected selectable ${role}/${jobId}/${name} text`);return node;
}
function firstText(root){if(root.nodeType===3)return root;for(const child of root.childNodes||[]){const found=firstText(child);if(found)return found;}return root;}
function select(h,root,text,{endRoot=root,collapsed=false}={}){
  const start=firstText(root),end=firstText(endRoot),offset=Math.max(0,start.textContent.indexOf(text));
  const range={commonAncestorContainer:root===endRoot?root:h.node('#simpleChatMessages'),startContainer:start,endContainer:end,startOffset:offset,endOffset:offset+text.length,
    getBoundingClientRect:()=>root.getBoundingClientRect(),cloneRange(){return {...this};},intersectsNode:node=>node.contains?.(start)||node.contains?.(end),toString:()=>text};
  const selection={anchorNode:start,focusNode:end,anchorOffset:offset,focusOffset:offset+text.length,isCollapsed:collapsed,rangeCount:collapsed?0:1,
    getRangeAt:()=>range,toString:()=>collapsed?'':text,removeAllRanges(){this.rangeCount=0;this.isCollapsed=true;this.anchorNode=null;this.focusNode=null;}};
  h.box.window.getSelection=()=>selection;h.box.document.getSelection=()=>selection;return selection;
}
function capture(h,text=second,root=field(h)){
  select(h,root,text);const quote=h.run('collectChatSelectionQuote()');assert(quote,'Expected a valid quote snapshot');return plain(quote);
}
function add(h,quote){h.box.quoteToAdd=plain(quote);return h.run('addChatQuote(quoteToAdd)');}
const quotes=h=>h.plain('state.chatQuotes.current||[]');
const sent=h=>h.requests.filter(request=>request.method==='POST'&&request.path==='/jobs');

test('paragraph edits map to the matching stable scene, including silent shots and old bookends',()=>{
  const h=setup();
  h.run(`state.project.scenes=[{id:'silent_opening',actor_id:'xiaodu',text:'',duration:2},{id:'real_second',actor_id:'xiaodu',text:'${second}',duration:3},{id:'real_third',actor_id:'owner',text:'${third}',duration:3}];`);
  h.box.paragraphBody=`小都：${second}\n店主：${third}`;
  const rendered=h.box.document.createElement('div');rendered.innerHTML=h.run("creativeScriptMarkup(paragraphBody,'匹配正文')");
  assert.deepEqual(rendered.querySelectorAll('[data-action="creative-target"]').map(button=>button.dataset.id),['real_second','real_third'],'An unspoken opening must not shift every paragraph target');
  h.run(`state.project.scenes=[{id:'old_intro',actor_id:'xiaodu',text:'大家好，我是小都。',brand_role:'intro'},{id:'real_body',actor_id:'xiaodu',text:'${second}'},{id:'old_outro',actor_id:'xiaodu',text:'欢迎继续关注。',brand_role:'outro'}];`);
  h.box.paragraphBody=`小都：${second}`;rendered.innerHTML=h.run("creativeScriptMarkup(paragraphBody,'正文')");
  assert.equal(rendered.querySelector('[data-action="creative-target"]').dataset.id,'real_body');
  h.box.paragraphBody='这是一段未保存、与当前镜头完全不同的草稿。';rendered.innerHTML=h.run("creativeScriptMarkup(paragraphBody,'未匹配草稿')");
  assert(!rendered.querySelector('[data-action="creative-target"][data-type="scene"]'),'Unknown copy must not be attached to scene one just because it is the first paragraph');
  h.run("state.project.scenes=[{id:'same_host',actor_id:'xiaodu',text:'好，我确认一下。'},{id:'same_owner',actor_id:'owner',text:'好，我确认一下。'}]");
  h.box.paragraphBody='店主：好，我确认一下。';rendered.innerHTML=h.run("creativeScriptMarkup(paragraphBody,'按说话人匹配')");
  assert.equal(rendered.querySelector('[data-action="creative-target"]').dataset.id,'same_owner','Speaker identity disambiguates identical spoken text');
  h.box.paragraphBody='好，我确认一下。';rendered.innerHTML=h.run("creativeScriptMarkup(paragraphBody,'无法确定说话人')");
  assert(!rendered.querySelector('[data-action="creative-target"][data-type="scene"]'),'Ambiguous copy must not silently target the first matching scene');
});

test('quote collection captures exact source identity, field and source revision',()=>{
  const h=setup({sourceRevision:3});
  for(const [name,text,role] of [['body',second,'assistant'],['assistant_note','老板实际遇到的交付问题','assistant'],['user_message','帮我想三个给小店老板看的选题','user']]){
    const quote=capture(h,text,field(h,name,{role}));
    assert.equal(quote.text,text);assert.equal(quote.source_job_id,'job_quote_source');assert.equal(quote.source_role,role);assert.equal(quote.source_field,name);
    assert.equal(quote.project_revision,3,'Quoted source revision comes from its job, not the currently open project');assert(quote.id);
  }
  const topic=capture(h,'报价以后再问一句',field(h,'topic',{jobId:'job_quote_topics'}));
  assert.equal(topic.source_topic_id,'topic_quote_1');assert.equal(topic.project_revision,3);assert.equal(topic.source_field,'topic');
});

test('a right-click saves the quote before focus collapses the browser selection',async()=>{
  const h=setup(),root=field(h),selection=select(h,root,second);let prevented=false;
  h.events.get('contextmenu')({target:root,clientX:240,clientY:260,preventDefault(){prevented=true;}});
  const menu=h.node('#chatQuoteMenu');assert.equal(prevented,true);assert.equal(menu.hidden,false);
  selection.removeAllRanges();
  const addButton=menu.querySelector('[data-action="chat-add-quote"]');assert(addButton);h.box.quoteAddButton=addButton;
  await h.run("handleAction('chat-add-quote',quoteAddButton)");
  assert.equal(quotes(h).length,1);assert.equal(quotes(h)[0].text,second);assert.equal(menu.hidden,true);
  assert.equal(h.run('state.chatDrafts.current'),'接下来要说的修改要求');assert.equal(h.node('#simpleChatInput').value,'接下来要说的修改要求');
  assert.equal(h.box.document.activeElement,h.node('#simpleChatInput'));
});

test('quotes are multiple removable references with bounded count and escaped text',()=>{
  const unsafe='<img src=x onerror=alert(1)>',h=setup({reply:body+unsafe});
  const added=[first,second,third].map(text=>{const quote=capture(h,text);add(h,quote);return quote;});
  assert.equal(quotes(h).length,3);
  try{add(h,capture(h,first));}catch{}
  assert.equal(quotes(h).length,3,'Selecting the same excerpt again must not create a duplicate');
  try{add(h,capture(h,unsafe));}catch{}
  assert.equal(quotes(h).length,3,'Only three references can be queued');
  h.box.removeQuoteId=added[1].id;h.run('removeChatQuote(removeQuoteId)');
  assert.deepEqual(quotes(h).map(item=>item.text),[first,third]);
  add(h,capture(h,unsafe));const markup=h.run('chatAttachmentsMarkup()');
  assert(markup.includes('&lt;img'));assert(!markup.includes(unsafe));assert.equal(h.run('state.chatDrafts.current'),'接下来要说的修改要求');
});

test('cross-message, cross-field, outside and unfinished selections cannot create an ambiguous quote',()=>{
  const h=setup(),root=field(h),user=field(h,'user_message',{role:'user'}),summary=field(h,'assistant_note');
  select(h,root,second,{endRoot:user});assert.equal(h.run('collectChatSelectionQuote()'),null);
  select(h,root,second,{endRoot:summary});assert.equal(h.run('collectChatSelectionQuote()'),null);
  select(h,h.node('#workspaceTitle'),'工作区标题');assert.equal(h.run('collectChatSelectionQuote()'),null);
  select(h,root,second,{collapsed:true});assert.equal(h.run('collectChatSelectionQuote()'),null);
  select(h,root,second);h.run("state.jobs.find(item=>item.id==='job_quote_source').status='running'");assert.equal(h.run('collectChatSelectionQuote()'),null);
});

test('history right-click keeps its own menu even when a chat text selection exists',()=>{
  const h=setup();select(h,field(h),second);h.run('renderHeader()');
  const row=h.node('#recentConversations').querySelector('[data-history-id="other"]');assert(row);let prevented=false;
  h.events.get('contextmenu')({target:row,clientX:120,clientY:200,preventDefault(){prevented=true;}});
  assert.equal(prevented,true);assert.equal(h.node('#conversationMenu').hidden,false);assert.equal(h.node('#chatQuoteMenu').hidden,true);
  assert.equal(h.run('state.historyMenu.id'),'other');assert.equal(quotes(h).length,0);assert.equal(h.run('state.project.id'),'current');
});

test('sending a selected second shot includes its stable identity and all quote provenance',async()=>{
  const h=setup(),quote=capture(h,second);add(h,quote);
  await h.run("handleSimpleAction('creative-target',{dataset:{type:'scene',id:'scene_2'}})");
  await h.run("sendChatMessage('只把引用这句说得更口语一些')");
  assert.equal(sent(h).length,1);
  const options=sent(h)[0].data.options;
  assert.deepEqual(options.target,{type:'scene',id:'scene_2',project_revision:4,scene_index:2});
  assert.deepEqual(options.quotes,[quote]);assert.equal(options.user_message,'只把引用这句说得更口语一些');
  assert.deepEqual(quotes(h),[],'Only the accepted request clears its submitted references');
  assert(h.run('chatMessagesMarkup()').includes(second),'The saved user turn retains the reference the request used');
});

test('failed sends preserve quote context and the user draft for retry',async()=>{
  const h=setup(),quote=capture(h,second);add(h,quote);
  h.setTransport(async(path,options,normal)=>{if(path==='/jobs'&&options.method==='POST')throw Object.assign(new Error('连接暂时中断'),{status:503});return normal(path,options);});
  await h.run("sendChatMessage('只改这句，其他内容保留')");
  assert.equal(sent(h).length,1);assert.deepEqual(sent(h)[0].data.options.quotes,[quote]);assert.deepEqual(quotes(h),[quote]);
  assert.equal(h.run('state.chatDrafts.current'),'只改这句，其他内容保留');assert.equal(h.node('#simpleChatInput').value,'只改这句，其他内容保留');
  assert.equal(h.run('state.chatPending.at(-1).status'),'failed');
});

test('retrying a failed bubble reuses its original quote and target without consuming the next draft',async()=>{
  const h=setup(),original=capture(h,second);add(h,original);h.run("setChatTarget({type:'scene',id:'scene_2'})");
  h.setTransport(async(path,options,normal)=>{if(path==='/jobs'&&options.method==='POST')throw Object.assign(new Error('连接暂时中断'),{status:503});return normal(path,options);});
  await h.run("sendChatMessage('把引用这句改得自然些')");
  const failed=h.plain('state.chatPending.at(-1)');
  h.box.oldQuoteId=original.id;h.run('removeChatQuote(oldQuoteId)');const next=capture(h,third);add(h,next);
  h.run("setChatTarget({type:'scene',id:'scene_3'});state.chatDrafts.current='准备发的下一条要求'");h.node('#simpleChatInput').value='准备发的下一条要求';
  h.setTransport(null);h.box.failedQuoteMessageId=failed.id;
  await h.run("handleSimpleAction('chat-retry',{dataset:{id:failedQuoteMessageId}})");
  assert.equal(sent(h).length,2);assert.deepEqual(sent(h)[1].data.options.quotes,[original]);
  assert.deepEqual(sent(h)[1].data.options.target,sent(h)[0].data.options.target);
  assert.equal(sent(h)[1].data.request_id,sent(h)[0].data.request_id,'Retry must retain the original idempotent submission identity');
  assert.deepEqual(quotes(h),[next]);assert.equal(h.run('state.chatTargets.current.id'),'scene_3');
  assert.equal(h.run('state.chatDrafts.current'),'准备发的下一条要求');assert.equal(h.node('#simpleChatInput').value,'准备发的下一条要求');
});

test('switching conversations during the final save cannot move a failed quoted request to the new conversation',async()=>{
  const h=setup(),quote=capture(h,second),gate=deferred();add(h,quote);h.box.quoteSaveGate=gate.promise;
  h.run('globalThis.quoteSaveCalls=0;saveNow=async()=>{quoteSaveCalls++;if(quoteSaveCalls===2)await quoteSaveGate;}');
  const pending=h.run("sendChatMessage('只改原对话里的这句')");await reached(()=>h.box.quoteSaveCalls===2);
  await h.run("selectProject('other')");
  gate.resolve();await pending;
  assert.equal(sent(h).length,0,'The switched request must stop before submitting a model job');
  assert.equal(h.run('state.project.id'),'other');assert.equal(h.node('#simpleChatInput').value,'');
  assert.equal(h.run("state.chatDrafts.other||''"),'','An unrelated conversation must not inherit the failed message');
  assert.equal(h.run('state.chatPending.at(-1).project_id'),'current');assert.deepEqual(quotes(h),[quote]);
});

test('a late successful receipt clears only the submitted quote IDs, preserving the next draft and references',async()=>{
  const h=setup(),quote=capture(h,second),gate=deferred();add(h,quote);
  h.setTransport(async(path,options,normal)=>{if(path==='/jobs'&&options.method==='POST')await gate.promise;return normal(path,options);});
  const pending=h.run("sendChatMessage('修改第二镜这一句')");await reached(()=>sent(h).length===1);
  const nextQuote=capture(h,third);add(h,nextQuote);h.run("state.chatDrafts.current='下一条要说的话'");h.node('#simpleChatInput').value='下一条要说的话';
  gate.resolve();await pending;
  assert.deepEqual(sent(h)[0].data.options.quotes,[quote]);assert.deepEqual(quotes(h),[nextQuote]);
  assert.equal(h.run('state.chatDrafts.current'),'下一条要说的话');assert.equal(h.node('#simpleChatInput').value,'下一条要说的话');
});

test('quotes and drafts stay with their conversation across home and history navigation',async()=>{
  const h=setup(),quote=capture(h,second);add(h,quote);
  await h.run('goHome()');assert.equal(h.run('state.view'),'home');assert.deepEqual(quotes(h),[quote]);
  await h.run("selectProject('other')");assert.equal(h.run('state.project.id'),'other');assert(!h.run('chatAttachmentsMarkup()').includes(second));
  h.run("state.chatDrafts.other='另一条对话的草稿'");h.node('#simpleChatInput').value='另一条对话的草稿';
  try{add(h,quote);}catch{}
  assert.deepEqual(h.plain('state.chatQuotes.other||[]'),[],'A reference from a different project cannot be added to this composer');
  await h.run("selectProject('current')");
  assert.deepEqual(quotes(h),[quote]);assert.equal(h.node('#simpleChatInput').value,'接下来要说的修改要求');
  assert.equal(h.run('state.chatDrafts.other'),'另一条对话的草稿');assert(h.run('chatAttachmentsMarkup()').includes(second));
});

test('a pending send receipt cannot erase another conversation draft or references',async()=>{
  const h=setup(),quote=capture(h,second),gate=deferred();add(h,quote);
  h.setTransport(async(path,options,normal)=>{if(path==='/jobs'&&options.method==='POST')await gate.promise;return normal(path,options);});
  const pending=h.run("sendChatMessage('按引用修改这句')");await reached(()=>sent(h).length===1);
  await h.run("selectProject('other')");h.run("state.chatDrafts.other='在另一条对话继续输入'");h.node('#simpleChatInput').value='在另一条对话继续输入';
  gate.resolve();await pending;
  assert.equal(h.run('state.project.id'),'other');assert.equal(h.run('state.view'),'create');
  assert.equal(h.run('state.chatDrafts.other'),'在另一条对话继续输入');assert.equal(h.node('#simpleChatInput').value,'在另一条对话继续输入');
  assert.equal(sent(h)[0].data.project_id,'current');assert.deepEqual(sent(h)[0].data.options.quotes,[quote]);assert.deepEqual(quotes(h),[]);
});
