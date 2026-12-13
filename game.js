/* Canvas artwork is drawn locally; no photos, fonts, libraries or network assets. */
(()=>{
'use strict';
const {World,defs,clamp,platforms,APP_VERSION,REWARD_FOODS,paintingNames,PAINTING_PRICE,SEASONAL_BED_RENT,COLLECTIONS,CARE_STEPS,HEALTH_RULES}=CatRoom,$=id=>document.getElementById(id),canvas=$('room');
let g=canvas.getContext('2d',{alpha:false});
const ROOM_SHIFT_X=16;
const view={width:320,height:320,cx:160,cy:160,left:-40-ROOM_SHIFT_X,right:280-ROOM_SHIFT_X,top:0,bottom:320};
const bgmMedia=$('bgm-media');
const dangerTrack='danger_bgm_v2.wav?v=20260914u2';
const dangerPlaybackLevel=.065;
const threatSounds=new Set(['howl','roar','bark']);
const playStorage={
 getItem(key){return localStorage.getItem(key);},
 setItem(key,value){localStorage.setItem(key,value);}
};
const roomKey='lumi-hoya-room-v1';
let saved;
try{saved=JSON.parse(playStorage.getItem(roomKey));}catch{}
const world=new World(saved);
if(!saved?.phase18Bells)world.bells=9999;
MyCats.prepare(saved);
const wonders=new LittleWonders();
let sunflowerBloom=(()=>{const hour=new Date().getHours();return hour>=6&&hour<18?1:0;})();
let sunflowerDroop=world.flowerDroop();
$('app-version').textContent=APP_VERSION;
const stormDebug=new URLSearchParams(location.search).has('stormDebug');
const scratchDebug=new URLSearchParams(location.search).has('scratchDebug');
const skyDebug=new URLSearchParams(location.search).has('skyDebug');
const rollDebug=new URLSearchParams(location.search).has('rollDebug');
const pawDebug=new URLSearchParams(location.search).has('pawDebug');

if(new URLSearchParams(location.search).has('litterDebug')){
 world.litterDebug=true;world.litterSpillChance=1;
 const trigger=document.createElement('button');trigger.id='litter-debug-trigger';trigger.textContent='DEBUG：再測一次如廁';trigger.style.cssText='position:fixed;z-index:50;top:6px;left:6px;padding:6px;background:#fff7dc;color:#574c38;border:1px solid #9c8b70';
 trigger.onclick=()=>{if(world.messyObjects.litter){notify('先點地上的散砂清理。');return;}const c=world.current;world.poops=Math.min(world.poops,6);c.sleeping=false;c.goal=null;c.state='sit';c.x=world.litter.x-58;c.y=world.litter.y-15;c.level=0;c.z=0;c.lift=0;c.toiletDelayRemaining=0;c.mealCareStart=null;c.toiletNeed=100;c.timer=0;world.nextWolf=world.nextPlane=world.nextBird=world.nextCritter=world.nextSocial=world.nextMischief=world.nextYarnPlay=Infinity;for(const other of world.cats)if(other!==c){other.sleeping=true;other.state='sleep';}world.traceLitter('debug toilet requested');};
 document.body.appendChild(trigger);
}
const polaroidFeature=typeof LumiPolaroid!=='undefined'?LumiPolaroid.init({storage:playStorage,getContext:()=>({night:world.outdoorNight,storm:!!world.storm})}):null;
const AUDIO_MODE={NORMAL:'NORMAL',THREAT:'THREAT',MUTED:'MUTED'};
let started=false,last=0,elapsed=0,zoom=1,focus={x:120-ROOM_SHIFT_X,y:160},drag=null,stroke=null,noteUntil=0,lastHud=0,lastSave=0,music=false,audio=null,bgmClock=0,bgmStep=0,particles=[],pointerId=null,audioMode=AUDIO_MODE.MUTED,mosquitoVoice=null,mosquitoResumePending=false,lastMosquitoResume=-Infinity,pendingAmbientSound=null,rainVoice=null;
let dangerBuffer=null,dangerLoad=null,dangerLoop=null,threatAudioOwner=null,pendingThreatCue=null;
const thunderVoices=new Set();
document.addEventListener('pointerdown',event=>{
 if(event.target.closest('#daily-open,#visitors-open,#visitor-knock,#food,[data-reward],#serve-treat'))haptic('press',8,.1);
});
const hapticTimes={};let lastPurr=-1,lastBell=-1,lastBellDingTime=0;
function haptic(kind,pattern,interval=.3){
 if(document.hidden||elapsed-(hapticTimes[kind]??-1)<interval)return;hapticTimes[kind]=elapsed;
 try{if(typeof navigator.vibrate==='function')navigator.vibrate(pattern);else $('ios-haptic')?.click?.();}catch{}
}
let awaySince=null,simulationPaused=document.hidden,lastWallAt=Date.now();let audioPaused=false,pageAudioSuspended=document.hidden,hiddenStormTimer=null,hiddenStormAt=0,foregroundResumePending=null,audioLifecycleGeneration=0,threatAudioPermission=null;const voices=new Set();
let knowledge=null,knowledgeIndex=0,knowledgeExpanded=false;
function renderKnowledge(){
 const items=knowledge?.visible||[],available=items.length>0&&!knowledge.dismissed;
 $('knowledge-open').hidden=!available;
 $('knowledge-clock').hidden=!available||knowledgeExpanded;
 if(!available)return;
 knowledgeIndex=Math.min(knowledgeIndex,items.length-1);
 const item=items[knowledgeIndex];
 $('knowledge-text').textContent=MyCats.text(item.short_text||item.text);
}
function loadKnowledge(){
 if(typeof fetch!=='function'||typeof KnowledgeTicker!=='function')return;
 fetch('knowledge_library.json?v=0.1.19').then(response=>{if(!response.ok)throw new Error('knowledge');return response.json();}).then(library=>{
  knowledge=new KnowledgeTicker(library,playStorage);const hour=new Date().getHours(),initial=hour>=6&&hour<10?'morning':hour>=18||hour<6?'night':'random';
  if(!knowledge.visible.length)knowledge.add(initial,[],true);while(knowledge.visible.length<knowledge.limit){if(!knowledge.add('random',[],true))break;}renderKnowledge();
 }).catch(()=>{});
}
loadKnowledge();
const palette=MyCats.palette({lumi:{fur:'#f0e5cc',light:'#fff4df',shade:'#cbbda6',dark:'#726057',ear:'#a98c86',eye:'#78bad3',nose:'#604c49'},hoya:{fur:'#dab279',light:'#fff0cd',shade:'#ba8a50',dark:'#ae7c49',ear:'#e4afa0',eye:'#8b9e79',nose:'#d5908c'}});
function rect(x,y,w,h,c){g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));}
function poly(points,c){g.fillStyle=c;g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(Math.round(x),Math.round(y)):g.moveTo(Math.round(x),Math.round(y)));g.closePath();g.fill();}
function oval(x,y,rx,ry,c){for(let yy=-ry;yy<=ry;yy++){const width=Math.sqrt(Math.max(0,1-yy*yy/(ry*ry)))*rx;rect(x-width,y+yy,width*2,1,c);}}
function line(x,y,x2,y2,c,width=1){g.strokeStyle=c;g.lineWidth=width;g.beginPath();g.moveTo(Math.round(x)+.5,Math.round(y)+.5);g.lineTo(Math.round(x2)+.5,Math.round(y2)+.5);g.stroke();}
function label(text,x,y,color='#867356',size=5){g.fillStyle=color;g.font=`${size}px system-ui, sans-serif`;g.textAlign='center';g.fillText(MyCats.text(text),Math.round(x),Math.round(y));}
function snowflake(x,y,size=3,color='#4f91ad'){x=Math.round(x);y=Math.round(y);line(x-size,y,x+size,y,color);line(x,y-size,x,y+size,color);line(x-size+1,y-size+1,x+size-1,y+size-1,color);line(x-size+1,y+size-1,x+size-1,y-size+1,color);}
function bed(x,type=null){const colors=type==='cool'?['#789baa','#91b7be','#d9e9df','#a9c9c8','#7da9ae']:type==='warm'?['#a86855','#c47b61','#efd0b4','#d89b78','#ad725c']:['#b59675','#bcab87','#ede1bd','#c0bc97','#aaa984'];oval(x,218,29,9,colors[0]);oval(x,214,28,10,colors[1]);oval(x,212,25,8,colors[2]);oval(x,212,21,6,colors[3]);line(x-16,213,x+16,213,colors[4]);}
function plant(x,y,s=1,knocked=false,bloom=null){
 const droop=bloom!==null?sunflowerDroop:0,damaged=bloom!==null&&world.flowerDamaged();g.save();g.translate(x,y);if(knocked){g.translate(4,4);g.rotate(1.25);}g.scale(s,s);
 rect(-7,0,14,12,'#b87e5c');rect(-9,-2,18,4,'#d19970');rect(-5,3,2,7,'#d49d78');
 g.save();g.translate(0,-1);g.rotate(droop*.8);g.translate(0,1);
 line(0,-1,0,-23,'#74835e',2);if(!damaged){poly([[0,-9],[-10,-12+droop*13],[-13,-20+droop*27],[-5,-20+droop*20],[0,-13]],'#8b9b71');poly([[1,-15],[8,-25+droop*18],[13,-23+droop*22],[12,-17+droop*12],[2,-11]],'#738565');}poly([[0,-22],[-5,-28+droop*12],[-3,-33+droop*19],[2,-31+droop*15],[4,-24]],'#a1ac7d');
 if(bloom!==null){line(0,-22,0,-32,'#74835e',2);oval(0,-34,4,5,'#879966');if(bloom>0){g.save();g.translate(0,-34);g.scale((.25+bloom*.75)*1.55,(.25+bloom*.75)*1.55);g.globalAlpha=bloom;for(const [i,[px,py]] of [[-7,-2],[5,-2],[-2,-8],[-2,5],[-6,-7],[4,-7],[-6,4],[4,4]].entries())if(!(damaged&&world.flowerCare.damagedPetals&&(i===0||i===5)))rect(px,py,4,4,'#f4c85a');oval(0,0,5,5,'#a57243');oval(-1,-1,3,3,'#72563b');g.restore();}}
 g.restore();g.restore();
}
function drawFlowerCare(){
 const f=world.flowerCare;
 if(drag?.type==='flower-water'){g.save();g.globalAlpha=drag.inside ? .45 : .2;oval(-14,195,15,7,drag.inside?'#80b879':'#e6c778');g.restore();}
 if(f.wetFloor){const radius=4+Math.min(CatRoom.FLOWER_RULES.spillMax,f.spillAmount)*1.8;oval(-16,201,radius,Math.max(2,radius*.36),'#77aeb8cc');oval(-16,200,Math.max(2,radius*.65),Math.max(1,radius*.18),'#bee0df');line(-16-radius*.55,201,-16+radius*.45,201,'#e0f4e6');}
 if(f.fallenLeaves){const progress=Number.isFinite(world.flowerLeavesAt)?clamp((world.time-world.flowerLeavesAt)/1.4,0,1):1;for(const [x,y,a] of [[-3,201,-.3],[5,205,.4]]){const drift=Math.sin(progress*Math.PI*3+a)*3*(1-progress);g.save();g.translate(-14+(x+14)*progress+drift,173+(y-173)*progress);g.rotate(a+(1-progress)*2);oval(0,0,5,2,'#657e4e');line(-3,0,3,0,'#d2dba2');g.restore();}if(f.fallenPetals)for(const [x,y] of [[0,205],[7,200]]){g.save();g.translate(-14+(x+14)*progress,160+(y-160)*progress);g.rotate((1-progress)*2);rect(-2,-1,4,3,'#f4c85a');g.restore();}}

}

function drawPainting(index){
 rect(144,92,30,35,'#ba976c');rect(146,94,26,31,'#fbedd0');g.save();g.beginPath();g.rect(149,97,20,24);g.clip();
 if(index===0){
  rect(149,97,20,24,'#91b8ad');for(let y=99;y<121;y+=4)line(149,y,169,y+1,y%8?'#83a9a0':'#a7c4b2',2);poly([[149,109],[154,105],[164,105],[169,109],[166,111],[153,111]],'#718d72');
  for(const [x,y] of [[153,115],[160,109],[166,117],[156,120]]){oval(x,y,3,1,'#6f916f');rect(x,y-1,1,1,'#e7a5ad');rect(x+1,y-2,1,1,'#f2ced0');}line(150,103,168,101,'#d5e2c6',2);line(153,101,166,101,'#8f9d72');
 }else if(index===1){rect(149,97,20,24,'#294f77');for(const [x,y] of [[153,101],[162,100],[166,106],[156,109]])oval(x,y,2,2,'#e9c95f');line(150,105,168,102,'#9cc5c2',2);line(153,112,168,109,'#d9d27d',2);poly([[149,121],[151,108],[154,103],[156,121]],'#273b39');
 }else if(index===2){rect(149,97,20,24,'#76a39a');oval(159,106,6,8,'#d79a61');poly([[152,104],[154,97],[164,98],[167,105],[164,101],[155,101]],'#ad693f');rect(155,105,2,1,'#425e57');rect(162,105,2,1,'#425e57');line(156,111,162,111,'#94573e');poly([[151,121],[154,113],[165,113],[169,121]],'#477a87');
 }else if(index===3){rect(149,97,20,24,'#273b3c');oval(159,108,5,7,'#d9b27f');poly([[152,104],[155,97],[167,101],[164,106]],'#4b7691');poly([[155,98],[162,96],[168,101],[164,103]],'#d1a65a');rect(164,110,2,2,'#f3ead6');poly([[152,121],[155,114],[165,114],[169,121]],'#8c6c4d');
 }else if(index===4){rect(149,97,20,24,'#e88757');for(let y=99;y<110;y+=3)line(149,y,169,y-2,y%2?'#e7b05f':'#ad695e',2);poly([[149,121],[149,113],[169,106],[169,121]],'#4f4b4a');line(150,115,168,109,'#d3c3a5',2);line(151,119,168,113,'#a28d76',1);oval(159,108,4,6,'#dfc39a');oval(157,106,1,2,'#343337');oval(161,106,1,2,'#343337');oval(159,111,2,3,'#3c3533');line(154,105,156,110,'#6f5647',2);line(164,105,162,110,'#6f5647',2);poly([[154,121],[156,113],[162,113],[165,121]],'#273f49');
 }else if(index===5){rect(149,97,20,24,'#e8d9ad');poly([[149,113],[154,106],[162,104],[169,108],[169,116],[164,112],[159,116],[153,113]],'#477da1');poly([[151,108],[158,101],[166,100],[169,104],[163,103],[167,107],[159,105],[154,111]],'#76a8bd');poly([[158,117],[162,111],[166,117]],'#8a8170');rect(149,117,20,4,'#c8ae79');
 }else if(index===6){rect(149,97,20,24,'#9ed4df');for(const [x,y] of [[151,100],[167,102],[153,111]])rect(x,y,2,2,'#e8f6f5');poly([[151,121],[154,111],[165,111],[169,121]],'#4b9eb8');oval(159,106,5,6,'#f2cfb4');poly([[153,104],[154,99],[161,97],[166,101],[163,102],[166,108],[164,108],[162,101],[156,102]],'#f5e6c9');line(164,108,168,116,'#efe0bd',2);rect(156,105,1,1,'#527b8c');rect(162,105,1,1,'#527b8c');
 }else if(index===7){rect(149,97,20,24,'#a89ba4');for(let y=100;y<121;y+=5)line(149,y,169,y,'#8d818a');rect(153,101,13,14,'#4f4855');oval(159,102,6,4,'#4f4855');poly([[154,121],[156,111],[163,111],[166,121]],'#9a729d');oval(159,106,5,6,'#edc49f');poly([[153,104],[154,99],[164,99],[167,103],[165,110],[164,104],[161,100],[155,102],[154,111]],'#ddb245');line(165,102,168,119,'#e6bd4e',4);line(168,118,165,121,'#f0d36f',3);line(165,121,160,119,'#d3a039',2);line(154,103,153,116,'#f0d36f',2);rect(156,105,1,1,'#557a79');rect(162,105,1,1,'#557a79');line(157,110,162,110,'#b46e70');
 }else if(index===8){rect(149,97,20,24,'#55a8b4');rect(149,114,20,7,'#e2bd72');poly([[151,121],[154,112],[165,112],[169,121]],'#b64e3f');oval(159,106,5,6,'#b87850');poly([[152,109],[151,102],[154,98],[165,98],[168,103],[166,113],[164,107],[163,101],[155,101],[154,110]],'#302f28');rect(156,105,1,1,'#2f2925');rect(162,105,1,1,'#2f2925');line(157,110,162,110,'#7b3f3a');
 }else if(index===9){rect(149,97,20,24,'#49659a');poly([[151,121],[153,111],[166,111],[169,121]],'#202731');oval(159,106,5,6,'#edd0bc');poly([[152,103],[154,98],[158,100],[161,97],[167,102],[164,103],[166,106],[153,105]],'#edf0e9');rect(154,104,11,3,'#20242e');rect(156,105,2,1,'#617fd0');rect(162,105,2,1,'#617fd0');line(157,110,162,110,'#aa7972');
 }else if(index===10){rect(149,97,20,24,'#b8d0c2');poly([[151,121],[153,111],[166,111],[169,121]],'#f0e5cc');oval(159,107,7,7,'#f0e5cc');poly([[152,103],[154,98],[157,101],[163,101],[166,98],[168,105],[165,103],[153,103]],'#817268');oval(156,107,2,2,'#78bad3');oval(163,107,2,2,'#78bad3');rect(158,111,3,1,'#604c49');poly([[151,114],[154,112],[156,115],[154,118]],'#cbbda6');
 }else{rect(149,97,20,24,'#d9c69b');poly([[151,121],[153,111],[166,111],[169,121]],'#dab279');oval(159,107,7,7,'#dab279');poly([[152,103],[154,98],[157,101],[163,101],[166,98],[168,105],[165,103],[153,103]],'#ae7c49');oval(156,107,2,2,'#8b9e79');oval(163,107,2,2,'#8b9e79');rect(158,111,3,1,'#d5908c');poly([[162,114],[166,111],[168,116],[165,118]],'#ba8a50');
 }
 g.restore();
}
function paintingThumbnail(index){const preview=document.createElement('canvas'),backup=g.getImageData(144,92,30,35);preview.width=30;preview.height=35;preview.className='painting-thumb';drawPainting(index);preview.getContext('2d').drawImage(canvas,144,92,30,35,0,0,30,35);g.putImageData(backup,144,92);return preview;}
function resizeRoom(){
 const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;
 const aspect=r.width/r.height;view.width=Math.round(Math.max(320,320*aspect));view.height=Math.round(view.width/aspect);
 view.cx=view.width/2;view.cy=160+(view.height-320)*.4;view.left=120-ROOM_SHIFT_X-view.cx;view.right=120-ROOM_SHIFT_X+view.cx;view.top=160-view.cy;view.bottom=view.top+view.height;
 canvas.width=view.width;canvas.height=view.height;
 world.floorBounds={left:view.left+10,right:view.right-10,bottom:view.bottom-21};
 world.litter.x=234-ROOM_SHIFT_X;world.litter.y=Math.max(289,view.bottom-39);
 world.fountain.x=view.left+45+ROOM_SHIFT_X;world.fountain.y=world.floorBounds.bottom-5;
 for(const c of world.cats){c.x=clamp(c.x,world.floorBounds.left,world.floorBounds.right);c.y=Math.min(c.y,world.floorBounds.bottom);c.tx=clamp(c.tx,world.floorBounds.left,world.floorBounds.right);c.ty=Math.min(c.ty,world.floorBounds.bottom);}
 for(const b of world.foods){b.x=clamp(b.x,world.floorBounds.left,world.floorBounds.right);b.y=Math.min(b.y,world.floorBounds.bottom);}
}
resizeRoom();
if(typeof ResizeObserver==='function')new ResizeObserver(resizeRoom).observe(canvas);else addEventListener('resize',resizeRoom);
const wallFrames=Array.from({length:4},(_,i)=>({x:130+i*32,y:75,width:29,height:32}));
const wallPreviews=new WeakMap();
function wallVisible(){
 return !world.ownsCollection('photos')||world.displayed('photos');
}
function drawPhotoWall(){
 if(!wallVisible())return;
 const photos=polaroidFeature.manager.state.photos;
 const framed=world.displayed('photos');
 if(framed)rect(128,73,129,36,'#a17a55');
 wallFrames.forEach(({x,y,width,height},index)=>{
  rect(x,y,width,height,framed?'#ddb780':'#ae977a');
  rect(x+1,y+1,width-2,height-2,'#fffdf7');
  const photo=photos[index];
  if(!photo){
   label('還沒',x+14,y+14,'#655542',10);
   label('拍照',x+14,y+25,'#655542',10);
   return;
  }
  if(!wallPreviews.has(photo))wallPreviews.set(photo,polaroidFeature.photoViewport(photo));
  const viewport=wallPreviews.get(photo);
  const size=25;
  g.save();g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';g.translate(x+2,y+2);g.beginPath();g.rect(0,0,size,size);g.clip();
  for(const img of viewport.querySelectorAll('img')){
   if(!img.naturalWidth)continue;
   if(img.classList.contains('photo-background'))g.drawImage(img,0,0,size,size);
   else if(img.classList.contains('photo-subject')){
    const w=(parseFloat(img.style.width)||84)*size/100;
    const h=w*img.naturalHeight/img.naturalWidth;
    const left=img.style.left?parseFloat(img.style.left)*size/100:(size-w)/2;
    const top=img.style.top?parseFloat(img.style.top)*size/100:size-h;
    g.drawImage(img,left,top,w,h);
   }else g.drawImage(img,(photo.transforms?.foregroundX??2)*size/100,size*.68,size*.34,size*.34);
  }
  g.restore();
 });
}
function catDepth(cat){
 if(cat.state==='scratch-tree'||cat.level||cat.jump?.level)return 259;
 // Keep each silhouette in front while its feet overlap a platform or post.
 if(cat.x<79&&cat.y>=178&&world.hidePlay?.id!==cat.id)return Math.max(259,cat.y);
 if(world.displayed('tree')&&cat.x>=79&&cat.x<=161&&cat.y>=185)return Math.max(236,cat.y);
 return cat.y;
}
function drawWoodenTree(){
  oval(120,236,25,5,'#51433930');
  rect(99,230,42,5,'#b58a64');rect(107,190,5,40,'#987359');rect(130,209,4,21,'#9b765c');
  rect(102,214,32,5,'#bd9872');rect(102,185,37,5,'#a47b59');rect(103,185,35,2,'#e5c69a');
  for(let y=193;y<215;y+=3)rect(108,y,3,1,'#c2a684');
}
function drawRoomCollection(t){
 if(world.displayed('hammock')){
  g.save();g.translate(CatRoom.HAMMOCK_X-66,0);
  line(38,147,38,171,'#aa8d6a',2);line(94,147,94,171,'#aa8d6a',2);
  g.fillStyle='#a5ad92';g.beginPath();g.moveTo(35,168);g.quadraticCurveTo(67,186,97,168);
  g.quadraticCurveTo(88,192,66,192);g.quadraticCurveTo(44,192,35,168);g.fill();
  g.strokeStyle='#e8ddbf';g.lineWidth=2;g.beginPath();g.moveTo(37,170);g.quadraticCurveTo(67,189,95,170);g.stroke();g.restore();
 }

 if(!world.displayed('projector'))return;
 rect(227,149,13,5,'#8d8a9a');oval(233,148,7,4,'#b0a8b2');oval(233,146,3,2,'#ded2a9');
 if(!world.outdoorNight&&!world.isGoodnightMode)return;
 rect(view.left,view.top,view.width,view.height,'#42395447');
 g.save();
 for(let i=0;i<43;i++){
  const x=view.left+8+(i*53)%(view.width-16),y=view.top+10+(i*37)%146;
  g.globalAlpha=.36+.32*(1+Math.sin(t*1.7+i))/2;
  rect(x,y,2,i%6?2:4,i%3?'#f9e5ad':'#c7d6ed');
  if(i%6===0)rect(x-1,y+1,4,2,'#f9e5ad');
 }
 g.restore();
}
const VISITOR_WINDOW_X=102;
const visitorWindowY=t=>121+Math.round(Math.sin(t*2)*1.5);
function visitorWindowOpen(){return !world.wolf&&!world.isGoodnightMode&&!world.storm?.curtainClosed;}
function drawLifeWindow(t){
 if(!visitorWindowOpen())return;
 const visit=lifeRoom.visitorInWindow(),visitor=visit?.item;
 g.save();g.beginPath();g.rect(21,30,92,112);g.clip();
 if(lifeRoom.rainUntil>lifeRoom.time){
  for(let i=0;i<14;i++){
   const x=24+(i*29)%86,y=31+(i*19+t*38)%109;
   line(x,y,x-3,y+9,'#eef5ed8a');
  }
 }
 if(lifeRoom.littleBirdUntil>lifeRoom.time){
  const x=69+Math.sin(t*2)*21,y=106+Math.cos(t*3)*6;
  oval(x,y,5,3,'#8e855f');oval(x+4,y-3,3,3,'#a69b74');
  poly([[x+6,y-4],[x+11,y-2],[x+6,y-1]],'#d6a370');
 }
 if(visitor){
  g.globalAlpha=visit.opacity??1;
  const x=VISITOR_WINDOW_X,y=visitorWindowY(t),fur=visitor.color,dark=visitor.dark;
  oval(x,y+13,12,15,fur);
  poly([[x-10,y-4],[x-8,y-17],[x-2,y-9],[x+3,y-9],[x+9,y-17],[x+11,y-3]],dark);
  oval(x,y,12,11,fur);
  if(visitor.id==='patch'){oval(x-6,y-3,4,6,'#a07249');oval(x+7,y+3,5,6,'#786862');}
  if(visitor.id==='mist')for(const px of [-5,0,5])rect(x+px,y-8,2,4,dark);
  const blink=Math.floor(t*4)%16===0;
  for(const dx of [-6,4])rect(x+dx,y-2,3,blink?1:4,visitor.id==='ink'?'#e1d8a5':'#536355');
  rect(x-1,y+4,3,1,'#ad7770');
 }
 g.restore();
}
let windowBurst=null;
let lastBurstSound=-1,nextChime=0;
function seasonalSounds(t,christmas){
 if(!started||!music||!audio||audio.state!=='running'||world.isGoodnightMode||world.wolf||world.storm)return;
 if(windowBurst&&windowBurst.age>=.7&&windowBurst.age<1&&lastBurstSound!==Math.floor(t/6)){
  lastBurstSound=Math.floor(t/6);
  tone(130,.23,'sine',.014,0,48);
  tone(104,.19,'sine',.009,.17,42);
 }
 if(christmas&&world.displayed('snow')&&t>=nextChime){
  nextChime=t+35;
  tone(1046,.55,'sine',.006);
  tone(1318,.65,'sine',.004,.18);
 }
}
let festiveTree=false,pumpkinHat=false,redScarf=false;
function pumpkin(x,y,lit=false){
 g.save();g.translate(x,y);
 rect(-1,-10,3,5,'#647244');
 oval(0,0,10,7,'#bd673a');
 for(const dx of [-5,5])oval(dx,0,4,6,'#e58b42');
 oval(0,0,4,7,'#f3a650');
 if(lit){
  for(const dx of [-4,4])rect(dx,-2,2,2,'#fff2a1');
  line(-2,2,0,3,'#fff2a1');line(0,3,3,2,'#fff2a1');
 }
 g.restore();
}
function lantern(x,y){
 line(x,y-15,x,y+14,'#ce9342',2);
 oval(x,y,9,9,'#ad4235');oval(x,y,6,9,'#e36342');
 rect(x-1,y-7,2,14,'#f59b52');
 for(const dy of [-10,8])rect(x-4,y+dy,9,3,'#e9b95c');
}
function couplet(x,y,words){
 rect(x-5,y,11,40,'#b84234');
 [...words].forEach((word,i)=>label(word,x,y+9+i*10,'#ffe094',9));
}
function drawNewYear(){
 if(world.displayed('doorway')){
  const x=Math.min(237,view.right-18);
  rect(x-15,120,31,74,'#ab8562');rect(x-12,123,25,71,'#d4af80');
  oval(x+8,166,2,2,'#876345');
  couplet(x-13,137,'春來福到');lantern(x,124);
 }
 if(world.displayed('crackers')){
  line(67,28,67,58,'#c48b36');
  for(let i=0;i<5;i++){
   const x=i%2?62:68,y=33+i*5;
   rect(x,y,4,8,'#bb4736');rect(x,y+5,4,2,'#f6c96a');
  }
 }
 if(world.displayed('couplets')){
  couplet(15,69,'花開富貴');couplet(119,69,'歲歲平安');
  rect(45,16,44,12,'#b84234');label('新春如意',67,26,'#ffe094',9);
 }
 if(world.displayed('lanterns')){
  lantern(30,44);lantern(104,44);
 }
}

function drawWindowSnow(t){
 g.save();
 g.beginPath();g.rect(20,29,94,113);g.clip();
 for(let i=0;i<32;i++){
  const x=23+i*41%88+Math.sin(t+i)*3;
  const y=28+(i*37+t*(6+i%5))%118;
  rect(x,y,2,2,'#fffdf6');
  if(i%7===0){
   rect(x-2,y,6,1,'#ffffff');
   rect(x,y-2,1,6,'#ffffff');
  }
 }
 g.restore();
}
function drawStocking(){
 g.save();g.translate(33,39);
 line(0,-9,0,1,'#9d744d',1);
 poly([[-5,0],[5,0],[5,15],[2,18],[-10,18],[-12,15],[-11,12],[-5,10]],'#b75343');
 rect(-7,0,14,5,'#fff4d9');
 oval(-10,15,3,3,'#fff4d9');
 rect(-2,8,5,1,'#ffd98b');rect(0,6,1,5,'#ffd98b');
 g.restore();
}
function drawChristmasTree(){
 g.save();g.translate(Math.min(239,view.right-23),198);
 oval(0,1,20,3,'#6d4b402b');
 rect(-9,-12,18,13,'#a86948');rect(-11,-12,22,4,'#d59a66');
 for(const [top,width] of [[-51,23],[-65,19],[-76,14]]){
  const base=top+width+17;
  poly([[0,top],[-width,base-3],[0,base],[width,base-3]],'#456856');
  poly([[0,top],[-width,base-6],[0,base-4],[width,base-6]],'#65896c');
  for(let x=-width+5;x<width;x+=5)rect(x,base-9-Math.round(x*x/55),2,2,'#ffe49a');
 }
 for(const [x,y] of [[-12,-21],[9,-25],[-5,-38],[8,-47],[-4,-57]]){
  oval(x,y,3,3,'#b85442');rect(x-1,y-1,2,1,'#fff1cf');
 }
 poly([[0,-85],[2,-80],[7,-80],[3,-76],[4,-71],[0,-74],[-4,-71],[-3,-76],[-7,-80],[-2,-80]],'#edb64a');
 rect(-1,-80,3,3,'#fff3be');
 g.restore();
}
function drawChristmasHat(x,y){
 g.save();g.translate(Math.round(x),Math.round(y));
 poly([[-8,0],[-4,-9],[1,-13],[6,-12],[12,-6],[5,-7],[8,0]],'#bc5143');
 rect(-9,-2,18,4,'#fff5dc');oval(11,-6,3,3,'#fff5dc');
 g.restore();
}
function room(t){
 const date=new Date();
 const festival=CatRoom.festivalAt(date),christmas=festival==='christmas';
 pumpkinHat=festival==='halloween'&&world.displayed('pumpkinHat');
 redScarf=festival==='lunar'&&world.displayed('scarf');
 festiveTree=christmas&&world.displayed('christmasTree');
 $('storm-prompt').hidden=!(world.storm?.thunderStarted&&!world.storm.curtainClosed&&!world.storm.ending);
 rect(view.left,view.top,view.width,view.height,'#eadbc0');rect(view.left,view.top,view.width,191-view.top,'#e9ddc5');rect(view.left,view.top,view.width,5,'#d5c3a4');
 for(let x=-34-Math.ceil((-40-view.left)/22)*22;x<view.right;x+=22){rect(x,view.top,1,190-view.top,'#e2d4b9');for(let y=17-Math.ceil(-view.top/24)*24;y<185;y+=24){rect(x+9,y,2,2,'#d7cbae');rect(x+8,y+1,4,1,'#d7cbae');}}
 rect(view.left,190,view.width,8,'#8f8a80');rect(view.left,190,view.width,2,'#bbb4a6');rect(view.left,198,view.width,view.bottom-198,'#b8b1a3');
 // One vanishing point: rows and plank widths grow toward the foreground.
 g.save();g.beginPath();g.rect(view.left,198,view.width,view.bottom-198);g.clip();
 for(let y=198,row=0;y<view.bottom;row++){
  const next=145+(y-145)*1.22,scale=(y-145)/53,nextScale=(next-145)/53;
  line(view.left,next,view.right,next,'#969084');
  const start=Math.floor((view.left-120)/(42*scale))-1,end=Math.ceil((view.right-120)/(42*scale))+1;
  for(let i=start;i<=end;i++){const ray=(i+(row%2)*.5)*42,x=120+ray*scale,x2=120+ray*nextScale;
   line(x,y,x2,next,'#a29b8e');line(x+8*scale,y+(next-y)*.5,x+19*scale,y+(next-y)*.5,'#cec6b7');
  }y=next;
 }g.restore();
 // Enlarged but still compact window with a real cat-depth sill.
 rect(11,19,112,136,'#bd9b73');rect(14,22,106,127,'#f9edcd');rect(20,29,94,113,world.outdoorNight?'#4e6477':'#bad1cb');
 const storm=world.storm,stormFade=storm?Math.min(1,storm.age/3)*(storm.ending?(world.outdoorNight?0:Math.max(0,1-storm.endAge/3)):1):0;
 if(world.outdoorNight){g.save();g.globalAlpha=1-stormFade;oval(92,49,7,7,'#f0ddb0');oval(95,46,6,6,'#4e6477');for(const [x,y]of [[32,43],[58,63],[104,78],[38,104]])rect(x,y,1,2,'#e6d8b7');g.restore();}else{
  g.save();g.globalAlpha=1-stormFade;for(const [x,y,w,h]of [[38,35,2,5],[38,55,2,5],[26,46,5,2],[49,46,5,2],[29,37,3,3],[49,37,3,3],[29,56,3,3],[49,56,3,3]])rect(x,y,w,h,'#f1c76f');oval(40,48,8,8,'#f6d77e');oval(38,46,4,4,'#ffe7a0');rect(35,51,23,4,'#e2e4d2');rect(42,48,10,3,'#e2e4d2');g.restore();
  g.save();g.beginPath();g.rect(20,29,94,113);g.clip();const cloudX=130-((t*1.1+30)%140);oval(cloudX,75,14,4,'#f7f6e9');oval(cloudX-7,72,6,4,'#fff9ef');oval(cloudX+5,71,7,5,'#fffaf0');
  oval(43,141,34,22,'#b9c9aa');oval(93,143,39,27,'#a7bea0');
  oval(31,132,18,13,'#8fa77f');oval(49,125,17,18,'#9db48a');oval(65,128,18,15,'#91aa80');
  oval(81,125,16,16,'#839e78');oval(96,117,13,18,'#799570');oval(109,126,13,15,'#6f8c6b');
  oval(67,138,15,8,'#708e6b');oval(87,136,17,11,'#5f7d60');oval(105,138,13,9,'#698766');
  oval(48,117,8,5,'#afc398');oval(94,108,7,4,'#8fa983');rect(20,139,94,3,'#78936f');g.restore();
 }
 if(christmas&&world.displayed('snow'))drawWindowSnow(t);
 wonders.drawWindow(g,world);drawPlane();drawBird();drawVisitors(t,CatRoom.newYearWindow(date));seasonalSounds(t,christmas);drawLifeWindow(t);
 const flash=storm&&!storm.ending?(Math.max(0,1-storm.flashAge/.2)*.7+Math.max(0,1-Math.abs(storm.flashAge-.3)/.16)*.24)*stormFade*1.4:0;
 if(storm){g.save();g.beginPath();g.rect(20,29,94,113);g.clip();g.globalAlpha=stormFade*.38;rect(20,29,94,113,'#354a5b');g.globalAlpha=stormFade;for(let i=0;i<28;i++){const x=22+(i*37%91),y=29+((i*53+t*48)%119);line(x,y,x-2,y+7,world.outdoorNight?'#a3bbc6':'#829faa');}if(flash&&!storm.curtainClosed){g.globalAlpha=flash*.38;rect(20,29,94,113,'#f7f2dd');}g.restore();}
 rect(65,27,4,118,flash?'#706e67':'#f4e9cd');rect(18,82,98,4,flash?'#706e67':'#f4e9cd');
 rect(7,149,120,7,'#b09068');rect(11,143,112,7,'#ffefd1');
 if(world.isGoodnightMode||storm?.curtainClosed&&!storm.ending){poly([[8,22],[67,22],[66,143],[8,147]],'#c9b596');poly([[67,22],[124,22],[127,147],[66,143]],'#c2ad90');for(const x of [17,30,43,56,78,91,104,117])line(x,25,x+(x<67?-4:4),142,'#aa9578');line(66,23,66,145,'#8f7e68',2);if(flash&&storm?.curtainClosed){g.globalAlpha=flash*.35;rect(9,23,116,122,'#fff2d0');g.globalAlpha=1;}}else if(world.messyObjects.curtain){poly([[11,22],[35,25],[27,103],[34,145],[8,149]],'#f4e6ce');poly([[104,22],[123,28],[116,82],[127,149],[108,140]],'#f4e6ce');line(20,28,25,142,'#c9b99e',2);line(116,31,113,137,'#c9b99e',2);line(31,39,111,54,'#b69b79',2);}else{poly([[11,22],[32,22],[29,87],[20,145],[8,149]],'#f4e6ce');poly([[104,22],[123,22],[127,149],[114,145],[109,86]],'#f4e6ce');line(20,29,14,142,'#dfcfb1');line(115,29,121,143,'#dfcfb1');}rect(6,18,122,4,'#9a8161');
 // Wall shelf and small still life.
 rect(151,61,65,5,'#af8b65');rect(155,66,3,6,'#c1a17a');rect(207,66,3,6,'#c1a17a');rect(156,43,5,18,'#9b9d80');rect(162,41,5,20,'#cfaa81');rect(168,45,4,16,'#a8b7ae');line(163,45,166,45,'#f0d4aa');plant(202,52,.65);wonders.drawBouquet(g,world);
 g.save();g.translate(-182,-17);drawPainting(world.paintingIndex);g.restore();
 drawPhotoWall();
 // Sideboard, round radio and warm lamp.
 rect(142,158,84,35,'#bb926b');rect(139,154,89,5,'#d1ad81');rect(148,165,32,22,'#c7a27b');rect(185,165,33,22,'#c7a27b');rect(162,173,4,2,'#8e775d');rect(199,173,4,2,'#8e775d');if(world.wolf||world.storm?.thunderStarted&&(!world.storm.curtainClosed||world.storm.releaseWhenHidden)){rect(151,161,62,32,'#51483f');rect(148,161,7,32,'#c7a27b');rect(210,161,7,32,'#c7a27b');const glance=Math.round(Math.sin(t*3)*2);for(const c of world.cats)if(c.state==='hidden'||c.state==='storm-hidden'){const x=(c.id==='lumi'?165:198)+glance;rect(x-3,181,2,2,'#d2e3c2');rect(x+3,181,2,2,'#d2e3c2');}}rect(147,193,5,7,'#947958');rect(216,193,5,7,'#947958');
 rect(151,139,25,15,'#8c9580');rect(153,141,21,11,'#bdc0a3');for(let x=155;x<168;x+=3)line(x,143,x,149,'#919c85');oval(171,147,2,2,'#6e7d6a');line(157,138,168,133,'#8e8066');
 if(world.lampKnocked){g.save();g.translate(198,153);g.rotate(-1.05);rect(6,-17,2,16,'#9b8968');rect(0,-1,14,2,'#a28a66');poly([[1,-35],[13,-35],[18,-17],[-4,-17]],'#e9cda0');g.restore();}else{if(world.isGoodnightMode){oval(205,131,27,23,'#f3c97724');oval(205,130,18,16,'#f5d58c35');}rect(204,136,2,16,'#9b8968');rect(198,152,14,2,'#a28a66');poly([[199,118],[211,118],[216,136],[194,136]],world.isGoodnightMode?'#ffe3a0':'#e9cda0');rect(199,119,2,15,'#f6dfb5');}
 plant(-14,187,.8,world.plantKnocked,sunflowerBloom);drawFlowerCare();const seasonalBed=world.seasonalBedStatus();bed(112,seasonalBed.active?seasonalBed.type:null);bed(192,seasonalBed.active?seasonalBed.type:null);
 // Woven rug and cushion, kept below the walkable furniture line.
 poly([[57,243],[181,243],[199,288],[41,288]],'#aa9a7f');poly([[60,244],[178,244],[194,284],[46,284]],'#b5b99b');poly([[64,247],[174,247],[187,280],[53,280]],'#c6c9a7');
 for(let y=251;y<279;y+=5)line(57,y,184,y,'#bec3a1');for(let x=47;x<195;x+=5)line(x,287,x-1,290,'#e8d7b3');
 poly([[61,254],[173,254],[180,273],[54,273]],'#b8bea0');poly([[65,256],[169,256],[174,270],[60,270]],'#cbd0af');
 if(!world.outdoorNight&&!world.isGoodnightMode&&!(storm?.curtainClosed&&!storm.ending)&&stormFade<1){g.save();g.beginPath();g.rect(view.left,151,view.width,view.bottom-151);g.clip();g.globalAlpha=.17*(1-stormFade);poly([[30,139],[98,139],[155,242],[72,242]],'#fff9d8');line(71,139,118,242,'#c6ad83',3);g.restore();}
 if(world.isGoodnightMode){rect(view.left,view.top,view.width,view.height,'#31384a35');if(!world.lampKnocked){oval(205,133,24,20,'#f5ce782d');oval(205,130,14,13,'#ffe09b35');poly([[199,118],[211,118],[216,136],[194,136]],'#f8d88d');}}
 // Gentle dust motes.
 for(let i=0;i<7;i++){const x=31+(i*29+t*1.4)%180,y=45+(i*41+t*2)%150;rect(x,y,1,1,world.night?'#e8d9aa70':'#fff8e270');}
 if(seasonalBed.active&&seasonalBed.mode==='permanent'){
  for(const x of [112,192]){
   for(let i=-1;i<=1;i++)oval(x+i*4,210-(i===0),1,1,'#fff0c8');
   oval(x,213,3,2,'#fff0c8');
  }
 }
 drawRoomCollection(t);
 if(christmas&&world.displayed('stocking'))drawStocking();
 if(festiveTree)drawChristmasTree();
 if(festival==='halloween'&&world.displayed('pumpkins')){
  pumpkin(36,136,true);
  for(const x of [34,64,94]){
   line(x,28,x,41,'#957449');
   g.save();g.translate(x,43);g.scale(.65,.65);pumpkin(0,0);g.restore();
  }
 }
 if(festival==='lunar')drawNewYear();
 label('L',112,221,'#8b896d',4);label('H',192,221,'#8b896d',4);
}
function drawFountain(){
 const f=world.fountain,x=f.x,y=f.y,level=world.water/15,h=level*17;
 oval(x,y+2,19,4,'#796b5830');rect(x-14,y-1,4,5,'#e5ded0');rect(x+10,y-1,4,5,'#e5ded0');
 // Transparent reservoir: visible waterline, pump and white rim.
 rect(x-17,y-23,34,23,'#aabdbb88');rect(x-15,y-21,30,19,'#e7e7d17a');
 if(h>0){rect(x-15,y-2-h,30,h,'#74b6c4a8');oval(x,y-2-h,15,2,'#b7e0dd');line(x-12,y-2-h,x+12,y-2-h,'#d9f3e5');}
 rect(x-3,y-13,6,9,'#f0eee0');rect(x-1,y-24,2,12,'#e1e7dd');line(x-16,y-20,x-16,y-2,'#f6f1dc',2);line(x+16,y-20,x+16,y-2,'#f6f1dc',2);oval(x,y,17,3,'#d9dfd2');
 oval(x,y-23,19,5,'#f5f0df');oval(x,y-24,16,3,world.water?'#94c9d0':'#b6bbb0');
 if(world.water>0){
  oval(x,y-28,7,4,'#c5e2dd');rect(x-6,y-32,12,4,'#b9dcd8');oval(x,y-33,6,2,'#e1f3e8');
  const pulse=Math.sin(elapsed*8);line(x,y-34,x,y-39-pulse*2,'#ddf8ec',2);
  for(const dx of [-9,-5,5,9]){const fall=(elapsed*14+dx*2)%7;rect(x+dx,y-30+fall,1,3,'#e3faf0');}
  for(let i=0;i<3;i++){const r=3+(elapsed*6+i*4)%12;g.strokeStyle='#e2f3e3';g.beginPath();g.ellipse(x,y-24,r,r/5,0,0,Math.PI*2);g.stroke();}
 }
 for(let i=0;i<=3;i++)line(x+11,y-3-i*5,x+14,y-3-i*5,'#5e929b');
}
function drawCareObjects(){
 const y=world.yarn,playing=world.cats.some(c=>c.state==='play'&&c.yarnUntil>world.time),bumping=world.time<(world.yarnBumpUntil||0),roll=playing?Math.sin(elapsed*4)*2:bumping?Math.sin(elapsed*22)*3:0;
 if(world.messyObjects.water){g.globalAlpha=.72;oval(world.fountain.x+22,world.fountain.y+3,17,5,'#a9d4d2');oval(world.fountain.x+30,world.fountain.y+1,8,3,'#d8ece3');line(world.fountain.x+12,world.fountain.y+1,world.fountain.x+34,world.fountain.y+1,'#edf6e8');g.globalAlpha=1;}
 oval(y.x,y.y+2,7,2,'#85745a30');oval(y.x+roll,y.y-3,6,6,'#be8f87');
 for(let i=-3;i<=3;i+=3)line(y.x-4+roll,y.y-4+i,y.x+3+roll,y.y-7+i,'#e0b5a2');line(y.x+4+roll,y.y,y.x+10,y.y+2,'#bc8c84');line(y.x+10,y.y+2,y.x+13,y.y,'#bc8c84');
}
function drawWetFootprints(){for(const foot of world.wetFootprints){g.globalAlpha=.72*(1-foot.age/5);oval(foot.x,foot.y,4,3,'#6ca9ac');oval(foot.x-4,foot.y-4,2,1,'#6ca9ac');oval(foot.x,foot.y-5,2,1,'#6ca9ac');oval(foot.x+4,foot.y-4,2,1,'#6ca9ac');}g.globalAlpha=1;}
function drawDream(c,feet){
 const d=c.dream;if(!c.sleeping||!d||world.time<d.starts||world.time>d.ends)return;
 const fade=Math.min(1,(world.time-d.starts)*2,(d.ends-world.time)*1.5),x=c.x+25,y=feet-55;
 g.save();g.globalAlpha=Math.max(0,fade)*.93;
 oval(x-15,y+19,2,2,'#f8f2df');oval(x-8,y+12,3,3,'#f8f2df');
 oval(x,y,21,16,'#f8f2df');oval(x,y,19,14,'#d7e6de');
 g.translate(x,y);g.scale(1.5,1.5);
 if(d.kind==='fish'){
  poly([[-9,0],[-3,-5],[5,-4],[9,0],[5,4],[-3,5]],'#e6a66e');poly([[7,0],[12,-5],[12,5]],'#ba765a');
  poly([[-2,-4],[1,-7],[4,-4]],'#ca8464');rect(-6,-2,2,2,'#3e4541');line(-2,3,3,3,'#f9d5a6');
 }else if(d.kind==='mouse'){
  oval(2,2,7,5,'#fff8ec');oval(-6,-2,5,4,'#fff8ec');oval(-9,-6,3,3,'#dfabb3');oval(-3,-6,3,3,'#dfabb3');
  rect(-8,-3,1,1,'#3b3b3a');rect(-11,0,2,1,'#d88998');line(8,2,13,-1,'#d89ca7');line(13,-1,12,-5,'#d89ca7');
 }else if(d.kind==='can'){
  rect(-7,-7,14,15,'#788d88');rect(-5,-5,10,11,'#c4d4bc');oval(0,-7,7,2,'#f8e7bb');
  rect(-5,-1,10,5,'#e3a276');poly([[-3,1],[0,-1],[3,1],[0,3]],'#fff4d8');rect(-2,0,1,1,'#554e46');oval(0,8,7,2,'#6f8583');
 }else{
  oval(-5,-5,5,6,'#df96b5');oval(5,-5,5,6,'#df96b5');oval(-5,4,4,4,'#f2b8ce');oval(5,4,4,4,'#f2b8ce');
  oval(-5,-6,2,3,'#f8d5e1');oval(5,-6,2,3,'#f8d5e1');rect(-1,-8,2,17,'#675e69');line(-1,-7,-4,-11,'#675e69');line(1,-7,4,-11,'#675e69');
 }
 g.restore();
}
function drawLitterSpill(spread){g.save();g.translate(169,299);g.scale(spread,spread);g.globalAlpha=Math.min(1,spread*1.4);poly([[-20,1],[-17,-2],[-12,-3],[-9,-5],[-4,-3],[1,-5],[5,-2],[10,-3],[15,-1],[18,2],[20,3],[16,5],[10,4],[6,6],[0,5],[-5,7],[-10,5],[-16,6],[-20,3]],'#a98d69');poly([[-19,0],[-15,-3],[-10,-3],[-8,-5],[-3,-4],[1,-5],[5,-2],[10,-3],[14,-1],[17,2],[12,3],[8,2],[4,5],[-1,4],[-5,5],[-9,3],[-15,4],[-19,2]],'#c5a981');poly([[-15,-2],[-10,-3],[-7,-4],[-3,-3],[-1,-1],[-5,1],[-10,1],[-14,2],[-17,1]],'#e8d2aa');poly([[4,-1],[9,-2],[13,0],[11,1],[7,1],[4,3],[1,2]],'#d9bd92');rect(-8,3,5,1,'#b79a74');g.restore();}
function drawLitter(){g.save();g.translate(world.litter.x-210,world.litter.y-289);rect(189,278,43,25,'#8f9d9b');rect(192,279,37,17,'#e1cc9e');rect(190,298,41,6,'#b0bfba');for(let i=0;i<world.poops;i++){const x=197+(i%4)*8,y=285+Math.floor(i/4)*7;oval(x,y,3,2,'#806247');rect(x-1,y-3,3,3,'#806247');}const kicking=world.cats.find(c=>c.litterSpillPending&&c.state==='litter-kick'),spread=world.messyObjects.litter?1:kicking?clamp((kicking.age-.35)/.8,0,1):0;if(spread>.05)drawLitterSpill(spread);if(world.messyObjects.litter&&world.litterDebug&&!world.litterVisibleLogged){const visible=world.litter.x-61>=view.left&&world.litter.x-19<=view.right&&world.litter.y+4>=view.top&&world.litter.y+18<=view.bottom;world.traceLitter('messVisible = '+visible);world.litterVisibleLogged=true;}g.restore();}
function drawFlies(t){if(!world.fliesActive)return;const x=world.litter.x,y=world.litter.y-18;for(let i=0;i<3;i++){const a=t*3.2+i*Math.PI*2/3,fx=x+Math.cos(a)*(8+i%2*4),fy=y+Math.sin(a*1.3)*5-i%2*2;rect(fx-1,fy,3,2,'#363734');rect(fx-2,fy-2,2,1,'#b5b9a9');rect(fx+1,fy-2,2,1,'#b5b9a9');}}
function drawPlane(){
 if(!world.plane)return;g.save();g.beginPath();g.rect(20,29,94,113);g.clip();const colors=[['#fff5e9','#d94f4c','#a9353b'],['#eff8fd','#287fbe','#18578d'],['#fff9de','#e8b434','#bf821d'],['#f1fae9','#53a66f','#30764c'],['#fff2e5','#e88641','#bd5930']][world.plane.variant%5],x=112-world.plane.age*5.4;g.translate(x,54);poly([[-9,0],[-6,-2],[7,-2],[10,0],[7,2],[-6,2]],colors[0]);poly([[1,-2],[5,-6],[8,-6],[6,0]],colors[1]);poly([[-1,1],[4,6],[7,6],[4,1]],colors[2]);poly([[-7,-1],[-9,-5],[-7,-5],[-4,0]],colors[1]);rect(-5,-1,2,1,'#355369');rect(-1,-1,2,1,'#355369');rect(3,-1,2,1,'#355369');g.restore();
}
function newYearBurst(t){
 if(!world.displayed('fireworks')||world.isGoodnightMode||world.wolf||world.storm?.curtainClosed)return null;
 const age=t%6;
 if(age>=2.8)return null;
 const index=Math.floor(t/6);
 return {age,x:index%2?87:43,y:index%2?65:54,color:index%5};
}
function drawVisitors(t,newYear){
 windowBurst=newYear?newYearBurst(t):null;
 const firework=newYear===null?world.firework:windowBurst;
 g.save();g.beginPath();g.rect(20,29,94,113);g.clip();
 if(world.meteor){const m=world.meteor,p=m.age/2.2,x=m.x+p*34,y=m.y+p*20,glow=Math.sin(p*Math.PI);g.globalAlpha=glow*.45;line(x-14,y-8,x,y,'#fff8d0',5);g.globalAlpha=glow;line(x-13,y-8,x,y,'#fffefa',2);rect(x-1,y-1,4,4,'#fffdf1');g.globalAlpha=1;}
 if(firework){
  const f=firework,burst=clamp((f.age-.45)/.55,0,1),fade=1-clamp((f.age-1.65)/1.15,0,1);
  const colors=['#f6b3bd','#f7d36d','#9fd9d0','#bdb4ee','#f1a46d'],color=colors[f.color%colors.length];
  g.save();
  g.globalAlpha=fade*(newYear ? .72 : .85);
  if(f.age<.55){
   line(f.x,f.y+18-f.age*26,f.x,f.y+14-f.age*26,'#f5e6bd',1);
  }else{
   for(let i=0;i<10;i++){
    const angle=i*Math.PI/5+(f.color%2)*.15,r=(4+12*burst)*(i%2?.82:1);
    const x=f.x+Math.cos(angle)*r,y=f.y+Math.sin(angle)*r*.72;
    line(f.x+Math.cos(angle)*3,f.y+Math.sin(angle)*2,x,y,color,1);
    oval(x,y,1.4,1.4,i%3===0?'#fff4cf':color);
   }
   oval(f.x,f.y,2,2,'#fff5d9');
  }
  g.restore();
 }
 if(world.wolf){
  g.globalAlpha=1;g.globalCompositeOperation='source-over';
  const v=world.wolf,kind=v.kind||'WOLF',shake=v.flash>0?Math.sin(elapsed*100)*3:0;
  g.translate(shake,0);
  const base=kind==='DOG'?'#f7f2e5':kind==='BEAR'?'#765944':'#747887',fur=v.flash>0?'#ead4b6':base;
  const eyeLook=Math.round(Math.sin(elapsed*(kind==='DOG'?4.2:kind==='BEAR'?2.1:3.1))*2);
  if(kind==='DOG'){
   // Small terrier: tapered cheeks, folded pink ears and a projecting muzzle.
   const wag=Math.round(Math.sin(elapsed*9)*5);line(91,130,98,125+wag,'#ded9cf',4);line(98,125+wag,102,120+wag,'#f7f2e5',3);
   oval(79,137,13,18,fur);poly([[68,128],[72,119],[86,119],[91,129],[90,142],[68,142]],fur);oval(70,139,4,9,fur);oval(88,139,4,9,fur);rect(68,139,6,3,'#ded9cf');rect(85,139,6,3,'#ded9cf');
   poly([[68,110],[67,98],[73,101],[85,101],[91,98],[90,112],[86,120],[72,120]],fur);
   poly([[67,98],[67,111],[72,107],[73,102]],'#e6b5b0');poly([[86,102],[91,98],[91,112],[86,107]],'#e6b5b0');
   oval(84,108,4,6,'#49464a');
   for(const x of [74,83]){oval(x,108,2,2,'#443e3a');rect(x,107,1,1,'#fffaf0');}
   oval(78,116,7,4,'#fffaf1');oval(78,114,3,2,'#494348');line(78,116,78,119,'#8b7061');
   oval(79,120,2,2,'#e5a095');line(79,119,79,121,'#c9827c');oval(71,127,3,2,fur);oval(87,127,3,2,fur);
   if(v.happy){const pulse=1+Math.sin(elapsed*8)*.12;g.save();g.translate(99,94);g.scale(pulse,pulse);poly([[0,3],[-5,-2],[-4,-7],[0,-5],[4,-7],[5,-2]],'#dc8790');g.restore();}
  }else{
   if(kind==='BEAR'){
    // Ears are rear half-arcs; the head covers their lower edges so no circles show inside the face.
    oval(83,130,27,23,'#674b39');oval(62,132,10,15,fur);oval(104,132,10,15,fur);
    poly([[61,100],[62,91],[67,87],[74,89],[77,100]],fur);poly([[91,100],[94,89],[101,87],[106,91],[107,100]],fur);
    oval(84,110,24,20,fur);poly([[64,106],[68,99],[75,96],[84,94],[94,97],[103,105],[106,115],[100,125],[68,125],[62,115]],fur);
    line(68,101,77,104,'#4e392f',2);line(92,104,101,101,'#4e392f',2);
    rect(72,105,8,3,'#d7af66');rect(91,105,8,3,'#d7af66');rect(76+eyeLook,105,2,3,'#272a2b');rect(92+eyeLook,105,2,3,'#272a2b');
    oval(84,117,13,9,'#c6a982');poly([[79,113],[89,113],[84,118]],'#302b29');line(84,118,84,122,'#6f5040');line(79,123,84,121,'#6f5040');line(84,121,89,123,'#6f5040');
   }else{
    oval(70,126,25,22,fur);
    // Paired forelegs sit in front of the chest, with broad canine paws on the sill.
    for(const x of [53,79]){poly([[x,120],[x+8,120],[x+9,136],[x+7,140],[x-2,140],[x-3,137]],'#555e6d');rect(x,123,5,13,fur);oval(x+3,139,7,3,'#a9adb0');line(x,139,x,141,'#555e6d');line(x+4,139,x+4,141,'#555e6d');}
    poly([[47,108],[45,84],[62,99]],fur);poly([[77,99],[94,84],[91,111]],fur);oval(70,109,22,17,fur);poly([[49,111],[69,120],[91,111],[81,125],[58,125]],'#c8c4b5');
    rect(56,105,8,3,'#f1cb63');rect(77,105,8,3,'#f1cb63');rect(60+eyeLook,105,2,3,'#303441');rect(78+eyeLook,105,2,3,'#303441');poly([[65,115],[75,115],[70,120]],'#343d4a');line(54,101,65,105,'#444b5b',2);line(76,105,87,101,'#444b5b',2);
   }
  }
 }
 if(world.hitFx?.kind==='hammer'){const h=world.hitFx,p=Math.min(1,h.age/.32);g.save();g.translate(h.x+10,h.y-14);g.rotate(-.8+p*1.15);rect(-2,-23,4,26,'#9a6645');rect(-11,-27,22,9,'#68747a');rect(-9,-25,18,5,'#aab3ae');g.restore();for(const a of [-2.2,-1.2,-.2,.8]){const d=7+p*10;rect(h.x+Math.cos(a)*d,h.y+Math.sin(a)*d,2,2,'#f5d36f');}}
 g.restore();
}
function drawBird(){
 const b=world.bird;if(!b)return;const palettes=[['#238ebc','#ffd66b','#39b5d6','#2564a0'],['#4f9c69','#f0cf70','#79c78d','#34744e'],['#b96f86','#ffe09a','#dc93a5','#854e68']],colors=palettes[b.variant%3],direction=b.direction||1;let x=82,y=Number.isFinite(b.perchY)?b.perchY:80;
 // The bird lives outside: clip before drawing, then let the frame and curtains occlude it.
 g.save();g.beginPath();g.rect(20,29,94,113);g.clip();
 if(b.phase==='arrive'){const p=Math.min(1,b.age/1.8);x=direction>0?14+68*p:110-28*p;y=43+37*p-Math.sin(p*Math.PI)*12;}
 if(b.phase==='startled'){x+=Math.sin(b.age*55)*2;y-=Math.abs(Math.sin(b.age*25))*4;}if(b.phase==='leave'){const p=Math.min(1,b.age/(b.fright?.8:1.6));x+=42*p*direction;y-=44*p;}
 g.save();g.translate(x,y);g.scale(direction,1);const flying=b.phase!=='perch';if(b.kind==='butterfly'){const [wing,edge,shine]=[['#2fabe6','#18588a','#8cddff'],['#f2d04d','#aa7926','#fff4a1'],['#ed9861','#a9583d','#ffd0a0'],['#e993c4','#a34d83','#ffd2e9'],['#a98bdc','#69519f','#ded1ff'],['#f3eee4','#a9a7ae','#ffffff']][b.variant%6],flap=flying?.68+Math.abs(Math.sin(b.age*18))*.32:.78+Math.abs(Math.sin(b.age*6.3))*.22;g.save();g.scale(1,flap);for(const side of [-1,1]){poly([[side*2,-7],[side*7,-14],[side*12,-13],[side*11,-8],[side*7,-3],[side*3,-4]],edge);poly([[side*3,-7],[side*7,-12],[side*10,-11],[side*9,-8],[side*6,-4]],wing);rect(side<0?-9:7,-10,2,3,shine);poly([[side*3,-3],[side*9,-4],[side*11,1],[side*8,4],[side*4,1]],edge);poly([[side*4,-2],[side*8,-2],[side*9,1],[side*7,2],[side*4,0]],wing);}g.restore();rect(-1,-9,2,11,'#202f3b');oval(0,-10,2,2,'#202f3b');line(-1,-11,-4,-14,'#202f3b');line(1,-11,4,-14,'#202f3b');g.restore();g.restore();return;}oval(0,-4,6,4,colors[0]);oval(0,-2,4,2,colors[1]);oval(4,-8,4,4,colors[2]);rect(5,-9,2,2,'#263e59');rect(5,-9,1,1,'#fff8de');poly([[7,-8],[11,-6],[7,-6]],'#ee9c3c');poly([[-5,-4],[-11,-9],[-10,-2]],colors[3]);
 if(flying){const flap=Math.sin(b.age*24)*7;poly([[-3,-5],[-7,-8+flap],[2,-5+flap]],colors[2]);}else{oval(-2,-5,3,2,colors[3]);line(-2,-1,-2,1,'#9a653e');line(2,-1,2,1,'#9a653e');}g.restore();g.restore();
}
function drawCritter(){const pop=world.critterPop;if(pop){const p=pop.age/.4;g.save();g.globalAlpha=1-p;for(let i=0;i<5;i++){const a=i*Math.PI*2/5,d=2+p*7;rect(pop.x+Math.cos(a)*d,pop.y+Math.sin(a)*d,1,1,'#c49a63');}g.restore();}const v=world.critter;if(!v)return;g.save();g.translate(v.x,v.y);if(v.kind==='food-mouse')g.scale(v.phase==='exit'?1:-1,1);else g.scale(v.direction||1,1);const bob=Math.sin(v.age*(v.fleeing?36:24));if(v.kind==='mouse'||v.kind==='food-mouse'){const white=v.kind==='food-mouse',sniff=v.phase==='nibble'?Math.sin(v.age*12)*.7:0;oval(0,-3,8,4,white?'#f2eee0':'#777b7d');oval(7+sniff,-5,4,3,white?'#fff8ec':'#929596');oval(5,-9,2,2,white?'#e8a1ae':'#c49d9c');rect(8+sniff,-6,1,1,'#292c2b');rect(11+sniff,-5,1,1,white?'#e89ba9':'#bd8d8c');line(-7,-3,-14,-5+bob,white?'#e1d8cf':'#8a8582');line(-14,-5+bob,-18,-3,white?'#e1d8cf':'#8a8582');}else{const [shell,body,leg]=v.colorVariant===1?['#a84d38','#c96b4a','#783a31']:['#55463c','#695347','#55463c'];g.scale(.65,.65);oval(-5,-3,3,3,shell);oval(0,-3,3,3,body);oval(5,-3,4,3,shell);rect(7,-4,1,1,'#2c2926');line(7,-5,11,-8+bob,leg);line(7,-4,12,-3-bob,leg);for(const dx of [-4,0,4]){line(dx,-2,dx-5,2+bob,leg);line(dx,-2,dx+5,2-bob,leg);}}g.restore();}
function drawMosquito(){const pop=world.mosquitoPop;if(pop){const p=pop.age/.45;g.save();g.globalAlpha=1-p;for(let i=0;i<6;i++){const a=i*Math.PI/3,d=3+p*9;rect(pop.x+Math.cos(a)*d,pop.y+Math.sin(a)*d,2,2,'#d79a63');}label('啪!',pop.x,pop.y-8-p*5,'#8b5f45',7);g.restore();}const m=world.mosquito;if(!m)return;g.save();g.translate(Math.round(m.x),Math.round(m.y));g.scale((m.direction||1)*.574,.574);const flap=Math.abs(Math.sin(m.age*28))*2.1;oval(-7,-5,7,2+flap,'#dce1d4dc');oval(-2,-7,5,2+flap,'#cbd5d0d8');line(-12,-5,-1,-3,'#8f9994',1);line(-7,-8,2,-5,'#8f9994',1);oval(-7,1,7,4,'#464b49');rect(-12,-2,4,6,'#303533');rect(-8,-3,3,8,'#6e736f');rect(-4,-2,3,6,'#292e2c');oval(0,-1,3,3,'#3b403d');oval(3,-4,3,3,'#f4f1e8');oval(6,-6,3,3,'#f4f1e8');rect(4,-5,1,1,'#292b2a');rect(7,-7,1,1,'#292b2a');line(8,-4,15,1,'#343735',2);for(const x of [-3,0,2]){line(x,1,x-3,9,'#464a47');line(x,1,x+6,7,'#464a47');}g.restore();}
function drawGecko(){const v=world.gecko;if(!v)return;g.save();g.translate(Math.round(v.x),Math.round(v.y));g.rotate(v.angle);g.scale(.54,.54);const step=v.moving?Math.sin(v.age*(v.scurryDistance>0?22:12))*1.15:0,skin='#d8753f',light='#efa260',shade='#a94f34',toe='#b95c39';line(-6,1,-12,2,shade,3);line(-12,2,-18,5,'#c8643d',2);line(-18,5,-22,4,'#e18a50',1);oval(-1,0,8,4,skin);oval(6,-1,5,4,light);poly([[-7,-2],[-2,-4],[5,-3],[8,0],[4,3],[-4,3]],skin);rect(8,-3,2,2,'#27352e');rect(9,-3,1,1,'#fff0c8');rect(9,1,2,1,'#8b4936');line(11,0,13,0,'#7f4534');for(const [x,side,phase] of [[-4,-1,-1],[2,-1,1],[-3,1,-1],[3,1,1]]){const bend=side*(5+step*phase);line(x,side*2,x+phase*3,bend,toe,2);line(x+phase*3,bend,x+phase*6,bend+side,toe,1);for(let toeX=0;toeX<3;toeX++)rect(x+phase*(6+toeX),bend+side+(toeX%2?1:0),1,1,'#e49a63');}for(const x of [-4,0,4])rect(x,-1,1,1,'#f4b16c');g.restore();}
function catTree(){
 if(world.messyObjects.catTree){
  oval(27,287,40,8,'#79694d28');g.save();g.translate(13,278);g.rotate(-.24);
  // Fallen base keeps its beveled top, underside and small hardware details.
  rect(-20,-6,72,8,'#9c7656');poly([[-20,-6],[-14,-13],[46,-13],[52,-6]],'#d4b58a');line(-13,-10,45,-10,'#ead2aa',2);rect(-12,-4,4,2,'#806449');rect(40,-4,4,2,'#806449');
  // Both sisal posts retain alternating rope strands and a lit edge while lying down.
  for(const post of [{x:1,y:-33,h:27},{x:27,y:-80,h:75}]){rect(post.x,post.y,9,post.h,'#bcaa81');rect(post.x+1,post.y,2,post.h,'#e0cea0');rect(post.x+7,post.y,2,post.h,'#a79270');for(let y=post.y+3;y<post.y+post.h-2;y+=4){line(post.x+1,y,post.x+8,y+1,'#a79270',1);line(post.x+2,y+2,post.x+7,y+3,'#d6c59b',1);}}
  // Platforms remain layered cushions instead of flat bars.
  for(const shelf of [{x:-17,y:-38,w:46},{x:8,y:-85,w:46}]){rect(shelf.x,shelf.y,shelf.w,7,'#8f6e50');poly([[shelf.x,shelf.y],[shelf.x+5,shelf.y-7],[shelf.x+shelf.w-5,shelf.y-7],[shelf.x+shelf.w,shelf.y]],'#d9bc90');rect(shelf.x+4,shelf.y-5,shelf.w-8,3,'#bcc09b');line(shelf.x+5,shelf.y-4,shelf.x+shelf.w-6,shelf.y-4,'#d8d9b8',1);}
  g.restore();return;}
 oval(26,264,35,7,'#79694d25');rect(-8,257,68,7,'#b28d65');poly([[-8,257],[-2,250],[54,250],[60,257]],'#d4b58a');
 for(const p of platforms.filter(p=>p.kind==='tree')){const top=p.y-p.z;rect(p.x-4,top+3,8,p.z-5,'#bcaa81');rect(p.x-3,top+3,2,p.z-5,'#e0cea0');for(let y=top+7;y<255;y+=4)line(p.x-3,y,p.x+3,y+1,'#a79270');}
 for(const p of platforms.filter(p=>p.kind==='tree')){const top=p.y-p.z;rect(p.x-23,top,46,6,'#a98963');poly([[p.x-23,top],[p.x-18,top-8],[p.x+18,top-8],[p.x+23,top]],'#e4c99e');rect(p.x-19,top-5,38,5,'#bcc09b');rect(p.x-17,top-4,34,2,'#d0d1ad');}
 if(drag?.type==='toy'&&world.toy?.level&&world.toy.level!==4){const p=platforms.find(v=>v.level===world.toy.level);line(p.x-19,p.y-p.z+7,p.x+19,p.y-p.z+7,'#f5e7ba',2);}
}
function drawCareCat(c,t){
 const p=palette[c.id],sick=c.health?.sick,rest=sick&&c.health.careStep===3;
 const cue=c.careCue,activeCue=cue&&world.time-cue.started<2;
 g.save();g.translate(Math.round(c.x),Math.round(c.y));
 if(sick)g.scale(1,1+Math.sin(t*(rest?2:5))*(rest?.045:.035));
 oval(0,2,24,4,'#79694d25');oval(4,-6,19,8,p.shade);oval(3,-8,18,8,p.fur);oval(18,-2,10,3,p.dark);
 rect(-21,-3,11,4,p.light);rect(-4,-2,10,3,p.light);poly([[-20,-13],[-20,-26],[-12,-20],[-3,-21],[4,-26],[5,-13]],p.shade);
 oval(-8,-12,14,10,p.fur);if(p.coat)MyCats.markings(p,oval,rect,-8,-10);else if(p.art==='lumi')oval(-8,-11,11,8,p.dark);
 if(rest){
  line(-17,-13,-11,-13,p.dark);line(-6,-13,0,-13,p.dark);
  label('z z',16,-24-Math.sin(t*2)*3,'#706f8b',8);
 }
 else if(sick){oval(-8,-13,12,6,'#79b9aa');line(-17,-13,-11,-13,'#344e4b',2);line(-6,-13,0,-13,'#344e4b',2);line(-12,-6,-6,-6,'#344e4b');for(let i=0;i<3;i++)line(6+i*3,-21,6+i*3,-16,'#659ba5');label('|||',14,-25,'#659ba5',7);}
 else if(c.health?.dizzy){for(const x of [-15,-4]){g.strokeStyle='#e6d3ac';g.lineWidth=1.3;g.beginPath();for(let i=0;i<=45;i++){const a=i*.3+t*3,r=i/45*4,px=x+Math.cos(a)*r,py=-13+Math.sin(a)*r;if(i===0)g.moveTo(px,py);else g.lineTo(px,py);}g.stroke();}line(-12,-6,-7,-6,p.nose,2);label('餓…',0,-34,'#b98b60',7);}else{line(-17,-13,-11,-13,p.light,2);line(-6,-13,0,-13,p.light,2);label('♡',10,-27,'#c58f86',8);}
 if(sick&&activeCue&&cue.step===0){
  oval(-20,1,7,2,'#8bb4b5');oval(-20,-1,5,1,'#c4dee0');
  label('·',-18,-9-Math.sin(t*8)*2,'#62999b',12);
 }else if(sick&&activeCue&&cue.step===1)label('♡',15,-27-Math.sin(t*4)*4,'#b67e7a',10);
 g.restore();
}
function drawAmbulance(){
 const a=world.ambulance;if(!a)return;const c=world.cats.find(c=>c.id===a.id),age=a.age,x=age<2?-130+age*110:age<5?90:90+(age-5)*115,y=292;
 // The stretcher and patient are behind the vehicle; the rear door masks boarding.
 if(a.kind==='pickup'&&age<2||age>=2&&age<5){
  const stage={x:48,y:269},rear={x:x-25,y:y-16},u=clamp((age-2)/3,0,1),patient={...c,health:{...c.health,sick:a.kind==='pickup',hospital:null,dizzy:false}};
  if(age<2){const approach=clamp(age/2,0,1);patient.x=c.x+(stage.x-c.x)*approach;patient.y=c.y+(stage.y-c.y)*approach;}
  else if(a.kind==='pickup'){patient.x=stage.x+(rear.x-stage.x)*u;patient.y=stage.y+(rear.y-stage.y)*u;}
  else{patient.x=rear.x+(stage.x-rear.x)*u;patient.y=rear.y+(stage.y-rear.y)*u;}
  rect(patient.x-24,patient.y+3,48,3,'#92b7af');for(const dx of [-17,17])oval(patient.x+dx,patient.y+9,3,3,'#656c66');drawCareCat(patient,elapsed);
 }
 if(a.kind==='return'&&age>=5)drawCat({...c,x:48,y:269,state:'sit',health:{...c.health,hospital:null,sick:false,dizzy:false}},elapsed);
 g.save();g.translate(x,y);oval(42,10,60,5,'#504b4933');rect(-12,-51,77,55,'#e5eee6');rect(65,-37,30,41,'#e5eee6');poly([[65,-48],[80,-48],[95,-32],[65,-32]],'#e5eee6');rect(68,-43,12,13,'#8aaeb0');rect(82,-33,9,9,'#8aaeb0');rect(-10,-13,103,6,'#be7767');rect(10,-40,20,20,'#f8f3db');rect(18,-37,5,14,'#b97366');rect(13,-32,15,5,'#b97366');rect(27,-57,25,6,Math.floor(age*6)%2?'#dc9179':'#89bac1');
 for(const wheel of [8,73]){oval(wheel,5,10,10,'#555655');oval(wheel,5,5,5,'#b9b7a4');}rect(92,-5,6,6,'#ebcb7b');
 const open=age>=2&&age<5;if(open){rect(-11,-44,17,34,'#617872');line(-12,-45,-29,-39,'#d1ddd2',4);line(-29,-39,-29,-10,'#d1ddd2',4);}else{line(-10,-47,-10,-17,'#8ea397');rect(-9,-35,7,10,'#9cb8b4');}g.restore();
 label(a.kind==='pickup'?'安心去看醫生 ♡':'歡迎回家 ♡',120,224,'#607c74',8);
}
function drawCat(c,t){
 const bellAge=world.time-(c.bellReactionAt??-10),bellReaction=bellAge>=0&&bellAge<1.5;
 if(bellReaction&&!c.health?.sick&&!c.health?.hospital&&c.sleeping)c={...c,sleeping:false,state:'curious-hello'};
 // Only the real reservoir and rim obscure a cat standing behind the fountain.
 const f=world.fountain;
 if(!c.fountainMasked&&!c.level&&!c.jump&&c.y<=f.y&&c.y>=f.y-29&&Math.abs(c.x-f.x)<50){
  g.save();g.beginPath();g.rect(view.left-100,view.top-100,view.width+200,view.height+200);g.rect(f.x-17,f.y-23,34,24);g.clip('evenodd');
  g.beginPath();g.rect(view.left-100,view.top-100,view.width+200,view.height+200);g.ellipse(f.x,f.y-23,19,5,0,0,Math.PI*2);g.clip('evenodd');
  drawCat({...c,fountainMasked:true},t);g.restore();return;
 }
 const hide=world.hidePlay;
 if(hide?.id===c.id&&['peek','settle'].includes(hide.phase)&&c.state==='peek-hide'){
  const cycle=hide.phase==='settle'?0:(hide.age%1.8)/1.8,amount=cycle<.18?0:cycle<.38?(cycle-.18)/.2:cycle<.62?1:cycle<.82?1-(cycle-.62)/.2:0;
  drawCat({...c,state:'peek-face',peekAmount:amount,peekSpot:hide.spot},t);return;
 }
 if(c.healthGlowUntil>world.time&&!c.health?.hospital){const feet=c.y-(c.z||0)-(c.lift||0),pulse=Math.sin(t*7)*2;g.save();g.globalAlpha=.75;g.strokeStyle='#ffde78';g.lineWidth=2;g.beginPath();g.ellipse(c.x,feet-18,24+pulse,26+pulse,0,0,Math.PI*2);g.stroke();for(let i=0;i<5;i++){const a=i*Math.PI*2/5+t;label('✦',c.x+Math.cos(a)*27,feet-18+Math.sin(a)*26,'#f5c85f',8);}g.restore();}if(c.health?.hospital)return;if(c.health?.sick||c.health?.dizzy&&c.state!=='eat'&&c.state!=='walk'){drawCareCat(c,t);return;}if(['hidden','storm-hidden'].includes(c.state))return;const p=palette[c.id],chase=c.state==='chase-critter',walk=['walk','come-to-player','jump','chase-critter','pair-chase'].includes(c.state)||c.state==='furniture-tree'&&c.furnitureVisit.elapsed<.9,sleep=c.sleeping||c.state==='social-rest'||c.state==='lounge'||c.state==='curious-sun'||c.state==='peek-face'||c.state==='furniture-hammock',play=c.state==='play',rub=c.state==='rub',knead=c.state==='knead',litterKick=c.state==='litter-kick',stretching=c.state==='wake-stretch'||c.state==='curious-stretch',groomingPair=c.state==='groom-companion',hello=c.state==='curious-hello',front=hello||stretching||['turn-look','come-to-player','pet-happy','watch-critter','litter-kick','curious-radio','curious-picture','curious-lamp','peek-face','peek-kiss'].includes(c.state)||world.close===c.id&&!chase||c.rewardTeethUntil>world.time;
 const cycle=Math.sin(c.age*(chase?17:c.id==='hoya'?13:9)*(walk ? .86:1)),breath=Math.sin(t*2.4)*.45,hop=play?Math.max(0,Math.sin(c.age*7))*7:0;
 const bellHop=bellReaction&&c.id==='lumi'?Math.max(0,Math.sin(Math.min(bellAge/.75,1)*Math.PI))*10:0;
 // Ease the apex without moving takeoff or landing in simulation time.
 const lift=c.jump?24*Math.pow(Math.max(0,c.lift/24),.84):(c.lift||0);
 const feet=c.y-(c.z||0)-lift-bellHop,lean=rub?(1+Math.sin(c.age*2.5))*2:0;
 if(((windowBurst&&windowBurst.age>.32)||(festiveTree&&t%16<3))&&g.canvas===canvas&&!bellReaction&&!world.close&&!c.sleeping&&!c.goal&&!c.level&&
    ['sit','idle'].includes(c.state)&&c.y>198){
  CatPoses.back(g,c,feet,windowBurst?t*.8:t);
  if(festiveTree)drawChristmasHat(c.x,feet-39);
  return;
 }
 if(c.rewardGlowUntil>world.time){const strength=Math.min(1,(c.rewardGlowUntil-world.time)/1.2),pulse=Math.sin(t*8)*2;g.save();g.globalAlpha=.65*strength;g.strokeStyle='#f7d873';g.lineWidth=2;g.beginPath();g.ellipse(c.x,feet-18,22+pulse,24+pulse,0,0,Math.PI*2);g.stroke();for(let i=0;i<5;i++){const a=i*Math.PI*2/5+t*.7;label('✦',c.x+Math.cos(a)*26,feet-18+Math.sin(a)*25,'#fff0a9',7);}g.restore();}
 // The AI's queued sill approach retains its state; display the existing walking gait.
 if(c.level===4&&c.x<84&&world.bird?.phase==='perch'&&world.bird.pawQueued===c.id&&c.state==='watch-bird'){drawCat({...c,state:'walk',facing:1,age:t},t);return;}
 if(c.state==='reward-roll'){
  if(world.rewardFood?.kind==='silvervine'){
   g.save();g.translate(c.x,feet);g.rotate(.19*Math.sin(c.age*5));g.translate(-c.x,-feet);CatPoses.roll(g,c,feet);g.restore();
  }else CatPoses.roll(g,c,feet);
  if(c.lifeEffect?.glyph)label(c.lifeEffect.glyph,c.x+21,feet-32,'#b7807c',10);
  return;
 }
 if(c.state==='furniture-photos'){CatPoses.back(g,c,feet,t);return;}
 if(c.state==='furniture-projector'){CatPoses.back(g,c,feet,t);label('✦',c.x+(c.id==='lumi'?-13:13),feet-55-Math.sin(t*2),'#f5dfab',8);return;}
 if(c.state==='window-paw'){CatPoses.standing(g,c,feet,world.bird);return;}
 if(['watch-bird','watch-plane','startled'].includes(c.state)){CatPoses.back(g,c,feet,t);if(c.state==='startled')label('!',c.x+17,feet-43,'#d58e64',9);return;}
 if(c.state==='scratch-tree'){CatPoses.scratch(g,c,feet);return;}

 if(c.state==='curious-sun')oval(c.x,feet+2,29,7,'#edcf8655');
 if(!sleep)oval(c.x,c.y-(c.z||0)+1,15,4,'#79694d25');g.save();g.translate(Math.round(c.x+c.facing*lean),Math.round(feet-hop));if(c.state==='land')g.scale(1.08,.87);if(stretching){const reach=Math.sin(Math.min(1,c.age/(c.state==='curious-stretch'?2.2:.95))*Math.PI);g.scale(1+reach*.21,1-reach*.08);}g.scale(front?1:-c.facing,1);
 if(c.state==='puffed'){g.translate(Math.sin(t*75)*3,-Math.abs(Math.sin(t*17))*9);g.scale(1.35,1.15);for(let j=0;j<4;j++){const x=-23+j*15;poly([[x,-38],[x+4,-47],[x,-47],[x+7,-58],[x+4,-46],[x+8,-46]],'#edbd53');}for(let i=0;i<7;i++){const x=-15+i*5;poly([[x,-10],[x-3,-27-(i%2)*5],[x+6,-15]],p.fur);}label('!',0,-45,'#bc7759',10);}
 const tail=Math.round(Math.sin(t*(c.anger>20?10:2)+c.x)*2+(bellReaction&&c.id==='hoya'?Math.sin(bellAge*9)*5:0)+Math.sin((c.lifeEffect?.age||0)*12)*(c.lifeEffect?.tail||0));
 // Tail uses articulated segments, and is tucked around the sleeping body.
 if(sleep){const tailTwitch=c.state==='peek-face'?Math.round(Math.sin(t*4)*2):c.sleeping&&c.twitchKind==='tail'&&c.twitchUntil>world.time?4:0;oval(0,-6,18,9,p.shade);oval(-1,-8,16,9,p.fur);oval(7,-3-tailTwitch,12,4,p.dark);oval(7,-4-tailTwitch,10,3,p.shade);}
 else{rect(10,-13,8,6,p.shade);rect(16,-18+tail,6,10,p.fur);rect(18,-23+tail,5,8,p.fur);rect(18,-25+tail,4,4,p.dark);rect(18,-17+tail,2,6,p.light);
 oval(0,-11+breath,walk&&!front?16:12,walk&&!front?9:13,p.shade);oval(-1,-13+breath,walk&&!front?15:11,walk&&!front?8:12,p.fur);oval(-3,-9,7,walk&&!front?6:10,p.light);
 if(walk){for(let i=0;i<4;i++){if(chase){const phase=c.age*15+(i===0||i===3?0:Math.PI),x=-9+i*5-Math.round(Math.sin(phase)*4),lift=Math.round(Math.max(0,Math.cos(phase))*4);rect(x,-5-lift,4,7,i%2?p.fur:p.shade);rect(x,1-lift,5,2,p.light);}else{const phase=c.age*11+i*Math.PI*.8,x=-9+i*5,dy=Math.round(Math.sin(phase)*2);rect(x,-5,4,7+dy,i%2?p.fur:p.shade);rect(x,1+dy,5,2,p.light);}}}
 else if(knead){const press=Math.sin(c.age*6);rect(-16,-8,5,8+press*2,p.fur);rect(-10,-8,5,8-press*2,p.fur);rect(-17,press*2,7,3,p.light);rect(-11,-press*2,7,3,p.light);rect(4,0,7,3,p.light);}
 
 else if(['curious-radio','curious-picture','curious-lamp'].includes(c.state)){const arc=Math.sin(c.age*5.2);rect(-8,-9,5,11,p.fur);rect(3,-9,5,11,p.fur);line(8,-15,15+arc*2,-29-Math.abs(arc)*3,p.fur,5);oval(16+arc*2,-30-Math.abs(arc)*3,4,3,p.light);if(c.state==='curious-radio'&&Math.floor(c.age*2)%2===0)label('♪',18,-42,'#8d7c67',7);else if(c.state==='curious-picture')line(17,-38,22,-41,'#b7a47f',1);else if(c.state==='curious-lamp')line(17,-38,23,-35,'#d5ad69',1);}
 else if(play){rect(-13,-10-cycle*3,6,5,p.light);rect(7,-12+cycle*3,7,5,p.light);rect(-9,-2,7,3,p.light);rect(4,-2,7,3,p.light);}
 else{rect(-9,-9,5,11,p.fur);rect(4,-9,5,11,p.fur);rect(-10,0,7,3,p.light);rect(3,0,7,3,p.light);}if(litterKick){const kick=Math.sin(c.age*18);rect(-14,-8-kick*3,7,5,p.light);rect(8,-8+kick*3,7,5,p.light);}}
 if(c.state==='drink'){oval(-9,-20,8,11,p.shade);oval(-11,-21,7,10,p.fur);poly([[-16,-14],[-8,-16],[-5,-8],[-12,-5]],p.light);rect(-18,-9,6,10,p.fur);rect(-19,0,7,3,p.light);}
 let hx=sleep?-9:front?0:walk?-11:-4,hy=sleep?-9:walk?-22+Math.abs(cycle):-26+breath;if(c.state==='watch-bird'){hy-=4;hx+=Math.sin(c.age*1.6)*2;}if(rub){hx-=2;hy+=Math.sin(c.age*2.5)*2;}if(knead){hx=-7;hy=-22+Math.sin(c.age*6)*.8;}if(hello){hx+=Math.sin(c.age*2)*1.5;hy-=2;}if(c.state==='peek-face'){const peek=c.peekAmount||0;if(c.peekSpot==='tree'){hx=-7+peek*12;hy=-16-peek*3;}else{hx=-2+peek*3;hy=-9-peek*17;}}if(groomingPair){hx=-11;hy=-20+Math.sin(c.age*7);}
 if(c.state==='eat'){hx=-8;hy=-13+Math.sin(c.age*10)*1.5;}if(c.state==='drink'){hx=-19;hy=-33+Math.sin(c.age*9)*.7;}
 g.save();g.translate(Math.round(hx),Math.round(hy));
 const earTwitch=c.lifeEffect?.ear?Math.round(Math.sin(c.lifeEffect.age*27)*c.lifeEffect.ear):sleep&&c.interrupts===1&&c.age<1?Math.round(Math.sin(c.age*30)*2):c.sleeping&&c.twitchKind==='ear'&&c.twitchUntil>world.time?-3:0;
 poly([[-12,-5],[-12,-15+earTwitch],[-5,-11],[5,-11],[11,-15+(c.lifeEffect?.ear>=6?-earTwitch:0)],[12,-4]],p.shade);
 poly([[-11,-6],[-10,-13+earTwitch],[-4,-9]],p.dark);poly([[5,-9],[10,-13],[11,-5]],p.dark);
 poly([[-10,-8],[-10,-11+earTwitch],[-7,-9]],p.ear);poly([[7,-9],[9,-11],[10,-7]],p.ear);
 oval(0,-2,p.art==='hoya'?14:13,p.art==='hoya'?11:10,p.fur);rect(-13,-5,2,7,p.shade);rect(11,-4,2,6,p.shade);
 if(p.coat)MyCats.markings(p,oval,rect);else if(p.art==='lumi'){oval(0,-1,10,8,p.dark);rect(-12,2,3,3,p.fur);rect(10,2,3,3,p.fur);rect(-9,8,18,2,p.light);rect(-7,10,14,2,p.light);rect(-4,12,8,2,p.fur);}else{oval(0,4,11,5,p.light);rect(-7,-10,14,2,'#e9c38b');rect(-4,-9,2,3,p.shade);rect(2,-9,2,3,p.shade);}
 const celebrating=world.rewardFood?.phase==='celebrate'&&world.rewardFood.targets.includes(c.id),teethSmile=c.rewardTeethUntil>world.time,shut=(bellReaction&&(c.id==='lumi'?bellAge>.28&&bellAge<.47:bellAge>.38&&bellAge<.96))||wonders.grooming(c)>=0||sleep&&c.state!=='peek-face'||rub||knead||groomingPair||c.state==='peek-kiss'||c.petGlow>0||(t%5.7<.14),angry=c.state==='angry'||c.state==='annoyed'||c.state==='bite-warning',tracksMosquito=world.mosquito&&!world.wolf&&!c.sleeping&&!c.jump&&!c.level&&!c.goal&&['idle','sit'].includes(c.state),lookScale=front?1:-c.facing,lookX=tracksMosquito?clamp(Math.round((world.mosquito.x-c.x)/35),-2,2)*lookScale:0,lookY=tracksMosquito?clamp(Math.round((world.mosquito.y-(feet+hy-2))/38),-1,1):0;
 for(const x of [-7,4]){if(celebrating||stretching||teethSmile){line(x-2,0,x+1,-3,p.dark,2);line(x+1,-3,x+4,0,p.dark,2);}else if(shut){line(x,-1,x+3,-1,p.art==='lumi'?'#312f30':'#796043');rect(x-1,-2,1,1,p.dark);}else if(p.coat==='white'){
   const cx=x+2;
   oval(cx,-1,3.5,4,'#76635e');oval(cx,-1,3,3,'#9fc6ca');
   oval(cx+lookX*.5,-1+lookY,2,3,'#514445');rect(cx-2,-3,2,2,'#fffdf6');
  }else{rect(x-1,-4,6,6,p.art==='lumi'?'#514846':'#79664c');rect(x,-4,4,5,p.eye);rect(x+1+lookX,-3+lookY,2,4,'#364445');rect(x,-4,2,2,'#fff6db');if(angry)line(x-1,-5,x+4,-2,p.dark,2);}}
 if(c.state==='bite-warning'){rect(-3,4,7,5,'#694747');rect(-2,4,2,2,'#fff4df');rect(2,4,2,2,'#fff4df');}rect(-1,2,3,2,p.nose);if(celebrating||stretching){poly([[-4,5],[4,5],[4,8],[1,11],[-2,11],[-4,8]],'#6e4c49');rect(-2,5,4,1,'#fff3dc');}else{rect(0,4,1,2,p.dark);rect(-2,6,2,1,p.dark);rect(1,6,2,1,p.dark);}
 if(c.state==='peek-kiss'){oval(0,7,3,2,'#b56e79');rect(-1,7,2,3,'#e9a0a2');}
 if(groomingPair){const lick=Math.max(0,Math.sin(c.age*10))*6;rect(-11-lick,4,5+lick,3,'#db8692');}
 if(c.state==='drink'){const lick=2+Math.max(0,Math.sin(c.age*15))*4;rect(-2,6,4,lick,'#d95067');oval(0,6+lick,2,1,'#f38b9a');}
 if(c.rewardTeethUntil>world.time){
  oval(0,7,9,5,'#6d4b48');oval(0,6,7,3,'#fffdf1');
  line(-6,6,6,6,'#e7b8ad');line(-6,7,6,7,'#d9d4c9');
  for(const px of [-4,0,4])line(px,4,px,9,'#dedbd1');
  oval(-7,4,2,2,'#d99e91');oval(7,4,2,2,'#d99e91');rect(8,2,2,2,'#fff9d5');
 }
 line(-9,4,-16,3,'#f8e9cc');line(-9,6,-15,7,'#f8e9cc');line(9,4,16,3,'#f8e9cc');line(9,6,15,7,'#f8e9cc');
 if(g.canvas===canvas){
  if(festiveTree)drawChristmasHat(0,-11);
  if(pumpkinHat)pumpkin(0,-14);
  if(redScarf){
   rect(-9,9,19,4,'#bb4237');rect(4,11,5,8,'#a73330');rect(4,17,5,2,'#ebba62');
  }
 }
 if(c.petGlow>0){rect(-10,3,3,2,'#d89e8d');rect(8,3,3,2,'#d89e8d');}g.restore();wonders.drawPaw(g,c,p);g.restore();if(litterKick){const progress=clamp(c.age/1.15,0,1);for(let i=0;i<5;i++){const phase=clamp(progress*1.35-i*.08,0,1),x=c.x-12-phase*(12+i*4),y=feet-3-Math.sin(phase*Math.PI)*(5+i%3*3)+phase*12;oval(x,y+1,2+(i===0),2,'#957954');oval(x,y,2+(i===0),1,'#f2d69a');}if(world.litterDebug&&!c.litterParticlesLogged){world.traceLitter('particlesStarted');c.litterParticlesLogged=true;}}
 if(c.state==='furniture-hammock')label('z z',c.x+17,feet-20-Math.sin(t*2)*2,'#657b6e',8);
 if(c.sleeping){label('z'.repeat(2+Math.floor(t%3)),c.x+17,feet-20-Math.sin(t*2)*2,'#8e927c',7);drawDream(c,feet);const seasonal=world.seasonalBedStatus();if(seasonal.active&&world.isCatOnOwnBed(c)){if(seasonal.type==='cool'){const drift=Math.sin(t*1.8);snowflake(c.x-21+drift,feet-30-drift*2,4,'#4f91ad');snowflake(c.x-30-drift*2,feet-20-Math.sin(t*1.4)*2,2,'#72aec2');snowflake(c.x+24+drift*2,feet-31-Math.sin(t*1.6+1)*2,2,'#72aec2');}else label('♨',c.x-18,feet-24-Math.sin(t*1.8)*2,'#b45f47',9);}}
 if(c.lifeEffect?.glyph)label(c.lifeEffect.glyph,c.x+17,feet-42-Math.sin(c.lifeEffect.age*4)*3,'#a77a71',9);
 if(hello)label('♡',c.x+19,feet-43-Math.sin(c.age*2)*2,'#c58f86',8);if(c.state==='peek-kiss'){label('♡',c.x+21,feet-42-Math.sin(c.age*5)*3,'#c47d84',12);label('♥',c.x-19,feet-40-Math.sin(c.age*4)*3,'#dc9b96',7);}
 if(c.foodMouseAngryUntil>world.time)label('!!',c.x+21,feet-50-Math.sin(t*9)*1.5,'#b54d44',12);if(c.state==='turn-look')label('?',c.x+17,feet-38,'#8a825f',9);
 if(['annoyed','angry'].includes(c.state))label(c.id==='lumi'?'…':'!',c.x+17,c.y-35,'#b97963',9);
 if(c.state==='litter-wait'){oval(c.x+14,feet-39,4,3,'#9b9a91');oval(c.x+20,feet-44,3,2,'#aaa99f');oval(c.x+25,feet-48,2,2,'#bbb9ae');}
 if(world.selected===c.id&&zoom<1.1){rect(c.x-2,feet+7,4,1,'#798b71');}
}
function bowl(x,y){oval(x,y+1,8,3,'#8c745449');rect(x-8,y-4,16,5,'#a2b6ad');rect(x-6,y+1,12,2,'#78938c');oval(x,y-4,8,3,'#d6dfc9');oval(x,y-4,6,2,'#a08054');for(let i=0;i<4;i++)rect(x-5+i*3,y-5+i%2,2,1,'#d2ac71');}
function bowlFront(x,y){rect(x-7,y,14,3,'#78938c');line(x-6,y,x+6,y,'#bacbc1');oval(x,y+2,7,2,'#6f817c55');}
function rewardFoodFront(x,y,kind){if(kind==='can'||kind==='fishOil'){rect(x-8,y-2,16,3,kind==='fishOil'?'#c5aa69':'#a9b7ad');oval(x,y+1,9,2,kind==='fishOil'?'#a78a57':'#7e958b');}else if(kind==='fish')line(x-8,y,x+6,y,'#b8795b',2);else line(x-7,y+1,x+7,y+1,'#aa8f5b',2);}
function rewardFood(x,y,kind){g.save();g.translate(Math.round(x),Math.round(y));if(kind==='fish'){poly([[-10,-3],[-4,-7],[5,-7],[10,-3],[5,1],[-4,1]],'#c78e69');poly([[-10,-3],[-15,-8],[-15,2]],'#b8795b');rect(5,-5,2,2,'#fff1cf');rect(6,-5,1,1,'#5b5044');}else if(kind==='can'||kind==='fishOil'){oval(0,-9,9,3,'#e9d6b3');rect(-9,-9,18,10,kind==='fishOil'?'#c4aa71':'#a9b7ad');rect(-7,-6,14,5,kind==='fishOil'?'#f1d273':'#d39a73');oval(0,1,9,3,kind==='fishOil'?'#a78a57':'#7e958b');rect(-3,-5,6,3,'#f0d8ad');}else if(kind==='freezeDried'||kind==='dental'){oval(0,0,12,3,'#b39370');for(const [px,py] of [[-7,-5],[0,-7],[6,-4],[-1,-2]])rect(px,py,kind==='dental'?5:4,kind==='dental'?4:3,kind==='dental'?'#eee1b0':'#bc8159');}else{poly([[-11,-2],[-7,-9],[0,-7],[7,-10],[11,-3],[7,2],[-7,2]],kind==='silvervine'?'#b2c17c':'#d4b477');for(const [px,py] of [[-5,-5],[1,-3],[6,-6]])oval(px,py,2,2,kind==='silvervine'?'#548b60':'#7f9972');line(-3,-1,4,-8,'#6e8a65',2);}g.restore();}
function feather(x,y,t){line(x,y,x+13,y-27,'#796b59');line(x+13,y-27,x+21,y-39,'#b7956e',2);poly([[x,y-6],[x-6,y-10],[x-10,y-5],[x-7,y+3],[x-2,y+4]],'#c38c77');poly([[x,y-5],[x+3,y-10],[x+7,y-7],[x+6,y],[x,y+4]],'#a2b4a0');line(x,y-5,x-5,y+5,'#e9d7ac');}
function drawFloatingSymbol(symbol,x,y,scale=1){
 if(symbol==='♥'){
  poly([[0,2],[-4,-2],[-4,-5],[-2,-6],[0,-4],[2,-6],[4,-5],[4,-2]]
   .map(([dx,dy])=>[x+dx*scale,y+dy*scale]),'#c78880');
 }else label(symbol,x,y,symbol==='♪'?'#8d7c67':'#c5a15c',9*scale);
}
function drawVisitorReaction(t){
 if(!visitorWindowOpen())return;
 const reaction=lifeRoom.visitorInWindow();
 if(!reaction?.symbol)return;
 const {symbol,age,opacity}=reaction;
 const offsets=symbol==='♥'?[[-14,2],[0,-7],[14,3]]:[[-10,0],[10,-7]];
 g.save();
 g.globalAlpha=opacity;
 for(const [dx,dy] of offsets){
  drawFloatingSymbol(symbol,VISITOR_WINDOW_X+dx,visitorWindowY(t)-23+dy-age*14,1.5);
 }
 g.restore();
}
function render(dt){syncRain();g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over';g.clearRect(0,0,canvas.width,canvas.height);if(drag?.type==='flower-water')updateFlowerFlow(drag);wonders.update(world,dt);sunflowerBloom+=(Number(!world.outdoorNight)-sunflowerBloom)*Math.min(1,dt*3);sunflowerDroop+=(world.flowerDroop()-sunflowerDroop)*Math.min(1,dt*2);const peekCat=world.hidePlay?.phase==='kiss'?world.cats.find(c=>c.id===world.hidePlay.id):null,target=world.close?3.3:peekCat?3.2:1;zoom+=(target-zoom)*Math.min(1,dt*5);const closeCat=world.cats.find(c=>c.id===world.close),cameraCat=closeCat||peekCat,fx=cameraCat?cameraCat.x:120-ROOM_SHIFT_X,fy=cameraCat?cameraCat.y-19:160;focus.x+=(fx-focus.x)*Math.min(1,dt*5);focus.y+=(fy-focus.y)*Math.min(1,dt*5);
 g.imageSmoothingEnabled=false;g.save();g.translate(view.cx,view.cy);g.scale(zoom,zoom);g.translate(-focus.x,-focus.y);room(elapsed);drawVisitorReaction(elapsed);if(world.storm){const flash=world.storm.flashAge,light=Math.max(0,1-flash/.2)*.7+Math.max(0,1-Math.abs(flash-.3)/.16)*.24;g.globalAlpha=light*.077;rect(view.left,view.top,view.width,view.height,'#fff1d5');g.globalAlpha=1;}drawGecko();drawMosquito();drawLitter();const layers=world.cats.filter(c=>c!==closeCat).map(c=>lifeRoom.pose(c)).map(c=>({depth:catDepth(c),draw:()=>drawCat(c,elapsed)}));if(world.displayed('tree')){
  layers.push({depth:235,draw:drawWoodenTree});
 }
 layers.push({depth:258,draw:catTree},{depth:278,draw:drawCareObjects},{depth:world.fountain.y,draw:drawFountain});for(const food of world.foods){layers.push({depth:food.y-.35,draw:()=>bowl(food.x,food.y)},{depth:food.y+.35,draw:()=>bowlFront(food.x,food.y)});}if(world.rewardFood){const food=world.rewardFood;layers.push({depth:food.y-.35,draw:()=>rewardFood(food.x,food.y,food.kind)},{depth:food.y+.35,draw:()=>rewardFoodFront(food.x,food.y,food.kind)});}if(world.critter?.kind!=='food-mouse')layers.push({depth:world.critter?.y||0,draw:drawCritter});layers.sort((a,b)=>a.depth-b.depth).forEach(layer=>layer.draw());drawFlies(elapsed);drawWetFootprints();if(world.social?.phase==='active')label('♡',141,222-(world.social.age%2.5)*5,'#c58f86',9);if(world.toy)feather(world.toy.drawX??world.toy.x,world.toy.drawY??world.toy.y,elapsed);if(world.critter?.kind==='food-mouse')drawCritter();if(closeCat)drawCat(lifeRoom.pose(closeCat),elapsed);drawAmbulance();g.restore();
 for(const p of particles){p.y-=dt*14;p.life-=dt;g.globalAlpha=Math.min(1,p.life);drawFloatingSymbol(p.kind==='heart'?'♥':'✦',p.x,p.y);}g.globalAlpha=1;particles=particles.filter(p=>p.life>0);
 if(drag?.type==='scoop'){line(drag.x,drag.y-17,drag.x,drag.y,'#947a59',3);rect(drag.x-6,drag.y,13,9,'#8eaaa5');for(let i=-3;i<5;i+=3)line(drag.x+i,drag.y+2,drag.x+i,drag.y+7,'#e8dec5');if(drag.session)label(`${drag.session.progress}/${drag.session.required}`,drag.x-14,drag.y-5,'#45523c',10);}if(drag?.inside&&drag.type==='food')bowl(drag.x,drag.y);if(drag?.type==='flower-water'){g.save();g.globalAlpha=drag.inside?1:.65;g.translate(drag.x,drag.y);rect(-10,-6,17,13,'#8ca9a0');oval(-2,-6,9,3,'#d9e2c9');line(6,-3,15,-10,'#79958b',3);line(-8,-3,-12,-8,'#79958b',2);if(drag.flowStartedAt!==null&&flowerRemaining(drag)>0){for(let i=0;i<4;i++){const y=(performance.now()/65+i*7)%27;rect(13+i%2*3,-8+y,2,4,'#9fd5da');}}g.restore();}
}
function drawDialogPortraits(){
 if(dailyCloseUp){
  drawDailyCloseUp(dailyCloseUp);
  return;
 }
 const body=roomDialog.open?dialogBody:$('daily-card').open?$('daily-body'):null;
 const portrait=body?.querySelector('canvas[data-portrait]');
 if(!portrait)return;
 const roomContext=g;
 g=portrait.getContext('2d');
 try{
  g.clearRect(0,0,portrait.width,portrait.height);
  const cats=portrait.dataset.portrait==='care'?world.cats.filter(c=>c.id===dialogPatient):world.cats;
  cats.forEach((c,index)=>{
   const example={...c,x:cats.length===1?64:38+index*52,y:48,z:0,lift:0,level:0,jump:null,fountainMasked:true};
   if(portrait.dataset.portrait==='care')drawCareCat(example,elapsed);
   else drawCat({...example,state:'curious-hello',sleeping:false,health:null},elapsed);
  });
 }finally{g=roomContext;}
}
function notify(text,duration=3.5){if(!text)return;$('note').textContent=MyCats.text(text);$('note').classList.add('visible');noteUntil=elapsed+duration;}
function showBellGain(amount){if(!amount||typeof document.createElement!=='function')return;const host=$("reward-open"),node=document.createElement("span");if(!host?.appendChild)return;node.className="bell-gain";node.textContent=`🔔 +${amount}`;node.setAttribute('aria-label',`獲得 ${amount} 枚鈴鐺`);node.onanimationend=()=>node.remove?.();host.appendChild(node);}
function save(){if(MyCats.pending)return;try{playStorage.setItem('lumi-hoya-room-v1',JSON.stringify({...world.snapshot(),phase18Bells:true,alive:lifeRoom.snapshot(),savedAt:awaySince??Date.now()}));}catch{if(!save.warned){notify('此瀏覽器無法儲存，進度僅保留到本次結束。');save.warned=true;}}}
const roomDialog=$('room-dialog'), dialogTitle=$('room-dialog-title'), dialogBody=$('room-dialog-body');
const lifeRoom=new LifeRoom(saved,{
 world,byId:$,dialog:roomDialog,body:dialogBody,notify,save,hud,haptic,sound,text:makeText,button:actionButton,setFooterCard,
 open(title){dialogPatient=null;openRoomDialog(title);},
 syncNight(){if(world.isGoodnightMode){stopRain(true);stopThunder();}syncAudioToGameState();syncRain();}
});
let dialogPatient=null,dialogSignature='',dailyCardDate=null;
roomDialog.addEventListener('close',()=>{dialogPatient=null;dialogSignature='';});
function setFooterCard(id,open){
 const card=$(id+'-card');
 if(open&&!card.open)card.showModal();
 if(!open&&card.open)card.close();
}
function isBackdropTap(card,event){
 if(event.target!==card)return false;
 const {left,right,top,bottom}=card.getBoundingClientRect();
 return event.clientX<left||event.clientX>=right||event.clientY<top||event.clientY>=bottom;
}
for(const card of document.querySelectorAll('dialog.bottom-sheet')){
 let pressedOnBackdrop=false;
 card.addEventListener('pointerdown',event=>{pressedOnBackdrop=isBackdropTap(card,event);});
 card.addEventListener('click',event=>{
  if(pressedOnBackdrop&&isBackdropTap(card,event))card.close();
  pressedOnBackdrop=false;
 });
 card.addEventListener('close',()=>{pressedOnBackdrop=false;});
}
function makeText(tag,text,className){
 const el=document.createElement(tag);
 el.textContent=MyCats.text(text);
 if(className)el.className=className;
 return el;
}
function actionButton(text,run,className){
 const button=makeText('button',text,className);
 button.type='button';button.onclick=run;
 return button;
}
function openRoomDialog(title,keepShop=false){
 roomDialog.removeAttribute('data-visitor-result');
 dialogTitle.textContent=MyCats.text(title);
 if(!keepShop)closeRewardPanel();
 closePaintingPanel();
 if(!roomDialog.open)roomDialog.showModal();
}
function showCare(id){
 dialogPatient=id;dialogSignature='';
 openRoomDialog(`照護 ${defs[id].name}`);
 renderCare();
}
function renderCare(){
 if(!dialogPatient||!roomDialog.open)return;
 const patient=world.cats.find(c=>c.id===dialogPatient),step=patient.health.careStep;
 const seconds=Math.max(0,Math.ceil((patient.health.restUntil-Date.now())/1000));
 const remaining=world.careAllowance();
 const signature=[patient.health.sick,step,seconds,remaining,world.bells>=HEALTH_RULES.skipPrice].join('/');
 if(signature===dialogSignature)return;
 dialogSignature=signature;
 if(!patient.health.sick){
  dialogBody.replaceChildren(makeText('p',`${defs[patient.id].name} 恢復精神了。`),actionButton('回到房間',()=>roomDialog.close(),'dialog-primary'));
  return;
 }
 const scene=document.createElement('canvas');
 scene.width=128;scene.height=53;scene.className='dialog-art';scene.dataset.portrait='care';scene.setAttribute('aria-hidden','true');
 const copy=step===0?(patient.id==='lumi'?'Lumi 想先喝水。':'把水放近 Hoya。')
  :step===3?`牠在安靜休息，還有 ${seconds} 秒。`:CARE_STEPS[step-1].text[patient.id];
 const steps=document.createElement('ol');
 steps.className='care-steps';
 CARE_STEPS.forEach(({label},index)=>{
  const row=makeText('li',label);
  row.dataset.complete=String(index<Math.min(step,2));
  if(index===step||step===3&&index===2)row.setAttribute('aria-current','step');
  steps.append(row);
 });
 const nodes=[scene,makeText('p',copy,'dialog-result'),steps,makeText('p','三步照護免費，鈴鐺 0 枚。','dialog-muted')];
 if(remaining)nodes.push(makeText('p',`本週前兩次計數剩 ${remaining} 次。`,'dialog-muted'));
 if(step<3){
  nodes.push(actionButton(CARE_STEPS[step].label,()=>{
   if(world.advanceCare(patient.id,step)){save();hud();}
  },'dialog-primary'));
 }
 const skip=actionButton('跳過照護（20 鈴鐺）',()=>{
   if(world.skipCare(patient.id)){save();hud();}
  },'dialog-secondary');
 skip.disabled=world.bells<HEALTH_RULES.skipPrice;
 nodes.push(skip);
 dialogBody.replaceChildren(...nodes);
}
const DAILY_CHOICE_VISUALS={
 sun:{symbol:'☀',pose:'curious-sun'},
 moon:{symbol:'☾',pose:'sit'},
 window:{symbol:'▥',pose:'sit'},
 touch:{symbol:'♥',pose:'pet-happy'},
 blanket:{symbol:'▤',pose:'lounge'},
 song:{symbol:'♪',pose:'lounge'}
};
const dailyCard=$('daily-card');
const dailyPortraitDurationMs=2500;
let dailyCloseUp=null;
function drawDailyCloseUp({face,catId,visual,startedAt}){
 const roomContext=g,pose=visual.pose;
 const age=(performance.now()-startedAt)/1000;
 const reclining=pose==='curious-sun'||pose==='lounge';
 const front=pose==='pet-happy'||pose==='wake-stretch';
 g=face.getContext('2d');
 try{
  g.clearRect(0,0,face.width,face.height);
  drawCat({
   id:catId,state:pose,age,
   x:reclining?31:front?22:26,y:reclining?34:49,
   facing:-1,z:0,lift:0,fountainMasked:true,goal:'portrait',
   petGlow:pose==='pet-happy'?.6:0
  },age);
 }finally{g=roomContext;}
}
function clearDailyCloseUp(){
 if(!dailyCloseUp)return;
 clearTimeout(dailyCloseUp.timer);
 dailyCloseUp=null;
 delete dailyCard.dataset.closeUp;
}
function showDailyCloseUp(result,visualKey,outcome){
 const visual=DAILY_CHOICE_VISUALS[visualKey]||DAILY_CHOICE_VISUALS.quiet;
 const face=document.createElement('canvas'),content=document.createElement('div');
 face.width=44;face.height=42;
 face.setAttribute('aria-hidden','true');
 content.className='daily-close-up';
 const symbol=makeText('span',visual.symbol,'daily-close-up-symbol');
 symbol.setAttribute('aria-hidden','true');
 const letters=[...outcome];
 const line=makeText('p',letters.length<=20?outcome:letters.slice(0,19).join('')+'…');
 line.setAttribute('role','status');
 content.append(face,symbol,line);
 const body=$('daily-body');
 body.replaceChildren(content);
 body.scrollTop=0;
 dailyCard.dataset.closeUp='';
 dailyCloseUp={face,catId:result.id,visual,originalOutcome:result.outcome,startedAt:performance.now(),timer:setTimeout(()=>{
  clearDailyCloseUp();
  if(dailyCard.open)renderDaily(true);
 },dailyPortraitDurationMs)};
 drawDailyCloseUp(dailyCloseUp);
}
dailyCard.addEventListener('close',()=>{if(!dailyCard.open)clearDailyCloseUp();});
function dailyCardStory(index,now){
 const {time,options}=world.dailyStory(index,now);
 const night=world.dailyChoices.night??world.outdoorNight;
 const stories=[
  {line:night?'窗邊的月光':'窗邊一小塊陽光',
   lumi:night?['陪 Lumi 看月亮','Lumi 眼裡有月光。','moon']:['陪 Lumi 曬太陽','Lumi 在暖光裡翻身。','sun'],
   hoya:['摸摸 Hoya','Hoya 靜靜靠著你。','touch']},
  {line:'窗外的細風聲',lumi:['陪 Lumi 看窗外','Lumi 豎耳望向窗外。','window'],hoya:['摸摸 Hoya','Hoya 放鬆了下來。','touch']},
  {line:'雨點般的小呼吸',lumi:['哼歌給 Lumi','Lumi 團成一團。','song'],hoya:['替 Hoya 折毯子','Hoya 選了最平的一角。','blanket']}
 ];
 const story=stories[index];
 return {time,line:story.line,options:options.map(([, ,id])=>story[id])};
}
function renderDaily(focus=false){
 clearDailyCloseUp();
 const now=Date.now(),day=world.dailyChoiceStatus(now),count=day.answers.length;
 dailyCardDate=day.date;
 dailyCard.dataset.night=String(world.outdoorNight);
 $('daily-progress').textContent=count+'/3';
 const completed=count===3,story=completed?null:dailyCardStory(count,now),nodes=[];
 const heading=makeText('h3',completed?'今日已完成':story.time+' · '+story.line);
 heading.tabIndex=-1;
 if(completed){
  const summary=document.createElement('div'),scene=document.createElement('canvas');
  summary.className='daily-complete';
  scene.width=128;scene.height=53;scene.className='daily-portrait';scene.dataset.portrait='daily';scene.setAttribute('aria-hidden','true');
  summary.append(heading,scene);
  const reward=makeText('p','鈴鐺 +15 · 兩貓親密各 +1','daily-reward');
  reward.title='親密上限 10';
  nodes.push(summary,reward);
 }else{
  const options=document.createElement('div');
  options.className='footer-card-options';
  for(const [index,[label,outcome,visual]] of story.options.entries()){
   options.append(actionButton(label,()=>{
    const answeredAt=Date.now();
    if(world.dailyChoiceStatus(answeredAt).date!==day.date){renderDaily(true);return;}
    const result=world.answerDailyChoice(count,index,answeredAt);
    if(!result)return;
    if(count===0)day.night=world.outdoorNight;
    haptic('decision',9);
    lifeRoom.rememberCat(result.id);
    save();hud();showDailyCloseUp(result,visual,outcome);
   },'footer-card-choice'));
  }
  nodes.push(heading,options);
 }
 if(count){
  const history=document.createElement('ul');
  history.className='daily-history';
  day.answers.forEach((choice,index)=>{
   const {time,options}=dailyCardStory(index,now),[label,outcome]=options[choice];
   const item=document.createElement('li');
   item.append(makeText('strong',time+' · '+label),makeText('p',outcome));
   history.append(item);
  });
  nodes.push(history);
 }
 const body=$('daily-body');
 body.replaceChildren(...nodes);
 body.scrollTop=0;
 if(focus)heading.focus({preventScroll:true});
}
$('daily-open').onclick=()=>{renderDaily();setFooterCard('daily',true);};
$('bell-rate-open').onclick=()=>setFooterCard('bell-rate',true);
$('bell-rate-pet').textContent=CatRoom.ACTIONS.PET_BELLS.bells;
$('bell-rate-play').textContent=CatRoom.ACTIONS.PLAY_WAND.bells;
const collectionEntries=Object.entries(COLLECTIONS).filter(([,item])=>!item.festival);
const productIcons={fireworks:'✳',pumpkins:'🎃',pumpkinHat:'🎃',scarf:'🧣',doorway:'福',crackers:'🧨',couplets:'春',lanterns:'🏮',lunarSet:'福',snow:'❄',christmasTree:'🎄',stocking:'🧦',tree:'▥',bed:'▤',hammock:'⌣',projector:'✦',photos:'▧',fish:'🐟',can:'🥫',catnip:'🌿',silvervine:'🍃',fishOil:'💧',freezeDried:'🍖',dental:'🦷'};
function productButton(id,name,price){
 const button=actionButton('',null),info=makeText('span',name),status=makeText('small',`${price} 枚鈴鐺`);
 const icon=makeText('i',productIcons[id]);
 icon.setAttribute('aria-hidden','true');
 info.append(status);button.append(icon,info);
 return button;
}
const collectionButtons=Object.entries(COLLECTIONS).map(([id,item])=>{
 const button=productButton(id,item.name,item.price);
 button.dataset.collection=id;
 button.onclick=()=>{
  if(world.ownsCollection(id)){
   world.toggleCollection(id);
   save();hud();closeRewardPanel();
   return;
  }
  if(world.purchaseCollection(id)){save();hud();closeRewardPanel();}};
 $(item.festival?'festival-items':'collection-items').append(button);
 return button;
});
for(const [id,item] of Object.entries(REWARD_FOODS)){
 const button=productButton(id,item.name,item.price);
 button.dataset.reward=id;
 $('treat-items').append(button);
}
const treatButtons=[...document.querySelectorAll('[data-reward]')];
function shopHud(){
 const active=world.ensureDailyBellRewards().activeInteractionBells;
 const rate=active>=20?'今日已領滿額 · 每次小獎勵 +1':`今日滿額獎勵 ${active}/20`;
 const progress=`${active}/20`;
 if($('bell-rate-count').textContent!==progress){
  $('bell-rate-count').textContent=progress;
  $('bell-rate-card-count').textContent=progress;
 }
 $('shop-bell-rate').textContent=rate;
 const day=world.dailyChoiceStatus();
 $('daily-count').textContent=`${day.answers.length}/3`;
 if(dailyCard.open&&(dailyCardDate!==day.date||(!day.answers.length&&dailyCard.dataset.night!==String(world.outdoorNight))))renderDaily();
 $('reward-open').setAttribute('aria-label',`開啟鈴鐺商店，目前 ${world.bells} 枚`);
 $('daily-open').disabled=!started;
 if($('reward-panel').hidden)return;
 const festival=CatRoom.festivalAt();
 const visitorList=$('shop-visitors');
 const records=lifeRoom.life.data.visitors;
 const signature=JSON.stringify(records);
 if(visitorList.dataset.records!==signature){
  visitorList.replaceChildren(lifeRoom.visitorCards());
  visitorList.dataset.records=signature;
 }
 const count=collectionEntries.filter(([id])=>world.ownsCollection(id)).length;
 const next=collectionEntries.find(([id])=>!world.ownsCollection(id));
 $('collection-count').textContent=`${count}/${collectionEntries.length}`;
 $('collection-progress').value=count;
 $('collection-next').textContent=next?`下一個　${next[1].name} · ${world.bells>=next[1].price?'可以入手':`還差 ${next[1].price-world.bells} 枚鈴鐺`}`:'永久收藏已集齊';
 collectionButtons.forEach(button=>{
  const id=button.dataset.collection,item=COLLECTIONS[id],owned=world.ownsCollection(id);
  const offSeason=item.festival&&item.festival!==festival;
  button.hidden=!!(item.free&&offSeason||item.bundle&&(offSeason||item.bundle.some(key=>world.ownsCollection(key))));
  button.disabled=!owned&&(offSeason||world.bells<item.price);
  button.dataset.owned=String(owned);
  if(owned)button.setAttribute('aria-pressed',String(world.displayed(id)));
  let status=`${item.price} 枚鈴鐺`;
  if(owned){
   const prefix=item.free?'免費 · ':item.festival?'已擁有 · ':'';
   status=prefix+(world.displayed(id)?'使用中 · 收起':'已收起 · 使用');
  }
  button.querySelector('small').textContent=status;
 });
 const bed=world.seasonalBedStatus(),remaining=Math.ceil((bed.expiresAt-Date.now())/86400000);
 $('bed-rental').disabled=bed.mode==='permanent'||(bed.mode!=='rental'&&world.bells<SEASONAL_BED_RENT);
 $('bed-rental-status').textContent=bed.mode==='permanent'?'已擁有永久睡墊':bed.mode==='rental'?`${bed.active?'使用中':'已收起'} · 剩 ${remaining} 天`:`${SEASONAL_BED_RENT} 枚鈴鐺 · 7 天`;
 $('painting-shop').disabled=world.bells<PAINTING_PRICE;
}
function healthHud(){
 const blocked=!!world.ambulance||!!world.rewardFood;
 const remaining=Math.max(0,Math.ceil((Math.min(...world.cats.map(cat=>cat.health.protectedUntil))-world.healthClock)/86400000));
 $('deworm-status').textContent=`${HEALTH_RULES.dropsPrice} 枚鈴鐺 · 3 天驅蟲保護${remaining?` · 尚有 ${remaining} 天`:''}`;
 $('deworm-buy').disabled=!started||blocked||world.cats.some(cat=>cat.health.sick||cat.health.hospital)||world.bells<HEALTH_RULES.dropsPrice;
 const patient=world.cats.find(c=>c.health.sick||c.health.hospital)||world.cats.find(c=>c.health.dizzy),alert=$('care-alert');
 alert.hidden=!started||!patient;alert.textContent=patient?MyCats.text(world.healthHint(patient)):'';alert.dataset.cat=patient?.id||'';
 treatButtons.forEach(b=>{b.disabled=blocked||world.cats.every(c=>world.careBlocked(c))||world.bells<REWARD_FOODS[b.dataset.reward].price;});
 renderCare();
 return patient;
}
const HUD_STATS={hunger:['飽足',20],mood:['心情',20],energy:['精力',20],bond:['親密',10],cleanliness:['潔淨',30]};
const statCells=Object.fromEntries([...document.querySelectorAll('.cat-status [data-stat]')].map(cell=>[cell.dataset.stat,cell]));
const catDetail=$('cat-detail');
let detailCat=null;
function setCatDetail(id){
 detailCat=id;
 catDetail.hidden=!id;
 if(id)$('cat-detail-name').textContent=MyCats.name(id)+' 的狀態';
 for(const button of document.querySelectorAll('[data-cat]'))button.setAttribute('aria-expanded',button.dataset.cat===id);
}
function showStatFeedback(event){
 for(const change of event.changes||[]){
  const cell=statCells[change.stat];
  if(!cell)continue;
  const delta=change.delta;
  const name=change.id==='shared'?'':MyCats.text(defs[change.id]?.name||'')+' ';
  cell.dataset.delta=name+(change.capped?'♥ +0 滿分囉！':(delta>0?'♥ +':'− ')+Math.abs(delta));
  cell.dataset.direction=delta>=0?'up':'down';
  cell.dataset.until=String(elapsed+1.6);
 }
 if(event.careDelta){const el=$('care-delta');el.textContent=(event.careDelta>0?'+':'')+event.careDelta;el.className=event.careDelta<0?'visible down':'visible';el.dataset.until=String(elapsed+1.6);}}

document.addEventListener('catschanged',()=>{
 if(detailCat)$('cat-detail-name').textContent=MyCats.name(detailCat)+' 的狀態';
 document.querySelectorAll('.cat-bubble').forEach(el=>delete el.dataset.line);
 for(const photo of polaroidFeature?.manager.state.photos||[])wallPreviews.delete(photo);
 notify('已儲存 · Lumi 和 Hoya');
 hud();
});
function updateStatHud(){
 const [lumi,hoya]=world.cats;
 const detail=detailCat===lumi.id?lumi:detailCat===hoya.id?hoya:null;
 for(const [stat,[label,max]] of Object.entries(HUD_STATS)){
  const cell=statCells[stat];
  if(Number(cell.dataset.until)<elapsed){
   delete cell.dataset.delta;delete cell.dataset.direction;delete cell.dataset.until;
  }
  if(stat==='cleanliness'){
   const value=Math.round(world.cleanliness);
   $('cleanliness-points').textContent=value;
   cell.setAttribute('aria-label',label+'（共用） '+value+'/'+max);
   continue;
  }
  const first=Math.round(lumi[stat]),second=Math.round(hoya[stat]);
  $(stat+'-points').textContent=first;
  $('hoya-'+stat+'-points').textContent=second;
  cell.setAttribute('aria-label',MyCats.text(label+' · Lumi '+first+'/'+max+'，Hoya '+second+'/'+max));
  if(detail){
   const value=Math.round(detail[stat]);
   $('detail-'+stat).value=value;
   $('detail-'+stat+'-points').textContent=value+'/'+max;
  }
 }
 if(detail){
  const water=$('detail-water');
  water.value=world.water;
  $('detail-water-points').textContent=water.value+'/'+water.max;
 }
}
function updateRoomHint(patient){
 const threatName=world.wolf&&({WOLF:'狼',DOG:'狗狗',BEAR:'熊'}[world.wolf.kind]||'動物'),rewardNames=world.rewardFood?(world.rewardFood.targets||[world.rewardFood.target]).map(id=>MyCats.name(id)).join(' 和 '):'';
 let message=world.storm?.thunderStarted&&!world.storm.curtainClosed&&!world.storm.ending?'外面打雷了！點窗簾拉上，牠們才敢出來 ☔':world.rewardFood?`${rewardNames} 正在享用獎勵小禮物 ♡`:world.wolf?(world.wolf.kind==='DOG'?(world.wolf.happy?'狗狗很開心，正在搖尾巴。':`摸摸窗外的狗狗 5 下 · 還差 ${5-world.wolf.hits} 下`):`點窗外的${threatName}！還差 ${5-world.wolf.hits} 下就能趕走`):world.close?'慢慢滑過額頭與身體 · 太快會讓牠不舒服':drag?drag.type==='flower-water'?'靠近花朵自動出水 · 移開暫停 · 放開收起':drag.type==='scoop'?'在右下角貓砂盆來回鏟，每次移除一坨':drag.type==='food'?'拖到地毯附近的地板，放開餵食':drag.type==='reward'?'放到空曠地板，綠色時放開':'羽毛移到跳台上，引牠一層一層跳':'';
 const flower=world.flowerCare;
 if(!drag&&!world.wolf&&!world.close&&!world.rewardFood&&!world.storm?.thunderStarted&&(flower.wetFloor||flower.fallenLeaves))message=flower.wetFloor&&flower.fallenLeaves?'點花盆下的水漬與旁邊的落葉花瓣，分別清理':flower.wetFloor?'點花盆下的水漬，擦乾地板':'點花盆旁的落葉和花瓣，把它們撿起';
 if(patient)message=patient.health.sick?'餵水、安撫、休息，三步照護免費（0 枚鈴鐺）。':'點上方照護提示，選取需要幫忙的貓咪。';
 const hint=$('context-hint');
 hint.hidden=!message;
 if(hint.textContent!==message)hint.textContent=message;
}
function hud(){updateStatHud();const care=world.careBreakdown();$('care-value').textContent=care.overall;$('care-lumi').textContent=care.lumi;$('care-hoya').textContent=care.hoya;const careDelta=$('care-delta');if(Number(careDelta.dataset.until)<elapsed){careDelta.className='';careDelta.textContent='';delete careDelta.dataset.until;}$('bells').textContent=Math.floor(world.bells);$('reward-open').disabled=!started||!!world.rewardFood||!!world.pendingTreat;document.querySelectorAll('[data-reward]').forEach(b=>{b.disabled=!!world.rewardFood||world.bells<REWARD_FOODS[b.dataset.reward].price;});document.querySelectorAll('[data-cat]').forEach(b=>{b.setAttribute('aria-pressed',b.dataset.cat===world.selected);b.disabled=!!world.close||!!world.rewardFood;});$('back').hidden=!world.close;for(const key of ['food','toy','scoop'])$(key).disabled=world.interacting||!started;shopHud();$('time-label').textContent=world.isGoodnightMode?'GOODNIGHT · 晚安模式':'有貓在的，都是好日子';$('clock').textContent=new Date().toLocaleTimeString('zh-TW',{hour:'2-digit',minute:'2-digit',hour12:false});$('night').setAttribute('aria-pressed',world.isGoodnightMode);const nightLabel=$('night').querySelector?.('span');const hour=new Date().getHours();if(nightLabel)nightLabel.textContent=world.isGoodnightMode?'晚安中':hour>=20||hour<6?'說晚安':'晚安燈';$('night').disabled=!started||!!world.close||!!world.rewardFood||(!world.isGoodnightMode&&hour>=6&&hour<20);$('night').title=world.isGoodnightMode?'開燈':'晚安燈 · 20:00–06:00';const flower=world.flowerCare,now=Math.max(Date.now(),flower.clock),lock=Math.max(0,Math.ceil((flower.lockedUntil-now)/1000)),due=now-flower.lastWateredAt>=CatRoom.FLOWER_RULES.intervalMs;const flowerDragging=drag?.type==='flower-water';$('flower-water').disabled=!flowerDragging&&(!started||world.interacting||lock>0);$('flower-status').textContent=flowerDragging?(flowerRemaining(drag)>0?`水量 ${Math.ceil(flowerRemaining(drag))} 秒`:'水用完了'):lock?`等 ${Math.floor(lock/60)}:${String(lock%60).padStart(2,'0')}`:due?'花口渴了':`約 ${Math.max(1,Math.ceil((CatRoom.FLOWER_RULES.intervalMs-(now-flower.lastWateredAt))/60000))} 分`;$('flower-water').title=lock?'澆太多了，等倒數結束再澆':'拖水壺靠近花朵，自動出水最多 3 秒';$('flower-repair').disabled=!started||world.interacting||!world.flowerDamaged(now)||world.bells<10;$('flower-repair-status').textContent=world.flowerDamaged(now)?(world.bells<10?'鈴鐺不足 · 10 枚鈴鐺':'10 枚鈴鐺 · 髒亂需自行清理'):'花已恢復';updateRoomHint(healthHud());}
function reportAudioFailure(error,mode,src){
 console.error('[Lumi & Hoya audio]',{error:error?.name||'Error',message:error?.message||String(error),mode,src});
}
function playRoomMusic(){
 try{
  bgmMedia.play()?.catch(error=>{
   if(error.name!=='AbortError')reportAudioFailure(error,AUDIO_MODE.NORMAL,bgmMedia.currentSrc);
  });
 }catch(error){reportAudioFailure(error,AUDIO_MODE.NORMAL,bgmMedia.currentSrc);}
}
function prepareDangerTrack(context){
 if(dangerBuffer||dangerLoad)return;
 dangerLoad=fetch(dangerTrack).then(response=>{
  if(!response.ok)throw new Error('Could not load threat audio ('+response.status+')');
  return response.arrayBuffer();
 }).then(data=>(audio||context).decodeAudioData(data)).then(buffer=>{
  dangerBuffer=buffer;
 }).catch(error=>reportAudioFailure(error,AUDIO_MODE.THREAT,dangerTrack)).finally(()=>{dangerLoad=null;});
}
function startDangerLoop(){
 // AudioBuffer playback shares the context unlocked by the player's first tap.
 const source=audio.createBufferSource(),gain=audio.createGain();
 source.buffer=dangerBuffer;
 source.loop=true;
 gain.gain.value=dangerPlaybackLevel;
 source.connect(gain);
 gain.connect(audio.destination);
 source.start();
 dangerLoop={source,gain};
}
function stopDangerLoop(){
 if(!dangerLoop)return;
 const {source,gain}=dangerLoop;
 dangerLoop=null;
 source.stop();
 source.disconnect();
 gain.disconnect();
}
function validThreatAudio(){
 return !!(started&&music&&!audioPaused&&!document.hidden&&!pageAudioSuspended&&!world.isGoodnightMode&&world.wolf&&threatAudioPermission===world.wolf);
}
function flushThreatCue(){
 const cue=pendingThreatCue;
 if(!cue)return;
 if(!validThreatAudio()||cue.threat!==world.wolf){pendingThreatCue=null;return;}
 if(audio?.state!=='running')return;
 pendingThreatCue=null;
 sound(cue.type,cue.id);
}
function syncAudioToGameState(retry=false){
 if(!music||!started||document.hidden||pageAudioSuspended){
  if(audioMode!==AUDIO_MODE.MUTED)bgmMedia.pause();
  stopDangerLoop();
  threatAudioOwner=null;
  pendingThreatCue=null;
  audioMode=AUDIO_MODE.MUTED;
  return;
 }
 const threat=validThreatAudio()?world.wolf:null;
 if(threat!==threatAudioOwner){
  stopDangerLoop();
  threatAudioOwner=threat;
 }
 if(threat&&audio?.state==='running'){
  if(dangerBuffer&&!dangerLoop)startDangerLoop();
  if(dangerLoop){
   if(audioMode!==AUDIO_MODE.THREAT)bgmMedia.pause();
   audioMode=AUDIO_MODE.THREAT;
   return;
  }
 }
 if(audioMode!==AUDIO_MODE.NORMAL||retry&&bgmMedia.paused){
  audioMode=AUDIO_MODE.NORMAL;
  bgmMedia.volume=.3;
  playRoomMusic();
 }
}
function setAudioSessionType(type){
 // Keep the same media-playback route when a warning takes over from the room music.
 try{
  const session=navigator.audioSession;
  if(session&&session.type!==type)session.type=type;
 }catch{}
}
function stopAudio(){
 audioLifecycleGeneration++;
 foregroundResumePending=null;
 audioPaused=true;
 audioMode=AUDIO_MODE.MUTED;
 threatAudioOwner=null;
 pendingThreatCue=null;
 pendingAmbientSound=null;
 stopMosquitoBuzz();stopRain(true);stopThunder();stopDangerLoop();
 try{bgmMedia.pause();navigator.vibrate?.(0);}catch{}
 for(const osc of voices){try{osc.stop();}catch{}}
 voices.clear();
 if(audio?.state==='running')audio.suspend().catch(()=>{});
 setAudioSessionType('auto');
}
function suspendPageAudio(){pageAudioSuspended=true;stopAudio();}
function stopRain(immediate=false){if(!rainVoice)return;const {source,gain}=rainVoice;rainVoice=null;try{const t=audio.currentTime;gain.gain.cancelScheduledValues(t);gain.gain.setValueAtTime(gain.gain.value,t);gain.gain.linearRampToValueAtTime(0,t+(immediate?.01:.8));source.stop(t+(immediate?.02:.85));}catch{try{source.stop();}catch{}}}
function syncRain(){const storm=world.storm;if(!storm){stopRain();return;}if(!music||audioPaused||audio?.state!=='running')return;const remaining=storm.curtainClosed?120-(world.time-storm.closedAt):120-storm.age,fade=storm.ending ? .15*Math.max(0,1-storm.endAge/3):Math.min(1,Math.max(.15,remaining/10)),target=.045*(storm.curtainClosed?.7:1)*fade;if(rainVoice){if(Math.abs(rainVoice.target-target)>.0001){const t=audio.currentTime;rainVoice.gain.gain.cancelScheduledValues(t);rainVoice.gain.gain.setTargetAtTime(target,t,.35);rainVoice.target=target;}return;}const length=Math.round(audio.sampleRate*2),buffer=audio.createBuffer(1,length,audio.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*.65;const source=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain();source.buffer=buffer;source.loop=true;filter.type='lowpass';filter.frequency.value=650;gain.gain.setValueAtTime(0,audio.currentTime);gain.gain.setTargetAtTime(target,audio.currentTime,.35);source.connect(filter);filter.connect(gain);gain.connect(audio.destination);const voice={source,gain,target};rainVoice=voice;source.onended=()=>{if(rainVoice===voice)rainVoice=null;source.disconnect();filter.disconnect();gain.disconnect();};source.start();}
function ensureStormAudio(){if(!world.storm||!music||pageAudioSuspended||document.hidden)return;if(audio?.state==='running'){audioPaused=false;syncRain();}}
function pauseSimulation(){awaySince=awaySince??Date.now();simulationPaused=true;last=0;save();}
function resumeSimulation(){if(document.hidden)return;finishHiddenStormClock();if(awaySince!==null){world.applyOffline(awaySince);lifeRoom.returnFrom(awaySince);awaySince=null;}simulationPaused=false;last=0;lastWallAt=Date.now();save();hud();}
function advanceHiddenStorm(){if(!hiddenStormAt)return;const now=Date.now(),dt=Math.max(0,(now-hiddenStormAt)/1000);hiddenStormAt=now;if(!world.storm||!dt)return;world.time+=dt;world.updateStorm(dt);for(let i=world.events.length-1;i>=0;i--)if(world.events[i].type==='thunder')world.events.splice(i,1);if(!world.storm){clearInterval(hiddenStormTimer);hiddenStormTimer=null;}}
function startHiddenStormClock(){if(!world.storm||hiddenStormTimer)return;hiddenStormAt=Date.now();hiddenStormTimer=setInterval(advanceHiddenStorm,1000);}
function finishHiddenStormClock(){if(hiddenStormTimer){advanceHiddenStorm();clearInterval(hiddenStormTimer);hiddenStormTimer=null;}hiddenStormAt=0;}
function resumePageAudio(fromGesture=false){
 const canResume=()=>!document.hidden&&(fromGesture||document.hasFocus?.()!==false);
 if(!canResume()||!started||!music)return Promise.resolve(false);
 if(foregroundResumePending&&!fromGesture)return foregroundResumePending;
 const generation=++audioLifecycleGeneration;
 pageAudioSuspended=false;
 audioPaused=false;
 if(fromGesture)syncAudioToGameState(true);
 let pending;
 pending=unlock().then(ready=>{
  if(generation!==audioLifecycleGeneration||!ready||!canResume()||pageAudioSuspended)return false;
  syncAudioToGameState(true);flushThreatCue();ensureStormAudio();syncMosquitoBuzz();flushAmbientSound();
  return true;
 }).finally(()=>{if(foregroundResumePending===pending)foregroundResumePending=null;});
 foregroundResumePending=pending;
 return pending;
}
function stopThunder(){for(const voice of thunderVoices){try{voice.stop();}catch{}}thunderVoices.clear();}
function thunderSound(){if(!music||audioPaused||audio?.state!=='running'||!world.storm||world.isGoodnightMode)return;const agent=navigator.userAgent||'',mobile=navigator.userAgentData?.mobile||/Android|iPhone|iPad|iPod/i.test(agent)||/Macintosh/i.test(agent)&&navigator.maxTouchPoints>1,gain=mobile?2.5:1;for(const voice of [tone(78,1.15,'triangle',.11*gain,0,49),tone(115,.8,'sine',.048*gain,.12,65)])if(voice)thunderVoices.add(voice);}
function soundHud(){$('music').setAttribute('aria-pressed',music);$('music').setAttribute('aria-label',music?'關閉全部聲音':'開啟全部聲音');}
function primeAudio(){if(!audio||!audio.createOscillator||!audio.createGain)return;try{const osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime;gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.00011,t+.015);gain.gain.exponentialRampToValueAtTime(.0001,t+.04);osc.connect(gain);gain.connect(audio.destination);voices.add(osc);osc.start(t);osc.stop(t+.05);osc.onended=()=>{voices.delete(osc);try{osc.disconnect();gain.disconnect();}catch{}};}catch{}}
function unlock(){
 if(!music||document.hidden||pageAudioSuspended)return Promise.resolve(false);
 const generation=audioLifecycleGeneration,Context=window.AudioContext||window.webkitAudioContext;
 setAudioSessionType('playback');
 audioPaused=false;
 if(audio&&['closed','interrupted'].includes(audio.state)){
  stopRain(true);stopDangerLoop();
  try{audio.close?.().catch(()=>{});}catch{}
  audio=null;
 }
 if(!audio){
  try{audio=new Context({latencyHint:'interactive'});}catch{return Promise.resolve(false);}
 }
 const context=audio;
 prepareDangerTrack(context);
 primeAudio();
 if(context.state==='running')return Promise.resolve(true);
 try{
  return Promise.resolve(context.resume()).then(()=>{
   if(context!==audio)return false;
   if(!music||document.hidden||pageAudioSuspended){context.suspend().catch(()=>{});return false;}
   if(generation!==audioLifecycleGeneration)return false;
   primeAudio();
   return context.state==='running';
  }).catch(()=>false);
 }catch{return Promise.resolve(false);}
}
function tone(freq,duration,type='sine',volume=.02,delay=0,end=freq){if(!music||audioPaused||pageAudioSuspended||document.hidden||!audio||audio.state!=='running')return;const osc=audio.createOscillator(),gain=audio.createGain(),time=audio.currentTime+delay;osc.type=type;osc.frequency.setValueAtTime(freq,time);osc.frequency.exponentialRampToValueAtTime(Math.max(20,end),time+duration);gain.gain.setValueAtTime(.0001,time);gain.gain.exponentialRampToValueAtTime(volume,time+.015);gain.gain.exponentialRampToValueAtTime(.0001,time+duration);osc.connect(gain);gain.connect(audio.destination);voices.add(osc);osc.start(time);osc.stop(time+duration+.04);osc.onended=()=>{voices.delete(osc);thunderVoices.delete(osc);osc.disconnect();gain.disconnect();};return osc;}
function stopMosquitoBuzz(){if(!mosquitoVoice)return;for(const node of [mosquitoVoice.osc,mosquitoVoice.lfo,mosquitoVoice.swell]){voices.delete(node);try{node.stop();}catch{}}try{mosquitoVoice.osc.disconnect();mosquitoVoice.lfo.disconnect();mosquitoVoice.swell.disconnect();mosquitoVoice.mod.disconnect();mosquitoVoice.swellMod.disconnect();mosquitoVoice.gain.disconnect();}catch{}mosquitoVoice=null;}
function syncMosquitoBuzz(){const wanted=world.mosquito&&!world.wolf&&!world.isGoodnightMode&&music&&!document.hidden&&!pageAudioSuspended&&!audioPaused;if(!wanted){stopMosquitoBuzz();mosquitoResumePending=false;return;}if(audio?.state!=='running'){stopMosquitoBuzz();if(!mosquitoResumePending&&elapsed-lastMosquitoResume>2){mosquitoResumePending=true;lastMosquitoResume=elapsed;unlock().then(()=>{mosquitoResumePending=false;if(world.mosquito)syncMosquitoBuzz();});}return;}if(mosquitoVoice)return;const agent=navigator.userAgent||'',mobile=navigator.userAgentData?.mobile||/Android|iPhone|iPad|iPod/i.test(agent)||/Macintosh/i.test(agent)&&navigator.maxTouchPoints>1,boost=mobile?1.5:1,osc=audio.createOscillator(),lfo=audio.createOscillator(),swell=audio.createOscillator(),gain=audio.createGain(),mod=audio.createGain(),swellMod=audio.createGain(),t=audio.currentTime;osc.type='sawtooth';osc.frequency.value=350;lfo.type='sine';lfo.frequency.value=7.2;swell.type='sine';swell.frequency.value=.38;gain.gain.value=.0044*boost;mod.gain.value=.0008*boost;swellMod.gain.value=.0015*boost;lfo.connect(mod);mod.connect(gain.gain);swell.connect(swellMod);swellMod.connect(gain.gain);osc.connect(gain);gain.connect(audio.destination);mosquitoVoice={osc,lfo,swell,gain,mod,swellMod};voices.add(osc);voices.add(lfo);voices.add(swell);osc.start(t);lfo.start(t);swell.start(t);}
function ambientSound(type,id,critterId=null){if(document.hidden||pageAudioSuspended||audioPaused)return;if(type==='squeak'&&(!critterId||world.critter?.soundId!==critterId))return;if(type==='scoop'){haptic('scoop',8,.07);if(!music)return;}if(music&&audio?.state==='running'){sound(type,id,type!=='scoop');return;}pendingAmbientSound={type,id,critterId,expires:elapsed+4};}
function flushAmbientSound(){if(document.hidden||pageAudioSuspended||audioPaused)return;const cue=pendingAmbientSound;if(!cue||elapsed>cue.expires){pendingAmbientSound=null;return;}if(cue.type==='squeak'&&(!cue.critterId||world.critter?.soundId!==cue.critterId)){pendingAmbientSound=null;return;}if(music&&!audioPaused&&audio?.state==='running'){pendingAmbientSound=null;sound(cue.type,cue.id,cue.type!=='scoop');}}
function sound(type,id=world.selected,withHaptic=true){if(document.hidden||pageAudioSuspended||audioPaused)return;if(type==='angry')haptic('bite',[30,45,55],.8);if(type==='toy')haptic('toy',[10,35,10],.35);if(type==='land')haptic('land',12,.3);if(type==='scoop'&&withHaptic)haptic('scoop',8,.07);if(type==='thump')haptic('wolf',[20,25,30],.1);if(type==='swat')haptic('swat',[24,20,38],.55);if(!music||audioPaused||!audio||audio.state!=='running')return;if(type==='purr'){if(elapsed-lastPurr<.5)return;lastPurr=elapsed;}if(type==='ambulance'){for(let i=0;i<8;i++)tone(i%2?1040:760,.36,'triangle',.045,i*.36,i%2?760:1040);}if(type==='hide-dash'){tone(390,.13,'sine',.035,0,900);tone(720,.18,'triangle',.032,.11,280);}if(type==='water-flower'){tone(760,.12,'sine',.022,0,490);tone(620,.12,'sine',.019,.16,420);tone(820,.1,'sine',.016,.3,560);}if(type==='thunder')thunderSound();if(type==='plane'){tone(88,8,'triangle',.018,0,68);tone(132,8,'sine',.011,0,96);}if(type==='howl'){tone(320,1.4,'triangle',.065,0,510);tone(510,1.2,'sine',.055,.3,390);tone(390,.75,'sine',.045,1.2,560);}if(type==='bark'){tone(310,.16,'square',.055,0,190);tone(360,.18,'square',.05,.23,205);}if(type==='roar'){tone(105,1.2,'sawtooth',.075,0,62);tone(155,1.05,'triangle',.055,.12,82);}if(type==='mouse-flee'){tone(1250,.1,'square',.065,0,2200);tone(1700,.08,'triangle',.05,.11,2450);}if(type==='critter-hit'){tone(340,.06,'square',.055,0,120);tone(980,.08,'triangle',.035,.04,1500);}if(type==='gecko-call'){tone(2250,.055,'square',.035,0,1780);tone(2050,.06,'triangle',.03,.09,1540);}if(type==='gecko-scurry')tone(520,.045,'triangle',.018,0,760);if(type==='squeak'){tone(900,.13,'triangle',.078,0,1720);tone(1290,.1,'square',.045,.03,2050);tone(1020,.13,'triangle',.072,.2,1800);tone(1430,.09,'square',.04,.23,2160);}if(type==='drink'){tone(430,.09,'sine',.038,0,260);tone(570,.07,'triangle',.032,.13,330);tone(390,.1,'sine',.03,.28,230);}if(type==='dog-love'){tone(620,.12,'sine',.022);tone(820,.18,'sine',.018,.12);}if(type==='swat'){tone(115,.15,'square',.12,0,42);tone(720,.055,'triangle',.085,0,180);tone(1480,.04,'square',.045,.045,390);}if(type==='scoop'){for(let i=0;i<14;i++)tone(700+Math.random()*1800,.055,'triangle',.045,i*.045,180);}if(type==='thump')tone(150,.18,'triangle',.11,0,45);if(type==='jump')tone(220,.13,'sine',.027,0,440);if(type==='chirp'){tone(1900,.12,'sine',.021,0,2700);tone(2500,.08,'sine',.016,.15,2100);}if(type==='land')tone(95,.09,'sine',.026,0,55);if(type==='meow'){meowVoice(id);}if(type==='purr'){for(let i=0;i<7;i++){tone(86+i%2*12,.13,'triangle',.023,i*.09,72);tone(170,.12,'sine',.009,i*.09,145);}}if(type==='eat'){tone(190,.045,'triangle',.02,0,90);tone(260,.05,'triangle',.015,.06,110);}if(type==='toy'){tone(1800,.06,'sine',.025);tone(2300,.08,'sine',.016,.07);}if(type==='scratch'){for(let i=0;i<8;i++){tone(650+(i%3)*90,.055,'triangle',.048,i*.12,290);tone(1650+(i%2)*230,.032,'sawtooth',.016,i*.12,900);}}if(type==='bell'){const delay=Math.max(0,lastBellDingTime-audio.currentTime);tone(880,.12,'sine',.026,delay);tone(1320,.2,'sine',.018,delay+.1);lastBellDingTime=audio.currentTime+delay+.18;}if(type==='reward-sparkle'){tone(1250,.16,'sine',.026);tone(1850,.27,'sine',.022,.12);tone(2450,.32,'sine',.016,.25);}if(type==='angry'){tone(155,.3,'sawtooth',.018,0,80);}}
function meowVoice(id){
 if(!music||audioPaused||document.hidden||!audio||audio.state!=='running')return;
 const f=id==='hoya'?610:420,d=id==='hoya'?.58:.82;
 if(!audio.createBiquadFilter){tone(f,d,'triangle',.06,0,f*.65);return;}
 const t=audio.currentTime,o=audio.createOscillator(),gain=audio.createGain();o.type='sawtooth';o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f*1.35,t+.13);o.frequency.exponentialRampToValueAtTime(f*.65,t+d);
 gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.085,t+.07);gain.gain.exponentialRampToValueAtTime(.055,t+d*.55);gain.gain.exponentialRampToValueAtTime(.0001,t+d);gain.connect(audio.destination);
 const filters=[audio.createBiquadFilter(),audio.createBiquadFilter()];filters.forEach((filter,i)=>{filter.type='bandpass';filter.Q.value=i?5:3;filter.frequency.setValueAtTime(i?2600:1150,t);filter.frequency.exponentialRampToValueAtTime(i?1300:520,t+d*.85);o.connect(filter);filter.connect(gain);});
 voices.add(o);o.start(t);o.stop(t+d+.03);o.onended=()=>{voices.delete(o);o.disconnect();filters.forEach(filter=>filter.disconnect());gain.disconnect();};
}
function audioTick(dt){if(bgmMedia||!music||!started||!audio||audio.state!=='running')return;bgmClock-=dt;if(bgmClock<=0){bgmClock=.6;const notes=[261.63,329.63,392,493.88,440,392,329.63,293.66,246.94,293.66,392,440,392,329.63,293.66,0];const section=Math.floor(bgmStep/16)%8,transpose=[1,1.12246,.8909,1,1.2599,1.12246,.8909,1][section];const index=section%2?15-bgmStep%16:bgmStep%16;const f=notes[index]*transpose;if(f)tone(f,.95,'sine',.018);if(bgmStep%4===0){tone(bgmStep%16<8?130.81:146.83,2.1,'sine',.02);tone(bgmStep%16<8?196:220,1.8,'sine',.01,.1);}bgmStep=(bgmStep+1)%128;}}
function screenPoint(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*view.width/r.width,y:(e.clientY-r.top)*view.height/r.height};}
function toWorld(p){return {x:(p.x-view.cx)/zoom+focus.x,y:(p.y-view.cy)/zoom+focus.y};}
function sensitive(c,p){const x=p.x-c.x,y=p.y-c.y,tail=x>=13&&x<=25&&y>=-25&&y<=-7,lowerBelly=Math.abs(x)<=8&&y>=-3&&y<=4;return tail||lowerBelly;}
function projectLife(x,y){
 return {x:((x-focus.x)*zoom+view.cx)*canvas.clientWidth/canvas.width,y:((y-focus.y)*zoom+view.cy)*canvas.clientHeight/canvas.height};
}
let bodyTap=null;
function hit(c,p){const feet=c.y-(c.z||0)-(c.lift||0);return Math.abs(p.x-c.x)<22&&p.y>feet-44&&p.y<feet+8;}
canvas.addEventListener('pointerdown',e=>{if(!started||drag||pointerId!==null||world.pendingTreat)return;unlock().then(flushAmbientSound);pointerId=e.pointerId;canvas.setPointerCapture(e.pointerId);const p=screenPoint(e),q=toWorld(p);bodyTap=null;
 if(!world.close&&wallVisible()){
  const index=wallFrames.findIndex(({x,y,width,height})=>q.x>=x-1&&q.x<=x+width+1&&q.y>=y-2&&q.y<=y+height+2);
  if(index>=0){
   polaroidFeature.viewPhoto(index);
   return;
  }
 }
 if(!world.wolf&&!world.rewardFood&&!(world.storm?.thunderStarted&&!world.storm.curtainClosed)){
  const candidates=world.close?world.cats.filter(c=>c.id===world.close):[...world.cats].sort((a,b)=>lifeRoom.pose(b).y-lifeRoom.pose(a).y);
  for(const cat of candidates){
   if(!lifeRoom.canReact(cat)){if(hit(cat,q)&&cat.health?.sick)world.touchCat(cat.id);continue;}
   const part=lifeRoom.part(cat,q);
   if(part){bodyTap={cat,part,x:e.clientX,y:e.clientY};break;}
  }
  if(bodyTap){if(world.close)stroke={...p,time:e.timeStamp};return;}
 }
 if(world.storm?.thunderStarted&&!world.storm.curtainClosed&&q.x>=8&&q.x<=127&&q.y>=18&&q.y<=156){world.closeStormCurtain();save();hud();return;}if(world.critter?.kind==='food-mouse'&&world.hitCritter(q.x,q.y))return;if(world.storm?.thunderStarted&&!world.storm.curtainClosed&&world.paintingAt(q.x,q.y)){openPaintingPanel();return;}if(world.hitFlies(q.x,q.y))return;if(world.storm?.thunderStarted&&!world.storm.curtainClosed)return;if(!world.interacting&&world.cleanFlowerAt(q.x,q.y)){save();hud();return;}if(world.resetObject(q.x,q.y)){save();hud();return;}if(world.hitMosquito(q.x,q.y))return;if(world.hitCritter(q.x,q.y))return;if(world.hitGecko(q.x,q.y))return;if(!world.interacting&&!world.cats.some(c=>hit(c,q))&&Math.abs(q.x-world.fountain.x)<22&&q.y>=world.fountain.y-40&&q.y<=world.fountain.y+6){world.refillWater();save();hud();return;}if(!world.interacting&&Math.hypot(q.x-world.yarn.x,q.y-world.yarn.y)<13){world.playYarn();return;}const flowerNote=!world.cats.some(c=>hit(c,q))&&wonders.inspect(world,q.x,q.y);if(flowerNote){notify(flowerNote,6);return;}if(world.displayed('photos')&&!world.interacting&&q.x>=220&&q.x<=259&&q.y>=68&&q.y<=119){polaroidFeature?.openAlbum();return;}
 if(!world.interacting&&!world.cats.some(c=>hit(c,q))){
  const furniture=q.x>=101&&q.x<=140&&q.y>=184&&q.y<=235?'tree':Math.abs(q.x-CatRoom.HAMMOCK_X)<=32&&q.y>=164&&q.y<=192?'hammock':q.x>=223&&q.x<=243&&q.y>=138&&q.y<=155?'projector':null;
  if(furniture&&world.visitCollection(furniture))return;
 }
 if(world.paintingAt(q.x+182,q.y+17)){openPaintingPanel();return;}if(world.wolf){world.hitWolf(q.x,q.y);return;}});
canvas.addEventListener('pointermove',e=>{if(e.pointerId!==pointerId)return;
 if(bodyTap&&Math.hypot(e.clientX-bodyTap.x,e.clientY-bodyTap.y)<=9)return;
 bodyTap=null;
 if(!stroke||!world.close)return;const p=screenPoint(e),c=world.cats.find(c=>c.id===world.close),distance=Math.hypot(p.x-stroke.x,p.y-stroke.y),dt=Math.max(.008,(e.timeStamp-stroke.time)/1000);if(sensitive(c,toWorld(p))){world.rejectPet('不喜歡尾巴或下腹被碰','sensitive');}else if(hit(c,toWorld(p))&&hit(c,toWorld(stroke))){if(world.pet(distance,distance/dt))particles.push({x:p.x,y:p.y,life:1.4,kind:'heart'});if(c.state==='pet-happy'&&distance>0){sound('purr',c.id);haptic('pet',8,.22);}}stroke={...p,time:e.timeStamp};});
function stopStroke(e){
 if(e.pointerId!==pointerId)return;
 const tapped=bodyTap;
 bodyTap=null;stroke=null;pointerId=null;
 if(e.type==='pointerup'&&tapped&&Math.hypot(e.clientX-tapped.x,e.clientY-tapped.y)<=9)lifeRoom.tap(tapped.cat,tapped.part);
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,stopStroke);
function dragStart(e,type){if(!started||world.interacting||drag||pointerId!==null)return;e.preventDefault();unlock();const source=e.currentTarget;source.setPointerCapture(e.pointerId);drag={type,id:e.pointerId,source,...screenPoint(e),inside:false};notify(type==='scoop'?'拖鏟子到右下角砂盆。累積到 3 坨才可能有蒼蠅，蒼蠅本身不扣潔淨。':type==='food'?'把小碗拖到房間地板上。':'移動羽毛，選中的貓會持續追著玩。');hud();}
function offsetTool(p,type){return type==='food'?p:{x:p.x-22,y:p.y+18};}
 for(const type of ['food','toy','scoop']){const source=$(type);source.addEventListener('pointerdown',e=>dragStart(e,type));source.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;if(world.interacting){drag=null;world.toy=null;return;}e.preventDefault();const pointer=screenPoint(e),shown=offsetTool(pointer,type),p=toWorld(shown);if(type==='toy'){p.x=clamp(p.x,world.floorBounds.left+2,world.floorBounds.right-2);p.y=clamp(p.y,20,world.floorBounds.bottom);}Object.assign(drag,shown,{inside:p.x>=world.floorBounds.left&&p.x<=world.floorBounds.right&&p.y>=205&&p.y<=world.floorBounds.bottom});if(type==='toy'){if(drag.lastToyPoint&&Math.hypot(p.x-drag.lastToyPoint.x,p.y-drag.lastToyPoint.y)>2)drag.toyMovingUntil=world.time+.35;drag.lastToyPoint=p;world.toy=world.toyAt(p.x,p.y);if(world.toy)world.toy.movingUntil=drag.toyMovingUntil||-1;drag.inside=!!world.toy;if(world.toy&&elapsed-lastBell>.35){lastBell=elapsed;sound('toy');}}else if(type==='scoop'){const over=p.x>=world.litter.x-23&&p.x<=world.litter.x+25&&p.y>=world.litter.y-17&&p.y<=world.litter.y+21;drag.inside=over;if(over&&!drag.attempted){drag.attempted=true;drag.session=world.beginLitterCleaning();}if(over&&drag.session){if(drag.lastWorld){drag.distance=(drag.distance||0)+Math.hypot(p.x-drag.lastWorld.x,p.y-drag.lastWorld.y);while(drag.distance>=15&&drag.session.progress<drag.session.required){drag.distance-=15;world.scoopLitter(drag.session);}}drag.lastWorld=p;}else drag.lastWorld=null;}});source.addEventListener('pointerup',e=>{if(!drag||e.pointerId!==drag.id)return;const shown=offsetTool(screenPoint(e),type),p=toWorld(shown);if(type==='food'){if(world.dropFood(p.x,p.y)){haptic('feed',9);sound('toy');}else if(world.foods.length>=2)notify('房間最多放兩盤。');else notify('放在地毯附近的地板上就可以了。');}else if(type==='scoop'&&drag.session&&drag.session.progress<drag.session.required)notify(`再擦 ${drag.session.required-drag.session.progress} 下就乾淨了。`);world.toy=null;drag=null;save();hud();});for(const event of ['pointercancel','lostpointercapture'])source.addEventListener(event,()=>{if(drag?.source===source){drag=null;world.toy=null;hud();}});}
function closeRewardPanel(){const panel=$('reward-panel');panel.hidden=true;$('reward-open').setAttribute('aria-expanded','false');}
$('reward-open').onclick=()=>{if(!started||world.rewardFood)return;closePaintingPanel();const panel=$('reward-panel'),open=panel.hidden;panel.hidden=!open;$('reward-open').setAttribute('aria-expanded',String(open));if(open)shopHud();};
function flowerDropAt(point){const p=toWorld(point);return point.x>=0&&point.x<=view.width&&point.y>=0&&point.y<=view.height&&p.x>=-32&&p.x<=8&&p.y>=150&&p.y<=199;}
function flowerRemaining(d,now=performance.now()){return Math.max(0,d.waterRemaining-(d.flowStartedAt===null?0:(now-d.flowStartedAt)/1000));}
function updateFlowerFlow(d,now=performance.now()){if(d.flowStartedAt===null)return;const used=Math.min(d.waterRemaining,Math.max(0,(now-d.flowStartedAt)/1000));d.waterRemaining-=used;if(d.spills)world.recordFlowerSpill(used);d.flowStartedAt=d.waterRemaining>0?now:null;}
function finishFlowerDrag(){if(drag?.type!=='flower-water')return;updateFlowerFlow(drag);if(drag.watered)save();drag=null;}
const flowerTool=$('flower-water');
flowerTool.addEventListener('pointerdown',e=>{if(!started||world.interacting||drag||pointerId!==null||flowerTool.disabled)return;e.preventDefault();unlock();flowerTool.setPointerCapture(e.pointerId);drag={type:'flower-water',id:e.pointerId,source:flowerTool,...screenPoint(e),inside:false,waterRemaining:3,flowStartedAt:null,watered:false};notify('花口渴時會垂下。把水壺靠近花朵澆水，移開會暫停。');hud();});
flowerTool.addEventListener('pointermove',e=>{if(drag?.type!=='flower-water'||drag.id!==e.pointerId)return;if(world.interacting){finishFlowerDrag();hud();return;}e.preventDefault();const now=performance.now(),point=screenPoint(e),inside=flowerDropAt(point);updateFlowerFlow(drag,now);drag.flowStartedAt=null;Object.assign(drag,point,{inside});if(inside&&drag.waterRemaining>0){if(!drag.watered&&world.waterFlower()){drag.watered=true;drag.spills=world.flowerCare.waterings.length>=3;world.flowerPourUntil=0;save();}if(drag.watered)drag.flowStartedAt=now;}});
flowerTool.addEventListener('pointerup',e=>{if(drag?.type!=='flower-water'||drag.id!==e.pointerId)return;finishFlowerDrag();hud();});
for(const event of ['pointercancel','lostpointercapture'])flowerTool.addEventListener(event,()=>{if(drag?.source===flowerTool){finishFlowerDrag();hud();}});
function confirmPurchase(name,price,effect,buy){
 openRoomDialog(name,true);
 const cancel=actionButton('取消',()=>roomDialog.close());
 const confirm=actionButton('確認購買',()=>{
  if(!roomDialog.open)return;
  roomDialog.close();
  if(!buy()){notify('現在無法使用，請稍後再試。');return;}
  closeRewardPanel();
  save();hud();
 },'dialog-primary');
 dialogBody.replaceChildren(makeText('p',`${price} 枚鈴鐺 · ${effect}`),cancel,confirm);
}
$('flower-repair').onclick=()=>confirmPurchase('立即修復花朵',10,'花朵立即恢復',()=>world.repairFlower());
$('deworm-buy').onclick=()=>confirmPurchase('驅蟲滴劑',HEALTH_RULES.dropsPrice,'3 天驅蟲保護',()=>world.useDewormer());
$('shop-close').onclick=closeRewardPanel;
$('painting-shop').onclick=openPaintingPanel;
$('bed-rental').onclick=()=>{if(world.seasonalBed.mode==='rental'){world.toggleCollection('bed');save();hud();closeRewardPanel();return;}if(world.purchaseSeasonalBed('rental')){save();hud();closeRewardPanel();}};
$('care-alert').onclick=()=>{
 if(!started)return;
 const id=$('care-alert').dataset.cat,c=world.cats.find(cat=>cat.id===id);
 if(!c)return;
 if(world.close)world.leave();
 world.selected=id;
 if(c.health.sick)showCare(id);
 else notify(world.healthHint(c));
 hud();
};
function closePaintingPanel(){$('painting-panel').hidden=true;}
function renderPaintingPanel(){const host=$('painting-panel').querySelector('div'),nodes=[];paintingNames.forEach((name,index)=>{if(index===0||index===6){const title=document.createElement('strong');title.textContent=index===0?'世界名畫':'角色與貓咪';nodes.push(title);}const button=document.createElement('button'),thumb=paintingThumbnail(index),text=document.createElement('span'),price=document.createElement('small');button.type='button';button.dataset.painting=String(index);text.textContent=name;price.textContent=`${PAINTING_PRICE} 枚鈴鐺`;text.appendChild(price);button.append(thumb,text);button.setAttribute('aria-current',String(index===world.paintingIndex));button.disabled=index!==world.paintingIndex&&world.bells<PAINTING_PRICE;button.onclick=()=>{if(world.selectPainting(index)){save();closePaintingPanel();}hud();};nodes.push(button);});host.replaceChildren(...nodes);}
function openPaintingPanel(){closeRewardPanel();renderPaintingPanel();$('painting-panel').hidden=false;notify(`選一幅想掛的像素畫，更換一次 ${PAINTING_PRICE} 枚鈴鐺。`);}
const floatingTreat=$('floating-treat'),cancelTreat=$('cancel-treat');
function showTreat(){
 const kind=world.pendingTreat;
 floatingTreat.hidden=cancelTreat.hidden=$('serve-treat').hidden=!kind;
 document.documentElement.classList.toggle('placing-treat',!!kind);
 floatingTreat.style.left=floatingTreat.style.top='50%';
 if(kind){
  floatingTreat.textContent=productIcons[kind];
  floatingTreat.setAttribute('aria-label',REWARD_FOODS[kind].name);
 }
}
for(const button of treatButtons){
 button.onclick=()=>{
  const kind=button.dataset.reward,item=REWARD_FOODS[kind];
  confirmPurchase(item.name,item.price,`一起享用的貓心情 +${item.mood}`,()=>{
   if(!world.reserveTreat(kind))return false;
   showTreat();
   notify('點貓或按「直接餵食」，也可以拖動點心。');
   return true;
  });
 };
}
cancelTreat.onclick=()=>{
 world.cancelTreat();
 showTreat();save();hud();
};
function offerTreat(event,nearby){
 if(!world.pendingTreat)return;
 const point=toWorld(screenPoint(event));
 const found=world.cats.some(cat=>{
  const pose=lifeRoom.pose(cat);
  const feet=pose.y-(pose.z||0)-(pose.lift||0);
  return !world.careBlocked(cat)&&(hit(pose,point)||nearby&&Math.hypot(point.x-pose.x,point.y-feet+18)<42);
 });
 if(!found){notify('可直接點貓，或按「直接餵食」。');return;}
 feedPendingTreat();
}
function feedPendingTreat(){
 if(!world.pendingTreat)return;
 if(!world.serveTreat()){notify('請稍後再餵食。');return;}
 haptic('feed',9);
 showTreat();save();hud();
}
canvas.addEventListener('pointerup',event=>offerTreat(event,false));
$('serve-treat').onclick=feedPendingTreat;
// Prevent the web view from scrolling when a drag starts on the treat.
for(const type of ['touchstart','touchmove']){
 floatingTreat.addEventListener(type,event=>{
  if(event.cancelable)event.preventDefault();
 },{passive:false});
}
floatingTreat.onpointerdown=event=>{
 if(!event.isPrimary)return;
 event.preventDefault();
 floatingTreat.setPointerCapture(event.pointerId);
};
floatingTreat.onpointermove=event=>{
 if(!floatingTreat.hasPointerCapture(event.pointerId))return;
 const bounds=canvas.getBoundingClientRect();
 floatingTreat.style.left=clamp(event.clientX-bounds.left,24,bounds.width-24)+'px';
 floatingTreat.style.top=clamp(event.clientY-bounds.top,24,bounds.height-24)+'px';
};
floatingTreat.onpointerup=event=>{
 if(floatingTreat.hasPointerCapture(event.pointerId))offerTreat(event,true);
};
floatingTreat.onpointercancel=showTreat;
function enterRoom(event){started=true;showTreat();pageAudioSuspended=false;threatAudioPermission=null;if(stormDebug)world.startStorm();if(skyDebug){world.outdoorNight=true;world.meteor={age:0,x:43,y:46};world.firework={age:0,x:83,y:68,color:1};}if(scratchDebug){world.messyObjects.catTree=false;const c=world.cats[0];Object.assign(c,{x:57,y:253,tx:57,ty:253,level:0,z:0,lift:0,goal:null,facing:-1});world.set(c,'scratch-tree',999);}if(rollDebug)world.cats.forEach((c,i)=>{Object.assign(c,{x:i?170:108,y:263,tx:i?170:108,ty:263,level:0,z:0,lift:0,goal:null});world.set(c,'reward-roll',999);});if(pawDebug){world.bird={phase:'perch',age:0,id:world.time,direction:1,variant:0,kind:'bird',perchY:80,pawAt:999,pawDone:true,watcher:'hoya'};const c=world.cats.find(cat=>cat.id==='hoya');Object.assign(c,{x:92,y:258,tx:92,ty:258,level:4,z:110,lift:0,goal:null,facing:-1,windowIntent:'bird'});world.set(c,'window-paw',999);}try{music=localStorage.getItem('lh-muted')!=='true';}catch{music=true;}soundHud();resumePageAudio(event.isTrusted).then(ready=>{if(ready){bgmClock=0;sound('meow');}});$('intro').classList.add('leaving');setTimeout(()=>$('intro').hidden=true,750);notify(stormDebug?'雨雲正聚集，留意窗外。':scratchDebug?'Lumi 正在示範抓高高的跳台柱。':rollDebug?'Lumi 和 Hoya 正在開心翻肚打滾。':pawDebug?'Hoya 正在右側窗台伸手拍小鳥。':'');lifeRoom.start();hud();}
$('start').onclick=enterRoom;
if(MyCats.pending)MyCats.begin(event=>{enterRoom(event);save();});
$('music').onclick=event=>{music=!music;if(music)resumePageAudio(event.isTrusted).then(ready=>{if(ready){bgmClock=0;sound('meow');}});else stopAudio();soundHud();try{localStorage.setItem('lh-muted',String(!music));}catch{}};
$('care-score').onclick=()=>{const panel=$('care-breakdown'),open=panel.hidden;panel.hidden=!open;$('care-score').setAttribute('aria-expanded',String(open));};
document.addEventListener('pointerdown',e=>{if(!roomDialog.open&&!$('reward-panel').hidden&&!e.target?.closest?.('#reward-panel')&&!e.target?.closest?.('#reward-open'))closeRewardPanel();if(!$('painting-panel').hidden&&!e.target?.closest?.('#painting-panel'))closePaintingPanel();if(music){if(pageAudioSuspended)resumePageAudio(e.isTrusted);else{syncAudioToGameState(true);unlock().then(ready=>{if(ready){syncMosquitoBuzz();flushAmbientSound();}});}}},{capture:true});
addEventListener('storage',e=>{if(e.key==='lh-muted'){music=e.newValue!=='true';if(music)resumePageAudio();else stopAudio();soundHud();}});
addEventListener('blur',()=>{pauseSimulation();suspendPageAudio();startHiddenStormClock();});
addEventListener('focus',()=>{resumeSimulation();resumePageAudio();});
$('back').onclick=()=>{world.leave();stroke=null;save();hud();};
$('knowledge-open').onclick=()=>{knowledgeExpanded=true;renderKnowledge();setFooterCard('knowledge',true);};
$('knowledge-card').addEventListener('close',()=>{knowledgeExpanded=false;renderKnowledge();});
$('knowledge-dismiss').onclick=()=>{
 knowledge?.dismissToday();renderKnowledge();
 setFooterCard('knowledge',false);
 $('daily-open').focus({preventScroll:true});
};
$('knowledge-clock').addEventListener('animationiteration',()=>{if(!knowledgeExpanded&&knowledge?.visible.length>1){knowledgeIndex=(knowledgeIndex+1)%knowledge.visible.length;renderKnowledge();}});
$('cat-detail-close').onclick=()=>{
 const button=document.querySelector(`[data-cat="${detailCat}"]`);
 setCatDetail(null);
 button?.focus({preventScroll:true});
};
document.addEventListener('pointerdown',event=>{
 if(detailCat&&!catDetail.contains(event.target)&&!event.target.closest('[data-cat]'))setCatDetail(null);
});
catDetail.addEventListener('keydown',event=>{
 if(event.key==='Escape')$('cat-detail-close').click();
});
document.querySelectorAll('[data-cat]').forEach(button=>button.onclick=()=>{if(world.close)return;setCatDetail(detailCat===button.dataset.cat?null:button.dataset.cat);world.selected=button.dataset.cat;lifeRoom.rememberCat(world.selected);unlock();sound('meow',world.selected);notify(world.selected==='lumi'?'Lumi · 慢慢來，最喜歡你陪著。':'Hoya · 今天又有什麼好玩的？');hud();save();});
$('night').onclick=()=>{if(!world.isGoodnightMode){lifeRoom.openGoodnight();return;}world.toggleNight();if(world.isGoodnightMode){stopRain(true);stopThunder();}syncAudioToGameState();syncRain();save();hud();};
document.addEventListener('visibilitychange',()=>{last=0;if(document.hidden){finishFlowerDrag();pauseSimulation();drag=null;world.toy=null;stroke=null;bodyTap=null;pointerId=null;suspendPageAudio();startHiddenStormClock();}else{resumeSimulation();resumePageAudio();}});addEventListener('pageshow',()=>{resumeSimulation();resumePageAudio();});addEventListener('pagehide',()=>{finishFlowerDrag();pauseSimulation();suspendPageAudio();startHiddenStormClock();});
let lastAmbulanceSound=null;
function frame(t){let rawDt=last?Math.max(0,(t-last)/1000):0;const wallNow=Date.now(),gap=Math.max(rawDt,Math.max(0,(wallNow-lastWallAt)/1000));lastWallAt=wallNow;if(started&&!simulationPaused&&!document.hidden&&gap>CatRoom.OFFLINE_RULES.foregroundGapSeconds){world.applyOffline(wallNow-gap*1000,wallNow);lifeRoom.returnFrom(wallNow-gap*1000);rawDt=0;save();}const dt=Math.min(.05,rawDt);last=t;if(!document.hidden){world.processBondTime(wallNow);elapsed+=simulationPaused?0:rawDt;world.hasAlbumPhotos=!!polaroidFeature?.manager.state.photos.length;const threatBefore=world.wolf;if(started&&!simulationPaused){world.update(dt,new Date().getHours(),rawDt);lifeRoom.tick(rawDt);}else world.outdoorNight=new Date().getHours()>=18||new Date().getHours()<6;if(started&&!simulationPaused){if(world.ambulance&&world.ambulance!==lastAmbulanceSound){sound('ambulance');lastAmbulanceSound=world.ambulance;}else if(!world.ambulance)lastAmbulanceSound=null;}if(world.wolf!==threatBefore)threatAudioPermission=world.wolf||null;if(!world.wolf)threatAudioPermission=null;syncAudioToGameState();flushThreatCue();syncMosquitoBuzz();flushAmbientSound();audioTick(dt);for(const event of world.events.splice(0)){if(event.type==='meal-memory'){lifeRoom.rememberMeal(event.id,event.food);continue;}if(event.type==='squeak'||event.type==='gecko-call'||event.type==='scoop')ambientSound(event.type,event.id,event.critterId);else if(threatSounds.has(event.type)){pendingThreatCue={type:event.type,id:event.id,threat:world.wolf};flushThreatCue();}else sound(event.type,event.id);if(event.text&&event.text!==dailyCloseUp?.originalOutcome)notify(event.text,event.type==='dream'?7.2:3.5);if(event.type==='stat-feedback'){showStatFeedback(event);hud();}if(event.type==='bell'&&event.amount){showBellGain(event.amount);particles.push({x:200,y:40,life:1.4,kind:'bell'});save();hud();}if(event.type==='reward-heart'){const c=world.cats.find(cat=>cat.id===event.id),feet=c?c.y-(c.z||0)-(c.lift||0):250;particles.push({x:(c.x-focus.x)*zoom+view.cx+(Math.random()-.5)*14,y:(feet-35-focus.y)*zoom+view.cy,life:1.4,kind:'heart'});}if(event.type==='dog-love')particles.push({x:79+(Math.random()-.5)*10,y:98,life:1.4,kind:'heart'});if(event.type==='clean-mess'){const at={plant:[-14,184],curtain:[70,90],catTree:[28,258],lamp:[205,140],litter:[world.litter.x-43,world.litter.y+3],water:[world.fountain.x+22,world.fountain.y+3],wetFloor:[-16,201],fallenLeaves:[3,203]}[event.id]||[120,250];for(let i=0;i<4;i++)particles.push({x:(at[0]-focus.x)*zoom+view.cx+(i-1.5)*5,y:(at[1]-focus.y)*zoom+view.cy+i%2*4,life:1+i*.12,kind:'bell'});save();hud();}}render(dt);lifeRoom.drawOverlay(projectLife,{obscured:!started||roomDialog.open||!$('reward-panel').hidden||!$('painting-panel').hidden||!$('photo-modal').hidden||!!world.wolf||!!world.storm?.thunderStarted,close:!!world.close});drawDialogPortraits();if(elapsed>noteUntil)$('note').classList.remove('visible');if(elapsed-lastHud>.2){hud();lastHud=elapsed;}if(started&&elapsed-lastSave>5){save();lastSave=elapsed;}}else stopMosquitoBuzz();requestAnimationFrame(frame);}
hud();requestAnimationFrame(frame);
})();











