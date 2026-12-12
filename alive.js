/* Local history and event scheduling for the two cats and the window. */
(function(root){
'use strict';

const CAT_IDS=['lumi','hoya'];
const NAMES={lumi:'Lumi',hoya:'Hoya'};
const DAY=86400000;
const MOOD_LINES={
 lumi:{
  hungry:['碗底露出來了。我檢查過三次。','你剛剛是不是說了開飯？','空碗會回音耶。喵——','那個聞起來很好吃的是我的嗎？','我不急。只是先坐在碗旁邊。'],
  low:['玩具不動，我也不想動。','你過來一點，我今天懶得走。','我需要一個摸摸。現在就要。','窗外沒動靜，我們自己找點事做吧。','如果你想發呆，我可以陪你。'],
  close:['我把最暖的位置讓給你。只讓一點點。','你摸頭的力道剛好。再一下。','你一來我就認得腳步聲！','今天的呼嚕聲是留給你的。','你坐好，我要靠過去了。'],
  bright:['我剛才跳得比影子還高！','要玩嗎？我先跑喔！','陽光曬到我的耳朵了，好暖。','我的尾巴比逗貓棒更會動。','嘿，看我把前腳藏起來。'],
  neutral:['我沒有偷看碗。剛好路過。','你來了！今天有什麼好玩的？','地毯這一角很適合翻身。','有事叫我，沒事也可以叫我。','我只打算躺一下下。大概。']
 },
 hoya:{
  hungry:['碗要放正一點，我才吃。','有新鮮的嗎？我等等再聞。','先不急。餓了我會自己靠近。','留一小口就好。不要堆得太高。','食物可以等，碗邊先擦一下。'],
  low:['我想坐在安靜的一邊。','不用逗我。坐在這裡就好。','今天窗簾的影子比平常長。','讓我自己理一理毛，等一下就好。','我現在只想聽一點風聲。'],
  close:['你回來了啊。位置我有留。','可以坐近一點。就一點。','我有眨眼，你看到了吧。','今天也可以借我靠一下。','你知道什麼時候該停手，這樣很好。'],
  clean:['這塊毯子的皺褶需要處理。','我剛洗過腳，先別踩這邊。','有一小粒砂。我看見了。','這個角落剛剛好，請保持。','尾巴碰到灰了，我要再理一次。'],
  neutral:['窗邊風有點大，我換了個位置。','嗯，我一直都在這裡。','我沒在等你。只是剛好面向門。','曬過的毯子，聞起來像午後。','再安靜坐一下吧。慢慢來。']
 }
};
const TOUCH={
 head:[
  {pose:'smile',lines:['Lumi 把額頭往你手心頂。','Hoya 微微低頭，長長地眨了一次眼。']},
  {pose:'nuzzle',lines:['Lumi 用臉頰把你的手推回來。','Hoya 歪了歪頭，把耳朵讓開一點。']},
  {pose:'leave',lines:['Lumi 滿足了，跑去找下一個好位置。','Hoya 縮回額頭，才不要摸那麼多下。']}
 ],
 belly:[
  {pose:['roll','dodge'],lines:['Lumi 噗通一下，把整個肚皮翻給你。','Hoya 把肚皮藏起來，斜斜躲了一步。']},
  {pose:['roll','tuck'],lines:['Lumi 翻到另一邊，四隻腳都朝上了。','Hoya 把四隻腳收好，護住自己的肚子。']},
  {pose:'leave',lines:['Lumi 翻回來坐好，這次換你休息。','Hoya 起身走遠了，肚子要留給自己。']}
 ],
 ear:[
  {pose:'ear',lines:['Lumi 的耳朵彈了一下。','Hoya 只抖了一邊的耳朵。']},
  {pose:'ear-double',lines:['Lumi 兩邊耳朵輪流轉過來。','Hoya 把耳朵往後一收，再慢慢豎起來。']},
  {pose:'leave',lines:['Lumi 搖搖頭，跑去聽窗外的聲音了。','Hoya 把耳朵轉開，起身換個位置。']}
 ],
 tail:[
  {pose:'tail',lines:['Lumi 搖了一下尾巴，往前走了幾步。','Hoya 收回尾巴，慢慢往旁邊挪。']},
  {pose:'tail-swish',lines:['Lumi 把尾巴像逗貓棒那樣甩了一圈。','Hoya 快快掃了一下尾巴，挪得更遠。']},
  {pose:'leave',lines:['Lumi 把尾巴一捲，乾脆走到地毯另一頭。','Hoya 站起來走開：尾巴今天不開放。']}
 ]
};
const PAIRS=[
 {id:'cushion',title:'搶睡墊',start:'新版兩貓互動 · 搶睡墊。Lumi 和 Hoya 同時看中了暖角。',automatic:'牠們各退一小步，背靠背分了一塊睡墊。',lumi:'你輕輕拍拍 Lumi，牠往旁邊挪，把暖角分給 Hoya。',hoya:'你陪 Hoya 坐下來，Lumi 跑去替自己踩了另一個角落。',stats:[1,-1]},
 {id:'sun',title:'一起曬太陽',start:'新版兩貓互動 · 一起曬太陽。陽光移到窗下，牠們一起追著那塊暖光。',automatic:'牠們把前腳伸進同一塊陽光裡。',lumi:'Lumi 跟著你的手伸了個大懶腰，Hoya 也伸出一隻腳。',hoya:'你留了一點空位給 Hoya，牠靠近 Lumi 一起瞇起眼。',stats:[1,1]},
 {id:'chase',title:'追逐',start:'新版兩貓互動 · 追逐。這場追逐不弄亂房間。舊引擎社交的追逐可能弄亂房間。',automatic:'牠們跑完最後一圈，把毛線球留在地毯中央。',lumi:'你讓 Lumi 沿著地毯轉彎，Hoya 擺擺尾巴就追上了。',hoya:'Hoya 在你身邊急停，Lumi 撲空後乾脆坐了下來。',stats:[1,-1]},
 {id:'sleep',title:'一起睡',start:'新版兩貓互動 · 一起睡。Hoya 先團成一圈，Lumi 貼著牠找到了位置。',automatic:'兩串呼吸聲慢慢對上了拍子。',lumi:'你替 Lumi 留出前腳的位置，牠貼近 Hoya 繼續睡。',hoya:'你安靜地陪著 Hoya，牠把尾巴往 Lumi 那邊挪了挪。',stats:[1,1]}
];
const LITTLE_EVENTS=[
 ['bird','窗外小鳥','一隻小鳥停在窗沿，歪頭看看裡面。',['陪 Lumi 靜靜看','Lumi 把叫聲吞回去，和你一起看牠飛走。'],['拉開一點窗簾','陽光剛好照進來，Hoya 把鼻子貼在了玻璃上。']],
 ['parcel','快遞來了','門外有一只系著細繩的小紙包。',['先拆包裹','裡面是一條薄毯，Lumi 馬上躺了上去。'],['把紙繩留給貓','Hoya 把紙繩從門口慢慢拖到地毯旁。']],
 ['rain','第一滴雨','窗上落下一滴雨，兩隻貓都停下來。',['聽一會雨','Lumi 每聽見大一點的雨聲就抖一下耳朵。'],['讓窗簾遮住一半','Hoya 在安靜的一側坐定，安心地閉上眼。']],
 ['vase','花瓶晃了一下','Lumi 的尾巴剛剛掃過瓶底。',['扶穩花瓶','花瓣輕輕晃了晃，Lumi 繞了一個大圈避開。'],['把 Lumi 喚到地毯','Lumi 跳過來踩住地毯，Hoya 用鼻子聞了聞花。']],
 ['sock','叼來一隻襪子','Lumi 叼著不成雙的襪子，好像很得意。',['收下禮物','Lumi 跟著空手跑了一圈，還要你再誇一次。'],['把襪子折成小墊','Hoya 在上面踩了兩下，勉強同意它先放這裡。']],
 ['box','紙箱有人住','紙箱裡傳來一聲很小的呼吸。',['輕輕敲紙箱','Lumi 探出半張臉，當作你來拜訪牠。'],['留著紙箱蓋','Hoya 從縫裡伸了一隻爪，很快又縮回去。']],
 ['leaf','窗邊的乾葉','一片乾葉黏在窗台，風一吹就沙沙響。',['把葉子放在桌上','Lumi 追著它轉了一圈，最後只抓到自己的影子。'],['把葉子放回窗邊','Hoya 仔細聞完，目送它被風帶走。']],
 ['shadow','牆上的影子','下午的陽光把椅子照得很高。',['用手比一隻鳥','Lumi 仰著頭，試著拍住你手上的影子。'],['等影子自己走','Hoya 在影子邊坐下，和你等到光慢慢移開。']],
 ['ribbon','一截緞帶','櫃子旁露出一段掉色的緞帶。',['甩兩下給 Lumi','Lumi 抓到末端，得意地在地毯中間坐好。'],['折好放回櫃子','Hoya 看了一會兒，把最外邊的結輕輕推進去。']],
 ['paws','兩個小腳印','窗沿留了兩個粉粉的腳印。',['跟著腳印找','Lumi 把前腳舉起來，好像忘了另一隻也沾到了。'],['擦乾淨窗台','Hoya 等你擦好，才把腳端端正正放上去。']],
 ['moth','夜裡的小飛蛾','燈罩旁有一點細小的動靜。',['把燈調暗一點','Lumi 看著飛蛾走遠，擺了擺尾巴。'],['陪 Hoya 看一下','Hoya 用眼神跟著飛蛾轉了一小圈，沒有伸爪。']],
 ['blanket','毯子小山','地毯旁的薄毯鼓起來一團。',['掀開一點點','Lumi 把鼻子探出來，又把毯子拖了回去。'],['把邊角壓好','Hoya 把外面踩平，留了一個很整齊的入口。']],
 ['sunspot','一小塊日光','柔柔的光剛好落在兩隻貓之間。',['讓 Lumi 先坐','Lumi 把暖位留出一半，卻占了大半個地毯。'],['替 Hoya 留一角','Hoya 等光走近了，才把尾巴放進去。']],
 ['paper','紙球滾過來','一顆有皺褶的小紙球停在你腳邊。',['把它滾回去','Lumi 追了幾步，把紙球推到一個意想不到的角落。'],['將紙球收好','Hoya 看你把它放進盒子，才安心坐下。']],
 ['cushion','睡墊翻面','睡墊有一角翹得比其他地方高。',['鋪平多出來的角','Lumi 跳到剛鋪好的墊上，整隻陷進去。'],['把另一面翻上來','Hoya 聞了聞平整的一面，用臉頰蹭過去。']],
 ['thread','一小團毛線','椅子邊掛著一根走丟的線頭。',['拿線頭逗一下','Lumi 追著線走了幾步，最後輸給自己的前腳。'],['把線慢慢捲好','Hoya 專心看著線整整齊齊回到線球上。']],
 ['bellwind','窗外的鈴聲','很遠的地方傳來幾聲細細的鈴響。',['伸頭找聲音','Lumi 站起來學你伸脖子，兩隻耳朵都豎直了。'],['靜靜等下一聲','Hoya 和你聽了很久，直到風變得很小。']],
 ['birdfeather','窗縫的羽毛','有一根小羽毛落在窗框內側。',['輕輕吹一下','Lumi 撲過去時羽毛轉向了，牠撲了個空。'],['把它放到窗台','Hoya 等羽毛停穩，才用鼻尖碰它一下。']],
 ['curtain','窗簾自己動了','風把窗簾吹成一個圓圓的小山洞。',['看看後面是誰','Lumi 的尾巴露在外面，牠還以為自己藏得很好。'],['把簾子掛穩','Hoya 從簾下溜出來，在平整的地方坐好。']],
 ['moon','地上的月亮','窗框把月光切成方方的小塊。',['陪 Lumi 追月光','Lumi 四隻腳都踩上去，光還好好留在原地。'],['在旁邊坐著看','Hoya 團起來，把一點月光留在尾巴外面。']]
];
const VISITORS=[
 {id:'mikan',name:'蜜柑',kind:'橘貓',nature:'蜜柑很好奇。輕聲打招呼，牠就會靠近。',color:'#cf9a5f',dark:'#ac754a',reply:'蜜柑把鼻尖靠到窗上，回了一聲很亮的喵。',likesGreeting:true},
 {id:'ink',name:'墨墨',kind:'黑貓',nature:'墨墨很害羞。安靜看著牠，牠就會探出臉。',color:'#555260',dark:'#3c3943',reply:'墨墨終於探出半張臉，安靜地眨了眼。',likesGreeting:false},
 {id:'patch',name:'小斑',kind:'三花',nature:'小斑很外向。輕聲打招呼，牠就會繞回來。',color:'#e6c590',dark:'#976e56',reply:'小斑的花尾巴彎了起來，在窗邊多留一會。',likesGreeting:true},
 {id:'snow',name:'小雪',kind:'白貓',nature:'小雪容易受驚。安靜看著牠，牠就會走上窗沿。',color:'#f4eee0',dark:'#beb1aa',reply:'小雪輕輕踩上窗沿，讓你看清了牠的白耳朵。',likesGreeting:false},
 {id:'mist',name:'灰灰',kind:'灰虎斑',nature:'灰灰膽子大。輕聲打招呼，牠就會回頭。',color:'#9ba29b',dark:'#646e6a',reply:'灰灰甩了一下尾巴，回頭跟你打了個招呼。',likesGreeting:true}
];
const LETTERS=[
 ['lumi','你出門後，我把毛線球找回來了。牠原來很會躲。'],
 ['hoya','天色變了一點，我就把睡的位置換到窗邊。那裡很安靜。'],
 ['lumi','你不在時，我和自己的尾巴玩了一會。這次是我贏。'],
 ['hoya','我把前腳理得很乾淨，還替你留了毯子沒踩過的一角。'],
 ['lumi','窗外有片葉子飛過。我跑了好長一段，差一點抓到它。'],
 ['hoya','我聽見窗框小小響了一聲。後來知道只是風，又繼續睡了。'],
 ['lumi','地毯上有一塊陽光。我躺到它跑走才起來。'],
 ['hoya','我和 Lumi 背靠背歇了一會，牠很少這麼安靜。']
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
    ?(id==='lumi'?'昨天你陪我那麼久，今天也可以靠過去嗎？':'昨天你坐在我旁邊，我還記得。')
    :(id==='lumi'?'昨天你都陪 '+other+'，今天分一點時間給我吧！':'昨天你都陪 '+other+'。今天……可以坐過來一點。');
   recalled.push('companion');return text;
  }
  // When only the other cat ate it, this cat can still remember watching the bowl.
  const otherId=id==='lumi'?'hoya':'lumi',meal=yesterday.meals[id]||yesterday.meals[otherId];
  if(meal&&!recalled.includes('meal')){
   recalled.push('meal');
   if(yesterday.meals[id])return id==='lumi'?'昨天的'+meal+'好香。今天還有嗎？':'昨天那份'+meal+'，我還記得味道。';
   return id==='lumi'?'昨天我在旁邊聞到'+meal+'了。可別忘了我！':'昨天 '+other+' 吃的是'+meal+'。我聞到一點。';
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
  return success?(item.reply+(full?' 窗邊的朋友全到齊了！牠們給你留了一排想像中的小腳印。':'')):
   item.name+' 往後退了幾步，從窗邊溜走了。下次還會有機會。';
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
