import assert from "node:assert/strict";
import { mkdtemp, copyFile, readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createLocalEnv } from "./local-bindings.mjs";
import { variedTopics } from "../tests/casting-topic-fixtures.mjs";

const projectRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const workerPath = resolve(projectRoot, "dist/server/index.js");
const manifestPath = resolve(projectRoot, "dist/.openai/hosting.json");

JSON.parse(await readFile(manifestPath, "utf8"));

// A data URL repeats the entire media bundle in every stack frame. Keep
// forced ESM parsing while running an unmodified detached copy instead.
const validationDir = await mkdtemp(join(tmpdir(), 'xiaodu-esm-'));
const copy = join(validationDir, 'index.mjs');
let workerModule;
try {
  await copyFile(workerPath,copy);
  workerModule = await import(pathToFileURL(copy));
} finally {
  await rm(validationDir,{force:true,recursive:true});
}
assert.equal(
  typeof workerModule.default?.fetch,
  "function",
  `${pathToFileURL(workerPath)} must export default.fetch`,
);

// Execute the packaged Worker, not the source modules: ESM parsing alone does
// not detect a missing function in the build's explicit concatenation list.
// All outbound calls are intercepted. This check must never use a live key,
// contact a provider, or alter the normal local preview database.
async function smokeProductionBundle(worker) {
  const directory = await mkdtemp(join(tmpdir(), "xiaodu-artifact-smoke-"));
  const originalFetch = globalThis.fetch;
  const origin = "https://artifact-smoke.example";
  const model = "artifact-smoke-model";
  const key = "artifact-smoke-only-not-a-real-key";
  let env;
  let topicCalls = 0;
  let scriptCalls = 0;
  let ideaCalls = 0;
  try {
    env = await createLocalEnv({directory, memory:true});
    globalThis.fetch = async (input, init = {}) => {
      const url = input instanceof Request ? input.url : String(input);
      assert.equal(url, "https://ark.cn-beijing.volces.com/api/v3/chat/completions", "Artifact smoke blocked an unexpected outbound URL");
      assert.equal(init.method || (input instanceof Request ? input.method : "GET"), "POST");
      const headers = new Headers(init.headers || (input instanceof Request ? input.headers : {}));
      assert.equal(headers.get("Authorization"), `Bearer ${key}`);
      const body = JSON.parse(init.body || (input instanceof Request ? await input.text() : "{}"));
      assert.equal(body.model, model);
      const payload = JSON.parse(body.messages.find(message => message.role === "user").content);
      let data;
      if (payload.task === "home_inspiration") {
        ideaCalls++;
        assert.equal(payload.avoid.length, ideaCalls===1?0:6);
        data={items:[...payload.kinds,"口播","小故事"].map((kind,i)=>({kind,title:`灵感${ideaCalls}之${i}`,note:"一个不同的角度",message:"帮我用这个切入点写一个短视频故事。"}))};
      } else if (Array.isArray(payload.categories)) {
        topicCalls++;
        assert.equal(topicCalls, 1, "Topic generation must not silently repeat a paid call");
        assert.equal(payload.count, 6);
        assert.equal(payload.topic_scope, "broad");
        assert.equal(payload.categories.length, 6);
        assert.ok(Array.isArray(payload.existing_topics));
        assert.equal(Object.hasOwn(payload, "direction"), false);
        data = {topics:variedTopics()};
      } else if (Array.isArray(payload.actors)) {
        scriptCalls++;
        assert.equal(scriptCalls, 1, "Casting and writing must share one model request");
        assert.equal(payload.casting_mode, "auto");
        assert.equal(payload.actors.length, 25);
        assert.ok(payload.actors.some(actor => actor.id === "doctorTang"));
        data = {
          title:"诊所设备维修的误会",
          hook:"小都：大家好，我是小都。",
          body:"唐医生（诊所负责人）：设备修好了却又停机，我们该先联系谁来处理？\n小都：先说清故障和维修约定，再联系负责这项服务的人。",
          cta:"小都：关注小都，企业经营不迷路。",
          casting:[{actor_id:"xiaodu",reason:"固定主持人推进问题。"},{actor_id:"doctorTang",reason:"诊所负责人适合设备维修的经营场景。"}],
          scene_directions:[
            {line:1,actor_id:"doctorTang",visible_actor_ids:["doctorTang","xiaodu"],setting:"诊所前台，待维修设备旁",action:"唐医生指向刚停机的设备",camera:"中景切设备特写",blocking:"唐医生左侧，小都右侧共同看设备",interaction:"唐医生递出维修单，小都接住",effect_hint:"设备指示灯短暂闪烁"},
            {line:2,actor_id:"xiaodu",visible_actor_ids:["doctorTang","xiaodu"],setting:"诊所前台，待维修设备旁",action:"小都示意暂停操作并查看维修约定",camera:"稳定双人中景",blocking:"两人保持相同左右关系",interaction:"小都展开单据，唐医生指向背面",effect_hint:"克制推近"}
          ],
          source_ids:[]
        };
      } else {
        throw new Error("Artifact smoke blocked an unexpected provider request");
      }
      return new Response(JSON.stringify({
        model,
        choices:[{finish_reason:"stop",message:{role:"assistant",content:JSON.stringify(data)}}],
        usage:{prompt_tokens:1,completion_tokens:1,total_tokens:2}
      }), {headers:{"Content-Type":"application/json", "X-Request-Id":"artifact-smoke-response"}});
    };
    const api = async (path, method = "GET", data) => {
      const response = await worker.fetch(new Request(origin + path, {
        method,
        headers:{"Content-Type":"application/json", Origin:origin},
        ...(data === undefined ? {} : {body:JSON.stringify(data)})
      }), env, {});
      const raw = await response.text();
      assert.ok(response.ok, `${method} ${path} returned ${response.status}: ${raw.slice(0,500)}`);
      return JSON.parse(raw);
    };
    const finish = async initial => {
      let job = initial;
      for (let attempt = 0; attempt < 8 && ["queued", "running"].includes(job.status); attempt++) {
        job = await api(`/api/jobs/${job.id}/advance`, "POST", {});
      }
      assert.equal(job.status, "completed", `Packaged ${job.kind} job failed: ${job.error || job.message || job.status}`);
      return job;
    };
    env.XIAODU_LLM_API_KEY=key;
    env.XIAODU_LLM_MODEL=model;
    const inspiration = await api("/api/inspiration","POST",{});
    assert.equal(inspiration.items?.length, 6, "Packaged home feed must be available before the first project exists");
    assert.equal(new Set(inspiration.items.map(item => item.id)).size, 6);
    assert.ok(inspiration.items.every(item => item.message && item.title && item.kind));
    const nextInspiration = await api("/api/inspiration","POST",{avoid:inspiration.items.map(item=>item.title)});
    assert.notDeepEqual(nextInspiration.items.map(item => item.title), inspiration.items.map(item => item.title));
    assert.equal(ideaCalls,2,"Each batch makes exactly one model call");
    assert.equal(topicCalls + scriptCalls, 0, "Generating ideas must not start production");
    delete env.XIAODU_LLM_API_KEY;
    delete env.XIAODU_LLM_MODEL;
    const homeRecords = await env.DB.prepare("SELECT COUNT(*) AS total FROM records WHERE collection IN ('projects','jobs')").first();
    assert.equal(homeRecords.total, 0, "Browsing the homepage must not create a project or task");
    await api("/api/settings", "PATCH", {llm:{base_url:"https://ark.cn-beijing.volces.com/api/v3",model,api_key:key}});
    const project = await api("/api/projects", "POST", {name:"构建产物：自动选题与选角检查",format:"情景剧",settings:{casting_mode:"auto",production_brief:"诊所设备维修，双方对服务约定有误会"}});
    const topicsJob = await finish(await api("/api/jobs", "POST", {project_id:project.id,expected_revision:project.revision,kind:"topics",options:{mode:"ai",count:6,topic_scope:"broad",angle:"不应沿用的旧退款方向"}}));
    const topics = topicsJob.result?.topics;
    assert.equal(topics?.length, 6, "Packaged topic planner must return a complete batch");
    assert.equal(new Set(topics.map(topic => topic.category)).size, 6);
    assert.ok(topics.every(topic => topic.batch_id && topic.conflict && topic.story_structure && topic.hook_type));
    assert.equal(new Set(topics.map(topic => topic.batch_id)).size, 1);
    let state = await api(`/api/bootstrap?project_id=${project.id}`);
    assert.equal(state.topics.filter(topic => topic.batch_id === topics[0].batch_id).length, 6, "The validated batch must be persisted by the packaged API");
    const scriptJob = await finish(await api("/api/jobs", "POST", {project_id:project.id,expected_revision:state.project.revision,kind:"script",options:{mode:"ai",casting_mode:"auto"}}));
    assert.deepEqual(scriptJob.steps.map(step => step.kind), ["script", "storyboard"], "A B script must persist its storyboard in the same server-side job");
    state = await api(`/api/bootstrap?project_id=${project.id}`);
    assert.deepEqual(state.project.script.casting.actor_ids, ["xiaodu", "doctorTang"]);
    assert.deepEqual(state.project.settings.cast_actor_ids, ["xiaodu", "doctorTang"]);
    assert.deepEqual(state.project.scenes.map(scene => scene.actor_id), ["doctorTang", "xiaodu"]);
    assert.equal(state.project.settings.story_workflow_version, 2);
    assert.equal(state.project.settings.brand_bookends, false);
    assert.ok(state.project.scenes.every(scene => scene.visible_actor_ids.length === 2));
    assert.equal(Boolean(state.project.settings.script_needs_rewrite), false);
    const bodyScenes = state.project.scenes.filter(scene => !scene.brand_role);
    assert.ok(bodyScenes.every(scene => scene.prompt.includes("诊所前台") && !scene.prompt.includes("财税咨询工作室")), "Packaged storyboard must preserve the plot setting");
    assert.ok(bodyScenes.every(scene => scene.direction?.action && !scene.text.includes(scene.direction.action)), "Direction must remain separate from spoken dialogue");
    let reviewed = await api(`/api/projects/${project.id}/workflow`, "POST", {expected_revision:state.project.revision,stage:"script",action:"approve"});
    reviewed = await api(`/api/projects/${project.id}/workflow`, "POST", {expected_revision:reviewed.revision,stage:"storyboard",action:"approve"});
    assert.equal(reviewed.workflow.stages.storyboard.status, "approved");
    reviewed.scenes[0].prompt += " 镜头缓慢拉远。";
    reviewed = await api(`/api/projects/${project.id}`, "PATCH", {expected_revision:reviewed.revision,scenes:reviewed.scenes});
    assert.equal(reviewed.workflow.stages.script.status, "approved");
    assert.equal(reviewed.workflow.stages.storyboard.status, "stale");
    assert.equal(topicCalls, 1);
    assert.equal(scriptCalls, 1);
  } finally {
    globalThis.fetch = originalFetch;
    try { env?.DB.close(); }
    finally { await rm(directory, {recursive:true, force:true}); }
  }
}

await smokeProductionBundle(workerModule.default);
console.log("Artifact is valid ESM; packaged API passed topic-batch, multi-character storyboard and versioned review smoke checks with network blocked");
