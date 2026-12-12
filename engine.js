/* Pure simulation. Coordinates are in the 240 × 320 room, independent of display size. */
(function(root){
'use strict';
const clamp=(n,a=0,b=100)=>Math.max(a,Math.min(b,n));
const APP_VERSION='v0.2.0-Phase2-dev.2';
const defs={lumi:{name:'Lumi',speed:17,pat:1.5,rest:6,sleepAnger2:15,sleepAnger3:30,fastAnger:20,sensitiveAnger:25},hoya:{name:'Hoya',speed:28,pat:1,rest:3,sleepAnger2:20,sleepAnger3:40,fastAnger:30,sensitiveAnger:35}};
const stats=['hunger','mood','energy','sleepiness','bond','anger'];
const formalStats=['hunger','mood','energy','bond'];
const statLimits={hunger:[0,20],mood:[0,20],energy:[0,20],bond:[0,10],water:[0,15]};
const OFFLINE_RULES=Object.freeze({maxSeconds:72*3600,foregroundGapSeconds:5,maxNewMesses:1,floors:Object.freeze({hunger:Math.ceil(20*.4),mood:Math.ceil(20*.5),clean:Math.ceil(30*.4),water:Math.ceil(15*.4)}),bondFloor:3});
const DAY_MS=86400000;
const FLOWER_RULES=Object.freeze({intervalMs:600000,droopMs:300000,lockMs:600000,spillMax:6,puddlePenalty:2,leavesPenalty:2});
const HEALTH_RULES=Object.freeze({hungryAwayMs:DAY_MS,hungryAt:8,dropsPrice:15,preventionMs:3*DAY_MS,skipPrice:20,restMs:6000,treatmentMs:5*60000,rideSeconds:8});
const validTime=n=>Number.isFinite(n)&&n>=0&&n<=8640000000000000;
const bondDecaySteps=elapsed=>elapsed>30*DAY_MS?5:elapsed>=15*DAY_MS?4:elapsed>=8*DAY_MS?3:elapsed>=4*DAY_MS?2:elapsed>=2*DAY_MS?1:0;
const THREAT_EFFECTS={THUNDER:{mood:-2},LOUD_NOISE:{mood:-2},DOG:{mood:-2,energy:-1},WOLF:{mood:-4,energy:-2},BEAR:{mood:-6,energy:-2}};
const cleanByPoops=[30,26,22,18,14,10,6,2,0];
const getCleanlinessFromPoops=poops=>cleanByPoops[clamp(Math.floor(Number(poops)||0),0,8)];
const MESS_PENALTIES={plant:3,curtain:2,catTree:3,lamp:2,litter:3,water:2};
const MESS_KEYS=Object.keys(MESS_PENALTIES);
const FOOD_BOWL_LIFETIME=120;
const REWARD_FOODS={fish:{name:'小魚乾',price:15,duration:3,mood:1,meows:[1,1],heartEvery:1},can:{name:'高級罐頭',price:30,duration:6,mood:2,meows:[2,2],heartEvery:.75},catnip:{name:'貓薄荷零食',price:50,duration:10,mood:1,meows:[3,3],heartEvery:.6},silvervine:{name:'木天蓼',price:50,duration:10,mood:1,meows:[3,3],heartEvery:.6},fishOil:{name:'貓魚油',price:40,duration:6,mood:2,meows:[2,2],heartEvery:.75},freezeDried:{name:'貓凍乾',price:20,duration:3,mood:1,meows:[2,2],heartEvery:1},dental:{name:'貓潔牙餅',price:30,duration:5,mood:1,meows:[2,2],heartEvery:.8}};
const freshBuckets=()=>({activeHunger:0,activeMood:0,activeEnergy:0,sleepEnergy:0,activeWater:0,offlineHunger:0,offlineMood:0,offlineEnergy:0,offlineWater:0,toilet:0,naturalPoop:0,anger:0});
const windowApproachPoint={x:70,y:216},windowJumpPoint={x:70,y:211},windowPerchLeft={x:48,y:258,z:110},windowPerchRight={x:92,y:258,z:110};
const windowPlatform={level:4,x:70,y:258,z:110,kind:'window',halfWidth:50};
const HAMMOCK_X=86;
const platforms=[{level:1,x:18,y:258,z:32,kind:'tree'},{level:2,x:39,y:258,z:80,kind:'tree'},{level:3,x:183,y:258,z:104,kind:'cabinet',halfWidth:42},windowPlatform];
// Blank wall route: enters above the sideboard, skirts the shelf/pictures/window, then exits left.
const geckoPath=[[276,146],[250,145],[235,132],[235,96],[229,75],[223,45],[218,25],[200,13],[160,11],[130,11],[95,10],[55,12],[25,16],[5,12],[-15,25],[-18,60],[-25,95],[-32,130],[-45,151]];
const paintingNames=['莫內・睡蓮','星夜','梵谷自畫像','戴珍珠耳環的少女','吶喊','神奈川沖浪裏','雪國女王風格','長髮塔樓公主風格','海島冒險少女風格','蒙眼術師風格','Lumi','Hoya'];
const PAINTING_PRICE=5;
const SEASONAL_BED_RENT=60, SEASONAL_BED_PERMANENT=250, SEASONAL_BED_DURATION=7*DAY_MS;
const lunarCalendar=new Intl.DateTimeFormat('en-US-u-ca-chinese',{month:'numeric',day:'numeric',timeZone:'UTC'});
// Some ICU releases place 2027 New Year one day late. HKO calendar T2027e:
// https://www.hko.gov.hk/en/gts/time/calendar/text/files/T2027e.txt
const lunarNewYears=new Map([[2027,Date.UTC(2027,1,6)]]);
function lunarNewYear(year){
 if(!lunarNewYears.has(year)){
  // Convert civil dates at UTC midnight, independent of the player's UTC offset.
  for(let day=Date.UTC(year,0,20);day<=Date.UTC(year,1,21);day+=86400000){
   const parts=lunarCalendar.formatToParts(day);
   if(['month','day'].every(type=>parts.some(p=>p.type===type&&p.value==='1'))){
    lunarNewYears.set(year,day);
    break;
   }
  }
 }
 return lunarNewYears.get(year);
}
function newYearWindow(date){
 const month=date.getMonth(),day=date.getDate(),hour=date.getHours();
 if(month===11&&day===31)return hour>=18;
 if(month===0&&day===1)return hour<1||(hour>=18&&hour<23);
 return null; // Ordinary nights keep their existing occasional sky events.
}
function festivalAt(now=Date.now()){
 const date=new Date(now),year=date.getFullYear(),month=date.getMonth(),day=date.getDate();
 if(newYearWindow(date))return 'newYear';
 if(month===11&&day>=18&&day<=26)return 'christmas';
 if((month===9&&day>=24)||(month===10&&day===1))return 'halloween';
 if(month<=1){
  const offset=(Date.UTC(year,month,day)-lunarNewYear(year))/86400000;
  // New Year's Eve is day -1, the seventh day is +6.
  if(offset>=-8&&offset<=6)return 'lunar';
 }
 return null;
}
const COLLECTIONS={
 fireworks:{name:'跨年煙火',festival:'newYear',free:true},
 pumpkins:{name:'南瓜燈與掛飾',festival:'halloween',free:true},
 pumpkinHat:{name:'小南瓜帽',festival:'halloween',price:200,copy:'兩頂小帽子，像兩顆圓南瓜。'},
 doorway:{name:'門口春聯與燈籠',festival:'lunar',free:true},
 crackers:{name:'窗邊紙鞭炮',festival:'lunar',free:true},
 scarf:{name:'小紅圍巾',festival:'lunar',free:true},
 couplets:{name:'春聯套組',festival:'lunar',price:200,copy:'窗框貼上了新春聯。'},
 lanterns:{name:'紅燈籠',festival:'lunar',price:200,copy:'窗邊亮起兩盞燈。'},
 lunarSet:{name:'春聯＋紅燈籠',festival:'lunar',price:350,bundle:['couplets','lanterns'],copy:'窗邊添了年味。'},
 snow:{name:'窗邊飄雪',festival:'christmas',free:true},
 christmasTree:{name:'聖誕樹',price:350,festival:'christmas',copy:'兩隻貓都有小聖誕帽了。'},
 stocking:{name:'聖誕襪',price:200,festival:'christmas',copy:'窗邊多了一隻小紅襪。'},
 tree:{name:'木製貓爬架',price:200,copy:'Lumi 會沿著木桿爬上去。'},
 bed:{name:'永久季節睡墊',price:SEASONAL_BED_PERMANENT,copy:'兩隻貓的床都有新花色。'},
 hammock:{name:'窗邊吊床',price:350,copy:'Hoya 會在窗下打盹。'},
 projector:{name:'星空投影燈',price:600,copy:'入夜後，牠們會抬頭看星星。'},
 photos:{name:'照片牆',price:1000,copy:'把相簿裡的照片掛起來，貓咪會去端詳。'}
};
const EMPTY_BED={mode:null,active:false,type:null,purchasedAt:0,expiresAt:0};
const CARE_STEPS=[
 {label:'餵一口水',text:{lumi:'Lumi 小口舔完了水，耳朵動了一下。',hoya:'Hoya 聞了聞，慢慢喝下幾口水。'},sound:'drink'},
 {label:'輕輕安撫',text:{lumi:'Lumi 靠住你的手，發出很輕的呼嚕。',hoya:'Hoya 慢慢眨了眼，身體放鬆了一點。'},sound:'purr'},
 {label:'讓牠休息',text:{lumi:'Lumi 把頭埋進前爪，安穩睡著了。',hoya:'Hoya 把尾巴繞在身邊，安靜睡著了。'},sound:'note'}
];
const DAY_CHOICES=[
 {time:'午後',stories:[
  ['窗邊留著一小塊陽光。',['陪 Lumi 曬太陽','Lumi 在暖暖的光裡翻了個身。','lumi','mood',2],['陪 Hoya 坐一會','Hoya 安靜地靠在你旁邊。','hoya','energy',2]],
  ['找不到昨天那顆毛線球。',['和 Lumi 踢踢紙球','Lumi 把紙球踢進了地毯中央。','lumi','mood',2],['和 Hoya 找找看','Hoya 從桌腳邊撥出一小團線。','hoya','mood',2]],
  ['一隻蝴蝶停在窗外。',['陪 Hoya 看蝴蝶','Hoya 盯著窗沿，尾巴晃了一下。','hoya','mood',2],['替 Lumi 留出窗台','Lumi 伸了個懶腰，跳到光裡。','lumi','energy',2]]
 ]},
 {time:'黃昏',stories:[
  ['一枝小花歪向了窗台邊。',['扶好花瓶','Lumi 探頭聞聞，最後打了個小噴嚏。','lumi','mood',2],['把 Hoya 抱遠一些','Hoya 放鬆下來，把尾巴捲在腳邊。','hoya','mood',2]],
  ['斜斜的光落在地毯上。',['給 Lumi 留個玩耍位置','Lumi 在地毯上跳了兩步，追自己的影子。','lumi','mood',2],['替 Hoya 整平小毯子','Hoya 踩了踩，選了最平的一角。','hoya','energy',2]],
  ['窗外響起一陣細細的風聲。',['陪 Lumi 聽風','Lumi 豎起耳朵，跟你一起望向窗外。','lumi','mood',2],['拉上半邊窗簾','Hoya 在安靜的一邊躺了下來。','hoya','mood',2]]
 ]},
 {time:'睡前',stories:[
  ['房間慢慢安靜了。',['講個短故事','Lumi 聽到一半就打了個大哈欠。','lumi','energy',2],['留一盞小燈','Hoya 在暖光裡慢慢閉上眼睛。','hoya','energy',2]],
  ['兩隻貓在睡墊前繞了幾圈。',['陪 Lumi 玩最後一下','Lumi 輕輕碰了一下羽毛，心滿意足地走開。','lumi','mood',2],['陪 Hoya 安靜坐坐','Hoya 靠在你腳邊，呼吸漸漸放慢。','hoya','energy',2]],
  ['晚上只聽得見雨點般的小聲呼吸。',['哼一段歌給 Lumi','Lumi 轉了一小圈，把自己團起來。','lumi','energy',2],['替 Hoya 折好毯子','Hoya 踩在毯子上，輕輕眨了眼。','hoya','mood',2]]
 ]}
];
function calendarDay(now){
 const day=new Date(now);
 return Math.floor(Date.UTC(day.getFullYear(),day.getMonth(),day.getDate())/DAY_MS);
}
function careWeek(now){
 const monday=new Date(now);
 monday.setDate(monday.getDate()-(monday.getDay()+6)%7);
 return localDayKey(monday.getTime());
}
const seasonalBedTypeAt=(now=Date.now())=>{const month=new Date(now).getMonth()+1;return month>=4&&month<=9?'cool':'warm';};
const DAILY_FULL_STATS=['hunger','mood','energy','bond','clean','water'];
const LITTER_SPILL_CHANCE=.25;
// Fixed rewards live here; derived/time-based rules are named explicitly for review.
const ACTIONS={
 PLAY_WAND:{category:'ACTIVE_INTERACTION',stats:{hunger:0,mood:2,energy:2,bond:1},bells:2,dailyActiveInteractionBells:true,limit:'one per cat per effective session; full rewards for the first 20 bells/day',reason:'有效逗貓棒追逐'},
 PLAY_YARN:{category:'ACTIVE_INTERACTION',stats:{hunger:-2,mood:2,energy:2,bond:1},bells:2,dailyActiveInteractionBells:true,limit:'one per cat per effective session; full rewards for the first 20 bells/day',reason:'有效毛線球玩耍'},
 PET_GENTLE_STROKE:{category:'ACTIVE_INTERACTION',stats:{bond:1},existingStats:{mood:2},bells:0,limit:'two milestones per pet session'},
 PET_BELLS:{category:'ACTIVE_INTERACTION',stats:{},bells:4,dailyActiveInteractionBells:true,limit:'effective stroke; >8s interval; full rewards for the first 20 bells/day',reason:'溫柔摸摸',existingRule:true},
 CAT_EAT_FOOD:{category:'FEED',stats:{},existingStats:{mood:2},bells:0,derived:'Hunger +1 per 4 food units; finish meal only if Hunger increased',limit:'one completion per meal'},
 DAILY_COMPANIONSHIP_REWARD:{category:'DAILY',stats:{bond:2},bells:10,limit:'first completed companionship globally per local day',reason:'今天第一次好好陪伴',existingRule:true},
 DEFEND_CATS_SUCCESS:{category:'EVENT',stats:{mood:2},bells:0,limit:'both cats once on successful wolf/bear defense',existingRule:true},
 WOLF_DEFENDED:{category:'EVENT',stats:{},bells:2,limit:'once per successfully defended threat',reason:'趕走狼',existingRule:true},
 BEAR_DEFENDED:{category:'EVENT',stats:{},bells:2,limit:'once per successfully defended threat',reason:'趕走熊',existingRule:true},
 DOG_FRIENDLY:{category:'EVENT',stats:{},bells:2,limit:'once after five friendly touches',reason:'完成摸摸狗狗',existingRule:true},
 MOSQUITO_HIT:{category:'EVENT',stats:{},bells:2,limit:'once per mosquito',reason:'打到蚊子',existingRule:true},
 MOUSE_ASSISTED:{category:'EVENT',stats:{},bells:2,limit:'once per mouse',reason:'趕走老鼠',existingRule:true},
 ANT_HIT:{category:'EVENT',stats:{},bells:2,limit:'once per ant',reason:'清掉螞蟻',existingRule:true},
 CAT_SOCIAL_COMPLETE:{category:'CAT_AI',stats:{mood:4},bells:0,limit:'both cats after completed rub/knead',existingRule:true},
 PET_FAST_SWIPE:{category:'PLAYER_ACTION',stats:{mood:-1,bond:-1},bells:0,existingRule:true},
 PET_SENSITIVE_AREA:{category:'PLAYER_ACTION',stats:{mood:-1,bond:-1},bells:0,existingRule:true},
 SLEEP_INTERRUPT_THIRD:{category:'PLAYER_ACTION',stats:{mood:-2,bond:-2},bells:0,limit:'third and later sleep interruptions',existingRule:true},
 BIRD_WATCH_STARTLE:{category:'PLAYER_ACTION',stats:{mood:-2},bells:0,limit:'once per perched visit',existingRule:true},
 NIGHT_LIGHT_FIRST_REWARD:{category:'PLAYER_ACTION',stats:{mood:4},bells:0,limit:'both cats once per evening',existingRule:true},
 NIGHT_LIGHT_EARLY_REOPEN:{category:'PLAYER_ACTION',stats:{mood:-4},bells:0,limit:'both cats when reopened within ten minutes',existingRule:true},
 PLAY_EXERTION:{category:'CAT_AI',stats:{hunger:-2},bells:0,limit:'after hidden play fatigue expires',existingRule:true},
 SEASONAL_BED_DAILY:{category:'CAT_AI',stats:{mood:2,energy:2},bells:6,limit:'one per cat/day during purchased bed validity',reason:'季節睡墊休息',existingRule:true},
 SEASONAL_BED_PAIR:{category:'DAILY',stats:{},bells:4,limit:'both cats completed seasonal rest, once/day',reason:'Lumi & Hoya 都休息好了',existingRule:true},
 FULL_STAT_REWARD:{category:'DAILY',stats:{},bells:5,limit:'each of six stat categories once/day; Bond needs intimate interaction',reason:'首次滿值',existingRule:true},
 REFILL_WATER:{category:'PLAYER_ACTION',stats:{water:15},bells:0,derived:'clamp to 15; Clean recomputed',existingRule:true},
 CAT_DRINK:{category:'CAT_AI',stats:{water:-1},bells:0,derived:'Clean recomputed',existingRule:true},
 PLAYER_SCOOP_LITTER:{category:'PLAYER_ACTION',stats:{},bells:0,derived:'Poops -1; Clean from lookup minus water/mess penalties',existingRule:true},
 CLEAN_MESS:{category:'PLAYER_ACTION',stats:{},bells:0,derived:'remove one MESS_PENALTIES entry; recompute Clean',existingRule:true},
 LITTER_COMPLETE:{category:'CAT_AI',stats:{},bells:0,derived:'Poops +1; Clean lookup; spill roll 25%',existingRule:true},
 ROOM_MESS:{category:'CAT_AI',stats:{},bells:0,derived:'MESS_PENALTIES; at most five distinct messes',existingRule:true},
 THREAT_ARRIVAL:{category:'ENV_EVENT',stats:{},bells:0,derived:'THREAT_EFFECTS applied to selected random cat',existingRule:true},
 AMBIENT_WATCH:{category:'ENV_EVENT',stats:{},bells:0,limit:'bird/butterfly/plane/meteor/gecko and autonomous mouse/ant chase'},
 REWARD_FOOD:{category:'PLAYER_ACTION',stats:{},bells:0,derived:'REWARD_FOODS stats/price; random one or both cats',existingRule:true},
 BUY_PAINTING:{category:'PLAYER_ACTION',stats:{},bells:-PAINTING_PRICE,limit:'a different painting and sufficient balance',existingRule:true},
 PERMANENT_BED_DAILY:{category:'CAT_AI',stats:{mood:2,energy:2},bells:2,limit:'once per cat/day',reason:'在永久睡墊上休息'},
 ELAPSED_TIME:{category:'TIME_OFFLINE',stats:{},bells:0,derived:'advanceTime/applyOffline: existing hunger/mood/energy/water/toilet buckets',existingRule:true}
};
for(const action of Object.values(ACTIONS)){action.dailyActiveInteractionBells??=false;action.limit??='per accepted action';action.allowZero=true;Object.freeze(action.stats);if(action.existingStats)Object.freeze(action.existingStats);Object.freeze(action);}Object.freeze(ACTIONS);
const localDayKey=(now=Date.now())=>new Date(now).toLocaleDateString('en-CA');
const freshDailyBellRewards=(now=Date.now())=>({date:localDayKey(now),firstCompanion:false,activeInteractionBells:0,fullStats:Object.fromEntries(DAILY_FULL_STATS.map(key=>[key,false]))});
function freshCat(id){return {id,level:0,z:0,lift:0,jump:null,desiredLevel:0,resume:null,pendingCall:false,windowIntent:null,x:id==='lumi'?82:164,y:id==='lumi'?235:261,tx:120,ty:260,facing:id==='lumi'?1:-1,state:'idle',timer:2,age:0,hunger:8,mood:12,energy:12,sleepiness:15,bond:0,lastEffectiveInteractionAt:Date.now(),bondLastProcessedAt:Date.now(),bondDecayApplied:0,anger:0,toiletNeed:0,toiletDelayRemaining:0,poopQueue:0,poopTimer:0,queuedToilet:false,timeBuckets:freshBuckets(),interrupts:0,sleeping:false,goal:null,petGlow:0,petTotal:0,rewardAt:0,wandHungerSeconds:0};}
class World{
 litterSpillChance=LITTER_SPILL_CHANCE;
 litterDebug=false;
 wetFootprints=[];
 visualRandom=Math.random;
 traceLitter(message){if(this.litterDebug)console.log('[LITTER] '+message);}
 litterCleanAt=-Infinity;
 floorBounds={left:-30,right:270,bottom:299};
 litter={x:234,y:289};
 yarn={x:145,y:278};
 fountain={x:6,y:294};
 refillWater(){if(this.water>=15){this.emit('note','已經滿水了，不用再補囉！');return false;}this.applyAction('REFILL_WATER','shared');this.checkDailyFullStats(['water','clean']);this.emit('note','飲水機已補滿，水量 15/15。');return true;}
 playYarn(){if(this.careBlocked(this.current)||this.interacting||this.toy||this.current.sleeping)return false;this.endSocial();this.yarnBumpUntil=this.time+.55;this.beginPlaySession(this.current,'PLAY_YARN');this.current.yarnUntil=this.time+12;this.emit('yarn-bump');return true;}
 updateYarnPlay(){
  if(this.time<(this.nextYarnPlay??75)||this.wolf||this.critter||this.plane||this.bird||this.social||this.close||this.toy||this.cats.some(c=>c.yarnUntil>this.time))return;
  this.nextYarnPlay=this.time+75+this.random()*90;
  const cats=this.cats.filter(c=>!this.careBlocked(c)&&!c.sleeping&&!c.level&&!c.jump&&c.energy>2&&c.anger<30&&!c.goal&&['idle','sit','wander'].includes(c.state));
  if(!cats.length)return;
  const c=cats[Math.floor(this.random()*cats.length)];this.beginPlaySession(c,'PLAY_YARN');c.yarnUntil=this.time+8;this.emit('note',`${defs[c.id].name} 發現毛線球，伸手撥了撥。`,c);
 }
 updateCritter(dt){
  if(this.critterPop){this.critterPop.age+=dt;if(this.critterPop.age>=.4)this.critterPop=null;}
  if(this.critter?.kind==='food-mouse'&&!this.isGoodnightMode&&!this.rewardFood&&!this.toy){this.updateFoodMouse(this.critter,dt);return;}
  if(this.isGoodnightMode&&this.critter?.kind!=='food-mouse'){if(this.critter)this.clearCritter('interrupt');return;}
  if(this.storm||this.wolf||this.rewardFood||this.toy){this.clearCritter('interrupt');return;}
  if(!this.critter){
   if(this.messyObjects.water&&this.time>=(this.nextSpillAnt??15)){
    this.nextSpillAnt=this.time+55+this.random()*30;
    if(this.startContextAnt(true))return;
   }
   if(this.time<(this.nextCritter??300))return;
   if(this.wolf||this.plane||this.bird||this.social||this.close||this.toy||this.cats.some(c=>c.yarnUntil>this.time)){this.nextCritter=this.time+15;return;}
 this.nextCritter=this.time+90+this.random()*150;
   const cats=this.cats.filter(c=>!this.careBlocked(c)&&!c.sleeping&&!c.level&&!c.jump&&c.toiletNeed<100&&c.anger<30);
   const kind=this.random()<.5?'mouse':'ant',direction=kind==='mouse'?-1:1,contextual=kind==='ant'&&this.messyObjects.water,follows=!contextual&&(kind==='mouse'||this.random()<.65),target=follows?cats[Math.floor(this.random()*cats.length)]:null;
   this.critter={kind,contextual,colorVariant:kind==='ant'?Math.floor(this.random()*2):0,soundId:kind==='mouse'?'mouse-'+(++this.critterSerial):null,direction,age:0,travelAge:0,duration:9,x:direction>0?this.floorBounds.left-16:this.floorBounds.right+16,y:kind==='mouse'?this.floorBounds.bottom-48:this.floorBounds.bottom-8,target:target?.id||null,hopTriggered:false,bellRewarded:false,fleeing:false};
   if(kind==='mouse')this.emit('squeak',null,null,{critterId:this.critter.soundId});return;
  }
  const v=this.critter;if(v.kind==='food-mouse'){this.updateFoodMouse(v,dt);return;}v.age+=dt;if(v.contextual&&!v.fleeing&&v.x>=this.fountain.x+35&&v.drinkAge==null&&this.messyObjects.water){const before=this.careScore(),clean=this.cleanliness;v.drinkAge=0;this.antDirty=true;this.emitStatFeedback([{id:'shared',stat:'cleanliness',delta:this.cleanliness-clean}],before,this.careScore(),'ANT_DRINK');this.emit('note','螞蟻開始喝水，潔淨再減 1。加上水漬減 2，合計最多減 3。');}if(v.drinkAge!=null&&!v.fleeing&&v.drinkAge<4){v.drinkAge+=dt;return;}const travelBefore=Number.isFinite(v.travelAge)?v.travelAge:Math.max(0,v.age-dt);v.travelAge=travelBefore+dt*(v.fleeing?3.5:1);const p=Math.min(1,v.travelAge/v.duration),left=this.floorBounds.left-16,right=this.floorBounds.right+16;v.x=v.direction>0?left+(right-left)*p:right-(right-left)*p;if(v.contextual&&v.drinkAge==null)v.y=this.fountain.y-3+Math.min(1,Math.max(0,(v.x-this.fountain.x+5)/40))*6;
  const c=this.cats.find(c=>c.id===v.target);if(c&&!v.hopTriggered&&p>=.32){v.hopTriggered=true;this.startCritterHop(c);}
  if(p>=1)this.clearCritter(v.interrupted?'interrupt':'natural');
 }
 startCritterHop(c,forced=false){if(!c||this.careBlocked(c)||c.level||c.jump)return false;if(c.critterHop&&!forced)return false;c.critterHop={age:0,duration:forced?.5:.58};c.lift=0;this.set(c,'chase-critter');return true;}
 updateCritterHop(c,dt){const hop=c.critterHop;if(!hop)return false;hop.age+=dt;const p=Math.min(1,hop.age/hop.duration);c.lift=Math.sin(p*Math.PI)*9;if(p>=1){c.lift=0;c.critterHop=null;if(c.goal==='critter')this.set(c,'chase-critter');}return true;}
 clearCritter(reason='natural'){if(!this.critter)return false;const v=this.critter,c=this.cats.find(cat=>cat.id===v.target);if(c){c.critterHop=null;c.lift=0;if(c.goal==='critter'){c.goal=null;this.set(c,'sit',2);}}if(reason==='interrupt'&&v.kind==='food-mouse'&&v.penalty){const eater=this.cats.find(cat=>cat.id===v.affected);if(eater)this.applyStatDelta({target:eater,stat:'mood',requestedDelta:v.penalty},{source:'FOOD_MOUSE_CANCEL',feedback:false});}this.critter=null;return true;}
 startFoodMouse(bowl){
  if(!bowl)return false;
  if(this.critter&&(this.critter.kind==='mouse'||this.critter.kind==='food-mouse'))return false;
  const right=this.floorBounds.right+16,nearBowl=bowl.x+17;
  if(this.random()>=.6)return false;
  if(this.critter)this.clearCritter('interrupt');
  const start={x:right,y:bowl.y};this.critter={kind:'food-mouse',soundId:'food-mouse-'+(++this.critterSerial),x:start.x,y:start.y,start,stop:{x:nearBowl,y:bowl.y},phase:'approach',phaseAge:0,age:0,bowlId:bowl.id,affected:null,penalty:0,fleeing:false,direction:-1};this.emit('squeak',null,null,{critterId:this.critter.soundId});return true;
 }
 updateFoodMouse(v,dt){v.age+=dt;v.phaseAge+=dt;const bowl=this.foods.find(b=>b.id===v.bowlId);if(!bowl&&v.phase!=='exit'){v.exitFrom={x:v.x,y:v.y};v.phase='exit';v.phaseAge=0;}if(v.phase==='approach'){const p=Math.min(1,v.phaseAge/2.5);v.x=v.start.x+(v.stop.x-v.start.x)*p;v.y=v.start.y+(v.stop.y-v.start.y)*p;if(p>=1){v.phase='nibble';v.phaseAge=0;const eater=this.cats.find(c=>c.foodId===v.bowlId&&c.state==='eat');if(eater){v.affected=eater.id;v.penalty=-this.applyStatDelta({target:eater,stat:'mood',requestedDelta:-1},{source:'FOOD_MOUSE_NIBBLE'});eater.foodMouseAngryUntil=this.time+6;}this.emit('note','白老鼠正在偷吃貓飯！');}}else if(v.phase==='nibble'){v.x=v.stop.x+Math.sin(v.phaseAge*11)*.6;if(v.phaseAge>=5){v.exitFrom={x:v.x,y:v.y};v.phase='exit';v.phaseAge=0;}}else{const p=Math.min(1,v.phaseAge/(v.fleeing?.55:2.4));v.x=(v.exitFrom?.x??v.stop.x)+(v.start.x-(v.exitFrom?.x??v.stop.x))*p;v.y=(v.exitFrom?.y??v.stop.y)+(v.start.y-(v.exitFrom?.y??v.stop.y))*p;if(p>=1)this.clearCritter(v.interrupted?'interrupt':'natural');}}
 startContextAnt(force=false){if(this.critter||this.wolf||this.storm||this.isGoodnightMode||!force&&this.random()>=.5)return false;this.critter={kind:'ant',contextual:true,colorVariant:Math.floor(this.random()*2),direction:1,age:0,travelAge:0,duration:9,x:this.floorBounds.left-16,y:this.floorBounds.bottom-8,target:null,hopTriggered:false,bellRewarded:false,fleeing:false};return true;}
 hitCritter(x,y){const v=this.critter;if(!v)return false;const radius=v.kind==='ant'?15:14;if(Math.hypot(x-v.x,y-v.y)>radius)return false;if(v.kind==='food-mouse'){if(v.fleeing)return true;v.fleeing=true;v.exitFrom={x:v.x,y:v.y};v.phase='exit';v.phaseAge=0;const eater=this.cats.find(c=>c.id===v.affected);if(eater&&v.penalty)this.applyStatDelta({target:eater,stat:'mood',requestedDelta:1},{source:'FOOD_MOUSE_CHASED'});if(eater)eater.foodMouseAngryUntil=this.time;v.penalty=0;this.emit('mouse-flee');return true;}if(v.kind==='ant'){if(v.contextual){if(this.antDirty){const before=this.careScore(),clean=this.cleanliness;this.antDirty=false;this.emitStatFeedback([{id:'shared',stat:'cleanliness',delta:this.cleanliness-clean}],before,this.careScore(),'ANT_CHASED');}}else if(!v.bellRewarded){v.bellRewarded=true;this.applyAction('ANT_HIT',this.current);}this.critterPop={kind:'ant',x:v.x,y:v.y,age:0};this.emit('critter-hit');this.clearCritter();return true;}if(v.fleeing)return true;v.fleeing=true;if(!v.bellRewarded){v.bellRewarded=true;this.applyAction('MOUSE_ASSISTED',this.current);}const c=this.cats.find(cat=>cat.id===v.target);if(c)this.startCritterHop(c,true);this.emit('mouse-flee');return true;}
 updateMosquito(dt){
  if(this.mosquitoPop){this.mosquitoPop.age+=dt;if(this.mosquitoPop.age>=.45)this.mosquitoPop=null;}
  if(this.isGoodnightMode||this.storm||this.wolf){this.removeMosquito();return;}
  if(!this.mosquito){if(this.time<(this.nextMosquito??90))return;this.nextMosquito=this.time+90+this.random()*150;const direction=this.random()<.5?1:-1;this.mosquito={age:0,duration:11+this.random()*5,direction,phase:this.random()*Math.PI*2,x:direction>0?this.floorBounds.left-8:this.floorBounds.right+8,y:70};this.emit('mosquito-start');return;}
  const m=this.mosquito;m.age+=dt;const p=m.age/m.duration,left=this.floorBounds.left-8,right=this.floorBounds.right+8,travel=right-left;m.x=m.direction>0?left+travel*p:right-travel*p;m.y=clamp(72+Math.sin(m.age*1.45+m.phase)*20+Math.sin(m.age*.57+m.phase*.6)*11,38,132);
  if(m.age>=m.duration)this.removeMosquito();
 }
 removeMosquito(){if(!this.mosquito)return;this.mosquito=null;this.emit('mosquito-stop');}
 hitMosquito(x,y){const m=this.mosquito;if(!m||Math.hypot(x-m.x,y-m.y)>15)return false;this.mosquitoPop={x:m.x,y:m.y,age:0};if(!m.bellRewarded){m.bellRewarded=true;this.applyAction('MOSQUITO_HIT',this.current);}this.mosquito=null;this.nextMosquito=this.time+120+this.random()*180;this.emit('mosquito-stop');this.emit('swat','啪！打到蚊子了。');return true;}
 updateGecko(dt){if(!this.gecko){if(this.time<(this.nextGecko??240)||this.wolf||this.isGoodnightMode)return;this.nextGecko=this.time+240+this.random()*180;const [x,y]=geckoPath[0],next=geckoPath[1],cats=this.cats.filter(c=>!this.careBlocked(c)&&!c.sleeping&&!c.level&&!c.jump&&!c.goal&&c.toiletNeed<100&&c.anger<30&&['idle','sit','wander','walk','lounge'].includes(c.state)),watcher=this.random()<.5?cats[Math.floor(this.random()*cats.length)]:null;this.gecko={x,y,point:0,pause:1.2+this.random()*1.8,moving:false,angle:Math.atan2(next[1]-y,next[0]-x),age:0,watcher:watcher?.id||null,scurryDistance:0};this.emit('gecko-call');return;}const v=this.gecko;v.age+=dt;if(v.pause>0&&v.scurryDistance<=0){v.pause-=dt;v.moving=false;return;}const next=geckoPath[v.point+1];if(!next){const c=this.cats.find(c=>c.id===v.watcher);if(c?.goal==='gecko'||c?.windowIntent==='gecko'){c.goal=null;c.windowIntent=null;this.set(c,'sit',2);}this.gecko=null;return;}const dx=next[0]-v.x,dy=next[1]-v.y,dist=Math.hypot(dx,dy),speed=v.scurryDistance>0?24:7,step=Math.min(dist,speed*dt);v.angle=Math.atan2(dy,dx);v.x+=dx/dist*step;v.y+=dy/dist*step;v.moving=true;if(v.scurryDistance>0)v.scurryDistance=Math.max(0,v.scurryDistance-step);if(dist<=speed*dt+.001){v.x=next[0];v.y=next[1];v.point++;v.pause=v.scurryDistance>0?0:.8+this.random()*2.2;v.moving=false;}}
 hitGecko(x,y){const v=this.gecko;if(!v||Math.hypot(x-v.x,y-v.y)>11)return false;v.scurryDistance=Math.min(42,(v.scurryDistance||0)+26);v.pause=0;this.emit('gecko-call');this.emit('gecko-scurry','壁虎咻地往前爬了幾步。');return true;}
 chase(c,dt,toy,actionId='PLAY_WAND'){
  if(c.sleeping){c.sleeping=false;c.napUntil=0;c.interrupts=0;}
  if(c.goal==='bed'||c.resume?.goal==='bed'){c.goal=null;c.resume=null;}
  c.foodId=null;
  if(toy.level===4){
   const selected=c.id===this.selected,speed=defs[c.id].speed*(c.id==='hoya'?2.5:1.65);
   if(!selected){c.windowIntent=null;c.desiredLevel=0;if(c.level===4){if(!c.jump)this.jumpTo(c,0);return;}const x=windowApproachPoint.x+(c.id==='lumi'?-13:13),y=windowApproachPoint.y+5,dist=Math.hypot(c.x-x,c.y-y);c.goal='toy';c.tx=x;c.ty=y;if(dist>10){if(c.state!=='walk')this.set(c,'walk');this.move(c,dt,speed);}else if(c.state!=='play')this.set(c,'play');return;}
   c.windowIntent='wand';c.desiredLevel=4;
   for(const other of this.cats)if(other!==c&&other.level===4){other.windowIntent=null;other.desiredLevel=0;if(!other.jump)this.jumpTo(other,0);}
   if(c.level===4){const x=clamp(toy.drawX??toy.x,windowPerchLeft.x,windowPerchRight.x),dist=Math.abs(c.x-x);c.goal='toy';if(dist>8){c.facing=x<c.x?-1:1;c.x+=Math.sign(x-c.x)*Math.min(dist,speed*dt*.55);if(c.state!=='walk')this.set(c,'walk');}else{if(c.state!=='play')this.set(c,'play');if(this.playEnergy(c,dt,actionId)&&this.time-c.rewardAt>10){c.rewardAt=this.time;this.emit('toy',null,c);}}return;}
   if(c.level){if(!c.jump)this.jumpTo(c,0);return;}
   if(c.goal!=='climb'||c.climbEntryLevel!==4)this.climb(c,4);this.move(c,dt,speed);return;
  }
  if(toy.level){c.windowIntent=null;c.desiredLevel=toy.level;if(c.level===toy.level){if(c.state!=='play')this.set(c,'play');if(this.playEnergy(c,dt,actionId)&&this.time-c.rewardAt>10){c.rewardAt=this.time;this.emit('toy',null,c);}}else if(c.level){this.jumpTo(c,toy.level);}else{if(c.goal!=='climb')this.climb(c,toy.level);this.move(c,dt,defs[c.id].speed*(c.id==='hoya'?2.5:1.65));}return;
  }
  if(c.level){c.windowIntent=null;c.desiredLevel=0;if(!c.jump)this.jumpTo(c,0);return;}
  // Route around the tree base; the cabinet is above the walkable floor.
  let x=clamp(toy.x,this.floorBounds.left+2,this.floorBounds.right-2);const y=clamp(toy.y,230,this.floorBounds.bottom);if(y>this.fountain.y-30)x=Math.max(x,this.fountain.x+27);const dist=Math.hypot(c.x-x,c.y-y);
  c.goal='toy';
  if(dist>(c.id==='hoya'?(c.state==='play'?12:8):(c.state==='play'?15:10))){c.tx=x;c.ty=y;if(x<60&&c.x>60&&c.y<272){c.tx=70;c.ty=282;}if(c.state!=='walk')this.set(c,'walk');this.move(c,dt,defs[c.id].speed*(c.id==='hoya'?2.5:1.65));}
  else{if(c.state!=='play')this.set(c,'play');const rewardAllowed=c.energy>2&&c.anger<10&&!(c.playRestUntil>Date.now());if(rewardAllowed&&this.playEnergy(c,dt,actionId)&&this.time-c.rewardAt>10){c.rewardAt=this.time;this.emit('toy',null,c);}}
 }
 constructor(saved,random=Math.random){
 this.random=random;this.cats=[freshCat('lumi'),freshCat('hoya')];this.selected='lumi';this.stowed={...saved?.stowed};
 if(saved?.treeHidden)this.stowed.tree=true;
 this.pendingTreat=Object.hasOwn(REWARD_FOODS,saved?.pendingTreat)?saved.pendingTreat:null;
 this.bells=40;this.collection={};this.dailyChoices={};this.careHistory={week:careWeek(Date.now()),free:0};this.dailyBellRewards=freshDailyBellRewards();this.seasonalBed={...EMPTY_BED};this.seasonalBedDaily={date:localDayKey(),lumiRewarded:false,hoyaRewarded:false,pairBonusRewarded:false};this.water=15;this.isGoodnightMode=false;this.messyObjects=Object.fromEntries(MESS_KEYS.map(key=>[key,false]));Object.defineProperties(this,{night:{get:()=>this.isGoodnightMode,set:value=>{this.isGoodnightMode=!!value;}},manualNight:{get:()=>this.isGoodnightMode,set:value=>{this.isGoodnightMode=value===true;}},plantKnocked:{get:()=>this.messyObjects.plant,set:value=>{this.messyObjects.plant=!!value;}},lampKnocked:{get:()=>this.messyObjects.lamp,set:value=>{this.messyObjects.lamp=!!value;}}});this.outdoorNight=false;this.close=null;this.events=[];this.foods=[];this.foodSerial=0;this.rewardFood=null;this.rewardSerial=0;this.toy=null;this.time=0;this.nextScratch=120+this.visualRandom()*80;this.nextCuriosity=55+this.visualRandom()*45;this.poops=0;this.fliesActive=false;this.nextFliesAt=0;this.paintingIndex=0;this.lastThreat='';this.lastChaosEvaluationAt=Date.now();this.nextMischief=180;this.nextBird=18;this.nextPlane=45+random()*45;this.nextWolf=80+random()*65;this.nextMeteor=45;this.meteor=null;this.nextFirework=150+random()*120;this.firework=null;this.critterSerial=0;this.nextYarnPlay=90;this.nextCritter=120;this.nextMosquito=100;this.nextGecko=180+random()*180;this.mosquito=null;this.gecko=null;
 this.restoreHealth(null);this.restoreFlower(null);
 if(saved&&[1,2,3,4,5,6,7,8].includes(saved.version)){
  // Version 8 stores bells and permanent ownership in the original room save slot.
  const balance=saved.version>=8?saved.bells:saved.coins;
  if(Number.isFinite(balance))this.bells=clamp(Math.floor(balance),0,99999);
  if(saved.version>=8){
   for(const id of Object.keys(COLLECTIONS))if(id!=='bed'&&saved.collection?.[id]===true)this.collection[id]=true;
   const daily=saved.dailyChoices;
   if(typeof daily?.date==='string'&&Array.isArray(daily.answers)){
    const answers=daily.answers.slice(0,3).filter(answer=>answer===0||answer===1);
    this.dailyChoices={date:daily.date,night:daily.night,answers,rewarded:daily.rewarded===true&&answers.length===3};
   }
   if(typeof saved.careHistory?.week==='string'&&Number.isInteger(saved.careHistory.free))this.careHistory={week:saved.careHistory.week,free:clamp(saved.careHistory.free,0,2)};
  }
  this.water=saved.version>=4&&Number.isFinite(saved.water)?Math.round(clamp(saved.water,0,15)):15;this.selected=defs[saved.selected]?saved.selected:'lumi';const savedGoodnight=typeof saved.isGoodnightMode==='boolean'?saved.isGoodnightMode:saved.manualNight;if(typeof savedGoodnight==='boolean')this.isGoodnightMode=savedGoodnight;if(Number.isFinite(saved.lightsOffAt)&&saved.lightsOffAt<=Date.now())this.lightsOffAt=saved.lightsOffAt;
  for(const c of this.cats){const old=saved.cats?.[c.id];if(!old)continue;if(typeof old.companionDay==='string')c.companionDay=old.companionDay;if(['warmup','tired'].includes(old.playPhase))c.playPhase=old.playPhase;if(Number.isFinite(old.playRestUntil))c.playRestUntil=Math.min(old.playRestUntil,Date.now()+45000);if(Number.isFinite(old.petBlockedUntil))c.petBlockedUntil=Math.min(old.petBlockedUntil,Date.now()+60000);for(const k of formalStats)if(Number.isFinite(old[k]))c[k]=saved.version>=5?Math.round(clamp(old[k],...statLimits[k])):saved.version>=3?Math.round(clamp(old[k]*2,...statLimits[k])):Math.round(clamp(old[k]/100*statLimits[k][1],...statLimits[k]));if(Number.isFinite(old.sleepiness))c.sleepiness=clamp(old.sleepiness);if(Number.isFinite(old.anger))c.anger=Math.round(clamp(old.anger));if(saved.version>=2&&Number.isFinite(old.toiletNeed))c.toiletNeed=Math.round(clamp(old.toiletNeed));else if(old.needsToilet)c.toiletNeed=100;else if(Number.isFinite(old.digestion))c.toiletNeed=Math.round(clamp(old.digestion/12,0,1)*99);if(old.timeBuckets&&typeof old.timeBuckets==='object')for(const key of Object.keys(c.timeBuckets))if(Number.isFinite(old.timeBuckets[key]))c.timeBuckets[key]=Math.max(0,old.timeBuckets[key]);c.poopQueue=Number.isFinite(old.poopQueue)?Math.max(0,Math.floor(old.poopQueue)):old.pendingPoop?1:0;c.poopTimer=Number.isFinite(old.poopTimer)?clamp(old.poopTimer,0,120):old.pendingPoop&&Number.isFinite(old.pendingPoop.remaining)?clamp(old.pendingPoop.remaining,0,120):0;c.queuedToilet=!!old.queuedToilet;for(const key of ['playEffectiveSeconds','playWarmup','playTiredSeconds','playEnergyAwards'])if(Number.isFinite(old[key]))c[key]=Math.max(0,old[key]);c.playMoodAwarded=!!old.playMoodAwarded;c.playActionId=old.playActionId==='PLAY_YARN'?'PLAY_YARN':'PLAY_WAND';c.wandHungerSeconds=Number.isFinite(old.wandHungerSeconds)?Math.max(0,old.wandHungerSeconds):0;c.mealHungerGain=Number.isFinite(old.mealHungerGain)?Math.max(0,Math.round(old.mealHungerGain)):0;c.mealCareStart=Number.isFinite(old.mealCareStart)?Math.round(old.mealCareStart):null;c.mealToiletWasUrgent=!!old.mealToiletWasUrgent;c.toiletDelayRemaining=Number.isFinite(old.toiletDelayRemaining)?clamp(old.toiletDelayRemaining,0,180):0;c.foodAccumulator=Number.isFinite(old.foodAccumulator)?clamp(old.foodAccumulator,0,3.999999):0;c.toiletFoodAccumulator=Number.isFinite(old.toiletFoodAccumulator)?clamp(old.toiletFoodAccumulator,0,.999999):0;if(old.sleeping){c.sleeping=true;c.state='sleep';c.x=c.id==='lumi'?112:192;c.y=217;}c.interrupts=Number.isFinite(old.interrupts)?clamp(old.interrupts,0,10):0;}
  if(Array.isArray(saved.foods))this.foods=saved.foods.filter(b=>b&&Number.isFinite(b.x)&&Number.isFinite(b.y)&&Number.isFinite(b.left)&&b.y>=205&&b.left>.001).slice(0,2).map(b=>({id:++this.foodSerial,x:clamp(b.x,this.floorBounds.left,this.floorBounds.right),y:clamp(b.y,205,this.floorBounds.bottom),left:Math.min(30,b.left),foodMouseRolled:!!b.foodMouseRolled,age:Number.isFinite(b.age)?clamp(b.age,0,FOOD_BOWL_LIFETIME):FOOD_BOWL_LIFETIME-1}));this.poops=Number.isFinite(saved.poops)?clamp(Math.floor(saved.poops),0,8):0;this.paintingIndex=Number.isFinite(saved.paintingIndex)?clamp(Math.floor(saved.paintingIndex),0,paintingNames.length-1):0;for(const key of MESS_KEYS)this.messyObjects[key]=!!saved.messyObjects?.[key];if(Object.values(saved.cats||{}).some(c=>c.litterSpillPending))this.setMess('litter',{feedback:false,note:false});if(saved.version<6){this.plantKnocked=!!saved.plantKnocked;this.lampKnocked=!!saved.lampKnocked;}this.lastChaosEvaluationAt=Number.isFinite(saved.lastChaosEvaluationAt)?saved.lastChaosEvaluationAt:Number.isFinite(saved.savedAt)?saved.savedAt:Date.now();this.lastThreat=typeof saved.lastThreat==='string'?saved.lastThreat:'';this.nightRewardDay=typeof saved.nightRewardDay==='string'?saved.nightRewardDay:'';const oldDaily=saved.version>=8?saved.dailyBellRewards:saved.dailyCoinRewards;
  if(oldDaily&&typeof oldDaily==='object'){
   this.dailyBellRewards={date:oldDaily.date,firstCompanion:oldDaily.firstCompanion===true,activeInteractionBells:saved.version>=8?oldDaily.activeInteractionBells:oldDaily.activeInteractionCoins,fullStats:{...freshDailyBellRewards().fullStats,...oldDaily.fullStats}};
  }else if(this.cats.some(c=>c.companionDay===localDayKey()))this.dailyBellRewards.firstCompanion=true;
  const oldBed=saved.seasonalBed;
  if(oldBed&&['cool','warm'].includes(oldBed.type)){
   const mode=saved.version<8&&(oldBed.active||oldBed.purchasedAt>0)?'permanent':oldBed.mode;
   if(['permanent','rental'].includes(mode))this.seasonalBed={mode,active:true,type:oldBed.type,purchasedAt:Number(oldBed.purchasedAt)||0,expiresAt:mode==='rental'?Number(oldBed.expiresAt)||0:0};
  }
  if(saved.seasonalBedDaily&&typeof saved.seasonalBedDaily==='object')this.seasonalBedDaily={...this.seasonalBedDaily,...saved.seasonalBedDaily};this.seasonalBedStatus();if(saved.activeWaterInterval!==30)this.cats[0].timeBuckets.activeWater=Math.min(29.999,this.cats[0].timeBuckets.activeWater/12);this.ensureDailyBellRewards();this.lastStatProcessedAt=saved.version>=7&&validTime(saved.lastStatProcessedAt)?saved.lastStatProcessedAt:0;this.restoreBondTime(saved);this.restoreHealth(saved);this.restoreFlower(saved);this.applyOffline(saved.savedAt);
 }}
 restoreFlower(saved,now=Date.now()){
  const old=saved?.flowerCare,clock=validTime(old?.clock)?Math.max(now,old.clock):now,last=validTime(old?.lastWateredAt)&&old.lastWateredAt<=clock?old.lastWateredAt:now;
  const waterings=Array.isArray(old?.waterings)?old.waterings.filter(t=>validTime(t)&&t<=clock&&clock-t<FLOWER_RULES.intervalMs).slice(-4):[];
  const lockedUntil=validTime(old?.lockedUntil)&&old.lockedUntil<=clock+FLOWER_RULES.lockMs?old.lockedUntil:0,damageUntil=validTime(old?.damageUntil)&&old.damageUntil<=clock+FLOWER_RULES.lockMs?old.damageUntil:lockedUntil,oldHour=new Date(Math.max(0,lockedUntil-FLOWER_RULES.lockMs)).getHours(),oldDay=oldHour>=6&&oldHour<18;
  this.flowerCare={clock,lastWateredAt:last,waterings,lockedUntil,damageUntil,damagedPetals:typeof old?.damagedPetals==='boolean'?old.damagedPetals:oldDay,wetFloor:old?.wetFloor===true,spillAmount:old?.wetFloor===true?(Number.isFinite(old.spillAmount)?clamp(old.spillAmount,0,FLOWER_RULES.spillMax):3):0,fallenLeaves:old?.fallenLeaves===true,fallenPetals:typeof old?.fallenPetals==='boolean'?old.fallenPetals:!!old?.fallenLeaves&&oldDay};
 }
 processFlowerTime(now=Date.now()){if(validTime(now))this.flowerCare.clock=Math.max(this.flowerCare.clock,now);return this.flowerCare.clock;}
 flowerDroop(now=Date.now()){const t=validTime(now)?Math.max(now,this.flowerCare.clock):this.flowerCare.clock;return clamp((t-this.flowerCare.lastWateredAt-FLOWER_RULES.intervalMs)/FLOWER_RULES.droopMs,0,1);}
 flowerDamaged(now=Date.now()){const time=validTime(now)?Math.max(now,this.flowerCare.clock):this.flowerCare.clock;return time<this.flowerCare.damageUntil;}
 repairFlower(now=Date.now()){
  if(!validTime(now)||!this.flowerDamaged(now))return false;
  if(this.bells<10){this.emit('note','立即修復需 10 枚鈴鐺。花受傷後會在 10 分鐘內自然恢復。');return false;}
  this.bells-=10;this.flowerCare.damageUntil=0;this.emit('note','花恢復了！記得擦乾水漬、清理落葉和花瓣。');return true;
 }
 waterFlower(now=Date.now()){
  if(!validTime(now))return false;const time=this.processFlowerTime(now),f=this.flowerCare;
  if(time<f.lockedUntil){this.emit('note',`花受傷了，還要等 ${Math.ceil((f.lockedUntil-time)/1000)} 秒才能再澆水。`);return false;}
  f.waterings=f.waterings.filter(t=>time-t<FLOWER_RULES.intervalMs);f.waterings.push(time);f.lastWateredAt=time;this.flowerPourUntil=this.time+1.8;
  if(f.waterings.length===3)this.setFlowerMess('wetFloor');
  if(f.waterings.length>=4){const hour=new Date(time).getHours(),day=hour>=6&&hour<18;this.setFlowerMess('fallenLeaves');this.flowerLeavesAt=this.time;f.fallenPetals=f.fallenPetals||day;f.damagedPetals=day;f.lockedUntil=time+FLOWER_RULES.lockMs;f.damageUntil=f.lockedUntil;}
  this.emit('water-flower',f.waterings.length>=4?'10 分鐘內第 4 次澆水，花掉葉了。受傷 10 分鐘，可花 10 枚鈴鐺修復。':f.waterings.length===3?'水灑到花盆下，點水漬擦乾淨。':'花喝到水了，謝謝你 ♡');return true;
 }
 setFlowerMess(kind){
  const f=this.flowerCare;if(!['wetFloor','fallenLeaves'].includes(kind)||f[kind])return false;
  const before=this.careScore(),clean=this.cleanliness;f[kind]=true;this.emitStatFeedback([{id:'shared',stat:'cleanliness',delta:this.cleanliness-clean}],before,this.careScore(),'FLOWER_'+kind);return true;
 }
 recordFlowerSpill(seconds){const f=this.flowerCare;if(f.wetFloor&&Number.isFinite(seconds)&&seconds>0)f.spillAmount=clamp(f.spillAmount+seconds,0,FLOWER_RULES.spillMax);}
 cleanFlowerMess(kind){
  const f=this.flowerCare;if(!['wetFloor','fallenLeaves'].includes(kind)||!f[kind])return false;
  const before=this.careScore(),clean=this.cleanliness;f[kind]=false;if(kind==='wetFloor')f.spillAmount=0;if(kind==='fallenLeaves')f.fallenPetals=false;const delta=this.cleanliness-clean;this.emitStatFeedback([{id:'shared',stat:'cleanliness',delta}],before,this.careScore(),'FLOWER_CLEAN');this.checkDailyFullStats(['clean']);
  this.emit('clean-mess',`${kind==='wetFloor'?'花盆旁的水漬擦乾了':'落葉撿乾淨了'}　潔淨 +${delta}`,{id:kind});return true;
 }
 cleanFlowerAt(x,y){const f=this.flowerCare;if(f.wetFloor&&Math.abs(x+16)<=Math.max(6,4+f.spillAmount*1.8)&&y>=197&&y<=211)return this.cleanFlowerMess('wetFloor');if(f.fallenLeaves&&x>-8&&x<=12&&y>=194&&y<=212)return this.cleanFlowerMess('fallenLeaves');return false;}
 restoreHealth(saved,now=Date.now()){
  const health=saved?.health;
  this.healthClock=validTime(health?.clock)?Math.max(now,health.clock):now;
  this.lastIllnessAt=validTime(health?.lastIllnessAt)?health.lastIllnessAt:null;
  this.lastPatient=defs[health?.lastPatient]?health.lastPatient:null;
  let occupied=false;
  for(const c of this.cats){
   const old=health?.cats?.[c.id];
   c.health={protectedUntil:validTime(old?.protectedUntil)?old.protectedUntil:now+HEALTH_RULES.preventionMs,lastDropsAt:validTime(old?.lastDropsAt)?old.lastDropsAt:null,dizzy:old?.dizzy===true,sick:false,hospital:null,careStep:0,restUntil:0};
   if(!occupied&&old?.hospital&&validTime(old.hospital.returnAt)&&old.hospital.returnAt<=this.healthClock+HEALTH_RULES.treatmentMs){c.health.hospital={returnAt:old.hospital.returnAt};occupied=true;}
   else if(!occupied&&old?.sick===true){
    c.health.sick=true;occupied=true;
    if(Number.isInteger(old.careStep))c.health.careStep=clamp(old.careStep,0,3);
    if(c.health.careStep===3&&validTime(old.restUntil))c.health.restUntil=old.restUntil;
   }
   if(this.careBlocked(c))this.setCareRest(c);
  }
 }
 careBlocked(c){return !!(c?.health&&(c.health.dizzy||c.health.sick||c.health.hospital));}
 setCareRest(c){
  if(!['hungry-dizzy','sick-rest','hospital'].includes(c.state)){c.x=c.id==='lumi'?100:190;c.y=c.id==='lumi'?255:271;}
  Object.assign(c,{sleeping:false,goal:null,jump:null,level:0,z:0,lift:0,resume:null,pendingCall:false,pendingRewardFood:false,windowIntent:null,yarnUntil:0,stormFleeing:false,critterHop:null,foodId:null,petGlow:0});
  c.y=clamp(c.y,238,276);this.set(c,c.health.hospital?'hospital':c.health.sick?'sick-rest':'hungry-dizzy');
 }
 healthHint(c=this.current,now=Date.now()){
  if(c.health?.hospital)return `${defs[c.id].name} 正在住院 · 還有 ${Math.max(0,Math.ceil((c.health.hospital.returnAt-Math.max(now,this.healthClock))/1000))} 秒回家`;
  if(c.health?.sick)return c.health.careStep===3?`${defs[c.id].name} 正在休息`:`${defs[c.id].name} 有點不舒服 · 開啟三步免費照護`;
  if(c.health?.dizzy)return `${defs[c.id].name} 離線滿 24 小時且飽足偏低，餓得頭暈。拖曳免費貓飯，讓牠吃到飯就會恢復。`;
  return '';
 }
 processHealth(now=Date.now(),{allowIllness=true,announce=true}={}){
  if(!validTime(now))return;
  this.healthClock=Math.max(this.healthClock||0,now);now=this.healthClock;
  for(const c of this.cats)if(c.health.sick&&c.health.careStep===3&&now>=c.health.restUntil)this.finishCare(c,now);
  for(const c of this.cats)if(c.health?.hospital&&now>=c.health.hospital.returnAt&&!this.ambulance){
   this.close=null;this.ambulance={kind:'return',id:c.id,age:0};if(announce)this.emit('note',`救護車把 ${defs[c.id].name} 送回來了！`);
  }
  if(!allowIllness||this.ambulance||this.rewardFood||this.cats.some(c=>c.health?.sick||c.health?.hospital))return;
  if(this.lastIllnessAt!==null&&(now-this.lastIllnessAt<DAY_MS||localDayKey(now)===localDayKey(this.lastIllnessAt)))return;
  const eligible=this.cats.filter(c=>c.health&&now>c.health.protectedUntil),c=eligible.find(c=>c.id!==this.lastPatient)||eligible[0];
  if(!c)return;
  this.endSocial();if(this.close===c.id)this.close=null;this.finishMeal(c,{effective:false});Object.assign(c.health,{sick:true,careStep:0,restUntil:0});this.lastIllnessAt=now;this.lastPatient=c.id;this.setCareRest(c);
  if(announce)this.emit('note',this.healthHint(c,now),c);
 }
 useDewormer(id=this.selected,now=Date.now()){
  this.processHealth(now,{allowIllness:false});
  if(!defs[id]||this.cats.some(c=>c.health.sick||c.health.hospital)||this.ambulance||this.rewardFood||this.bells<HEALTH_RULES.dropsPrice)return false;
  this.bells-=HEALTH_RULES.dropsPrice;this.close=null;
  for(const c of this.cats){c.health.lastDropsAt=this.healthClock;c.health.protectedUntil=Math.max(c.health.protectedUntil,this.healthClock+HEALTH_RULES.preventionMs);c.healthGlowUntil=this.time+5;}
  this.emit('reward-sparkle','兩隻貓都獲得 3 天驅蟲保護。');return true;
 }
 careAllowance(now=Date.now()){
  const week=careWeek(now);
  if(this.careHistory.week!==week)this.careHistory={week,free:0};
  return 2-this.careHistory.free;
 }
 advanceCare(id,step,now=Date.now()){
  const c=this.cats.find(cat=>cat.id===id);
  if(!validTime(now)||!c?.health.sick||step!==c.health.careStep||!CARE_STEPS[step])return false;
  c.health.careStep++;
  c.careCue={step,started:this.time};
  if(step===2)c.health.restUntil=now+HEALTH_RULES.restMs;
  this.emit(CARE_STEPS[step].sound,CARE_STEPS[step].text[id],c);
  return true;
 }
 skipCare(id,now=Date.now()){
  const c=this.cats.find(cat=>cat.id===id);
  if(!validTime(now)||!c?.health.sick||this.bells<HEALTH_RULES.skipPrice)return false;
  this.bells-=HEALTH_RULES.skipPrice;
  this.finishCare(c,now,false);
  return true;
 }
 finishCare(c,now,free=true){
  Object.assign(c.health,{sick:false,dizzy:false,careStep:0,restUntil:0,protectedUntil:now+HEALTH_RULES.preventionMs});
  if(free){this.careAllowance(now);this.careHistory.free=Math.min(this.careHistory.free+1,2);}
  c.careCue=null;
  c.furnitureVisit=null;
  c.sleepiness=15;
  this.applyStatChanges([{target:c,stat:'energy',requestedDelta:Math.max(0,12-c.energy)}],{source:'CARE_RECOVERY'});
  this.set(c,'wake-stretch',.95);
  this.emit('purr',`${defs[c.id].name} 精神好多了，伸了個懶腰。♡`,c);
 }
 updateAmbulance(dt){
  const ride=this.ambulance;if(!ride)return;ride.age+=dt;
  if(ride.age<HEALTH_RULES.rideSeconds)return;
  if(ride.kind==='return'){
   const c=this.cats.find(c=>c.id===ride.id);c.health.hospital=null;c.health.sick=false;c.health.dizzy=false;c.health.protectedUntil=this.healthClock+HEALTH_RULES.preventionMs;
   Object.assign(c,{x:48,y:269,energy:Math.max(c.energy,12),hunger:Math.max(c.hunger,10),anger:0,sleepiness:15,toiletNeed:Math.min(c.toiletNeed,90)});this.set(c,'sit',3);this.emit('note',`${defs[c.id].name} 看完醫生，精神恢復了 ♡`,c);
  }
  this.ambulance=null;
 }
 updateCareCat(c,dt){
  if(!this.careBlocked(c))return false;
  if(c.health.hospital||c.health.sick){this.setCareRest(c);return true;}
  // Only actual foreground food consumption clears hunger dizziness.
  if(this.feed(c,dt))return true;
  this.setCareRest(c);return true;
 }
 restoreBondTime(saved){const now=Date.now();for(const c of this.cats){const old=saved.version>=7?saved.cats?.[c.id]:null;if(old&&validTime(old.lastEffectiveInteractionAt)&&validTime(old.bondLastProcessedAt)&&old.bondLastProcessedAt>=old.lastEffectiveInteractionAt&&Number.isInteger(old.bondDecayApplied)&&old.bondDecayApplied>=0&&old.bondDecayApplied<=5){c.lastEffectiveInteractionAt=old.lastEffectiveInteractionAt;c.bondLastProcessedAt=old.bondLastProcessedAt;c.bondDecayApplied=old.bondDecayApplied;}else this.resetBondTime(c,now);c.effectiveInteractionSerial=Number.isInteger(old?.effectiveInteractionSerial)?clamp(old.effectiveInteractionSerial,0,1000000000):0;c.effectiveInteractionIds={};for(const kind of ['feed','pet','wand'])if(Number.isInteger(old?.effectiveInteractionIds?.[kind]))c.effectiveInteractionIds[kind]=old.effectiveInteractionIds[kind];for(const key of ['mealInteractionId','playInteractionId'])if(Number.isInteger(old?.[key]))c[key]=old[key];}}
 resetBondTime(c,now=Date.now()){c.lastEffectiveInteractionAt=now;c.bondLastProcessedAt=now;c.bondDecayApplied=0;}
 processBondTime(now=Date.now()){if(!validTime(now))return;for(const c of this.cats){if(!validTime(c.lastEffectiveInteractionAt)||!validTime(c.bondLastProcessedAt)||!Number.isInteger(c.bondDecayApplied))this.resetBondTime(c,now);const processed=Math.max(now,c.bondLastProcessedAt),steps=bondDecaySteps(Math.max(0,processed-c.lastEffectiveInteractionAt)),due=Math.max(0,steps-c.bondDecayApplied);c.bondLastProcessedAt=processed;c.bondDecayApplied=Math.max(c.bondDecayApplied,steps);if(due)this.passiveDelta(c,'bond',-due,OFFLINE_RULES.bondFloor);}}
 beginEffectiveAction(c){c.effectiveInteractionSerial=((c.effectiveInteractionSerial||0)%1000000000)+1;return c.effectiveInteractionSerial;}
 recordEffectiveInteraction(c,kind,token,now=Date.now()){if(!this.cats.includes(c)||!['feed','pet','wand'].includes(kind)||!Number.isInteger(token)||token<=0||!validTime(now))return false;c.effectiveInteractionIds??={};if(c.effectiveInteractionIds[kind]===token)return false;this.processBondTime(now);c.effectiveInteractionIds[kind]=token;this.resetBondTime(c,Math.max(now,c.bondLastProcessedAt));return true;}
 get current(){return this.cats.find(c=>c.id===this.selected);}
 applyAction(id,target,options={}){this.processBondTime(options.now??Date.now());const action=ACTIONS[id];if(!action)throw new Error('Unknown action: '+id);const deltas={...action.existingStats,...action.stats},changes=this.applyStatChanges(Object.entries(deltas).map(([stat,requestedDelta])=>({target,stat,requestedDelta})),{...options,source:id});const c=typeof target==='string'?this.cats.find(cat=>cat.id===target):target,bells=action.bells>0?(action.dailyActiveInteractionBells?this.grantActiveInteractionBells(action.bells,action.reason,c,options.now,id):this.grantBells(action.bells,options.reason||action.reason,c,id)):0;return {changes,bells};}
 get food(){return this.foods[0]||null;}
 seasonalBedStatus(now=Date.now()){
  if(this.seasonalBed.mode==='rental'&&now>=this.seasonalBed.expiresAt)this.seasonalBed={...EMPTY_BED};
  return this.stowed.bed?{...this.seasonalBed,active:false}:this.seasonalBed;
 }
 ensureSeasonalBedDaily(now=Date.now()){
  const date=localDayKey(now);
  if(this.seasonalBedDaily.date!==date)this.seasonalBedDaily={date,lumiRewarded:false,hoyaRewarded:false,pairBonusRewarded:false};
  return this.seasonalBedDaily;
 }
 purchaseSeasonalBed(mode,now=Date.now()){
  if(!['rental','permanent'].includes(mode))return false;
  const bed=this.seasonalBedStatus(now),price=mode==='rental'?SEASONAL_BED_RENT:SEASONAL_BED_PERMANENT;
  if(bed.mode==='permanent'||bed.mode===mode||this.bells<price)return false;
  this.bells-=price;
  delete this.stowed.bed;
  this.seasonalBed={mode,active:true,type:bed.type||seasonalBedTypeAt(now),purchasedAt:now,expiresAt:mode==='rental'?now+SEASONAL_BED_DURATION:0};
  this.emit('note',mode==='permanent'?'新睡墊鋪好了。Lumi 和 Hoya 有自己的位置了。':'季節睡墊鋪好了，可以睡七天。');
  return true;
 }
 ownsCollection(id){if(COLLECTIONS[id]?.free)return true;return id==='bed'?this.seasonalBed.mode==='permanent':this.collection[id]===true;}
 purchaseCollection(id,now=Date.now()){
  if(id==='bed')return this.purchaseSeasonalBed('permanent',now);
  const item=Object.hasOwn(COLLECTIONS,id)&&COLLECTIONS[id];
  if(!item||(item.festival&&item.festival!==festivalAt(now))||this.ownsCollection(id)||this.bells<item.price)return false;
  const ids=item.bundle||[id];
  if(ids.some(key=>this.ownsCollection(key)))return false;
  this.bells-=item.price;
  for(const key of ids)this.collection[key]=true;
  if(!item.festival){this.nextFurnitureVisit=0;this.furnitureRequested=id;}
  this.emit('note',`${item.name} 已放進房間。 ${item.copy}`);
  return true;
 }
 displayed(id){
  return this.ownsCollection(id)&&!this.stowed[id];
 }
 toggleCollection(id){
  if(!this.ownsCollection(id)&&!(id==='bed'&&this.seasonalBed.mode==='rental'))return;
  this.stowed[id]=!this.stowed[id];
  if(!this.stowed[id])return;
  if(this.furnitureRequested===id)this.furnitureRequested=null;
  for(const cat of this.cats){
   if(cat.furnitureVisit?.item===id)this.updateFurnitureCat(cat,0);
  }
 }
 visitCollection(id){
  if(!['tree','hammock','projector'].includes(id)||!this.displayed(id))return false;
  if(id==='projector'&&!this.outdoorNight&&!this.isGoodnightMode){
   this.emit('note','等天黑，星空投影燈就會亮起來。');
   return true;
  }
  this.furnitureRequested=id;
  this.nextFurnitureVisit=0;
  return true;
 }
 updateFurnitureVisits(){
  if(this.time<(this.nextFurnitureVisit||0)||this.toy||this.interacting||this.storm||this.foods.length||this.social||this.cats.some(c=>c.furnitureVisit))return;
  const night=this.outdoorNight||this.isGoodnightMode;
  const owned=['tree','hammock','projector','photos'].filter(id=>this.displayed(id)
   &&(id!=='projector'||night)&&(id!=='photos'||this.hasAlbumPhotos));
  const eligible=owned.filter(id=>this.cats.some(c=>this.canVisitFurniture(c,id)));
  const item=eligible.includes(this.furnitureRequested)?this.furnitureRequested:eligible.find(id=>id!==this.lastFurnitureVisit)||eligible[0];
  if(!item)return;
  this.furnitureRequested=null;
  this.lastFurnitureVisit=item;
  this.nextFurnitureVisit=this.time+32;
  for(const c of this.cats.filter(cat=>this.canVisitFurniture(cat,item))){
   const [x,y]=item==='tree'?[120,235]:item==='hammock'?[HAMMOCK_X,229]:item==='photos'?[230,222]:[c.id==='lumi'?108:160,240];
   this.endHidePlay();
   this.target(c,x,y,'furniture');
   c.furnitureVisit={item,elapsed:null};
  }
 }
 canVisitFurniture(c,id){
  return !this.careBlocked(c)&&!c.sleeping&&!c.jump&&!c.level&&!c.goal&&!c.pendingCall&&!c.toiletCommitted&&c.toiletNeed<100&&c.anger<15&&['sit','idle','lounge'].includes(c.state)
   &&(id==='tree'?c.id==='lumi':id==='hammock'||id==='photos'?c.id==='hoya':true);
 }
 updateFurnitureCat(c,dt){
  const visit=c.furnitureVisit;
  if(!visit)return false;
  const interrupted=this.stowed[visit.item]||this.toy||this.wolf||this.storm||this.rewardFood||this.close||c.pendingCall
   ||(visit.elapsed===null?c.goal!=='furniture':c.state!=='furniture-'+visit.item)
   ||(visit.item==='projector'&&!this.outdoorNight&&!this.isGoodnightMode);
  const duration={tree:4,hammock:10,projector:5,photos:4}[visit.item];
  if(interrupted||visit.elapsed>=duration){
   c.furnitureVisit=null;c.lift=0;
   if(c.goal==='furniture'||c.state==='furniture-'+visit.item){c.goal=null;this.set(c,'sit',2);}
   return false;
  }
  if(visit.elapsed===null){
   this.move(c,dt,defs[c.id].speed*1.25);
   if(!c.goal){
    visit.elapsed=0;
    this.set(c,'furniture-'+visit.item);
    const text={tree:'Lumi 爬上新木架，從高處看著房間。',hammock:'Hoya 窩進窗邊吊床，輕輕晃了兩下。',projector:`${defs[c.id].name} 抬頭看著天花板上的星星。`,photos:`${defs[c.id].name} 在照片牆前停下來，看了看相簿裡的自己。`};
    this.emit('note',text[visit.item],c);
   }
  }else{
   visit.elapsed+=dt;
   const rise=Math.min(1,visit.elapsed/.9,Math.max(0,(duration-visit.elapsed)/.8));
   c.lift=visit.item==='tree'?rise*47:visit.item==='hammock'?rise*(51+Math.sin(visit.elapsed*2)*1.4):0;
  }
  return true;
 }
 isCatOnOwnBed(c){return !c.level&&c.sleeping&&Math.hypot(c.x-(c.id==='lumi'?112:192),c.y-217)<=5;}
 updateSeasonalBedUse(c,dt,now=Date.now()){
  const bed=this.seasonalBedStatus(now);
  if(!bed.active||!this.isCatOnOwnBed(c)){c.seasonalBedRestSeconds=0;return false;}
  c.seasonalBedRestSeconds=(c.seasonalBedRestSeconds||0)+dt;
  const daily=this.ensureSeasonalBedDaily(now),key=c.id+'Rewarded';
  if(c.seasonalBedRestSeconds<2||daily[key])return false;
  daily[key]=true;
  this.applyAction(bed.mode==='permanent'?'PERMANENT_BED_DAILY':'SEASONAL_BED_DAILY',c);
  this.checkDailyFullStats(['mood','energy']);
  if(bed.mode==='rental'&&daily.lumiRewarded&&daily.hoyaRewarded&&!daily.pairBonusRewarded){
   daily.pairBonusRewarded=true;
   this.applyAction('SEASONAL_BED_PAIR',null);
  }
  return true;
 }
 ensureDailyBellRewards(now=Date.now()){
  const day=localDayKey(now);
  if(this.dailyBellRewards.date!==day)this.dailyBellRewards=freshDailyBellRewards(now);
  this.dailyBellRewards.activeInteractionBells=clamp(Math.floor(this.dailyBellRewards.activeInteractionBells||0),0,20);
  return this.dailyBellRewards;
 }
 grantBells(amount,reason,c,actionId){
  const before=this.bells;
  this.bells=clamp(Math.floor(this.bells+(Number(amount)||0)),0,99999);
  const granted=this.bells-before;
  if(granted>0){
   const cats=c?[c]:this.cats;
   for(const cat of cats)cat.bellReactionAt=this.time;
   this.events.push({type:'bell',text:`${reason} 🔔 +${granted}`,id:c?.id,amount:granted,reason,actionId});
  }
  return granted;
 }
 grantActiveInteractionBells(amount,reason,c,now=Date.now(),actionId){
  if(amount<=0)return 0;
  const daily=this.ensureDailyBellRewards(now),remaining=20-daily.activeInteractionBells,small=remaining===0;
  const granted=this.grantBells(small?1:Math.min(amount,remaining),small?`${reason} · 今日小獎勵`:reason,c,actionId);
  daily.activeInteractionBells=Math.min(20,daily.activeInteractionBells+granted);
  return granted;
 }
 dailyChoiceStatus(now=Date.now()){
  const date=localDayKey(now);
  if(this.dailyChoices.date!==date)this.dailyChoices={date,answers:[],rewarded:false};
  return this.dailyChoices;
 }
 dailyStory(index,now=Date.now()){
  const phase=DAY_CHOICES[index];
  if(!phase)return null;
  const [prompt,...options]=phase.stories[(calendarDay(now)+index)%phase.stories.length];
  return {time:phase.time,prompt,options};
 }
 answerDailyChoice(index,choice,now=Date.now()){
  const day=this.dailyChoiceStatus(now);
  if(day.rewarded||index!==day.answers.length||![0,1].includes(choice))return null;
  const story=this.dailyStory(index,now);
  if(!story)return null;
  const [,outcome,id,stat,requestedDelta]=story.options[choice];
  const cat=this.cats.find(c=>c.id===id);
  this.applyStatChanges([{target:cat,stat,requestedDelta}],{source:'DAILY_CHOICE'});
  day.answers.push(choice);
  if(day.answers.length===3){
   day.rewarded=true;
   this.applyStatChanges([{target:'each',stat:'bond',requestedDelta:1}],{source:'DAILY_CHOICES'});
   for(const c of this.cats)this.resetBondTime(c,Math.max(now,c.bondLastProcessedAt));
   this.grantBells(15,'完成今日三抉擇',null,'DAILY_CHOICES');
  }else this.emit('meow',outcome,cat);
  return {outcome,id,rewarded:day.rewarded};
 }
 checkDailyFullStats(keys,{bondInteraction=false,now=Date.now()}={}){const daily=this.ensureDailyBellRewards(now),labels={hunger:'飽足',mood:'心情',energy:'精力',bond:'親密',clean:'潔淨',water:'水量'};let total=0;for(const key of keys){if(!DAILY_FULL_STATS.includes(key)||daily.fullStats[key]||key==='bond'&&!bondInteraction)continue;const full=key==='clean'?this.cleanliness>=30:key==='water'?this.water>=15:this.cats.some(c=>c[key]>=statLimits[key][1]);if(!full)continue;daily.fullStats[key]=true;total+=this.applyAction('FULL_STAT_REWARD',key==='clean'||key==='water'?null:this.current,{reason:`${labels[key]}首次滿值`}).bells;}return total;}
 paintingAt(x,y){return x>=144&&x<=174&&y>=92&&y<=127;}
 selectPainting(index){index=Math.floor(index);if(!Number.isFinite(index)||index<0||index>=paintingNames.length)return false;if(index===this.paintingIndex){this.emit('note',`牆上現在就是「${paintingNames[index]}」。`);return false;}if(this.bells<PAINTING_PRICE){this.emit('note',`更換照片需要 ${PAINTING_PRICE} 枚鈴鐺。`);return false;}this.bells-=PAINTING_PRICE;this.paintingIndex=index;this.emit('note',`換上像素畫：${paintingNames[index]}（-${PAINTING_PRICE} 枚鈴鐺）。`);return true;}
 get cleanliness(){const messPenalty=MESS_KEYS.reduce((sum,key)=>sum+(this.messyObjects[key]?MESS_PENALTIES[key]:0),0);return clamp(getCleanlinessFromPoops(this.poops)-Math.floor((15-this.water)/3)-messPenalty-(this.antDirty?1:0)-(this.flowerCare?.wetFloor?FLOWER_RULES.puddlePenalty:0)-(this.flowerCare?.fallenLeaves?FLOWER_RULES.leavesPenalty:0),0,30);}
 careBreakdown(){const score=c=>c.hunger+c.mood+c.energy+c.bond+this.cleanliness,lumi=score(this.cats[0]),hoya=score(this.cats[1]);return {lumi,hoya,environment:this.cleanliness,overall:clamp(score(this.current),0,100)};}
 careScore(){return this.careBreakdown().overall;}
 statTargets(target){if(target==='each')return this.cats;if(target==='shared')return [this];if(typeof target==='string')return this.cats.filter(c=>c.id===target);return target?[target]:[];}
 applyStatDelta(change,options={}){return this.applyStatChanges([change],options)[0]?.delta||0;}
 applyStatChanges(changes,{source='action',feedback=true}={}){const before=this.careScore(),cleanBefore=this.cleanliness,actual=[];for(const change of changes){for(const target of this.statTargets(change.target)){const stat=change.stat;if(stat==='cleanliness'||!statLimits[stat]||!Number.isFinite(change.requestedDelta))continue;const requested=Math.round(change.requestedDelta),old=target[stat],next=Math.round(clamp(old+requested,...statLimits[stat])),delta=next-old;if(delta)target[stat]=next;if(delta||requested>0&&old===statLimits[stat][1])actual.push({id:target===this?'shared':target.id,stat,delta,capped:delta===0});}}const after=this.careScore();if(this.cleanliness!==cleanBefore)actual.push({id:'shared',stat:'cleanliness',delta:this.cleanliness-cleanBefore});if(feedback&&actual.length)this.emitStatFeedback(actual,before,after,source);return actual;}
 emitStatFeedback(changes,before,after,source){this.events.push({type:'stat-feedback',changes,careDelta:after-before,source});}
 passiveDelta(c,stat,requestedDelta,floor){const old=c[stat],next=requestedDelta<0?Math.min(old,Math.max(floor,old+requestedDelta)):old+requestedDelta;return this.applyStatDelta({target:c,stat,requestedDelta:next-old},{source:'time',feedback:false});}
 applyThreat(type,target='each'){const effect=THREAT_EFFECTS[type];if(!effect)return [];const changes=[];for(const stat of Object.keys(effect))changes.push({target,stat,requestedDelta:effect[stat]});return this.applyStatChanges(changes,{source:`THREAT_${type}`});}
 setMess(kind,{feedback=true,note=true,force=false}={}){if(!MESS_PENALTIES[kind]||this.messyObjects[kind]||!force&&MESS_KEYS.filter(key=>this.messyObjects[key]).length>=5)return false;const before=this.careScore(),clean=this.cleanliness;this.messyObjects[kind]=true;if(kind==='water'&&feedback)this.startContextAnt();if(feedback)this.emitStatFeedback([{id:'shared',stat:'cleanliness',delta:this.cleanliness-clean}],before,this.careScore(),`MISCHIEF_${kind.toUpperCase()}`);if(note)this.emit('note',({plant:'花盆被撞倒了，點一下把它扶好。',curtain:'窗簾被扯亂了，點一下整理。',catTree:'貓跳台歪倒了，點一下扶正。',lamp:'落地燈被撞倒了，點一下把它扶好。',litter:'貓砂灑到盆外了，點一下掃乾淨。',water:'飲水機旁的水漬使潔淨減 2，點一下擦乾。'})[kind]);return true;}
 cleanMess(kind){if(!MESS_PENALTIES[kind]||!this.messyObjects[kind])return false;const before=this.careScore(),clean=this.cleanliness;this.messyObjects[kind]=false;if(kind==='water'){this.antDirty=false;if(this.critter?.contextual){this.critter.fleeing=true;this.critter.drinkAge=2;}}const delta=this.cleanliness-clean;this.emitStatFeedback([{id:'shared',stat:'cleanliness',delta}],before,this.careScore(),`RESET_${kind.toUpperCase()}`);this.checkDailyFullStats(['clean']);this.emit('clean-mess',({plant:'扶好花盆',curtain:'窗簾整理好了',catTree:'跳台扶正了',lamp:'扶好落地燈',litter:'掃乾淨灑出的貓砂',water:'擦乾飲水機旁的水漬'})[kind]+`　潔淨 +${delta}`,{id:kind});return true;}
 knockObject(kind){return this.setMess(kind);}
 resetObject(x,y){let kind=null;if(this.messyObjects.plant&&x>=-30&&x<=12&&y>=150&&y<=202)kind='plant';else if(this.messyObjects.curtain&&x>=5&&x<=128&&y>=18&&y<=157)kind='curtain';else if(this.messyObjects.catTree&&x>=-5&&x<=72&&y>=205&&y<=303)kind='catTree';else if(this.messyObjects.lamp&&x>=186&&x<=224&&y>=116&&y<=160)kind='lamp';else if(this.messyObjects.litter&&x>=this.litter.x-62&&x<=this.litter.x-19&&y>=this.litter.y-18&&y<=this.litter.y+22)kind='litter';else if(this.messyObjects.water&&x>=this.fountain.x-28&&x<=this.fountain.x+40&&y>=this.fountain.y-16&&y<=this.fountain.y+15)kind='water';return kind?this.cleanMess(kind):false;}
 maybeKnockByCat(c,kind,chance){const cooldown=`${kind}MischiefAt`;if(!c||this.messyObjects[kind]||this.time<(c[cooldown]||0))return false;c[cooldown]=this.time+6;if(this.random()>=chance)return false;return this.knockObject(kind);}
 updateMischief(){if(this.time<(this.nextMischief??180)||this.wolf||this.critter||this.plane||this.bird||this.social||this.close||this.toy||this.cats.some(c=>c.jump||c.goal))return;this.nextMischief=this.time+180+this.random()*180;const available=['plant','lamp'].filter(key=>!this.messyObjects[key]);const cats=this.cats.filter(c=>!this.careBlocked(c)&&!c.sleeping&&!c.jump&&!c.goal&&!c.level&&c.anger<30&&['idle','sit','wander','walk','lounge'].includes(c.state));if(!available.length||!cats.length||this.random()>=.35)return;const kind=available[Math.floor(this.random()*available.length)],c=cats[Math.floor(this.random()*cats.length)];if(kind==='lamp'){c.mischiefObject='lamp';this.climb(c,3);}else this.target(c,4,219,'mischief-plant');}
 schedulePoop(c){if(c.poopTimer>0||c.queuedToilet||c.poopQueue<=0)return false;c.poopTimer=30+this.random()*90;return true;}
 advancePoopTimers(seconds,offline,poopLimit=8){for(const c of this.cats){let remaining=seconds;while(c.poopQueue>0&&remaining>0){if(c.queuedToilet)break;if(c.poopTimer<=0)this.schedulePoop(c);if(remaining<c.poopTimer){c.poopTimer-=remaining;break;}remaining-=c.poopTimer;c.poopTimer=0;if(offline){if(this.poops>=poopLimit)break;this.poops++;c.poopQueue--;if(c.poopQueue>0)this.schedulePoop(c);}else{c.toiletNeed=100;c.toiletDelayRemaining=0;c.queuedToilet=true;break;}}}}
 get interacting(){return !!this.rewardFood||!!this.wolf||!!this.close||!!(this.storm&&!this.storm.curtainClosed)||this.cats.some(c=>c.pendingCall||c.goal==='close'||['turn-look','come-to-player'].includes(c.state)||c.resume?.goal==='close');}

 validFloorDrop(x,y){
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<this.floorBounds.left||x>this.floorBounds.right||y<228||y>this.floorBounds.bottom)return false;
  if(x<66&&y>242)return false;
  if(Math.hypot(x-this.fountain.x,y-this.fountain.y)<35)return false;
  if(Math.hypot(x-this.litter.x,y-this.litter.y)<34)return false;
  return !this.foods.some(food=>Math.hypot(x-food.x,y-food.y)<25);
 }
 suppressRewardEvents(){
  if(this.wolf)this.dismissWolf(false);
  this.plane=null;this.bird=null;this.meteor=null;this.firework=null;this.removeMosquito();
  this.clearCritter('interrupt');this.critterPop=null;
 }
 reserveTreat(kind){
  const item=REWARD_FOODS[kind];
  if(!item||this.pendingTreat||this.rewardFood||this.ambulance||this.bells<item.price)return false;
  this.bells-=item.price;
  this.pendingTreat=kind;
  return true;
 }
 cancelTreat(){
  if(!this.pendingTreat)return;
  this.bells+=REWARD_FOODS[this.pendingTreat].price;
  this.pendingTreat=null;
 }
 mealSpot(){
  const center=this.displayed('tree')?88:120;
  const x=[center,center+52,center+94].find(x=>this.validFloorDrop(x,270));
  return x===undefined?null:{x,y:270};
 }
 serveTreat(){
  const kind=this.pendingTreat,item=REWARD_FOODS[kind],spot=this.mealSpot();
  if(!item||!spot||this.rewardFood||this.ambulance)return false;
  const {x,y}=spot;
  const targetCats=this.cats.filter(c=>!this.careBlocked(c)),targets=targetCats.map(c=>c.id);
  if(!targets.length)return false;
  this.pendingTreat=null;
  this.endHidePlay();
  this.suppressRewardEvents();this.toy=null;this.endSocial();this.close=null;
  for(const cat of targetCats){const busy=cat.toiletCommitted||cat.litterSpillPending||['toilet','litter-kick'].includes(cat.state)||cat.goal==='water'||cat.state==='drink'||cat.goal==='food'||cat.state==='eat'&&cat.foodId!=null;cat.pendingRewardFood=true;cat.pendingCall=false;cat.yarnUntil=0;cat.windowIntent=null;cat.desiredLevel=0;if(!busy){cat.resume=null;cat.foodId=null;cat.sleeping=false;cat.napUntil=0;if(!cat.jump)cat.goal='reward-food';}}
  const count=item.meows[0];

  this.applyStatChanges(targetCats.map(c=>({target:c,stat:'mood',requestedDelta:item.mood})),{source:`REWARD_${kind.toUpperCase()}`});
  this.rewardFood={id:++this.rewardSerial,kind,x,y,target:targets[0],targets,status:{lumi:'pending',hoya:'pending'},eatAge:{lumi:0,hoya:0},nextHeart:{lumi:0,hoya:0},phase:'approach',celebrationAge:0,hopsDone:0,hopsTotal:count};
  const names=targetCats.map(c=>defs[c.id].name).join(' 和 ');this.emit('note',`${names} 發現了${item.name}，開心地跑過去！`,targetCats[0]);this.resetExternalCooldowns();return true;
 }
 updateRewardCat(c,dt){
  const reward=this.rewardFood;if(!reward)return false;
  const targets=reward.targets||[reward.target],targetIndex=targets.indexOf(c.id);if(targetIndex<0){if(c.jump)this.updateJump(c,dt);else if(c.state!=='sit'&&c.state!=='idle')this.set(c,'sit',2);return true;}
  if(c.jump){this.updateJump(c,dt);return true;}
  if(c.level){this.jumpTo(c,0);return true;}
  if(reward.phase==='celebrate'){
   const rolling=reward.kind==='catnip'||reward.kind==='silvervine';
   c.pendingRewardFood=false;c.goal='reward-food';
   if(rolling){if(c.state!=='reward-roll')this.set(c,'reward-roll',3);const center=clamp(reward.x,this.floorBounds.left+34,this.floorBounds.right-34);c.x+=(center+(targetIndex===0?-31:31)-c.x)*Math.min(1,dt*5);}
   else if(c.critterHop)this.updateCritterHop(c,dt);
   else if(c.state!=='happy-celebration')this.set(c,'happy-celebration',2);
   if(c.id===targets[0]){
    reward.celebrationAge+=dt;
    if(rolling&&reward.hopsDone<reward.hopsTotal&&reward.celebrationAge>=reward.hopsDone*1.05+.15){reward.hopsDone++;for(const id of targets)this.emit('meow',null,this.cats.find(v=>v.id===id));}
    if(!rolling&&reward.hopsDone<reward.hopsTotal&&reward.celebrationAge>=reward.hopsDone*1.05+.15){
     reward.hopsDone++;
     for(const id of targets){const cat=this.cats.find(v=>v.id===id);this.startCritterHop(cat,true);this.emit('meow',null,cat);this.emit('jump',null,cat);}
    }
    if(rolling?reward.celebrationAge>=3:reward.hopsDone>=reward.hopsTotal&&reward.celebrationAge>=reward.hopsTotal*1.05+.25){
     this.rewardFood=null;
     for(const id of targets){const cat=this.cats.find(v=>v.id===id);cat.pendingRewardFood=false;cat.critterHop=null;cat.lift=0;cat.goal=null;cat.nextMeow=this.time+40;this.set(cat,'sit',3);}
     this.resetExternalCooldowns();
    }
   }
   return true;
  }
  const status=reward.status?.[c.id]||'pending';
  if(status==='pending'){
   const offset=targets.length>1?(targetIndex===0?-22:22):0,tx=clamp(reward.x+offset,this.floorBounds.left+8,this.floorBounds.right-8),ty=reward.y,dist=Math.hypot(c.x-tx,c.y-ty);c.goal='reward-food';c.tx=tx;c.ty=ty;
   if(dist>3){this.setRunningVisitor(c,tx,ty,dt,defs[c.id].speed*1.35);c.goal='reward-food';return true;}
   c.x=tx;c.y=ty;c.goal='reward-food';c.pendingRewardFood=false;reward.status[c.id]='eat';reward.phase='eat';this.set(c,'eat');this.emit('eat',null,c);return true;
  }
  if(status==='eat'){
   const item=REWARD_FOODS[reward.kind];c.goal='reward-food';if(c.state!=='eat')this.set(c,'eat');
   reward.eatAge[c.id]=(reward.eatAge[c.id]||0)+dt;const age=reward.eatAge[c.id];if(age>=(reward.nextHeart[c.id]||0)){reward.nextHeart[c.id]=(reward.nextHeart[c.id]||0)+item.heartEvery;this.emit('reward-heart',null,c);}
   if(Math.floor(age*3)!==Math.floor((age-dt)*3))this.emit('eat',null,c);
   if(age>=item.duration){this.emit('meal-memory',null,c,{food:item.name});reward.status[c.id]='done';c.goal=null;this.set(c,'sit',2);if(reward.kind==='fishOil')c.rewardGlowUntil=this.time+5;if(reward.kind==='dental')c.rewardTeethUntil=this.time+4;if(reward.kind==='fishOil'||reward.kind==='dental')this.emit('reward-sparkle',null,c);if(targets.every(id=>reward.status[id]==='done')){const name=item.name,names=targets.map(id=>defs[id].name).join(' 和 ');reward.phase='celebrate';reward.celebrationAge=0;reward.hopsDone=0;this.emit('note',`${names} 吃完${name}，${['catnip','silvervine'].includes(reward.kind)?'開心地翻肚打滾！':reward.kind==='dental'?'露出閃亮亮的大白牙！':'開心地跳起來！'}`,c);}return true;}
  }
  if(status==='done'){c.pendingRewardFood=false;c.goal=null;if(!['sit','idle'].includes(c.state))this.set(c,'sit',2);return true;}
  return true;
 }
 ageFood(seconds,offline=false){
  if(!Number.isFinite(seconds)||seconds<=0||!this.foods.length)return;
  const expired=this.foods.filter(b=>(b.age=(Number.isFinite(b.age)?b.age:0)+seconds)>=FOOD_BOWL_LIFETIME||b.left<=.001);
  if(!expired.length)return;
  const ids=new Set(expired.map(b=>b.id));this.foods=this.foods.filter(b=>!ids.has(b.id));
  for(const c of this.cats){if(!ids.has(c.foodId)&&!(this.foods.length===0&&c.mealCareStart!=null))continue;this.finishMeal(c,{effective:!offline});c.foodId=null;if(c.goal==='food'||c.state==='eat'){c.goal=null;this.set(c,'sit',2);}}
  if(!offline)this.emit('note','飯碗放了一會兒，先收起來了。');
 }
 assignMeals(){
  this.foods=this.foods.filter(b=>b.left>.001);const cats=this.cats.filter(c=>!c.health?.sick&&!c.health?.hospital&&!c.sleeping&&c.anger<=30&&c.hunger<=18&&!c.jump&&!['angry','bite-warning'].includes(c.state));
  if(this.foods.length&&this.cats.every(c=>c.hunger>=20)){this.foods=[];for(const c of this.cats){this.finishMeal(c);c.foodId=null;}this.emit('note','Lumi 和 Hoya 現在都不餓，先把碗收起來。');return;}
 for(const c of this.cats)if(!cats.includes(c)){if(c.hunger>=20)this.finishMeal(c);c.foodId=null;}
  if(this.interacting){for(const c of this.cats)c.foodId=null;return;}
 const used=new Set();for(const c of cats){let bowl=this.foods.find(b=>b.id===c.foodId&&!used.has(b.id));if(!bowl)bowl=[...this.foods].filter(b=>!used.has(b.id)).sort((a,b)=>Math.hypot(c.x-a.x,c.y-a.y)-Math.hypot(c.x-b.x,c.y-b.y))[0]||this.food;c.foodId=bowl?.id; if(bowl)used.add(bowl.id);}
 }
 feed(c,dt){const bowl=this.foods.find(b=>b.id===c.foodId);if(!bowl||this.interacting&&!this.rewardFood)return false;
 const shared=this.cats.filter(v=>v.foodId===bowl.id),seat=shared.length>1?(shared.indexOf(c)?10:-10):0,x=bowl.x+seat,y=bowl.y;
 if(c.level){this.target(c,x,y,'food');return true;}
 if(Math.hypot(c.x-x,c.y-y)>2){if(c.goal!=='food'||c.tx!==x||c.ty!==y)this.target(c,x,y,'food');this.move(c,dt,defs[c.id].speed*1.2);return true;}
 if(c.state!=='eat')this.set(c,'eat');if(c.mealCareStart==null){c.mealInteractionId=this.beginEffectiveAction(c);c.mealCareStart=this.careScore();c.mealToiletWasUrgent=c.toiletNeed>=100;}const bite=Math.min(bowl.left,dt*2);bowl.left-=bite;c.foodAccumulator=(c.foodAccumulator||0)+bite;c.toiletFoodAccumulator=(c.toiletFoodAccumulator||0)+bite;while(c.toiletFoodAccumulator>=1){c.toiletFoodAccumulator-=1;c.toiletNeed=clamp(c.toiletNeed+1);}while(c.foodAccumulator>=6&&c.hunger<20){c.foodAccumulator-=6;const gained=this.applyStatDelta({target:c,stat:'hunger',requestedDelta:1},{source:'CAT_EAT_FOOD',feedback:false});c.mealHungerGain=(c.mealHungerGain||0)+gained;if(gained>0&&c.health?.dizzy){c.health.dizzy=false;this.emit('note',`${defs[c.id].name} 吃到飯，圈圈眼恢復了 ♡`,c);}}if(Math.floor(c.age*3)!==Math.floor((c.age-dt)*3))this.emit('eat',null,c);
 if(bowl.left<=.001){bowl.left=0;this.foods=this.foods.filter(b=>b!==bowl);for(const eater of this.cats.filter(v=>v.foodId===bowl.id)){eater.foodId=null;this.finishMeal(eater);this.set(eater,'sit',3);}this.emit('note',`${defs[c.id].name} 舔舔嘴巴，吃完了。`,c);}return true;}
 finishMeal(c,{effective=true}={}){if(c.mealCareStart==null)return;const changes=[];if(c.mealHungerGain>0){changes.push({id:c.id,stat:'hunger',delta:c.mealHungerGain});if(!c.mealToiletWasUrgent)c.toiletDelayRemaining=Math.max(c.toiletDelayRemaining||0,180);c.poopQueue++;this.schedulePoop(c);}if(c.mealHungerGain>=1){changes.push(...this.applyAction('CAT_EAT_FOOD',c,{feedback:false}).changes);if(effective){this.recordEffectiveInteraction(c,'feed',c.mealInteractionId??(c.mealInteractionId=this.beginEffectiveAction(c)));this.emit('meal-memory',null,c,{food:'貓飯'});}}const before=c.mealCareStart;c.mealCareStart=null;c.mealToiletWasUrgent=false;c.mealHungerGain=0;c.foodAccumulator=0;if(changes.length)this.emitStatFeedback(changes,before,this.careScore(),'CAT_EAT_FOOD');this.checkDailyFullStats(['hunger','mood']);}
 toggleNight(now=Date.now()){
  if(this.close)return;const date=new Date(now),hour=date.getHours();if(!this.isGoodnightMode&&hour>=6&&hour<20){this.emit('note','晚安燈在晚上 20:00 後開放。');return;}if(!this.isGoodnightMode){const evening=new Date(now);if(hour<6)evening.setDate(evening.getDate()-1);const day=evening.toLocaleDateString('en-CA');if(this.nightRewardDay!==day){this.nightRewardDay=day;this.applyAction('NIGHT_LIGHT_FIRST_REWARD','each');this.emit('note','今晚首次關燈，Lumi 和 Hoya 的心情各加 4。');}this.lightsOffAt=now;this.isGoodnightMode=true;this.endStorm();this.toy=null;this.clearExternalEvents(true);this.resetExternalCooldowns();}
  else{this.isGoodnightMode=false;this.resetExternalCooldowns();if(this.lightsOffAt&&now-this.lightsOffAt<600000){this.applyAction('NIGHT_LIGHT_EARLY_REOPEN','each');for(const c of this.cats){c.anger=clamp(c.anger+15);this.emit('angry',null,c);}this.emit('note','關燈未滿 10 分鐘就重開。兩貓心情各減 4、怒氣各加 15。');}else this.emit('note','早安，讓牠們慢慢醒來。');this.lightsOffAt=0;}}
 touchCat(id){const c=this.cats.find(c=>c.id===id),watching=c&&this.bird?.phase==='perch'&&(c.state==='watch-bird'||c.goal==='bird'||c.windowIntent==='bird'||c.level===4);if(watching&&this.frightenBird(c,true))return;this.call(id);}
 evaluateOfflineChaos(since,now=Date.now()){if(!validTime(since)||!validTime(now)||now<=since)return 0;const start=Math.max(since,validTime(this.lastChaosEvaluationAt)?this.lastChaosEvaluationAt:since);if(now-start<3600000)return 0;this.lastChaosEvaluationAt=now;if(MESS_KEYS.filter(key=>this.messyObjects[key]).length>=5||this.random()>=.55)return 0;const floor=Math.min(this.cleanliness,OFFLINE_RULES.floors.clean),available=MESS_KEYS.filter(key=>!this.messyObjects[key]&&this.cleanliness-MESS_PENALTIES[key]>=floor);if(!available.length)return 0;return this.setMess(available[Math.floor(this.random()*available.length)],{feedback:false,note:false})?OFFLINE_RULES.maxNewMesses:0;}
 applyOffline(since,now=Date.now()){this.processFlowerTime(now);this.processBondTime(now);if(!validTime(since)||!validTime(now)||now<=since)return;const start=Math.max(since,this.lastStatProcessedAt||0,this.offlineAppliedAt||0),seconds=Math.min(OFFLINE_RULES.maxSeconds,(now-start)/1000);if(seconds<=0)return;this.offlineAppliedAt=now;this.lastStatProcessedAt=now;this.advanceTime(seconds,true);this.ageFood(seconds,true);for(const c of this.cats)if(now-start>=HEALTH_RULES.hungryAwayMs&&c.hunger<=HEALTH_RULES.hungryAt&&!c.health.hospital){c.health.dizzy=true;this.endSocial();if(this.close===c.id)this.close=null;this.setCareRest(c);}this.processHealth(now,{announce:false});for(const c of this.cats)c.sleepiness=clamp(c.sleepiness+seconds/1800);const messes=this.evaluateOfflineChaos(start,now);if(seconds>=900)this.emit('note',this.healthHint(this.cats.find(c=>c.health.sick||c.health.hospital||c.health.dizzy)||this.current,now)||(messes?'離線至少 1 小時可能出現髒亂。這次房間多了一處，點一下就能整理。':'你回來了。牠們休息了一會，也想你陪一會。'));}
 companionReward(c,now=Date.now()){const daily=this.ensureDailyBellRewards(now);if(daily.firstCompanion)return false;daily.firstCompanion=true;c.companionDay=daily.date;this.applyAction('DAILY_COMPANIONSHIP_REWARD',c,{reason:`今天第一次好好陪 ${defs[c.id].name}`});this.checkDailyFullStats(['bond'],{bondInteraction:true,now});return true;}
 finishPet(c){c.petBlockedUntil=Date.now()+30000;this.set(c,'pet-satisfied',1);this.companionReward(c);this.emit('purr',`${defs[c.id].name} 已經很滿足了，蹭蹭你，自己去休息。`,c);}
 beginPlaySession(c,actionId){c.playInteractionId=this.beginEffectiveAction(c);c.playActionId=actionId;c.playEffectiveSeconds=0;c.playMoodAwarded=false;}
 playEnergy(c,dt,actionId='PLAY_WAND'){
 if(c.playRestUntil>Date.now())return false;
 if(c.playActionId!==actionId){c.playActionId=actionId;c.playEffectiveSeconds=0;c.playMoodAwarded=false;}if(!c.playPhase)c.playPhase='warmup';c.playEffectiveSeconds=(c.playEffectiveSeconds||0)+dt;
 if(c.playPhase==='warmup'){c.playWarmup=(c.playWarmup||0)+dt;if(c.playWarmup>=7){c.playPhase='tired';this.emit('note',`${defs[c.id].name} 玩開了！接下來會慢慢玩累。`,c);}}
 else c.playTiredSeconds=(c.playTiredSeconds||0)+dt;
 if(!c.playMoodAwarded&&c.playEffectiveSeconds>=8){c.playMoodAwarded=true;this.applyAction(actionId,c);if(actionId==='PLAY_WAND')this.recordEffectiveInteraction(c,'wand',c.playInteractionId??(c.playInteractionId=this.beginEffectiveAction(c)));this.checkDailyFullStats(['mood','energy']);}
 if(c.playPhase==='tired'&&(c.playTiredSeconds||0)>=23){if(actionId!=='PLAY_WAND')this.applyAction('PLAY_EXERTION',c,{feedback:false});c.playRestUntil=Date.now()+45000;c.playPhase=null;c.playEffectiveSeconds=0;c.playWarmup=0;c.playTiredSeconds=0;c.playEnergyAwards=0;c.playMoodAwarded=false;this.target(c,c.id==='lumi'?104:202,242,'rest-play');this.emit('note',`${defs[c.id].name} 玩累也有點餓了，自己走開休息。`,c);return false;}return true;
 }
 advanceWandHunger(c,dt){c.wandHungerSeconds=(c.wandHungerSeconds||0)+dt;while(c.wandHungerSeconds>=5){c.wandHungerSeconds-=5;const delta=this.applyStatDelta({target:c,stat:'hunger',requestedDelta:-1},{source:'PLAY_WAND_HUNGER'});if(delta<0)this.emit('note',`${defs[c.id].name} 飽足 -1`,c);}}
 canSpawnExternalEvent(kind){
  if(this.isGoodnightMode||this.storm)return false;
  if(kind==='threat')return !this.wolf&&(!this.critter||this.critter.kind==='food-mouse')&&this.time>=(this.nextWolf??420);
  if(kind==='plane')return !this.plane&&(!this.critter||this.critter.kind==='food-mouse')&&!this.social&&!this.cats.some(c=>c.yarnUntil>this.time)&&this.time>=(this.nextPlane??300);
  if(kind==='bird')return !this.bird&&!this.social&&this.time>=(this.nextBird??18);
  if(kind==='meteor')return this.outdoorNight&&!this.meteor&&this.time>=(this.nextMeteor??45);
  if(kind==='firework')return this.outdoorNight&&!this.firework&&this.time>=(this.nextFirework??150);
  return false;
 }
 resetExternalCooldowns(){this.nextBird=this.time+20+this.random()*20;this.nextPlane=this.time+55+this.random()*40;this.nextWolf=this.time+120+this.random()*90;this.nextMeteor=this.time+55+this.random()*75;this.nextFirework=this.time+180+this.random()*150;this.nextMosquito=this.time+70+this.random()*110;}
 clearExternalEvents(preserveFoodMouse=false){if(this.wolf)this.dismissWolf(false);this.plane=null;this.bird=null;this.meteor=null;this.firework=null;this.removeMosquito();if(!preserveFoodMouse||this.critter?.kind!=='food-mouse')this.clearCritter('interrupt');this.critterPop=null;for(const c of this.cats){if(c.goal==='bird'||['bird','plane'].includes(c.windowIntent)||['watch-bird','window-paw','watch-plane'].includes(c.state)){c.goal=null;c.windowIntent=null;this.set(c,'sit',2);}if(this.isGoodnightMode&&(c.level===4||c.jump?.level===4)){const wasSleeping=c.sleeping;if(c.jump?.level===4&&c.level!==4)this.resolveInterruptedJump(c);c.sleeping=false;c.windowIntent=null;c.desiredLevel=0;if(wasSleeping)c.resume={x:c.id==='lumi'?112:192,y:217,goal:'bed'};if(c.level===4&&!c.jump)this.jumpTo(c,0);}}}
 startStorm(){if(this.isGoodnightMode||this.rewardFood||this.storm)return false;this.clearExternalEvents(true);this.endSocial();this.close=null;this.toy=null;this.storm={age:0,curtainClosed:false,closedAt:null,nextThunder:5+this.random()*8,flashAge:Infinity,thunderStarted:false};return true;}
 firstThunderMess(){for(const c of this.cats){let kind=null;if(['toilet','litter-kick'].includes(c.state))kind='litter';else if(c.state==='drink')kind='water';else if([1,2].includes(c.level)||[1,2].includes(c.jump?.level))kind='catTree';else if(c.level===3||c.jump?.level===3||!c.level&&c.x>=155&&c.x<=220&&c.y<=235)kind='lamp';if(kind)this.setMess(kind,{feedback:false,note:false,force:true});}}
 hideForStorm(){this.close=null;for(const c of this.cats){this.finishPendingLitterSpill(c,'thunderstorm');this.resolveInterruptedJump(c);Object.assign(c,{goal:null,resume:null,pendingCall:false,windowIntent:null,desiredLevel:0,sleeping:false,foodId:null,yarnUntil:0,stormFleeing:true});this.set(c,'puffed',c.id==='lumi'?1.15:1.45);}}
 releaseStormCats(){if(!this.storm)return;this.storm.releaseWhenHidden=false;for(const c of this.cats){Object.assign(c,{x:c.id==='lumi'?155:205,y:235,level:0,z:0,lift:0,jump:null,goal:null,resume:null,windowIntent:null,sleeping:false,stormFleeing:false});this.set(c,'sit',2);}this.emit('note','窗簾拉好了。牠們安心走出來，雨還在窗外。');}
 closeStormCurtain(){if(!this.storm||!this.storm.thunderStarted||this.storm.curtainClosed)return false;this.storm.curtainClosed=true;this.storm.closedAt=this.time;if(this.cats.every(c=>c.state==='storm-hidden'))this.releaseStormCats();else{this.storm.releaseWhenHidden=true;this.emit('note','窗簾拉好了，等牠們躲進櫃子就會安心出來。');}return true;}
 endStorm(){if(!this.storm)return false;this.storm=null;this.nextStorm=this.time+120;this.resetExternalCooldowns();this.nextBird=Math.max(this.nextBird,this.time+25);this.nextWolf=Math.max(this.nextWolf,this.time+45);this.nextCritter=Math.max(this.nextCritter,this.time+30);for(const c of this.cats)if(c.stormFleeing||c.state==='storm-hidden'){this.resolveInterruptedJump(c);Object.assign(c,{x:c.id==='lumi'?155:205,y:235,level:0,z:0,lift:0,jump:null,goal:null,resume:null,windowIntent:null,sleeping:false,stormFleeing:false});this.set(c,'sit',2);}return true;}
 updateStorm(dt){if(this.isGoodnightMode){this.endStorm();return;}if(!this.storm){if(this.time<(this.nextStorm??180)||this.rewardFood)return;if(this.critter&&this.critter.kind!=='food-mouse'){if(!this.critter.interrupted){this.critter.fleeing=true;this.critter.interrupted=true;}return;}this.nextStorm=this.time+120;if(this.random()<.2)this.startStorm();return;}const s=this.storm;s.age+=dt;s.flashAge+=dt;if(s.releaseWhenHidden&&this.cats.every(c=>c.state==='storm-hidden'))this.releaseStormCats();if(s.ending){s.endAge+=dt;if(s.endAge>=3)this.endStorm();return;}const remaining=s.curtainClosed?120-(this.time-s.closedAt):120-s.age;if(remaining<=0){s.ending=true;s.endAge=0;s.flashAge=Infinity;return;}if(remaining<=10){s.flashAge=Infinity;return;}if(s.age>=s.nextThunder){s.nextThunder=s.age+5+this.random()*8;s.flashAge=0;this.emit('thunder');if(!s.thunderStarted){s.thunderStarted=true;this.firstThunderMess();this.hideForStorm();}}}
 updateVisitors(dt){
 if(this.isGoodnightMode){this.clearExternalEvents(true);return;}if(this.storm)return;
 if(this.critter&&this.critter.kind!=='food-mouse'&&!this.critter.interrupted&&this.time>=(this.nextWolf??420)){this.critter.fleeing=true;this.critter.interrupted=true;}
 if(this.canSpawnExternalEvent('threat')){this.nextWolf=this.time+120+this.random()*90;const choices=['WOLF','DOG','BEAR'].filter(v=>v!==this.lastThreat),kind=choices[Math.floor(this.random()*choices.length)],target=this.random()<.5?'lumi':'hoya',names={WOLF:'狼',DOG:'狗狗',BEAR:'熊'};this.lastThreat=kind;this.wolf={kind,target,age:0,hits:0,flash:0,bellRewarded:false};this.plane=null;this.bird=null;this.removeMosquito();this.endSocial();this.close=null;this.toy=null;this.applyThreat(kind,target);for(const c of this.cats){this.finishPendingLitterSpill(c,'threat');this.resolveInterruptedJump(c);c.sleeping=false;c.pendingCall=false;c.resume=null;c.goal=null;c.windowIntent=null;c.desiredLevel=0;this.set(c,'puffed',1.5);}this.emit(kind==='DOG'?'bark':kind==='BEAR'?'roar':'howl',kind==='DOG'?'窗外來了一隻狗狗，把貓咪嚇了一跳。摸摸狗狗 5 下，牠就會開心離開。':`窗外有${names[kind]}！點牠 5 下，幫貓咪趕走牠。`);}
 if(this.hitFx){this.hitFx.age+=dt;if(this.hitFx.age>.32)this.hitFx=null;}if(this.wolf){this.wolf.age+=dt;this.wolf.flash=Math.max(0,this.wolf.flash-dt);if(this.wolf.kind==='DOG'&&this.wolf.happy&&this.time>=this.wolf.leaveAt)this.dismissWolf(false);else if(this.wolf.age>=60)this.dismissWolf(false);return;}
 if(this.canSpawnExternalEvent('plane')){this.nextPlane=this.time+55+this.random()*40;this.plane={age:0,direction:-1,variant:Math.floor(this.random()*5)};this.endSocial();this.assignPlaneWatcher();this.emit('plane');this.emit('note','抬頭看，一架小飛機經過窗外。');}
 if(this.plane){this.plane.age+=dt;if(this.plane.age>=18)this.plane=null;}
 }
 threatHitFeedback(x,y){this.hitFx={x,y,age:0,kind:'hammer'};this.emit('thump');}
 hitWolf(x,y){if(!this.wolf)return false;const dog=this.wolf.kind==='DOG',bear=this.wolf.kind==='BEAR',left=dog?64:bear?55:40,right=dog?94:bear?113:99,top=dog?95:82,bottom=dog?142:bear?142:126;if(x<left||x>right||y<top||y>bottom)return false;if(dog){if(this.wolf.happy)return true;this.wolf.hits++;this.wolf.pettedAt=this.time;this.emit('dog-love',this.wolf.hits>=5?'狗狗被摸得很開心！':`摸摸狗狗 ${this.wolf.hits}/5，再摸 ${5-this.wolf.hits} 下。`);if(this.wolf.hits>=5){this.wolf.happy=true;this.dismissWolf(false);}return true;}this.wolf.hits++;this.wolf.flash=.18;this.threatHitFeedback(x,y);if(this.wolf.hits>=5)this.dismissWolf(true);return true;}
 defendCatsSuccess(){this.applyAction('DEFEND_CATS_SUCCESS','each');}
 dismissWolf(defended=false){if(!this.wolf)return;const threat=this.wolf,kind=threat.kind||'WOLF',name={WOLF:'狼',DOG:'狗狗',BEAR:'熊'}[kind],friendly=kind==='DOG'&&threat.happy;if((defended||friendly)&&!threat.bellRewarded){threat.bellRewarded=true;this.applyAction(kind==='DOG'?'DOG_FRIENDLY':kind==='BEAR'?'BEAR_DEFENDED':'WOLF_DEFENDED',this.current);}this.wolf=null;if(defended)this.defendCatsSuccess();this.emit('note',friendly?'狗狗滿足地搖著尾巴離開了。':defended?'你保護了牠們！Lumi 和 Hoya 安心地走出來。':`${name}離開了，安全了。牠們探探頭，慢慢走出來。`);for(const c of this.cats){if(c.state==='hidden') {c.x=c.id==='lumi'?164:202;c.y=206;}c.goal=null;this.set(c,'sit',2);}}
 hideInCabinet(c,dt,hiddenState='hidden'){if(c.state==='puffed'&&c.timer>0)return true;if(c.level){this.jumpTo(c,0);return true;}if(c.state===hiddenState)return true;const x=c.id==='lumi'?164:202,y=199,dist=Math.hypot(x-c.x,y-c.y);if(dist<2){this.set(c,hiddenState);return true;}this.setRunningVisitor(c,x,y,dt,defs[c.id].speed*3);return true;}
 visitorCat(c,dt){
 if(this.wolf)return this.hideInCabinet(c,dt);
 if(c.state==='watch-plane'&&!this.plane&&!(this.gecko?.watcher===c.id&&c.windowIntent==='gecko')){this.set(c,'sit',2);c.goal=null;c.windowIntent=null;}
 if(this.plane&&!c.sleeping&&!this.interacting&&!this.toy&&!this.food&&c.anger<30){if(this.plane.watcher===c.id&&c.windowIntent==='plane'){if(c.level===4){if(c.state!=='watch-plane')this.set(c,'watch-plane');return true;}return false;}if(!c.level){const x=c.id==='lumi'?94:122,y=216;if(Math.hypot(c.x-x,c.y-y)>2)this.setRunningVisitor(c,x,y,dt,defs[c.id].speed*1.5);else this.set(c,'watch-plane');return true;}}
 if(c.goal==='critter'&&!this.critter){c.goal=null;this.set(c,'sit',2);}
 if(this.critter?.target===c.id&&!c.sleeping&&!c.level&&!c.jump&&c.toiletNeed<100&&!this.interacting){const v=this.critter,ahead=v.direction>0?v.x>c.x+12:v.x<c.x-12;this.updateCritterHop(c,dt);if(ahead){const x=clamp(v.x-v.direction*14,this.floorBounds.left+8,this.floorBounds.right-8),y=v.y;if(Math.hypot(c.x-x,c.y-y)>1)this.setRunningVisitor(c,x,y,dt,defs[c.id].speed*1.8,'chase-critter');c.goal='critter';}else if(c.state!=='watch-critter')this.set(c,'watch-critter');return true;}return false;
 }
 setRunningVisitor(c,x,y,dt,speed,state='walk'){if(c.state!==state)this.set(c,state);const distance=Math.hypot(x-c.x,y-c.y),step=Math.min(distance,speed*dt);if(distance<=0)return;c.facing=x<c.x?-1:1;c.x+=(x-c.x)/distance*step;c.y+=(y-c.y)/distance*step;}
 geckoCat(c,dt){const v=this.gecko;if(!v||v.watcher!==c.id){if(c.goal==='gecko'||c.windowIntent==='gecko'){c.goal=null;c.windowIntent=null;this.set(c,'sit',2);}return false;}if(c.sleeping||c.level||c.jump||c.toiletNeed>=100||this.interacting||this.toy||this.food||c.anger>=30||!['idle','sit','wander','walk','lounge','watch-plane'].includes(c.state)&&c.goal!=='gecko')return false;const atWindow=v.x<=135,x=atWindow?(c.id==='lumi'?94:122):clamp(v.x,76,210),y=atWindow?216:231,dist=Math.hypot(c.x-x,c.y-y);const following=c.goal==='gecko'&&c.state==='walk';c.goal='gecko';c.windowIntent=atWindow?'gecko':null;if(dist>(following?2:10))this.setRunningVisitor(c,x,y,dt,defs[c.id].speed*1.35);else{c.goal='gecko';if(atWindow){c.windowIntent='gecko';c.facing=-1;if(c.state!=='watch-plane')this.set(c,'watch-plane',2);}else if(c.state!=='watch-critter')this.set(c,'watch-critter',1);}return true;}
 frightenBird(c,startleCat=false){if(!this.bird||this.bird.phase!=='perch')return false;this.bird.phase='startled';this.bird.age=0;this.bird.fright=true;if(startleCat){this.resolveInterruptedJump(c);this.selected=c.id;this.applyAction('BIRD_WATCH_STARTLE',c);c.goal=null;c.windowIntent=null;this.set(c,'startled',.7);this.emit('jump',`${defs[c.id].name} 嚇了一跳，窗邊的小客人也趕快飛走了！`,c);}else this.emit('note',`${defs[c.id].name} 一靠近，窗邊的小客人就飛走了。`,c);if(this.bird.kind!=='butterfly')this.emit('chirp');return true;}
 assignBirdWatcher(){const b=this.bird;if(!b||b.watcher)return;const perched=!this.toy&&this.cats.find(c=>c.level===4&&!c.sleeping&&!c.jump&&c.anger<30);if(perched){b.watcher=perched.id;perched.birdSeen=b.id;perched.windowIntent='bird';return;}if(this.random()>=.7)return;const cats=this.cats.filter(c=>!this.careBlocked(c)&&!c.sleeping&&!c.level&&!c.jump&&!c.goal&&c.energy>6&&c.anger<30&&c.toiletNeed<100&&['idle','sit','wander','walk','lounge'].includes(c.state));if(!cats.length)return;const c=cats[Math.floor(this.random()*cats.length)],perchOccupied=this.cats.some(other=>other.level===4||other.jump?.level===4);b.watcher=c.id;c.birdSeen=b.id;if(!perchOccupied&&this.random()<.55){c.windowIntent='bird';c.desiredLevel=4;this.climb(c,4);}else this.target(c,c.id==='lumi'?94:122,216,'bird');}
 assignBirdCompanion(){const b=this.bird;if(!b||!b.watcher||b.secondWatcher||b.age<2.2||b.companionRolled)return;b.companionRolled=true;const friend=this.cats.find(other=>other.id!==b.watcher&&!other.sleeping&&!other.level&&!other.jump&&!other.goal&&other.energy>6&&other.anger<30&&other.toiletNeed<100&&['idle','sit','wander','walk','lounge'].includes(other.state));if(friend&&this.random()<.38){b.secondWatcher=friend.id;friend.birdSeen=b.id;this.target(friend,friend.id==='lumi'?91:125,218,'bird');}}
 assignPlaneWatcher(){const p=this.plane;if(!p||p.watcher)return;const cats=this.cats.filter(c=>!this.careBlocked(c)&&!c.sleeping&&!c.level&&!c.jump&&!c.goal&&c.energy>6&&c.anger<30&&c.toiletNeed<100&&['idle','sit','wander','walk','lounge'].includes(c.state));if(!cats.length)return;const c=cats[Math.floor(this.random()*cats.length)],perchOccupied=this.cats.some(other=>other.level===4||other.jump?.level===4);p.watcher=c.id;if(!perchOccupied&&this.random()<.4){c.windowIntent='plane';c.desiredLevel=4;this.climb(c,4);}}
 updateBird(dt){
 if(this.isGoodnightMode||this.storm){this.bird=null;return;}if(!this.bird){if(this.canSpawnExternalEvent('bird')){const direction=this.random()<.5?1:-1,variant=Math.floor(this.random()*6),kind=this.random()<.25?'butterfly':'bird';this.bird={phase:'arrive',age:0,id:this.time,direction,variant,kind,perchY:80,pawAt:4+this.random()*5,pawDone:false};}return;}
 const b=this.bird;b.age+=dt;
 if(this.night&&b.phase!=='leave'){b.phase='leave';b.age=0;}
 if(b.phase==='arrive'&&b.age>=1.8){b.phase='perch';b.age=0;if(b.kind==='butterfly')this.emit('note','一隻蝴蝶輕輕停在窗邊。');else this.emit('chirp','窗邊來了一位小客人。');}
 else if(b.phase==='perch'){this.assignBirdWatcher();this.assignBirdCompanion();if(!b.pawDone&&b.age>=b.pawAt){const watchers=this.cats.filter(cat=>cat.id===b.watcher||cat.id===b.secondWatcher),rightPerched=watchers.find(cat=>cat.level===4&&!cat.jump&&cat.x>=84),leftPerched=watchers.find(cat=>cat.level===4&&!cat.jump);if(rightPerched){b.pawDone=true;b.pawQueued=null;this.set(rightPerched,'window-paw',1.8);}else if(leftPerched)b.pawQueued=leftPerched.id;else if(!b.pawQueued){const c=watchers.find(cat=>!cat.sleeping&&!cat.level&&!cat.jump),perchBusy=this.cats.some(cat=>cat.level===4||cat.jump?.level===4);if(c&&!perchBusy){b.pawQueued=c.id;c.windowIntent='bird';c.desiredLevel=4;this.climb(c,4);}else b.pawDone=true;}}if(b.kind!=='butterfly'&&Math.floor(b.age/4)!==Math.floor((b.age-dt)/4))this.emit('chirp');if(b.age>=16){b.phase='leave';b.age=0;}}
 else if(b.phase==='startled'&&b.age>=.3){b.phase='leave';b.age=0;}
 else if(b.phase==='leave'&&b.age>=(b.fright?.8:1.6)){this.bird=null;this.nextBird=this.time+20+this.random()*20;}
 }
 curiosityReady(){return !this.hidePlay&&!this.wolf&&!this.storm&&!this.rewardFood&&!this.critter&&!this.bird&&!this.close&&!this.food&&!this.toy&&!this.social;}
 livingReady(c){return this.curiosityReady()&&!this.isGoodnightMode&&!this.plane&&this.cats.includes(c)&&!this.careBlocked(c)&&!c.sleeping&&!c.level&&!c.jump&&!c.goal&&!c.pendingCall&&!c.pendingRewardFood&&c.mealCareStart==null&&!c.windowIntent&&!c.toiletCommitted&&!c.litterSpillPending&&c.toiletNeed<100&&!(c.yarnUntil>this.time)&&c.energy>=6&&c.sleepiness<70&&c.anger<10&&['idle','sit','lounge'].includes(c.state);}
 startLiving(c,kind){
  if(kind==='hide-tree'||kind==='hide-fountain')return this.startHidePlay(c,kind==='hide-tree'?'tree':'fountain');
  if(!this.livingReady(c))return false;
  if(kind==='groom'){
   const friend=this.cats.find(other=>other!==c&&other.bond>=5&&this.livingReady(other));
   if(c.bond<5||!friend)return false;
   const x=clamp((c.x+friend.x)/2,95,205),y=clamp((c.y+friend.y)/2,242,275);
   this.social={kind:'groom',groomer:c.id,receiver:friend.id,phase:'approach',age:0};
   this.target(c,x-14,y,'social');this.target(friend,x+14,y,'social');
  }else if(kind==='curious-sun'){
   if(this.outdoorNight||this.messyObjects.curtain)return false;
   this.target(c,c.id==='lumi'?84:118,235,kind);
  }else if(kind==='curious-hello'){
   if(c.bond<5||c.petBlockedUntil>Date.now())return false;
   this.target(c,c.id==='lumi'?112:150,282,kind);
  }else if(kind==='curious-stretch')this.target(c,c.x,c.y,kind);
  else return false;
  this.nextCuriosity=this.time+65+this.visualRandom()*35;
  return true;
 }
 startHidePlay(c,spot){
  if(!['tree','fountain'].includes(spot)||!this.livingReady(c)||this.ambulance||c.hunger<5||spot==='tree'&&this.messyObjects.catTree||spot==='fountain'&&this.cats.some(other=>other!==c&&(other.goal==='water'||other.state==='drink')))return false;
  const x=spot==='tree'?40:this.fountain.x+5,y=spot==='tree'?256:this.fountain.y-4;
  this.hidePlay={id:c.id,spot,phase:'approach',age:0,home:{x,y}};
  this.target(c,x,y,'hide-play');this.nextCuriosity=this.time+90+this.visualRandom()*60;return true;
 }
 hidePositionClear(c,x,y){return !this.cats.some(other=>other!==c&&!other.health?.hospital&&!other.level&&!other.jump&&!['hidden','storm-hidden'].includes(other.state)&&Math.hypot(other.x-x,other.y-y)<32);}
 endHidePlay(){
  const h=this.hidePlay;if(!h)return;this.hidePlay=null;const c=this.cats.find(cat=>cat.id===h.id);
  if(c&&(c.goal==='hide-play'||['peek-hide','peek-kiss'].includes(c.state)||h.phase==='dash'&&c.state==='walk'||(h.phase==='retreat'||h.phase==='exit')&&c.state==='walk')){c.goal=null;c.lift=0;this.set(c,'sit',3);}
 }
 updateHidePlay(dt){
  const h=this.hidePlay;if(!h)return;const c=this.cats.find(cat=>cat.id===h.id);
  if(!c||this.wolf||this.storm||this.plane||this.bird||this.critter||this.rewardFood||this.close||this.toy||this.isGoodnightMode||this.ambulance||this.foods.length||this.careBlocked(c)||c.toiletNeed>=100||c.toiletCommitted||c.litterSpillPending||c.sleeping||c.jump||c.level||h.spot==='tree'&&this.messyObjects.catTree){this.endHidePlay();return;}
  if(h.spot==='fountain'&&(h.home.x!==this.fountain.x+5||h.home.y!==this.fountain.y-4)){h.home={x:this.fountain.x+5,y:this.fountain.y-4};if(Number.isFinite(h.clearX))h.clearX=this.fountain.x+46;if(h.phase==='approach'){c.tx=h.home.x;c.ty=h.home.y;}else if(h.phase==='peek'||h.phase==='settle'){c.x=h.home.x;c.y=h.home.y;}}
  if(h.phase==='approach'){
   if(c.goal!=='hide-play'||c.state!=='walk'){this.endHidePlay();return;}
   const previous={x:c.x,y:c.y};this.move(c,dt,defs[c.id].speed);if(!this.hidePositionClear(c,c.x,c.y)){c.x=previous.x;c.y=previous.y;this.endHidePlay();return;}if(Math.hypot(c.x-h.home.x,c.y-h.home.y)<=1){c.x=h.home.x;c.y=h.home.y;c.goal=null;c.facing=1;this.set(c,'peek-hide');h.phase='peek';h.age=0;}return;
  }
  if(!this.hidePositionClear(c,c.x,c.y)){this.endHidePlay();return;}
  const expected=h.phase==='peek'||h.phase==='settle'?'peek-hide':h.phase==='kiss'?'peek-kiss':'walk';if(c.state!==expected){this.endHidePlay();return;}
  h.age+=dt;
  if(h.phase==='peek'&&h.age>=5.4){h.phase='dash';h.age=0;h.from={x:c.x,y:c.y};h.clearX=h.spot==='tree'?82:this.fountain.x+46;this.set(c,'walk');this.emit('hide-dash',null,c);return;}
  if(h.phase==='dash'){const previous={x:c.x,y:c.y},t=clamp(h.age/1.2,0,1),u=t<.35?t/.35:(t-.35)/.65,p=u*u*(3-2*u);if(t<.35){c.x=h.from.x+(h.clearX-h.from.x)*p;c.y=h.from.y;}else{c.x=h.clearX+(125-h.clearX)*p;c.y=h.from.y+(282-h.from.y)*p;}if(!this.hidePositionClear(c,c.x,c.y)){c.x=previous.x;c.y=previous.y;this.endHidePlay();return;}c.facing=1;if(t===1){h.phase='kiss';h.age=0;this.set(c,'peek-kiss');this.emit('meow',`${defs[c.id].name} 突然衝出來，親一下！♡`,c);}return;}
  if(h.phase==='kiss'&&h.age>=1.25){h.phase='retreat';h.age=0;h.from={x:c.x,y:c.y};this.set(c,'walk');return;}
  if(h.phase==='retreat'){const previous={x:c.x,y:c.y},t=clamp(h.age/1.35,0,1),u=t<.65?t/.65:(t-.65)/.35,p=u*u*(3-2*u);if(t<.65){c.x=h.from.x+(h.clearX-h.from.x)*p;c.y=h.from.y+(h.home.y-h.from.y)*p;}else{c.x=h.clearX+(h.home.x-h.clearX)*p;c.y=h.home.y;}if(!this.hidePositionClear(c,c.x,c.y)){c.x=previous.x;c.y=previous.y;this.endHidePlay();return;}c.facing=-1;if(t===1){h.phase='settle';h.age=0;this.set(c,'peek-hide');}return;}
  if(h.phase==='settle'&&h.age>=.6){if(h.spot==='fountain'){h.phase='exit';h.age=0;h.from={x:c.x,y:c.y};this.set(c,'walk');}else this.endHidePlay();return;}
  if(h.phase==='exit'){const previous={x:c.x,y:c.y},t=clamp(h.age/.9,0,1),p=t*t*(3-2*t);c.x=h.from.x+(h.clearX-h.from.x)*p;c.y=h.home.y;if(!this.hidePositionClear(c,c.x,c.y)){c.x=previous.x;c.y=previous.y;this.endHidePlay();return;}c.facing=1;if(t===1){c.nextDrink=Math.max(c.nextDrink||0,this.time+20);this.endHidePlay();}return;}

 }
 updateCuriosity(){if(this.time<this.nextCuriosity||!this.curiosityReady())return;const cats=this.cats.filter(c=>!this.careBlocked(c)&&!c.sleeping&&!c.level&&!c.jump&&!c.goal&&c.energy>5&&c.anger<10&&['idle','sit','lounge'].includes(c.state));if(!cats.length){this.nextCuriosity=this.time+8;return;}const c=cats[Math.floor(this.random()*cats.length)],items=[['curious-radio',161,230],['curious-picture',181,230],['curious-lamp',204,230]];if(this.livingReady(c)){items.push(['curious-stretch']);if(c.hunger>=5){if(!this.messyObjects.catTree)items.push(['hide-tree']);items.push(['hide-fountain']);}if(!this.outdoorNight&&!this.messyObjects.curtain)items.push(['curious-sun']);if(c.bond>=5&&!(c.petBlockedUntil>Date.now())){items.push(['curious-hello']);if(c.id==='lumi')items.push(['curious-hello']);if(this.cats.some(other=>other!==c&&other.bond>=5&&this.livingReady(other)))items.push(['groom']);}}const item=items[Math.floor(this.random()*items.length)];if(item.length===1){if(!this.startLiving(c,item[0]))this.nextCuriosity=this.time+8;return;}this.target(c,item[1],item[2],item[0]);this.nextCuriosity=this.time+70+this.random()*70;}
 socialReady(){return !this.wolf&&!this.storm&&!this.rewardFood&&!this.critter&&!this.plane&&!this.bird&&!this.close&&!this.food&&!this.toy&&!this.cats.some(c=>c.yarnUntil>this.time)&&this.cats.every(c=>!c.sleeping&&!c.level&&!c.jump&&c.energy>=6&&c.sleepiness<70&&c.anger<10&&['idle','sit','wander','walk','lounge'].includes(c.state)&&(!c.goal||c.goal==='wander'));}
 startSocial(){if(this.hidePlay||this.cats.some(c=>this.careBlocked(c)))return false;const sleeper=this.cats.find(c=>c.sleeping&&!c.level&&!c.jump),kneader=this.cats.find(c=>c!==sleeper&&!c.sleeping&&!c.level&&!c.jump&&!c.goal&&c.energy>=6&&c.anger<10&&['idle','sit','lounge'].includes(c.state));if(sleeper&&kneader&&!this.wolf&&!this.storm&&!this.rewardFood&&!this.close&&!this.food&&!this.toy){this.social={kind:'sleep-knead',kneader:kneader.id,sleeper:sleeper.id,phase:'approach',age:0};this.target(kneader,clamp(sleeper.x+(kneader.x<sleeper.x?-18:18),this.floorBounds.left,this.floorBounds.right),sleeper.y+3,'social');return true;}if(!this.socialReady())return false;if(this.random()<.58){this.social={kind:'rub',phase:'approach',age:0};this.cats.forEach((c,i)=>this.target(c,124+i*34,268,'social'));}else{const order=this.random()<.5?this.cats:[...this.cats].reverse();this.social={kind:'chase',phase:'chase-gather',age:0,route:[{level:0,x:38,y:282,mess:'water',chance:1},{level:1},{level:2,tree:true},{level:0,x:20,y:228,mess:'plant',chance:.8},{level:3,mess:'lamp',chance:.8},{level:0,x:this.litter.x-16,y:281,mess:'litter',chance:1},{level:4},{level:0,x:145,y:274}],messRolls:{},treeExited:{},leader:order[0].id};order.forEach((c,i)=>{c.socialRank=i;c.socialStep=0;c.socialDelay=i*.18;this.target(c,132-i*11,272,'social-chase-gather');});}return true;}
 socialChaseArrive(c,node,s){if(c.socialRank===1){const leader=this.cats.find(cat=>cat.socialRank===0);if(leader&&(c.socialStep||0)>=(leader.socialStep||0))return;}if(node.mess&&!s.messRolls[node.mess]){s.messRolls[node.mess]=true;if(this.random()<(node.chance??1))this.setMess(node.mess);}if(node.tree)s.treeExited[c.id]=true;c.socialStep=(c.socialStep||0)+1;c.goal='social-chase';this.set(c,'pair-chase');}
 updateSocialChaseCat(c,dt,s){if(c.socialRank===0&&(c.socialStep||0)>0){const follower=this.cats.find(cat=>cat.socialRank===1),followerNode=follower&&s.route[follower.socialStep||0],mustVacate=!!(c.level&&followerNode?.level===c.level),gap=follower?Math.hypot(c.x-follower.x,(c.y-(c.z||0))-(follower.y-(follower.z||0))):0;if(gap>14&&!mustVacate)return;}if((c.socialDelay||0)>0){c.socialDelay=Math.max(0,c.socialDelay-dt);return;}if(c.jump){this.updateJump(c,dt);return;}const node=s.route[c.socialStep||0];if(!node)return;if((node.level||0)!==(c.level||0)){if(c.level&&node.level&&![1,2].includes(c.level)||c.level&&node.level&&![1,2].includes(node.level)){this.jumpTo(c,0);return;}if(!c.level&&node.level){const entry=node.level===4?windowJumpPoint:node.level===3?platforms.find(p=>p.level===3):platforms[0];if(Math.hypot(c.x-entry.x,c.y-entry.y)>2){c.tx=entry.x;c.ty=entry.y;c.goal='social-chase';if(c.state!=='pair-chase')this.set(c,'pair-chase');this.move(c,dt,defs[c.id].speed*(c.socialRank?2.2:1.85));}else this.jumpTo(c,node.level);return;}if(c.level&&!node.level){this.jumpTo(c,0);return;}if(!this.jumpTo(c,node.level))return;}
 if(node.level){this.socialChaseArrive(c,node,s);return;}const ox=c===this.cats[0]?-3:3,dist=Math.hypot(c.x-(node.x+ox),c.y-node.y);if(dist>1){c.tx=node.x+ox;c.ty=node.y;c.goal='social-chase';if(c.state!=='pair-chase')this.set(c,'pair-chase');this.move(c,dt,defs[c.id].speed*(c.socialRank?2.2:1.85));}if(Math.hypot(c.x-(node.x+ox),c.y-node.y)<=1)this.socialChaseArrive(c,node,s);}

 endSocial(){if(!this.social)return;const s=this.social;this.social=null;this.nextSocial=this.time+45+this.random()*45;for(const c of this.cats){c.goal=null;delete c.socialRank;delete c.socialStep;delete c.socialDelay;if(c.id===s.sleeper&&c.sleeping)this.set(c,'sleep');else this.set(c,'sit',3);}}
 updateSocial(dt){
 if(!this.social){if(this.time>=(this.nextSocial??25)){if(!this.startSocial())this.nextSocial=this.time+3;}return;}
 const s=this.social;s.age+=dt;if(this.cats.some(c=>this.careBlocked(c))){this.endSocial();return;}
 if(s.kind==='groom'&&(this.isGoodnightMode||this.cats.some(c=>c.sleeping||c.jump||c.level||c.toiletNeed>=100||c.toiletCommitted||c.litterSpillPending))||this.wolf||this.storm||this.rewardFood||this.close||(this.critter&&!(s.kind==='chase'&&this.critter.contextual))||this.food||this.toy||this.cats.some(c=>c.id!==s.sleeper&&(c.energy<6||c.sleepiness>=70||c.anger>=10))){this.endSocial();return;}
 if(s.phase==='chase-gather'){for(const c of this.cats)if(Math.hypot(c.tx-c.x,c.ty-c.y)>1)this.move(c,dt,defs[c.id].speed*1.35);if(this.cats.every(c=>Math.hypot(c.tx-c.x,c.ty-c.y)<=1)){s.phase='active';s.age=0;for(const c of this.cats){c.goal='social-chase';this.set(c,'pair-chase');}}else if(s.age>12)this.endSocial();return;}
 if(s.phase==='approach'){
 const movers=s.kind==='sleep-knead'?this.cats.filter(c=>c.id===s.kneader):this.cats;for(const c of movers)if(Math.hypot(c.tx-c.x,c.ty-c.y)>1)this.move(c,dt,defs[c.id].speed);
 if(movers.every(c=>Math.hypot(c.tx-c.x,c.ty-c.y)<=1)){s.phase='active';s.age=0;if(s.kind==='sleep-knead'){const c=this.cats.find(c=>c.id===s.kneader),sleeping=this.cats.find(c=>c.id===s.sleeper);c.facing=c.x<sleeping.x?1:-1;this.set(c,'knead');this.emit('purr',`${defs[s.kneader].name} 走到睡著的同伴身旁，輕輕踩踩。（舊引擎社交 · 踩奶）`);}else if(s.kind==='groom'){for(const c of this.cats){c.facing=c.id===s.groomer?1:-1;this.set(c,c.id===s.groomer?'groom-companion':'lounge');}this.emit('purr','舔舔耳朵，換你幫我梳梳毛。（舊引擎社交 · 互相理毛）');}else{this.cats.forEach((c,i)=>{c.facing=i===0?1:-1;this.set(c,'rub');});this.emit('purr','碰個頭，再蹭一下。牠們也很喜歡彼此。（舊引擎社交 · 互蹭）');}}
 else if(s.age>12)this.endSocial();return;
 }
 if(s.kind==='groom'){if(s.age>=6){this.endSocial();return;}const grooming=s.age<3?s.groomer:s.receiver;for(const c of this.cats){const state=c.id===grooming?'groom-companion':'lounge';if(c.state!==state)this.set(c,state);}return;}
 if(s.kind==='chase'){
  const leader=this.cats.find(c=>c.socialRank===0);
  const follower=this.cats.find(c=>c.socialRank===1);
  const previousFacing=follower?.facing;
  for(const c of [leader,follower])if(c)this.updateSocialChaseCat(c,dt,s);
  if(leader&&follower&&!leader.level&&!follower.level&&!leader.jump&&!follower.jump){
   const dx=leader.x-follower.x,dy=leader.y-follower.y,dist=Math.hypot(dx,dy);
   if(dist>14){
    const step=dist-12;
    follower.x+=dx/dist*step;
    follower.y+=dy/dist*step;
   }
   // The route and distance correction can point in opposite directions.
   // Face the leader consistently and hold direction when nearly aligned.
   follower.facing=Math.abs(dx)<4?previousFacing:Math.sign(dx);
  }
  if(!s.messRolls.catTree&&this.cats.every(c=>s.treeExited[c.id]&&![1,2].includes(c.level)&&![1,2].includes(c.jump?.level))){s.messRolls.catTree=true;if(this.random()<.8)this.setMess('catTree');}if(this.cats.every(c=>(c.socialStep||0)>=s.route.length)||s.age>36)this.endSocial();return;}
 if(Math.floor(s.age/2.5)!==Math.floor((s.age-dt)/2.5))this.emit('purr');
 if(s.age>(s.kind==='sleep-knead'?4.5:8)){if(s.kind==='rub')this.applyAction('CAT_SOCIAL_COMPLETE','each');this.endSocial();}
 }
 emit(type,text,c,meta){if(type==='meow'&&c)c.meowUntil=this.time+1.2;this.events.push({type,text,id:c?.id,...meta});}
 set(c,state,timer=0){c.state=state;c.timer=timer;c.age=0;}
 rejectPet(reason,kind='fast'){const c=this.cats.find(c=>c.id===this.close);if(!c||c.state==='bite-warning')return;const sensitive=kind==='sensitive';this.applyAction(sensitive?'PET_SENSITIVE_AREA':'PET_FAST_SWIPE',c);c.anger=clamp(c.anger+(sensitive?defs[c.id].sensitiveAnger:defs[c.id].fastAnger));c.petBlockedUntil=Date.now()+60000;c.petGlow=0;this.set(c,'bite-warning',.65);this.emit('angry',`${defs[c.id].name} ${reason}，張嘴警告！先讓牠休息一分鐘。`,c);}
 startSleepVisual(c){c.dream=null;c.nextTwitchAt=this.time+8+this.visualRandom()*12;c.twitchUntil=0;if(this.seasonalBedStatus().active&&this.isCatOnOwnBed(c)&&this.visualRandom()<.9){const kind=['fish','mouse','can','butterfly'][Math.floor(this.visualRandom()*4)];c.dream={kind,starts:this.time+.7,ends:this.time+7.2};this.emit('dream',`${defs[c.id].name} 做美夢：夢見${{fish:'小魚',mouse:'白老鼠',can:'罐頭',butterfly:'蝴蝶'}[kind]}。`,c);}}
 updateSleepVisual(c){if(!c.sleeping)return;if(!Number.isFinite(c.nextTwitchAt))c.nextTwitchAt=this.time+8+this.visualRandom()*12;if(this.time>=c.nextTwitchAt){c.twitchKind=this.visualRandom()<.5?'ear':'tail';c.twitchUntil=this.time+.45;c.nextTwitchAt=this.time+12+this.visualRandom()*18;}}
 nap(c){const bedX=c.id==='lumi'?112:192;if(this.seasonalBedStatus().active&&!c.goal&&Math.hypot(c.x-bedX,c.y-217)>5&&this.visualRandom()<.5){this.target(c,bedX,217,'bed');return;}c.sleeping=true;c.interrupts=0;c.napUntil=this.time+20+this.random()*20;c.goal=null;this.set(c,'sleep');this.startSleepVisual(c);}
 target(c,x,y,goal){if(this.careBlocked(c)&&!(c.health.dizzy&&!c.health.sick&&!c.health.hospital&&goal==='food'))return;if(c.level){c.resume={x,y,goal};this.jumpTo(c,0);return;}c.tx=clamp(x,this.floorBounds.left,this.floorBounds.right);c.ty=clamp(y,205,this.floorBounds.bottom);c.goal=goal;this.set(c,goal==='close'?'come-to-player':'walk');}
 platformAt(x,y){return [...platforms].reverse().find(p=>Math.abs(x-p.x)<=(p.halfWidth||22)&&y>=p.y-p.z-22&&y<=p.y-p.z+7);}
 toyAt(x,y){const p=this.platformAt(x,y);if(p)return {x:p.x,y:p.y,z:p.z,level:p.level,drawX:x,drawY:y};if(x<this.floorBounds.left||x>this.floorBounds.right||y<20||y>this.floorBounds.bottom)return null;if(y<205)return {x,y:230,level:0,drawX:x,drawY:y};return {x,y,level:0};}
 available(level,c){return !(this.messyObjects.catTree&&(level===1||level===2))&&!this.cats.some(other=>other!==c&&(other.level===level||other.jump?.level===level));}
 climb(c,level){c.desiredLevel=level;const entry=level===4?windowJumpPoint:level===3?platforms.find(p=>p.level===3):platforms[0];c.climbEntryLevel=level===4?4:level===3?3:1;this.target(c,entry.x,entry.y,'climb');}
 jumpTo(c,level){if(level&&!this.available(level,c))return false;const p=level===4?{...(c.id==='lumi'?windowPerchLeft:windowPerchRight),level:4}:level===0&&c.level===4?{...windowJumpPoint,z:0,level:0}:platforms.find(p=>p.level===level)||{x:82,y:281,z:0};c.jump={level,x:c.x,y:c.y,z:c.z||0,to:p,duration:c.id==='hoya'?.62:.82};c.goal=null;this.set(c,'jump');this.emit('jump',null,c);return true;}
 resolveInterruptedJump(c){if(!c?.jump)return false;const j=c.jump,useDestination=clamp(c.age/j.duration,0,1)>=.5;if(useDestination){c.level=j.level;c.x=j.to.x;c.y=j.to.y;c.z=j.to.z;}else{c.x=j.x;c.y=j.y;c.z=j.z;c.level=platforms.some(p=>p.level===c.level)?c.level:0;}c.jump=null;c.lift=0;this.stabilizeSurface(c);return true;}
 stabilizeSurface(c){if(c.jump||c.state==='startled')return;const floorTop=this.wolf||this.storm?.thunderStarted&&(!this.storm.curtainClosed||c.stormFleeing)?190:205,p=platforms.find(p=>p.level===c.level);if(p){const half=p.halfWidth||22;if(Math.abs(c.x-p.x)>half+2){c.y=clamp(c.y-p.z,floorTop,this.floorBounds.bottom);c.level=0;c.z=0;}else{c.x=clamp(c.x,p.x-half,p.x+half);c.y=p.y;c.z=p.z;}}else{c.level=0;c.z=0;c.y=clamp(Number.isFinite(c.y)?c.y:245,floorTop,this.floorBounds.bottom);}c.lift=0;}
 updateJump(c,dt){const j=c.jump,p=clamp(c.age/j.duration,0,1);c.x=j.x+(j.to.x-j.x)*p;c.y=j.y+(j.to.y-j.y)*p;c.z=j.z+(j.to.z-j.z)*p;c.lift=Math.sin(Math.PI*p)*24;c.facing=j.to.x>=j.x?1:-1;if(p===1){c.level=j.level;c.z=j.to.z;c.lift=0;c.jump=null;this.set(c,'land',.25);this.emit('land',null,c);if(this.social?.kind!=='chase'){if(j.level===4)this.maybeKnockByCat(c,'curtain',.18);if(j.level===0&&(j.z===32||j.z===80))this.maybeKnockByCat(c,'catTree',.2);if(j.level===3){const guided=this.toy?.level===3;this.maybeKnockByCat(c,'lamp',guided?.5:c.mischiefObject==='lamp'?.35:.2);delete c.mischiefObject;}}}}
 call(id=this.selected){const c=this.cats.find(c=>c.id===id);if(!c||this.close||this.wolf)return;if(this.hidePlay)this.endHidePlay();if(this.careBlocked(c)){this.selected=id;this.emit('note',this.healthHint(c),c);return;}if(c.petBlockedUntil>Date.now()){this.emit('note',`${defs[id].name} 還想自己待著，再等 ${Math.ceil((c.petBlockedUntil-Date.now())/1000)} 秒。`,c);return;}this.toy=null;this.endSocial();this.selected=id;if(c.jump||c.state==='land'||c.state==='startled'){c.pendingCall=true;return;}if(c.sleeping){c.interrupts++;if(c.interrupts===1){this.set(c,'sleep',1);this.emit('meow',`${defs[id].name} 耳朵動了動…讓牠再睡一下。`,c);}else if(c.interrupts===2){c.anger=clamp(c.anger+defs[id].sleepAnger2);this.set(c,'annoyed',2);this.emit('angry',id==='lumi'?'Lumi 縮起身子：還想睡嘛…':'Hoya 甩了甩尾巴：別吵啦。',c);}else{c.anger=clamp(c.anger+defs[id].sleepAnger3);this.applyAction('SLEEP_INTERRUPT_THIRD',c);c.sleeping=false;this.set(c,'angry',2);this.emit('angry',`${defs[id].name} 生氣了，先給牠一點空間。`,c);}return;}
 if(c.anger>30||['angry','annoyed'].includes(c.state)){this.emit('angry',`${defs[id].name} 現在想自己待一會。`,c);return;}
 if(this.cats.some(v=>v.state==='turn-look'||v.state==='come-to-player'))return;
 this.toy=null;for(const other of this.cats){if(other.goal==='food'||other.state==='eat'){other.goal=null;this.set(other,'sit',2);}}this.set(c,'turn-look',.8);this.emit('meow',`${defs[id].name} 注意到你了。`,c);}
 leave(){if(this.close){const c=this.cats.find(c=>c.id===this.close);this.set(c,'sit',3);this.close=null;}}
 dropFood(x,y){
 if(this.interacting||this.foods.length>=2||x<this.floorBounds.left||x>this.floorBounds.right||y<205||y>this.floorBounds.bottom)return false;
 if(x<80||this.platformAt(x,y)||this.displayed('tree')&&x<165&&y<250){
  const spot=this.mealSpot();
  if(!spot)return false;
  ({x,y}=spot);
 }
 if(this.cats.every(c=>c.hunger>18)){this.foods=[];for(const c of this.cats)c.foodId=null;this.emit('note','Lumi 和 Hoya 現在都不餓。');return false;}if(this.foods.some(b=>Math.hypot(x-b.x,y-b.y)<28)){this.emit('note','另一盤放遠一點，讓牠們有空間吃。');return false;}const bowl={id:++this.foodSerial,x,y,left:30,age:0,foodMouseRolled:true};this.foods.push(bowl);this.startFoodMouse(bowl);this.emit('note','香香的晚餐，等醒著的貓自己過來。');return true;}
 pet(distance,speed){const c=this.cats.find(c=>c.id===this.close);if(!c||this.careBlocked(c)||distance<1)return false;if(['bite-warning','pet-satisfied'].includes(c.state))return false;if(speed>430){this.rejectPet('覺得你摸得太快了','fast');return false;}c.petGlow=1.2;c.petTotal+=distance;c.petSession=(c.petSession||0)+distance;this.set(c,'pet-happy',1.2);const milestone=24/defs[c.id].pat;if(c.petTotal>=milestone){c.petTotal=0;this.emit('purr','呼嚕嚕…就是這裡。',c);if((c.petMoodRewards||0)<2){c.petMoodRewards=(c.petMoodRewards||0)+1;this.applyAction('PET_GENTLE_STROKE',c);this.recordEffectiveInteraction(c,'pet',c.petInteractionId??(c.petInteractionId=this.beginEffectiveAction(c)));}if(c.lastPaidPat===undefined||this.time-c.lastPaidPat>8){this.applyAction('PET_BELLS',c);c.lastPaidPat=this.time;}this.checkDailyFullStats(['mood','bond'],{bondInteraction:true});}if(((c.petMoodRewards||0)>=2&&c.petSession>=180)||c.petSession>=700){this.finishPet(c);return true;}return c.petTotal===0;}
 advanceTime(seconds,offline=false){if(!Number.isFinite(seconds)||seconds<=0)return;if(offline)seconds=Math.min(seconds,OFFLINE_RULES.maxSeconds);const cleanFloor=offline?Math.min(this.cleanliness,OFFLINE_RULES.floors.clean):0;const toiletSteps=[];for(const c of this.cats){const delayBefore=Math.max(0,c.toiletDelayRemaining||0);c.toiletDelayRemaining=Math.max(0,delayBefore-seconds);const b=c.timeBuckets||(c.timeBuckets=freshBuckets()),prefix=offline?'offline':'active',intervals=offline?{Hunger:3600,Mood:5400,Energy:7200}:{Hunger:240,Mood:300,Energy:300};for(const stat of ['Hunger','Mood','Energy']){if(stat==='Energy'&&(offline||c.sleeping))continue;const key=prefix+stat;b[key]=(b[key]||0)+seconds;const steps=Math.floor(b[key]/intervals[stat]);if(steps){b[key]-=steps*intervals[stat];this.passiveDelta(c,stat.toLowerCase(),-steps*(offline?2:1),offline?OFFLINE_RULES.floors[stat.toLowerCase()]:0);}}if(c.sleeping||offline){const seasonalBoost=this.seasonalBedStatus().active&&this.isCatOnOwnBed(c)?1.25:1;b.sleepEnergy=(b.sleepEnergy||0)+seconds*seasonalBoost;const steps=Math.floor(b.sleepEnergy/20);if(steps){b.sleepEnergy-=steps*20;const restored=this.passiveDelta(c,'energy',steps*2,0);if(!offline&&restored>0)this.checkDailyFullStats(['energy']);}}b.toilet=(b.toilet||0)+seconds;const needs=Math.floor(b.toilet/900);if(needs)b.toilet-=needs*900;toiletSteps.push({c,needs,blocked:delayBefore>seconds});if(!offline){b.naturalPoop=(b.naturalPoop||0)+seconds;while(b.naturalPoop>=300){b.naturalPoop-=300;if(c.poopQueue===0&&!c.queuedToilet&&this.random()<.08)c.toiletNeed=100;}}b.anger=(b.anger||0)+seconds;const angerSteps=Math.floor(b.anger/10);if(angerSteps){b.anger-=angerSteps*10;c.anger=clamp(c.anger-angerSteps);}}
 const waterBucket=this.cats[0].timeBuckets,waterKey=offline?'offlineWater':'activeWater',waterInterval=offline?10800:30;waterBucket[waterKey]=(waterBucket[waterKey]||0)+seconds;const waterSteps=Math.floor(waterBucket[waterKey]/waterInterval);if(waterSteps){waterBucket[waterKey]-=waterSteps*waterInterval;if(offline){this.passiveDelta(this,'water',-waterSteps,OFFLINE_RULES.floors.water);while(this.cleanliness<cleanFloor&&this.water<15)this.water++;}else this.applyStatDelta({target:'shared',stat:'water',requestedDelta:-waterSteps},{source:'WATER_LEVEL'});}let poopLimit=8;if(offline&&cleanFloor>0){poopLimit=this.poops;while(poopLimit<8&&this.cleanliness+getCleanlinessFromPoops(poopLimit+1)-getCleanlinessFromPoops(this.poops)>=cleanFloor)poopLimit++;}this.advancePoopTimers(seconds,offline,poopLimit);
 if(offline){const rounds=Math.max(0,...toiletSteps.map(v=>v.needs));for(let i=0;i<rounds;i++)for(const entry of toiletSteps)if(i<entry.needs){entry.c.toiletNeed=clamp(entry.c.toiletNeed+1);if(!entry.blocked&&entry.c.toiletNeed>=100&&this.poops<poopLimit){entry.c.toiletNeed-=100;this.poops++;}else if(this.poops>=poopLimit&&entry.c.toiletNeed>=100)entry.c.toiletNeed=100;}for(const entry of toiletSteps)if(!entry.blocked&&entry.c.toiletNeed>=100&&this.poops<poopLimit){entry.c.toiletNeed-=100;this.poops++;}}else for(const entry of toiletSteps)if(entry.needs)entry.c.toiletNeed=clamp(entry.c.toiletNeed+entry.needs);}
 update(dt,hour=new Date().getHours(),elapsedSeconds=dt){
 this.processFlowerTime();this.processHealth();this.updateAmbulance(dt);this.processBondTime();this.lastStatProcessedAt=Math.max(Date.now(),this.lastStatProcessedAt||0);const previous=this.cats.map(c=>({x:c.x,y:c.y}));
 this.updateFurnitureVisits();
 if(this.toy&&!this.wandActive)for(const c of this.cats)this.beginPlaySession(c,'PLAY_WAND');this.wandActive=!!this.toy;this.advanceTime(elapsedSeconds,false);this.ageFood(elapsedSeconds);this.time+=dt;this.outdoorNight=hour>=18||hour<6;
 this.fliesActive=this.poops>2&&this.time>=this.nextFliesAt;
 this.updateStorm(dt);if(this.rewardFood)this.suppressRewardEvents();else{this.updateVisitors(dt);this.updateCritter(dt);this.updateMosquito(dt);}
 this.updateGecko(dt);this.updateHidePlay(dt);
 if(this.rewardFood){this.meteor=null;this.firework=null;}
 else if(!this.outdoorNight||this.isGoodnightMode){this.meteor=null;this.firework=null;}
 else{
  if(this.meteor){this.meteor.age+=dt;if(this.meteor.age>=2.2)this.meteor=null;}
  else if(this.canSpawnExternalEvent('meteor')){this.nextMeteor=this.time+55+this.random()*75;if(this.random()<.55)this.meteor={age:0,x:36+this.random()*35,y:39+this.random()*18};}
  if(this.firework){this.firework.age+=dt;if(this.firework.age>=2.8)this.firework=null;}
  else if(this.canSpawnExternalEvent('firework')){this.nextFirework=this.time+180+this.random()*150;if(this.random()<.35)this.firework={age:0,x:37+this.random()*62,y:51+this.random()*30,color:Math.floor(this.random()*5)};}
 }
 if(!this.rewardFood&&(!this.storm||this.storm.curtainClosed&&!this.storm.releaseWhenHidden)){this.updateMischief();this.updateYarnPlay();if(!this.wolf)this.updateBird(dt);this.updateCuriosity();this.updateSocial(dt);this.assignMeals();}
 for(const c of this.cats){const d=defs[c.id];c.age+=dt;c.timer-=dt;c.petGlow=Math.max(0,c.petGlow-dt);if(this.updateCareCat(c,dt))continue;if(this.updateFurnitureCat(c,dt))continue;if(this.hidePlay?.id===c.id)continue;if(this.storm?.thunderStarted&&(!this.storm.curtainClosed||c.stormFleeing)){if(c.jump)this.updateJump(c,dt);else{this.stabilizeSurface(c);this.hideInCabinet(c,dt,'storm-hidden');}continue;}c.sleepiness=clamp(c.sleepiness+dt*(c.sleeping?-1.1:.04));this.stabilizeSurface(c);this.updateSeasonalBedUse(c,dt);this.updateSleepVisual(c);
 if(this.rewardFood&&(c.toiletCommitted||c.litterSpillPending||['toilet','litter-kick'].includes(c.state))&&this.toilet(c,dt))continue;
 if(this.rewardFood&&(c.goal==='water'||c.state==='drink')&&this.drink(c,dt))continue;
 if(this.rewardFood&&c.foodId&&(c.goal==='food'||c.state==='eat')&&this.feed(c,dt))continue;
 if(this.rewardFood){this.updateRewardCat(c,dt);continue;}
 if(!c.sleeping&&!this.social&&!this.close&&c.anger<10&&this.time>=(c.nextMeow??(c.id==='lumi'?12:20))){c.nextMeow=this.time+35+this.random()*45;this.emit('meow',null,c);}if(this.social)continue;
 if(c.state==='startled'){c.lift=Math.sin(Math.min(1,c.age/.7)*Math.PI)*18;if(c.timer<=0){c.lift=0;this.set(c,'land',.25);this.emit('land',null,c);}continue;}
 if(c.jump){this.updateJump(c,dt);continue;}
 if((c.toiletNeed>=100||c.litterSpillPending)&&!this.wolf&&this.toilet(c,dt))continue;
 if(this.visitorCat(c,dt))continue;
 if(c.state==='wake-stretch'){if(c.timer<=0)this.set(c,'sit',2);continue;}
 if(c.state==='scratch-tree'){if(c.timer<=0){c.goal=null;this.set(c,'sit',d.rest);}continue;}
 if(['curious-radio','curious-picture','curious-lamp'].includes(c.state)){if(c.timer<=0)this.set(c,'sit',d.rest);continue;}
 if(c.state==='land'){if(c.timer>0)continue;this.set(c,'sit',d.rest);if(c.pendingCall){c.pendingCall=false;c.resume=null;this.call(c.id);continue;}if(c.resume){const r=c.resume;c.resume=null;this.target(c,r.x,r.y,r.goal);continue;}}
 if(this.close===c.id){if(c.state==='pet-satisfied'&&c.timer<=0){this.close=null;this.target(c,c.id==='lumi'?104:202,245,'rest-play');continue;}if(c.state==='bite-warning'&&c.timer<=0){this.close=null;this.target(c,c.id==='lumi'?99:209,245,'retreat');continue;}if(c.state==='pet-happy'&&c.timer<=0)this.set(c,'sit');continue;}
 // Threats, jumps and urgent toilet finish first; the active wand owns both cats before sleep/food/idle.
 if(this.toy){c.yarnUntil=0;const offset=c.id==='lumi'?-6:6,beforeX=c.x,beforeY=c.y;this.chase(c,dt,{...this.toy,x:this.toy.x+offset});if(this.toy.movingUntil>=this.time&&(Math.hypot(c.x-beforeX,c.y-beforeY)>.03||c.state==='play'))this.advanceWandHunger(c,dt);continue;}
 if(c.goal==='toy'&&['walk','play'].includes(c.state)&&!this.toy&&!(c.yarnUntil>this.time)){c.goal=null;this.set(c,'sit',2);}
 if(c.sleeping){if(c.state==='annoyed'&&c.timer<=0)this.set(c,'sleep');if(!this.night&&c.energy>=8&&((c.napUntil&&this.time>=c.napUntil)||c.sleepiness<5)){c.sleeping=false;c.napUntil=0;c.interrupts=0;c.dream=null;this.set(c,this.visualRandom()<.6?'wake-stretch':'sit',.95);}continue;}
 if(c.state==='angry'){if(c.timer<=0)this.target(c,c.id==='lumi'?33:207,242,'retreat');continue;}
 if(c.state==='turn-look'){if(c.timer<=0)this.target(c,120,291,'close');continue;}
 if(c.state==='come-to-player'){this.move(c,dt,d.speed);continue;}
 if(c.goal==='rest-play'&&c.state==='walk'){this.move(c,dt,d.speed);continue;}
 if(c.goal==='retreat'&&c.state==='walk'){this.move(c,dt,d.speed*2.3);continue;}
 if(c.anger>30){if(c.state==='walk')this.move(c,dt,d.speed);else if(c.timer<=0)this.set(c,'annoyed',2);continue;}
 if(!this.toy&&c.yarnUntil>this.time&&c.energy>2&&!(c.playRestUntil>Date.now())){this.chase(c,dt,{x:this.yarn.x-10,y:this.yarn.y,level:0},'PLAY_YARN');continue;}
 if(this.toilet(c,dt))continue;if(this.feed(c,dt))continue;if(c.state==='eat'){this.set(c,'sit',2);c.goal=null;}if(this.geckoCat(c,dt))continue;
  if(this.isGoodnightMode&&['curious-sun','curious-hello','curious-stretch'].includes(c.goal)||c.goal==='curious-sun'&&(this.outdoorNight||this.messyObjects.curtain)){c.goal=null;this.set(c,'sit',2);}
  if(['curious-sun','curious-hello','curious-stretch'].includes(c.state)){if(c.timer<=0||this.isGoodnightMode||c.state==='curious-sun'&&(this.outdoorNight||this.messyObjects.curtain)){c.goal=null;this.set(c,'sit',2);}continue;}
 if(c.level===4){
 if(c.state==='window-paw'&&c.timer<=0&&this.bird?.phase==='perch'){this.frightenBird(c,false);continue;}
 if(this.bird?.phase==='perch'&&this.bird.pawQueued===c.id&&!this.bird.pawDone&&!this.toy){c.windowIntent='bird';if(c.x<84){c.facing=1;c.x=Math.min(92,c.x+defs[c.id].speed*dt*.65);if(c.state!=='watch-bird')this.set(c,'watch-bird',2);continue;}this.bird.pawQueued=null;this.bird.pawDone=true;c.facing=-1;this.set(c,'window-paw',1.8);continue;}
 if(this.isGoodnightMode){const wasSleeping=c.sleeping;c.sleeping=false;c.windowIntent=null;c.desiredLevel=0;if(wasSleeping)c.resume={x:c.id==='lumi'?112:192,y:217,goal:'bed'};if(!c.jump)this.jumpTo(c,0);continue;}
 if(this.bird?.phase==='perch'&&!this.toy&&(this.bird.watcher===c.id||this.bird.secondWatcher===c.id||!this.bird.watcher)){this.bird.watcher=c.id;c.windowIntent='bird';if(!['watch-bird','window-paw'].includes(c.state))this.set(c,'watch-bird',2);continue;}
 if(this.plane&&!this.toy&&(this.plane.watcher===c.id||!this.plane.watcher)){this.plane.watcher=c.id;c.windowIntent='plane';if(c.state!=='watch-plane')this.set(c,'watch-plane',2);continue;}
 if(c.windowIntent==='bird'&&this.bird?.phase==='perch'){if(!['watch-bird','window-paw'].includes(c.state))this.set(c,'watch-bird',2);continue;}
 if(c.windowIntent==='plane'&&this.plane){if(c.state!=='watch-plane')this.set(c,'watch-plane',2);continue;}
 if(c.state==='play'||c.state==='walk')this.set(c,'sit',2);
 if(c.timer<=0){if(!c.windowIntent&&c.energy<18&&c.sleepiness>35&&this.random()<.28)this.nap(c);else{c.windowIntent=null;c.desiredLevel=0;this.jumpTo(c,0);}}continue;
 }
 if(c.level){
 if(c.energy<6||c.sleepiness>80){this.target(c,c.id==='lumi'?112:192,217,'bed');continue;}
 const desired=c.desiredLevel||c.level;
 if(desired!==c.level&&desired>0){if(this.jumpTo(c,desired))continue;}
 if(c.state==='play')this.set(c,'sit',d.rest+4);
 if(c.timer<=0){if(c.state!=='lounge'&&this.random()<.55){this.set(c,'lounge',8+this.random()*8);}else if(this.random()<.35){this.nap(c);}else{c.desiredLevel=0;this.jumpTo(c,0);}}continue;
 }
 if((c.energy<6||c.sleepiness>80)&&c.goal!=='bed'){if(this.toy&&c.energy>6){}else{this.target(c,c.id==='lumi'?112:192,217,'bed');}}
 if(c.goal==='bed'&&c.state==='walk'){this.move(c,dt,d.speed);continue;}
 if(c.state==='play'||c.goal==='toy'){c.goal=null;this.set(c,'sit',2);}
 if(c.state==='watch-bird'||c.state==='window-paw'||c.goal==='bird'){
 if(!this.bird||this.bird.phase!=='perch'||this.toy){c.goal=null;this.set(c,'sit',2);}
 else{if(c.goal==='bird'){this.move(c,dt,d.speed*1.4);if(Math.hypot(c.x-c.tx,c.y-c.ty)<=1){c.facing=-1;this.set(c,'watch-bird');}}else if(c.state==='window-paw'&&c.timer<=0)this.set(c,'watch-bird',2);continue;}
 }
 if(this.drink(c,dt))continue;
 if(c.state==='walk'){this.move(c,dt,d.speed);continue;}
 if(c.state==='wander'){if(c.timer<=0)this.set(c,'walk');continue;}
 if(c.state==='lounge'){if(c.timer<=0){if(this.random()<.4)this.nap(c);else this.set(c,'sit',3);}continue;}
 if(c.timer<=0){if(c.energy>6&&!this.messyObjects.catTree&&!this.wolf&&!this.storm&&this.time>=this.nextScratch){this.nextScratch=this.time+180+this.visualRandom()*120;this.target(c,57,253,'scratch-tree');}else if(c.energy>6&&this.random()<.24&&this.available(1,c)){const choice=this.random();this.climb(c,choice<.08&&this.available(4,c)?4:choice<.25?3:choice<.62?1:2);}else if(this.random()<.18){this.target(c,95+this.random()*100,239+this.random()*47,'lounge');}else if(this.random()<.35){this.set(c,this.random()<.5?'sit':'idle',d.rest+this.random()*3);}else{this.set(c,'wander',.45);c.tx=30+this.random()*180;c.ty=228+this.random()*59;c.goal='wander';}}
 }
 this.updateFootprints(dt,previous);
 }
 updateFootprints(dt,previous){for(const foot of this.wetFootprints)foot.age+=dt;this.wetFootprints=this.wetFootprints.filter(foot=>foot.age<5);for(const [i,c] of this.cats.entries()){const before=previous[i],dx=c.x-before.x,dy=c.y-before.y,distance=Math.hypot(dx,dy),puddleX=this.fountain.x+22,puddleY=this.fountain.y+3,near=Math.min(Math.hypot(c.x-puddleX,c.y-puddleY),Math.hypot(before.x-puddleX,before.y-puddleY))<22;if(!this.messyObjects.water||c.sleeping||c.level||c.jump){c.wetPaws=false;continue;}if(near&&distance>.1){c.wetPaws=true;c.wetUntil=this.time+8;c.wetSteps=0;c.wetDistance=0;continue;}if(!c.wetPaws||this.time>c.wetUntil||distance<.1)continue;c.wetDistance=(c.wetDistance||0)+distance;if(c.wetDistance>=8){c.wetDistance-=8;c.wetSteps=(c.wetSteps||0)+1;const side=c.wetSteps%2?2:-2;this.wetFootprints.push({x:c.x-dx/distance*9-dy/distance*side,y:c.y-dy/distance*9+dx/distance*side,age:0});if(c.wetSteps>=5)c.wetPaws=false;}}}
 drink(c,dt){
 if(this.hidePlay?.spot==='fountain'&&this.hidePlay.id!==c.id){if(c.goal==='water'||c.state==='drink'){c.goal=null;this.set(c,'sit',2);}return false;}
 if(this.water<=0||this.toy||this.interacting&&!(this.rewardFood&&(c.goal==='water'||c.state==='drink'))){if(c.goal==='water'||c.state==='drink'){c.goal=null;this.set(c,'sit',2);}return false;}
 if(c.goal!=='water'&&c.state!=='drink'){
  if(this.time<(c.nextDrink??(c.id==='lumi'?25:45))||c.level||c.sleeping||c.energy<6||c.goal||!['idle','sit','wander'].includes(c.state)||this.cats.some(v=>v!==c&&(v.goal==='water'||v.state==='drink')))return false;
  c.goal='water';
 }
 const f=this.fountain,x=f.x+29,y=f.y+4;
 if(Math.hypot(c.x-x,c.y-y)>1){let tx=x,ty=y;if(c.y<278){tx=70;ty=282;}c.tx=tx;c.ty=ty;if(c.state!=='walk')this.set(c,'walk');this.move(c,dt,defs[c.id].speed);c.goal='water';return true;}
 c.facing=-1;if(c.state!=='drink'){this.set(c,'drink',6);c.goal='water';this.emit('drink',defs[c.id].name+' 正在舔水，咕嚕咕嚕。',c);}
 if(c.timer<=0){this.applyAction('CAT_DRINK','shared');c.nextDrink=this.time+45+this.random()*30;if(!this.messyObjects.water&&this.random()<.2)this.setMess('water');c.goal=null;this.target(c,75,282,'wander');}return true;
 }
 move(c,dt,speed){const dx=c.tx-c.x,dy=c.ty-c.y,dist=Math.hypot(dx,dy);if(dist>1){const step=Math.min(dist,speed*dt);c.x+=dx/dist*step;c.y+=dy/dist*step;if(Math.abs(dx)>1)c.facing=dx>0?1:-1;}if(dist<=Math.max(1,speed*dt)){c.x=c.tx;c.y=c.ty;const goal=c.goal;c.goal=null;if(goal==='close'){this.close=c.id;c.petSession=0;c.petInteractionId=this.beginEffectiveAction(c);c.petMoodRewards=0;c.petTotal=0;this.selected=c.id;this.set(c,'sit');this.emit('note','用手指慢慢滑過額頭和身體。',c);}else if(goal==='rest-play'){this.set(c,'lounge',10);}else if(goal==='lounge'){this.set(c,'lounge',8+this.random()*8);}else if(goal==='bed'){c.napUntil=0;c.sleeping=true;c.interrupts=0;this.set(c,'sleep');this.startSleepVisual(c);}else if(goal==='climb'){const entry=c.climbEntryLevel||1;delete c.climbEntryLevel;if(!this.jumpTo(c,entry))this.set(c,'sit',2);}else if(goal==='mischief-plant'){this.maybeKnockByCat(c,'plant',.5);this.set(c,'sit',2);}else if(goal==='scratch-tree'){c.facing=-1;this.set(c,'scratch-tree',3.4);this.emit('scratch',null,c);}else if(['curious-sun','curious-hello','curious-stretch'].includes(goal)){this.set(c,goal,goal==='curious-sun'?14:goal==='curious-stretch'?2.2:3.2);if(goal==='curious-hello')this.emit('meow',`${defs[c.id].name} 翹著尾巴走近你：陪我坐一下，好嗎？`,c);else if(goal==='curious-sun')this.emit('note',`${defs[c.id].name} 找到窗邊暖暖的位置，瞇起眼睛休息。`,c);}
else if(['curious-radio','curious-picture','curious-lamp'].includes(goal)){c.facing=1;this.set(c,goal,3.2);}else if(goal==='food')this.set(c,'eat');else this.set(c,'sit',defs[c.id].rest);}}
 hitFlies(x,y){if(!this.fliesActive||Math.hypot(x-this.litter.x,y-(this.litter.y-18))>20)return false;this.fliesActive=false;this.nextFliesAt=this.time+60;this.emit('critter-hit','蒼蠅飛走了。60 秒後，砂盆還有 3 坨以上才會再出現。蒼蠅本身不扣潔淨。');return true;}
 beginLitterCleaning(){if(this.interacting||this.cats.some(c=>['toilet','litter-kick'].includes(c.state))){this.emit('note','等牠上完廁所再清喔。');return null;}if(!this.poops){this.emit('note','貓砂盆目前很乾淨。');return null;}return {initial:this.poops,required:this.poops,progress:0};}
 scoopLitter(session){if(!session||session.progress>=session.required||this.poops<=0)return false;const beforeClean=this.cleanliness,beforeScore=this.careScore();session.progress++;this.poops--;const cleanDelta=this.cleanliness-beforeClean;this.emitStatFeedback([{id:'shared',stat:'cleanliness',delta:cleanDelta}],beforeScore,this.careScore(),'PLAYER_SCOOP_LITTER');this.emit('scoop',`鏟掉一坨，剩下 ${this.poops} 坨。`);for(const c of this.cats)if(c.state==='litter-wait'){c.goal=null;c.toiletCommitted=false;this.set(c,'sit',0);}if(!this.poops)this.emit('note','沙沙沙…貓砂盆乾淨了 ♥');this.checkDailyFullStats(['clean']);return true;}
 finishPendingLitterSpill(c,reason='animation complete'){if(!c)return false;c.toiletCommitted=false;if(!c.litterSpillPending)return false;if(reason!=='animation complete')this.traceLitter('cancelled by: '+reason);c.litterSpillPending=false;c.goal=null;if(!this.messyObjects.litter&&this.setMess('litter')){this.litterVisibleLogged=false;this.traceLitter('messCreated');this.traceLitter(`messPosition = ${this.litter.x-43},${this.litter.y+3}`);}return true;}
 toilet(c,dt){if(c.litterSpillPending){c.sleeping=false;c.toiletCommitted=true;if(c.state!=='litter-kick')this.set(c,'litter-kick',1.15);if(c.timer<=0){this.finishPendingLitterSpill(c);c.toiletCommitted=false;this.target(c,this.litter.x-36,266,'wander');}return true;}if(c.toiletNeed<100){c.toiletCommitted=false;return false;}if((c.toiletDelayRemaining||0)>0&&!c.mealToiletWasUrgent)return false;if(c.mealCareStart!=null&&!c.mealToiletWasUrgent)return false;if(this.interacting&&!(this.rewardFood&&c.toiletCommitted))return false;if(c.sleeping){c.sleeping=false;c.napUntil=0;this.set(c,'sit',0);}c.toiletCommitted=true;if(this.poops>=8){const x=this.litter.x+(c.id==='lumi'?-26:-8),y=this.litter.y-18;if(Math.hypot(c.x-x,c.y-y)>2){this.setRunningVisitor(c,x,y,dt,defs[c.id].speed);c.goal='litter-wait';}else if(c.state!=='litter-wait')this.set(c,'litter-wait');return true;}if(c.level){this.target(c,this.litter.x,this.litter.y,'toilet');return true;}if(this.cats.some(v=>v!==c&&['toilet','litter-kick'].includes(v.state)))return true;if(Math.hypot(c.x-this.litter.x,c.y-this.litter.y)>2){this.setRunningVisitor(c,this.litter.x,this.litter.y,dt,defs[c.id].speed);return true;}if(c.state!=='toilet'){this.set(c,'toilet',3);this.emit('note',defs[c.id].name+' 想上廁所，跑去貓砂盆。');}if(c.timer<=0){c.toiletNeed=clamp(c.toiletNeed-100);c.toiletCommitted=false;this.poops=Math.min(8,this.poops+1);if(this.litterDebug)console.log('[TOILET] completed');const spillRoll=this.random(),spills=spillRoll<this.litterSpillChance&&!this.messyObjects.litter;this.traceLitter('roll = '+spillRoll.toFixed(4));this.traceLitter('spillTriggered = '+spills);if(c.queuedToilet){c.queuedToilet=false;c.poopQueue=Math.max(0,c.poopQueue-1);if(c.poopQueue>0)this.schedulePoop(c);}if(spills){c.litterSpillPending=true;c.litterParticlesLogged=false;this.set(c,'litter-kick',1.15);this.traceLitter('animationStarted');this.emit('note',defs[c.id].name+' 埋砂時多撥了幾下…');}else this.target(c,this.litter.x-36,266,'wander');}return true;}
 snapshot(){const cats={};for(const c of this.cats){cats[c.id]={lastEffectiveInteractionAt:c.lastEffectiveInteractionAt,bondLastProcessedAt:c.bondLastProcessedAt,bondDecayApplied:c.bondDecayApplied,effectiveInteractionSerial:c.effectiveInteractionSerial||0,effectiveInteractionIds:{...c.effectiveInteractionIds},mealInteractionId:c.mealInteractionId,playInteractionId:c.playInteractionId,litterSpillPending:!!c.litterSpillPending,toiletNeed:Math.round(c.toiletNeed),poopQueue:Math.max(0,Math.floor(c.poopQueue||0)),poopTimer:Math.max(0,c.poopTimer||0),queuedToilet:!!c.queuedToilet,timeBuckets:{...c.timeBuckets},sleeping:c.sleeping,interrupts:c.interrupts,petBlockedUntil:c.petBlockedUntil||0,companionDay:c.companionDay||'',playPhase:c.playPhase||null,playRestUntil:c.playRestUntil||0,playEffectiveSeconds:c.playEffectiveSeconds||0,playWarmup:c.playWarmup||0,playTiredSeconds:c.playTiredSeconds||0,playEnergyAwards:c.playEnergyAwards||0,playMoodAwarded:!!c.playMoodAwarded,playActionId:c.playActionId||null,wandHungerSeconds:Math.max(0,c.wandHungerSeconds||0),mealHungerGain:c.mealHungerGain||0,mealCareStart:Number.isFinite(c.mealCareStart)?Math.round(c.mealCareStart):null,mealToiletWasUrgent:!!c.mealToiletWasUrgent,toiletDelayRemaining:Math.round(c.toiletDelayRemaining||0),foodAccumulator:c.foodAccumulator||0,toiletFoodAccumulator:c.toiletFoodAccumulator||0};for(const key of formalStats)cats[c.id][key]=Math.round(c[key]);cats[c.id].sleepiness=c.sleepiness;cats[c.id].anger=Math.round(c.anger);}return {version:8,stowed:{...this.stowed},pendingTreat:this.pendingTreat,collection:{...this.collection},dailyChoices:{...this.dailyChoices,answers:[...(this.dailyChoices.answers||[])]},careHistory:{...this.careHistory},flowerCare:{...this.flowerCare,waterings:[...this.flowerCare.waterings]},health:{clock:this.healthClock,lastIllnessAt:this.lastIllnessAt,lastPatient:this.lastPatient,cats:Object.fromEntries(this.cats.map(c=>[c.id,{...c.health,hospital:c.health.hospital?{...c.health.hospital}:null}]))},lastStatProcessedAt:this.lastStatProcessedAt||0,activeWaterInterval:30,poops:this.poops,paintingIndex:this.paintingIndex,messyObjects:{...this.messyObjects},lastChaosEvaluationAt:this.lastChaosEvaluationAt,plantKnocked:this.plantKnocked,lampKnocked:this.lampKnocked,lastThreat:this.lastThreat,water:Math.round(this.water),savedAt:Date.now(),foods:this.foods.map(b=>({...b})),isGoodnightMode:this.isGoodnightMode,manualNight:this.isGoodnightMode,nightRewardDay:this.nightRewardDay||'',lightsOffAt:this.lightsOffAt||0,selected:this.selected,bells:this.bells,dailyBellRewards:{...this.dailyBellRewards,fullStats:{...this.dailyBellRewards.fullStats}},seasonalBed:{...this.seasonalBed},seasonalBedDaily:{...this.seasonalBedDaily},cats};}
}
root.CatRoom={HAMMOCK_X,newYearWindow,festivalAt,FLOWER_RULES,HEALTH_RULES,OFFLINE_RULES,bondDecaySteps,World,defs,clamp,platforms,APP_VERSION,ACTIONS,LITTER_SPILL_CHANCE,REWARD_FOODS,paintingNames,PAINTING_PRICE,SEASONAL_BED_RENT,SEASONAL_BED_PERMANENT,SEASONAL_BED_DURATION,COLLECTIONS,CARE_STEPS,seasonalBedTypeAt,getCleanlinessFromPoops,THREAT_EFFECTS,windowApproachPoint,windowJumpPoint,windowPerchLeft,windowPerchRight};if(typeof module!=='undefined')module.exports=root.CatRoom;
})(typeof window==='undefined'?globalThis:window);














