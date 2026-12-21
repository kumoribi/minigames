'use strict';
const Decks=(()=>{
  const {pool,presets,validDeck,cards}=Battle;
  const key='crystal-duel.decks.v1';
  const copy=d=>({name:d.name,ids:d.ids.slice()});
  const valid=(d,draft)=>typeof d?.name==='string'&&d.name.trim()&&d.name.length<=16&&validDeck(d.ids,draft);
  let persistent=true,filter=0,book;
  function load(){
    let raw;
    try{raw=JSON.parse(localStorage.getItem(key))}catch{persistent=false}
    const slots=presets.map((p,i)=>valid(raw?.slots?.[i],true)?copy(raw.slots[i]):copy(p));
    const index=Number.isInteger(raw?.index)&&slots[raw.index]?raw.index:0;
    return {slots,index,active:valid(raw?.active,false)?copy(raw.active):copy(presets[0])};
  }
  function save(){
    try{localStorage.setItem(key,JSON.stringify(book));persistent=true}catch{persistent=false}
  }
  const current=()=>book.slots[book.index];
  const count=id=>current().ids.filter(v=>v===id).length;
  const image=(id,side=120)=>'<canvas data-art="'+id+'" width="'+side+'" height="'+side+'"></canvas>';
  function repaint(){
    for(const canvas of document.querySelectorAll('canvas[data-art]')){
      if(canvas.dataset.done)continue;
      const id=+canvas.dataset.art,c=canvas.getContext('2d');
      if(artReady(id))canvas.dataset.done='1';
      const side=canvas.width;
      c.clearRect(0,0,side,side);
      if(id===8||!cards[id].spell){sprite(c,id,side/2,side/2,side-4,side-8);continue}
      spellArt(c,id,side);
    }
  }
  function message(text){
    $('#deckHint').textContent=(persistent?'':'保存不可 · この画面のみ。')+text;
  }
  function tactic(d){
    const signature=ids=>ids.slice().sort((a,b)=>a-b).join(',');
    const sig=signature(d.ids);
    return presets.find(p=>signature(p.ids)===sig)?.tip;
  }
  function stats(){
    const {ids}=current(),n=ids.length,m=ids.filter(id=>!cards[id].spell).length;
    const costs=Array(7).fill(0);
    for(const id of ids)costs[cards[id].cost]++;
    const average=n?(ids.reduce((s,id)=>s+cards[id].cost,0)/n).toFixed(1):'—';
    $('#summary').innerHTML='<strong>'+n+' / 40</strong><span>モンスター '+m+'</span><span>魔法 '+(n-m)+'</span><span>平均 ♦'+average+'</span>';
    $('#curve').innerHTML=costs.map((v,i)=>'<div aria-label="コスト'+i+'が'+v+'枚"><b>'+v+'</b><i style="height:'+Math.round(22*v/Math.max(...costs,1))+'px"></i><small>♦'+i+'</small></div>').join('');
    $('#applyDeck').disabled=!validDeck(ids);
    $('#applyDeck').textContent=n===40?'このデッキで対戦準備':'あと '+(40-n)+' 枚で完成';
    message(m<5?'モンスターが少なく、召喚・晶石化が難しくなります。':n===40?'− で減らし、絵か ＋ で追加 · 名前で詳細 · 自動保存':'絵か ＋ で追加 · 同名4枚まで · 自動保存');
    $('#tactic').textContent=tactic(current())||'自由構築 · 名前で効果を確認、＋と−で枚数を変更';
    const query=$('#search').value.trim().normalize('NFKC').toLowerCase().split(/\s+/);
    const cost=$('#byCost').value;
    let hits=0;
    for(const row of $('#catalog').children){
      const id=+row.dataset.id,k=count(id);
      row.querySelector('output').textContent=k;
      row.querySelector('.minus').disabled=!k;
      row.querySelector('.plus').disabled=k===4||n===40;
      row.classList.toggle('included',k>0);
      const c=cards[id],text=[c.name,c.kind,c.info].join(' ').normalize('NFKC').toLowerCase();
      const mismatch=filter===1?!!c.spell:filter===2?!c.spell:filter===3&&!k;
      row.hidden=mismatch||(cost!==''&&c.cost!==Number(cost))||!query.every(q=>text.includes(q));
      if(!row.hidden)hits++;
    }
    $('#matches').textContent=hits+'種';
    $('#catalog').classList.toggle('noHits',hits===0);
  }
  function selectSlot(index){
    book.index=index;
    $('#slots').replaceChildren(...book.slots.map((d,i)=>new Option((i+1)+' · '+d.name,i)));
    $('#slots').selectedIndex=index;
    $('#catalog').scrollTop=0;stats();
  }
  function change(id,delta){
    const d=current(),k=count(id);
    if(delta>0){
      if(k>=4)return message('同じカードは4枚までです');
      if(d.ids.length>=40)return message('40枚です。先に別のカードを減らしてください');
      d.ids.push(id);
    }else if(k)d.ids.splice(d.ids.indexOf(id),1);
    save();stats();
  }
  function tools(title,html){
    const box=$('#deckTools');
    box.innerHTML='<h2>'+title+'</h2>'+html+'<button id="dismiss">戻る</button>';
    $('#dismiss').onclick=()=>box.close();
    repaint();box.showModal();box.scrollTop=0;
  }
  function manage(){
    tools('デッキ管理','<label>デッキ名<input id="nameDeck" maxlength="16"></label><button id="rename">名前を変更</button>'+
      '<label>複製先<select id="destination"></select></label><button id="duplicate">このデッキを複製</button>'+
      '<label>構築済みデッキ<select id="preset"></select></label><button id="restore">選んだ構築済みに戻す</button><button id="clearDeck">全カードを外す</button>');
    $('#nameDeck').value=current().name;
    book.slots.forEach((d,i)=>{if(i!==book.index)$('#destination').add(new Option((i+1)+' · '+d.name,i))});
    presets.forEach((d,i)=>$('#preset').add(new Option(d.name,i)));
    $('#preset').selectedIndex=book.index;
    const finish=i=>{$('#deckTools').close();selectSlot(i);save();stats()};
    $('#rename').onclick=()=>{
      const name=$('#nameDeck').value.trim();
      if(!name){$('#nameDeck').focus();return}
      current().name=name;finish(book.index);
    };
    function replace(i,d){
      if(!confirm('枠 '+(i+1)+'「'+book.slots[i].name+'」の内容を上書きしますか？'))return;
      book.slots[i]=copy(d);finish(i);
    }
    $('#duplicate').onclick=()=>replace(+$('#destination').value,current());
    $('#restore').onclick=()=>replace(book.index,presets[+$('#preset').value]);
    $('#clearDeck').onclick=()=>replace(book.index,{name:current().name,ids:[]});
  }
  function detail(id){
    const c=cards[id];
    tools(c.name,image(id,200)+'<p>♦ '+c.cost+'　'+(c.spell?'魔法 · '+c.kind+' · 詠唱'+c.seconds+'秒':'攻撃 '+c.atk+'　耐久 '+c.hp+'　速度 '+c.speed+'　射程 '+c.range)+'</p><p>'+c.info+'</p><button id="addOne">1枚追加</button>');
    $('#addOne').disabled=count(id)>=4||current().ids.length>=40;
    $('#addOne').onclick=()=>{change(id,1);$('#deckTools').close()};
  }
  function build(){
    $('#catalog').innerHTML=pool.map(id=>{
      const c=cards[id];
      return '<div class="entry '+(c.spell?'violet':'')+'" data-id="'+id+'">'+
        '<button class="art" aria-label="'+c.name+'を追加">'+image(id)+'</button>'+
        '<button class="detail" aria-label="'+c.name+'の詳細">'+c.name+' ›<small>♦ '+c.cost+'　'+(c.spell?c.kind:'⚔ '+c.atk+'　♥ '+c.hp+'　» '+c.speed)+'</small></button>'+
        '<button class="minus" aria-label="'+c.name+'を減らす">−</button><output></output><button class="plus" aria-label="'+c.name+'を増やす">＋</button></div>';
    }).join('');
    $('#catalog').onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      const id=+b.parentNode.dataset.id;
      if(b.matches('.detail'))return detail(id);
      change(id,b.matches('.minus')?-1:1);
    };
    [...$('#filters').children].forEach((b,i)=>b.onclick=()=>{
      filter=i;
      for(const btn of $('#filters').children)btn.setAttribute('aria-pressed',btn===b);
      $('#catalog').scrollTop=0;stats();
    });
    $('#search').value='';$('#byCost').value='';
    selectSlot(book.index);$('#filters').firstChild.click();
    repaint();$('#builder').showModal();
  }
  function redraw(){
    const picked=new Set(),box=$('#redrawPanel'),confirmDraw=$('#confirmDraw');
    const choices=$('#choices'),all=$('#selectAll'),clear=$('#clearAll');
    function update(){
      const total=choices.children.length;
      [...choices.children].forEach((button,i)=>button.setAttribute('aria-pressed',String(picked.has(i))));
      $('#drawCount').textContent='選択中 '+picked.size+' / '+total+'枚';
      all.disabled=picked.size===total;
      clear.disabled=!picked.size;
      confirmDraw.disabled=!picked.size;
      confirmDraw.textContent=picked.size?picked.size+'枚を引き直す':'戻すカードを選択';
    }
    all.onclick=()=>{
      for(let i=0;i<choices.children.length;i++)picked.add(i);
      update();
    };
    clear.onclick=()=>{picked.clear();update()};
    choices.replaceChildren(...game.players[0].hand.map((id,i)=>{
      const b=document.createElement('button'),c=cards[id];
      b.innerHTML=image(id)+c.name+'　♦'+c.cost+'<span>✓</span>';
      b.onclick=()=>{
        if(picked.has(i))picked.delete(i);else picked.add(i);
        update();
      };
      return b;
    }));
    confirmDraw.onclick=()=>{
      const error=game.mulligan(0,[...picked]);
      box.close();choose(-1);note(error||picked.size+'枚を引き直しました');
    };
    $('#keepHand').onclick=()=>box.close();
    update();repaint();box.showModal();box.scrollTop=0;
  }
  function bind(data){
    book=data;
    for(let i=0;i<=6;i++)$('#byCost').add(new Option('◆ '+i,i));
    $('#search').oninput=$('#byCost').onchange=()=>{$('#catalog').scrollTop=0;stats()};
    $('#editDeck').onclick=build;
    $('#redraw').onclick=redraw;
    $('#slots').onchange=e=>{selectSlot(+e.target.value);save();stats()};
    $('#manage').onclick=manage;
    $('#exitDeck').onclick=()=>$('#builder').close();
    $('#applyDeck').onclick=()=>{
      if(!validDeck(current().ids))return;
      if((!game.canRedraw(0)||forming||opening)&&!confirm('今の配置と手札をリセットして対戦を準備しますか？'))return;
      book.active=copy(current());save();$('#builder').close();start();
      note(book.active.name+' で準備しました'+(persistent?'':'（保存不可）'));
    };
  }
  return {bind,load,repaint,tactic};
})();
