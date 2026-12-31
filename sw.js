/* 離線與更新：檔案以加密形式保存，用到時才在手機裡解開 */
importScripts('inflate.js');
const BASE=new URL('./',self.location).href,BC='enre-b1';
const db=()=>new Promise((ok,no)=>{const r=indexedDB.open('enre-sync',1);r.onupgradeneeded=()=>r.result.createObjectStore('k');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const get=async k=>{const d=await db();return new Promise((ok,no)=>{const r=d.transaction('k').objectStore('k').get(k);r.onsuccess=()=>{d.close();ok(r.result)};r.onerror=()=>no(r.error)})};
const set=async(k,v)=>{const d=await db();return new Promise((ok,no)=>{const t=d.transaction('k','readwrite');v===undefined?t.objectStore('k').delete(k):t.objectStore('k').put(v,k);t.oncomplete=()=>{d.close();ok()};t.onerror=()=>no(t.error)})};
let KEY=null,CUR=null,NEW=null;
const key=async()=>KEY||(KEY=await get('key'));
const cur=async()=>CUR||(CUR=await get('cur'));
const pend=async()=>NEW||(NEW=await get('new'));
const J=(o,s)=>new Response(JSON.stringify(o),{status:s||200,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
async function dec(b,k){const u=new Uint8Array(b),p=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:u.subarray(0,12)},k||await key(),u.subarray(12)));return p[0]===1?fflate.gunzipSync(p.subarray(1)):p.subarray(1)}
async function blob(h,opt){const c=await caches.open(BC),u=BASE+'b/'+h;let r=await c.match(u);if(r)return r;if(opt==='local')return null;
 r=await fetch(u,{cache:'no-store'});if(!r.ok)throw new Error('net '+r.status);const a=await r.arrayBuffer();
 const d=new Uint8Array(await crypto.subtle.digest('SHA-256',a));let x='';for(let i=0;i<16;i++)x+=d[i].toString(16).padStart(2,'0');if(x!==h)throw new Error('sum');
 r=new Response(a,{headers:{'Content-Type':'application/octet-stream'}});if(opt!=='once')try{await c.put(u,r.clone())}catch(e){if(opt==='must')throw new Error('full')}return r}
const MT={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',ogg:'audio/ogg',png:'image/png',pdf:'application/pdf',epub:'application/epub+zip'};
async function file(n){const m=await cur();if(!m||!m.f[n])return new Response('',{status:404});const b=await(await blob(m.f[n][0],n.startsWith('book/')?'once':'')).arrayBuffer();const h={'Content-Type':MT[n.split('.').pop()]||'application/octet-stream','Cache-Control':'no-store'};return new Response(await dec(b),{headers:h})}
const vj=async()=>{const r=await fetch(BASE+'v.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)throw new Error('net');return r.json()};
async function have(){const c=await caches.open(BC);return new Set((await c.keys()).map(r=>r.url.split('/').pop()))}
async function commit(){const n=await pend();if(!n)return false;const H=await have();for(const f of await needs(n,H))if(!H.has(n.f[f][0]))return false;
 await set('cur',n);await set('new',undefined);CUR=n;NEW=null;const K=new Set(Object.values(n.f).map(x=>x[0])),c=await caches.open(BC);for(const h of H)if(!K.has(h))await c.delete(BASE+'b/'+h);return true}
/* 要下載的：介面和課文，加上手機裡已經存過、這次有改的音檔和插圖 */
async function needs(n,H){const o=await cur();return Object.keys(n.f).filter(f=>n.core.includes(f)||(o&&o.f[f]&&o.f[f][0]!==n.f[f][0]&&H.has(o.f[f][0])))}
async function api(p,q,req){
 if(p==='key'){const v=await vj(),pw=(req.headers.get('x-p')||'').toLowerCase().replace(/[^a-z0-9]/g,'');const b=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);
  const k=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:new Uint8Array(v.s.match(/../g).map(x=>parseInt(x,16))),iterations:v.n},b,{name:'AES-GCM',length:256},false,['decrypt']);
  const m=await(await blob(v.m,'once')).arrayBuffer();try{NEW=JSON.parse(new TextDecoder().decode(await dec(m,k)))}catch(e){return J({ok:0,bad:1})}KEY=k;await set('key',k);await set('new',NEW);return J({ok:1})}
 if(p==='state')return J({key:!!await key(),cur:!!await cur()});
 if(p==='list'){const m=await cur();if(!m)return J({},409);const H=await have();return J({v:m.v,d:m.d,t:m.t,web:1,f:Object.entries(m.f).map(([n,x])=>[n,x[1],H.has(x[0])?1:0])})}
 if(p==='get'){const m=await cur(),x=m&&m.f[q.get('f')];if(!x)return J({},404);await blob(x[0],'must');return J({ok:1})}
 if(p==='check'){const v=await vj(),m=await cur();let n=await pend();if(m&&m.v>=v.v){if(n)await set('new',undefined);NEW=null;return J({cur:m.v})}
  if(!n||n.v!==v.v){n=JSON.parse(new TextDecoder().decode(await dec(await(await blob(v.m,'once')).arrayBuffer())));NEW=n;await set('new',n)}
  const H=await have();return J({cur:m?m.v:0,nv:n.v,d:n.d,t:n.t,need:(await needs(n,H)).map(f=>[f,n.f[f][1],H.has(n.f[f][0])?1:0])})}
 if(p==='pget'){const m=await pend(),x=m&&m.f[q.get('f')];if(!x)return J({},404);await blob(x[0],'must');return J({ok:1})}
 if(p==='commit')return J({ok:await commit()?1:0});
 if(p==='del'){const m=await cur(),c=await caches.open(BC);let k=0;for(const n in m.f)if(!m.core.includes(n)&&await c.delete(BASE+'b/'+m.f[n][0]))k++;return J({ok:1,n:k})}
 if(p==='bye'){KEY=CUR=NEW=null;for(const k of['key','cur','new'])await set(k,undefined);await caches.delete(BC);return J({ok:1})}
 return J({},404)}
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open('enre-shell');await Promise.all(['','index.html','inflate.js','icon.png'].map(async f=>{const r=await fetch(BASE+f,{cache:'no-store'});if(!r.ok)throw 0;await c.put(BASE+f,r)}));await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(!u.href.startsWith(BASE)||e.request.method!=='GET')return;const p=decodeURIComponent(u.pathname.slice(new URL(BASE).pathname.length));
 if(p.startsWith('app/__s/'))return e.respondWith(api(p.slice(8),u.searchParams,e.request).catch(x=>J({err:String(x&&x.message||x)},503)));
 if(p==='app'||p==='app/'||p==='app/index.html')return e.respondWith((async()=>{try{await commit().catch(()=>{});if(await key()&&await cur())return await file('index.html')}catch(x){}return Response.redirect(BASE,302)})());
 if(p.startsWith('app/'))return e.respondWith(file(p.slice(4)).catch(()=>new Response('',{status:503})));
 if(p===''||p==='index.html'||p==='icon.png'||p==='inflate.js')return e.respondWith(fetch(e.request).then(r=>{if(r.ok){const q=r.clone();e.waitUntil(caches.open('enre-shell').then(c=>c.put(BASE+p,q)))}return r}).catch(async()=>await(await caches.open('enre-shell')).match(BASE+p)||Response.error()))});
