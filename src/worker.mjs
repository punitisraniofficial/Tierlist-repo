export const folderId = '1gL8qC3_CY-E1TUzQhRLumZstka0_H2Kr';
const validKey = /^[A-Za-z0-9_-]{1,128}$/;
const driveBase = 'https://drive.usercontent.google.com/download';
const validId = /^[A-Za-z0-9_-]{10,128}$/;
const creditsId='1QC-qUUw4ihPDGcgxjSBlksYtinFqmB0v';
const creditName=/(?:^|[ ._-])credits?(?=[ ._-])/i;
const decode = (s) => s.replace(/&(?:amp|lt|gt|quot|#39|#x27|nbsp);/g,e=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'",'&#x27;':"'",'&nbsp;':' '})[e]).trim();
const natural = new Intl.Collator('en',{numeric:true});
const cache=new Map(), pending=new Map();

export function parseFolder(html) {
  const clips = new Map();
  for (const item of html.split(/<div class="flip-entry" id="entry-/).slice(1)) {
    const id = item.match(/^([A-Za-z0-9_-]{10,128})"/)?.[1];
    const name = decode(item.match(/<div class="flip-entry-title">([^<]+)<\/div>/)?.[1] || '');
    const provided = item.match(/drive-thirdparty\.googleusercontent\.com\/16\/type\/((?:video|image)\/[a-z0-9.+-]+)/i)?.[1]?.toLowerCase()||'';
    const ext = name.match(/\.([^.]+)$/)?.[1]?.toLowerCase();
    const imageTypes={webp:'image/webp',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg'};
    const videoTypes={mp4:'video/mp4',m4v:'video/mp4',webm:'video/webm',mov:'video/quicktime',ogv:'video/ogg',ogg:'video/ogg'};
    const mime=imageTypes[ext]||videoTypes[ext]||(provided.startsWith('video/')||Object.values(imageTypes).includes(provided)?provided:'');
    if (!id || !name || !mime || (mime.startsWith('image/')&&(id===creditsId||creditName.test(name)))) continue;
    const thumb = item.match(/<div class="flip-entry-thumb">\s*<img src="([^"]+)"/)?.[1];
    const safeThumb = thumb && /^https:\/\/lh[0-9]+\.googleusercontent\.com\/drive-storage\/[A-Za-z0-9_=-]+$/.test(decode(thumb)) ? decode(thumb) : null;
    clips.set(id,{id,name,mime,kind:mime.startsWith('image/')?'image':'video',thumbnail:safeThumb});
  }
  if (!clips.size && !/class="flip-entries"|id="folderName"/.test(html)) throw Error('Drive did not return a readable public folder.');
  return [...clips.values()].sort((a,b)=>natural.compare(a.name,b.name));
}

function folderArgs(params){
  const folder=params.get('folder')||folderId, resourceKey=params.get('resourcekey')||'';
  if(!validId.test(folder)||(resourceKey&&!validKey.test(resourceKey))) return null;
  return {folder,resourceKey};
}
async function catalog({folder,resourceKey},force=false){
  const k=folder+':'+resourceKey, saved=cache.get(k);
  if(saved&&!force&&Date.now()-saved.at<45000)return saved;
  if(pending.has(k))return pending.get(k);
  const run=(async()=>{
    try{
      const target=new URL('https://drive.google.com/embeddedfolderview');
      target.searchParams.set('id',folder);
      if(resourceKey)target.searchParams.set('resourcekey',resourceKey);
      const res=await fetch(target.href,{redirect:'manual',signal:AbortSignal.timeout(11000),headers:{Accept:'text/html'}});
      if(!res.ok)throw Error('Drive returned HTTP '+res.status);
      const result={clips:parseFolder(await res.text()),at:Date.now()};
      cache.delete(k);cache.set(k,result);
      if(cache.size>16)cache.delete(cache.keys().next().value);
      return result;
    }catch(e){
      if(saved)return {...saved,stale:true};
      throw e;
    }
  })();
  pending.set(k,run);
  try{return await run;}finally{pending.delete(k)}
}

function asset(path){
  const a=ASSETS[path];
  if(!a) return null;
  const data=Uint8Array.from(atob(a[1]),x=>x.charCodeAt(0));
  return new Response(data,{headers:{'Content-Type':a[0],'Cache-Control':path==='/index.html'?'no-store':'public, max-age=300'}});
}
function json(o,status=200){return Response.json(o,{status,headers:{'Cache-Control':'no-store'}})}
function mediaURL(id){const u=new URL(driveBase);u.searchParams.set('id',id);u.searchParams.set('export','download');return u.href}
export async function handleDrive(request) {
  try {
   if(!['GET','HEAD'].includes(request.method))return json({error:'Method not allowed'},405);
   const url=new URL(request.url);
   if(url.pathname==='/api/clips'){
     try{
      const args=folderArgs(url.searchParams);
      if(!args)return json({error:'Enter a valid public Google Drive folder link.'},400);
      const c=await catalog(args,url.searchParams.has('refresh'));
      const group='?folder='+encodeURIComponent(args.folder)+(args.resourceKey?'&resourcekey='+encodeURIComponent(args.resourceKey):'');
      return json({folder:args.folder,updatedAt:c.at,stale:!!c.stale,clips:c.clips.map(({id,name,mime,kind,thumbnail})=>({id,name,mime,kind,cover:thumbnail?'/api/cover/'+id+group:null,proxy:'/api/media/'+id+group,media:mediaURL(id),view:'https://drive.google.com/file/d/'+id+'/view'}))});
     }catch(e){return json({error:'Could not load this folder. Make sure anyone with the link can view it. '+e.message},502)}
   }
   const route=url.pathname.match(/^\/api\/(cover|media)\/([A-Za-z0-9_-]+)$/);
   if(route && validId.test(route[2])){
    const args=folderArgs(url.searchParams);
    if(!args)return json({error:'Invalid Drive folder'},400);
    const mode=route[1], id=route[2], c=await catalog(args), clip=c.clips.find(f=>f.id===id);
    if(!clip || (mode==='cover'&&!clip.thumbnail))return json({error:'Clip not found'},404);
    const h=new Headers();
    const range=request.headers.get('range');
    if(mode==='media'&&range){if(!/^bytes=(\d+-\d*|-\d+)$/.test(range))return json({error:'Invalid range'},416);h.set('Range',range)}
    const r=await fetch(mode==='media'?mediaURL(id):clip.thumbnail,{method:request.method,headers:h,redirect:'manual',signal:AbortSignal.timeout(19000)});
    const type=r.headers.get('content-type')||'';
    const expectedImage=mode==='cover'||clip.kind==='image';
    if(!r.ok || !(expectedImage?/^image\/(?:jpeg|png|webp)(?:;|$)/i:/^video\//i).test(type))return json({error:'Public Drive media not available'},502);
    const out=new Headers({'Cache-Control':mode==='cover'?'public, max-age=900':'private, max-age=60','X-Content-Type-Options':'nosniff'});
    for(const k of ['content-type','content-length','content-range','accept-ranges'])if(r.headers.has(k))out.set(k,r.headers.get(k));
    return new Response(r.body,{status:r.status,headers:out});
   }
   return json({error:'Not found'},404);
  }catch(_){return json({error:'Drive or the network did not respond. Refresh to try again.'},502)}
}

export default {
 fetch(request) {
  const path=new URL(request.url).pathname;
  if(path.startsWith('/api/'))return handleDrive(request);
  if(!['GET','HEAD'].includes(request.method))return json({error:'Method not allowed'},405);
  return asset(path==='/'?'/index.html':path)||json({error:'Not found'},404);
 }
};
