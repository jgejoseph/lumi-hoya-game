/* Local history and event scheduling for the two cats and the window. */
(function(root){
'use strict';

const CAT_IDS=['lumi','hoya'];
const NAMES={lumi:'Lumi',hoya:'Hoya'};
const DAY=86400000;
const MOOD_LINES={
 lumi:{
  hungry:['已經看得見碗底了。加餐好不好？','你剛剛是不是說了開飯？','空碗如果會回音，一定在說「加餐」。','那個聞起來很好吃的是我的嗎？','我不急。只是很想知道下一餐是什麼。'],
  low:['玩具不動，我也不想動。','你過來一點，我今天懶得走。','我需要一個摸摸。現在就要。','窗外沒動靜，我們自己找點事做吧。','如果你想發呆，我可以陪你。'],
  close:['最暖的位置可以借你。只借一點點。','你摸頭的力道剛好。再一下。','你一來我就認得腳步聲！','今天最舒服的時候，是你在這裡。','你身邊還有位子給我嗎？'],
  bright:['地毯上的影子好長！我跳得過去嗎？','要玩嗎？這次我想當第一個。','陽光曬到我的耳朵了，好暖。','猜猜我比較喜歡逗貓棒，還是你陪我玩？','地毯的顏色，跟我的前腳配不配？'],
  neutral:['我只想問一下。今天碗裡有什麼？','你來了！今天有什麼好玩的？','地毯這一角很適合翻身。','有事叫我，沒事也可以叫我。','我只打算躺一下下。大概。']
 },
 hoya:{
  hungry:['碗要放正一點，我才吃。','有新鮮的嗎？我等等再聞。','先不急。餓了我會自己靠近。','留一小口就好。不要堆得太高。','食物可以等，碗邊先擦一下。'],
  low:['我想坐在安靜的一邊。','不用逗我。坐在這裡就好。','今天窗簾的影子比平常長。','讓我自己理一理毛，等一下就好。','我現在只想聽一點風聲。'],
  close:['你回來了啊。這裡還有位置。','可以坐近一點。就一點。','你在看我嗎？可以。就一會。','今天也可以借我靠一下。','你知道什麼時候該停手，這樣很好。'],
  clean:['這塊毯子的皺褶需要處理。','這邊很乾淨，先把鞋子留在門外。','有一小粒砂。我看見了。','這個角落剛剛好，請保持。','容易沾灰的角落，留給我自己挑。'],
  neutral:['窗邊如果風大，我比較喜歡屋裡。','嗯，我一直都在這裡。','我有沒有在等你？你慢慢猜。','曬過的毯子，聞起來像午後。','再安靜坐一下吧。慢慢來。']
 }
};
const TOUCH={
 head:[
  {pose:'smile',lines:['Lumi 轉過臉來，頭頂冒出一顆小愛心。','Hoya 轉過臉來。這個力道剛剛好。']},
  {pose:'nuzzle',lines:['Lumi 偏過臉蹭了蹭。','Hoya 輕輕偏過臉蹭了蹭。']},
  {pose:'leave',lines:['Lumi 摸夠了，下次再繼續吧。','Hoya 的額頭想休息一下。']}
 ],
 belly:[
  {pose:['roll','dodge'],lines:['Lumi 噗通一下，把整個肚皮翻給你。','Hoya 往旁邊躲了一下。']},
  {pose:['roll','tuck'],lines:['Lumi 又把肚皮翻了出來。','Hoya 把身子縮了起來。']},
  {pose:'leave',lines:['肚皮時間到這裡。讓 Lumi 休息一下吧。','Hoya 的肚皮要留給自己。']}
 ],
 ear:[
  {pose:'ear',lines:['Lumi 的耳朵彈了一下。','Hoya 的耳朵輕輕抖了抖。']},
  {pose:'ear-double',lines:['Lumi 的耳朵又抖了抖。','Hoya 的耳朵又動了動。']},
  {pose:'leave',lines:['耳朵摸夠了，給 Lumi 一點空間吧。','Hoya 想安靜一下。']}
 ],
 tail:[
  {pose:'tail',lines:['Lumi 輕輕搖了一下尾巴。','Hoya 的尾巴晃了一下。']},
  {pose:'tail-swish',lines:['Lumi 又甩了甩尾巴。','Hoya 又輕甩了一下尾巴。']},
  {pose:'leave',lines:['尾巴玩夠了。下次摸摸 Lumi 的頭吧。','Hoya 的尾巴今天不開放。']}
 ]
};
const PAIRS=[
 {id:'cushion',title:'搶睡墊',start:'新版兩貓互動 · 搶睡墊。Lumi 和 Hoya 同時看中了暖角。',automatic:'兩隻貓都可以歇一會。暖角暫時留給睡墊。',lumi:'你陪著 Lumi。這塊睡墊今天格外搶手。',hoya:'你陪著 Hoya。暖角也有牠的一份。',stats:[1,-1]},
 {id:'sun',title:'一起曬太陽',start:'新版兩貓互動 · 一起曬太陽。兩隻貓都在窗下的暖光裡。',automatic:'同一塊陽光，剛好夠兩隻貓一起分享。',lumi:'你陪 Lumi 曬了一會太陽，午後也慢了下來。',hoya:'你替 Hoya 留了個位置。窗邊很暖，也很安靜。',stats:[1,1]},
 {id:'chase',title:'追逐',start:'新版兩貓互動 · 追逐。這場追逐不弄亂房間。舊引擎社交的追逐可能弄亂房間。',automatic:'這場追逐結束了。地毯又安靜下來。',lumi:'你替 Lumi 加油。地毯成了牠的臨時跑道。',hoya:'你陪著 Hoya。今天的追逐到這裡就好。',stats:[1,-1]},
 {id:'sleep',title:'一起睡',start:'新版兩貓互動 · 一起睡。兩隻貓在地毯上窩成兩小團。',automatic:'一起休息的這一刻，房間很安靜。',lumi:'你陪著 Lumi。這一角剛好適合小睡。',hoya:'你安靜地陪著 Hoya，留一點時間給這場午睡。',stats:[1,1]}
];
const LITTLE_EVENTS=[
 ['bird','窗外小鳥','窗邊來了小客人。',['陪 Lumi 看鳥','你多看了小鳥一會。'],['拉開窗簾','窗邊多了一點光。']],
 ['parcel','快遞來了','門邊有個綁繩的小包裹。',['拆包裹','薄毯剛好暖了午後。'],['留紙繩','紙繩成了小禮物。']],
 ['rain','第一滴雨','窗上落下第一滴雨。',['聽雨','雨聲陪著午後。'],['留半扇窗','半扇窗留給雨。']],
 ['vase','花瓶晃了一下','花瓶擱得太靠邊。',['扶穩花瓶','花和瓶都好好的。'],['喚 Lumi 過來','花瓶旁多了一點空間。']],
 ['sock','地毯邊的襪子','地毯邊有隻落單的襪子。',['收下襪子','只差另一隻襪子了。'],['折成小墊','落單襪子成了小墊。']],
 ['box','房間裡的紙箱','角落剛好放得下一個紙箱。',['敲敲紙箱','紙箱裡安安靜靜。'],['蓋子留縫','紙箱多了個小角落。']],
 ['leaf','窗邊的乾葉','窗沿有一片乾葉。',['放在桌上','桌上多了一點秋色。'],['放回窗邊','乾葉在窗邊等風。']],
 ['shadow','牆上的影子','陽光把椅子的影子拉長。',['比一隻鳥','牆上多了一隻影子鳥。'],['等影子移開','影子跟著午後移開。']],
 ['ribbon','一截緞帶','櫃邊有一截褪色緞帶。',['拿緞帶逗貓','緞帶成了午後玩具。'],['折好收起','緞帶剛好收進櫃子。']],
 ['paws','兩個小腳印','窗沿有兩個淡粉腳印。',['沿腳印找','誰來過仍是小祕密。'],['擦窗台','窗台回到原來的顏色。']],
 ['moth','夜裡的小飛蛾','燈罩旁有一點小動靜。',['想像燈暗些','小飛蛾快看不清了。'],['陪 Hoya 看','這個角落安靜了一會。']],
 ['blanket','毯子小山','薄毯鼓成一座小山。',['掀開一角','毯下像個小山洞。'],['壓平邊角','毯邊平了，小山還在。']],
 ['sunspot','一小塊日光','午後的光剛好留出一角。',['留給 Lumi','暖位留給 Lumi。'],['留給 Hoya','Hoya 有一角日光。']],
 ['paper','腳邊的紙球','腳邊有個皺皺的小紙球。',['把它滾回去','小紙球換了個角落。'],['收起紙球','地毯空出了一點。']],
 ['cushion','睡墊翻面','睡墊翹起了一角。',['鋪平睡墊','鋪平後還是暖暖的。'],['翻到另一面','睡墊換了一種顏色。']],
 ['thread','一小團毛線','椅旁有一根落單的線頭。',['拿線頭逗貓','線頭成了臨時玩具。'],['捲好毛線','線頭回到毛線球。']],
 ['bellwind','窗外的鈴聲','遠處傳來細細的鈴響。',['看看遠處','鈴聲輕得找不到來處。'],['等下一聲','房間又安靜下來。']],
 ['birdfeather','窗縫的羽毛','窗框裡落了一根小羽毛。',['吹吹羽毛','小羽毛輕得像個祕密。'],['放上窗台','羽毛留在窗台角落。']],
 ['curtain','窗簾邊的風','風吹鼓了窗簾一角。',['看看簾後','簾後像個小山洞。'],['掛穩窗簾','窗邊多了一點安靜。']],
 ['moon','地上的月亮','月光被切成方方一小塊。',['留給 Lumi','地毯一角留給 Lumi。'],['坐著看月光','那點月光就當作晚安。']]
];
const VISITORS=[
 {id:'mikan',name:'蜜柑',kind:'橘貓',nature:'喜歡輕聲打招呼',color:'#cf9a5f',dark:'#ac754a',reply:'蜜柑已收錄。',likesGreeting:true},
 {id:'ink',name:'墨墨',kind:'黑貓',nature:'喜歡安靜看著牠',color:'#555260',dark:'#3c3943',reply:'墨墨已收錄。',likesGreeting:false},
 {id:'patch',name:'小斑',kind:'三花',nature:'喜歡輕聲打招呼',color:'#e6c590',dark:'#976e56',reply:'小斑已收錄。',likesGreeting:true},
 {id:'snow',name:'小雪',kind:'白貓',nature:'喜歡安靜看著牠',color:'#f4eee0',dark:'#beb1aa',reply:'小雪已收錄。',likesGreeting:false},
 {id:'mist',name:'灰灰',kind:'灰虎斑',nature:'喜歡輕聲打招呼',color:'#9ba29b',dark:'#646e6a',reply:'灰灰已收錄。',likesGreeting:true}
];
const LETTERS=[
 ['lumi','毛線球找到了。'],
 ['hoya','今天換到窗邊睡。'],
 ['lumi','跟尾巴玩，我贏了。'],
 ['hoya','毯子留了乾淨一角。'],
 ['lumi','差一點追到飛葉！'],
 ['hoya','窗框響了，原來是風。'],
 ['lumi','我躺到陽光溜走。'],
 ['hoya','和 Lumi 背靠背歇會。']
];
const dateKey=date=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
const dayIndex=date=>Math.floor(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/DAY);
const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
const pick=(array,random)=>array[Math.min(array.length-1,Math.floor(random()*array.length))];
function shuffled(values,random){
 const list=[...values];
 for(let i=list.length-1;i>0;i--){
  const j=Math.min(i,Math.floor(random()*(i+1)));
  [list[i],list[j]]=[list[j],list[i]];
 }
 return list;
}
function seeded(seed){
 return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
function validDateKey(key){return typeof key==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(key);}
function modelState(saved,random){
 const previous=saved&&typeof saved==='object'?saved:{};
 const history={};
 for(const [date,day] of Object.entries(previous.history||{}).filter(([date])=>validDateKey(date)).sort().slice(-5)){
  if(!day||typeof day!=='object')continue;
  const meals={};
  for(const id of CAT_IDS)if(typeof day.meals?.[id]==='string')meals[id]=day.meals[id].slice(0,30);
  history[date]={companion:CAT_IDS.includes(day.companion)?day.companion:null,meals,
   recalled:Object.fromEntries(CAT_IDS.map(id=>[id,Array.isArray(day.recalled?.[id])?day.recalled[id].filter(type=>['companion','meal'].includes(type)):[]])),
   choices:Object.fromEntries(Object.entries(day.choices||{}).filter(([id,choice])=>LITTLE_EVENTS.some(e=>e[0]===id)&&[0,1].includes(choice)))};
 }
 return {
  seed:Number.isInteger(previous.seed)?previous.seed>>>0:Math.floor(random()*4294967296),
  history,
  lines:Object.fromEntries(CAT_IDS.map(id=>[id,(Array.isArray(previous.lines?.[id])?previous.lines[id]:[]).filter(line=>typeof line==='string').slice(-15)])),
  pairs:(Array.isArray(previous.pairs)?previous.pairs:[]).filter(id=>PAIRS.some(p=>p.id===id)).slice(-4),
  visitors:Object.fromEntries(VISITORS.map(({id})=>{
   const record=previous.visitors?.[id];
   return [id,{visits:Number.isInteger(record?.visits)?Math.max(0,record.visits):0,firstDate:validDateKey(record?.firstDate)?record.firstDate:null,collected:record?.collected===true}];
  })),
  letters:(Array.isArray(previous.letters)?previous.letters:[]).filter(entry=>entry&&Number.isInteger(entry.index)&&LETTERS[entry.index]&&validDateKey(entry.date)).slice(-12),
  lastAway:Number.isFinite(previous.lastAway)?previous.lastAway:0,
  lastGoodnight:validDateKey(previous.lastGoodnight)?previous.lastGoodnight:null,
  lastMorning:validDateKey(previous.lastMorning)?previous.lastMorning:null
 };
}
class Life {
 constructor(saved,{random=Math.random,now=()=>new Date()}={}){
  this.random=random;this.now=now;
  this.data=modelState(saved,random);
  this.bubbles={};
  this.cues={};
  this.taps={};
  this.nextBubble=Object.fromEntries(CAT_IDS.map(id=>[id,30+random()*22]));
  this.nextPair=180;
  this.nextVisit=64+random()*30;
  this.nextDrowsy=0;
  this.lastVisitor=null;
 }
 today(date=this.now()){
  const key=dateKey(date);
  const day=this.data.history[key]??={companion:null,meals:{},recalled:{lumi:[],hoya:[]},choices:{}};
  const keys=Object.keys(this.data.history).sort();
  for(const date of keys.slice(0,-5))delete this.data.history[date];
  return day;
 }
 rememberCat(id){if(CAT_IDS.includes(id))this.today().companion=id;}
 rememberMeal(id,name){if(CAT_IDS.includes(id)&&name)this.today().meals[id]=name;}
 memory(id,date=this.now()){
  const before=new Date(date);before.setDate(before.getDate()-1);
  const yesterday=this.data.history[dateKey(before)];
  if(!yesterday)return null;
  const recalled=this.today(date).recalled[id],other=id==='lumi'?'Hoya':'Lumi';
  if(yesterday.companion&&!recalled.includes('companion')){
   const text=yesterday.companion===id
    ?(id==='lumi'?'昨天你選了我！今天也有我的份嗎？':'昨天你選了我，我還記得。')
    :(id==='lumi'?'昨天你選了 '+other+'，今天分一點時間給我吧！':'昨天你選了 '+other+'。今天……可以坐過來一點。');
   recalled.push('companion');return text;
  }
  // Both cats can mention a meal recorded in the room.
  const otherId=id==='lumi'?'hoya':'lumi',meal=yesterday.meals[id]||yesterday.meals[otherId];
  if(meal&&!recalled.includes('meal')){
   recalled.push('meal');
   if(yesterday.meals[id])return id==='lumi'?'昨天的'+meal+'好香。今天還有嗎？':'昨天那份'+meal+'，我還記得味道。';
   return id==='lumi'?'昨天的'+meal+'，今天可以分我一口嗎？':'昨天 '+other+' 吃的是'+meal+'。我記得。';
  }
  return null;
 }
 mood(cat,cleanliness){
  const lines=MOOD_LINES[cat.id],history=this.data.lines[cat.id];
  const group=cat.hunger<7?'hungry':cat.mood<8?'low':cat.bond>=6?'close':
   cat.id==='hoya'&&cleanliness<22?'clean':cat.id==='lumi'&&cat.mood>=13?'bright':'neutral';
  const preferred=lines[group].filter(text=>!history.includes(text));
  const neutral=lines.neutral.filter(text=>!history.includes(text));
  const unused=Object.values(lines).flat().filter(text=>!history.includes(text));
  const text=pick(preferred.length?preferred:neutral.length?neutral:unused.length?unused:lines[group],this.random);
  history.push(text);
  if(history.length>15)history.shift();
  return text;
 }
 bubblesAt(time,cats,cleanliness){
  for(const cat of cats){
   if(this.bubbles[cat.id]?.until<=time)delete this.bubbles[cat.id];
   if(time<this.nextBubble[cat.id]||cat.health?.hospital||cat.health?.sick)continue;
   const text=this.memory(cat.id)||this.mood(cat,cleanliness);
   this.bubbles[cat.id]={text,until:time+15};
   this.nextBubble[cat.id]=time+30+this.random()*60;
  }
 }
 touch(id,part,time){
  const effects=TOUCH[part];
  if(!effects||!CAT_IDS.includes(id))return null;
  const previous=this.taps[id];
  const count=previous?.part===part&&time-previous.at<9?Math.min(3,previous.count+1):1;
  this.taps[id]={part,count,at:time};
  this.rememberCat(id);
  const {pose,lines}=effects[count-1],index=CAT_IDS.indexOf(id);
  return {pose:Array.isArray(pose)?pose[index]:pose,text:lines[index],count,depart:part==='tail'||count===3};
 }
 startPair(time){
  const candidates=PAIRS.filter(pair=>!this.data.pairs.includes(pair.id));
  const pool=candidates.length?candidates:PAIRS.filter(pair=>pair.id!==this.data.pairs.at(-1));
  const item=pick(pool,this.random);
  this.data.pairs=candidates.length?[...this.data.pairs,item.id]:[item.id];
  this.pair={item,started:time,until:time+14};
  this.nextPair=time+180;
  return this.pair;
 }
 finishPair(id){
  if(!this.pair)return null;
  const {item}=this.pair;
  this.pair=null;
  const joined=CAT_IDS.includes(id),stats=joined?[1,1]:item.stats;
  if(joined)this.rememberCat(id);
  return {text:joined?item[id]:item.automatic,stats,id};
 }
 littleEvents(date=this.now()){
  const deck=shuffled(LITTLE_EVENTS,seeded(this.data.seed));
  const ordinal=dayIndex(date),len=deck.length,num=2+Math.floor(seeded(this.data.seed^Math.imul(ordinal,0x9e3779b1))()*2);
  const offset=((ordinal*3)%len+len)%len;
  return Array.from({length:num},(_,i)=>deck[(offset+i)%len]);
 }
 answerLittle(id,choice){
  const day=this.today(),event=this.littleEvents().find(event=>event[0]===id);
  if(!event||own(day.choices,id)||![0,1].includes(choice))return null;
  day.choices[id]=choice;
  return event[3+choice][1];
 }
 arrive(time){
  const uncollected=VISITORS.filter(v=>!this.data.visitors[v.id].collected&&v.id!==this.lastVisitor);
  const item=pick(uncollected.length?uncollected:VISITORS.filter(v=>v.id!==this.lastVisitor),this.random);
  const entry=this.data.visitors[item.id];
  entry.visits++;entry.firstDate??=dateKey(this.now());
  this.lastVisitor=item.id;
  this.visitor={item,until:time+28};
  this.nextVisit=time+85+this.random()*70;
  return item;
 }
 answerVisitor(greet){
  if(!this.visitor)return null;
  const {item}=this.visitor;
  this.visitor=null;
  const success=greet===item.likesGreeting;
  if(success)this.data.visitors[item.id].collected=true;
  const full=success&&VISITORS.every(v=>this.data.visitors[v.id].collected);
  return success?(item.reply+(full?' 圖鑑集齊了！':'')):
   item.name+'未收錄，下次再試。';
 }
 offline(since,date=this.now()){
  if(!Number.isFinite(since)||since<=this.data.lastAway||date.getTime()-since<2*60*60*1000)return false;
  const last=this.data.letters.at(-1)?.index;
  const index=pick(LETTERS.map((_,i)=>i).filter(i=>i!==last),this.random);
  this.data.lastAway=since;
  this.data.letters.push({date:dateKey(date),index,unread:true});
  this.data.letters=this.data.letters.slice(-12);
  return true;
 }
}
const api={Life,CAT_IDS,NAMES,LETTERS,VISITORS,TOUCH,dateKey};
root.RoomLife=api;
if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
