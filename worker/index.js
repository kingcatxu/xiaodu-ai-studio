import { CloudDB } from './db.js';
import { CloudAPI } from './api.js';

// ChatGPT Sites enforces owner-private access before this Worker.
// CloudEmbedded is compiled from authored UI and unmodified original media.
export default {
  async fetch(request, env, ctx) {
    try {
      const url = new URL(request.url);
      let path;
      try { path = decodeURIComponent(url.pathname); } catch { return new Response('Invalid path', {status:400}); }
      if (path === '/index.html') path = '/';
      if(env.XIAODU_USER?.role==='user'&&path.startsWith('/media/seed/')&&!CloudDB.companyMediaPaths.has(path))
        return new Response('Not found',{status:404});
      const entry = CloudEmbedded[path];
      if (entry && ['GET','HEAD'].includes(request.method)) {
        const headers = new Headers({
          'Content-Type':entry.type,
          'X-Content-Type-Options':'nosniff',
          'Referrer-Policy':'same-origin',
          'Cache-Control':path.startsWith('/media/')?'private, max-age=86400':'no-store',
          'Accept-Ranges':'bytes'
        });
        if (path === '/') headers.set('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; font-src 'self' data:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'");
        let start=0,end=entry.size-1,status=200;
        const range=request.headers.get('range');
        if(range){
          const match=/^bytes=(\d*)-(\d*)$/.exec(range);
          if(!match||(!match[1]&&!match[2]))return new Response(null,{status:416,headers:{'Content-Range':`bytes */${entry.size}`}});
          if(!match[1]){start=Math.max(0,entry.size-Number(match[2]));}else{start=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]));}
          if(start>end||start>=entry.size||!Number.isSafeInteger(start)||!Number.isSafeInteger(end))return new Response(null,{status:416,headers:{'Content-Range':`bytes */${entry.size}`}});
          status=206;headers.set('Content-Range',`bytes ${start}-${end}/${entry.size}`);
        }
        headers.set('Content-Length',String(end-start+1));
        if(request.method==='HEAD')return new Response(null,{status,headers});
        const raw=atob(entry.b64),bytes=new Uint8Array(raw.length);
        for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
        return new Response(status===206?bytes.subarray(start,end+1):bytes,{status,headers});
      }
      if (path === '/favicon.ico') return new Response(null,{status:204});
      // Seed reference bytes remain server-side and can be sent only to the
      // explicitly configured media provider by an authorized generation job.
      const response = await CloudAPI.handle(request,{...env,__seedMedia:CloudEmbedded},ctx);
      if(response)return response;
      return new Response(JSON.stringify({detail:'页面或接口不存在。'}),{status:404,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
    } catch(error) {
      const status=Number.isInteger(error.status)?error.status:500;
      if(status>=500)console.error('xiaodu-request-error',error.name||'Error');
      const detail={detail:status===500?'服务暂时出错，请刷新后重试。':error.message};
      for(const key of ['provider_status','provider_code','request_id','response_content_type','error_name'])if(error[key]!=null)detail[key]=String(error[key]).slice(0,300);
      return new Response(JSON.stringify(detail),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
    }
  }
};
