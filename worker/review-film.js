// A review belongs to one revision and optionally to one specific film.
// Both editors recheck the same binding in their final, atomic SQL writes.
export const CloudReviewFilm = (() => {
  const job={
    collection:'jobs',
    owner:"json_extract(j.payload,'$.project_id')",
    url:"json_extract(j.payload,'$.result.video_url')",
    ready:`json_extract(j.payload,'$.status')='completed'
      AND (json_extract(j.payload,'$.kind')='render' OR json_extract(j.payload,'$.options.video_engine')='happywan')
      AND COALESCE(json_extract(j.payload,'$.result.stale'),0)=0
      AND CAST(json_extract(j.payload,'$.result.output_revision') AS TEXT)=CAST(json_extract(p.payload,'$.revision') AS TEXT)`
  };
  // Older uploaded replays had no revision. They can only match the initial
  // manuscript, never whatever revision happens to be open now.
  const replay={
    collection:'assets',
    owner:"json_extract(j.payload,'$.reference_project_id')",
    url:"json_extract(j.payload,'$.url')",
    ready:`json_extract(j.payload,'$.origin')='upload'
      AND json_extract(j.payload,'$.kind')='video'
      AND json_extract(j.payload,'$.mime')='video/mp4'
      AND json_extract(j.payload,'$.deleted_at') IS NULL
      AND json_extract(j.payload,'$.url')='/media/uploads/'||j.id||'.mp4'
      AND CASE WHEN json_type(j.payload,'$.reference_revision') IS NULL THEN 1
               WHEN json_type(j.payload,'$.reference_revision')='integer' THEN json_extract(j.payload,'$.reference_revision')
          END=json_extract(p.payload,'$.revision')`
  };
  const source=output=>/^asset_\w+$/.test(output)?replay:job;

  function lookup(env,collection,{project,id,output}){
    const film=source(output);
    return env.DB.prepare(`SELECT json_extract(p.payload,'$.revision') AS revision,
        json_extract(p.payload,'$.deleted_at') AS deleted,r.payload AS record,
        ${film.owner} AS owner,CASE WHEN ${film.ready} THEN ${film.url} END AS url
      FROM records AS p
      LEFT JOIN records AS j ON j.collection=? AND j.id=?
      LEFT JOIN records AS r ON r.collection=? AND r.id=?
      WHERE p.collection='projects' AND p.id=?`).bind(film.collection,output,collection,id,project).first();
  }

  function guard({project,revision,output},url){
    const film=source(output),args=[project,revision];
    const check=output?` AND EXISTS(SELECT 1 FROM records AS j WHERE j.collection=? AND j.id=?
      AND ${film.owner}=p.id AND ${film.ready} AND ${film.url}=?)`:'';
    if(output)args.push(film.collection,output,url);
    const sql=`EXISTS(SELECT 1 FROM records AS p WHERE p.collection='projects' AND p.id=?
      AND json_extract(p.payload,'$.revision')=? AND json_extract(p.payload,'$.deleted_at') IS NULL${check})`;
    return {sql,args};
  }
  return {lookup,guard};
})();
