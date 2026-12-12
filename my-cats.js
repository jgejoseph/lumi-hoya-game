const MyCats = (() => {
  const defaults = {lumi:'Lumi', hoya:'Hoya'};
  const coats = {
    orange:['橘貓','#eca95d','#ffe4b7','#ca8045','#914a32'],
    white:['白貓','#fffaf2','#ffffff','#ddd6ce','#766969'],
    black:['黑貓','#494653','#605b68','#33323d','#241f2a'],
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
    if (saved?.lumi && saved?.hoya) return;
    if (room) {
      const mark = document.createElement('span');
      mark.className = 'mark';
      mark.textContent = 'LH';
      document.querySelector('#settings-open').replaceWith(mark);
      return;
    }
    pending = true;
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
      coat: Object.hasOwn(coats,entry?.coat) ? entry.coat : defaultBreed[id]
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
        const [,fur,light,shade,dark] = coats[coat];
        result[id] = fur ? {...base,coat,fur,light,shade,dark,nose:'#ce8882'} : base;
      }
    }
    update();
    document.addEventListener('catschanged',update);
    return result;
  }
  function markings(p,oval,rect,x=0,y=0) {
    if (p.coat==='calico') {
      oval(x-6,y-6,5,5,p.shade);
      oval(x+6,y-7,4,4,p.dark);
    } else if (p.coat==='orange') {
      for (const dx of [-5,0,5]) rect(x+dx-1,y-11,2,dx?4:6,p.shade);
    }
  }
  // Recolour only the transparent subject layer. Keep the original alpha,
  // dark outlines, saturated accessories and eye colours.
  function tint(img,id) {
    const coat = profiles[id].coat;
    if (originalArt[coat]) return;
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img,0,0);
    const frame = ctx.getImageData(0,0,canvas.width,canvas.height);
    const pixels = frame.data;
    const colors = {white:[255,250,243],orange:[246,164,80],black:[72,69,80]};
    for (let i=0;i<pixels.length;i+=4) {
      const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
      if (!pixels[i+3] || r<65 || b>r+8 || g>r+8 || r-g>90 || g<b-9) continue;
      const x=(i/4%canvas.width)/canvas.width,y=Math.floor(i/4/canvas.width)/canvas.height;
      let tone=coat;
      if (coat==='calico') {
        const patch=Math.sin(16*x+3*y)+Math.cos(18*y-5*x);
        tone=patch>.6?'orange':patch<-.6?'black':'white';
      }
      let light=.47+(r+g+b)/1370;
      if (tone==='orange' && Math.sin(x*64+Math.sin(y*19)*2)>.55) light*=.78;
      for (let j=0;j<3;j++) pixels[i+j]=colors[tone][j]*light;
    }
    ctx.putImageData(frame,0,0);
    img.src=canvas.toDataURL();
  }
  return {name,art,text,palette,markings,tint,prepare,begin,get pending(){return pending;}};
})();
