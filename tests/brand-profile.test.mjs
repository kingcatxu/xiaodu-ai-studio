import test from 'node:test';
import assert from 'node:assert/strict';
import {BRAND_PROFILE,BRAND_CONTENT_TYPES,BRAND_REGIONS,BRAND_PRONUNCIATION,buildBrandContext,buildBrandPublicationDraft} from '../worker/brand-profile.js';
import {CloudEffects} from '../worker/effects.js';

test('brand facts are user supplied and do not imply professional qualifications or media approval',()=>{
  assert.equal(BRAND_PROFILE.company.name,'深圳市子都信息咨询有限公司');
  assert.deepEqual(BRAND_PROFILE.company.services,['财税代理','工商代办']);
  assert.equal(BRAND_PROFILE.company.statement_source,'user_provided');
  assert.equal(BRAND_PROFILE.company.qualification_status,'not_verified');
  assert.equal(BRAND_PROFILE.version,'2.0.0');
  assert.equal(BRAND_PROFILE.brand.motto,'把财税讲明白，让经营少走弯路');
  assert.equal(BRAND_PROFILE.brand.positioning,'把财税讲明白，让经营少走弯路。');
  assert.ok(BRAND_PROFILE.brand.editorial_principles.some(rule=>rule.includes('不规定固定口播顺序')));
  assert.equal(BRAND_PROFILE.visual.asset_status,'candidate_not_approved');
  assert.equal(BRAND_PROFILE.visual.logo_anchor,'wearer_left_chest');
  assert.equal(BRAND_PROFILE.visual.logo_url,'/brand/logo.webp');
  assert.equal(BRAND_PROFILE.presentation.logo_url,undefined);
  assert.equal(BRAND_PROFILE.presentation.style,'clean_frame');
  assert.equal(BRAND_PROFILE.presentation.version,4);
  assert.equal(BRAND_PROFILE.presentation.decorative_ai_label,false);
  assert.equal(BRAND_PROFILE.voice.policy,'preserve_configured_actor_voice');
  assert.equal(BRAND_PROFILE.publishing.automatic_publish_enabled,false);
});

test('only the two brand words receive pronunciation entries and original bookends remain unchanged',()=>{
  assert.deepEqual(BRAND_PRONUNCIATION,{version:'zidu-brand-v1',tone:['小都/(xiao3)(du1)','子都/(zi3)(du1)']});
  assert.equal(BRAND_PROFILE.brand.pronunciation.display,'xiǎo dū');
  assert.equal(BRAND_PROFILE.brand.pronunciation.pinyin,'xiao3 du1');
  assert.deepEqual(BRAND_PROFILE.bookends,{mode:'adaptive',opening_strategy:'auto',ending_strategy:'auto',fixed_dialogue:false});
  assert.equal(BRAND_PROFILE.legacy_bookends.intro,'大家好，我是小都。');
  assert.equal(BRAND_PROFILE.legacy_bookends.outro,'关注小都，企业经营不迷路。');
  assert.ok(!BRAND_PRONUNCIATION.tone.some(term=>term.startsWith('都/')));
  // Adaptive bookends contain strategy codes. Only the retained dialogue is spoken.
  for(const line of Object.values(BRAND_PROFILE.legacy_bookends)){
    assert.doesNotMatch(line,/[a-z0-9]/i,'pronunciation annotations must stay out of spoken text');
  }
});

test('national editorial scope is independent of a Shenzhen company name',()=>{
  const national=buildBrandContext(),local=buildBrandContext({content_region:'shenzhen'});
  assert.equal(national.content_type,'business_story');
  assert.equal(national.content_region,'national');
  assert.equal(national.jurisdiction.name,'中国大陆全国通用规则');
  assert.equal(local.content_region,'shenzhen');
  assert.equal(local.jurisdiction.name,'广东省深圳市');
  assert.equal(national.company.name,local.company.name);
  assert.match(national.jurisdiction.rules.join(''),/不证明公司具备全国各地办理能力/);
  assert.match(local.jurisdiction.rules.join(''),/不把深圳口径推定为全国一致/);
  assert.deepEqual(Object.keys(BRAND_REGIONS),['national','shenzhen']);
});

test('four content types have distinct writing and evidence requirements',()=>{
  assert.deepEqual(Object.keys(BRAND_CONTENT_TYPES),['business_story','practical_guide','knowledge_explainer','brand_intro']);
  const story=buildBrandContext(),knowledge=buildBrandContext({content_type:'knowledge_explainer'}),intro=buildBrandContext({content_type:'brand_intro'});
  assert.equal(story.evidence_policy.require_evidence_package,false);
  assert.equal(knowledge.evidence_policy.require_evidence_package,true);
  assert.equal(intro.evidence_policy.require_evidence_package,false);
  const practical=buildBrandContext({content_type:'practical_guide'});
  assert.match(practical.writing_rules.join(''),/验收|核对结果/);
  for(const context of [story,knowledge,intro,practical]){
    assert.equal(context.evidence_policy.policy_claims_require_primary_sources,true);
    assert.equal(context.evidence_policy.qualification_claims_require_evidence,true);
    assert.equal(context.evidence_policy.unknown_is_not_verified,true);
  }
  assert.match(story.writing_rules.join(''),/不固定成办公室讲课/);
  assert.match(knowledge.writing_rules.join(''),/不强制先讲条件/);
  const explanation=BRAND_CONTENT_TYPES[knowledge.content_type];
  assert.equal(knowledge.content_type_label,explanation.label);
  assert.match(explanation.description,/必要的适用条件要交代清楚/);
  assert.match(explanation.description,/表达顺序服从观众理解/);
  assert.match(knowledge.writing_rules.join(''),/每条政策或办理结论必须绑定实际提供且已核实的官方一手资料/);
  assert.match(story.writing_rules.join(''),/可以没有法律主张和法规来源/);
  assert.match(knowledge.writing_rules.join(''),/适用主体、地区、事项、期间、必要条件和例外/);
  assert.match(intro.writing_rules.join(''),/小都单人/);
  assert.match(intro.writing_rules.join(''),/不得为通过知识类检查伪造/);
});

test('director brand context has adaptive endings while legacy context preserves only its saved dialogue',()=>{
  const modern=buildBrandContext({story_workflow_version:2,opening_strategy:'cold_open',ending_strategy:'reflection'}),legacy=buildBrandContext(),fresh=buildBrandContext({story_workflow_version:2});
  assert.deepEqual(modern.bookends,{mode:'adaptive',opening_strategy:'cold_open',ending_strategy:'reflection',fixed_dialogue:false});
  assert.deepEqual(fresh.bookends,{mode:'adaptive',opening_strategy:'auto',ending_strategy:'auto',fixed_dialogue:false});
  assert.ok(!fresh.writing_rules.join('').includes('先说条件，再说财税'));
  assert.match(modern.writing_rules.join(''),/不强加固定问好或关注口播/);
  assert.ok(!modern.writing_rules.join('').includes('原固定片头片尾保留'));
  assert.equal(legacy.bookends.intro,BRAND_PROFILE.legacy_bookends.intro);
  assert.equal(legacy.bookends.outro,BRAND_PROFILE.legacy_bookends.outro);
  assert.match(legacy.writing_rules.join(''),/保留旧稿已经写入的首尾对白/);
  assert.match(legacy.writing_rules.join(''),/不额外追加固定口号、关注口播、关注手势或提示音/);
  for(const context of [modern,legacy]){
    assert.doesNotMatch(context.writing_rules.join(''),/Logo 署名|克制署名/);
    assert.match(context.presentation.rules.join(''),/不在画面叠加角标、水印/);
  }
  // Performance notes for saved bookends are attached to the shots at production time.
  const scenes=['intro','outro'].map(role=>({id:role,actor_id:'xiaodu',brand_role:role,text:legacy.bookends[role]}));
  const plan=CloudEffects.plan({settings:{brand_bookends:true,brand_bookends_version:1},scenes});
  assert.match(plan.notes.join(''),/旧稿首尾保留自然表演/);
  for(const shot of plan.scenes){
    assert.ok(shot.effects.some(effect=>effect.delivery==='model'&&effect.description.includes(legacy.bookends[shot.brand_role])));
  }
});

test('invalid type or region is rejected rather than silently losing evidence or locality restrictions',()=>{
  for(const options of [{content_type:'knowledge'},{content_type:'__proto__'},{content_type:[]},{content_region:'all'},{content_region:'constructor'}]){
    assert.throws(()=>buildBrandContext(options),error=>error.status===400&&error.code==='BRAND_CONTEXT_INVALID');
  }
});

test('caller data cannot replace brand facts, enable publishing or reset configured voices',()=>{
  const input={content_type:'brand_intro',company:{name:'伪造公司',qualification_status:'verified'},publish_enabled:true,voice:{voice_id:null},actor:{voice:{voice_id:'existing-vivi',model:'doubao-seed-tts-2.0'}}};
  const before=structuredClone(input),context=buildBrandContext(input);
  assert.equal(context.company.name,BRAND_PROFILE.company.name);
  assert.equal(context.company.qualification_status,'not_verified');
  assert.equal(context.publishing.automatic_publish_enabled,false);
  assert.deepEqual(input,before);
  assert.equal(Object.hasOwn(context.voice,'voice_id'),false);
  assert.ok(Object.isFrozen(BRAND_PROFILE.company.services));
  assert.throws(()=>BRAND_PROFILE.company.services.push('未经确认的业务'),TypeError);
  context.writing_rules.push('caller local note');
  assert.ok(!buildBrandContext({content_type:'brand_intro'}).writing_rules.includes('caller local note'));
});

test('publication materials remain a draft with no account, review result, secret or external action',()=>{
  const project={id:'draft-project',name:'认识小都',settings:{content_type:'brand_intro',content_region:'shenzhen',publish_enabled:true,tts:{api_key:'test-secret-sentinel'}},script:{source_ids:[' k1 ','k1',null,'']},actors:[{voice_id:'keep-current'}]};
  const before=structuredClone(project),draft=buildBrandPublicationDraft(project);
  assert.equal(draft.status,'prepared_only');
  assert.equal(draft.publish_enabled,false);
  assert.equal(draft.publishing_performed,false);
  assert.equal(draft.account_id,null);
  assert.equal(draft.review_status,'not_reviewed');
  assert.equal(draft.source_verification,'not_performed_by_this_export');
  assert.equal(draft.qualification_status,'not_verified');
  assert.deepEqual(draft.source_ids,['k1']);
  assert.match(draft.caption_draft,/深圳本地/);
  assert.match(draft.caption_draft,/把财税讲明白，让经营少走弯路/);
  assert.ok(!draft.caption_draft.includes('xiǎo')&&!draft.caption_draft.includes('xiao3'));
  assert.ok(!JSON.stringify(draft).includes('test-secret-sentinel'));
  assert.deepEqual(project,before);
});
