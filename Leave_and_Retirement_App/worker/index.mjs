import { validate } from './engine.mjs';
import { assets } from './assets.mjs';
const json=(x,status=200,extra={})=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store',...extra}});
export default {async fetch(request,env){
 try {
  const url=new URL(request.url),id=request.headers.get('oai-authenticated-user-id');
  if(!id)return new Response('Sign in to open your private leave planner.',{status:401});
  if(url.pathname==='/api/state'){
   if(!env.BUCKET)return json({error:'Shared storage is unavailable. Your changes have not been saved.'},503);
   const key='planner/'+encodeURIComponent(id)+'.json';
   if(request.method==='GET'){const obj=await env.BUCKET.get(key);return obj?json({state:JSON.parse(await obj.text()),etag:obj.etag}):json({state:null,etag:null})}
   if(request.method==='PUT'){
    if(request.headers.get('origin')!==url.origin)return json({error:'Origin rejected'},403);
    if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'JSON required'},415);
    const raw=await request.text();if(raw.length>120000)return json({error:'File is too large'},413);
    const {state,etag}=JSON.parse(raw);if(!validate(state))return json({error:'Invalid values. Review dates, balances and work schedule.'},400);
    const saved={...state,history:Array.isArray(state.history)?state.history.slice(-30):[],updatedAt:new Date().toISOString()};
    const obj=await env.BUCKET.put(key,JSON.stringify(saved),{onlyIf:etag?{etagMatches:etag}:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json'}});
    if(!obj)return json({error:'Another device saved changes. Export this draft, then reload the latest saved record before editing.'},409);
    return json({etag:obj.etag,updatedAt:saved.updatedAt});
   }
   return json({error:'Method not allowed'},405);
  }
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
  const path=url.pathname==='/'?'/index.html':url.pathname;const asset=assets[path];if(!asset)return new Response('Not found',{status:404});
  return new Response(request.method==='HEAD'?null:asset.body,{headers:{'Content-Type':asset.type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'"}});
 } catch(err){return json({error:'Unable to complete the request. No successful save was confirmed.'},500)}
}};
