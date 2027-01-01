import {readFile,writeFile,mkdir,rm,cp,readdir} from 'node:fs/promises';
import {resolve,relative,extname} from 'node:path';
import {gzipSync} from 'node:zlib';
const root=resolve(import.meta.dirname,'..');
const dest=resolve(root,'dist');
await rm(dest,{recursive:true,force:true});
await mkdir(resolve(dest,'server'),{recursive:true});
await mkdir(resolve(dest,'.openai'),{recursive:true});
await cp(resolve(root,'.openai/hosting.json'),resolve(dest,'.openai/hosting.json'));
await cp(resolve(root,'drizzle'),resolve(dest,'.openai/drizzle'),{recursive:true});
const embedded={};
const mime={'.mp4':'video/mp4','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.txt':'text/plain; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.mp3':'audio/mpeg','.svg':'image/svg+xml'};
for(const name of ['index.html','film-extract.js','film-room.js','film-room.css','replay-sync.js','replay-take.js','replay-proof.js','replay-proof.css','replay-example.js','replay.js','replay.css','reference-capture.js','reference-footage.js','reference-read.js','review-cut.js','review-cut.css','review-export.js','review-play.js','polish40.css','review-track.js','review-track.css','note-backup.js','review-room.css','edge-fixes.css','shelf-views.js','shelf-views.css','touch-fixes.css','range-draft.js','pace-draft.js','cut-vault.js','cut-drafts.js','cut-drafts.css','cut-dock.js','cut-dock.css','studio-layers.js','studio-layers.css','library-resume.js','resume-position.js','place-history.js','work-places.js','work-places.css','draft-rescue.js','rescue-panel.js','accent-plan.js','accent-fx.js','accent-audio.js','accent-studio.js','accent-studio.css','pace-map.js','pace-plan.js','pace-export.js','pace-paint.js','pace-studio.js','pace-studio.css',
  'motion-blend.js','motion-media.js','motion-project.js','motion-overlay.js','motion-overlay.css',
  ...['clue','sparks','mark','sweep'].flatMap(name=>['overlays/'+name+'.mp4','overlays/'+name+'.jpg']),
  'motion-director.js','motion-track.js','motion-guide.js','motion-guide.css','motion-render.js','motion-export.js','motion-studio.js','motion-studio.css','cue-picker.js','cue-picker.css','transcript-cut.js','transcript-cut.css','video-cards.js','video-cards.css','join-project.js','range-export.js','pause-cut.js','scene-split.js','cut-library.js','pause-cut.css','scene-split.css','cut-library.css','clip-join.js','clip-join.css','subtitle-film.js','subtitle-film.css','voice-over.js','voice-over.css','cut-suite.js','cut-suite.css','photo-encoder.js','photo-film.js','reframe.js','source-check.js','launchpad.js','showroom.js','photo-film.css','reframe.css','source-check.css','launchpad.css','showroom.css','caption-lab.js','caption-lab.css','speech-edit.js','speech-edit.css','moment-cuts.js','moment-cuts.css','editor-desk.js','editor-desk.css','studio-look.js','studio-look.css','shot-wall.js','shot-wall.css','brand-colors.js','brand-colors.css','media-sets.js','media-sets.css','openings.js','openings.css','opening-tools.js','voice-lab.js','voice-lab.css','post-table.js','post-table.css','today.js','today.css','review-notes.js','review-notes.css','take-booth.js','take-booth.css','frame-finder.js','frame-finder.css','shot-rhythm.js','rework.js','rework.css','cover-lab.js','cover-lab.css','content-calendar.js','content-calendar.css','media-library.js','media-library.css','workspace-ui.js','workspace-ui.css','locator.js','post-studio.js','post-studio.css','post-art.js','people14.js','people14.css','tempo.css','tempo.js','retime.js','douyin.css','reference-link.css','reference-link.js','douyin.js','douyin-data.js','case-intent.js','practical-cards.js','studio.css','creative-theme.css','director-entry.css','director-studio.css','production.css','workbench.css','atelier.css','library.css','cutroom.css','version-compare.css','version-compare.js','local-cut.js','paper-cut.js','paper-cut.css','creative/noodles.jpg','delivery-kit.css','delivery-kit.js','rehearsal.js','rehearsal.css','shot-preview.css','shot-preview.js','shooting-sheet.js','spaces.js','spaces.css','creative/commission.jpg','creative/night.jpg','model-settings.css','app.js','effects.js','presentation-preview.js','cloud-export.js','brand/logo.webp','creative/talk-studio.webp','creative/shop-story.webp','creative/brand-film.webp','creative/story-comic.webp','vendor/mediabunny.min.mjs','vendor/mediabunny.LICENSE.txt']){
  const bytes=await readFile(resolve(root,'web',name));
  embedded[name==='index.html'?'/':'/'+name]={type:mime[extname(name)],b64:bytes.toString('base64'),size:bytes.length};
}
async function walk(dir){
  for(const ent of await readdir(dir,{withFileTypes:true})){
    const path=resolve(dir,ent.name);
    if(ent.isDirectory()){await walk(path);continue;}
    const rel=relative(resolve(root,'assets/seed'),path).split('\\').join('/');
    const bytes=await readFile(path);
    embedded['/media/seed/'+rel]={type:mime[extname(path)]||'application/octet-stream',b64:bytes.toString('base64'),size:bytes.length};
  }
}
await walk(resolve(root,'assets/seed'));
let result='// Generated deployment bundle. Authored modules are in worker/.\nconst CloudEmbedded = '+JSON.stringify(embedded)+';\n';
// Dependency-free namespaces avoid external bundler/runtime requirements.
for(const name of ['plain-speech.js','workspace-writing.js','guest-art.js','guest-cast.js','seed.js','series.js','../web/douyin-data.js','../web/case-intent.js','brand-profile.js','character-styles.js','character-human.js','character-comic.js','character-cinema.js','crisis-drama.js','noir-images.js','noir-audio.js','noir-cast.js','appearance.js','performance.js','market-samples.js','market.js','client-duel.js','scene-turn.js','story-craft.js','drama.js','drama-writing.js','case-drama.js','production-review.js','workflow.js','branding.js','db.js','mp4.js','effects.js','reasoning.js','providers.js','topic-planning.js','conversation.js','creative.js','script-preview.js','script-rescue.js','voice-padding.js','line-features.js','line-weights.js','line-review.js','writer-knowledge.js','writers-editor.js','writers-director.js','scene-review.js','dialogue-craft.js','acting-beats.js','business-decision.js','script-polish.js','delivery-writing.js','writers-room.js','practical.js','duo.js','jobs.js','job-events.js','inspiration.js','douyin-reference.js','posts.js','plans.js','rework.js','../web/shot-rhythm.js','script-board.js','../web/opening-tools.js','openings.js','speech-edit.js','source-check.js','desks.js','cue-picker.js','shelf-views.js','review-film.js','note-snapshots.js','review-cuts.js','film-place.js','reference-read.js','replay.js','api.js','index.js']){
  let source=await readFile(resolve(root,'worker',name),'utf8');
  source=source.replace(/^import\s+.*?;\s*$/gm,'').replace(/^export (?=const |function )/gm,'');
  result+='\n/* '+name+' */\n'+source+'\n';
}
await writeFile(resolve(dest,'server/index.js'),result);
const gz=gzipSync(result);
console.log(`Built Worker: ${Buffer.byteLength(result)} bytes, gzip ${gz.length} bytes; ${Object.keys(embedded).length} private assets`);
