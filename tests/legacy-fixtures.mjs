import {CloudDB} from '../worker/db.js';
import {CloudBranding} from '../worker/branding.js';
import {CloudEffects} from '../worker/effects.js';

// Historical production records predate the director workflow. Construct them
// through storage only so compatibility tests do not add a public v2 downgrade
// path. New-workflow tests keep the actual /api/projects defaults.
export async function asLegacyProject(env,created) {
  const project=await CloudDB.get(env,'projects',created.id);
  project.settings={...project.settings};delete project.settings.delivery_style;delete project.settings.story_workflow_version;delete project.settings.generation_scope;
  project.script={...project.script};delete project.script.story_workflow_version;
  delete project.workflow;
  CloudBranding.ensure(project,{actors:await CloudDB.list(env,'actors'),assets:await CloudDB.list(env,'assets')},{snapshot:true});
  CloudEffects.apply(project);
  return CloudDB.put(env,'projects',project);
}
