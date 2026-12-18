import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker,{parseFolder} from '../src/worker.mjs';
const entry=(id,n,m)=>'<div class="flip-entry" id="entry-'+id+'" tabindex="0"><div class="flip-entry-thumb"><img src="https://lh3.googleusercontent.com/drive-storage/abc=s190"></div><img src="https://drive-thirdparty.googleusercontent.com/16/type/'+m+'"><div class="flip-entry-title">'+n+'</div></div>';
const a='exampleVideoId123',b='anotherVideoId213',g='documentAbc123456';
const html=entry(a,'Street-Food-10.mp4','video/mp4')+entry(b,'Street-Food-02.mp4','video/mp4')+entry(g,'Instructions.pdf','application/pdf');
test('Drive parser excludes documents, retains covers and sorts numerically',()=>{
 const l=parseFolder(html);assert.deepEqual(l.map(f=>f.id),[b,a]);assert.ok(l.every(f=>f.thumbnail.startsWith('https://lh3.googleusercontent.com/')));
 assert.throws(()=>parseFolder('<html>Sign in</html>'),/did not return/);
});
test('live catalog, Range streaming, held-out IDs, and stale recovery',async()=>{
 const original=globalThis.fetch, paths=[];let offline=false;
 globalThis.fetch=async (url,opts)=>{
  paths.push(url);
  assert.equal(opts.redirect,'manual','Cloudflare Workers require manual redirect handling here');
  if(url.startsWith('https://drive.google.com/embeddedfolderview')){
    if(offline)throw new Error('offline');
    return new Response(html);
  }
  if(url.startsWith('https://drive.usercontent.google.com/')){
    assert.equal(opts.headers.get('range'),'bytes=0-4');
    return new Response('vid12',{status:206,headers:{'content-type':'video/mp4','content-range':'bytes 0-4/5'}});
  }
  if(url.startsWith('https://lh3.googleusercontent.com/'))return new Response('cover',{headers:{'content-type':'image/jpeg'}});
  throw new Error('Unexpected request');
 };
 try {
   const req=(path, init)=>worker.fetch(new Request('https://ruvvi.example'+path,init));
   let r=await req('/api/clips?refresh=1');assert.equal(r.status,200);const data=await r.json();assert.equal(data.clips.length,2);assert.equal(data.stale,false);
   r=await req('/api/media/'+b,{headers:{Range:'bytes=0-4'}});assert.equal(r.status,206);assert.equal(await r.text(),'vid12');
   r=await req('/api/cover/'+b);assert.equal(r.status,200);
   r=await req('/api/media/'+g);assert.equal(r.status,404);
   r=await req('/api/clips',{method:'POST'});assert.equal(r.status,405);
   offline=true;r=await req('/api/clips?refresh=1');assert.equal((await r.json()).stale,true);
   assert.equal(paths.filter(u=>u.startsWith('https://drive.usercontent')).length,1);
 }finally{globalThis.fetch=original}
});
test('an alternate public folder is validated, isolated, and bound to clip media',async()=>{
 const original=globalThis.fetch, alt='alternateFolderId123', fourth='alternateClipId456', calls=[];
 globalThis.fetch=async raw=>{
  const u=new URL(raw);calls.push(u);
  if(u.hostname==='drive.google.com'&&u.searchParams.get('id')===alt){
   assert.equal(u.searchParams.get('resourcekey'),'test-key123');return new Response(entry(fourth,'Different clip.mp4','video/mp4'));
  }
  throw Error('unexpected fetch');
 };
 try{
  const rq=(path)=>worker.fetch(new Request('https://ruvvi.example'+path));
  let r=await rq('/api/clips?folder='+alt+'&resourcekey=test-key123');
  assert.equal(r.status,200);const result=await r.json();
  assert.equal(result.folder,alt);assert.deepEqual(result.clips.map(c=>c.name),['Different clip.mp4']);
  assert.match(result.clips[0].proxy,/folder=alternateFolderId123/);
  r=await rq('/api/clips?folder=https%3A%2F%2Fexample.com');assert.equal(r.status,400);
  r=await rq('/api/media/'+b+'?folder='+alt+'&resourcekey=test-key123');assert.equal(r.status,404);
  assert.equal(calls.length,1);
 }finally{globalThis.fetch=original}
});

test('rejects redirects without following them', async()=>{
 const original=globalThis.fetch; let calls=0;
 globalThis.fetch=async (raw,opts)=>{
   calls++;assert.equal(new URL(raw).hostname,'drive.google.com');
   assert.equal(opts.redirect,'manual');
   return new Response('',{status:302,headers:{Location:'https://accounts.google.com/'}});
 };
 try{
   const r=await worker.fetch(new Request('https://ruvvi.example/api/clips?folder=privateExampleId123&refresh=1'));
   assert.equal(r.status,502);
   assert.equal(calls,1);
 }finally{globalThis.fetch=original}
});
test('counts PNG, JPG, JPEG and WebP as images while leaving non-media out',()=>{
 const input=entry('existingVideoId00','Clip.MP4','video/mp4')+entry('existingImageId01','Photo.PNG','image/png')+entry('existingImageId02','Photo.jpg','image/jpeg')+entry('existingImageId03','Photo.JPEG','image/jpeg')+entry('existingImageId04','Photo.webp','image/webp')+entry('existingNotMedia05','Page.svg','image/svg+xml')+entry('existingNotMedia06','Sheet.pdf','application/pdf');
 const l=parseFolder(input);
 assert.deepEqual(l.map(f=>[f.name,f.kind]),[['Clip.MP4','video'],['Photo.JPEG','image'],['Photo.jpg','image'],['Photo.PNG','image'],['Photo.webp','image']]);
});
test('image media proxy serves the public picture and rejects non-image responses',async()=>{
 const original=globalThis.fetch, imageId='existingImageProxy123';
 let wrong=false;
 globalThis.fetch=async raw=>{
  if(raw.startsWith('https://drive.google.com'))return new Response(entry(imageId,'Photo.webp','image/webp'));
  if(raw.startsWith('https://drive.usercontent.google.com'))return new Response('bytes',{headers:{'content-type':wrong?'text/html':'image/webp'}});
  throw Error('unexpected fetch');
 };
 try{
  const url='https://ruvvi.example/api/media/'+imageId+'?folder=galleryFolderTest123';
  const good=await worker.fetch(new Request(url));assert.equal(good.status,200);assert.equal(good.headers.get('content-type'),'image/webp');
  wrong=true;assert.equal((await worker.fetch(new Request(url))).status,502);
 }finally{globalThis.fetch=original}
});
test('a touch pointer moves the fullscreen cover into the hovered tier on release',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {createContext,runInContext}=await import('node:vm');
 const src=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
 const drag=src.slice(src.indexOf('function resetViewerDrag'),src.indexOf('function showViewerRank'));
 const handlers={};const noop=()=>{};
 const ghost={style:{},classList:{add:noop},removeAttribute:noop,setAttribute:noop,remove:noop};
 const source={classList:{add:noop,remove:noop},addEventListener:(name,fn)=>handlers[name]=fn,setPointerCapture:noop,hasPointerCapture:()=>true,releasePointerCapture:noop,cloneNode:()=>ghost};
 const row={dataset:{dropTier:'A'},classList:{add:noop,remove:noop},closest:()=>row};
 const nodes={viewer:{querySelector:()=>({append:noop})},viewerRankRows:{contains:x=>x===row},viewerAdd:{focus:noop}};
 const ranked=[];
 const ctx=createContext({source,$:id=>nodes[id],document:{elementFromPoint:(x,y)=>y>=80?row:null},rank:(id,tier)=>ranked.push([id,tier]),closeViewerRank:noop});
 runInContext("let viewerDrag=null, viewerRankId='clip01';\n"+drag+'\ninstallViewerDrag(source);',ctx);
 const fire=(type,x,y)=>handlers[type]({button:0,isPrimary:true,pointerId:7,pointerType:'touch',clientX:x,clientY:y,preventDefault:noop});
 fire('pointerdown',20,20);fire('pointermove',24,24);fire('pointerup',24,24);assert.deepEqual(ranked,[]);
 fire('pointerdown',20,20);fire('pointermove',30,85);fire('pointerup',30,85);assert.deepEqual(ranked,[['clip01','A']]);
});
test('stream credits are excluded from the deck by filename and known Drive ID',()=>{
 const input=entry('1QC-qUUw4ihPDGcgxjSBlksYtinFqmB0v','Renamed.webp','image/webp')+entry('brandNewCredits12345','Ruvvi Stream Credits.jpg','image/jpeg')+entry('realFoodAsset12234','Street-Food-109.png','image/png')+entry('someValidVideo1234','Street-Food-01.mp4','video/mp4');
 assert.deepEqual(parseFolder(input).map(x=>x.name),['Street-Food-01.mp4','Street-Food-109.png']);
});

test('Vercel rewrites preserve folder, resource key and streaming Range headers',async()=>{
 const {default:vercel}=await import('../api/drive.js');
 const previous=globalThis.fetch;
 const folder='vercelFixtureFolder1';
 globalThis.fetch=async (u,opts)=>{
  const dest=new URL(u);
  if(dest.hostname==='drive.google.com'){
   assert.equal(dest.searchParams.get('id'),folder);
   assert.equal(dest.searchParams.get('resourcekey'),'fixture_key');
   return new Response(html);
  }
  if(dest.hostname==='drive.usercontent.google.com'){
   assert.equal(dest.searchParams.get('id'),a);
   assert.equal(opts.headers.get('Range'),'bytes=0-4');
   return new Response('vid12',{status:206,headers:{'Content-Type':'video/mp4','Content-Range':'bytes 0-4/100','Accept-Ranges':'bytes'}});
  }
  if(dest.hostname==='lh3.googleusercontent.com')return new Response('thumb',{headers:{'content-type':'image/jpeg'}});
  throw Error('Unexpected upstream');
 };
 try {
  const req=(path,options)=>vercel.fetch(new Request('https://app.example'+path,options));
  const query='folder='+folder+'&resourcekey=fixture_key';
  const list=await req('/api/drive?_route=clips&'+query);
  assert.equal(list.status,200);assert.equal((await list.json()).clips.length,2);
  const direct=await req('/api/clips?'+query);assert.equal(direct.status,200);
  const media=await req('/api/drive?_route=media&_id='+a+'&'+query,{headers:{Range:'bytes=0-4'}});
  assert.equal(media.status,206);assert.equal(media.headers.get('content-range'),'bytes 0-4/100');assert.equal(await media.text(),'vid12');
  const cover=await req('/api/drive?_route=cover&_id='+a+'&'+query);assert.equal(cover.headers.get('content-type'),'image/jpeg');
  const missing=await req('/api/drive?_route=media&_id=notInTheFolderABC&'+query);assert.equal(missing.status,404);
  const invalid=await req('/api/drive?_route=media&_id=invalid');assert.equal(invalid.status,404);
 }finally{globalThis.fetch=previous}
});

test('logo intro waits for a visible tab and can be replayed with reduced motion enabled', async () => {
 const {readFile}=await import('node:fs/promises');
 const {runInNewContext}=await import('node:vm');
 const code=await readFile(new URL('../src/intro.js',import.meta.url),'utf8');
 function setup({hidden=false,reduce=false}={}){
  const nodes={}; const frames=new Map(), timers=new Map(); let id=0;
  const doc=new EventTarget(); doc.hidden=hidden;
  class Node extends EventTarget {
   attrs=new Set();
   hasAttribute(name){return this.attrs.has(name)}
   setAttribute(name){this.attrs.add(name)}
   removeAttribute(name){this.attrs.delete(name)}
   showModal(){this.setAttribute('open')}
   close(){this.removeAttribute('open');this.dispatchEvent(new Event('close'))}
   focus(){doc.activeElement=this}
  }
  for(const n of ['ruvviIntro','introStage','skipIntro','replayIntro','title']) nodes[n]=new Node();
  nodes.introStage.classList=new Set();
  nodes.introStage.classList.remove=nodes.introStage.classList.delete.bind(nodes.introStage.classList);
  doc.getElementById=n=>nodes[n];doc.querySelector=()=>null;
  doc.body=new Node();doc.activeElement=doc.body;
  runInNewContext(code,{document:doc,Event,window:{
   matchMedia:()=>({matches:reduce}),
   requestAnimationFrame(cb){frames.set(++id,cb);return id},
   cancelAnimationFrame(n){frames.delete(n)},
   setTimeout(cb){timers.set(++id,cb);return id},
   clearTimeout(n){timers.delete(n)}
  }});
  return {nodes,doc,timers,tick(){const queued=[...frames.values()];frames.clear();queued.forEach(cb=>cb())}};
 }
 const bg=setup({hidden:true});
 assert.equal(bg.nodes.ruvviIntro.hasAttribute('open'),false);
 bg.doc.hidden=false;bg.doc.dispatchEvent(new Event('visibilitychange'));
 assert.equal(bg.nodes.ruvviIntro.hasAttribute('open'),true);
 bg.tick();assert.equal(bg.nodes.introStage.classList.has('playing'),false);
 bg.tick();assert.equal(bg.nodes.introStage.classList.has('playing'),true);
 bg.doc.hidden=true;bg.doc.dispatchEvent(new Event('visibilitychange'));
 assert.equal(bg.timers.size,0);
 bg.doc.hidden=false;bg.doc.dispatchEvent(new Event('visibilitychange'));
 bg.tick();bg.tick();assert.equal(bg.nodes.introStage.classList.has('playing'),true);
 bg.nodes.skipIntro.dispatchEvent(new Event('click'));
 assert.equal(bg.nodes.ruvviIntro.hasAttribute('open'),false);
 assert.equal(bg.doc.activeElement,bg.nodes.title);
 const rm=setup({reduce:true});
 assert.equal(rm.nodes.ruvviIntro.hasAttribute('open'),false);
 assert.equal(rm.nodes.replayIntro.hidden,false);
 rm.nodes.replayIntro.focus();
 rm.nodes.replayIntro.dispatchEvent(new Event('click'));
 rm.tick();rm.tick();assert.equal(rm.nodes.introStage.classList.has('playing'),true);
 for(const finish of rm.timers.values()) finish();
 assert.equal(rm.nodes.ruvviIntro.hasAttribute('open'),false);
 assert.equal(rm.doc.activeElement,rm.nodes.replayIntro);
});
