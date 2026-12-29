'use strict';
const DeckBook=(()=>{
  const {presets,validDeck,pool,cards}=typeof module!=='undefined'?require('./engine.js'):Battle;
  const base=presets.length;
  const copy=d=>({name:d.name,ids:d.ids.slice()});
  const valid=(d,draft)=>typeof d?.name==='string'&&d.name.trim()&&d.name.length<=16&&validDeck(d.ids,draft);
  // Keep the original numbered slots and the extra drafts separate on disk.
  // A later release can add presets without reinterpreting a custom slot.
  function restore(raw){
    const slots=presets.map((p,i)=>valid(raw?.slots?.[i],true)?copy(raw.slots[i]):copy(p));
    let index=Number.isInteger(raw?.index)&&slots[raw.index]?raw.index:0;
    if(Array.isArray(raw?.custom))raw.custom.forEach((d,i)=>{
      if(!valid(d,true))return;
      if(i===raw.customIndex)index=slots.length;
      slots.push(copy(d));
    });
    return {slots,index,active:valid(raw?.active,false)?copy(raw.active):copy(presets[0]),view:raw?.view==='list'?'list':'cards'};
  }
  function snapshot(book){
    const {slots,index,active,view}=book;
    return {slots:slots.slice(0,base),custom:slots.slice(base),index:index<base?index:0,
      customIndex:index>=base?index-base:null,active,view};
  }
  function create(book,name){
    const d={name:name.trim(),ids:[]};
    if(!valid(d,true))return false;
    book.index=book.slots.push(d)-1;
    return true;
  }
  function remove(book){
    if(book.index<base||!book.slots[book.index])return false;
    book.slots.splice(book.index,1);
    book.index=book.slots.length===base?0:Math.min(book.index,book.slots.length-1);
    return true;
  }
  function adjust(d,id,delta){
    const i=d.ids.indexOf(id);
    if(delta===1){
      if(!validDeck([...d.ids,id],true))return false;
      d.ids.push(id);
    }else if(delta===-1&&i>=0)d.ids.splice(i,1);
    else return false;
    return true;
  }
  function apply(book){
    const d=book.slots[book.index];
    if(!valid(d,false))return false;
    book.active=copy(d);
    return true;
  }
  function reset(book){
    book.slots[book.index].ids=[];
  }
  function orderedPool(sort){
    const ids=pool.slice();
    if(!sort)return ids;
    const [field,direction]=sort.split('-');
    // Stable ties keep the original catalog order, including missing stats.
    return ids.sort((a,b)=>{
      const x=cards[a][field],y=cards[b][field];
      if(x==null||y==null)return Number(x==null)-Number(y==null);
      return direction==='asc'?x-y:y-x;
    });
  }
  return {base,copy,restore,snapshot,create,remove,adjust,apply,reset,orderedPool};
})();
if(typeof module!=='undefined')module.exports=DeckBook;

const Decks=(()=>{
  const {presets,validDeck,cards}=typeof module!=='undefined'?require('./engine.js'):Battle;
  const key='crystal-duel.decks.v1';
  const {base,copy}=DeckBook;
  let persistent=true,filter=0,book;
  const abilities=new Set();
  function load(){
    let raw;
    try{raw=JSON.parse(localStorage.getItem(key))}catch{persistent=false}
    return DeckBook.restore(raw);
  }
  function save(){
    try{localStorage.setItem(key,JSON.stringify(DeckBook.snapshot(book)));persistent=true}catch{persistent=false}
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
    const ench=ids.filter(id=>cards[id].enchant).length,gear=ids.filter(id=>cards[id].gear).length;
    $('#summary').innerHTML='<strong>'+n+' / 40</strong><span>モンスター '+m+'</span><span>魔法 '+(n-m-ench-gear)+'</span>'+
      (ench?'<span>結界 '+ench+'</span>':'')+(gear?'<span>装備 '+gear+'</span>':'')+'<span>平均 ♦'+average+'</span>';
    $('#curve').innerHTML=costs.map((v,i)=>'<div aria-label="コスト'+i+'が'+v+'枚"><b>'+v+'</b><i style="height:'+Math.round(22*v/Math.max(...costs,1))+'px"></i><small>♦'+i+'</small></div>').join('');
    $('#applyDeck').disabled=!validDeck(ids);
    $('#resetDeck').disabled=!n;
    $('#applyDeck').textContent=n===40?'このデッキで対戦準備':'あと '+(40-n)+' 枚で完成';
    message(n===40&&m<5?'モンスターが少なく、召喚・晶石化が難しくなります。':
      n===40?'入れ替えは − で外してから ＋ で追加 · 自動保存':'絵・名前で拡大 · ＋／− で編集 · 同名4枚まで · 自動保存');
    $('#tactic').textContent=tactic(current())||(n?'自由構築 · 「採用中」でデッキの中身を確認できます。':'気になるカードを拡大して、＋ で1枚目を加えましょう。');
    const query=$('#search').value.trim().normalize('NFKC').toLowerCase().split(/\s+/);
    const cost=$('#byCost').value,required=[...abilities];
    let hits=0;
    for(const row of $('#catalog').children){
      const id=+row.dataset.id,k=count(id);
      row.querySelector('output').textContent=k;
      row.querySelector('.minus').disabled=!k;
      row.querySelector('.plus').disabled=k===4||n===40;
      row.classList.toggle('included',k>0);
      const c=cards[id],text=[c.name,c.family,c.kind,c.info].join(' ').normalize('NFKC').toLowerCase();
      const mismatch=filter===1?!!c.spell:filter===2?!c.spell||c.permanent:filter===4?!c.enchant:filter===5?!c.gear:filter===3&&!k;
      row.hidden=mismatch||(cost!==''&&c.cost!==Number(cost))||!query.every(q=>text.includes(q))||
        !CardGuide.hasAbilities(c,required);
      if(!row.hidden)hits++;
    }
    $('#matches').textContent=hits+'種';
    $('#catalog').classList.toggle('noHits',hits===0);
    if(filter===3&&!n)message('採用中のカードは0枚です。「全種類」でカードを探せます。');
    else if(!hits&&filter===2&&abilities.size)message('能力はモンスターのみ。「全種類」に切り替えるか、能力を解除してください。');
    return hits;
  }
  function updateAbilityLabel(){
    const button=$('#abilityFilter');
    const names=CardGuide.abilityOptions.filter(o=>abilities.has(o.key)).map(o=>o.name);
    button.textContent=names.length>2?names[0]+' ほか'+(names.length-1)+'件':names.join('＋')||'キーワード能力';
    button.title=names.length?'キーワード能力 · '+names.join('＋'):'キーワード能力で絞り込み';
    button.setAttribute('aria-label',button.title);
    button.classList.toggle('selected',!!names.length);
  }
  function chooseAbilities(){
    tools('キーワード能力','<p>選んだ能力をすべて持つモンスターを表示します。</p>'+
      '<div id="abilityChoices">'+CardGuide.abilityOptions.map(({key,name})=>
        '<button data-key="'+key+'">'+name+'</button>').join('')+
      '<button id="clearAbilities">全解除</button></div><p id="abilityHits" role="status"></p>');
    function refresh(){
      for(const b of $('#abilityChoices').querySelectorAll('[data-key]'))
        b.setAttribute('aria-pressed',abilities.has(b.dataset.key));
      $('#clearAbilities').disabled=!abilities.size;
      updateAbilityLabel();
      const hits=stats();
      $('#abilityHits').textContent=filter===2&&abilities.size?'0種 · 「魔法」を「全種類」に切り替えてください。':
        '現在の条件に一致するカード　'+hits+'種';
    }
    $('#abilityChoices').onclick=e=>{
      const key=e.target.dataset.key;
      if(key&&abilities.has(key))abilities.delete(key);
      else if(key)abilities.add(key);
      else if(e.target.id==='clearAbilities')abilities.clear();
      else return;
      $('#catalog').scrollTop=0;
      refresh();
    };
    $('#dismiss').textContent='一覧に戻る';
    refresh();
  }
  function reorder(){
    const catalog=$('#catalog');
    const rows=new Map([...catalog.children].map(row=>[+row.dataset.id,row]));
    catalog.replaceChildren(...DeckBook.orderedPool($('#sortBy').value).map(id=>rows.get(id)));
    catalog.scrollTop=0;
  }
  function selectType(index){
    filter=index;$('#typePick').selectedIndex=index;
    [...$('#filters').children].forEach((b,i)=>b.setAttribute('aria-pressed',i===index));
  }
  function defaultFilters(){
    $('#search').value='';$('#byCost').value='';$('#sortBy').value='';
    abilities.clear();updateAbilityLabel();
    selectType(0);
  }
  function selectSlot(index,persist=true){
    book.index=index;
    if(persist)save();
    const groups=['基本のデッキ','オリジナル'].map(label=>Object.assign(document.createElement('optgroup'),{label}));
    book.slots.forEach((d,i)=>groups[i<base?0:1].append(new Option((i+1)+' · '+d.name,i)));
    $('#slots').replaceChildren(...groups.filter(g=>g.children.length));
    $('#slots').value=String(index);
    $('#catalog').scrollTop=0;
    stats();
  }
  function change(id,delta){
    if(!DeckBook.adjust(current(),id,delta))return;
    save();stats();
  }
  function tools(title,html,zoom=false){
    const box=$('#deckTools');
    box.classList.toggle('zoom',zoom);
    box.innerHTML='<h2 id="toolTitle"></h2>'+html+'<button id="dismiss">戻る</button>';
    $('#toolTitle').textContent=title;
    $('#dismiss').onclick=()=>box.close();
    repaint();box.showModal();box.scrollTop=0;
  }
  function newDeck(){
    tools('オリジナルデッキを作成','<form id="createForm"><label>デッキ名（16文字まで）<input id="nameDeck" required maxlength="16" autocomplete="off"></label>'+
      '<p>0枚から始めます。作成途中でもこのブラウザに自動保存されます。</p><button id="createDeck">作成する</button></form>');
    const input=$('#nameDeck');
    let n=book.slots.length-base+1;
    while(book.slots.some(d=>d.name==='マイデッキ '+n))n++;
    input.value='マイデッキ '+n;
    input.focus();input.select();
    input.oninput=()=>input.setCustomValidity(input.value.trim()?'':'デッキ名を入力してください');
    $('#createForm').onsubmit=e=>{
      e.preventDefault();
      if(!DeckBook.create(book,input.value))return;
      $('#deckTools').close();
      defaultFilters();reorder();selectSlot(book.index);
    };
  }
  function resetDeck(){
    const {name,ids}=current();
    if(!ids.length||!confirm('編集中の「'+name+'」をリセットしますか？\n絞り込みで隠れたカードを含む全'+ids.length+'枚を外し、0枚で自動保存します。\nデッキ名と対戦用のデッキは変わりません。'))return;
    DeckBook.reset(book);
    if($('#deckTools').open)$('#deckTools').close();
    selectSlot(book.index);
  }
  function manage(){
    tools('デッキ管理','<label>デッキ名<input id="nameDeck" maxlength="16"></label><button id="rename">名前を変更</button>'+
      '<label>複製先<select id="destination"></select></label><button id="duplicate">このデッキを複製</button>'+
      '<label>構築済みデッキ<select id="preset"></select></label><button id="restore">選んだ構築済みに戻す</button><button id="clearDeck">全カードを外す</button>'+
      (book.index>=base?'<button id="deleteDeck">このデッキを削除</button>':''));
    $('#nameDeck').value=current().name;
    book.slots.forEach((d,i)=>{if(i!==book.index)$('#destination').add(new Option((i+1)+' · '+d.name,i))});
    presets.forEach((d,i)=>$('#preset').add(new Option(d.name,i)));
    $('#preset').selectedIndex=book.index<base?book.index:0;
    const finish=i=>{$('#deckTools').close();selectSlot(i)};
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
    $('#clearDeck').disabled=!current().ids.length;
    $('#clearDeck').onclick=resetDeck;
    if(book.index>=base)$('#deleteDeck').onclick=()=>{
      if(!confirm('「'+current().name+'」を削除しますか？ 対戦用のデッキは変わりません。'))return;
      if(DeckBook.remove(book))finish(book.index);
    };
  }
  function detail(id){
    const c=cards[id];
    const metrics=c.spell?(c.family||'魔法')+' · '+c.kind+' · 詠唱 '+c.seconds+'秒':
      '攻撃 '+c.atk+'　耐久 '+c.hp+'　速度 '+c.speed+'　射程 '+c.range;
    tools(c.name,'<div class="metrics">♦ '+c.cost+'　'+metrics+'</div>'+
      '<div class="portrait '+(c.enchant?'emerald':c.gear?'amber':c.spell?'violet':'')+'">'+image(id,480)+'</div>'+
      CardGuide.rules(c)+
      '<div id="previewHint" role="status"></div>'+
      '<div class="line previewCount"><button id="removeOne" aria-label="1枚減らす">−</button><output id="copies"></output>'+
      '<button id="addOne" aria-label="1枚増やす">＋</button></div>',true);
    function update(){
      const k=count(id),n=current().ids.length;
      $('#removeOne').disabled=k===0;
      $('#addOne').disabled=k>=4||n>=40;
      $('#copies').textContent=k+' / 4 枚';
      $('#previewHint').textContent=(!persistent?'保存不可 · ':'')+'デッキ '+n+' / 40 枚'+
        (n===40?'　追加するには1枚外してください':k===4?'　同名は4枚までです':'');
    }
    $('#removeOne').onclick=()=>{change(id,-1);update()};
    $('#addOne').onclick=()=>{change(id,1);update()};
    update();
  }
  function setView(){
    const list=book.view==='list';
    $('#catalog').classList.toggle('list',list);
    const button=$('#viewMode');
    button.textContent=list?'カード':'リスト';
    button.setAttribute('aria-label',button.textContent+'表示に切り替え');
  }
  function build(){
    setView();
    $('#catalog').innerHTML=DeckBook.orderedPool('').map(id=>{
      const c=cards[id];
      return '<div class="entry '+(c.enchant?'emerald':c.gear?'amber':c.spell?'violet':'')+'" data-id="'+id+'">'+
        '<button class="art" aria-label="'+c.name+'を拡大">'+image(id,224)+'<b>'+c.cost+'</b></button>'+
        '<button class="detail" aria-label="'+c.name+'の詳細">'+c.name+'<small><span>♦'+c.cost+' </span>'+
        (c.spell?(c.enchant?'エンチャント':c.gear?'装備':c.kind)+' · '+c.seconds+'秒':'⚔'+c.atk+' ♥'+c.hp+' »'+c.speed+' 射程'+c.range)+'</small></button>'+
        '<button class="minus" aria-label="'+c.name+'を減らす">−</button><output></output><button class="plus" aria-label="'+c.name+'を増やす">＋</button></div>';
    }).join('');
    $('#catalog').onclick=e=>{
      const b=e.target.closest('button');if(!b||b.disabled)return;
      const id=+b.parentNode.dataset.id;
      if(b.matches('.plus,.minus'))change(id,b.matches('.minus')?-1:1);
      else detail(id);
    };
    [...$('#filters').children].forEach((b,i)=>b.onclick=()=>{
      selectType(i);
      $('#catalog').scrollTop=0;stats();
    });
    defaultFilters();selectSlot(book.index,false);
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
    for(const [field,name,low,high] of [
      ['cost','コスト','低','高'],['atk','攻撃','低','高'],['hp','耐久','低','高'],
      ['speed','速度','遅','速'],['range','射程','短','長'],['seconds','詠唱時間','短','長']
    ]){
      $('#sortBy').add(new Option(name+'・'+high+'い順',field+'-desc'));
      $('#sortBy').add(new Option(name+'・'+low+'い順',field+'-asc'));
    }
    $('#sortBy').onchange=reorder;
    $('#typePick').onchange=()=>$('#filters').children[$('#typePick').selectedIndex].click();
    $('#abilityFilter').onclick=chooseAbilities;
    $('#resetDeck').onclick=resetDeck;
    $('#search').oninput=$('#byCost').onchange=()=>{$('#catalog').scrollTop=0;stats()};
    $('#editDeck').onclick=build;
    $('#builder').onclose=()=>{if(!$('#builder').open)$('#catalog').replaceChildren()};
    $('#redraw').onclick=redraw;
    $('#slots').onchange=e=>selectSlot(+e.target.value);
    $('#newDeck').onclick=newDeck;
    $('#viewMode').onclick=()=>{
      book.view=book.view==='list'?'cards':'list';
      setView();$('#catalog').scrollTop=0;save();stats();
    };
    $('#manage').onclick=manage;
    $('#exitDeck').onclick=()=>$('#builder').close();
    $('#applyDeck').onclick=()=>{
      if(!validDeck(current().ids))return;
      if(game&&(!game.canRedraw(0)||forming||opening)&&!confirm('今の配置と手札をリセットして対戦を準備しますか？'))return;
      if(!DeckBook.apply(book))return;
      save();$('#builder').close();
      if(!game){
        $('#titleDeck').textContent=book.active.name;
        panel();return;
      }
      start();
      note(book.active.name+' で準備しました'+(persistent?'':'（保存不可）'));
    };
  }
  return {bind,load,repaint,tactic,build};
})();
