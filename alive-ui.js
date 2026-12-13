/* Connect the room's local memories to its canvas and accessible controls. */
(function(root){
'use strict';

const {Life,CAT_IDS,NAMES,LETTERS,VISITORS,dateKey}=root.RoomLife;
const between=(value,min,max)=>Math.max(min,Math.min(max,value));
const VISITOR_REACTION_SECONDS=3;
const VISITOR_FADE_SECONDS=.5;
const BLOCKED_STATES=new Set(['hidden','storm-hidden','hospital','toilet','litter-kick','reward-roll']);
const POSES={
 smile:{state:'curious-hello',glyph:'♡'},
 nuzzle:{state:'rub',glyph:'♡'},
 roll:{state:'reward-roll',glyph:'♡'},
 dodge:{state:'walk',glyph:'…'},
 tuck:{state:'lounge',glyph:'…'},
 ear:{ear:4},
 'ear-double':{ear:6},
 tail:{tail:6},
 'tail-swish':{tail:10},
 leave:{state:'walk',glyph:'…'},
 yawn:{state:'wake-stretch',glyph:'z'},
 nap:{state:'lounge',glyph:'z z'},
 hop:{state:'play',glyph:'✦'}
};
class LifeRoom {
 constructor(saved,ui){
  this.life=new Life(saved?.alive);
  this.ui=ui;this.world=ui.world;
  this.time=0;
  this.started=false;
  this.cueDuration=1.45;
  this.visitorReaction=null;
  this.bubbleButtons=Object.fromEntries(CAT_IDS.map(id=>[id,ui.byId('bubble-'+id)]));
  for(const id of CAT_IDS)this.bubbleButtons[id].onclick=()=>this.replyBubble(id);
  this.littleCard=ui.byId('little-card');
  this.littleCard.addEventListener('close',()=>{if(!this.littleCard.open)clearTimeout(this.littleHold);});
  ui.byId('little-minimize').onclick=()=>this.hideLittle(true);
  ui.byId('little-close').onclick=()=>this.hideLittle();
  const clicks={'little-open':()=>this.openLittle(),'visitors-open':()=>this.openGuide(),'letters-open':()=>this.openLetters(),'visitor-knock':()=>this.openVisitor()};
  for(const [id,handler] of Object.entries(clicks))ui.byId(id).onclick=handler;
  ui.dialog.addEventListener('close',()=>{this.dialogMode=null;});
  for(const id of CAT_IDS)ui.byId('pair-'+id).onclick=()=>this.finishPair(id);
  if(!saved?.alive&&CAT_IDS.includes(saved?.selected)&&Number.isFinite(saved.savedAt)){
   const previous=new Date(saved.savedAt);
   if(Number.isFinite(previous.getTime()))this.life.today(previous).companion=saved.selected;
  }
  this.life.offline(saved?.savedAt);
 }
 start(){
  this.started=true;
  this.ui.byId('life-nav').hidden=false;
  if(this.life.data.letters.at(-1)?.unread)this.ui.notify('桌上有一張貓咪留給你的小紙條。',6);
  this.dayTurn();
  this.updateBadges();
 }
 snapshot(){return this.life.data;}
 returnFrom(away){
  if(this.life.offline(away)&&this.started){
   this.ui.notify('你回來了。貓咪留了一張小紙條。',6);
   this.updateBadges();
  }
  if(this.started)this.dayTurn();
 }
 rememberCat(id){this.life.rememberCat(id);}
 rememberMeal(id,name){this.life.rememberMeal(id,name);this.ui.save();}
 canReact(c){return !c.health?.hospital&&!c.health?.sick&&!BLOCKED_STATES.has(c.state);}
 react(c,type,depart=false){
  if(!this.canReact(c))return;
  this.life.cues[c.id]={type,at:this.time,until:this.time+this.cueDuration,depart};
 }
 roomQuiet(){
  const w=this.world;
  return !w.close&&!w.interacting&&!w.wolf&&!w.storm&&!w.rewardFood&&!w.toy&&!w.ambulance;
 }
 canStagePair(){
  return this.roomQuiet()&&!this.world.isGoodnightMode&&!this.world.foods.length&&!this.world.critter&&!this.world.hidePlay
    &&!this.world.cats.some(c=>!this.canReact(c)||c.jump||c.toiletCommitted||c.furnitureVisit);
 }
 tick(dt){
  if(!this.started)return;
  this.time+=dt;
  this.finishVisitorReaction();
  const {life,world}=this;
  const roomPanelOpen=this.roomPanelOpen();
  life.bubblesAt(this.time,world.cats,world.cleanliness);
  for(const c of world.cats){
   const cue=life.cues[c.id];
   if(cue&&this.time>=cue.until){
    delete life.cues[c.id];
    if(cue.depart&&this.canReact(c)&&!world.wolf&&!world.storm&&!world.rewardFood&&!world.toy&&!c.sleeping&&!c.toiletCommitted&&!c.furnitureVisit&&c.state!=='eat'){
     if(world.close===c.id)world.leave();
     const left=world.floorBounds.left+6,right=world.floorBounds.right-6;
     const dir=c.x-left<32?1:right-c.x<32?-1:c.x<120?-1:1;
     const x=between(c.x+dir*32,left,right);
     world.target(c,x,c.y,'wander');
    }
   }
  }
  if(life.pair&&(this.time>=life.pair.until||!this.canStagePair()))this.finishPair();
  if(this.time>=life.nextPair&&!life.pair&&this.canStagePair()&&!roomPanelOpen){
   world.endSocial();
   const pair=life.startPair(this.time);
   this.ui.byId('pair-caption').textContent=MyCats.text(pair.item.start);
   this.ui.save();
  }
  if(life.visitor&&this.dialogMode!=='visitor'&&(this.time>=life.visitor.until||world.wolf||world.storm?.curtainClosed||world.isGoodnightMode))life.visitor=null;
  if(this.time>=life.nextVisit&&!life.visitor&&this.roomQuiet()&&!world.isGoodnightMode&&!world.bird&&!world.storm&&!roomPanelOpen){
   const visitor=life.arrive(this.time);
   this.ui.notify('窗邊來了一位新客人 · '+visitor.kind,5);
   this.ui.save();
  }
  if(this.time>=(this.nextCheck||0)){
   this.nextCheck=this.time+.5;
   this.dayTurn();
   this.updateBadges();
   this.announceLittle();
  }
 }
 roomPanelOpen(){
  return this.ui.dialog.open||this.littleCard.open||this.ui.byId('daily-card').open;
 }
 announceLittle(){
  const date=this.life.now(),day=dateKey(date),events=this.life.littleEvents(date);
  if(this.bulletinDay!==day){this.bulletinDay=day;this.nextBulletin=this.time+38;this.announced=new Set();}
  if(this.time<this.nextBulletin||!this.roomQuiet()||this.life.pair||this.life.visitor||this.roomPanelOpen())return;
  const choices=this.life.today(date).choices,entry=events.find(event=>!this.announced.has(event[0])&&!Object.prototype.hasOwnProperty.call(choices,event[0]));
  if(!entry)return;
  this.announced.add(entry[0]);this.nextBulletin=this.time+72;
  if(entry[0]==='rain')this.rainUntil=this.time+9;
  if(entry[0]==='bird')this.littleBirdUntil=this.time+7;
  this.ui.notify(entry[1]+' · 點「小插曲」看看。',5);
 }
 dayTurn(){
  const date=this.life.now(),today=dateKey(date),hour=date.getHours(),data=this.life.data;
  if(hour>=6&&hour<12&&data.lastGoodnight&&data.lastGoodnight<today&&data.lastMorning!==today){
   data.lastMorning=today;
   if(this.world.isGoodnightMode)this.world.toggleNight(date.getTime());
   for(const cat of this.world.cats){
    if(this.canReact(cat)){cat.sleeping=false;cat.napUntil=0;this.react(cat,'yawn');}
   }
   this.ui.notify('早安。Lumi 和 Hoya 伸了個懶腰，打了哈欠。',6);
   this.ui.syncNight();this.ui.save();
  }
  if((hour>=22||hour<6)&&!this.world.isGoodnightMode&&this.time>=this.life.nextDrowsy&&this.roomQuiet()){
   this.life.nextDrowsy=this.time+56;
   this.react(this.world.cats[1],'yawn');
   this.react(this.world.cats[0],'nap');
   this.ui.notify('Hoya 打了個哈欠，晚安燈可以關了。',5);
  }
 }
 updateBadges(){
  const byId=this.ui.byId,date=this.life.now(),day=this.life.today(date),events=this.life.littleEvents(date);
  if(this.littleCard.open&&this.littleDay!==dateKey(date))this.openLittle();
  const complete=events.filter(event=>Object.prototype.hasOwnProperty.call(day.choices,event[0])).length;
  const unread=this.life.data.letters.filter(entry=>entry.unread).length;
  const collected=VISITORS.filter(v=>this.life.data.visitors[v.id].collected).length;
  for(const [id,text] of [['little-count',complete+'/'+events.length],['visitors-count',collected+'/'+VISITORS.length],['letters-count',unread?String(unread):'']]){
   if(byId(id).textContent!==text)byId(id).textContent=text;
  }
 }
 part(c,q){
  const shown=this.pose(c),height=q.y-(shown.y-(shown.z||0)-(shown.lift||0)),x=q.x-shown.x;
  const front=['curious-hello','turn-look','come-to-player','pet-happy','wake-stretch'].includes(shown.state)||this.world.close===shown.id;
  const facing=front?1:-shown.facing;
  const curled=shown.sleeping||['lounge','social-rest','curious-sun','furniture-hammock'].includes(shown.state);
  if(Math.abs(x)>27||height>(curled?5:7)||height<(curled?-28:-45))return null;
  if(height<(curled?-19:-32))return 'ear';
  if(x*facing>(curled?11:13)&&height>-(curled?12:26))return 'tail';
  if(height<-(curled?10:17))return 'head';
  return 'belly';
 }
 tap(c,part){
  if(this.life.pair){this.finishPair(c.id);return;}
  if(!this.canReact(c)){this.world.touchCat(c.id);return;}
  this.world.selected=c.id;
  const effect=this.life.touch(c.id,part,this.time);
  if(!effect)return;
  this.react(c,effect.pose,effect.depart);
  this.ui.sound(effect.pose==='smile'||effect.pose==='nuzzle'?'purr':'meow',c.id);
  this.ui.haptic('body',9,.1);
  // The first head tap also starts the existing close-up, where a swipe earns pat rewards.
  if(part==='head'&&effect.count===1&&!this.world.close&&!this.world.interacting&&!c.sleeping){
   const start=this.world.events.length;
   this.world.touchCat(c.id);
   for(const event of this.world.events.slice(start)){
    if(event.id===c.id&&event.type==='meow'&&event.text?.endsWith('注意到你了。'))event.text=null;
   }
  }
  this.ui.notify(effect.text,4.2);
  this.ui.save();this.ui.hud();
 }
 replyBubble(id){
  if(!this.life.bubbles[id])return;
  delete this.life.bubbles[id];
  const c=this.world.cats.find(cat=>cat.id===id);
  this.life.rememberCat(id);
  this.react(c,id==='lumi'?'hop':'nuzzle');
  this.ui.sound(id==='lumi'?'meow':'purr',id);
  this.ui.haptic('bubble',9,.08);
  this.ui.notify(this.canReact(c)
   ?(id==='lumi'?'Lumi 輕輕跳了一下。':'Hoya 偏過臉蹭了蹭。')
   :NAMES[id]+' · 你回應了這句悄悄話。');
  this.ui.save();
 }
 finishPair(id){
  const result=this.life.finishPair(id);
  if(!result)return;
  const now=Date.now();
  this.world.applyStatChanges(CAT_IDS.map((target,index)=>({target,stat:'bond',requestedDelta:result.stats[index]})),{source:'ROOM_PAIR'});
  for(const c of this.world.cats){
   if(result.stats[CAT_IDS.indexOf(c.id)]>0)this.world.resetBondTime(c,Math.max(now,c.bondLastProcessedAt));
   this.react(c,id===c.id?'hop':id?'nuzzle':'nap');
  }
  this.ui.notify(result.text,7);
  this.ui.save();this.ui.hud();
 }
 pose(cat){
  if(!this.started||!this.canReact(cat))return cat;
  const {floorBounds}=this.world,capX=x=>between(x,floorBounds.left+16,floorBounds.right-16);
  const p=this.life.pair;
  if(p){
   const age=this.time-p.started,lumi=cat.id==='lumi',side=lumi?-1:1,center=108;
   let x=center+side*20,y=245,state='lounge',facing=-side,lift=0;
   if(p.item.id==='cushion'){x=112+side*(17+Math.sin(age*7)*2);y=220;state=lumi?'play':'knead';}
   if(p.item.id==='sun'){x=70+side*23;y=220;state='curious-sun';}
   if(p.item.id==='sleep'){x=145+side*17;y=242;state='social-rest';}
   if(p.item.id==='chase'){
    const cycle=age*2.4+(lumi?0:-.75);
    x=113+Math.sin(cycle)*55;y=246+Math.cos(cycle)*19;
    state='pair-chase';facing=Math.cos(cycle)>0?1:-1;lift=Math.max(0,Math.sin(age*12))*3;
   }
   const mix=Math.min(1,age/.8);
   return {...cat,x:capX(cat.x+(x-cat.x)*mix),y:cat.y+(y-cat.y)*mix,z:0,lift,age,facing,level:0,jump:null,state,sleeping:false,
    lifeEffect:p.item.id==='sun'?{glyph:'·',age}:p.item.id==='sleep'?{glyph:'z',age}:null};
  }
  const cue=this.life.cues[cat.id];
  if(!cue)return cat;
  const age=this.time-cue.at,effect=POSES[cue.type],dir=cat.x<120?1:-1;
  const movement=cue.type==='dodge'||cue.type==='leave'?Math.sin(Math.PI*Math.min(1,age/1.45))*(cue.type==='dodge'?10:7)*dir:0;
  return {...cat,x:capX(cat.x+movement),age,lifeEffect:{...effect,age},
   state:effect.state||cat.state,sleeping:effect.state?false:cat.sleeping,
   petGlow:cue.type==='smile'?.6:cat.petGlow};
 }
 drawOverlay(project,{obscured=false,close=false}={}){
  const {byId}=this.ui,scene=byId('scene'),width=scene.clientWidth,height=scene.clientHeight;
  const pair=byId('pair-choices'),visitor=byId('visitor-knock');
  pair.hidden=!this.life.pair||obscured;
  visitor.hidden=!this.life.visitor||!!this.visitorReaction||obscured||close;
  if(!visitor.hidden){
   const p=project(102,105);
   visitor.style.left=Math.round(between(p.x,45,width-48))+'px';visitor.style.top=Math.round(between(p.y-51,4,height-62))+'px';
   const name=this.life.visitor.item.kind+'拜訪了';
   if(visitor.textContent!==name)visitor.textContent=name;
  }
  const positions=this.world.cats.map(c=>{
   const cat=this.pose(c),feet=cat.y-(cat.z||0)-(cat.lift||0);
   return {c,p:project(cat.x,feet-43),speech:this.life.bubbles[c.id]};
  });
  const visible=positions.filter(({c,p,speech})=>this.started&&speech&&!obscured&&!this.life.pair&&this.canReact(c)
   &&p.x>=0&&p.x<=width&&p.y>=0&&p.y<=height).sort((a,b)=>a.p.x-b.p.x);
  const separate=visible.length===2&&Math.abs(visible[0].p.x-visible[1].p.x)<180&&Math.abs(visible[0].p.y-visible[1].p.y)<90;
  for(const {c,p,speech} of positions){
   const button=this.bubbleButtons[c.id],index=visible.findIndex(entry=>entry.c===c);
   button.hidden=index<0;
   if(button.hidden)continue;
   if(button.dataset.line!==speech.text){
    button.dataset.line=speech.text;
    button.replaceChildren(this.ui.text('strong',NAMES[c.id]),document.createTextNode(MyCats.text(speech.text)));
    button.setAttribute('aria-label',MyCats.text(NAMES[c.id]+'：'+speech.text)+'　點一下回應');
   }
   const x=separate?width*(index===0?.25:.75):p.x,margin=button.offsetWidth/2+2;
   button.style.left=Math.round(between(x,margin,width-margin))+'px';
   button.style.top=Math.round(between(p.y-5,button.offsetHeight+4,height-8))+'px';
  }
 }
 open(title,mode,nodes){
  this.dialogMode=mode;
  this.ui.open(title);
  this.ui.body.replaceChildren(...nodes);
  this.ui.body.scrollTop=0;
 }
 closeButton(){return this.ui.button('回到房間',()=>this.ui.dialog.close(),'dialog-primary');}
 hideLittle(minimized=false){
  this.ui.byId('little-open').setAttribute('aria-label',minimized?'展開小插曲':'小插曲');
  this.ui.setFooterCard('little',false);
 }
 showLittleResult(id,index,result){
  const body=this.ui.byId('little-body');
  const kind=({
   leaf:'leaf',vase:'leaf',rain:'drops',paws:index?'drops':'butterfly',
   bird:'butterfly',birdfeather:'butterfly',moth:'butterfly',shadow:index?'sparkle':'butterfly',
   blanket:'hearts',cushion:'hearts',moon:'hearts',sunspot:'hearts'
  })[id]||'sparkle';
  const symbols={leaf:'🍃',hearts:'♥♥♥',butterfly:'🦋',drops:'💧💧💧',sparkle:'✦🍃✦'};
  const stage=document.createElement('div');
  stage.className='little-effect';
  stage.dataset.effect=kind;
  stage.setAttribute('aria-hidden','true');
  for(const symbol of symbols[kind])stage.append(this.ui.text('span',symbol));
  const line=this.ui.text('p',result);
  line.setAttribute('role','status');
  this.littleHold=setTimeout(()=>{
   if(!this.littleCard.open)return;
   body.replaceChildren(stage,line);
   body.scrollTop=0;
   stage.addEventListener('animationend',event=>{
    if(event.target===stage && stage.isConnected && this.littleCard.open)this.hideLittle(true);
   });
  },300);
 }
 openLittle(){
  clearTimeout(this.littleHold);
  const {byId,button,text}=this.ui,date=this.life.now();
  this.littleDay=dateKey(date);
  const day=this.life.today(date),items=this.life.littleEvents(date);
  const current=items.find(item=>!Object.prototype.hasOwnProperty.call(day.choices,item[0]));
  const nodes=[];
  if(current){
   const [id,title,prompt,...choices]=current;
   nodes.push(text('h3',title),text('p',prompt));
   const options=document.createElement('div');
   options.className='footer-card-options';
   choices.forEach(([name],index)=>options.append(button(name,()=>{
    if(this.littleDay!==dateKey(this.life.now())){this.openLittle();return;}
    const result=this.life.answerLittle(id,index);
    if(!result){this.openLittle();return;}
    if(id==='rain')this.rainUntil=this.time+9;
    if(id==='bird')this.littleBirdUntil=this.time+7;
    this.react(this.world.current,index?'nuzzle':'hop');
    this.ui.save();this.updateBadges();
    for(const option of options.children)option.disabled=true;
    this.showLittleResult(id,index,result);
   },'footer-card-choice')));
   nodes.push(options);
  }else nodes.push(text('h3','今日已完成'));
  const done=items.filter(item=>Object.prototype.hasOwnProperty.call(day.choices,item[0]));
  if(done.length){
   const log=document.createElement('ul');
   log.className='little-history';
   for(const item of done){
    const id=item[0];
    log.append(text('li',item[3+day.choices[id]][1]));
   }
   nodes.push(log);
  }
  const body=byId('little-body');
  body.replaceChildren(...nodes);
  body.scrollTop=0;
  byId('little-open').removeAttribute('aria-label');
  this.ui.setFooterCard('little',true);
 }
 visitorCards(){
  const {text}=this.ui;
  const cards=document.createElement('ul');cards.className='visitor-guide';
  for(const v of VISITORS){
   const d=this.life.data.visitors[v.id],card=document.createElement('li'),icon=text('span','●','visitor-icon');
   icon.style.setProperty('--visitor-fur',v.color);icon.setAttribute('aria-hidden','true');
   const copy=document.createElement('div');
   copy.append(text('strong',v.name+' · '+v.kind+' · '+(d.collected?'已收錄':'待收錄')),
    text('p',v.nature+' · 來過 '+d.visits+' 次'));
   card.append(icon,copy);cards.append(card);
  }
  return cards;
 }
 openGuide(){
  const {button,text}=this.ui;
  const intro=document.createElement('div');
  intro.className='visitor-guide-intro';
  intro.append(text('p','只記圖鑑，不影響數值。','dialog-muted'));
  if(this.life.visitor)intro.append(button('看看訪客',()=>this.openVisitor(),'dialog-primary'));
  const nodes=[intro];
  nodes.push(this.visitorCards());
  if(VISITORS.every(v=>this.life.data.visitors[v.id].collected))nodes.push(text('p','圖鑑集齊了！','dialog-result'));
  this.open('訪客圖鑑','guide',nodes);
 }
 visitorInWindow(){
  const reaction=this.visitorReaction;
  if(!reaction)return this.life.visitor;
  const age=this.time-reaction.startedAt;
  const opacity=between(1-(age-VISITOR_REACTION_SECONDS)/VISITOR_FADE_SECONDS,0,1);
  return {item:reaction.item,symbol:reaction.symbol,age,opacity};
 }
 openVisitor(){
  if(!this.life.visitor){this.openGuide();return;}
  const {item}=this.life.visitor,{text,button}=this.ui;
  const nodes=[text('p',item.nature)];
  for(const [label,symbol] of [['輕聲打招呼','♥'],['輕輕唱歌','♪']]){
   nodes.push(button(label,()=>this.reactToVisitor(symbol),'dialog-choice'));
  }
  this.open(item.name+' · '+item.kind,'visitor',nodes);
 }
 reactToVisitor(symbol){
  const result=this.life.answerVisitor();
  if(!result)return;
  // Keep drawing the same visit after recording the answer and clearing its model state.
  this.ui.haptic('visitor',9);
  this.visitorReaction={...result,symbol,startedAt:this.time};
  this.dialogMode='visitor-reaction';
  this.ui.body.replaceChildren();
  this.ui.save();this.updateBadges();
 }
 finishVisitorReaction(){
  const reaction=this.visitorReaction;
  if(!reaction||this.time-reaction.startedAt<VISITOR_REACTION_SECONDS+VISITOR_FADE_SECONDS)return;
  this.visitorReaction=null;
  if(!this.ui.dialog.open||this.dialogMode!=='visitor-reaction')return;
  const {item,visits}=reaction;
  const line=this.ui.text('p',`已經記入圖鑑了，${item.name}來過 ${visits} 次。`);
  line.setAttribute('role','status');
  line.tabIndex=-1;
  this.open(item.name,'visitor-result',[line]);
  this.ui.dialog.setAttribute('data-visitor-result','');
  line.focus({preventScroll:true});
 }
 openLetters(){
  const {text}=this.ui,letters=this.life.data.letters;
  const nodes=letters.length?[...letters].reverse().map(entry=>{
   const [id,content]=LETTERS[entry.index],card=document.createElement('article');
   card.className='life-letter';
   const date=text('time',entry.date.slice(5).replace('-','/'));
   date.dateTime=entry.date;
   const byline=text('small','');
   byline.append(date,document.createTextNode(' '+MyCats.name(id)));
   card.append(byline,text('p',content));entry.unread=false;
   return card;
  }):[text('p','離線滿 2 小時後會收到紙條。')];
  this.open('小紙條','letters',nodes);
  this.updateBadges();this.ui.save();
 }
 openGoodnight(spoken=false){
  const {text,button}=this.ui;
  if(!spoken){
   this.open('晚安，Lumi 和 Hoya','goodnight',[
    text('p','一起說晚安吧。'),
    button('跟牠們說晚安',()=>{
     for(const cat of this.world.cats)this.react(cat,'yawn');
     this.ui.sound('purr');this.openGoodnight(true);
    },'dialog-primary')
   ]);
   return;
  }
  this.open('晚安，Lumi 和 Hoya','goodnight',[
   text('p','首次關燈，兩貓心情各 +4。'),
   text('p','未滿 10 分鐘開燈：'),
   text('p','兩貓心情各 −4，怒氣各 +15。'),
   text('p','隔天早晨無固定獎勵。'),
   button('關燈',()=>{
    this.world.toggleNight();
    if(this.world.isGoodnightMode){
     const evening=this.life.now();
     if(evening.getHours()<6)evening.setDate(evening.getDate()-1);
     this.life.data.lastGoodnight=dateKey(evening);
     for(const cat of this.world.cats){
      if(!this.canReact(cat))continue;
      this.react(cat,'nap');
      if(!cat.sleeping&&!cat.toiletCommitted){
       const bedX=cat.id==='lumi'?112:192;
       this.world.target(cat,bedX,217,'bed');
      }
     }
     this.ui.notify('晚安。只留窗外一點點月光。',6);
    }
    this.ui.syncNight();this.ui.save();this.ui.hud();this.ui.dialog.close();
   },'dialog-primary')
  ]);
 }
}
root.LifeRoom=LifeRoom;
})(window);
