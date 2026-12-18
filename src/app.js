const $=id=>document.getElementById(id);
const defs=[['S','Must try','#f2aabd'],['A','Looks great','#f6c0cc'],['B','Worth a bite','#f9d3c3'],['C','Maybe','#fae4ba'],['D','Not for me','#fae9ce'],['F','Absolutely not','#e6cedf'],['U','Unranked','#ebdce8']];
const key='ruvvi-tierlist-stream:v1';
const defaultDrive=$('driveFolder').value;
const folderMemory='ruvvi-tierlist-stream:drive-folder';
let activeDrive=defaultDrive;
const empty=()=>({cards:[],liked:[],drawn:{drive:[],local:[]},options:{autoplay:false,skipRanked:true}});
function stored(){
  try{
    const v=JSON.parse(localStorage.getItem(key)||'null');
    if(!v)return empty();
    return {...empty(),cards:Array.isArray(v.cards)?v.cards.filter(x=>defs.some(d=>d[0]===x.tier)&&typeof x.id==='string').slice(0,250):[],liked:Array.isArray(v.liked)?v.liked:[],drawn:{drive:Array.isArray(v.drawn?.drive)?v.drawn.drive:[],local:Array.isArray(v.drawn?.local)?v.drawn.local:[]},options:{...empty().options,...v.options}};
  }catch{return empty()}
}
let state=stored(), mode='drive', clips=[], driveClips=[], current=null, video=null, picture=null, epoch=0, loading=false, ready=false, captureBusy=false, localClips=[], rankId=null, hintTimer=null, dragId=null, storageOK=true;
let viewerTimer=null,viewerRankId=null,viewerDrag=null,nativeActive=false,galleryFilter='all',galleryPage=0,creditsOpen=false,suspendedEmbed=null;
const perPage=24;
const pageMotion=matchMedia('(prefers-reduced-motion: no-preference)');
const isImage=c=>c?.kind==='image'||c?.mime?.startsWith('image/');
const isCreditsFile=name=>/(?:^|[ ._-])credits?(?=[ ._-])/i.test(name)&&/\.(png|jpe?g|webp)$/i.test(name);
function say(msg){
  window.clearTimeout(hintTimer);$('toast').textContent=msg;hintTimer=window.setTimeout(()=>$('toast').textContent='',3400)
}
function save(announce=false){
  try{localStorage.setItem(key,JSON.stringify(state));storageOK=true;if(announce)say('Saved in this browser.');return true}
  catch{storageOK=false;say('Browser storage is full or disabled. Export a PNG now to keep your list.');return false}
}
function title(c){return c.name.replace(/\.[^.]+$/,'')}
function node(tag,text,klass){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(klass)el.className=klass;return el}
function setStatus(text,tone=''){const a=$('syncStatus');a.lastElementChild.textContent=text;a.dataset.tone=tone}
function safeCover(c){return typeof c.cover==='string'&&/^data:image\/(jpeg|png|webp);base64,/.test(c.cover)?c.cover:''}
function renderBoard(){
  const root=$('tiers');root.replaceChildren();
  const n=state.cards.filter(c=>c.tier!=='U').length;
  $('rankCount').textContent=n+' ranked'+(state.cards.length>n?' • '+(state.cards.length-n)+' unranked':'');
  for(const [code,name,color] of defs){
    const row=node('div',undefined,'tier-row');row.dataset.tier=code;row.style.setProperty('--tier',color);
    const label=node('div',undefined,'tier-label');label.append(node('span',code==='U'?'·':code,'tier-letter'),node('span',name,'tier-name'));
    const cards=node('div',undefined,'tier-cards');cards.setAttribute('aria-label',code==='U'?'Unranked clips':'Tier '+code+' – '+name);
    const entries=state.cards.filter(c=>c.tier===code);
    if(!entries.length) cards.append(node('span',code==='U'?'New covers land here':'Drop a cover here','tier-empty'));
    for(const c of entries){
      const el=node('button',undefined,'tier-card');el.type='button';el.draggable=true;el.dataset.clip=c.id;
      el.title='Rank '+title(c);el.setAttribute('aria-label','Rank '+title(c));
      if(safeCover(c)){const img=node('img');img.alt='';img.src=c.cover;img.draggable=false;el.append(img)}
      el.append(node('span',title(c)));
      el.addEventListener('click',()=>rankDialog(c.id));
      el.addEventListener('dragstart',e=>{dragId=c.id;e.dataTransfer.setData('text/plain',c.id);e.dataTransfer.effectAllowed='move'});
      el.addEventListener('dragend',()=>{dragId=null;root.querySelectorAll('.over').forEach(x=>x.classList.remove('over'))});
      cards.append(el);
    }
    row.addEventListener('dragover',e=>{if(dragId){e.preventDefault();row.classList.add('over')}});
    row.addEventListener('dragleave',e=>{if(!row.contains(e.relatedTarget))row.classList.remove('over')});
    row.addEventListener('drop',e=>{if(!dragId)return;e.preventDefault();const id=dragId;dragId=null;rank(id,code)});
    row.append(label,cards);root.append(row);
  }
  $('export').disabled=!state.cards.length;
  $('clear').disabled=!state.cards.length;
}
function rank(id,tier){
 const c=state.cards.find(x=>x.id===id);if(!c)return;
 c.tier=tier;renderBoard();syncDeck();save();say(tier==='U'?'Moved to Unranked':title(c)+' ranked '+tier+'.');
}
function rankDialog(id){
 const c=state.cards.find(x=>x.id===id);if(!c)return;rankId=id;
 $('rankName').textContent=title(c);
 const a=$('rankButtons');a.replaceChildren();
 for(const [value,name,color] of defs){
  const b=node('button',value==='U'?'Unranked':value,'btn line');b.type='button';b.style.background=color;b.title=name;b.setAttribute('aria-label',value==='U'?'Unranked':'Tier '+value+', '+name);
  b.addEventListener('click',()=>{const rid=rankId;$('rankDialog').close();rank(rid,value)});a.append(b);
 }
 $('rankDialog').showModal();
}
function ranked(id){return state.cards.some(c=>c.id===id&&c.tier!=='U')}
function renderGallery(){
 const query=$('gallerySearch').value.trim().toLocaleLowerCase();
 const list=clips.filter(c=>(galleryFilter==='all'||(isImage(c)?'image':'video')===galleryFilter)&&(!query||c.name.toLocaleLowerCase().includes(query)));
 const max=Math.max(0,Math.ceil(list.length/perPage)-1);
 galleryPage=Math.min(galleryPage,max);
 const first=galleryPage*perPage, page=list.slice(first,first+perPage), root=$('galleryGrid');
 const vids=clips.filter(c=>!isImage(c)).length;
 $('galleryCount').textContent=vids+' videos · '+(clips.length-vids)+' images';
 $('galleryPageStatus').textContent=list.length?(first+1)+'–'+(first+page.length)+' of '+list.length:'';
 $('galleryPrev').disabled=galleryPage===0;$('galleryNext').disabled=galleryPage>=max;
 root.replaceChildren();
 if(pageMotion.matches && typeof root.animate==='function' && root.closest('.page-revealed')) {
  root.getAnimations().forEach(animation=>animation.cancel());
  root.animate([{opacity:.65},{opacity:1}],{duration:200,easing:'ease-out'});
 }
 if(!page.length){root.append(node('p',loading?'Loading media…':clips.length?'No media match your search.':'Fetch a public Drive folder to see its media here.','helper'));return}
 for(const c of page){
  const kind=isImage(c)?'Image':'Video', b=node('button',undefined,'gallery-card');
  b.type='button';b.title=c.name;b.setAttribute('aria-label','Open '+c.name+' in Bunny viewer');
  const cover=node('span',kind,'gallery-cover');
  const src=c.cover||(isImage(c)&&c.local?c.media:null)||(isImage(c)?c.proxy:null);
  if(src){const i=node('img');i.alt='';i.loading='lazy';i.src=src;i.addEventListener('error',()=>i.remove(),{once:true});cover.append(i)}
  cover.append(node('span',kind,'gallery-kind'));b.append(cover,node('span',title(c),'gallery-title'));
  b.addEventListener('click',()=>{recordDraw(c);show(c);openViewer()});
  root.append(b);
 }
}
function recordDraw(c){if(!state.drawn[mode].includes(c.id)){state.drawn[mode].push(c.id);save()}}
function candidates(){const seen=new Set(state.drawn[mode]);return clips.filter(c=>!seen.has(c.id)&&(!state.options.skipRanked||!ranked(c.id)))}
function syncDeck(){
 const left=candidates().length;const valid=new Set(clips.map(c=>c.id));const seen=state.drawn[mode].filter(id=>valid.has(id)).length;
 $('total').textContent=clips.length;$('seen').textContent=seen;$('likes').textContent=state.liked.length;
 $('draw').disabled=loading||captureBusy||!left;$('reshuffle').disabled=!seen;$('refresh').disabled=loading;$('defaultDrive').disabled=loading||$('driveFolder').value.trim()===defaultDrive;
 $('draw').textContent=left||!clips.length?'Draw random clip':'No clips left';
 $('deckState').textContent=loading?'Checking for media in the Drive folder…':clips.length?(mode==='local'?'Local files • ':'Drive media • ')+left+' available to draw.':(ready?'There are no supported media files in this folder.':'Drive is unavailable. Refresh or open local media.');
 if(current){
  const liked=state.liked.includes(current.id);$('like').textContent=liked?'♥ Liked':'♡ Like';$('like').setAttribute('aria-pressed',liked);
 }
 $('like').disabled=!current;$('add').disabled=!current||captureBusy;$('fullscreen').disabled=false;syncViewer();
}
function parseFolderLink(raw){
  try{
    const u=new URL(raw.trim());
    if(u.protocol!=='https:'||u.hostname!=='drive.google.com'||u.username||u.password||u.port)return null;
    const id=u.pathname.match(/^\/drive(?:\/u\/\d+)?\/folders\/([A-Za-z0-9_-]{10,128})\/?$/)?.[1]||(u.pathname==='/open'?u.searchParams.get('id'):null);
    const key=u.searchParams.get('resourcekey')||'';
    if(!id||!/^[A-Za-z0-9_-]{10,128}$/.test(id)||(key&&!/^[A-Za-z0-9_-]{1,128}$/.test(key)))return null;
    return {id,key,url:'https://drive.google.com/drive/folders/'+id+(key?'?resourcekey='+key:'')};
  }catch{return null}
}
async function refresh(explicit=false,raw=$('driveFolder').value){
 if(loading)return;
 const selection=parseFolderLink(raw);
 if(!selection){say('Paste a public Google Drive folder link, not a video link.');return}
 loading=true;syncDeck();setStatus('Checking Drive…');
 try{
  const p=new URLSearchParams({folder:selection.id});if(selection.key)p.set('resourcekey',selection.key);if(explicit)p.set('refresh','1');
  const res=await fetch('/api/clips?'+p,{cache:'no-store'});
  const o=await res.json();if(!res.ok||!Array.isArray(o.clips))throw Error(o.error||'Could not read Drive.');
  if(mode!=='drive'||selection.url!==activeDrive){
   ++epoch;halt();current=null;$('clipHeading').textContent='Ready to draw?';$('openDrive').hidden=true;$('clipSource').textContent='Google Drive';
   const ph=node('div',undefined,'placeholder');ph.append(node('strong','Drive deck ready.'),node('span','Draw a clip to start.'));$('player').append(ph);$('playerMessage').textContent='';
  }
  activeDrive=selection.url;$('driveFolder').value=activeDrive;$('folderLink').href=activeDrive;
  try{localStorage.setItem(folderMemory,activeDrive)}catch{}
  galleryPage=0;
  driveClips=o.clips.filter(c=>!isImage(c)||!isCreditsFile(c.name));clips=driveClips;mode='drive';ready=true;
  setStatus(o.stale?'Last Drive list · refresh failed':'Drive synced · '+clips.length+' media files',o.stale?'error':'ok');
  if(explicit&&!o.stale)say('Loaded '+clips.length+' media files from Drive.');
 }catch(e){
  setStatus(mode==='local'?'Local deck · Drive fetch failed':driveClips.length?'Drive fetch failed · last deck kept':'Drive unavailable','error');
  if(explicit)say(e.message);
 }finally{loading=false;syncDeck();renderGallery()}
}

function halt(){
 if(video){video.pause();video.removeAttribute('src');video.load();}video=null;picture=null;
 $('player').replaceChildren();
}
function show(c){
 current=c;const gen=++epoch;halt();$('clipHeading').textContent=title(c);
 $('clipSource').textContent=c.local?'Local file':'Google Drive';
 const link=$('openDrive');link.hidden=!c.view;if(c.view)link.href=c.view;else link.removeAttribute('href');
 $('playerMessage').textContent=isImage(c)?'Loading image…':'Loading video…';$('add').textContent='Add to tier list';
 if(isImage(c)){showPicture(c,gen);syncDeck();return}
 let step=0;const v=node('video');video=v;v.controls=true;v.setAttribute('controlslist','nofullscreen');v.playsInline=true;v.preload='auto';v.volume=.7;
 if(!c.local)v.crossOrigin='anonymous';
 v.setAttribute('aria-label',title(c));$('player').append(v);
 v.addEventListener('loadeddata',()=>{
  if(epoch!==gen||video!==v)return;
  v.classList.add('media-enter');
  $('playerMessage').textContent='Pause on a frame you like, then add the clip to the tier list.';
  if(state.options.autoplay&&!creditsOpen)v.play().catch(()=>{$('playerMessage').textContent='Press play to start the clip.'});
 },{once:true});
 v.addEventListener('error',()=>{
  if(epoch!==gen||video!==v)return;
  if(!c.local && step++===0){v.src=c.proxy||('/api/media/'+encodeURIComponent(c.id));return}
  if(c.view){
   halt();const frame=node('iframe');frame.title=title(c)+' · Drive preview';frame.src='https://drive.google.com/file/d/'+encodeURIComponent(c.id)+'/preview';frame.allow='autoplay; fullscreen';frame.allowFullscreen=true;frame.addEventListener('load',()=>frame.classList.add('media-enter'),{once:true});$('player').append(frame);
   $('playerMessage').textContent='Using Drive Preview. Add to tier list uses a Drive cover if available.';
  }else{
   $('playerMessage').textContent='This video could not play. Try another MP4 or an H.264-encoded copy.';
  }
 });
 for(const type of ['play','pause','ended','loadedmetadata'])v.addEventListener(type,()=>{if(video===v)syncViewer()});
 v.src=c.media;syncDeck();
}
function draw(){
 if(creditsOpen)return;
 const set=candidates();if(!set.length||captureBusy)return;
 const c=set[Math.floor(Math.random()*set.length)];recordDraw(c);closeViewerRank();show(c);
}
function showPicture(c,gen){
 const i=node('img',undefined,'media-image');picture=i;i.alt=title(c);if(!c.local)i.crossOrigin='anonymous';
 const sources=[c.media,c.proxy,c.cover].filter(Boolean);let pos=0;
 i.addEventListener('load',()=>{
  if(epoch===gen&&picture===i){i.classList.add('media-enter');$('playerMessage').textContent='Use Add to tier list to save this image as a cover.';}
 });
 i.addEventListener('error',()=>{
  if(epoch!==gen||picture!==i)return;
  if(++pos<sources.length){i.src=sources[pos];return}
  $('playerMessage').textContent='This image could not be loaded. Open it in Drive or try another file.';
  i.remove();
 });
 $('player').append(i);i.src=sources[0];
}
function syncViewer(){
 const v=$('viewer');if(!v)return;
 $('viewerCredits').disabled=captureBusy;$('viewerTitle').textContent=creditsOpen?'Stream credits':current?title(current):'Media viewer';
 $('viewerMedia').hidden=creditsOpen;$('viewerControls').hidden=creditsOpen;
 $('viewerCredits').textContent=creditsOpen?'Back to media':'Reveal credits';$('viewerCredits').setAttribute('aria-expanded',creditsOpen);
 const busy=captureBusy||!current;
 $('viewerAdd').disabled=busy;$('viewerAdd').textContent=captureBusy?'Capturing…':'Add to tier list';
 $('viewerDraw').disabled=loading||captureBusy||!candidates().length;
 $('viewerLike').disabled=!current;
 const liked=!!current&&state.liked.includes(current.id);$('viewerLike').textContent=liked?'♥ Liked':'♡ Like';$('viewerLike').setAttribute('aria-pressed',liked);
 $('viewerToggle').hidden=!video;
 const playing=!creditsOpen&&!!video&&!video.paused&&!video.ended;
 v.classList.toggle('is-playing',playing);
 $('viewerToggle').textContent=playing?'Pause':'Play';
 if(!playing) v.classList.add('show-controls');
 else if(v.open) revealViewer();
}
function revealViewer(){
 const v=$('viewer');v.classList.add('show-controls');clearTimeout(viewerTimer);
 if(v.classList.contains('is-playing'))viewerTimer=setTimeout(()=>v.classList.remove('show-controls'),2150);
}
function openViewer(){
 const v=$('viewer');if(v.open)return;
 $('viewerMedia').append($('player'));v.showModal();syncViewer();revealViewer();
 const shell=v.querySelector('.fullscreen-shell');
 if(shell.requestFullscreen) shell.requestFullscreen().then(()=>{nativeActive=document.fullscreenElement===shell}).catch(()=>{});
}
function setCredits(open){
 if(open===creditsOpen)return;
 creditsOpen=open;const pane=$('creditsSlide');
 if(open){
   closeViewerRank();if(video&&!video.paused)video.pause();
   const embed=$('viewerMedia').querySelector('iframe');
   if(embed){suspendedEmbed={element:embed,url:embed.src};embed.src='about:blank';}
   const image=$('creditsImage');
   if(!image.hasAttribute('src'))image.src='/ruvvi-stream-credits-16x9.png';
 }else if(suspendedEmbed){
   const embed=suspendedEmbed;suspendedEmbed=null;if(embed.element.isConnected)embed.element.src=embed.url;
 }
 pane.hidden=!open;syncViewer();revealViewer();
}
$('viewerCredits').addEventListener('click',()=>setCredits(!creditsOpen));
function closeViewer(){
 closeViewerRank();
 const v=$('viewer');if(v.open)v.close();
}
function closeViewerRank(){
 resetViewerDrag();viewerRankId=null;$('viewerRank').hidden=true;
}
function resetViewerDrag(){
 const d=viewerDrag;viewerDrag=null;if(!d)return;
 d.target?.classList.remove('drop-target');d.ghost?.remove();d.source.classList.remove('is-dragging');
 if(d.source.hasPointerCapture(d.pointer))d.source.releasePointerCapture(d.pointer);
}
function viewerDrop(code){
 if(!viewerRankId)return;const id=viewerRankId;
 resetViewerDrag();rank(id,code);closeViewerRank();$('viewerAdd').focus();
}
function installViewerDrag(source){
 source.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary||viewerDrag||!viewerRankId)return;
  viewerDrag={source,pointer:e.pointerId,x:e.clientX,y:e.clientY,target:null,ghost:null};
  source.setPointerCapture(e.pointerId);e.preventDefault();
 });
 function position(e){
  const d=viewerDrag;if(!d||d.pointer!==e.pointerId)return;
  if(!d.ghost&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<5)return;
  if(!d.ghost){
   d.ghost=source.cloneNode(true);d.ghost.removeAttribute('id');d.ghost.removeAttribute('aria-label');d.ghost.setAttribute('aria-hidden','true');d.ghost.classList.add('viewer-drag-ghost');
   $('viewer').querySelector('.fullscreen-shell').append(d.ghost);source.classList.add('is-dragging');
  }
  d.ghost.style.left=e.clientX+'px';d.ghost.style.top=e.clientY+'px';
  let hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('.viewer-tier[data-drop-tier]');
  if(hit&&!$('viewerRankRows').contains(hit))hit=null;
  if(d.target!==hit){d.target?.classList.remove('drop-target');hit?.classList.add('drop-target');d.target=hit;}
 }
 source.addEventListener('pointermove',position);
 source.addEventListener('pointerup',e=>{
  if(viewerDrag?.pointer!==e.pointerId)return;
  position(e);const code=viewerDrag.ghost&&viewerDrag.target?.dataset.dropTier;
  resetViewerDrag();if(code)viewerDrop(code);
 });
 for(const type of ['pointercancel','lostpointercapture'])source.addEventListener(type,e=>{if(viewerDrag?.pointer===e.pointerId)resetViewerDrag()});
}
function showViewerRank(id){
 const selected=state.cards.find(c=>c.id===id);if(!selected)return;
 viewerRankId=id;if(video&&!video.paused)video.pause();
 $('viewerRankName').textContent='Drag the cover onto a tier, or tap a tier to rank it.';
 const sourceHolder=$('viewerDragSource');sourceHolder.replaceChildren();
 const source=node('div',undefined,'viewer-drag-card');source.id='fullscreenDraggable';source.setAttribute('aria-label','Draggable cover for '+title(selected));
 if(safeCover(selected)){const img=node('img');img.alt='';img.src=selected.cover;img.draggable=false;source.append(img)}
 const words=node('span',undefined,'drag-card-title');words.append(node('strong',title(selected)),node('small','Drag cover'));source.append(words,node('span','⋮⋮','viewer-drag-grip'));
 sourceHolder.append(source);installViewerDrag(source);
 const rows=$('viewerRankRows');rows.replaceChildren();
 for(const [code,name,color] of defs){
  const members=state.cards.filter(c=>c.tier===code);
  const button=node('button',undefined,'viewer-tier');button.type='button';button.dataset.dropTier=code;button.style.setProperty('--tier',color);button.setAttribute('aria-label',code==='U'?'Move to Unranked':'Rank '+code+', '+name);
  button.append(node('strong',code==='U'?'·':code),node('span',name));
  for(const c of members.slice(0,4)){if(safeCover(c)){const img=node('img');img.alt='';img.src=c.cover;button.append(img)}}
  button.append(node('span',String(members.length),'viewer-tier-num'));
  button.addEventListener('click',()=>viewerDrop(code));
  rows.append(button);
 }
 $('viewerRank').hidden=false;$('viewerRankClose').focus();
}
$('fullscreen').addEventListener('click',openViewer);
$('viewerExit').addEventListener('click',closeViewer);
$('viewer').addEventListener('close',()=>{
 setCredits(false);closeViewerRank();$('playerDock').append($('player'));clearTimeout(viewerTimer);
 if(document.fullscreenElement===$('viewer').querySelector('.fullscreen-shell'))document.exitFullscreen().catch(()=>{});
 nativeActive=false;
});
document.addEventListener('fullscreenchange',()=>{
 if(!document.fullscreenElement&&nativeActive&&$('viewer').open){nativeActive=false;closeViewer()}
});
$('viewer').addEventListener('cancel',e=>{
 if(creditsOpen){e.preventDefault();setCredits(false);return}
 if(!$('viewerRank').hidden){e.preventDefault();closeViewerRank();$('viewerAdd').focus()}
});
for(const ev of ['pointermove','pointerdown','touchstart','keydown'])$('viewer').addEventListener(ev,revealViewer,{passive:ev!=='keydown'});
$('viewerRankClose').addEventListener('click',()=>{closeViewerRank();$('viewerAdd').focus()});
$('viewerToggle').addEventListener('click',()=>{if(video){if(video.paused)video.play().catch(()=>say('Playback did not start.'));else video.pause()}});
$('viewerDraw').addEventListener('click',draw);
$('viewerLike').addEventListener('click',()=>$('like').click());
$('viewerAdd').addEventListener('click',add);
$('gallerySearch').addEventListener('input',()=>{galleryPage=0;renderGallery()});
document.querySelectorAll('[data-media-filter]').forEach(b=>b.addEventListener('click',()=>{
 galleryFilter=b.dataset.mediaFilter;galleryPage=0;document.querySelectorAll('[data-media-filter]').forEach(t=>t.setAttribute('aria-pressed',t===b));renderGallery();
}));
for(const [id,step] of [['galleryPrev',-1],['galleryNext',1]])$(id).addEventListener('click',()=>{
 galleryPage=Math.max(0,galleryPage+step);renderGallery();$('galleryHeading').scrollIntoView({block:'nearest'});
});
function canvas(w,h){const v=node('canvas');v.width=w;v.height=h;return v}
function contain(ctx,image,w,h,x=0,y=0){
 const iw=image.videoWidth||image.naturalWidth,ih=image.videoHeight||image.naturalHeight;if(!iw||!ih)throw Error('No decoded image');
 const s=Math.min(w/iw,h/ih);ctx.drawImage(image,x+(w-iw*s)/2,y+(h-ih*s)/2,iw*s,ih*s);
}
function imgLoad(url){
 return new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(Error('Image unavailable'));i.src=url});
}
function captureFrame(v){
 const a=canvas(320,192), ctx=a.getContext('2d');ctx.fillStyle='#351627';ctx.fillRect(0,0,a.width,a.height);contain(ctx,v,a.width,a.height);
 return a.toDataURL('image/jpeg',.76);
}
function textCover(c){
 const a=canvas(320,192),x=a.getContext('2d');x.fillStyle='#7f234c';x.fillRect(0,0,a.width,a.height);
 x.fillStyle='#ffe8ed';x.font='700 24px sans-serif';x.fillText('RUVVI CH.',22,46);
 x.font='700 21px sans-serif';x.fillText(title(c).slice(0,23),22,130,274);
 return a.toDataURL('image/jpeg',.72)
}
async function add(){
 if(!current||captureBusy)return;
 const c=current,v=video,pic=picture,fromViewer=$('viewer').open,existing=state.cards.find(x=>x.id===c.id);let cover='',kind='';
 captureBusy=true;syncDeck();$('add').textContent='Capturing…';
 if(fromViewer&&v&&!v.paused)v.pause();
 try{
  if(v&&v.readyState>=2&&v.videoWidth){
    try{cover=captureFrame(v);kind='frame'}catch{}
  }
  if(!cover&&pic?.complete&&pic.naturalWidth){try{cover=captureFrame(pic);kind='image'}catch{}}
  if(!cover&&c.cover){
    try{
     const i=await imgLoad(c.cover);
     cover=captureFrame(i);kind='Drive cover';
    }catch{}
  }
  if(!cover&&existing&&safeCover(existing)){cover=existing.cover;kind=existing.coverType||'existing cover'}
  if(!cover){cover=textCover(c);kind='title card'}
  const card={id:c.id,name:c.name,tier:existing?.tier||'U',cover,coverType:kind};
  if(existing)Object.assign(existing,card);else state.cards.push(card);
  renderBoard();save();say(kind==='frame'?(existing?'Frame updated.':'Video frame added to Unranked.'):kind==='image'?'Image added to Unranked.':kind==='Drive cover'?'Drive cover added.':'No frame available yet. Added a title card.');
  if(fromViewer&&$('viewer').open)showViewerRank(c.id);else rankDialog(c.id);
 }finally{captureBusy=false;syncDeck();$('add').textContent='Add to tier list'}
}
function fit(ctx,txt,w){
 let t=String(txt);while(t.length>1 && ctx.measureText(t).width>w)t=t.slice(0,-2)+'…';return t
}
async function exportPNG(){
 if(!state.cards.length)return;
 $('export').disabled=true;$('export').textContent='Exporting…';
 try{
  await (document.fonts?.ready||Promise.resolve());
  const W=1600,P=55,head=200,label=145,cardW=176,cardH=119,gap=12,cols=7;
  const groups=defs.map(([code,name,color])=>({code,name,color,cards:state.cards.filter(c=>c.tier===code)}));
  const data=await Promise.all(groups.map(g=>Promise.all(g.cards.map(async c=>{try{return await imgLoad(safeCover(c)||textCover(c))}catch{return null}}))));
  const sizes=groups.map(g=>Math.max(70,Math.ceil(g.cards.length/cols)*(cardH+gap)+gap));
  const H=head+sizes.reduce((a,b)=>a+b+8,0)+77,v=canvas(W,H),x=v.getContext('2d');
  x.fillStyle='#fff1eb';x.fillRect(0,0,W,H);x.fillStyle='#f4cbd8';x.fillRect(0,0,W,174);
  x.fillStyle='#84234c';x.font='700 25px Jost, sans-serif';x.fillText('RUVVI CH.  /  THE BUNBUN TASTING CLUB',P,65);
  x.font='700 70px Playfair, Georgia';x.fillStyle='#511732';x.fillText('Tierlist stream',P,139);
  let y=head;
  for(const [i,g] of groups.entries()){
   const ht=sizes[i];x.fillStyle='#fff9f4';x.fillRect(P,y,W-2*P,ht);x.fillStyle=g.color;x.fillRect(P,y,label,ht);
   x.fillStyle='#442035';x.font='700 33px Playfair, Georgia';x.fillText(g.code==='U'?'·':g.code,P+15,y+42);
   x.font='700 16px Jost, sans-serif';x.fillText(g.name,P+15,y+62);
   for(const [j,c] of g.cards.entries()){
    const left=P+label+gap+(j%cols)*(cardW+gap),top=y+gap+Math.floor(j/cols)*(cardH+gap);
    x.fillStyle='#472236';x.fillRect(left,top,cardW,cardH);
    const img=data[i][j];if(img)contain(x,img,cardW,cardH-23,left,top);
    x.fillStyle='#fff5ef';x.font='700 16px Jost, sans-serif';x.fillText(fit(x,title(c),cardW-12),left+6,top+cardH-7);
   }
   y+=ht+8;
  }
  x.fillStyle='#6c3652';x.font='600 24px Jost, sans-serif';x.fillText('Website made by ken kaneki and Bunny agent by dots',P,H-30);
  const b=await new Promise(res=>v.toBlob(res,'image/png'));
  if(!b)throw Error('The browser could not create the image.');
  const href=URL.createObjectURL(b),a=node('a');a.href=href;a.download='Ruvvi-Tierlist-'+new Date().toISOString().slice(0,10)+'.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),1000);say('Tier list exported as PNG.');
 }catch(e){say(e.message)}finally{$('export').disabled=!state.cards.length;$('export').textContent='Export tier list'}
}
$('save').addEventListener('click',()=>save(true));$('export').addEventListener('click',exportPNG);
$('clear').addEventListener('click',()=>$('clearDialog').showModal());
$('confirmClear').addEventListener('click',()=>{state.cards=[];$('clearDialog').close();renderBoard();syncDeck();save();say('Tier list cleared. Likes and draw history kept.')});
$('removeCard').addEventListener('click',()=>{state.cards=state.cards.filter(c=>c.id!==rankId);$('rankDialog').close();renderBoard();syncDeck();save();say('Cover removed.')});
$('draw').addEventListener('click',draw);$('add').addEventListener('click',add);
$('like').addEventListener('click',()=>{if(!current)return;const id=current.id;const already=state.liked.includes(id);state.liked=already?state.liked.filter(x=>x!==id):[...state.liked,id];save();syncDeck();say(already?'Like removed.':'Clip liked.')});
$('driveForm').addEventListener('submit',e=>{e.preventDefault();refresh(true)});
$('driveFolder').addEventListener('input',syncDeck);
$('defaultDrive').addEventListener('click',()=>{$('driveFolder').value=defaultDrive;refresh(true,defaultDrive)});
$('reshuffle').addEventListener('click',()=>{state.drawn[mode]=[];save();syncDeck();say('Draw history reset.')});
for(const name of ['autoplay','skipRanked']){
 $(name).checked=!!state.options[name];
 $(name).addEventListener('change',()=>{state.options[name]=$(name).checked;save();syncDeck()});
}
$('localFiles').addEventListener('change',e=>{
 const fs=[...e.target.files].filter(f=>!isCreditsFile(f.name)&&(f.type.startsWith('video/')||/\.(mp4|webm|mov|m4v|png|jpe?g|webp)$/i.test(f.name)));
 if(!fs.length)return;
 halt();current=null;$('clipHeading').textContent='Ready to draw?';$('openDrive').hidden=true;$('clipSource').textContent='Local files';
 const ph=node('div',undefined,'placeholder');ph.append(node('strong','Local deck ready.'),node('span','Draw a clip to start.'));$('player').append(ph);$('playerMessage').textContent='';
 for(const c of localClips)URL.revokeObjectURL(c.media);
 localClips=Array.from(new Map(fs.map(f=>{const id='local:'+f.name+'|'+f.size+'|'+f.lastModified;return [id,f]})).entries()).map(([id,f])=>({id,local:true,name:f.name,kind:/\.(png|jpe?g|webp)$/i.test(f.name)||f.type.startsWith('image/')?'image':'video',media:URL.createObjectURL(f)}));
 mode='local';clips=localClips;galleryPage=0;renderGallery();setStatus('Local deck · '+clips.length+' clips','ok');syncDeck();say(clips.length+' local files ready.');
});
window.addEventListener('keydown',e=>{
 if(creditsOpen)return;
 if(e.key.toLowerCase()==='n'&&!e.repeat&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!document.querySelector('dialog[open]')&&!e.target.closest?.('input, textarea, [contenteditable], video')){
  e.preventDefault();draw();
 }
});
try{const restored=parseFolderLink(localStorage.getItem(folderMemory)||'');if(restored)$('driveFolder').value=restored.url}catch{}
renderBoard();syncDeck();renderGallery();refresh();

// Reveal the main page after the splash, then animate each lower section only once.
function beginPageMotion(){
 if(!pageMotion.matches)return;
 const hero=document.querySelector('.hero');
 const sections=[...document.querySelectorAll('.board-panel, .stream-grid > .panel, .gallery-panel, .wrap > footer')];
 hero?.classList.add('page-revealed');
 if(typeof IntersectionObserver!=='function')return;
 const observer=new IntersectionObserver(entries=>{
  for(const entry of entries){
   if(!entry.isIntersecting)continue;
   if(pageMotion.matches)entry.target.classList.add('page-revealed');
   observer.unobserve(entry.target);
  }
 },{rootMargin:'0px 0px -10% 0px'});
 sections.forEach(section=>observer.observe(section));
}
function queuePageMotion(){
 const intro=$('ruvviIntro');
 if(intro?.open)intro.addEventListener('close',beginPageMotion,{once:true});
 else beginPageMotion();
}
if(document.readyState==='complete')queuePageMotion();
else document.addEventListener('DOMContentLoaded',queuePageMotion,{once:true});
