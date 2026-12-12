const MyCats = (() => {
  const defaults = {lumi:'Lumi', hoya:'Hoya'};
  const coats = {
    orange:['橘貓','#eca95d','#ffe4b7','#ca8045','#914a32'],
    white:['白貓','#fffaf2','#ffffff','#ddd6ce','#766969'],
    blue:['俄羅斯藍貓','#5e728b','#879bb0','#4c6079','#37485f'],
    calico:['三花','#fff2db','#fffaf2','#dc8945','#443c40'],
    ragdoll:['布偶貓'],
    british:['英國短毛貓']
  };
  const defaultBreed = {lumi:'ragdoll', hoya:'british'};
  const originalArt = {ragdoll:'lumi', british:'hoya'};
  const profiles = {};
  const art = id => originalArt[profiles[id].coat] || id;
  const name = id => profiles[id].name;
  // Expand the original story text once. Player names are always plain text.
  const text = value => String(value).replace(/Lumi|Hoya/g, token => name(token.toLowerCase()));
  const dialog = document.querySelector('#cat-settings');
  const form = dialog.querySelector('form');
  const key = 'little-room-cats-v1';
  let saved;
  try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
  let pending = false, onReady;
  function prepare(room) {
    pending = !room && !(saved?.lumi && saved?.hoya);
  }
  function begin(ready) {
    onReady = ready;
    document.querySelector('#intro').hidden = true;
    form.querySelector('[type=button]').hidden = true;
    form.querySelector('[type=submit]').textContent = '進入房間';
    dialog.oncancel = event => event.preventDefault();
    for (const id of Object.keys(defaults)) {
      const input = form.elements[id], select = form.elements[id+'Coat'];
      input.required = select.required = true;
      input.pattern = '.*\\S.*';
      input.value = profiles[id].name;
      select.value = profiles[id].coat;
    }
    dialog.showModal();
  }
  for (const id of Object.keys(defaults)) {
    const entry = saved?.[id];
    profiles[id] = {
      name: typeof entry?.name === 'string' && entry.name.trim() || defaults[id],
      coat: entry?.coat==='black' ? 'blue' : Object.hasOwn(coats,entry?.coat) ? entry.coat : defaultBreed[id]
    };
    const selector = form.elements[id+'Coat'];
    for (const [value,[label]] of Object.entries(coats)) selector.add(new Option(label,value));
  }
  document.querySelector('#settings-open').onclick = () => {
    for (const [id,profile] of Object.entries(profiles)) {
      form.elements[id].value = profile.name;
      form.elements[id+'Coat'].value = profile.coat;
    }
    dialog.showModal();
  };
  function refresh() {
    for (const id of Object.keys(defaults)) {
      document.querySelector('[data-cat="'+id+'"]').textContent = name(id);
      document.querySelector('#pair-'+id).textContent = '陪 '+name(id);
      document.querySelector('#care-'+id).previousSibling.data = name(id)+' ';
    }
    document.querySelector('.cat-status').ariaLabel = text('兩隻貓的狀態，數字依序為 Lumi、Hoya');
    document.querySelector('#room').ariaLabel = text('Lumi 和 Hoya 的像素房間；點貓靠近，滑動摸摸，拖食物或羽毛到地板');
  }
  refresh();
  form.onsubmit = event => {
    event.preventDefault();
    const next = {};
    for (const id of Object.keys(defaults)) {
      next[id] = {name:form.elements[id].value.trim() || defaults[id],coat:form.elements[id+'Coat'].value};
    }
    try { localStorage.setItem(key,JSON.stringify(next)); }
    catch { form.querySelector('output').textContent = '無法儲存，請確認瀏覽器儲存空間。'; return; }
    Object.assign(profiles,next);
    refresh();
    dialog.close();
    if (pending) {
      pending = false;
      dialog.oncancel = null;
      form.querySelector('[type=button]').hidden = false;
      form.querySelector('[type=submit]').textContent = '儲存';
      onReady(event);
    }
    document.dispatchEvent(new Event('catschanged'));
  };
  function palette(original) {
    const result = {};
    function update() {
      for (const id of Object.keys(original)) {
        const base = {...original[art(id)], art:art(id)};
        const coat = profiles[id].coat;
        if(coat==='blue')base.eye='#acdaba';
        const [,fur,light,shade,dark] = coats[coat];
        result[id] = fur ? {...base,coat,fur,light,shade,dark,nose:'#ce8882'} : base;
      }
    }
    update();
    document.addEventListener('catschanged',update);
    return result;
  }
  function markings(p,oval,rect,x=0,y=0) {
    if (p.coat==='white'){
      for(const dx of [-9,9])oval(x+dx,y+3,2,2,'#f8d5d2');
    } else if (p.coat==='calico') {
      oval(x-6,y-6,5,5,p.shade);
      oval(x+6,y-7,4,4,p.dark);
    } else if (p.coat==='orange') {
      for (const dx of [-5,0,5]) rect(x+dx-1,y-11,2,dx?4:6,p.shade);
    }
  }
  // Eye centres in percentages of each original transparent subject. Negative
  // first coordinate marks closed eyes or sunglasses: only blush the cheeks.
  const eyes = {
    lumi:[[38,31,54,38],[37,33,51,37],[38,38,56,41],[37,38,57,41],[-35,40,58,43],[47,41,64,35],[32,46,54,49],
      [-35,56,58,51],[-36,38,56,41],[42,38,63,42],[42,42,61,35],[40,41,59,37],[36,33,55,38],[39,37,59,39],
      [37,37,58,41],[39,39,58,43],[36,38,57,41]],
    hoya:[[37,30,54,37],[41,44,58,36],[42,45,61,38],[43,44,60,37],[-45,44,66,38],[44,43,62,34],[53,44,72,37],
      [-36,56,55,50],[-43,44,63,37],[40,45,59,37],[-45,46,66,38],[42,44,-62,38],[43,44,61,37],[44,46,62,40],
      [-46,46,65,40],[-38,40,58,46],[43,45,60,37],[44,43,61,36]]
  };
  function finishFace(ctx,coat,points) {
    if (!points) return;
    const {width:w,height:h}=ctx.canvas;
    const [left,y,right,z]=points;
    for(const [side,x,top] of [[-1,Math.abs(left),y],[1,Math.abs(right),z]]){
      const cx=x*w/100,cy=top*h/100,r=Math.min(w,h)*.052;
      if(coat==='white'){
        ctx.save();
        ctx.translate(cx+side*r*.92,cy+r*1.42);
        ctx.scale(1,.58);
        const blush=ctx.createRadialGradient(0,0,0,0,0,r*1.4);
        blush.addColorStop(0,'#f0999970');blush.addColorStop(1,'#f0999900');
        ctx.fillStyle=blush;ctx.fillRect(-2*r,-2*r,4*r,4*r);
        ctx.restore();
      }
      if(left<0 || (side>0 && right<0))continue;
      const blue=coat==='blue';
      // Feather the pointed corners into the surrounding fur.
      const soft=ctx.createRadialGradient(cx,cy,r,cx,cy,r*1.48);
      soft.addColorStop(0,blue?'#566880':'#fffaf3');soft.addColorStop(1,blue?'#56688000':'#fffaf300');
      ctx.fillStyle=soft;ctx.fillRect(cx-r*1.5,cy-r*1.5,3*r,3*r);
      const dot=(dx,dy,size,color)=>{
        ctx.fillStyle=color;ctx.beginPath();ctx.arc(cx+dx*r,cy+dy*r,size*r,0,2*Math.PI);ctx.fill();
      };
      dot(0,0,1,blue?'#304356':'#775f57');dot(0,.03,.90,blue?'#acdaba':'#a6ccd0');dot(0,-.09,.72,blue?'#273b42':'#473c3a');
      dot(-.31,-.42,.24,'#fffef8');dot(.36,.24,.11,'#fffef8');
    }
  }
  // Tint the subject only. Keep the original alpha and accessory colours.
  function tint(img,id) {
    const coat = profiles[id].coat;
    if (originalArt[coat]) return;
    const canvas = document.createElement('canvas');
    const w=canvas.width=img.naturalWidth,h=canvas.height=img.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img,0,0);
    const frame = ctx.getImageData(0,0,w,h),pixels=frame.data;
    const points=eyes[art(id)][Number(img.src.match(/_(\d+)\.png/)?.[1])-1];
    const colors = {white:[255,250,243],orange:[246,164,80],black:[72,69,80],blue:[94,114,139]};
    for(let y=0;y<h;y++){
      const v=y/h,curve=2*Math.sin(v*17)+.65*Math.sin(v*37);
      for(let x=0;x<w;x++){
        const i=(y*w+x)*4,r=pixels[i],g=pixels[i+1],b=pixels[i+2];
        if(!pixels[i+3])continue;
        const u=x/w;
        const eye=points && points[0]>0 && (Math.abs(u*100-points[0])<6 && Math.abs(v*100-points[1])<6 ||
          Math.abs(u*100-points[2])<6 && Math.abs(v*100-points[3])<6);
        if(coat==='white' && r<65 && g<65 && b<65){
          pixels[i]=132;pixels[i+1]=109;pixels[i+2]=99;continue;
        }
        if(coat==='orange' && r<90 && g<80 && b<80 && !eye){
          // Retain a fine coffee rim at the alpha boundary; soften the inner ink.
          const step=Math.max(1,Math.round(w/330));
          const rim=pixels[i+3]<230 || pixels[i+4*step+3]<128 || pixels[i-4*step+3]<128 ||
            pixels[i+4*w*step+3]<128 || pixels[i-4*w*step+3]<128;
          const edge=rim?1:Math.min(.5,(90-r)/70);
          pixels[i]=222-59*edge;pixels[i+1]=166-53*edge;pixels[i+2]=115-32*edge;
          continue;
        }
        if(r<65 || b>r+8 || g>r+8 || r-g>90 || g<b-9)continue;
        let tone=coat,light=.47+(r+g+b)/1370;
        if(coat==='calico'){
          const patch=Math.sin(16*u+3*v)+Math.cos(18*v-5*u);
          tone=patch>.6?'orange':patch<-.6?'black':'white';
          if(tone==='orange' && Math.sin(u*64+Math.sin(v*19)*2)>.55)light*=.78;
        }else if(coat==='orange'){
          const face=points && Math.abs(v*100-(points[1]+points[3])/2)<15 &&
            u*100>Math.abs(points[0])-9 && u*100<Math.abs(points[2])+9;
          const stripe=face?0:Math.max(0,(Math.cos(u*48+curve)-.977)/.023);
          light=.68+.34*light-.078*stripe;
          const cream=Math.max(0,Math.min(1,(r+g+b-600)/130));
          pixels[i]=246*light;pixels[i+1]=164*light+cream*49;pixels[i+2]=80*light+cream*85;
          continue;
        }else if(coat==='white') light=.78+.22*light;
        else if(coat==='blue')light=.44+.56*light;
        for(let j=0;j<3;j++)pixels[i+j]=colors[tone][j]*light;
      }
    }
    ctx.putImageData(frame,0,0);
    if(coat==='white'||coat==='blue')finishFace(ctx,coat,points);
    img.src=canvas.toDataURL();
  }
  return {name,art,text,palette,markings,tint,prepare,begin,get pending(){return pending;}};
})();
