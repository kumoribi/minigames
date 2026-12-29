const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,validDeck,cards,presets,MINION,RED,BLACK,COLLAPSE}=require('./engine.js');
function take(g,id,s=0){
 const p=g.players[s],i=p.hand.indexOf(id);
 if(i>=0)return i;
 const j=p.deck.indexOf(id);
 assert.ok(j>=0);
 [p.hand[0],p.deck[j]]=[p.deck[j],p.hand[0]];return 0;
}
function verify(g,s=0){
 const p=g.players[s],all=[...g.effects(s).map(a=>a.id),...p.hand,...p.deck,...p.grave.map(e=>e.id),...p.exile,...g.gems(s).filter(v=>v.spring).map(()=>SPRING),...g.units.filter(u=>u.s===s).map(u=>u.card),
   ...(g.stack||[]).filter(e=>e.s===s).map(e=>e.id)].filter(id=>id!=null);
 assert.equal(p.hand.length,7);
 assert.deepEqual(all.sort(),presets[s?g.cpuPreset:0].ids.slice().sort());
}
function play(g,t){
 g.paused=false;g.aiAt=Infinity;
 for(let i=0;i<Math.round(t*20)&&g.result===null;i++)g.advanceReal(.05);
}
test('40 real cards, four copies maximum, 7-card partial and full mulligan',()=>{
 for(const p of presets)assert.ok(validDeck(p.ids));
 assert.ok(!validDeck(Array(40).fill(1)));assert.ok(!validDeck(presets[0].ids.slice(1)));
 for(const slots of [[0,6],[0,1,2,3,4,5,6]]){
  const g=new Game(),p=g.players[0],old=p.hand.slice(),top=p.deck.slice();
  assert.equal(p.deck.length,33);assert.ok(g.mulligan(0,[7]));
  assert.equal(g.mulligan(0,slots),'');
  p.hand.forEach((id,i)=>assert.equal(id,slots.includes(i)?top[slots.indexOf(i)]:old[i]));
  assert.ok(g.mulligan(0,[0]));verify(g);
 }
});
test('field cards leave once, even through death triggers, tokens never enter grave',()=>{
 const g=new Game(),p=g.players[0];
 assert.equal(g.place(0,take(g,20),true,0,8),'');verify(g);
 const u=g.gems(0)[0];g.hurt(u,5);g.hurt(u,5);
 assert.equal(g.troops(0).length,2);
 for(const v of g.troops(0))g.hurt(v,5);
 g.hurt(g.add(0,'unit',MINION,5,5),2);
 assert.deepEqual(p.grave.map(e=>e.id),[20]);verify(g);
 assert.equal(g.place(0,take(g,1),false,1,8),'');
 g.hurt(g.troops(0)[0],5);assert.deepEqual(p.grave.map(e=>e.id),[20,1]);verify(g);
});
test('opening draws every ten seconds, no catch up, pause and finite mana',()=>{
 const g=new Game(),p=g.players[0];p.mana=0;
 assert.equal(p.base.hp,30);g.advanceReal(8);assert.equal(p.mana,0);
 play(g,5);assert.equal(p.mana,1);play(g,5);assert.equal(p.deck.length,33);
 g.place(0,take(g,2),true,0,8);play(g,5);assert.equal(p.mana,3);
 assert.equal(p.deck.length,33);play(g,5);assert.equal(p.deck.length,32);
 play(g,10);assert.equal(g.cap(0),4);assert.equal(p.mana,3);play(g,4);assert.equal(p.mana,3.92);verify(g);
});
test('both sides draw at 120 then 140 seconds, pause and full hands do not bank draws',()=>{
 const g=new Game();
 assert.equal(g.remainingDraws(),30);
 play(g,110);
 for(const p of g.players)p.hand.fill(null);
 play(g,9.95);
 for(const p of g.players)assert.equal(p.deck.length,33);
 play(g,.05);
 for(const p of g.players)assert.equal(p.deck.length,32);
 assert.equal(g.remainingDraws(),18);
 g.paused=true;g.advanceReal(30);
 play(g,10);
 for(const p of g.players)assert.equal(p.deck.length,32);
 play(g,10);
 for(const p of g.players)assert.equal(p.deck.length,31);
 assert.equal(g.remainingDraws(),17);
});
test('eight minutes allow 30 draws, with room for three extra cards but not a fourth',()=>{
 for(const removed of [0,3,4]){
  const g=new Game(),p=g.players[1];
  g.discardTop(1,removed);
  g.paused=false;g.aiAt=Infinity;
  for(let seconds=10;seconds<=480;seconds+=10){
   for(const side of g.players)side.hand[0]=null;
   g.advanceReal(10);
   const count=seconds<=120?seconds/10:12+Math.floor((seconds-120)/20);
   assert.equal(g.players[0].deck.length,33-count);
   assert.equal(p.deck.length,Math.max(0,33-removed-count));
   if(seconds<480)assert.equal(g.result,null);
  }
  assert.equal(g.remainingDraws(),0);
  assert.equal(g.reason,removed===4?'敵軍の山札切れ':'時間切れ');
 }
});
test('CPU budgets pending spells and future draws and recycles a projected shortfall',()=>{
 const g=new Game(),p=g.players[1];
 p.hand=[111,111,null,null,null,null,null];p.mana=8;
 assert.ok(g.tryMagic());
 assert.equal(g.tryMagic(),false);
 play(g,4);
 assert.equal(p.deck.length,31);
 assert.equal(g.tryMagic(),false);
 p.hand=[111,null,null,null,null,null,null];
 play(g,6);
 assert.equal(g.tryMagic(),false);
 p.hand.fill(1);play(g,10); // A skipped draw frees one card.
 p.hand=[111,null,null,null,null,null,null];
 assert.ok(g.tryMagic());
 play(g,4);
 assert.equal(g.drawMargin(1),0);
 g.discardTop(1,4);
 p.hand=[111,RECYCLE,null,null,null,null,null];p.mana=3;
 assert.ok(g.tryMagic());assert.equal(g.stack.at(-1).id,RECYCLE);
 play(g,4);assert.equal(g.drawMargin(1),1);
});
test('CPU can use a short deck late, but avoids a lethal summon on an empty deck',()=>{
 const g=new Game(),p=g.players[1];
 play(g,460);p.deck=[1,1,1];p.hand=[111,null,null,null,null,null,null];
 assert.equal(g.remainingDraws(),1);assert.ok(g.tryMagic());play(g,4);
 assert.equal(p.deck.length,1);
 p.deck=[];p.hand=[63,null,null,null,null,null,null];g.cpu();
 assert.equal(g.result,null);assert.equal(p.hand[0],63);
});
test('exchange conserves cards. Empty deck only loses on a required draw, simultaneous loss ties',()=>{
 for(const loser of [0,1,2]){
  const g=new Game();assert.equal(g.exchange(0,6),'');verify(g);
  for(const p of g.players)p.deck=[];
  play(g,10);assert.equal(g.result,null);assert.ok(g.exchange(0,0));
  g.players.forEach((p,s)=>{if(s===loser||loser===2)p.hand[5]=null});
  play(g,10);assert.equal(g.result,[1,0,2][loser]);assert.match(g.reason,/山札/);
 }
});
test('a spell consumes one card and a red altar draws only into actual vacancies',()=>{
 const g=new Game(),p=g.players[0],u=g.add(0,'unit',MINION,2,6);
 const i=take(g,RED);assert.ok(g.cast(0,i,0,3));verify(g);
 assert.equal(g.cast(0,i,u.x,u.y),'');play(g,2);
 assert.equal(p.deck.length,32);assert.deepEqual(p.grave.map(e=>e.id),[RED]);verify(g);
});
test('eight-minute time limit and double destruction',()=>{
 const g=new Game();g.players[0].base.hp=21;play(g,479);assert.equal(g.result,null);play(g,1);assert.equal(g.result,1);
 const h=new Game();h.players.forEach(p=>p.base.hp=0);h.checkResult();assert.equal(h.result,2);
});
test('seeded simulations conserve every deck across areas',()=>{
 for(let seed=0;seed<24;seed++){
  const g=new Game(seed%2,seed%3,seed);g.paused=false;
  for(let i=0;i<4800&&g.result===null;i++){
   g.advanceReal(.1);if(i%100===0){verify(g);verify(g,1)}
  }
  assert.notEqual(g.result,null);verify(g);verify(g,1);
 }
});

test('hold, move, escort, guard, then army advance without moving a crystal',()=>{
 const g=new Game(),a=g.add(0,'unit',1,1,7),b=g.add(0,'unit',2,5,7),gem=g.add(0,'gem',2,0,8);
 play(g,3);assert.equal(a.y,7);g.command(a,1,6);play(g,2);assert.equal(a.y,6);
 g.command(a,b.x,b.y);play(g,5);assert.equal(a.escort,b);assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<=1.21);
 g.toggleGuard(a);assert.equal(a.escort,null);assert.equal(g.advanceArmy(0),2);play(g,2);
 assert.ok(a.y<7&&b.y<7);assert.equal(gem.y,8);
});
test('windup, simultaneous counterattack, fatigue and no cooldown bypass',()=>{
 const g=new Game(),a=g.add(0,'unit',1,3,5),b=g.add(1,'unit',1,3,4);
 play(g,1);assert.equal(b.hp,3);assert.equal(a.windup,b);
 play(g,.05);assert.equal(b.hp,1);assert.equal(a.hp,1);
 g.command(a,1,6);play(g,2.95);assert.equal(a.x,3);
 g.command(a,3,4);play(g,1.2);assert.equal(a.hp,0);assert.equal(b.hp,0);
});
test('a paused order changes the next strike without touching the current one or fatigue',()=>{
 const g=new Game(),u=g.add(0,'unit',1,3,5),a=g.add(1,'gem',2,3,4),b=g.add(1,'gem',2,4,5);
 play(g,.05);assert.equal(u.windup,a);
 g.paused=true;
 const clock=()=>[g.t,g.nextDraw,u.x,u.y,u.next,u.since,u.hp,a.hp,b.hp,g.players[0].mana];
 const frozen=clock();
 assert.equal(g.command(u,b.x,b.y),'');
 for(let i=0;i<20;i++){g.advanceReal(.5);assert.equal(g.plan(u).attack,a)}
 assert.deepEqual(clock(),frozen);assert.equal(g.queuedTarget(u),b);
 play(g,.95);assert.equal(a.hp,12);
 play(g,.05);assert.equal(a.hp,10);assert.equal(b.hp,12);
 assert.equal(g.queuedTarget(u),b);assert.equal(u.windup,null);
 play(g,2.95);assert.equal(u.windup,null);
 play(g,.05);assert.equal(u.windup,b);assert.equal(g.queuedTarget(u),null);
 play(g,1);assert.equal(a.hp,10);assert.equal(b.hp,10);
});
test('after a bind the reserved enemy takes priority over incidental targets and follows its new position',()=>{
 for(const s of [0,1]){
  const g=new Game(),u=g.add(s,'unit',1,2,5),near=g.add(1-s,'gem',2,2,4),far=g.add(1-s,'unit',6,5,5);
  far.next=100;g.bindUnit(u,2);
  assert.equal(g.command(u,far.x,far.y),'');far.y=6;
  assert.equal(g.plan(u).target,far);
  play(g,1.95);assert.equal(u.x,2);assert.equal(u.y,5);assert.equal(u.windup,null);
  play(g,.2);assert.ok(u.x>2&&u.y>5);assert.equal(g.queuedTarget(u),far);
  play(g,4);assert.ok(far.hp<far.max);assert.equal(near.hp,near.max);
 }
});
test('paused targets are independent, replaceable and cancellable without leaking or losing orders',()=>{
 const g=new Game(),a=g.add(0,'unit',1,1,6),b=g.add(0,'unit',2,4,6);
 const gem=g.add(1,'gem',5,4,2),foe=g.add(1,'unit',1,3,3),base=g.players[1].base;
 g.toggleGuard(a);g.command(a,1,7);g.command(b,a.x,a.y);
 assert.equal(g.command(a,foe.x,foe.y),'');assert.equal(g.command(b,gem.x,gem.y),'');
 assert.equal(g.visible(gem,0),null);
 assert.equal(g.command(a,base.x,base.y),'');assert.equal(g.queuedTarget(a),base);
 assert.equal(g.queuedTarget(b),gem);
 const flyer=g.add(1,'unit',3,0,1),hidden=g.add(1,'unit',72,6,1);
 assert.match(g.command(a,flyer.x,flyer.y),/飛行/);assert.ok(g.command(a,hidden.x,hidden.y));
 assert.equal(g.queuedTarget(a),base);assert.equal(g.cancelTarget(a),true);
 assert.deepEqual(a.order,{x:1,y:7});assert.equal(a.guard,true);assert.equal(g.cancelTarget(a),false);
 assert.equal(g.queuedTarget(b),gem);
 g.hurt(gem,99);assert.equal(g.queuedTarget(b),null);assert.equal(b.escort,a);
 assert.ok(g.command(g.add(0,'unit',MINION,5,7),base.x,base.y));
});
test('a melee pin delays a reservation, and a new tactical command replaces it',()=>{
 const g=new Game(),u=g.add(0,'unit',1,3,6),pin=g.add(1,'unit',2,3,5),base=g.players[1].base;
 pin.next=2;
 const reserve=()=>assert.equal(g.command(u,base.x,base.y),'');
 reserve();play(g,.05);assert.equal(u.windup,pin);assert.equal(g.queuedTarget(u),base);
 g.paused=true;
 g.command(u,1,6);assert.deepEqual(u.order,{x:1,y:6});assert.equal(g.queuedTarget(u),null);
 reserve();g.toggleGuard(u);assert.equal(g.queuedTarget(u),null);assert.ok(u.guard);
 reserve();g.advanceArmy(0);assert.equal(g.queuedTarget(u),null);assert.ok(u.advance);
 assert.equal(u.windup,pin);g.paused=false;reserve();assert.equal(g.queuedTarget(u),null);
 g.result=1;g.paused=true;assert.ok(g.command(u,base.x,base.y));
});
test('retreat can evade melee but an order cannot pass a blocking guard',()=>{
 const g=new Game(),a=g.add(0,'unit',1,3,5),b=g.add(1,'unit',2,3,4);
 a.sleep=0;g.command(a,3,2);play(g,.2);assert.equal(g.blocker(a),b);
 const h=new Game(),c=h.add(0,'unit',1,3,5);h.add(1,'unit',2,3,4);
 c.sleep=0;h.command(c,3,7);play(h,1.5);assert.equal(c.hp,3);assert.ok(c.y>6);
});

const {COUNTER,TAX,RESCUE,BLINK,BIND}=require('./engine.js');
function queue(g,s,id,u){
 const p=g.players[s];p.hand[0]=id;
 assert.equal(g.cast(s,0,u?.x,u?.y),'');
}
test('shield resolves ahead of bolt, play continues, pause preserves timers',()=>{
 const g=new Game(),u=g.add(0,'unit',2,3,6);
 queue(g,1,9,u);g.advanceReal(8);assert.equal(g.stack.length,1);
 play(g,1);queue(g,0,11,u);g.command(u,3,5);play(g,1);
 assert.ok(u.y<6);assert.equal(u.blocks,2);
 play(g,2);assert.equal(u.hp,12);assert.equal(u.blocks,1);
});
test('counter chains, post-payment tax and last-second response',()=>{
 for(const mode of ['counter','chain','pay','decline']){
  const g=new Game(),u=g.add(0,'unit',2,3,6);
  queue(g,1,9,u);play(g,3.7);
  queue(g,0,mode==='pay'||mode==='decline'?TAX:COUNTER);
  if(mode==='pay'){assert.ok(g.payTax(1));assert.ok(!g.payTax(1))}
  if(mode==='chain')queue(g,1,COUNTER);
  play(g,4.2);
  assert.equal(u.hp,mode==='pay'||mode==='chain'?7:12);assert.equal(g.stack.length,0);
  assert.deepEqual(g.players[0].grave.map(e=>e.id),[mode==='pay'||mode==='decline'?TAX:COUNTER]);
  assert.ok(g.players[1].grave.some(e=>e.id===9));
 }
});
test('rescue releases a pending order and a replacement at the same coordinates is not reserved',()=>{
 const g=new Game(),u=g.add(1,'unit',1,1,2);
 g.toggleGuard(u);g.players[0].hand[0]=1;
 assert.equal(g.place(0,0,false,1,7),'');
 const wolf=g.at(1,7);assert.equal(g.command(u,1,7),'');
 assert.equal(g.queuedTarget(u),wolf);
 queue(g,0,RESCUE,wolf);play(g,1.1);
 assert.equal(wolf.hp,0);g.add(0,'unit',2,1,7);
 assert.equal(g.queuedTarget(u),null);assert.ok(u.guard);assert.equal(u.order,null);
});
test('rescue avoids a bolt with no retargeting. Area spells stay at original coordinates',()=>{
 const g=new Game(),p=g.players[0];p.mana=3;
 g.place(0,take(g,1),false,1,7);const wolf=g.at(1,7);
 queue(g,1,9,wolf);queue(g,0,RESCUE,wolf);play(g,1);
 assert.equal(wolf.hp,0);assert.ok(p.hand.includes(1));
 const v=g.add(0,'unit',2,1,7);play(g,3);assert.equal(v.hp,12);
 play(g,1);queue(g,1,10,v);p.hand[0]=BLINK;assert.equal(g.cast(0,0,4,6,v),'');play(g,4);assert.equal(v.hp,12);
});
test('sacrifices and collapse resolve once, killed targets cannot fund multiple spells',()=>{
 const g=new Game(),p=g.players[0],v=g.add(0,'unit',MINION,3,5);
 queue(g,0,BLACK,v);queue(g,0,BLACK,v);play(g,1);assert.equal(p.mana,5);
 const a=g.add(1,'unit',20,5,2);p.mana=6;queue(g,0,COLLAPSE);play(g,5.95);assert.equal(a.hp,1);
 play(g,.05);assert.equal(a.hp,0);assert.equal(g.troops(1).length,2);
});

const {SHADE,PRIEST}=require('./engine.js');
test('specialized crystals: only split produces, dragon fires, silence suspends and armor protects',()=>{
 const g=new Game(),a=g.add(0,'gem',20,1,8),d=g.add(0,'gem',5,4,8);
 const target=g.add(1,'unit',2,4,6);target.next=100;
 g.add(0,'gem',2,1,7);const ally=g.add(0,'unit',2,0,7);
 g.hurt(ally,3);assert.equal(ally.hp,10);a.muted=5;
 play(g,8);assert.equal(target.hp,10);assert.ok(d.known);
 play(g,22);assert.equal(g.minions(0).length,0);
 play(g,10);assert.equal(g.minions(0).length,1);
});
test('neutral ground is open only to the eight haste summons, before and during battle',()=>{
 const haste=[1,43,44,45,57,72,74,81];
 assert.deepEqual(cards.filter(c=>c?.haste).map(c=>c.id),haste);
 for(const s of [0,1])for(const id of haste)for(const y of [2.5001,4.5,6.4999]){
  const g=new Game(),p=g.players[s];
  if(y===4.5)play(g,.1);
  p.hand[0]=id;p.mana=6;
  assert.equal(g.place(s,0,false,1.25,y),'',cards[id].name);
  const u=g.at(1.25,y);
  assert.equal(u.id,id);assert.equal(u.s,s);assert.equal(u.sleep,g.t);
  assert.equal(p.mana,6-cards[id].cost);assert.equal(p.hand[0],null);
  assert.equal(p.redraw,false);
  assert.equal(g.command(u,2.25,y),'');play(g,.1);assert.ok(u.x>1.25);
 }
});
test('each boundary belongs to its army, illegal drops consume no resources or preparation rights',()=>{
 for(const s of [0,1]){
  const own=s?2.5:6.5,enemy=s?6.5:2.5;
  for(const [id,gem,y,msg] of [[1,false,enemy,/敵陣/],[43,false,s?9:0,/敵陣/],
    [2,false,4.5,/速攻/],[1,true,4.5,/晶石化/],[45,true,enemy,/晶石化/],
    [1,false,NaN,/盤面/],[1,false,-.01,/盤面/],[1,false,9.01,/盤面/]]){
   const g=new Game(true),p=g.players[s];p.hand[0]=id;
   const before=JSON.stringify(g);
   assert.match(g.place(s,0,gem,0,y),msg);
   assert.equal(JSON.stringify(g),before);
  }
  for(const gem of [true,false]){
   const g=new Game(),p=g.players[s];p.hand[0]=2;p.mana=4;
   assert.equal(g.place(s,0,gem,1,own),'');
   assert.equal(g.at(1,own).type,gem?'gem':'unit');
  }
 }
});
test('neutral summons respect cost, occupied positions, unit limit and existing formation rules',()=>{
 const g=new Game(true),p=g.players[0];p.hand[0]=1;
 const wolf=g.troops(0).find(u=>u.id===1);
 assert.ok(g.arrange(wolf,1,4));assert.equal(g.arrange(wolf,1,5.5),'');
 assert.match(g.place(0,0,false,1,5.5),/空いて/);
 p.mana=1;assert.match(g.place(0,0,false,4,4),/マナ/);
 p.mana=3;
 for(let i=0;i<7;i++)g.add(0,'unit',43,i,7);
 assert.match(g.place(0,0,false,4,4),/9体/);
 assert.equal(p.mana,3);assert.equal(p.hand[0],1);
 assert.ok(g.canArrange());assert.ok(g.canRedraw(0));
});
test('CPU deploys haste in neutral territory but reinforces its own base during an incursion',()=>{
 for(const s of [0,1])for(const defend of [false,true]){
  const g=new Game(),p=g.players[s];
  p.hand=[1,null,null,null,null,null,null];
  if(defend)g.add(1-s,'unit',44,2,s?1:8);
  g.cpu(s);
  const u=g.troops(s)[0];assert.equal(u.id,1);
  assert.equal(u.y>2.5&&u.y<6.5,!defend);
  if(defend)assert.ok(s?u.y<=2.5:u.y>=6.5);
 }
});
test('haste, wolf speed aura and flying interception',()=>{
 const g=new Game(),a=g.add(0,'unit',1,1,7),air=g.add(1,'unit',3,1,5);
 g.add(0,'gem',1,0,7);assert.ok(g.command(a,1,5));
 g.command(a,1,6);play(g,1);assert.equal(a.y,6);
 const rock=g.add(0,'unit',2,2,5);assert.equal(g.command(rock,1,5),'');
 assert.ok(!g.walls(air).includes(a)&&g.walls(air).includes(rock));
});
test('stealth ends on first attack, deathtouch, first strike, lifelink and trample',()=>{
 const g=new Game(),a=g.add(0,'unit',SHADE,2,6),b=g.add(1,'unit',2,2,5);
 assert.equal(g.visible(a,1),null);assert.ok(!g.validTarget(1,9,a));play(g,1.1);
 assert.equal(g.visible(a,1),SHADE);assert.equal(b.hp,0);
 const h=new Game(),p=h.add(0,'unit',PRIEST,3,6);h.players[0].base.hp=22;h.add(1,'unit',MINION,3,5);
 play(h,.6);assert.equal(p.hp,4);assert.equal(h.players[0].base.hp,23);
 const k=new Game();k.add(0,'unit',6,3,2);k.add(1,'unit',MINION,3,1);
 play(k,1.1);assert.equal(k.players[1].base.hp,28);
});

const {REVIVE,RECLAIM,EXILE,RECYCLE,RAISE,MILL,SPRING}=require('./engine.js');
function fromGrave(g,s,id,entries){
 const p=g.players[s];p.hand[0]=id;p.mana=6;
 return g.cast(s,0,undefined,undefined,null,null,entries);
}
test('two effects cannot use one graveyard entry, even with a second identical card',()=>{
 const g=new Game(),p=g.players[0],a={id:1},b={id:1};p.grave.push(a,b);
 assert.ok(fromGrave(g,0,RAISE,[a,a]));
 assert.equal(fromGrave(g,0,REVIVE,[a]),'');
 assert.equal(fromGrave(g,0,REVIVE,[a]),'');play(g,4);
 assert.equal(g.troops(0).length,1);assert.ok(p.grave.includes(b));assert.ok(!p.grave.includes(a));
 g.hurt(g.troops(0)[0],10);assert.ok(!p.grave.includes(a));
});
test('exile in response to resurrection, limited mass revival, recovery and reshuffling',()=>{
 const g=new Game(),p=g.players[0],a={id:5},b={id:1},c={id:20},d={id:11};p.grave.push(a,b,c,d);
 assert.ok(fromGrave(g,0,RAISE,[a]));assert.ok(fromGrave(g,0,REVIVE,[d]));
 assert.equal(fromGrave(g,0,REVIVE,[a]),'');assert.equal(fromGrave(g,1,EXILE,[a]),'');play(g,4);
 assert.equal(g.troops(0).length,0);assert.deepEqual(p.exile,[5]);
 assert.equal(fromGrave(g,0,RAISE,[b,c]),'');play(g,4);
 assert.equal(g.troops(0).length,2);
 // A scheduled draw at 10s fills the last slot before recovery resolves.
 assert.equal(fromGrave(g,0,RECLAIM,[d]),'');play(g,4);
 assert.ok(p.grave.includes(d));assert.equal(p.hand.filter(id=>id!=null).length,7);
 assert.equal(fromGrave(g,0,RECLAIM,[d]),'');play(g,4);assert.equal(p.hand[0],11);
 play(g,4);const n=p.deck.length;assert.equal(fromGrave(g,0,RECYCLE,p.grave.slice(0,3)),'');play(g,4);
 assert.equal(p.deck.length,n+3);assert.deepEqual(p.grave.map(e=>e.id),[RECLAIM,RECYCLE]);
});

test('aura follows a crystal to the grave and mill does not count as drawing',()=>{
 const g=new Game(),p=g.players[0],enemy=g.players[1];const gem=g.add(0,'gem',2,1,8);
 queue(g,0,SPRING,gem);play(g,4);
 assert.equal(p.grave.length,0);assert.equal(g.manaBonus(0),.35);gem.muted=100;assert.equal(g.manaBonus(0),0);
 g.hurt(gem,12);assert.deepEqual(p.grave.map(e=>e.id),[SPRING]);
 p.mana=3;enemy.deck=[2,5];queue(g,0,MILL);play(g,4);assert.equal(g.result,null);
 assert.deepEqual(enemy.grave.map(e=>e.id),[2,5]);enemy.hand[1]=null;play(g,2);assert.equal(g.result,0);
});

test('the 28th deck can open both flanks in neutral ground with starting mana',()=>{
 const deck=presets[27],army=deck.ids.filter(id=>!cards[id].spell);
 assert.equal(deck.name,'電光石火');
 assert.equal(army.length,24);
 assert.equal(new Set(army).size,7);
 assert.ok(army.every(id=>cards[id].haste));
 const g=new Game(false,1,9381,deck.ids,27),p=g.players[0];
 for(const [id,x] of [[1,1.8],[43,4.2]])assert.equal(g.place(0,take(g,id),false,x,2.8),'');
 assert.equal(p.mana,0);assert.equal(g.advanceArmy(0),2);
 play(g,.5);assert.ok(g.troops(0).every(u=>u.y<2.8));
});
test('league covers each distinct pairing once for even and odd deck counts',()=>{
 const {pairings}=require('./balance.js');
 for(const n of [27,28,29,30]){
  const seen=new Set();
  for(const [a,b] of pairings(n)){
   assert.ok(a>=0&&a<n&&b>=0&&b<n&&a!==b);
   const key=[a,b].sort((x,y)=>x-y).join(',');
   assert.ok(!seen.has(key));seen.add(key);
  }
  assert.equal(seen.size,n*(n-1)/2);
  assert.equal([...pairings(n,1)].length,n);
 }
});

test('every playable card appears in a valid preset and every spell has a resolving path',()=>{
 const {pool,spells}=require('./engine.js');
 assert.equal(pool.length,139);assert.equal(spells.length,71);assert.equal(presets.length,30);
 assert.equal(new Set(pool.map(id=>cards[id].name)).size,139);
 assert.equal(new Set(presets.map(d=>d.ids.slice().sort().join(','))).size,30);
 for(const d of presets)assert.ok(d.tip&&validDeck(d.ids));
 for(const id of pool)assert.ok(presets.some(d=>d.ids.includes(id)));
 for(const c of spells){
  const g=new Game(),p=g.players[0];p.mana=c.id===18?0:6;p.hand[0]=c.id;
  const ally=g.add(0,'unit',2,2,7);ally.card=2;
  const enemy=g.add(1,'unit',2,4,4),gem=g.add(0,'gem',2,1,8),other=g.add(1,'gem',2,5,1);
  const entry={id:c.id===118?9:1};g.players[c.id===EXILE?1:0].grave.push(entry);
  if(c.id===113)p.base.hp=20;
  if(c.id>=121){if(c.id===141)lay(g,1,140,enemy);else lay(g,1,125);p.mana=6}
  if(c.id===115)g.add(0,'unit',21,5,7);
  if(c.id===116)g.add(1,'unit',3,5,2);
  if(c.response)queue(g,1,9,ally);
  const move=c.id===15||c.id===BLINK,source=c.id===15?gem:c.id===BLINK?ally:null;
  const target=[ally,enemy,gem,other].find(v=>g.validTarget(0,c.id,v))||enemy;
  assert.equal(g.cast(0,0,move?6:target.x,move?8:target.y,c.select?g.effects(1)[0]:source,null,c.limit?[entry]:[]),'',c.name);
  assert.equal(g.stack.at(-1).id,c.id);play(g,6.1);
  assert.equal(g.stack.length,0,c.name);
  assert.ok(!g.history.some(line=>line.text.includes('不発')),c.name);
  if(c.id===SPRING)assert.ok(gem.spring);
  else assert.ok(p.grave.some(entry=>entry.id===c.id),c.name);
 }
});
test('moving a guard post preserves defense, attack and escort replace it',()=>{
 const g=new Game(),u=g.add(0,'unit',1,1,7),ally=g.add(0,'unit',2,4,7);
 g.toggleGuard(u);
 assert.equal(g.command(u,1,5),'');play(g,4);
 assert.equal(u.y,5);assert.equal(u.guard,true);assert.equal(u.order,null);
 const foe=g.add(1,'unit',2,1,4);play(g,.05);assert.equal(u.windup,foe);
 assert.equal(g.command(u,4,7),'');assert.equal(u.guard,false);assert.equal(u.escort,ally);
 g.toggleGuard(u);assert.equal(g.command(u,1,4),'');assert.equal(u.guard,false);assert.equal(u.order.target,foe);
 g.command(u,1,8);g.toggleGuard(u);assert.deepEqual(u.order,{x:1,y:8});
});
test('an empty CPU board keeps a summon, even with only one affordable unit',()=>{
 for(let i=0;i<presets.length;i++){
  const g=new Game(false,1,i+1,undefined,i),p=g.players[1];p.swapAt=100;
  p.hand=[1,6,COUNTER,null,null,null,null];g.cpu();
  if(g.minds[1].profile.style==='bomb'){
   // Bomb decks deliberately launch an opening wolf instead of building a crystal.
   assert.equal(g.troops(1)[0].id,1);assert.equal(g.gems(1).length,0);continue;
  }
  assert.equal(g.gems(1)[0].id,6);assert.ok(p.hand.includes(1));
  p.hand[1]=MILL;g.t=8;g.cpu();
  assert.equal(g.troops(1)[0].id,1);assert.equal(g.gems(1).length,1);
  assert.equal(p.mana,1);assert.ok(p.hand.includes(MILL));
 }
 const g=new Game(),p=g.players[1];p.hand=[4,null,null,null,null,null,null];
 g.cpu();assert.equal(g.troops(1)[0].id,4);assert.equal(g.gems(1).length,0);
});
test('CPU exchange decisions do not depend on the hidden draw',()=>{
 for(const first of [1,9]){
  const g=new Game(),p=g.players[1];p.hand=[1,4,null,null,null,null,null];p.deck=[first,3];
  g.cpu();assert.equal(p.swapAt,0);assert.deepEqual(p.deck,[first,3]);
  p.hand=[6,2,null,null,null,null,null];g.cpu();
  assert.equal(p.swapAt,15);assert.deepEqual(p.deck,[3,6]);
 }
});
test('losing a spell target explains the failure and consumes the spell once',()=>{
 const g=new Game(),u=g.add(1,'unit',1,1,4);
 const i=take(g,9);assert.equal(g.cast(0,i,1,4),'');g.hurt(u,3);play(g,5);
 const failure=g.events.filter(e=>e.reason);
 assert.equal(failure.length,1);assert.match(failure[0].reason,/対象がいなくなりました/);
 assert.ok(g.history.some(e=>e.text.includes(failure[0].reason)));
 assert.equal(g.players[0].grave.filter(e=>e.id===9).length,1);verify(g);
});
test('all 39 new monsters can be summoned and crystallized with their own health',()=>{
 for(const c of require('./expansion.js').units){
  for(const gem of [false,true]){
   const g=new Game(),p=g.players[0];p.hand[0]=c.id;p.mana=6;
   assert.equal(g.place(0,0,gem,2,8),'',c.name);
   const v=g.at(2,8);
   assert.equal(v.hp,c.hp);assert.equal(v.type,gem?'gem':'unit');
   assert.equal(p.mana,gem?6:c.enter==='gold'?3:6-c.cost,c.name);
   if(c.enter==='study'&&!gem){assert.equal(p.deck.length,32);assert.notEqual(p.hand[0],null)}
   else assert.equal(p.hand[0],null);
   const old=p.deck.length;
   g.hurt(v,30,true);g.hurt(v,30,true);
   assert.equal(g.units.filter(u=>u.hp&&u.key===v.key).length,0);
   if(c.id===68)assert.equal(p.deck.length,old+(gem?1:2));
   else assert.equal(p.grave.filter(x=>x.id===c.id).length,1,c.name);
  }
 }
});
test('hand-only trigger, shield on entry, crystal death, suppression and respawn',()=>{
 const g=new Game(),p=g.players[0],q=g.players[1];p.hand[0]=64;
 assert.equal(g.place(0,0,false,2,8),'');assert.equal(q.deck.length,31);
 g.hurt(g.at(2,8),4);const entry=p.grave.at(-1);
 assert.equal(fromGrave(g,0,119,[entry]),'');play(g,4);
 const v=g.troops(0)[0];assert.equal(v.id,64);assert.equal(v.max,5);assert.equal(q.deck.length,31);
 const gem=g.add(0,'gem',64,1,8);g.hurt(gem,9);g.hurt(gem,9);assert.equal(q.deck.length,29);
 const silent=g.add(0,'gem',64,5,8);silent.muted=12;g.hurt(silent,5);assert.equal(q.deck.length,29);
 p.hand[2]=53;p.mana=3;assert.equal(g.place(0,2,false,0,7),'');
 assert.equal(g.at(0,7).blocks,1);
});
test('Moon Owl reveals all enemy crystals once on entry, then only scouts within two',()=>{
 for(const s of [0,1]){
  const g=new Game(),y=a=>s?9-a:a;
  const own=g.add(s,'gem',3,0,y(7)),far=g.add(1-s,'gem',4,6,y(0)),near=g.add(1-s,'gem',1,1,y(2.5));
  const known=g.add(1-s,'gem',2,0,y(1));known.known=true;
  g.players[s].hand[0]=46;
  assert.ok(g.place(s,0,false,1,y(5)));assert.ok(!near.known&&!far.known);
  assert.equal(g.place(s,0,false,1,y(6.5)),'');
  assert.ok(near.known&&far.known&&!own.known);
  assert.equal(g.events.filter(e=>e.type==='reveal').length,2);
  const later=g.add(1-s,'gem',0,4,y(2)),owl=g.at(1,y(6.5));
  g.support(owl);assert.ok(!later.known);
  owl.x=4;owl.y=y(4);g.support(owl);assert.ok(later.known);
 }
});
test('soldier and stealth scout pick the nearest unknown crystal without disclosing the scout',()=>{
 for(const s of [0,1])for(const id of [62,72]){
  const g=new Game(),y=a=>s?9-a:a;
  const far=g.add(1-s,'gem',0,6,y(0)),known=g.add(1-s,'gem',1,1,y(2.5));known.known=true;
  const a=g.add(1-s,'gem',2,0,y(1)),b=g.add(1-s,'gem',6,2,y(1));
  g.players[s].hand[0]=id;
  const row=y(id===72?4:7);
  assert.deepEqual(g.crystalTargets(s,{x:1,y:row},cards[id].enter),[a]);
  assert.equal(g.place(s,0,false,1,row),'');
  assert.ok(a.known&&!b.known&&!far.known);
  const u=g.at(1,row);
  if(id===62){assert.equal(u.blocks,1);assert.equal(u.shield,6)}
  else{
   assert.equal(g.visible(u,1-s),null);assert.equal(u.sleep,g.t);
   if(s)assert.ok(!g.history.some(e=>e.text.includes(cards[id].name)));
   assert.ok(g.events.every(e=>e.key!==u.key&&e.from?.key!==u.key));
  }
 }
});
test('soldier gets one 12-second shield even on an empty field, not on resurrection',()=>{
 const g=new Game();g.players[0].hand[0]=62;
 assert.equal(g.place(0,0,false,1,8),'');
 const u=g.at(1,8);g.hurt(u,2);assert.equal(u.hp,5);g.hurt(u,2);assert.equal(u.hp,3);
 g.hurt(u,3);const gem=g.add(1,'gem',2,5,0);
 assert.equal(fromGrave(g,0,119,[g.players[0].grave.at(-1)]),'');play(g,4);
 const revived=g.troops(0)[0];assert.equal(revived.id,62);assert.equal(revived.blocks,0);assert.ok(!gem.known);
 const h=new Game();h.players[0].hand[0]=62;h.place(0,0,false,1,8);
 play(h,12.1);const later=h.troops(0)[0];h.hurt(later,1);assert.equal(later.hp,4);
});
test('crystallizing does not scout until destruction, and suppression cancels the crystal effect',()=>{
 for(const id of [43,72])for(const muted of [false,true]){
  const g=new Game(),a=g.add(1,'gem',1,1,1),b=g.add(1,'gem',4,6,0);
  g.players[0].hand[0]=id;
  assert.equal(g.place(0,0,true,1,8),'');assert.ok(!a.known&&!b.known);
  const crystal=g.at(1,8);if(muted)crystal.muted=1;
  g.hurt(crystal,20);g.hurt(crystal,20);
  assert.equal(a.known,!muted);assert.equal(b.known,!muted&&id===72);
  assert.equal(g.events.filter(e=>e.type==='reveal'&&e.s===1).length,muted?0:id===43?1:2);
 }
});
test('tunnel fairy hits one nearest live enemy crystal, respecting shields and crystal death rules',()=>{
 for(const s of [0,1]){
  const g=new Game(),y=a=>s?9-a:a;
  const a=g.add(1-s,'gem',2,0,y(2)),b=g.add(1-s,'gem',1,6,y(2));
  const ally=g.add(s,'gem',1,3,y(7)),dead=g.add(1-s,'gem',2,6,y(4));dead.hp=0;
  a.known=true;g.ward(b,12);
  for(const x of [6,0,5]){
   const p=g.players[s];p.hand[0]=60;p.mana=3;
   assert.equal(g.place(s,0,false,x,y(7)),'');
  }
  assert.equal(ally.hp,3);assert.equal(a.hp,10);assert.equal(b.hp,1);assert.ok(!b.known);
  const mine=g.add(s,'gem',60,0,y(7.99));g.hurt(mine,10);assert.equal(a.hp,10);
  const moved=g.add(s,'gem',60,0,y(3));g.hurt(moved,10);assert.equal(a.hp,7);
 }
});
test('CPU values immediate scouting and sabotage without consulting hidden crystal identities',()=>{
 for(const id of [null,0,2]){
  for(const candidate of [46,62,60,72]){
   const {g,p}=tacticsBoard(1,[44,candidate],1,3);p.ready=g.t+1;g.random=()=>0;
   const target=id===null?null:g.add(0,'gem',id,2,8);g.cpu(1);
   assert.equal(g.troops(1)[0].id,target?candidate:44);
   if(!target)continue;
   if(candidate===60)assert.equal(target.hp,Math.max(0,cards[id].hp-2));
   else assert.ok(target.known);
  }
 }
});
test('new targeting, shields and piercing obey allegiance and unit types',()=>{
 const g=new Game(),a=g.add(0,'unit',51,1,7),f=g.add(1,'unit',49,5,2),gem=g.add(0,'gem',2,4,8);
 for(const [id,v] of [[82,a],[100,f],[98,f],[96,gem],[85,gem],[101,g.players[0].base]]){
   const p=g.players[0];p.hand[0]=id;p.mana=6;
   assert.ok(g.cast(0,0,v.x,v.y));assert.equal(p.hand[0],id);assert.equal(p.mana,6);
 }
 f.shield=20;f.blocks=2;queue(g,0,83,f);play(g,4);assert.equal(f.hp,4);assert.equal(f.blocks,2);
 queue(g,0,85,f);play(g,4);assert.equal(f.hp,0);
});
test('aerial defense and permanent upgrades allow interception and lifelink',()=>{
 const g=new Game(),a=g.add(0,'unit',43,1,6),b=g.add(1,'unit',47,1,4);b.next=30;
 assert.ok(g.command(a,1,4));g.players[0].mana=6;
 queue(g,0,104,a);play(g,1);assert.equal(g.command(a,1,4),'');assert.equal(g.attackPower(a),3);
 queue(g,0,105,a);play(g,4);assert.ok(a.link);assert.equal(a.max,4);
 queue(g,1,89,a);play(g,1);assert.equal(g.attackPower(a),1);
 queue(g,0,102,a);play(g,1);assert.equal(g.attackPower(a),3);
});
test('frost and meteor affect the intended areas and can hit an ally',()=>{
 const g=new Game(),p=g.players[0];p.mana=6;
 const a=g.add(0,'unit',2,1,4),b=g.add(1,'unit',2,2.5,4),c=g.add(1,'gem',2,1.75,3.2);
 p.hand[0]=91;p.hand[1]=92;assert.equal(g.cast(0,0,1.75,4),'');play(g,1);
 assert.ok(b.bound>g.t&&!a.bound);
 assert.equal(g.cast(0,1,1.75,4),'');play(g,4);
 assert.equal(c.hp,12);assert.equal(b.hp,8);assert.equal(a.hp,7); // enemy rock crystal absorbs one damage
});
test('grave spells check card kind, and restoration cannot recycle itself',()=>{
 const g=new Game(),p=g.players[0],m={id:1},a={id:82},b={id:83},c={id:102};
 p.grave.push(m,a,b,c);
 assert.ok(fromGrave(g,0,118,[m]));assert.ok(fromGrave(g,0,119,[a]));
 assert.equal(fromGrave(g,0,118,[a]),'');play(g,4);assert.equal(p.hand[0],82);
 queue(g,0,120);play(g,4);assert.deepEqual(p.deck.slice(-2),[118,102]);assert.deepEqual(p.grave.map(e=>e.id),[1,83,120]);
});
test('crystal activation cannot be funded twice and shield does not stop a sacrifice',()=>{
 const g=new Game(),u=g.add(0,'gem',57,1,5),v=g.add(1,'unit',2,2,5);
 u.blocks=1;u.shield=20;g.players[0].mana=0;queue(g,0,16,u);queue(g,0,16,u);play(g,1);
 assert.equal(v.hp,10);assert.equal(u.hp,0);assert.equal(g.players[0].mana,2.23);
});
test('both CPUs resolve the relocation before detonating their own trap',()=>{
 for(const s of [0,1]){
  const g=new Game(),p=g.players[s],base=g.players[1-s].base;
  p.hand=[15,16,null,null,null,null,null];
  g.add(s,'gem',0,1,s?2:7);assert.equal(g.tryMagic(s),true);
  assert.deepEqual(g.stack.map(x=>x.id),[16,15]);
  play(g,1.1);assert.equal(base.hp,27);assert.equal(g.gems(s).length,0);
 }
});
const art=require('./illustrations.js');
test('all expansion cards have distinct square WebP frames in the offline set',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const worker=fs.readFileSync(path.join(__dirname,'../service-worker.js'),'utf8');
 const {units,spells}=require('./expansion.js');
 for(const [name,kind,entries] of [['creatures.webp','unit',units],['incantations.webp','spell',spells]]){
  assert.ok(worker.includes("'./crystal-duel/"+name+"'"));
  const bytes=fs.readFileSync(path.join(__dirname,name));
  assert.equal(bytes.toString('ascii',8,16),'WEBPVP8X');
  const w=bytes.readUIntLE(24,3)+1,h=bytes.readUIntLE(27,3)+1;
  assert.equal(w/art.columns,h/art.rows);
  const used=new Set();
  for(const {id} of entries){
   const frame=art.frames.get(id);
   assert.equal(frame.kind,kind);
   assert.ok(frame.col>=0&&frame.col<art.columns&&frame.row>=0&&frame.row<art.rows);
   used.add(frame.row*art.columns+frame.col);
  }
  assert.equal(used.size,39);
 }
});
test('character steps follow actual travel and stop when blocked, paused, relocated or reduced',()=>{
 const g=new Game(),u=g.add(0,'unit',43,2,7);
 const sample=(t,paused=false,reduced=false)=>art.motion(u,t,paused,reduced,false);
 assert.ok(!sample(0).moving);
 u.x-=.05;const original={...u},step=sample(.05);
 assert.ok(step.moving&&step.lift>0&&step.flip);
 assert.deepEqual(u,original);
 assert.equal(sample(.1).lift,0);
 u.x+=2;assert.ok(!sample(.2).moving);
 u.x+=.05;assert.ok(!sample(.3,true).moving);
 u.x+=.05;assert.ok(!sample(.4,false,true).moving);
 const hawk=g.add(0,'unit',45,4,6);
 art.motion(hawk,0,false,false,true);hawk.y-=.1;
 const glide=art.motion(hawk,.1,false,false,true);
 assert.ok(glide.air&&glide.lift>0);
});
test('walking cels follow real movement, facing and stops without changing combat state',()=>{
 for(const id of [1,2,4]){
  const g=new Game(),u=g.add(0,'unit',id,5,7);
  art.actorPose(u,g.t,false);
  assert.equal(g.command(u,1,7),'');
  const frames=new Set();
  for(let i=0;i<110;i++){
   play(g,.025*2);
   const before={...u},pose=art.actorPose(u,g.t,false);
   if(pose.walk){frames.add(pose.frame);assert.ok(pose.flip)}
   assert.deepEqual(u,before);
  }
  assert.deepEqual([...frames].sort(),[5,6,7,8,9]);
  const frozen={...art.actorPose(u,g.t,false)};
  g.paused=true;g.advanceReal(1);
  assert.deepEqual(art.actorPose(u,g.t,false),frozen);
  assert.ok(!art.actorPose(u,g.t+.1,false).walk);
  u.x+=1;assert.ok(!art.actorPose(u,g.t+.2,false).walk);
  u.x+=.05;u.bound=g.t+2;
  assert.equal(art.actorPose(u,g.t+.3,false).frame,0);
 }
});
test('action cels are timed to real strikes and successful support, never to crystals',()=>{
 for(const id of [1,2,5]){
  const g=new Game(),u=g.add(0,'unit',id,3,6),v=g.add(1,'unit',2,3,5);
  g.resolve([u]);
  assert.equal(u.windup,v);
  const wind=u.next*.7;
  assert.equal(art.actorPose(u,wind,false).frame,2);
  assert.equal(art.actorPose(u,wind,true).frame,0);
  g.t=u.next;g.resolve([u]);
  const e=g.events.find(e=>e.type==='strike');
  assert.equal(e.from.key,u.key);
  art.cue(g.units,e,g.t);
  assert.equal(art.actorPose(u,g.t,false).frame,3);
  assert.equal(art.actorPose(u,g.t+.15,false).frame,4);
  assert.equal(art.actorPose(u,g.t+.15,true).frame,0);
  assert.equal(art.actorPose(g.add(0,'gem',id,4,7),g.t,false),null);
 }
 const g=new Game(),leaf=g.add(0,'unit',4,4,6),ally=g.add(0,'unit',2,3,6);
 g.support(leaf);assert.equal(g.events.length,0);
 ally.hp-=3;g.support(leaf);
 const heal=g.events.find(e=>e.type==='heal');
 assert.equal(heal.from.key,leaf.key);
 art.cue(g.units,heal,g.t);
 assert.equal(art.actorPose(leaf,g.t+.1,false).frame,3);
 assert.equal(art.actorPose(leaf,g.t+.22,false).frame,4);
 g.healBy(ally,1);
 art.cue(g.units,g.events.at(-1),1);
 assert.ok(art.actorPose(leaf,1.1,false).frame<2);
});
test('wingbeats, idle poses and motion reduction are independent of the rules',()=>{
 const g=new Game();
 for(const id of [1,2,4,5]){
  const u=g.add(0,'unit',id,id,7),before={...u},frames=new Set();
  for(let i=0;i<120;i++)frames.add(art.actorPose(u,i/40,false).frame);
  assert.ok(frames.size>=(id===5?5:2));
  const resting=art.actorPose(u,3,true);
  assert.equal(resting.frame,0);assert.equal(resting.lift,0);
  assert.deepEqual(u,before);
 }
});
test('all battlefield characters have distinct animation cells, including both tokens',()=>{
 const actors=cards.filter(c=>c&&!c.spell),used=new Set();
 const sheet={complete:true,naturalWidth:640,naturalHeight:1024};
 const more={complete:true,naturalWidth:2016,naturalHeight:1792};
 assert.equal(actors.length,52);
 for(const {id,name} of actors){
  const g=new Game(),u=g.add(0,'unit',id,4,6);
  const c={save(){},translate(){},scale(){},restore(){},drawImage(image,x,y,w,h){
    assert.ok(x>=0&&y>=0&&x+w<=image.naturalWidth&&y+h<=image.naturalHeight,name);
    const cell=[image===sheet,x,y].join('/');
    assert.ok(!used.has(cell),name);
    used.add(cell);
  }};
  assert.ok(art.paintActor(c,sheet,u,g.t,true,0,0,40,more),name);
  assert.equal(art.paintActor(c,sheet,{...u,type:'gem'},g.t,false,0,0,40,more),false);
  if([1,2,4,5].includes(id))continue;
  assert.equal(art.paintActor(c,sheet,u,g.t,false,0,0,40,{complete:false}),false);
  const frames=new Set();
  for(let i=1;i<=90;i++){
   u.x-=.015;
   const before={...u},pose=art.actorPose(u,i/40,false);
   assert.ok(pose.flip&&pose.walk,name);
   frames.add(pose.frame);
   assert.deepEqual(u,before);
  }
  for(const n of [1,2,3])assert.ok(frames.has(n),name);
  const last={...art.actorPose(u,2.25,false)};
  assert.deepEqual(art.actorPose(u,2.25,false),last);
  const reduced=art.actorPose(u,2.3,true);
  assert.equal(reduced.frame,0);assert.equal(reduced.lift,0);
  u.x+=1;
  assert.ok(!art.actorPose(u,2.4,false).walk);
  u.bound=3;
  assert.equal(art.actorPose(u,2.5,false).frame,0);
 }
 assert.equal(used.size,52);
});
test('new units telegraph attacks and commit on real strikes, including pre-blast and first strike',()=>{
 for(const {id,name} of cards.filter(c=>c&&!c.spell&&![1,2,4,5].includes(c.id))){
  const g=new Game(),u=g.add(0,'unit',id,3,6),v=g.add(1,'unit',2,2,6);
  g.resolve([u]);
  assert.equal(u.windup,v,name);
  const ready=art.actorPose(u,u.next*.6,false);
  assert.equal(ready.frame,4,name);
  assert.ok(ready.flip&&ready.dx>0,name);
  assert.equal(art.actorPose(u,u.next*.6,true).frame,0);
  if(id===0)assert.equal(art.actorPose(u,u.next*.94,false).frame,5);
  g.t=u.next;g.resolve([u]);
  const strike=g.events.find(e=>e.type==='strike'&&e.from.key===u.key);
  assert.ok(strike,name);
  if(id===0){
   assert.equal(u.hp,0);assert.ok(g.events.some(e=>e.type==='blast'));continue;
  }
  art.cue(g.units,strike,g.t);
  const impact=art.actorPose(u,g.t,false);
  assert.ok(impact.flip&&impact.dx<0,name);
  assert.equal(impact.frame,5,name);
  assert.equal(art.actorPose(u,g.t,true).frame,0);
  assert.ok(art.actorPose(u,g.t+.3,false).frame<4,name);
 }
});
test('a miss does not leave an archer in the firing pose',()=>{
 const g=new Game(),u=g.add(0,'unit',50,3,6),v=g.add(1,'unit',2,3,4);
 g.resolve([u]);assert.equal(art.actorPose(u,u.next*.7,false).frame,4);
 v.y=2;g.t=u.next;g.resolve([u]);
 assert.ok(!g.events.some(e=>e.type==='strike'));
 assert.ok(art.actorPose(u,g.t,false).frame<4);
});
test('all scripts and style sheets are in the offline cache',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const worker=fs.readFileSync(path.join(__dirname,'../service-worker.js'),'utf8');
 const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
 for(const name of ['poses','unit-poses','relics']){
  assert.ok(worker.includes("'./crystal-duel/"+name+".webp'"));
  assert.ok(fs.existsSync(path.join(__dirname,name+'.webp')));
 }
 for(const [,asset] of html.matchAll(/(?:href|src)="([^"]+\.(?:css|js)\?v=\d+)"/g)){
  const key=path.posix.normalize('crystal-duel/'+asset);
  assert.ok(worker.includes("'./"+key+"'"),key);
 }
});

// Targeted fixtures freeze the ordinary decision clock but keep the built-in
// response clock live. No call to cast/place on behalf of the CPU in these tests.
function tacticsBoard(deck,hand,level=2,mana=6){
 const g=new Game(false,level,921,presets[0].ids,deck-1),p=g.players[1];
 p.hand=hand.concat(Array(7-hand.length).fill(null));p.mana=mana;
 g.aiAt=1e6;g.paused=false;g.t=45;g.nextDraw=50;
 const wait=seconds=>{for(let i=0;i<Math.round(seconds*20);i++)g.advanceReal(.05)};
 return {g,p,wait};
}
test('all decks have native priorities and identical normal clocks for the two highest levels',()=>{
 const {levels}=require('./engine.js');
 assert.deepEqual(levels.map(x=>x.interval),[7,4.5,2.6,2.6]);
 const profiles=new Set();
 for(const [i,deck] of presets.entries()){
  const g=new Game(false,3,77,deck.ids,i),p=g.minds[1].profile;
  profiles.add(p);assert.equal(g.minds[0].profile,p);
  for(const key of ['units','gems','spells'])for(const id of p[key]){
   assert.ok(deck.ids.includes(id),deck.name+' '+id);
   assert.equal(!!cards[id].spell,key==='spells');
  }
  assert.equal(g.aiAt,1.5);
 }
 assert.equal(profiles.size,30);
});
test('intermediate coordinates rabbit and growth, beginner does not stack the missile',()=>{
 const {g,p,wait}=tacticsBoard(28,[43,23],1,3);
 g.cpu();const rabbit=g.troops(1)[0];
 assert.equal(rabbit.id,43);assert.ok(rabbit.y>2.5&&rabbit.y<6.5);
 assert.equal(p.mana,0);wait(1.1);
 assert.equal(g.attackPower(rabbit),3);assert.equal(rabbit.hp,4);
 for(const level of [0,1,2,3]){
  const {g,wait}=tacticsBoard(4,[15,16],level);
  g.add(1,'gem',0,2,1);g.cpu();wait(1.1);
  assert.equal(g.players[0].base.hp,level?27:30);
 }
});
test('advanced wolf waits for its first hit and resets fatigue on that exact wolf',()=>{
 const {g,wait}=tacticsBoard(28,[44,23,103]);
 const wall=g.add(0,'unit',2,2,5.6);
 g.cpu();const wolf=g.troops(1)[0];assert.equal(wolf.id,44);
 assert.equal(g.stack[0].id,23);wait(1.1);
 assert.equal(g.attackPower(wolf),4);
 wait(.5);assert.equal(g.stack.at(-1).id,103);assert.equal(g.stack.at(-1).target,wolf);
 wait(1.6);assert.equal(g.stack.length,0);assert.equal(g.minds[1].pending,null);
 assert.equal(wall.hp,4);assert.equal(wolf.hp,5);
});
test('gold sacrifice funds a rider above the initial cap, split and altar buff both children',()=>{
 const {g,p,wait}=tacticsBoard(19,[19,27,74],2,3);g.t=0;g.nextDraw=5;
 g.cpu();assert.equal(g.stack[0].id,27);wait(1.2);
 assert.equal(g.cap(1),3);assert.equal(g.troops(1)[0].id,74);assert.ok(p.mana>=1);
 const b=tacticsBoard(23,[20,28,115],2,4),left=b.p.deck.length;
 b.g.cpu();b.wait(2.2);
 assert.equal(b.p.deck.length,left-2);
 assert.deepEqual(b.g.troops(1).map(u=>[u.id,b.g.attackPower(u),u.hp]),[[21,2,3],[21,2,3]]);
});
test('meteor and ring overlap in real time and a pause stops the follow-up timer',()=>{
 const {g,wait}=tacticsBoard(22,[91,92],2,5);
 const target=g.add(0,'unit',2,2,5);g.cpu();assert.equal(g.stack.at(-1).id,92);
 g.paused=true;wait(5);assert.equal(g.stack.length,1);g.paused=false;
 wait(1.6);assert.deepEqual(g.stack.map(e=>e.id),[92,91]);
 wait(2.5);assert.equal(target.hp,7);assert.ok(target.bound>g.t);
});
test('phoenix draws three then returns from the grave, without risking an empty deck',()=>{
 for(const risky of [false,true]){
  const {g,p,wait}=tacticsBoard(25,[28,34],2,4);
  const bird=g.add(1,'unit',81,2,4);bird.card=81;bird.hp=2;
  if(risky)p.deck=p.deck.slice(0,g.remainingDraws()+2);
  const left=p.deck.length;
  g.cpu();wait(5.2);
  assert.equal(p.deck.length,left-(risky?0:3));
  const next=g.troops(1)[0];assert.equal(next.id,81);
  if(risky)assert.equal(next,bird);
  else {assert.notEqual(next,bird);assert.equal(next.hp,5);assert.ok(next.y<=1)}
 }
});
test('recheck plans after a target dies, a counter resolves or the base comes under attack',()=>{
 for(const mode of ['kill','raid','counter']){
  const {g,p,wait}=tacticsBoard(22,[91,92],2,5);
  const foe=g.add(0,'unit',2,2,5);g.cpu();
  if(mode==='kill')g.hurt(foe,99,true);
  if(mode==='raid')g.add(0,'unit',1,2,1);
  if(mode==='counter')queue(g,0,COUNTER);
  wait(2);assert.ok(p.hand.includes(91));assert.equal(g.minds[1].pending,null);
 }
});
test('super saves a counter against a visible setup, interrupts a zero-cost altar and ignores hidden cards',()=>{
 for(const secret of [0,20]){
  const {g,p,wait}=tacticsBoard(5,[29,10,5],3,3);
  g.add(1,'unit',2,1,1);
  const prey=g.add(0,'unit',19,4,6);g.add(0,'unit',20,3,6);
  const gem=g.add(0,'gem',secret,2,8);assert.equal(g.visible(gem,1),null);
  Object.defineProperty(g.players[0],'hand',{get(){throw Error('read opponent hand')},configurable:true});
  g.cpu();assert.equal(p.mana,3);assert.ok(p.hand.includes(29));
  Object.defineProperty(g.players[0],'hand',{value:[27],configurable:true});
  assert.equal(g.cast(0,0,prey.x,prey.y),'');wait(.85);assert.equal(g.stack.at(-1).id,29);
  wait(1.1);assert.equal(prey.hp,1);assert.equal(g.stack.length,0);
 }
});

test('full bomb hand is not converted into a lone suicide attacker',()=>{
 const {g,p,wait}=tacticsBoard(4,[0,15,16],1,0);
 g.cpu();assert.deepEqual(g.stack.map(e=>e.id),[16,15]);
 assert.equal(g.gems(1).length,1);assert.equal(g.troops(1).length,0);
 wait(1.2);assert.equal(g.players[0].base.hp,27);assert.ok(p.mana>=2);
});
test('a close raid cancels a saved combo and the CPU can commit the mana to defence',()=>{
 const {g,p}=tacticsBoard(22,[92,91,48],2,3);
 g.add(1,'unit',51,6,4);g.add(0,'unit',2,2,6);
 g.cpu();assert.ok(g.minds[1].saving);assert.equal(p.mana,3);
 g.add(0,'unit',45,2,1);g.cpu();assert.equal(g.minds[1].saving,null);
 assert.ok(g.troops(1).some(v=>v.id===48&&v.y<=2.5));
});
test('different deck plans choose striking or defending from the same position',()=>{
 for(const d of [9,28]){
  const {g}=tacticsBoard(d,[],2);
  const unit=g.add(1,'unit',1,1,2);
  g.cpu();assert.equal(unit.advance,d===28);
 }
});
test('an unknown crystal and an invisible attacker supply no counterspell clue',()=>{
 for(const id of [0,20]){
  const {g,p,wait}=tacticsBoard(5,[29],3,3);
  const hidden=g.add(0,'unit',39,3,1),gem=g.add(0,'gem',id,1,7);
  assert.equal(g.visible(gem,1),null);assert.ok(hidden.hidden);
  g.players[0].hand=[16];assert.equal(g.cast(0,0,1,7),'');
  wait(.85);assert.equal(g.stack.length,1);assert.ok(p.hand.includes(29));
 }
});
test('super can read a visible activation plus relocation even when the crystal is unidentified',()=>{
 const {g,p,wait}=tacticsBoard(5,[29],3,2),gem=g.add(0,'gem',0,2,7);
 g.players[0].hand=[16,15];
 assert.equal(g.cast(0,0,2,7),'');assert.equal(g.cast(0,1,3,1,gem),'');
 wait(.85);assert.equal(g.stack.at(-1).id,29);wait(1.1);
 assert.equal(p.base.hp,30);assert.equal(gem.hp,0);assert.equal(gem.y,7);
});

test('a moving target takes spell damage only on resolution, with the actual HP loss and cause',()=>{
 const g=new Game(),wolf=g.add(0,'unit',1,2,6);
 queue(g,1,9,wolf);
 g.command(wolf,4,6);play(g,3.8);
 assert.equal(wolf.hp,3);assert.ok(wolf.x>2);
 assert.ok(!g.events.some(e=>e.spell));assert.ok(!g.history.some(e=>e.kind));
 g.paused=true;g.advanceReal(4);assert.equal(wolf.hp,3);
 play(g,.25);
 const hit=g.events.find(e=>e.type==='hit');
 assert.deepEqual([hit.spell,hit.caster,hit.value,hit.x,hit.y],[9,1,'−3',wolf.x,wolf.y]);
 assert.ok(g.events.some(e=>e.type==='defeat'&&e.spell===9));
 assert.match(g.history.find(e=>e.kind==='loss').text,/敵の雷撃で氷狼が倒れた/);
});
test('a shield, a counterspell and a lost target never create a false spell hit',()=>{
 for(const kind of ['block','cancel','fizzle']){
  const g=new Game(),u=g.add(0,'unit',2,2,6);
  queue(g,1,9,u);
  if(kind==='fizzle')g.hurt(u,u.hp);
  else queue(g,0,kind==='cancel'?COUNTER:11,u);
  play(g,4.2);
  assert.ok(g.history.some(e=>e.kind===kind&&e.text.includes('雷撃')));
  assert.ok(!g.events.some(e=>e.spell===9&&e.type==='hit'));
  assert.equal(g.events.some(e=>e.spell===9),kind==='block');
  if(kind==='block')assert.ok(g.events.some(e=>e.spell===9&&e.type==='block'));
 }
});
test('poison retains its owner through delayed pulses and stops on leaving the area',()=>{
 const g=new Game(),u=g.add(0,'unit',1,2,6);
 u.hp=2;g.players[1].mana=8;
 queue(g,1,24,u);g.t=g.stack[0].due;g.settle();
 assert.equal(u.hp,2);
 g.t++;g.poisonTick();assert.equal(u.hp,1);
 u.x=5;g.t++;g.poisonTick();assert.equal(u.hp,1);
 u.x=2;g.t++;g.poisonTick();
 assert.equal(g.events.filter(e=>e.type==='hit'&&e.spell===24&&e.caster===1).length,2);
 assert.ok(g.history.some(e=>e.kind==='loss'&&e.text.includes('敵の毒エリア')));
});
test('a destroyed explosive crystal, not the spell that triggered it, gets credit for the next kill',()=>{
 const g=new Game(),gem=g.add(1,'gem',0,3,5),wolf=g.add(0,'unit',1,3,6);
 queue(g,0,95,gem);g.t=g.stack[0].due;g.settle();
 assert.equal(wolf.hp,0);
 assert.ok(g.history.some(e=>e.kind==='loss'&&e.s===1&&e.text.includes('晶石噴火')));
 assert.ok(g.history.some(e=>e.kind==='loss'&&e.s===0&&e.text.includes('爆裂スライムの晶石の自爆')));
 assert.ok(!g.events.some(e=>e.key===wolf.key&&e.spell===95));
});
test('public impact events and history conceal stealth units and unidentified crystals',()=>{
 const g=new Game(),gem=g.add(1,'gem',1,3,5),shade=g.add(1,'unit',39,3,6);
 queue(g,0,95,gem);g.t=g.stack[0].due;g.settle();
 assert.equal(gem.hp,0);assert.ok(shade.hp<shade.max);
 assert.ok(!g.events.some(e=>e.key===shade.key));
 assert.ok(!g.history.some(e=>e.text.includes(cards[39].name)||e.text.includes(cards[1].name)));
 assert.ok(g.events.filter(e=>e.key===gem.key).every(e=>e.id===null));
 assert.ok(g.history.some(e=>e.kind==='loss'&&e.text.includes('晶石が破壊')));
});
test('collapse records both armies including own stealth, excluding the opponent’s hidden units',()=>{
 const g=new Game(),allies=[g.add(0,'unit',1,1,6),g.add(0,'unit',39,2,6)];
 const foe=g.add(1,'unit',2,3,3),hidden=g.add(1,'unit',39,5,4),gem=g.add(0,'gem',2,3,7);
 g.players[1].mana=8;queue(g,1,COLLAPSE);g.t=g.stack[0].due;g.settle();
 assert.equal(gem.hp,gem.max);assert.equal(hidden.hp,0);
 assert.deepEqual(g.events.filter(e=>e.type==='defeat'&&e.spell===COLLAPSE).map(e=>e.key),[...allies,foe].map(u=>u.key));
 assert.equal(g.history.filter(e=>e.kind==='loss'&&e.text.includes('敵の大崩壊')).length,3);
 for(let i=0;i<70;i++)g.log(0,String(i));
 assert.equal(g.history.length,60);assert.equal(g.history.at(-1).text,'10');
});

function surround(g,s,n=5){
 const y=s?0:9,front=s?1:8;
 return [[3,front],[2,y],[4,y],[2,front],[4,front]].slice(0,n).map(([x,y])=>g.add(1-s,'unit',2,x,y));
}
function resolveTop(g){
 g.t=g.stack.at(-1).due;g.settle();
}
function checkFormation(g){
 const {W,H,GAP}=require('./engine.js');
 const living=g.units.filter(u=>u.hp>0);
 for(const [i,u] of living.entries()){
  assert.ok(u.x>=0&&u.x<=W-1&&u.y>=0&&u.y<=H-1);
  for(const v of living.slice(i+1))assert.ok(Math.hypot(u.x-v.x,u.y-v.y)>=GAP-1e-7,
    'overlap '+u.key+' with '+v.key);
 }
}
test('resurrection opens only the required places in a siege on either side, without damage',()=>{
 for(const s of [0,1])for(const [id,n,count] of [[REVIVE,5,1],[119,5,1],[RAISE,5,3],[RAISE,4,3],[RAISE,2,3]]){
  const g=new Game(),p=g.players[s],enemies=surround(g,s,n);
  const before=enemies.map(u=>({...u})),chosen=[1,0,3].slice(0,count).map(id=>({id}));
  p.grave.push(...chosen);
  assert.equal(fromGrave(g,s,id,chosen),'');
  g.advanceReal(6);assert.deepEqual(enemies,before);assert.equal(g.events.length,0);
  resolveTop(g);
  const army=g.troops(s);
  assert.deepEqual(army.map(u=>u.card),chosen.map(x=>x.id));
  assert.equal(army[0].hp,cards[1].hp+(id===119?2:0));
  assert.ok(army.every(u=>Math.hypot(u.x-p.base.x,u.y-p.base.y)<1.42));
  assert.ok(chosen.every(x=>!p.grave.includes(x)));
  const dist=u=>Math.hypot(u.x-p.base.x,u.y-p.base.y);
  assert.equal(enemies.filter((u,i)=>dist(u)>dist(before[i])).length,Math.max(0,count+n-5));
  assert.ok(enemies.every((u,i)=>u.hp===before[i].hp&&u.next===before[i].next));
  assert.ok(g.history.some(e=>e.text.includes(count+'/'+count+'体復活')));
  checkFormation(g);
 }
});
test('friendly and crystal blockers stay put, including a hostile crystal and a packed escape route',()=>{
 for(const s of [0,1]){
  const g=new Game(),p=g.players[s],y=s?0:9,d=s?1:-1,entries=[0,1,3].map(id=>({id}));
  const fixed=[g.add(s,'unit',1,2,y),g.add(s,'gem',2,4,y),g.add(1-s,'gem',2,2,y+d),
    g.add(s,'gem',3,4,y+d),g.add(1-s,'unit',2,3,y+d),g.add(s,'unit',5,3,y+2*d)];
  const before=fixed.map(u=>({...u}));
  p.grave.push(...entries);assert.equal(fromGrave(g,s,RAISE,entries),'');resolveTop(g);
  assert.deepEqual(fixed,before);
  const army=g.troops(s).filter(u=>!fixed.includes(u));
  assert.equal(army.length,3);assert.ok(army.every(u=>require('./engine.js').home(s,u.y)));
  checkFormation(g);
 }
});
test('a counter prevents displacement, a newly open place is used instead, and a late siege is handled',()=>{
 for(const mode of ['cancel','leave','arrive']){
  const g=new Game(),p=g.players[0],entry={id:1},foes=surround(g,0,mode==='arrive'?4:5);
  p.grave.push(entry);assert.equal(fromGrave(g,0,REVIVE,[entry]),'');
  if(mode==='cancel')queue(g,1,COUNTER);
  if(mode==='leave')foes[0].y=5;
  if(mode==='arrive')foes.push(g.add(1,'unit',2,4,8));
  resolveTop(g);
  assert.equal(g.events.filter(e=>e.type==='shift').length,mode==='arrive'?1:0);
  assert.equal(p.grave.includes(entry),mode==='cancel');
  assert.equal(g.troops(0).length,mode==='cancel'?0:1);
  checkFormation(g);
 }
});
test('capacity is checked before paying and the surviving selection keeps its order on a partial revival',()=>{
 const g=new Game(),p=g.players[0],entries=[1,0,3].map(id=>({id}));
 p.grave.push(...entries);
 for(let i=0;i<6;i++)g.add(0,'unit',2,i,6);
 assert.equal(fromGrave(g,0,RAISE,entries),'');
 assert.equal(fromGrave(g,1,EXILE,[entries[0]]),'');resolveTop(g);
 g.add(0,'unit',2,0,5);g.add(0,'unit',2,1,5);
 assert.match(fromGrave(g,0,RAISE,entries.slice(1)),/上限9体.*1体まで/);
 assert.equal(p.mana,6);assert.equal(p.hand[0],RAISE);
 resolveTop(g);assert.equal(g.troops(0).length,9);
 assert.equal(g.troops(0).at(-1).card,0);assert.ok(p.grave.includes(entries[2]));
 assert.deepEqual(p.exile,[1]);assert.match(g.history[0].text,/1\/3体復活.*墓地.*上限9体/);
 assert.match(fromGrave(g,0,REVIVE,[entries[2]]),/上限9体/);
 assert.equal(p.mana,6);checkFormation(g);
});
test('an entirely occupied home does not spend a resurrection or move any crystals',()=>{
 const g=new Game(),p=g.players[0],entry={id:1};p.grave.push(entry);
 // Fill the home rows with stationary crystals and allies, with opponents fenced in.
 for(let y=9;y>=7;y--)for(let x=0;x<7;x++){
  if(x===3&&y===9)continue;
  if(y===7)g.add(0,'unit',2,x,y);
  else if(g.gems(0).length<4)g.add(0,'gem',2,x,y);
  else if(g.gems(1).length<4)g.add(1,'gem',2,x,y);
  else g.add(1,'unit',2,x,y);
 }
 const before=g.units.map(u=>({...u}));
 assert.match(fromGrave(g,0,REVIVE,[entry]),/自陣の空き不足/);
 assert.equal(p.mana,6);assert.equal(p.hand[0],REVIVE);
 assert.deepEqual(p.grave,[entry]);assert.deepEqual(g.units,before);assert.equal(g.stack.length,0);
});
test('a cramped formation can fit three revivals by leaving an enemy in place',()=>{
 const g=new Game(),entries=[0,1,3].map(id=>({id}));
 for(const [x,y] of [[.5,9],[4,6.5],[6,8.25],[5,7.25],[6,7],[3,7.2]])g.add(0,'unit',2,x,y);
 for(const [x,y] of [[4,9],[2.2,8],[1.5,6.5]])g.add(1,'unit',2,x,y);
 for(const [x,y] of [[2,9],[0,6.5],[1.25,8]])g.add(0,'gem',2,x,y);
 g.add(1,'gem',2,.3,7.75);
 g.players[0].grave.push(...entries);
 assert.equal(fromGrave(g,0,RAISE,entries),'');resolveTop(g);
 assert.equal(g.troops(0).length,9);checkFormation(g);
});

function lay(g,s,id,u=null,relic=null){
 const p=g.players[s];p.hand[0]=id;p.mana=10;
 assert.equal(g.cast(s,0,u?.x,u?.y,relic,u),'',cards[id].name);
 resolveTop(g);
}
test('enchantments stay in play until removed, with separate limits and exact targets',()=>{
 const g=new Game(),p=g.players[0],u=g.add(0,'unit',1,1,2);
 lay(g,0,125);lay(g,0,128);assert.equal(g.attackPower(u),6);
 assert.equal(p.grave.length,0);
 for(const id of [125,130]){p.hand[0]=id;p.mana=6;assert.ok(g.cast(0,0));assert.equal(p.mana,6)}
 lay(g,1,125);assert.equal(g.attackPower(u),8);
 const old=p.enchantments[0];lay(g,1,131,null,old);
 assert.equal(g.attackPower(u),6);assert.deepEqual(p.grave.map(a=>a.id),[125]);
 lay(g,0,132);assert.equal(g.attackPower(u),2);assert.equal(g.effects(1).length,0);
 assert.equal(g.graveChoices(0,118).some(a=>a.id===125),false);
});
test('costs and timers are fixed at cast, and pending enchantments can be countered',()=>{
 const g=new Game(),p=g.players[0];lay(g,0,123);lay(g,1,127);
 assert.equal(g.castSeconds(0,9),3);assert.equal(g.castSeconds(0,11),1);
 assert.equal(g.castSeconds(0,COLLAPSE),6);assert.equal(g.castSeconds(0,124),4);
 assert.equal(g.cost(0,11),2);assert.equal(g.cost(0,121),4);
 const foe=g.add(1,'unit',2,4,5);
 p.hand[0]=9;p.mana=1;
 assert.ok(g.cast(0,0,4,5));p.mana=2;queue(g,0,9,foe);
 assert.equal(p.mana,0);const e=g.stack[0];assert.equal(e.due-e.at,1.5);
 resolveTop(g);assert.equal(foe.hp,7);
 p.mana=8;queue(g,0,121);queue(g,1,COUNTER);resolveTop(g);
 assert.ok(!g.field(0,121));assert.ok(p.grave.some(x=>x.id===121));
});
test('gravity applies to existing and arriving flyers, sanctuary and abundance affect recovery',()=>{
 const g=new Game(),a=g.add(1,'unit',3,2,4);
 lay(g,0,126);const b=g.add(0,'unit',5,2,8);
 const {flying}=require('./engine');
 assert.ok(!flying(a)&&!flying(b));lay(g,1,131,null,g.field(0,126));assert.ok(flying(a)&&flying(b));
 lay(g,0,124);lay(g,1,130);
 const u=g.add(0,'unit',2,3,8);u.hp=2;g.recover();assert.equal(u.hp,4);
 for(const p of g.players)p.mana=0;
 for(const s of [0,1]){g.regenerate(s,g.t-2.5);assert.equal(g.players[s].mana,1.3)}
});
test('the pact has one cooldown and death waves resolve once per fallen monster',()=>{
 const g=new Game(),p=g.players[0];lay(g,0,122);lay(g,1,129);
 const a=g.add(0,'unit',1,2,5),b=g.add(0,'unit',1,3,5),c=g.add(1,'unit',2,4,5);
 p.mana=0;b.hp=1;g.hurt(a,3);
 assert.equal(p.mana,1);assert.equal(b.hp,0);assert.equal(c.hp,c.max-1);
 assert.equal(g.history.filter(e=>e.kind==='loss').length,2);
});
test('march buffs only returning creatures, including a full group',()=>{
 const g=new Game();lay(g,0,121);
 const entries=[1,1,3].map(id=>({id}));g.players[0].grave.push(...entries);
 assert.equal(fromGrave(g,0,RAISE,entries),'');resolveTop(g);
 assert.ok(g.troops(0).every(u=>u.hp===cards[u.id].hp+1&&u.growth===1));
 assert.equal(g.add(0,'unit',1,2,4).growth,0);
});

test('one unit can carry all eight kinds plus repeated gear, with individual seals and removal',()=>{
 const g=new Game(),p=g.players[0],wolf=g.add(0,'unit',1,2,6);
 for(const id of [133,134,135,136,137,138,139,140,134,135,136,140])lay(g,0,id,wolf);
 assert.equal(p.items.length,12);assert.equal(wolf.gearCount,12);assert.equal(p.grave.length,0);
 assert.equal(wolf.max,19);assert.equal(wolf.hp,19);assert.equal(g.range(wolf),3);
 assert.ok(Math.abs(g.speed(wolf)-5*1.4**2*.75**2)<1e-7);
 assert.equal(g.attackPower(wolf),4);wolf.hp=8;assert.equal(g.attackPower(wolf),8);
 const [a,b]=p.items.filter(x=>x.id===135);
 lay(g,1,142,null,a);assert.equal(wolf.max,11);assert.equal(wolf.hp,8);
 g.paused=true;g.advanceReal(30);assert.equal(wolf.max,11);
 g.t+=10;g.expireSeals();assert.equal(wolf.max,19);assert.equal(wolf.hp,8);
 lay(g,1,141,null,b);assert.ok(p.items.includes(a)&&!p.items.includes(b));assert.equal(wolf.max,11);
 assert.equal(g.graveChoices(0,118).length,0);
});
test('one feather at a time, persistent inheritance and paid reuse from base',()=>{
 const g=new Game(),p=g.players[0],wolf=g.add(0,'unit',1,2,6);wolf.card=1;
 for(const id of [138,138,140,140,135])lay(g,0,id,wolf);
 g.hurt(wolf,99);assert.equal(wolf.hp,6);assert.equal(wolf.gearCount,4);
 lay(g,1,COLLAPSE);assert.equal(wolf.hp,6);assert.equal(wolf.gearCount,3);assert.equal(wolf.card,1);
 g.hurt(wolf,99);assert.equal(wolf.hp,0);assert.ok(p.items.every(a=>!a.owner));
 assert.deepEqual(p.grave.map(x=>x.id),[138,138,1]);assert.equal(p.items[0].power,2);
 const heir=g.add(0,'unit',2,3,8);p.mana=0;
 assert.ok(g.reEquip(0,p.items[0],heir));p.mana=3;
 assert.ok(g.reEquip(1,p.items[0],heir));assert.equal(g.reEquip(0,p.items[0],heir),'');
 assert.ok(g.reEquip(0,p.items[0],heir));assert.equal(p.mana,2);assert.equal(g.attackPower(heir),cards[2].atk+2);
 lay(g,1,131,null,p.items[0]);assert.equal(g.attackPower(heir),cards[2].atk);
});
test('each equipped shield cancels a single enemy spell and an area spell passes through',()=>{
 const g=new Game(),u=g.add(0,'unit',2,3,5);
 lay(g,0,139,u);lay(g,0,139,u);lay(g,1,9,u);lay(g,1,9,u);
 assert.equal(u.hp,u.max);assert.ok(g.players[0].items.every(a=>a.spent));
 lay(g,1,9,u);assert.equal(u.hp,u.max-5);
 lay(g,0,139,u);queue(g,1,10,u);resolveTop(g);assert.equal(u.hp,u.max-8);
 assert.equal(g.players[0].items[2].spent,false);
});
test('bows enable real ranged hits on flyers and stacked leech heals from actual damage only',()=>{
 const g=new Game(),wolf=g.add(0,'unit',1,3,6),bird=g.add(1,'unit',3,3,4);
 assert.ok(g.command(wolf,3,4));for(const id of [136,133,133])lay(g,0,id,wolf);
 assert.equal(g.command(wolf,3,4),'');wolf.hp=1;bird.hp=1;
 g.resolve([wolf]);assert.equal(wolf.windup,bird);g.t=wolf.next;g.resolve([wolf]);
 assert.equal(bird.hp,0);assert.equal(wolf.hp,3);
});
test('countered and failed items leave no duplicates, retreat stores equipment without a death bonus',()=>{
 const g=new Game(),p=g.players[0],u=g.add(0,'unit',1,3,7);u.card=1;
 queue(g,0,140,u);queue(g,1,COUNTER);resolveTop(g);assert.equal(p.items.length,0);
 lay(g,0,140,u);queue(g,0,135,u);queue(g,0,RESCUE,u);resolveTop(g);resolveTop(g);
 assert.equal(p.items.length,1);assert.equal(p.items[0].owner,null);assert.equal(p.items[0].power,1);
 assert.deepEqual(p.grave.map(a=>a.id),[140,RESCUE,135]);
 assert.ok(g.events.some(e=>e.reason?.includes('装備先の味方がいなくなりました')));
});
test('opposing orders cannot destroy another copy, and the CPU can equip items at its base',()=>{
 const g=new Game(),u=g.add(1,'unit',1,3,2),p=g.players[1];
 lay(g,1,140,u);lay(g,1,140,u);const [a,b]=p.items;
 g.players[0].hand=[141,131];g.players[0].mana=9;
 assert.equal(g.cast(0,0,null,null,a),'');assert.equal(g.cast(0,1,null,null,a),'');
 resolveTop(g);assert.deepEqual(p.items,[b]);assert.equal(p.grave.length,1);
 assert.equal(g.attackPower(u),3);g.hurt(u,99);assert.equal(b.owner,null);
 const next=g.add(1,'unit',2,4,2);p.mana=1;p.hand=[null,null,null,null,null,null,null];
 assert.ok(g.tryMagic(1));assert.equal(b.owner,next);assert.equal(p.mana,0);
});
test('a shield, sword and armor retain their separate states when ordinary buffs are stripped',()=>{
 const g=new Game(),u=g.add(0,'unit',2,3,5);
 lay(g,0,135,u);lay(g,0,140,u);lay(g,0,23,u);lay(g,1,90,u);
 assert.equal(g.attackPower(u),cards[2].atk+1);assert.equal(u.max,cards[2].hp+8);
 assert.equal(u.hp,u.max-1);
});
test('a slime blasts with its equipped sword before it passes to the next owner',()=>{
 const g=new Game(),u=g.add(0,'unit',0,3,5),v=g.add(1,'unit',2,3,4);
 lay(g,0,140,u);const power=g.attackPower(u);
 g.hurt(u,u.hp,true,u);
 assert.equal(v.hp,v.max-power);assert.equal(g.players[0].items[0].power,2);
});
test('the CPU can break enemy equipment and purge several enemy enchantments',()=>{
 const g=new Game(),u=g.add(0,'unit',2,3,5),p=g.players[1];
 lay(g,0,133,u);lay(g,0,124);lay(g,0,125);
 p.hand=[141];p.mana=6;assert.ok(g.tryMagic(1));resolveTop(g);
 assert.equal(g.players[0].items.length,0);
 p.hand=[132];assert.ok(g.tryMagic(1));resolveTop(g);
 assert.equal(g.effects(0).length,0);
});
