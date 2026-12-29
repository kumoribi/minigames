'use strict';
const {Game,cards,W,H,home,HOME_ROWS,canSummonNeutral,zoneError,MATCH_SECONDS,secondsLeft,MINION,PRODUCTION,GROW,POISON,GUST,COLLAPSE,BLACK,RED,COUNTER,TAX,BLINK,RESCUE,BIND,SHADE,PRIEST,REVIVE,RECLAIM,EXILE,RECYCLE,RAISE,MILL,SPRING}=Battle;
const $=s=>document.querySelector(s),board=$('#board'),ctx=board.getContext('2d');
const art=new Image();
const magicArt=new Image();
const relicArt=new Image();
const creatures=new Image(),incantations=new Image(),poses=new Image(),unitPoses=new Image();
function artReady(id){
  const frame=DuelArt.frames.get(id);
  const loaded=sheet=>sheet.complete&&sheet.naturalWidth>0;
  if(id>=121)return loaded(relicArt);
  if(frame)return loaded(frame.kind==='unit'?creatures:incantations);
  return loaded(art)&&loaded(magicArt);
}
let aim=null,source=null;
let forming=false,held=null;
function currentSpell(){
  const card=cards[game.players[0].hand[pick]];
  return card?.spell?card:null;
}
const rects=[[49,14,320,366],[390,43,425,326],[830,38,410,357],[21,423,377,342],
  [416,409,349,358],[765,419,489,351],[4,801,459,404],[476,808,225,382],[735,805,518,397]];
const palette=['#ff8221','#37b4ff','#9eda40','#4d8cf4','#c9ed57','#e74d24','#ff6811'];
palette[SHADE]='#9759cf';palette[PRIEST]='#fff09a';palette[19]='#f6c02c';palette[20]='#1fb997';
let game,opening=false,level=1,pick=-1,mode=false,selected=null,drag=null,fx=[],message='',until=0;
let dirty=true,w,h,cw,ch,size,last=0,acc=0,now=0,handKey='',stamp='',resume=false;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const X=x=>(x+.5)*cw,Y=y=>(y+.5)*ch;
function spellArt(c,id,side){
  if(id>=121){
    const i=id-121;
    if(relicArt.naturalWidth)c.drawImage(relicArt,i%6*256+3,Math.floor(i/6)*256+3,250,250,0,0,side,side);
    return;
  }
  if(DuelArt.paint(c,incantations,id,side/2,side/2,side))return;
  if(id<=18){
    const w=magicArt.naturalWidth/5,h=magicArt.naturalHeight/2,n=id-9;
    if(w)c.drawImage(magicArt,n%5*w,Math.floor(n/5)*h,w,h,0,0,side,side);
    return;
  }
  c.save();c.scale(side/200,side/200);
  const hue=(id*47)%360;
  const [light,mid,dark]=cards[id]?.glyph?['hsl('+hue+' 100% 90%)','hsl('+hue+' 72% 49%)','hsl('+hue+' 69% 16%)']:id===GROW?['#fff48a','#ee7915','#53162a']:
    id===COLLAPSE?['#fff8b4','#e64d1c','#270d36']:
    id===BLACK?['#91faff','#4b35a0','#08041a']:
    id===RED?['#fff2a8','#dd233b','#430827']:
    id===REVIVE||id===RAISE?['#c9ffd3','#1a957d','#132238']:
    id===BIND?['#b4f6ff','#4762cc','#131b57']:
    id===TAX?['#fff7cf','#dd8c29','#430f27']:
    id===COUNTER?['#ffeaff','#983cef','#2c074b']:
    id===BLINK||id===RESCUE?['#abfff7','#06939a','#07254b']:
    id===GUST?['#bafff5','#13a6b9','#10205f']:['#e2ff84','#9a35da','#1d093c'];
  const bg=c.createRadialGradient(100,105,6,100,105,127);
  [light,mid,dark].forEach((color,i)=>bg.addColorStop(i*.5,color));
  c.fillStyle=bg;c.fillRect(0,0,200,200);
  const shape=(path,color)=>{c.fillStyle=color;c.fill(new Path2D(path))};
  const dot=(x,y,r,color)=>{c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()};
  c.save();c.translate(100,100);
  for(let i=0;i<23;i++){
    c.rotate(2*Math.PI/23);
    shape('M0 23L-8 148L8 148Z','#ffffff16');
    dot(0,65+(i*17)%46,i%3+1,light);
  }
  c.restore();c.shadowBlur=side*.045;c.shadowColor=light;
  if(id>=COUNTER){
    const glyph=cards[id]?.glyph||{ [COUNTER]:'✕',[TAX]:'⚖',[BLINK]:'➤',[RESCUE]:'↶',[BIND]:'⌛',[REVIVE]:'✧',[RECLAIM]:'↟',[EXILE]:'⊘',[RECYCLE]:'⟳',[RAISE]:'♜',[MILL]:'≋',[SPRING]:'♢' }[id];
    dot(100,100,72,dark);dot(100,100,62,light);dot(100,100,57,dark);
    c.fillStyle=light;c.textAlign='center';c.textBaseline='middle';
    c.font='bold 74px "Segoe UI Symbol",system-ui';c.fillText(glyph,100,98,99);
  }else if(id===COLLAPSE){
    shape('M0 91L65 107L87 62L102 96L177 12L127 103L200 77L135 126L167 168L103 137L52 190L70 131Z',light);
    c.shadowBlur=0;
    shape('M0 129L60 115L84 128L65 147L102 176L70 200H0ZM200 103L139 124L115 146L156 182L122 200H200Z',dark);
    shape('M40 58L69 49L72 78L51 83ZM130 99L160 66L174 81L151 101ZM105 32L123 15L134 37L116 46Z','#482139');
    shape('M9 164L54 133L33 161L63 180L37 171ZM177 130L150 155L180 176L165 155Z',mid);
  }else if(id===BLACK||id===RED){
    shape('M30 106H170L146 129H54ZM59 133H141L150 158H50ZM37 162H163L179 178H21Z',dark);
    shape('M30 105H170L161 112H39ZM99 115L111 129L99 144L87 129Z',light);
    if(id===BLACK){
      dot(100,65,39,light);dot(100,65,34,'#130825');
      shape('M100 37L119 65L100 94L81 65Z',light);
      shape('M100 46V85L113 65Z','#368eff');
    }else{
      for(const sign of [-1,1]){
        c.save();c.translate(100+sign*20,66);c.rotate(sign*.28);
        c.fillStyle=light;c.fillRect(-23,-34,46,68);
        c.fillStyle=mid;c.fillRect(-18,-29,36,58);
        shape('M0 -19L12 0L0 19L-12 0Z',light);c.restore();
      }
    }
  }else if(id===GROW){
    for(const x of [32,100,168]){
      c.save();c.translate(x,x===100?9:48);
      shape('M0 0L31 45H13L0 125L-13 45H-31Z','#fff7aa');
      shape('M0 9L20 39H0Z','#ffbc46');c.restore();
    }
    sprite(c,2,100,117,138,149);
  }else if(id===POISON){
    for(let i=0;i<15;i++)dot(i*15,158+18*Math.sin(i*2),24+i%4*5,'#63179899');
    shape('M47 86C47 17 153 17 153 86Q153 116 128 119L124 144H76L72 119Q47 116 47 86Z',light);
    c.shadowBlur=0;
    shape('M64 77L94 90C90 113 57 107 64 77M136 77L106 90C110 113 143 107 136 77M100 101L93 115H107Z',dark);
    for(const x of [88,103])c.fillRect(x,128,6,17);
    for(const [x,y,r] of [[32,111,8],[155,38,5],[168,133,11],[54,154,6]]){
      dot(x,y,r,light);dot(x+1,y+2,r*.72,mid);
    }
  }else{
    shape('M7 98C94 97 117 25 164 45C207 68 154 125 139 77C158 94 174 62 152 61C123 58 97 128 7 98Z','#fff');
    shape('M12 113C80 134 137 91 160 116C187 150 128 179 129 137C143 154 161 131 144 128C117 122 62 154 12 113Z',light);
    shape('M42 74Q70 67 112 30Q91 75 42 74M38 155Q74 156 114 141Q91 166 38 155','#fff');
  }
  c.restore();
}
// Tint the card mount independently of the creature, which keeps its original colours.
const hues=[111,217,178,247,185,353,30,169,216,90,192,213,35,33,15,211,8,36,272,212,261,299,248,165,220,279,44,33,330,230,138,6,18,199,222,101,85,229,7];
for(const c of CrystalExpansion.units)palette[c.id]='hsl('+hues[c.id-43]+' 60% 44%)';
function sprite(c,i,x,y,width,height,flip=false,red=false){
  if(DuelArt.frames.get(i)?.kind==='unit'){
    const len=Math.min(width,height);
    if(DuelArt.paint(c,creatures,i,x,y,len,flip))return;
    // A readable placeholder on a slow or failed image request.
    c.save();c.translate(x,y);c.fillStyle='#13233e';c.strokeStyle='#edce84';
    c.beginPath();c.arc(0,0,len*.41,0,Math.PI*2);c.fill();c.stroke();
    c.fillStyle='#fff4c9';c.font='bold '+len*.47+'px system-ui';
    c.textAlign='center';c.textBaseline='middle';c.fillText(cards[i].name[0],0,0);c.restore();return;
  }
  if(!art.complete||!art.naturalWidth)return;
  if(i===MINION){
    c.save();c.translate(x,y);c.scale(width/40,height/40);
    c.fillStyle=flip?'#fa6657':'#21baff';c.strokeStyle='#18264b';c.lineWidth=2;
    c.beginPath();c.moveTo(0,-17);c.lineTo(12,-3);c.lineTo(10,8);c.lineTo(0,14);
    c.lineTo(-10,8);c.lineTo(-12,-3);c.closePath();c.fill();c.stroke();
    c.fillStyle=flip?'#ffdb95':'#bdffff';c.beginPath();c.moveTo(0,-14);c.lineTo(8,-4);c.lineTo(-8,-4);c.fill();
    c.fillStyle='#112449';c.beginPath();c.roundRect(-9,-2,18,9,4);c.fill();
    c.fillStyle='#fff';for(const dx of [-5,3])c.fillRect(dx,0,2.6,4);
    c.restore();return;
  }
  if(i===SHADE||i===PRIEST){
    c.save();
    c.filter=i===SHADE?'hue-rotate(63deg) brightness(.78)':'hue-rotate(-65deg) brightness(1.25)';
    sprite(c,i===SHADE?1:4,x,y,width,height,flip);
    c.restore();
    if(i===PRIEST){
      c.beginPath();c.ellipse(x,y-height*.39,width*.23,height*.06,0,0,Math.PI*2);
      c.strokeStyle='#fff795';c.lineWidth=width*.04;c.stroke();
    }
    return;
  }
  if(i>=19){
    c.save();
    c.filter=i===19?'hue-rotate(34deg) brightness(1.25)':'hue-rotate(144deg)';
    if(i===20){
      for(const d of [-1,1])sprite(c,0,x+d*width*.19,y+height*(d===1?.08:-.04),width*.62,height*.79,d===1);
    }else{
      const scale=i===21?.68:1;
      sprite(c,0,x,y,width*scale,height*scale,flip);
    }
    c.restore();return;
  }
  const r=rects[i],k=Math.min(width/r[2],height/r[3]);
  c.save();c.imageSmoothingQuality="high";c.translate(x,y);if(flip)c.scale(-1,1);
  if(red)c.filter='hue-rotate(150deg) saturate(1.6)';
  const dx=r[2]*k*(i===7?1.35:1);
  c.drawImage(art,...r,-dx/2,-r[3]*k/2,dx,r[3]*k);c.restore();
}
// One static ground layer over the old tiled floor. Keep the island rim visible.
function meadow(){
  const layer=document.createElement('canvas');
  const width=layer.width=630,height=layer.height=900,c=layer.getContext('2d');
  let seed=91;
  function random(){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return seed/4294967296;
  }
  const grass=c.createLinearGradient(0,0,0,height);
  grass.addColorStop(0,'#b4c650');grass.addColorStop(.45,'#9ebf52');grass.addColorStop(1,'#79ad50');
  c.fillStyle=grass;c.fillRect(0,0,width,height);
  // Broad patches of clover and two softly worn paths.
  for(let i=0;i<850;i++){
    const x=random()*width,y=random()*height,r=14+random()*72;
    const patch=c.createRadialGradient(x,y,0,x,y,r);
    const rgb=random()<.5?'#527e30':'#e9e76d';
    patch.addColorStop(0,rgb+'36');patch.addColorStop(1,rgb+'00');
    c.fillStyle=patch;c.fillRect(x-r,y-r,2*r,2*r);
  }
  for(const sign of [-1,1]){
    c.beginPath();c.moveTo(315,0);
    c.bezierCurveTo(315+sign*245,280,315+sign*245,620,315,900);
    for(const [line,alpha] of [[158,'12'],[130,'19'],[104,'25'],[82,'22']]){
      c.strokeStyle='#f4ca84'+alpha;c.lineWidth=line;c.stroke();
    }
  }
  const colors=['#41652224','#f1ef8e42','#fbec9828','#64963139','#eaf69a33'];
  for(let i=0;i<51000;i++){
    const x=random()*width,y=random()*height,l=1+random()*5;
    c.fillStyle=colors[i%colors.length];
    c.beginPath();c.ellipse(x,y,l,l*.46,random()*3,0,Math.PI*2);c.fill();
    if(i%76===0){
      c.fillStyle=i%3?'#fff7b1db':'#fffde6e0';
      for(let j=0;j<3;j++)c.fillRect(x+random()*10,y+random()*7,2.5,2);
    }
  }
  c.globalCompositeOperation='destination-in';
  for(const [dx,dy,edge] of [[width,0,.092],[0,height,.048]]){
    const fade=c.createLinearGradient(0,0,dx,dy);
    fade.addColorStop(0,'transparent');fade.addColorStop(edge*.5,'transparent');
    fade.addColorStop(edge,'black');fade.addColorStop(1-edge,'black');
    fade.addColorStop(1-edge*.5,'transparent');fade.addColorStop(1,'transparent');
    c.fillStyle=fade;c.fillRect(0,0,width,height);
  }
  return layer;
}
const ground=meadow();
function resize(){
  if(!game)return;
  const d=Math.max(2,Math.min(devicePixelRatio,2.5));w=board.clientWidth;h=board.clientHeight;
  board.width=Math.round(w*d);board.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0);
  cw=w/W;ch=h/H;size=Math.min(cw,ch);stamp='';dirty=true;
}
let problem=false;
function note(t,error=false){message=t;problem=error;until=performance.now()+2100}
function targetName(u){
  if(u.hp<=0)return '対象消失';
  if(u.hidden&&u.s)return '対象指定';
  if(u.type==='base')return '本陣';
  if(u.type==='gem')return u.s&&!u.known?'未偵察の晶石':cards[u.id].name+'の晶石';
  return cards[u.id].name;
}
function spellTarget(e){
  const target=e.target||e.source;
  if(target)return '→ '+targetName(target);
  if(e.parent)return '→ '+cards[e.parent.id].name;
  const c=cards[e.id];
  if(c.radius)return '指定範囲 · 半径'+c.radius;
  if(c.limit)return '墓地 · '+e.chosen.length+'枚';
  if(c.enchant)return '自軍のエンチャント';
  if(c.select)return '→ '+cards[e.relic.id].name;
  if(e.id===132)return '両軍のエンチャント';
  if(c.global)return ({111:'自分の手札',112:'自分の山札',113:'自分の本陣',114:'敵の山札',115:'味方の小型部隊',116:'敵の飛行部隊',120:'墓地と山札'})[e.id];
  if(e.id===MILL)return '相手の山札';
  if(e.id===COLLAPSE)return '両軍の全ユニット';
  return c.kind;
}
function castingTime(e){
  const remain=Math.max(0,Math.ceil((e.due-game.t)*20-1e-8)/10);
  return remain?remain.toFixed(1)+'秒':'待機';
}
function castingQueue(){
  const stack=game.stack;
  return stack.slice(-3).reverse().map((e,i)=>{
    const time=castingTime(e);
    const next=stack[stack.length-2];
    const tail=!i&&next?'<em>'+(next===e.parent?'':' · 次 '+cards[next.id].name)+
      (stack.length>2?' ＋'+(stack.length-2):'')+'</em>':'';
    const more=i===2&&stack.length>3?' ＋'+(stack.length-3):'';
    const progress=Math.min(100,Math.max(0,Math.floor((game.t-e.at)/(e.due-e.at)*100)));
    return '<div class="'+(e.s?'red':'blue')+'"><span>'+(e.s?'敵':'自')+' 詠唱　'+cards[e.id].name+'　'+time+
      '</span><small>'+(e.paid?'支払済 ':'')+spellTarget(e)+tail+more+'</small><i style="width:'+progress+'%"></i></div>';
  }).join('');
}
function cardProblem(c){
  if(!c)return '';
  const p=game.players[0];
  if(!c.spell&&mode){
    if(game.gems(0).length>=Battle.GEM_LIMIT)return '晶石は4個まで · 召喚に切替可';
    const wait=secondsLeft(p.ready-game.t);
    return wait?'晶石化まであと'+wait+'秒':'';
  }
  if(c.response&&game.stack.at(-1)?.s!==1)return '相手の詠唱中に使えます';
  const cost=game.cost(0,c.id);
  if(Math.floor(p.mana+1e-8)<cost){
    if(cost>game.cap(0))return 'マナ上限が不足 · 必要 '+cost+(c.spell?'':' · 晶石化は無料');
    return 'マナが'+(cost-Math.floor(p.mana))+'不足しています';
  }
  if(c.select&&!game.removable(0,c.id).length)return '対象の効果がありません';
  if(c.enchant||c.id===132)return game.relicSpell({s:0,id:c.id},true);
  if(c.gear&&!game.units.some(u=>game.validTarget(0,c.id,u)))return '先に味方ユニットを召喚してください';
  if(!c.spell&&game.troops(0).length>=9)return '召喚は同時に9体まで';
  if(Battle.isRevival(c.id)&&game.troops(0).length>=9)return '召喚上限9体に達しています';
  if(c.limit&&!game.graveChoices(0,c.id).length)return '墓地に対象がありません';
  return '';
}
const collection=Decks.load();
function start(){
  const fromTitle=!game;
  dashboard.key='';
  forming=false;held=null;
  game=new Game(opening,level,Date.now(),collection.active.ids);
  $('#editDeck').title=collection.active.name;
  $('#editDeck').setAttribute('aria-label','デッキ編集 · '+collection.active.name);
  pick=-1;selected=drag=null;mode=false;fx=[];until=0;acc=0;
  if(fromTitle){
    $('#titleScreen').hidden=true;
    $('main').hidden=false;
    resize();last=performance.now();
    frameId=requestAnimationFrame(frame);
  }
  aim=source=null;resume=false;stamp='';handKey='';dirty=true;sync();
}
function dashboard(c){
  const title=c?.name||collection.active.name;
  const key=[title,c?.id,selected&&game.attackPower(selected),selected?.gearCount,selected?.bows,selected?.stride,selected?.hp,selected?.growth,selected?.weakened,selected?.max,game.beforeStart,game.paused,game.history[0]?.text,game.history[0]?.time,game.history.length].join('|');
  if(key===dashboard.key)return;
  dashboard.key=key;
  $('#phase').textContent=c?(c.spell?(c.family||'魔法')+'  /  詠唱 '+game.castSeconds(0,c.id)+'秒':'攻撃 '+(selected?game.attackPower(selected):c.atk)+'　耐久 '+(selected?selected.hp+'/'+selected.max:c.hp)+'　速度 '+(selected?+game.speed(selected).toFixed(2):c.speed)):
    game.beforeStart?'開戦準備  /  40 CARDS':game.paused?'一時停止':'交戦中';
  $('#unitName').textContent=title;
  $('#unitInfo').textContent=c?.info||(game.beforeStart?(Decks.tactic(collection.active)||'下側の自陣に召喚。速攻なら中央の中立エリアにも召喚できます。準備ができたら「開始」を押してください。'):'駒を敵に重ねて攻撃、味方に重ねて護衛。待機中の部隊は「進撃」で前線へ。');
  const artId=c?.id??8;
  $('#portrait').innerHTML='<canvas data-art="'+artId+'" width="120" height="120"></canvas>';
  Decks.repaint();
  $('#history').innerHTML=historyMarkup(game.history.slice(0,5));
}
function historyMarkup(entries){
  return entries.length?entries.map(e=>
    '<li><span>'+Math.floor(e.time/60)+':'+String(e.time%60).padStart(2,'0')+'</span><b class="'+(e.s?'red':'blue')+'">'+(e.s?'敵軍':'自軍')+'</b>'+e.text+'</li>').join(''):
    '<li>相手の本陣を破壊するか、山札切れに追い込むと勝利。</li>';
}
// Keep the most useful recent outcome visible even when a resolution follows it.
function recentOutcome(){
  let best=null,score=0;
  for(const e of game.history){
    if(game.t-e.at>2)break;
    const priority=e.kind==='loss'?(e.s?4:e.spell?6:5):e.kind==='cancel'||e.kind==='fizzle'||e.kind==='revive'||e.kind==='field'?3:e.kind==='block'?2:e.kind==='damage'?1:0;
    if(priority>score){best=e;score=priority}
  }
  return best;
}
function sync(){
  if($('#gravePanel').open)openGrave.refresh?.();
  const p=game.players[0],m=Math.floor(p.mana),cap=game.cap(0);
  const top=game.stack.at(-1),incoming=top?.s===1;
  syncEffects();
  const key=[p.hand.join(','),m,pick,mode,incoming,game.world(127),!!game.field(0,123)].join('|');
  if(key!==handKey){
    handKey=key;
    $('#hand').replaceChildren(...p.hand.map((id,i)=>{
      if(id==null){
        const empty=document.createElement('div');
        empty.className='card emptySlot';
        empty.innerHTML='<canvas></canvas><span>空き</span><small>　</small>';
        return empty;
      }
      const c=cards[id],cost=game.cost(0,id),b=document.createElement('button');
      b.className='card'+(pick===i?' picked':'')+(cost>m&&(c.spell||!mode)?' low':'');
      b.dataset.i=i;b.style.setProperty('--tint',palette[id]);
      b.onclick=e=>{if(e.detail===0)choose(i)};
      if(c.spell){
        b.classList.add('magic');
        if(c.permanent)b.classList.add(c.enchant?'emerald':'amber');
        b.setAttribute('aria-label',c.name+' '+(c.family||'魔法')+' コスト'+cost+' '+c.info);
        b.innerHTML='<canvas width="200" height="200"></canvas><b>'+cost+'</b><span>'+c.name+'</span><small>'+(c.enchant?'結界 ':c.gear?'装備 ':'✦ ')+game.castSeconds(0,id)+'秒</small>';
        if(incoming&&c.response&&m>=cost){
          b.classList.add('response');
          b.lastElementChild.textContent='対応 '+game.castSeconds(0,id)+'秒';
          b.setAttribute('aria-label','対応可能 '+b.getAttribute('aria-label'));
        }
        spellArt(b.firstChild.getContext("2d"),id,200);
        return b;
      }
      b.setAttribute('aria-label',c.name+' コスト'+c.cost+' 攻撃'+c.atk+' 耐久'+c.hp+' 速度'+c.speed);
      b.innerHTML='<canvas width="200" height="200"></canvas><b>'+c.cost+'</b><span>'+c.name+'</span><small><em>⚔'+c.atk+'</em><em>♥'+c.hp+'</em><em>»'+c.speed+'</em></small>';
      if(canSummonNeutral(c,mode))b.classList.add('haste');
      if(DuelArt.frames.has(id))b.classList.add('illustrated');
      sprite(b.firstChild.getContext('2d'),id,104,107,192,181);
      return b;
    }));
  }
  const t=secondsLeft(MATCH_SECONDS-game.t),wait=secondsLeft(p.ready-game.t);
  if(selected?.hp<=0)selected=null;
  const info=pick>=0?cards[p.hand[pick]]:null;
  if(matchMedia('(orientation:landscape) and (min-height:560px)').matches)dashboard(info||cards[selected?.id]);
  if(source&&source.hp<=0){source=null;note('対象を選び直してください',true)}
  const spell=currentSpell(),freeze=secondsLeft(p.freeze-game.t);
  const drop=drag?.moved&&info&&!spell?boardCell(drag):null;
  const issue=(drop&&deploymentIssue(info,drop))||cardProblem(info);
  const canReply=incoming&&p.hand.some(id=>cards[id]?.response&&game.cost(0,id)<=m);
  const feedback=now<until,warning=feedback?problem:!!issue;
  const outcome=recentOutcome();
  const tip=drag?.moved&&spell?dragHelp(spell):
    drop?issue||(mode?'自陣に晶石化':home(0,drop.y)?'自陣に召喚':'中立エリアに速攻召喚'):
    feedback?message:forming?(held?cards[held.id].name+' → 光る範囲の空き位置へ':'青の味方か晶石を選び、空き位置へ。完了で戻る'):
    issue||(source?'移設先の空き位置を選択':aim?'範囲を確認 · 空振りでも消費':
    info?(mode?'晶石化 · 耐久'+info.hp+' · '+info.crystal:info.spell?game.castSeconds(0,info.id)+'秒 · '+info.info:info.info):
    selected?describePlan(selected):canReply?'緑枠の魔法で対応できます':
    top&&outcome?.kind==='loss'?(outcome.s?'敵軍':'自軍')+'｜'+outcome.text:
    game.t===0?collection.active.name+' · 自陣に召喚 · 速攻は中央も可':game.paused?'停止中 · 味方→敵で攻撃予約':'味方を選択して移動・防衛・攻撃');
  const cooldown=secondsLeft(p.swapAt-game.t);
  const count=p.hand.filter(id=>id!=null).length;
  const draw=game.result!==null?'対戦終了':count>=Battle.HAND_LIMIT?'手札満杯':
    (p.deck.length?'補充 ':'敗北まで ')+secondsLeft(game.nextDraw-game.t)+'秒';
  const gems=game.gems(0).length,bonus=Math.round(game.manaBonus(0)*100),growth=game.capWait();
  const rival=game.players[1],rivalCount=rival.hand.filter(id=>id!=null).length;
  const queue=castingQueue(),nextTarget=game.queuedTarget(selected);
  const recap=queue?null:outcome;
  const code=[queue,recap?.text,recap?.s,warning,canReply,feedback,game.troops(0).length,rivalCount,Math.floor(rival.mana),rival.deck.length,rival.grave.length,p.deck.length,p.grave.length,gems,bonus,growth,draw,count,game.canRedraw(0),game.beforeStart,cooldown,forming,game.canArrange(),t,wait,cap,Math.floor(p.mana*20),game.paused,nextTarget?.key,game.players[0].base.hp,game.players[1].base.hp,tip,mode,selected?.key,selected?.guard,pick,freeze,!!aim].join('|');
  if(code===stamp)return;
  stamp=code;
  $('#stack').hidden=!queue;
  $('#recap').hidden=!recap;
  if(recap){
    const txt=(recap.s?'敵軍':'自軍')+'｜'+recap.text;
    if($('#recap').textContent!==txt){$('#recap').textContent=txt;$('#recap').className=recap.s?'red':'blue'}
  }
  if(queue!==sync.queue){$('#stack').innerHTML=queue;sync.queue=queue}
  $('#tax').hidden=top?.id!==TAX||top.s!==1||!!top.paid;
  $('#editDeck').hidden=!game.beforeStart;
  $('#redraw').hidden=!game.canRedraw(0)||forming;
  $('#arrange').hidden=!game.canArrange();
  $('#arrange').textContent=forming?'完了':'布陣';
  $('#arrange').classList.toggle('active',forming);
  $('footer').classList.toggle('forming',forming);
  $('#summon').hidden=$('#gem').hidden=!!spell||forming;
  $('#swap').hidden=pick<0;
  $('#swap').disabled=cooldown>0||!p.deck.length;
  $('#swap').textContent=!p.deck.length?'山札なし':cooldown?'交換 '+cooldown+'秒':'交換';
  $('#drawTime').textContent=draw;
  $('#library').textContent='山札 '+p.deck.length;
  $('#rival').textContent='◆ '+Math.floor(rival.mana)+'/'+cap+'　手札 '+rivalCount+'　山札 '+rival.deck.length;
  $('#myGrave').textContent='墓地 '+p.grave.length;
  $('#theirGrave').textContent='墓地 '+rival.grave.length;
  $('#library').classList.toggle('red',!p.deck.length);
  $('#cancel').hidden=!spell;
  $('#cast').textContent=spell?.select?'効果選択':spell?.limit?'墓地選択':'発動';
  $('#cast').hidden=!(aim||spell?.id===18||globalSpell(spell));
  $('#meter').classList.toggle('frozen',freeze>0);
  $('#meter').dataset.freeze='回復停止 '+freeze+'秒';
  $('#march').hidden=!!spell||forming||pick>=0||!!selected||!game.troops(0).length;
  $('#guard').hidden=!selected;
  $('#cancelTarget').hidden=!nextTarget;
  $('#hint').classList.toggle('queued',!!nextTarget&&!feedback);
  $('#guard').textContent=selected?.guard?'解除':'防衛';
  $('#guard').setAttribute('aria-pressed',String(!!selected?.guard));
  $('#enemy').textContent=game.players[1].base.hp;$('#mine').textContent=p.base.hp;
  $('time').textContent='0'+Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
  $('#count').textContent=m+'/'+cap;
  $('#count').style.color=p.mana>cap?'#ffe782':'';
  $('#growth').textContent=growth?'↑'+growth+'秒':'MAX';
  $('#growth').title=growth?'マナ上限上昇まであと'+growth+'秒':'マナ上限は最大です';
  $('#income').textContent=p.mana>cap?'上限超過 · 回復停止':'晶石 '+gems+'/'+Battle.GEM_LIMIT+' ＋'+bonus+'%';
  $('#meter').innerHTML=Array.from({length:cap},(_,i)=>'<i class="'+(i<m?'on':i===m?'part':'')+'"></i>').join('');
  $('#meter').style.setProperty('--p',((p.mana-m)*100)+'%');
  $('#run').textContent=game.paused?(game.t?'▶ 再開':'▶ 開始'):'Ⅱ 停止';
  $('#summon').className=mode?'':'active';$('#gem').className=mode?'active':'';
  $('#gem').setAttribute('aria-disabled',String(gems>=Battle.GEM_LIMIT));
  $('#gem').textContent=gems>=Battle.GEM_LIMIT?'晶石満杯':'晶石化'+(wait?' '+wait+'s':'');
  $('#hint').classList.toggle('problem',warning);
  $('#hint').classList.toggle('ready',!!canReply&&!feedback&&!info&&!selected);
  $('#hint').textContent=tip;
}
function label(text,x,y,color,font=13){
  ctx.font='bold '+font+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.lineWidth=3;ctx.strokeStyle='#071327';ctx.strokeText(text,x,y);ctx.fillStyle=color;ctx.fillText(text,x,y);
}
function describePlan(u){
  const pending=game.queuedTarget(u);
  if(pending){
    const status=u.windup?'攻撃準備':u.bound>game.t?'拘束':u.next>game.t?'疲労':'';
    const wait=status?status+' '+secondsLeft(u.next-game.t)+'秒\n':game.blocker(u)?'足止め中\n':'';
    return wait+'次 → '+targetName(pending);
  }
  const stats=u.gearCount||game.attackPower(u)!==cards[u.id].atk||u.max!==cards[u.id].hp?'攻'+game.attackPower(u)+' 耐'+u.hp+'/'+u.max+' · ':'';
  if(u.windup)return '攻撃準備 · '+secondsLeft(u.next-game.t)+'秒';
  if(u.next>game.t)return '疲労中 · '+secondsLeft(u.next-game.t)+'秒';
  if(u.sleep>game.t)return '召喚酔い · 迎撃のみ';
  const plan=game.plan(u),v=plan.patient||plan.attack||plan.target;
  const name=v?targetName(v):'';
  if(plan.patient){
    const wait=secondsLeft(u.heal-game.t);
    return stats+(plan.route?'追従':'回復')+(wait?'（あと'+wait+'秒）':'')+' → '+name;
  }
  if(plan.escort)return '護衛中 · '+(plan.escort.type==='base'?'本陣':cards[plan.escort.id].name);
  const action=plan.blocked?'経路を再探索中':plan.alternate?'空き位置へ移動':plan.spacing?'間隔を調整中':plan.cancel?'移動先を確認':plan.attack?'攻撃':plan.target?'追跡':plan.route?(u.guard?'守備位置へ移動':'移動'):u.guard?'防衛':'待機';
  return stats+'射程'+game.range(u)+' · '+action+(v?' → '+name:plan.route?' → 指定地点':'');
}
// Check only visible blockers for the preview. Game.place checks every unit on release.
function deploymentIssue(card,pos){
  const area=zoneError(0,card,mode,pos.x,pos.y);
  if(area)return area;
  return game.units.some(v=>v.hp>0&&(!v.s||!v.hidden)&&
    Math.hypot(pos.x-v.x,pos.y-v.y)<Battle.GAP-1e-8)?'空いている位置を選択':'';
}
function drawTerritory(card){
  const top=HOME_ROWS*ch,bottom=(H-HOME_ROWS)*ch;
  const forward=canSummonNeutral(card,mode);
  const intro=game.beforeStart&&!selected&&!game.troops(0).length&&!game.gems(0).length;
  ctx.save();
  if(card||intro){
    ctx.fillStyle='#961f3430';ctx.fillRect(0,0,w,top);
    ctx.fillStyle=forward?'#ffcf405c':card?'#16213d38':'#fff4b010';
    ctx.fillRect(0,top,w,bottom-top);
    ctx.fillStyle=mode?'#bd84ff64':'#00baff48';ctx.fillRect(0,bottom,w,h-bottom);
  }
  ctx.setLineDash([6,5]);ctx.lineWidth=card||intro?1.6:1;
  ctx.strokeStyle=forward?'#ffe997':card||intro?'#fffbd6cc':'#fffbd654';
  for(const y of [top,bottom]){
    ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();
  }
  if(intro){
    const font=Math.min(15,Math.max(11,size*.28));
    const ready=card&&!cardProblem(card);
    label('敵陣',w/2,top-.55*ch,'#ffd9d9',font);
    label(forward&&ready?'中立エリア · 召喚可':card&&!forward?'中立エリア · 配置不可':'中立エリア · 速攻のみ',w/2,h/2,'#fff1b0',font);
    label(mode?'自陣 · 晶石化':ready?'自陣 · 召喚可':'自陣 · 召喚・晶石化',w/2,bottom+.62*ch,'#cffaff',font);
  }
  ctx.restore();
}
function drawQueuedTarget(unit,target){
  const a=unit.screen,b=target.screen;
  const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;
  const bend=Math.min(size*.85,len*.22);
  const mx=(a.x+b.x)/2-dy/len*bend,my=(a.y+b.y)/2+dx/len*bend;
  ctx.save();ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(mx,my,b.x,b.y);
  ctx.setLineDash([size*.13,size*.13]);
  ctx.strokeStyle='#271034';ctx.lineWidth=5;ctx.stroke();
  ctx.strokeStyle='#e4a1ff';ctx.lineWidth=2.5;ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();ctx.arc(b.x,b.y,size*.47,0,Math.PI*2);
  ctx.lineWidth=5;ctx.strokeStyle='#361342';ctx.stroke();
  ctx.lineWidth=2.5;ctx.strokeStyle='#e4a1ff';ctx.stroke();
  ctx.restore();
}
function draw(){
  ctx.clearRect(0,0,w,h);ctx.drawImage(ground,0,0,w,h);
  const spell=currentSpell();
  const visible=game.units.filter(u=>!u.s||!u.hidden);
  function circle(p,r,fill,stroke){
    ctx.beginPath();ctx.ellipse(X(p.x),Y(p.y),r*cw,r*ch,0,0,Math.PI*2);
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    ctx.strokeStyle=stroke;ctx.lineWidth=1.6;ctx.stroke();
  }
  const targets=MagicFX.telegraph(visible);
  for(const z of game.zones){
    const r=cards[POISON].radius,x=X(z.x),y=Y(z.y);
    circle(z,r,'#8620af55','#f4bdff');
    ctx.save();ctx.clip();
    for(let i=0;i<10;i++){
      const t=reduced.matches?0:game.t;
      ctx.beginPath();
      ctx.arc(x+cw*1.5*Math.sin(i*4+t*.4),y+ch*1.4*Math.cos(i*7+t),size*(.24+i%3*.16),0,2*Math.PI);
      ctx.fillStyle='#ce78ff35';ctx.fill();
    }
    ctx.restore();
    ctx.beginPath();ctx.ellipse(x,y,r*cw,r*ch,0,-Math.PI/2,Math.PI*(2*(z.end-game.t)/6-.5));
    ctx.lineWidth=3;ctx.strokeStyle='#edff8b';ctx.stroke();
  }
  const placing=!spell&&pick>=0?cards[game.players[0].hand[pick]]:null;
  if(!forming&&!source&&!spell)drawTerritory(placing);
  if(forming||source||placing){
    const top=source?0:forming&&held?.type==='unit'?6:canSummonNeutral(placing,mode)?HOME_ROWS:H-HOME_ROWS;
    if(forming||source){
      ctx.fillStyle=mode?'#bd84ff64':'#00c7ff48';
      ctx.fillRect(0,top*ch,w,h-top*ch);
    }
    for(const u of visible){
      if(u===held||u===source)circle(u,.48,'#ffd36442','#ffe578');
      else if(u.y+1.5>top)circle(u,Battle.GAP,'#54163836','#ffbdb296');
    }
  }else if(spell){
    const center=drag?.moved?boardCell(drag):aim;
    if(spell.radius&&center){
      circle(center,spell.radius,spell.id===POISON?'#8620af77':'#ff8c2877','#fff396');
      circle(center,.07,'#fff396','#723a12');
    }
    if(spell.id===COLLAPSE)for(const u of visible){
      if(u.type==='unit')circle(u,.49,'#f5274144','#ffcc8b');
    }
    if(spell.id===13)for(const u of visible){
      if(u.s&&u.type==='unit')circle(u,.5,'#9befff55','#edffff');
    }
    for(const u of visible)if(game.validTarget(0,spell.id,u))circle(u,.49,'#9c4cff66','#f6dbff');
  }else if(selected){
    for(const u of visible)if(!u.s&&u.type!=='unit'&&u.muted<=game.t)
      circle(u,u.type==='gem'?2:1,'#00b57438','#92ffd6');
  }
  // Spell effects stay on the impact frame during a tactical pause.
  for(const e of fx)if(e.spell)e.born=now-(game.t-e.at)*2000;
  fx=fx.filter(e=>now-e.born<800);
  const plans=new Map();
  for(const u of visible){
    u.screen={x:X(u.x),y:Y(u.y)};
    if(u===selected)plans.set(u,game.plan(u));
    else if(u.type==='unit'&&u.next>game.t&&u.next-game.t<=.21)plans.set(u,game.plan(u));
  }
  if(selected){
    const plan=plans.get(selected),pending=game.queuedTarget(selected);
    // Red denotes the committed attack. The violet line can change independently.
    const preview=pending&&!selected.windup&&(plan.attack===pending||plan.target===pending);
    CombatView.tactics(selected,preview?{...plan,attack:null,target:null}:plan);
    if(selected.bows)circle(selected,game.range(selected),null,'#7efde0');
    if(pending&&visible.includes(pending))drawQueuedTarget(selected,pending);
  }
  for(const u of visible){
    const {x,y}=u.screen;
    const plan=plans.get(u);
    if(targets.has(u)){
      // A solid marker at the feet tracks a moving target even under another spell.
      ctx.save();ctx.beginPath();ctx.ellipse(x,y+size*.28,size*.44,size*.18,0,0,Math.PI*2);
      ctx.lineWidth=5;ctx.strokeStyle='#192036';ctx.stroke();
      ctx.lineWidth=3;ctx.strokeStyle=targets.get(u);ctx.stroke();ctx.restore();
    }
    const gem=u.type==='gem',base=u.type==='base',id=game.visible(u,0);
    ctx.beginPath();ctx.ellipse(x,y+size*.32,size*.42,size*.13,0,0,2*Math.PI);
    ctx.fillStyle='#30261463';ctx.fill();
    if(selected===u){ctx.strokeStyle='#16fdff';ctx.lineWidth=4;ctx.stroke()}
    const illustrated=u.type==='unit'&&DuelArt.frames.has(id);
    const track=illustrated?DuelArt.motion(u,game.t,game.paused,reduced.matches,Battle.flying(u)):null;
    if(track?.moving)DuelArt.trail(ctx,track,x,y+size*(track.air?0:.05),size);
    const scale=1+Math.min(.16,u.growth*.05);
    const passing=u.crossing&&!game.free(u.x,u.y,u);
    if(passing)ctx.globalAlpha=.68;
    const flip=track?track.flip:!!u.s&&!gem&&!base;
    if(!DuelArt.paintActor(ctx,poses,u,game.t,reduced.matches,x,y,size*scale,unitPoses)){
      const pose=CombatView.pose(u,plan);
      sprite(ctx,base?8:gem?7:id,pose.x,pose.y+size*(.08-(track?.lift||0)),
        base?cw*1.27:cw*.98*scale,ch*.84*scale,flip,!!u.s&&(gem||base));
    }
    if(passing)ctx.globalAlpha=1;
    if(!illustrated)CombatView.anticipation(u,plan);
    else if(!reduced.matches&&u.windup&&u.next>game.t&&u.next-game.t<=.2)
      circle(u,.28+(u.next-game.t),null,palette[id]);
    if(gem){
      ctx.beginPath();ctx.arc(x,y+size*.12,size*.216,0,Math.PI*2);
      ctx.fillStyle=u.s?'#730c2777':'#06295b55';ctx.fill();
      if(id===null)label('?',x,y+size*.09,'white',size*.43);
      else{
        sprite(ctx,id,x,y+size*.13,size*.56,size*.52);
        if(u.s)label('◉',x+size*.31,y+size*.19,'#fff295',Math.max(9,Math.min(14,size*.27)));
      }
    }
  }
  for(const e of fx){
    if(e.spell&&MagicFX.impact(e,(now-e.born)/800))continue;
    if(e.type==='strike'&&e.from?.id===5&&poses.naturalWidth&&!reduced.matches){
      DuelArt.breath(ctx,X(e.from.x),Y(e.from.y),X(e.x),Y(e.y),size,e.flip??!!e.from.s,now-e.born);
    }else if(e.type==='strike'&&DuelArt.frames.has(e.from?.id)){
      const id=e.from.id;
      if(!reduced.matches)DuelArt.strike(ctx,X(e.from.x),Y(e.from.y),X(e.x),Y(e.y),
        size,now-e.born,cards[id].range>1,palette[id]);
    }else CombatView.effect(e);
  }
  MagicFX.badges(visible);
  // Bars and state icons are painted over particles, including on adjacent cells.
  for(const u of visible){
    const {x,y}=u.screen,base=u.type==='base';
    const len=size*(u.id===MINION?.52:.76),yy=y-ch*(u.id===MINION?.37:.44);
    // Compact just the bars on short screens. Keep labels at full size.
    const compact=u.type==='unit'&&size<56;
    if(compact){
      ctx.save();ctx.translate(0,yy);ctx.scale(1,Math.max(.63,size/56));ctx.translate(0,-yy);
    }
    ctx.fillStyle='#10142b';ctx.fillRect(x-len/2-1,yy-1,len+2,7);
    ctx.fillStyle=u.s?'#ff3449':'#009dff';ctx.fillRect(x-len/2,yy,len*u.hp/u.max,5);
    ctx.fillStyle='#ffffff70';ctx.fillRect(x-len/2,yy,len*u.hp/u.max,1.5);
    if(u.type==='gem'&&(u.id===20||u.id===5)&&(!u.s||u.known)){
      ctx.fillStyle='#062131';ctx.fillRect(x-len/2-1,yy+5,len+2,5);
      ctx.fillStyle=u.muted>game.t?'#bbc1cc':'#72fff4';
      ctx.fillRect(x-len/2,yy+6,len*u.production/(u.id===5?4:PRODUCTION),3);
      if(u===held)label('選択',x,y+size*.35,'#ffe578',11);
    }
    if(u.type==='unit'&&u.id!==MINION)CombatView.gauge(u,x-len/2,yy+6,len*.72,u===selected);
    if(compact)ctx.restore();
    if(!base)label(u.hp,x+len*.39,yy+4,'white',Math.max(11,size*.23));
    if(u.hidden)label('潜',x-size*.28,y+size*.26,'#e3afff',11);
    if(u.spring)label('泉',x-size*.32,y-size*.12,'#acfff8',12);
    if(!base&&(u.weakened||u.growth||u.max>cards[u.id].hp))label(u.weakened?'↓':'↑',x-size*.32,y-size*.13,u.weakened?'#ffb7ae':'#fff28e',15);
    if(u.gearCount)label('◆'+u.gearCount,x-size*.31,y-size*.19,'#ffdc80',Math.max(10,Math.min(14,size*.22)));
    if(u.link||u.reach||u.bows)label((u.link?'絆':'')+(u.reach||u.bows?'達':''),x,y+size*.27,'#fff8ba',11);
    if(u.bound>game.t)label('縛'+secondsLeft(u.bound-game.t),x+size*.2,y,'#ffaaff',12);
    else if(u.windup)label('!',x+size*.32,y-size*.1,'#ffab72',16);
    else if(u.next>game.t)label('休',x+size*.32,y-size*.1,'#d0d9ff',11);
    else if(u.escort)label('護',x+size*.32,y-size*.1,'#9effce',11);
    if(u.guard)label('守',x-size*.31,y+size*.24,'#9effce',13);
    if(u.shield>game.t||u.muted>game.t){
      const block=u.shield>game.t;
      label((block?'盾'+u.blocks+'·':'封')+secondsLeft((block?u.shield:u.muted)-game.t),x+size*.17,y+size*.29,block?'#7bfaff':'#ffb6ff',12);
    }
  }
  const stacks=new Map();
  for(const e of fx){
    if(!e.value)continue;
    const cell=e.x+','+e.y;
    if(!stacks.has(cell))stacks.set(cell,new Map());
    const group=stacks.get(cell);
    const key=e.type==='hit'?'hit:'+e.spell+':'+e.caster:e.type;
    const previous=group.get(key);
    if(previous&&previous.key===e.key&&e.type==='hit')group.set(key,{...e,value:'−'+(+previous.value.slice(1)+ +e.value.slice(1))});
    else group.set(key,e);
  }
  for(const group of stacks.values()){
    if(group.has('blast'))group.delete('reveal');
    const rows=[...group.values()].slice(-3);
    const magic=rows.some(e=>e.spell);
    for(const [row,e] of rows.entries()){
      const k=(now-e.born)/800,x=X(e.x),y=Y(e.y);
      ctx.globalAlpha=Math.min(1,(1-k)*2);
      const color=e.type==='spell'?'#f6c7ff':e.type==='heal'?'#73ffc4':e.type==='hit'?'#ffdc99':'#fff1a3';
      const drift=reduced.matches?0:k*10;
      const py=magic?y+(y>h-size*.6-10?-.61:.61)*size-row*15-drift:
        Math.max(10+(rows.length-1)*14,y+size*.24-drift)-row*14;
      const text=e.spell===POISON&&e.type==='hit'?'毒 '+e.value:e.value;
      const pad=Math.min(65,text.length*7+3);
      label(text,Math.max(pad,Math.min(w-pad,x)),Math.max(10,Math.min(h-9,py)),color,13);
      ctx.globalAlpha=1;
    }
  }
  if(drag?.moved){
    const pos=boardCell(drag);
    if(!pos)return;
    const target=drag.lock?.hp>0?drag.lock:null;
    const pt=target?.screen||{x:X(pos.x),y:Y(pos.y)};
    ctx.save();
    ctx.strokeStyle='#092139';ctx.lineWidth=5;
    ctx.beginPath();ctx.arc(pt.x,pt.y,size*(spell?.radius ? .14 : .47),0,Math.PI*2);ctx.stroke();
    const denied=placing&&(deploymentIssue(placing,pos)||cardProblem(placing));
    if(placing&&!mode&&!denied){
      const color=placing.enter==='sabotage'?'#ff986b':'#78fff1';
      for(const gem of game.crystalTargets(0,pos,placing.enter)){
        circle(gem,.46,null,color);
      }
    }
    ctx.strokeStyle=denied?'#ff6262':target||placing?'#7bffcc':'#fff';ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(pt.x,pt.y,size*(spell?.radius ? .14 : .47),0,Math.PI*2);ctx.stroke();
    ctx.restore();
  }
}
function boardCell(e){
  const r=board.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom)return null;
  const x=(e.clientX-r.left)*W/r.width-.5,y=(e.clientY-r.top)*H/r.height-.5;
  if(currentSpell()?.radius)return {x,y};
  return {x:Math.max(0,Math.min(W-1,x)),y:Math.max(0,Math.min(H-1,y))};
}
function globalSpell(spell){
  return spell?.global||spell?.id===MILL||spell?.limit||spell?.response||spell?.id===13||spell?.id===COLLAPSE;
}
function dragHelp(spell){
  if(!boardCell(drag))return '盤面にドラッグ · 盤外で離すと取消';
  if([15,BLINK].includes(spell.id)&&!source)return '移す対象を指定 → 空き位置へ';
  const reason=cardProblem(spell);if(reason)return reason;
  if(spell.radius)return '離して詠唱 · 空振りでも消費';
  if(globalSpell(spell)||spell.id===18||source||drag.lock?.hp>0)return spell.name+' · 離して詠唱';
  return '紫の対象に重ねてください';
}
// Keep the same moving target while the pointer stays still.
function trackTarget(e,spell){
  if(!boardCell(e)){drag.lock=null;return}
  if(spell.radius||globalSpell(spell)||spell.id===18||source)return;
  if(drag.lock&&Math.hypot(e.clientX-drag.lx,e.clientY-drag.ly)<6)return;
  const u=hit(e);
  drag.lock=game.validTarget(0,spell.id,u)?u:null;
  drag.lx=e.clientX;drag.ly=e.clientY;
}
function dropSpell(e,d,spell){
  const pos=boardCell(e);
  if(!pos){choose(-1);note('発動を取り消しました');return}
  if(spell.radius||globalSpell(spell)||spell.id===18||source){
    castAt(pos.x,pos.y);return;
  }
  const target=d.lock;
  if(!game.validTarget(0,spell.id,target)||!game.units.includes(target)){
    note(target?'対象がいなくなりました':spell.kind+'を指定してください',true);return;
  }
  if([15,BLINK].includes(spell.id)){source=target;until=0;return}
  castAt(target.x,target.y,target);
}
function hit(e){
  const visible=game.units.filter(u=>!u.s||!u.hidden);
  const r=board.getBoundingClientRect();
  let closest=null,best=Infinity;
  for(const u of visible){
    if(!u.screen)continue;
    const dx=Math.abs(e.clientX-r.left-u.screen.x)/cw,dy=Math.abs(e.clientY-r.top-u.screen.y)/ch;
    const d=dx*dx+dy*dy;
    if(d<=.25&&d<=best){closest=u;best=d}
  }
  return closest;
}
function choose(i){
  forming=false;held=null;
  aim=source=null;pick=i;selected=null;until=0;dirty=true;
  if(currentSpell())mode=false;
  sync();
}
function castAt(x,y,locked=null){
  const spell=currentSpell();
  if(!spell)return;
  if(spell.select){openEffects(1,spell);return}
  if(spell.limit){openGrave(spell.id===EXILE?1:0,spell);return}
  const error=game.cast(0,pick,x,y,source,locked);
  if(error){note(error,true);return}
  choose(-1);note(spell.name+' · 詠唱 '+game.castSeconds(0,spell.id)+'秒'+(game.paused?'（停止中）':''));
  if(game.result!==null)panel();
}
$('#cast').onclick=()=>{if(aim||currentSpell()?.id===18||globalSpell(currentSpell()))castAt(aim?.x,aim?.y)};
$('#cancel').onclick=()=>choose(-1);
$('#swap').onclick=()=>{
  const error=game.exchange(0,pick);
  if(error){note(error,true);return}
  const name=cards[game.players[0].hand[pick]].name;
  mode=false;choose(-1);note(name+' に交換しました');
};
$('#arrange').onclick=()=>{
  const enter=!forming;
  choose(-1);mode=false;forming=enter;dirty=true;sync();
};
function giveOrder(pos,unit){
  const target=unit?.s?unit:pos;
  const error=game.command(selected,target.x,target.y);
  until=0;
  if(error)note(error,true);
  else if(selected.escort)note('護衛を開始');
  dirty=true;sync();
}
function tap(e){
  const pos=boardCell(e);if(!pos)return;
  const {x,y}=pos;
  const u=hit(e);until=0;
  if(forming){
    if(u&&!u.s&&u.type!=='base')held=held===u?null:u;
    else{
      const error=game.arrange(held,x,y);
      if(error)note(error,true);else held=null;
    }
    dirty=true;sync();return;
  }
  const spell=currentSpell();
  if(spell){
    dirty=true;
    if(spell.radius)aim={x,y};
    else if(globalSpell(spell))castAt(x,y);
    else if(spell.id===18)note('「発動」でマナを前借り');
    else if([15,BLINK].includes(spell.id)&&game.validTarget(0,spell.id,u))source=u;
    else if([15,BLINK].includes(spell.id))castAt(x,y);
    else castAt(u?.x??x,u?.y??y);
  }else if(pick>=0){
    if(mode&&game.gems(0).length>=Battle.GEM_LIMIT){note('晶石は4個まで · 召喚するには「召喚」を選択');return}
    const err=game.place(0,pick,mode,x,y);
    if(err)note(err,true);else{pick=-1;mode=mode&&game.gems(0).length>=Battle.GEM_LIMIT;dirty=true;if(game.result!==null)panel()}
  }else if(u?.s===0&&u.id===MINION){
    note('ミニオンは自動で進軍します');
  }else if(u?.s===0&&u.type==='unit'){
    selected=selected===u?null:u;
    if(selected)note(cards[u.id].name+' · 移動先か攻撃する敵を指定');
  }else if(selected&&(!u||u.s)){
    giveOrder(pos,u);
  }else if(u){
    const id=game.visible(u,0);
    if(u.type==='gem'&&!u.s){
      const status=u.muted>game.t?'封印中':id===20?'生産まで'+secondsLeft(PRODUCTION-u.production)+'秒 · '+game.minions(0).length+'/4体':
        id===5?'砲撃まで'+secondsLeft(4-u.production)+'秒':cards[id].crystal;
      note(cards[id].name+' · '+status);
      return;
    }
    note((id===null?'未偵察の晶石':id===8?'本陣':cards[id].name)+' · 残り耐久 '+u.hp);
  }
  sync();
}
document.addEventListener('pointerdown',e=>{
  if(!game||!e.isPrimary||e.button!==0||document.querySelector('dialog[open]'))return;
  const b=e.target.closest('.card');
  if(!b&&e.target!==board)return;
  const unit=b?null:hit(e);
  drag={id:e.pointerId,sx:e.clientX,sy:e.clientY,card:!!b,unit,old:pick};
  // The hand buttons are replaced during selection and mana changes.
  const owner=b?$('#hand'):board;
  if(owner.hasPointerCapture(e.pointerId)||e.isTrusted)owner.setPointerCapture(e.pointerId);
  if(b){
    drag.i=+b.dataset.i;choose(drag.i);
    const press=drag;
    setTimeout(()=>{
      if(press!==drag||press.moved)return;
      const id=game.players[0].hand[press.i],c=cards[id];
      if(!c)return;
      const view=$('#preview');
      view.innerHTML=CardGuide.preview({...c,cost:game.cost(0,c.id)});
      Decks.repaint();view.hidden=false;
    },420);
  }
});
document.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  if(drag.moved||Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)>9){
    drag.moved=true;drag.clientX=e.clientX;drag.clientY=e.clientY;
    const spell=currentSpell();
    if(spell){
      if([15,BLINK].includes(spell.id)&&!drag.card&&game.validTarget(0,spell.id,drag.unit))source=drag.unit;
      trackTarget(e,spell);
      return;
    }
    if(forming){
      if(drag.unit&&!drag.unit.s&&drag.unit.type!=='base')held=drag.unit;
    }else if(!drag.card&&pick<0&&drag.unit?.type==='unit'&&drag.unit.id!==MINION&&!drag.unit.s)selected=drag.unit;
  }
});
document.addEventListener('pointerup',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const d=drag,spell=currentSpell();
  if(spell&&d.moved){
    trackTarget(e,spell);drag=null;dirty=true;
    dropSpell(e,d,spell);sync();return;
  }
  drag=null;
  if(d.card&&d.moved&&!boardCell(e)){
    choose(-1);note('配置を取り消しました');return;
  }
  if(forming){tap(e);return}
  if(!d.card&&pick<0&&d.unit?.id===MINION&&!d.unit.s){note('ミニオンは自動で進軍します');return}
  if(d.moved&&d.unit&&d.unit===selected&&pick<0){
    const pos=boardCell(e);
    if(pos)giveOrder(pos,hit(e));
    return;
  }
  if(!d.card&&!d.moved&&d.unit&&d.unit.hp>0&&d.unit.s===0&&d.unit.type==="unit"&&pick<0){selected=selected===d.unit?null:d.unit;until=0;return}
  if(d.card&&!d.moved){if(d.old===d.i)choose(-1);return}
  tap(e);
});
function abortDrag(e){
  if(!drag||e.pointerId!==undefined&&drag.id!==e.pointerId)return;
  const cancel=drag.card||drag.moved&&currentSpell();
  drag=null;dirty=true;
  if(cancel)choose(-1);
}
document.addEventListener('pointercancel',abortDrag);
window.addEventListener('blur',abortDrag);
$('#summon').onclick=()=>{mode=false;selected=null;until=0;if(pick<0)note('自陣に召喚 · 速攻は中立エリアも可')};
$('#gem').onclick=()=>{if(game.gems(0).length>=Battle.GEM_LIMIT){mode=true;choose(-1);note('晶石は4個まで · 召喚するには「召喚」を選択');return}mode=true;selected=null;until=0;if(pick<0)note('カードを選んで自陣に晶石を配置')};
$('#run').onclick=()=>{if(game.result===null){forming=false;held=null;game.beforeStart=false;game.formationOpen=false;game.paused=!game.paused;until=0;acc=0;dirty=true;sync()}};
$('#cancelTarget').onclick=()=>{
  if(!game.cancelTarget(selected))return;
  note('攻撃予約を取り消しました');dirty=true;sync();
};
$('#guard').onclick=()=>{
  if(!selected||game.result!==null)return;
  game.toggleGuard(selected);
  note(selected.guard?(selected.order?'移動先で防衛':'その場で迎撃します'):selected.order?'防衛解除 · 移動を継続':'防衛解除 · 待機');
  sync();
};
$('#tax').onclick=()=>{
  const paid=game.payTax(0);
  note(paid?'追加マナを支払いました':'支払いにはマナが2必要です',!paid);sync();
};
$('#march').onclick=()=>{
  const n=game.advanceArmy(0);
  note(n+'体に進撃を指示');dirty=true;
};
// Buttons stay in the two resource bars so even a large collection never covers the field.
function syncEffects(){
  if($('#effectPanel').open){
    openEffects.refresh?.();
    for(const t of document.querySelectorAll('#effectList [data-until]')){
      const remaining=secondsLeft(+t.dataset.until-game.t);
      const label=remaining?' · 封印 '+remaining+'秒':'';
      if(t.textContent!==label)t.textContent=label;
    }
  }
  for(const s of [0,1]){
    const tab=$(s?'#theirEffects':'#myEffects'),p=game.players[s];
    const shown=game.effects(s).filter(a=>!s||!a.owner?.hidden);
    tab.hidden=!shown.length;
    const waiting=shown.filter(a=>cards[a.id].gear&&!a.owner).length;
    const key=shown.map(a=>[a.id,a.muted>game.t,a.owner?.key].join(':')).join('/');
    if(key===tab.dataset.key)continue;
    tab.dataset.key=key;
    tab.classList.toggle('waiting',!s&&waiting>0);
    tab.setAttribute('aria-label',(s?'敵軍':'自軍')+'の効果 '+shown.length+'件、本陣の装備 '+waiting+'個');
    tab.innerHTML=shown.slice(0,2).map(a=>'<canvas width="64" height="64" data-art="'+a.id+'" class="'+(a.muted>game.t?'sealed':'')+'"></canvas>').join('')+
      '<b>'+(!s&&waiting?'再'+waiting:shown.length)+'</b>';
    if(shown.length)Decks.repaint();
  }
}
function openEffects(side,spell=null){
  const box=$('#effectPanel'),list=$('#effectList'),hint=$('#effectHint'),index=pick;
  const available=()=>spell?game.removable(0,spell.id):game.effects(side).filter(a=>!side||!a.owner?.hidden);
  const options=available();
  if(!options.length){box.close();note('対象の効果がありません',true);return}
  // Refresh only on a change of identity or state. Preserve scrolling during combat.
  const scroll=box.open?list.scrollTop:0;
  const states=options.map(a=>({owner:a.owner,muted:a.muted,spent:a.spent}));
  openEffects.refresh=()=>{
    const next=available();
    if(next.length!==options.length||next.some((a,i)=>a!==options[i]||a.owner!==states[i].owner||
      a.muted!==states[i].muted||a.spent!==states[i].spent))openEffects(side,spell);
  };
  const close=(err,text)=>{
    box.close();dirty=true;
    if(!err&&spell)choose(-1);
    note(err||text,!!err);
  };
  const row=(id,title,text,action)=>{
    const el=document.createElement(action?'button':'div');
    el.className=cards[id].gear?'amber':'emerald';
    el.innerHTML='<canvas width="120" height="120" data-art="'+id+'"></canvas><span><b>'+title+'</b><small>'+text+'</small></span>';
    if(action)el.onclick=action;
    list.append(el);
  };
  function chooseWearer(a){
    const army=game.units.filter(u=>!u.s&&u.hp>0&&u.type==='unit');
    if(!army.length){hint.textContent='装備できる味方がいません';return}
    if(game.players[0].mana<1){hint.textContent='再装備にはマナが1必要です';return}
    list.replaceChildren();
    $('#effectTitle').textContent=cards[a.id].name+' · 再装備';
    hint.textContent='装備する味方を選択 · 1マナ';
    for(const u of army.sort((a,b)=>Number(b===selected)-Number(a===selected)||a.y-b.y||a.x-b.x)){
      const place=(home(0,u.y)?'自陣':home(1,u.y)?'敵陣':'中立')+'・'+(u.x<2?'左':u.x>4?'右':'中央');
      row(u.id,(u===selected?'選択中・':'')+cards[u.id].name+'　'+place,
        '攻撃 '+game.attackPower(u)+'　耐久 '+u.hp+'/'+u.max+'　装備 '+(u.gearCount||0)+'個',
        ()=>close(game.reEquip(0,a,u),cards[u.id].name+'に'+cards[a.id].name+'を装備'));
    }
    list.scrollTop=0;Decks.repaint();
  }
  list.replaceChildren();
  $('#effectTitle').textContent=spell?spell.name+' · 対象を選択':(side?'敵軍':'自軍')+'の継続効果';
  hint.textContent=spell?'カードを選ぶと詠唱を開始します。':'エンチャント '+game.players[side].enchantments.length+' / 2　装備 '+options.filter(a=>cards[a.id].gear).length+'個';
  for(const a of options){
    const c=cards[a.id],who=a.s?'敵':'自';
    const position=c.enchant?'結界':a.owner?targetName(a.owner):'本陣に保管';
    const state=(a.id===140?' ＋'+a.power:a.spent?' · 使用済':'')+
      (a.muted>game.t?'<i data-until="'+a.muted+'"> · 封印 '+secondsLeft(a.muted-game.t)+'秒</i>':'');
    const cast=()=>{
      if(currentSpell()!==spell||pick!==index)return;
      const error=game.cast(0,index,undefined,undefined,a);
      close(error,spell.name+' → '+c.name);
    };
    const ready=!a.s&&!a.owner&&c.gear&&!spell&&!a.muted;
    row(c.id,who+'・'+c.name+'　'+position+state,
      (ready?'◆1 再装備 → ':'')+c.info,spell?cast:ready?()=>chooseWearer(a):null);
  }
  Decks.repaint();if(!box.open)box.showModal();list.scrollTop=scroll;
}
$('#effectPanel').onclose=()=>{if(!$('#effectPanel').open)openEffects.refresh=null};
$('#myEffects').onclick=()=>openEffects(0,currentSpell()?.select?currentSpell():null);
$('#theirEffects').onclick=()=>openEffects(1,currentSpell()?.select?currentSpell():null);
$('#effectBack').onclick=()=>$('#effectPanel').close();
function openGrave(side,spell=null){
  const owner=game.players[side],box=$('#gravePanel'),list=$('#graveList'),cast=$('#useGrave');
  const pile=spell?game.graveChoices(0,spell.id):owner.grave;
  const choices=new Set(),index=pick;
  const revival=spell&&Battle.isRevival(spell.id),status=$('#graveStatus');
  status.hidden=!revival;
  let slots=-1;
  $('#graveTitle').textContent=spell?spell.name+' · 最大'+spell.limit+'枚':
    (side?'敵軍':'自軍')+'の墓地 '+pile.length+'枚　追放 '+owner.exile.length;
  const update=()=>{
    slots=9-game.troops(0).length;
    const over=revival&&choices.size>slots;
    cast.disabled=!choices.size||over;
    cast.textContent=choices.size+'枚で詠唱';
    if(!revival)return;
    status.classList.toggle('problem',over||!slots);
    status.textContent=!slots?'召喚上限9体に達しています':
      over?'召喚枠は残り'+slots+'体。選択を'+(choices.size-slots)+'枚外してください':
      '召喚枠は残り'+slots+'体。混雑時は敵を押し出し、入れなければ自陣の空きに復活します。';
  };
  openGrave.refresh=revival?()=>{if(slots!==9-game.troops(0).length)update()}:null;
  cast.hidden=!spell;
  list.replaceChildren();
  if(!pile.length)list.textContent=spell?'対象になるカードがありません':'まだカードはありません';
  for(const entry of pile.slice().reverse()){
    const row=document.createElement(spell?'button':'div'),c=cards[entry.id];
    row.innerHTML='<canvas data-art="'+c.id+'" width="120" height="120"></canvas><span>'+c.name+'　◆'+c.cost+
      '<small>'+c.info+'</small></span>';
    if(spell){
      row.setAttribute('aria-pressed',false);
      row.onclick=()=>{
        if(choices.has(entry))choices.delete(entry);
        else{
          if(choices.size===spell.limit){
            if(spell.limit>1)return;
            choices.clear();list.querySelector('[aria-pressed=true]').setAttribute('aria-pressed',false);
          }
          choices.add(entry);
        }
        row.setAttribute('aria-pressed',choices.has(entry));update();
      };
    }
    list.append(row);
  }
  cast.onclick=()=>{
    if(!spell||!choices.size||currentSpell()!==spell||pick!==index)return;
    const error=game.cast(0,index,undefined,undefined,null,null,[...choices]);
    box.close();
    if(!error)choose(-1);
    note(error||spell.name+' · 詠唱 '+game.castSeconds(0,spell.id)+'秒',!!error);
  };
  update();Decks.repaint();box.showModal();box.scrollTop=0;
}
function inspectGrave(s){
  const c=currentSpell();
  openGrave(s,c?.limit&&s===(c.id===EXILE?1:0)?c:null);
}
$('#myGrave').onclick=()=>inspectGrave(0);
$('#theirGrave').onclick=()=>inspectGrave(1);
$('#gravePanel').onclose=()=>{openGrave.refresh=null};
$('#leaveGrave').onclick=()=>$('#gravePanel').close();
function showTitle(){
  cancelAnimationFrame(frameId);
  game=null;resume=false;drag=null;fx=[];
  $('#preview').hidden=true;
  $('main').hidden=true;
  $('#titleScreen').hidden=false;
  $('#titleDeck').textContent=collection.active.name;
}
$('#prepare').onclick=()=>panel();
$('#titleEdit').onclick=Decks.build;
$('#titleHelp').onclick=()=>panel(true);
function panel(help=false,showHistory=false){
  $('#effectPanel').close();
  $('#gravePanel').close();
  const fromTitle=!game,end=!fromTitle&&game.result!==null;
  resume=!fromTitle&&!game.paused;
  if(game)game.paused=true;
  drag=null;
  $('#content').innerHTML=help?
    '<h2>晶石戦記</h2>'+CardGuide.glossary()+'<p>タイトルの「対戦準備」でCPUの強さと初期配置を選び、盤面へ進みます。「開始」までは時間が進みません。左上のメニューからタイトルへ戻れます。8分以内に赤い本陣を破壊。時間切れは本陣の残り耐久で判定します。同点は引き分けです。</p>'+
    '<b>COMの戦い方</b><p>30種類のデッキごとに召喚・晶石化や攻守の方針が変わります。本陣が危険なときは防衛を優先します。</p>'+
    Battle.levels.map(l=>'<p><b>'+l.name+'</b>　'+l.tip+'</p>').join('')+
    '<p>中級以上は、爆裂スライムの晶石に強制起動と晶石移設を重ねることがあります。移設や起動を打ち消すか、晶石を先に破壊して防ぎましょう。</p>'+
    '<b>デッキと引き直し</b><p>本陣のみ、マナ3で準備開始。手札を長押しすると、絵と効果の下にキーワードの説明も表示されます。「デッキ」→「＋新規」で名前を付け、0枚から自由に作れます。基本30枠とは別に、途中でもこのブラウザに自動保存。管理で名前変更や複製ができ、追加した枠は確認後に削除できます。</p><p>絵か名前を押すと、拡大した絵の下に効果とキーワードの説明が表示されます。モンスターは緑色の「晶石化」も確認できます。＋と−で枚数を変更します。リストと大きなカード表示を切り替えられます。全117種を名前・効果・コストで絞り込み、「採用中」で自分のカードを確認できます。「キーワード能力」で複数選ぶと、すべての能力を元から持つモンスターだけが残ります。「全解除」で能力の指定を外せます。「標準順」からコスト・攻撃・耐久・速度・射程・詠唱時間で並べ替えられます。</p><p>「リセット」は確認後、編集中のデッキから表示外も含めて全カードを外し、0枚で自動保存します。名前と対戦用デッキは変わりません。40枚ちょうど、同名4枚までで「このデッキで対戦準備」を押すと使用デッキが切り替わります。金枠と紫枠の比率は自由です。CPUは構築済み28種からランダムに選びます。28番の「電光石火」はモンスター全員が速攻。中立エリアの左右に召喚し、「進撃」で攻めましょう。「引き直し」は最初の使用・交換・開戦より前に1回。「全選択」「全解除」や個別タップで選び、枚数を確認して確定します。選んだ分を補充した後、戻したカードを山札に混ぜます。通常の交換も別に使えます。</p><b>開戦前の布陣</b><p>前線から始めるときはデッキ外の初期戦力があります。「布陣」で青の味方を選び、光る範囲の空き位置に移せます。モンスターは下側40％、晶石は下側30％。「完了」で通常操作へ。開始するかカードを使用すると布陣は終了します。</p>'+
    '<b>① 召喚か晶石化を選ぶ</b><p>下側30％が自陣、中央40％が中立エリア、上側30％が敵陣です。手札を空き位置へドラッグするか、カードと位置を順にタップ。通常召喚と晶石化は自陣のみ。「速」印のモンスターは開戦前から金色に光る中立エリアにも直接召喚できます。敵陣へは直接召喚できません。同じカードを再タップで解除。手札を長押しすると詳細が出ます。ドラッグ中に盤外で離すと召喚・晶石化・詠唱を取り消せます。</p>'+
    '<b>② マナ上限と晶石</b><p>マナ上限は3から30秒ごとに1増え、3分30秒で最大10。↑は次の上昇までの秒数です。基本は5秒で1回復。晶石1個につき回復速度＋15％、各軍4個まで（泉を除き最大＋60％）。晶石化は無料で15秒に1回。魔力遮断中はその晶石の加速も停止。破壊されてもマナ上限と保有マナは減りません。</p>'+
    '<b>混雑時の移動</b><p>味方の駒と晶石を通過できます。移動先が埋まった場合は近くの空き位置へ。敵や本陣は迂回し、道が塞がっても指示を維持します。味方のいる場所へ移動するには駒をドラッグしてください。</p><b>晶石とミニオン</b><p>分裂スライムの晶石だけが30秒ごとにミニオンを1体生産します（各軍4体）。赤竜の晶石は8秒ごとに砲撃。氷狼は移動補助、岩の守護者は防御。魔力遮断で固有能力とマナ加速が停止します。晶脈の泉は付与先が壊れるまで有効です。</p>'+
    '<b>③ 味方を動かす</b><p>味方を選び、空き位置で移動、敵で追跡攻撃。ドラッグも可能。通常はその場で迎撃。味方にドラッグで護衛。未選択で「進撃」を押すと全軍が前進します。召喚は同時に9体まで。</p>'+
    '<p><b>停止中に次の攻撃を予約</b>　味方を選んで敵・敵晶石・敵本陣をタップするか、味方からドラッグします。紫の破線と輪が次の標的です。各ユニットに1件ずつ予約でき、別の敵を指定すると上書きします。「予約取消」で元の指示に戻ります。</p>'+
    '<p>準備中の一撃は赤い矢印の相手に放ちます。再開後、疲労や拘束が解けたら予約した敵を優先します。足止め中は先に迎撃し、予約を維持します。移動・護衛・防衛・全軍進撃を指示すると予約は解除されます。</p>'+
    '<p>全方向に連続移動します。距離1にかかる時間は6秒÷速度です。氷狼は1.2秒、岩の守護者は6秒です。</p>'+
    '<b>戦闘の見方</b><p>味方を選ぶと金色の円が射程、水色の破線が現在の経路、赤い矢印と四隅の印が攻撃対象です。経路は敵や障害物に応じて変わります。耐久の下の金色ゲージは次の行動までの準備。射程内なら満タンで攻撃します。攻撃準備（！）1秒、攻撃後は3秒間疲労（休）。近接の迎撃中は相手を足止めしますが、後退は可能。速攻以外は召喚直後の0.9秒は移動できません。同時に攻撃できる相手とは相打ちも起こります。</p>'+
    '<b>④ 緑の範囲で回復・防衛</b><p>味方を選ぶと回復範囲が緑に光ります。晶石から半径2、本陣から半径1以内の味方モンスター全員が6秒ごとに耐久＋1。晶石自身も攻撃中を含め6秒ごとに耐久＋1。範囲が重なっても1回です。魔力遮断中は自己回復が止まり、本陣は回復しません。若葉の精は半径2以内で耐久割合が最も低い味方モンスターか晶石1体を即座に2回復します。自身と本陣は対象外。回復に成功すると葉を広げ、次の回復まで12秒待ちます。進撃時に負傷した味方を追い、対象がいなければ攻撃します。手動指示を優先し、防衛中と晶石化中は追従しません。</p>'+
    '<p>味方を選んで「防衛」を押すと追跡をやめ、射程内の敵を迎撃します。空き位置へ移動しても防衛を続けます。移動先を決めてから防衛に切り替えても移動先を守ります。解除・攻撃・護衛・全軍進撃で防衛を終了します。</p>'+
    '<b>⑤ 正体を見破る</b><p>晶石は元の耐久と特性を保ちます。偵察か固有特性の発動で正体が判明します。共通の範囲回復では正体は分かりません。</p>'+
    '<p>月輪の梟を手札から召喚すると全敵晶石を偵察。磁鉄の兵士と夜霧の斥候は、未偵察のうち最も近い1個を見破ります。晶石が壊れたときは、野駆けの兎なら最寄りの未偵察1個、夜霧の斥候ならすべてを偵察します。いずれも距離制限はありません。梟の常時偵察は半径2です。</p>'+
    '<p>坑道の妖精は召喚時に最寄りの敵晶石1個に2ダメージ。召喚位置をドラッグで選ぶと、偵察対象に水色、攻撃対象に橙色の輪が出ます。距離が同じなら先に置かれた晶石が対象です。</p>'+
    '<b>⑥ 魔法を使う</b><p>紫枠が魔法、金枠がモンスターです。魔法は晶石化できません。手札から盤面へドラッグし、離すと詠唱開始。開始時にマナを支払い、速攻は1秒、通常は4秒、大崩壊は6秒。画面上部に詠唱中の魔法・残り秒数・対象を表示します。敵の詠唱は赤、自軍は青です。照準は対象を追い、範囲の円は着弾地点に残ります。連鎖雷・晶石噴火の範囲は対象と一緒に移動します。円の縁と上のバーが満ちると発動します。「待機」は後から唱えた魔法の解決待ちです。上部に出た撃破理由をタップするか、メニューの「戦闘履歴」から直近60件を確認できます。詠唱中も移動・攻撃は進みます。後から唱えた魔法から解決し、対象が消えると不発です。直前の敵魔法に使える呪文破棄・魔力徴収は緑枠と「対応」が目印です。手札からドラッグ、または選んで「発動」。徴収にはマナ欄の「◆2 支払」で応じます。自分の魔法が不発になったときは手札の上で理由を確認できます。瞬間移動は味方を選んで空き位置へ。盤外で離すと取消。単体は緑の円が対象を追い、範囲は橙色（毒は紫色）の円で表示します。大突風と大崩壊は「発動」か盤面のどこでも使えます。大崩壊は味方も含めた対象を赤い円で示します。火球・引力・毒エリアは盤面の好きな地点で発動でき、空振りでもカードとマナを消費します。移設はカードを選んで自分の晶石を敵陣を含む空き位置へドラッグ。前借りは盤面のどこでも使えます。タップ操作では単体は対象を指定、範囲は着弾点を選んで「発動」。移設は晶石と移設先を順に指定し、前借りは「発動」で確定します。</p>'+
    '<p>「盾」は防護の残り回数と秒数、「封」は遮断の残り秒数。再使用で時間と回数を更新します。魔法で直接本陣を攻撃することはできません。大突風・突風・引力は障害物の手前で止まります。停止中も魔法を使えます。</p><p>巨大化はミニオンにも使え、自爆の威力も上がります。金の↑が強化の印です。毒エリアは敵味方のモンスターとミニオンに有効。黄色い縁が残り時間です。範囲を離れるとダメージを受けません。</p>'+
    '<p>大崩壊と祭壇は盾を無視し、破壊時能力が発動します。大崩壊は全ユニットを同時に破壊し、自爆などの後に分裂します。晶石・本陣にも自爆は届きます。祭壇は味方1体（ミニオン・子スライムも可）に重ねます。黒の祭壇で上限を超えたマナは使うまで残り、上限を下回ると自然回復が再開。赤の祭壇は使用後の空き枠に最大2枚引きます。満杯から使うと1枚です。</p>'+
    '<b>⑦ 山札と墓地</b><p>40枚から初手7枚。両軍とも開戦から2分までは10秒ごと、その後は20秒ごとに1枚補充します。手札が7枚ならその回は見送り。8分間の定期補充は最大30枚で、ほかに山札を使わなければ3枚残ります。空の山札から引くと敗北、両軍同時なら引き分けです。30秒ごとに1枚を山札の底へ戻して無料交換できます。使用済みの魔法と破壊されたカードは墓地へ。ミニオン、子スライム、初期配置の駒は消滅します。墓地を見ても時間は進みます。墓地魔法を選択し「墓地選択」から対象をタップして詠唱。死者蘇生・死霊術・魂の呼び声は本陣の隣に復活します。足りない分だけ敵ユニットを外側に押し出します。押し出しによるダメージはありません。味方や晶石は動かさず、隣に入れない分は本陣に近い自陣の空きに復活します。死霊術は最大3体。発動時に召喚上限9体や空き不足で全員戻せない場合は選択順で復活し、残りは墓地に残ります。復活数と理由は戦闘履歴で確認できます。回収・退避は解決時に手札が満杯なら不発です。詠唱中に対象が墓地を離れると、そのカードには効きません。</p>'+
    '<b>耐久1の晶石に注意</b><p>爆裂・黄金・分裂の3種類。黄金は破壊時にマナ＋2（上限まで）。分裂は召喚上限9体まで。魔力遮断中はどの晶石も破壊時の特性が働きません。</p>'+
    '<b>⑧ 新しい能力</b><p>手札から召喚時の能力は通常召喚でのみ発動します。蘇生や晶石化では発動しません。晶石化すると「晶石」欄の能力を使います。破壊時の能力は生け贄でも発動します。手札に戻すと発動しません。盾1回の付与は既存の盾を上書きしません。</p>'+
    '<b>⑨ エンチャントと装備</b><p>緑のエンチャントと金色のアーティファクトも4秒詠唱し、打ち消せます。魔法のコスト増減・詠唱短縮や呪文回収の対象にはなりません。上下の効果アイコンを押すと両軍の効果を確認できます。画面を開いている間も戦闘は進みます。</p>'+
    '<p>エンチャントは各軍2枚まで、同じ名前は自軍に1枚まで。解呪などで破壊されるまで持続します。両軍に効く同名の数値効果は重なります。死の連鎖は敵味方に当たります。</p>'+
    '<p>装備は手札から味方へドラッグ。同名も含めて装備数と保有数に上限はありません。駒の◆は装備数、狙撃の弓の水色の外周が延長後の射程です。装備者が倒れるか手札に戻ると本陣に保管。下部に「再」が出たら効果アイコンから装備と味方を選び、1個1マナで再装備できます。不死鳥の羽は死亡に代わって1枚だけ消費し、残る装備は保持します。</p>'+
    '<p>解呪・粉砕・封印を選び「効果選択」で対象を選ぶと詠唱します。封印は20秒間効果を停止。巨人の鎧が封印されると最大耐久が下がり、解除後は最大値だけが戻ります。破魔の刃は魔法などの強化を消しますが装備は残ります。</p>'+
    '<b>左上はコスト、下は ⚔攻撃 ♥耐久 »速度</b>'+cards.map(c=>'<p>'+c.name+'（'+(c.id===MINION?'晶石生産専用':c.id===21?'分裂専用':c.cost)+'） '+c.info+'</p>').join('')+
    '<p>停止中も配置・指示ができます。別タブに移ると停止します。攻撃前にユニットが身構えます。端末のモーション軽減設定で動きを抑えられます。デッキと編集中の内容はこのブラウザに自動保存します。対戦は保存されず、再読み込みでタイトルに戻ります。</p>':
    '<h2>'+ (end?['勝利！','敗北','引き分け'][game.result]:fromTitle?'対戦準備':'晶石戦記')+'</h2>'+
    (end?'<p>'+game.reason+'</p><p>本陣の耐久　自軍 '+game.players[0].base.hp+' ／ 敵軍 '+game.players[1].base.hp+'</p>':'')+
    (fromTitle?'':'<details id="battleLog"'+(showHistory?' open':'')+'><summary>戦闘履歴（直近60件）</summary><ol>'+historyMarkup(game.history)+'</ol></details>')+
    '<label>開始時の盤面<select id="opening"><option>本陣のみ（マナ3）</option><option>前線から（晶石3個・2体）</option></select></label><br>'+
    '<label>CPUの強さ<select id="level">'+Battle.levels.map(l=>'<option>'+l.name+'</option>').join('')+'</select></label><p id="levelTip" aria-live="polite"></p>'+
    '<button id="new">'+(fromTitle?'盤面へ進む':'新しい対戦を準備')+'</button>'+
    (fromTitle?'':'<button id="toTitle">タイトルへ戻る</button>');
  if(!help){
    $('#opening').selectedIndex=+opening;$('#level').selectedIndex=level;
    const explainLevel=()=>{$('#levelTip').textContent=Battle.levels[$('#level').selectedIndex].tip};
    $('#level').onchange=explainLevel;explainLevel();
    $('#new').onclick=()=>{opening=!!$('#opening').selectedIndex;level=$('#level').selectedIndex;start();$('#panel').close()};
    if(!fromTitle)$('#toTitle').onclick=()=>{
      if(!end&&!confirm('現在の対戦を終了し、タイトルに戻りますか？ 盤面と手札は保存されません。'))return;
      $('#panel').close();showTitle();$('#prepare').focus();
    };
  }
  $('#close').textContent=fromTitle?'タイトルへ戻る':end?'盤面を見る':'閉じる';
  $('#panel').showModal();$('#panel').scrollTop=0;$('#content').scrollTop=0;
}
$('#close').onclick=()=>$('#panel').close();
$('#panel').onclose=()=>{if(game&&resume&&!document.hidden)game.paused=false;resume=false};
$('#recap').onclick=()=>panel(false,true);
$('#menu').onclick=()=>panel();$('#help').onclick=()=>panel(true);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&game){game.paused=true;resume=false;abortDrag({})}});
let previousPaint=0,frameId=0;
function frame(ts){
  if(ts-previousPaint<15){frameId=requestAnimationFrame(frame);return}
  previousPaint=ts;
  now=ts;
  if(!drag||drag.moved)$('#preview').hidden=true;
  if(!game.paused){
    acc+=Math.min(.12,(ts-last)/1000);
    while(acc>=1/60){game.advanceReal(1/60);acc-=1/60}
    if(game.result!==null)panel();
  }
  last=ts;
  for(const e of game.events.splice(0)){
    if(e.reason&&!e.s)note(e.value+' · '+e.reason,true);
    const flip=DuelArt.cue(game.units,e,game.t);
    fx.push({...e,at:game.t,born:now,flip});
    dirty=true;
  }
  fx=fx.slice(-32);sync();
  const view=[game.serial,game.t,selected?.key,selected?.guard,pick,mode,selected?.order?.target?.key,selected?.order?.x,selected?.order?.y].join('/');
  const animating=fx.some(e=>!e.spell||!game.paused);
  if(dirty||drag||animating||view!==frame.view||frame.wasMoving){
    draw();frame.view=view;dirty=false;frame.wasMoving=!!drag||animating;
  }
  frameId=requestAnimationFrame(frame);
}
Decks.bind(collection);
reduced.addEventListener('change',()=>{dirty=true});
for(const sheet of [creatures,incantations,magicArt,art,relicArt]){
  sheet.onload=()=>{handKey='';dirty=true;if(game)sync();Decks.repaint()};
}
// Battle-only sheets never require repainting a deck or a hand.
poses.onload=unitPoses.onload=()=>{dirty=true};
poses.src='poses.webp';
unitPoses.src='unit-poses.webp';
creatures.src='creatures.webp';
incantations.src='incantations.webp';
relicArt.src='relics.webp';
magicArt.src='../crystal-battle/spells.webp';
art.src='../crystal-battle/atlas.webp';
$('#home').hidden=art.src.startsWith('data:');
showTitle();
new ResizeObserver(resize).observe(board);
