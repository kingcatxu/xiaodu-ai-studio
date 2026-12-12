import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,readdir,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createLocalEnv} from '../scripts/local-bindings.mjs';

async function fixture(t) {
  const directory=await mkdtemp(join(tmpdir(),'xiaodu-bindings-'));
  const opened=new Set();
  function close(env){if(opened.delete(env))env.DB.close();}
  t.after(async()=>{
    opened.forEach(close);
    await rm(directory,{recursive:true,force:true});
  });
  return {directory,close,async open(){
    const env=await createLocalEnv({directory});
    opened.add(env);
    return env;
  }};
}

test('simultaneous cold starts and restarts preserve the same encryption key and records',async t=>{
  const {directory,open,close}=await fixture(t);
  const [a,b]=await Promise.all([open(),open()]);
  assert.ok(a.XIAODU_CONFIG_KEY===b.XIAODU_CONFIG_KEY);
  assert.equal(Buffer.from(a.XIAODU_CONFIG_KEY,'base64').length,32);
  const path=join(directory,'preview-key');
  if(process.platform!=='win32')assert.equal((await stat(path)).mode & 0o777,0o600);
  await a.DB.prepare("INSERT INTO records VALUES('settings','workspace','{}','1','1')").run();
  close(a);close(b);
  const c=await open();
  assert.ok(a.XIAODU_CONFIG_KEY===c.XIAODU_CONFIG_KEY);
  assert.equal(await c.DB.prepare("SELECT payload FROM records WHERE collection='settings'").first('payload'),'{}');
  close(c);
  await writeFile(path,'invalid');
  await assert.rejects(open(),/Invalid workspace encryption key/);
  await rm(path);
  await assert.rejects(open(),/Missing workspace encryption key/);
  await assert.rejects(stat(path),{code:'ENOENT'});
});

test('overlapping batches and ordinary writes never share an open transaction',async t=>{
  const {open}=await fixture(t),{DB}=await open();
  const insert=k=>DB.prepare('INSERT INTO metadata(key,value) VALUES(?,?)').bind(k,k);
  const count=DB.prepare('SELECT count(*) AS n FROM metadata');
  const [first,second]=await Promise.all([DB.batch([insert('a'),count]),DB.batch([insert('b'),count])]);
  assert.equal(first[0].meta.changes,1);
  assert.equal(first[1].results[0].n,1);
  assert.equal(second[1].results[0].n,2);
  await Promise.all([
    assert.rejects(DB.batch([insert('discarded'),insert('a')]),/UNIQUE/),
    insert('kept').run()
  ]);
  const rows=await DB.prepare('SELECT key FROM metadata ORDER BY key').all();
  assert.deepEqual(rows.results.map(row=>row.key),['a','b','kept']);
});

test('disk media survive restart, stream partial reads and reject path aliases',async t=>{
  const {open,close,directory}=await fixture(t);
  const a=await open(),key='outputs/job_01/video.mp4';
  const meta=await a.BUCKET.put(key,new Blob(['abcdefgh']).stream(),{httpMetadata:{contentType:'video/mp4'}});
  close(a);
  const {BUCKET}=await open();
  assert.equal((await BUCKET.head(key)).etag,meta.etag);
  const part=await BUCKET.get(key,{range:{offset:2,length:3}});
  assert.equal(part.httpMetadata.contentType,'video/mp4');
  assert.equal(part.size,8);
  assert.deepEqual(part.range,{offset:2,length:3});
  assert.equal(await new Response(part.body).text(),'cde');
  const tail=await BUCKET.get(key,{range:{suffix:2}});
  assert.equal(await tail.text(),'gh');
  for(const name of ['../preview-key','/root','outputs/../secret','uploads\\..\\key','C:/secret','uploads//test',key+'.meta']){
    await assert.rejects(BUCKET.put(name,'x'),/Invalid bucket key/);
    await assert.rejects(BUCKET.head(name),/Invalid bucket key/);
    await assert.rejects(BUCKET.delete(name),/Invalid bucket key/);
  }
  // An error while serializing new metadata leaves the previous object intact.
  await assert.rejects(BUCKET.put(key,'invalid',{customMetadata:{unsupported:1n}}),TypeError);
  assert.equal(await (await BUCKET.get(key)).text(),'abcdefgh');
  await Promise.all([BUCKET.put(key,'first'),BUCKET.put(key,'last')]);
  assert.equal(await (await BUCKET.get(key)).text(),'last');
  await BUCKET.delete(key);
  assert.equal(await BUCKET.get(key),null);
  assert.deepEqual(await readdir(join(directory,'bucket','outputs','job_01')),[]);
});

test('existing local media are readable and can be replaced',async t=>{
  const {open,directory}=await fixture(t),{BUCKET}=await open();
  const path=join(directory,'bucket','legacy.mp4');
  await writeFile(path,'old');
  await writeFile(path+'.meta',JSON.stringify({size:3,etag:'old',uploaded:new Date()}));
  assert.equal(await (await BUCKET.get('legacy.mp4')).text(),'old');
  await BUCKET.put('legacy.mp4',new Uint8Array([1,2,3]).subarray(1));
  assert.deepEqual(new Uint8Array(await (await BUCKET.get('legacy.mp4')).arrayBuffer()),new Uint8Array([2,3]));
  await BUCKET.delete('legacy.mp4');
  assert.deepEqual(await readdir(join(directory,'bucket')),[]);
});
