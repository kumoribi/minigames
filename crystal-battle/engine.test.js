const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const {Game,GAP,MINION,GROW,POISON,GUST,COLLAPSE,BLACK,RED,cards,presets,validDeck,pool,secondsLeft,MATCH_SECONDS}=require('./engine.js');
// All other rule tests use simulation seconds. Drive the public frame clock here.
function runSeconds(g,seconds){
 for(let i=0;i<Math.round(seconds*20);i++)g.advanceReal(.05);
}
test('half speed: mana for both sides, healing and six minute timeout',()=>{
 const g=new Game();g.aiAt=999;
 assert.equal(secondsLeft(MATCH_SECONDS),360);
 for(const p of g.players)p.mana=0;
 const gem=g.add(0,'gem',2,1,7);gem.hp=8;gem.muted=2;
 runSeconds(g,5);assert.equal(g.t,0);g.paused=false;
 runSeconds(g,3.95);assert.ok(g.players.every(p=>p.mana<1));
 runSeconds(g,.05);assert.ok(g.players.every(p=>p.mana===1));
 runSeconds(g,1.95);assert.equal(gem.hp,8);
 runSeconds(g,.05);assert.equal(gem.hp,9);
 g.hurt(gem,gem.hp);runSeconds(g,353.95);assert.equal(g.result,null);
 assert.equal(secondsLeft(MATCH_SECONDS-g.t),1);
 runSeconds(g,.05);assert.equal(g.result,2);assert.ok(g.paused);
});
test('real seconds: wolf, dragon, guardian, strike and CPU intervals',()=>{
 for(const [id,delay] of [[1,1.2],[5,2],[2,6]]){
  const g=new Game(),u=g.add(0,'unit',id,2,8);
  g.aiAt=999;g.paused=false;g.command(u,2,4);runSeconds(g,.9);
  assert.equal(u.y,8);runSeconds(g,delay/2);assert.ok(Math.abs(u.y-7.5)<1e-6);
  runSeconds(g,delay/2);assert.ok(Math.abs(u.y-7)<1e-6);
 }
 const g=new Game(),v=g.add(1,'gem',2,1,5);
 g.add(0,'unit',1,1,6);g.paused=false;
 runSeconds(g,4.45);assert.equal(v.hp,10);
 runSeconds(g,.05);assert.equal(v.hp,8);
 const times=[];g.cpu=()=>times.push(g.t*2);
 runSeconds(g,20);assert.deepEqual(times,[6,15,24]);
});
test('both armies gain capacity every 30 real seconds up to ten with no banked mana',()=>{
 const g=new Game();g.aiAt=999;
 assert.equal(g.capWait(),30);g.paused=false;
 for(let c=3;c<=10;c++){
  runSeconds(g,29.95);assert.equal(g.cap(0),c);assert.equal(g.cap(1),c);
  assert.equal(g.capWait(),c===10?0:1);
  runSeconds(g,.05);assert.equal(g.cap(),Math.min(c+1,10));
  assert.ok(g.players.every(p=>p.mana===c));
 }
 g.paused=true;g.tick(15);assert.equal(g.t,120);
});
test('crystals boost mana linearly, silence and freeze overlap, destruction preserves mana',()=>{
 for(const side of [0,1])for(let count=0;count<=4;count++){
  const g=new Game(),p=g.players[side];g.aiAt=999;g.paused=false;p.mana=0;
  for(let x=0;x<count;x++)g.add(side,'gem',2,x,side?2:7);
  for(let i=0;i<240;i++)g.advanceReal(1/60);
  assert.equal(p.mana,1+.1*count);assert.equal(g.cap(side),3);
  if(count){
   const gem=g.gems(side)[0];gem.muted=g.t+1.5;p.mana=0;p.freeze=g.t+1;
   g.tick(2);assert.ok(Math.abs(p.mana-(.5+.05*count-.025))<1e-8);
   const before=p.mana;g.hurt(gem,12);assert.equal(p.mana,before);
   assert.equal(g.cap(side),3);assert.equal(g.manaBonus(side),.1*(count-1));
  }
 }
});
test('four crystals including starting crystals, fifth rejected without cost, space returns on break',()=>{
 const g=new Game(true),p=g.players[0];assert.equal(p.mana,3);assert.equal(g.cap(),3);
 prepare(g,2);assert.equal(g.place(0,3,true,0,7),'');
 g.t=8;prepare(g,2);const before=JSON.stringify(p);
 assert.match(g.place(0,3,true,6,7),/4/);assert.equal(JSON.stringify(p),before);
 const a=g.at(0,7);a.muted=30;assert.match(g.place(0,3,true,6,7),/4/);
 g.hurt(a,12);assert.equal(g.place(0,3,true,6,7),'');assert.equal(g.gems(0).length,4);
 assert.equal(g.gems(1).length,3);
});
test('area spells spend on empty board edges but never off-board or without mana',()=>{
 for(const id of [10,14]){
  const g=new Game(),p=g.players[0];prepare(g,id);
  assert.ok(g.cast(0,3,-.51,4));assert.equal(p.hand[3],id);
  p.mana=0;assert.ok(g.cast(0,3,1,2));assert.equal(p.hand[3],id);
  p.mana=3;assert.equal(g.cast(0,3,-.4,9.4),'');
  assert.equal(p.hand[3],null);assert.equal(p.mana,3-cards[id].cost);
  assert.equal(g.events.filter(e=>e.type==='spell').length,1);
 }
});
test('crystal production pauses, survives relocation, respects silence and leaves autonomous survivors',()=>{
 for(const side of [0,1]){
  const g=new Game(),gem=g.add(side,'gem',2,1,side?1:8);g.aiAt=999;
  runSeconds(g,22);assert.equal(gem.production,0);
  g.paused=false;runSeconds(g,8);prepare(g,15,side);
  assert.equal(g.cast(side,3,4,side?7:2,gem),'');
  prepare(g,17,1-side);assert.equal(g.cast(1-side,3,gem.x,gem.y),'');
  runSeconds(g,20);assert.equal(gem.production,4);
  runSeconds(g,21.95);assert.equal(g.minions(side).length,0);
  runSeconds(g,.05);const [m]=g.minions(side);
  assert.equal(m.hp,1);assert.equal(gem.known,false);assert.ok(g.command(m,3,4));g.toggleGuard(m);assert.equal(m.guard,false);
  assert.equal(g.players[side].mana,g.cap(side));assert.ok(g.plan(m).route);
  g.hurt(gem,gem.hp);runSeconds(g,1);assert.equal(g.minions(side)[0],m);
 }
});
test('separate production limits, blocked spawns, hidden crystals and no saved waves',()=>{
 const g=new Game();g.aiAt=999;g.paused=false;
 for(let i=0;i<4;i++)g.add(0,'gem',2,i*2,8);
 assert.equal(g.add(0,'gem',2,3,4),null);
 for(let i=0;i<9;i++)g.add(0,'unit',1,i%7,4+Math.floor(i/7)).guard=true;
 for(let i=0;i<4;i++)g.add(0,'unit',MINION,i%7,2+Math.floor(i/7));
 g.tick(15);assert.equal(g.minions(0).length,4);assert.equal(g.troops(0).length,9);
 g.hurt(g.minions(0)[0],2);g.tick(.025);assert.equal(g.minions(0).length,3);
 assert.ok(!validDeck([...pool,MINION]));
 const h=new Game(),a=h.add(0,'gem',2,0,0);
 for(const [x,y] of [[1,0],[0,1],[1,1]])h.add(0,'unit',2,x,y);
 h.t=15;h.produce(0);assert.equal(h.minions(0).length,0);assert.equal(a.production,0);
});
test('spell strength, caps and enemy-only area effects',()=>{
 const g=new Game(),p=g.players[0];g.t=75;p.mana=0;prepare(g,18);
 assert.equal(g.cast(0,3),'');assert.equal(p.mana,4);assert.equal(p.freeze,80);
 const u=g.add(1,'unit',2,1,4),v=g.add(1,'unit',MINION,2.4,4);
 prepare(g,9);assert.equal(g.cast(0,3,1,4),'');assert.equal(u.hp,7);
 prepare(g,10);assert.equal(g.cast(0,3,1,4),'');assert.equal(u.hp,4);assert.equal(v.hp,0);
 const gold=g.add(0,'gem',19,0,8);prepare(g,16);
 assert.equal(g.cast(0,3,0,8),'');assert.equal(p.mana,5);assert.equal(gold.hp,0);
});
test('new spells preserve old global wind ID, fit mixed decks and work for CPU',()=>{
 assert.equal(pool.length,25);assert.equal(cards[13].name,'大突風');assert.equal(cards[13].cost,3);
 assert.deepEqual([GROW,POISON,GUST].map(id=>cards[id].cost),[2,3,1]);
 const old=[1,2,2,3,4,5,19,20,9,9,9,10,10,11,12,13,13,14,17,17];
 assert.ok(validDeck(old));assert.ok(presets[4].ids.includes(13));
 for(const id of [GROW,POISON,GUST]){
  const g=new Game();prepare(g,id,1,0);
  g.add(0,'unit',1,2,3);g.add(0,'unit',MINION,3,3);g.add(1,'unit',2,5,6);
  assert.ok(g.tryMagic());assert.equal(g.players[1].hand[0],null);
 }
});
test('collapse destroys the snapshot through shields before blasts and splits, sparing buildings',()=>{
 for(const reverse of [false,true]){
  const g=new Game(),p=g.players[0];prepare(g,COLLAPSE);p.mana=6;
  assert.ok(g.cast(0,3));assert.equal(p.mana,6);
  const gem=g.add(0,'gem',2,1,4),wall=g.add(1,'gem',2,6,6);
  const split=g.add(0,'unit',20,2,5),bomb=g.add(1,'unit',0,2,4);
  const m=g.add(1,'unit',MINION,3,4),gold=g.add(0,'unit',19,5,8);
  const tank=g.add(0,'unit',6,0,6);tank.shield=20;tank.blocks=2;
  if(reverse)g.units.reverse();
  p.mana=5;assert.ok(g.cast(0,3));assert.equal(tank.hp,15);
  p.mana=6;assert.equal(g.cast(0,3),'');
  assert.ok([split,bomb,m,gold,tank].every(u=>u.hp===0&&!g.units.includes(u)));
  assert.deepEqual(g.troops(0).map(u=>u.id),[21,21]);
  assert.deepEqual([gem.hp,wall.hp,p.mana,p.base.hp,g.players[1].base.hp],[9,12,2,90,90]);
  checkDeck(p);
 }
});
test('black altar stacks above cap, preserves overflow through recovery and pays early high costs',()=>{
 const g=new Game(),p=g.players[0];g.aiAt=999;g.paused=false;
 for(const id of [19,MINION]){
  const u=g.add(0,'unit',id,1,6);u.shield=10;u.blocks=2;
  prepare(g,BLACK);assert.equal(g.cast(0,3,1,6),'');assert.equal(u.hp,0);
 }
 assert.equal(p.mana,7);runSeconds(g,4);assert.equal(p.mana,7);
 g.hurt(g.add(0,'unit',19,2,5),1);assert.equal(p.mana,7);
 prepare(g,6);assert.equal(g.place(0,3,false,1,8),'');assert.equal(p.mana,1);
 runSeconds(g,4);assert.equal(p.mana,2);
 prepare(g,BLACK);p.mana=0;g.add(0,'unit',19,1,5);assert.equal(g.cast(0,3,1,5),'');assert.equal(p.mana,4);
});
test('red altar spends first, fills only vacancies in deck order and keeps draw clock',()=>{
 for(const open of [0,1,3]){
  const g=new Game(),p=g.players[0];prepare(g,RED);p.mana=0;
  for(let i=0;i<open;i++)g.spend(p,i);
  const next=p.deck.slice(0,Math.min(2,open+1)),clock=g.nextDraw;
  const u=g.add(0,'unit',open?20:21,2,5);
  assert.equal(g.cast(0,3,2,5),'');assert.equal(u.hp,0);
  assert.equal(p.hand.filter(id=>id!=null).length,4-open+next.length);
  assert.deepEqual(open?p.hand.filter(id=>id!=null).slice(0,1):[p.hand[3]],[next[0]]);
  if(next.length===2)assert.equal(p.hand[open===1?3:1],next[1]);
  if(open)assert.equal(g.troops(0).length,2);
  assert.equal(g.nextDraw,clock);checkDeck(p);
 }
});
test('altars reject hostile or missing units and structures, CPU uses all three spells',()=>{
 for(const id of [BLACK,RED]){
  const g=new Game(),p=g.players[0];prepare(g,id);const snapshot=JSON.stringify(p);
  g.add(0,'gem',2,0,8);g.add(1,'unit',1,1,3);
  for(const [x,y] of [[0,8],[1,3],[3,9],[3,0],[4,4]])assert.ok(g.cast(0,3,x,y));
  assert.equal(JSON.stringify(p),snapshot);
 }
 for(const id of [BLACK,RED,COLLAPSE]){
  const g=new Game(),p=g.players[1];prepare(g,id,1,0);p.mana=id===COLLAPSE?6:0;
  g.spend(p,1);const m=g.add(1,'unit',MINION,2,3);
  for(let i=0;i<3;i++)g.add(0,'unit',2,i,5);
  assert.ok(g.tryMagic());assert.equal(m.hp,0);assert.equal(p.deck.at(-1),id);
 }
});
test('growth stacks on one individual through recall, powers strikes, minions and explosions',()=>{
 const g=new Game(),a=g.add(0,'unit',2,2,4),v=g.add(1,'unit',2,3,4),gem=g.add(0,'gem',2,2,6);
 g.t=60;g.players[0].mana=7;g.hurt(a,3);
 prepare(g,GROW);assert.ok(g.cast(0,3,v.x,v.y));assert.ok(g.cast(0,3,gem.x,gem.y));
 for(let i=0;i<2;i++){prepare(g,GROW);assert.equal(g.cast(0,3,a.x,a.y),'')}
 assert.deepEqual([a.hp,a.max,g.attackPower(a),g.attackPower(v),cards[2].hp],[13,16,5,1,12]);
 g.t++;g.act(a);assert.equal(v.hp,7);
 prepare(g,12);assert.equal(g.cast(0,3,a.x,a.y),'');assert.deepEqual([a.hp,a.max,g.attackPower(a)],[16,16,5]);
 const m=g.add(0,'unit',MINION,4,6);prepare(g,GROW);assert.equal(g.cast(0,3,4,6),'');
 assert.deepEqual([m.hp,m.max,g.attackPower(m)],[3,3,3]);
 const bomb=g.add(0,'unit',0,3,5);prepare(g,GROW);g.players[0].mana=2;
 assert.equal(g.cast(0,3,3,5),'');g.hurt(bomb,3);assert.equal(v.hp,2);
});
test('poison lasts six pulses, hits both teams at radius two, respects pause, movement and structures',()=>{
 const g=new Game(),a=g.add(0,'unit',2,1,4),b=g.add(1,'unit',2,5,4),m=g.add(1,'unit',MINION,3,5);
 const gem=g.add(0,'gem',2,3,3);for(const u of [a,b,m])u.next=100;
 g.aiAt=999;prepare(g,POISON);assert.equal(g.cast(0,3,3,4),'');runSeconds(g,4);
 g.paused=false;runSeconds(g,1.95);assert.equal(m.hp,1);
 runSeconds(g,.05);assert.deepEqual([a.hp,b.hp,m.hp,gem.hp],[11,11,0,12]);
 b.y=6.5;runSeconds(g,10);assert.deepEqual([a.hp,b.hp,m.hp,gem.hp],[6,11,0,12]);
 assert.equal(g.zones.length,0);runSeconds(g,2);assert.equal(a.hp,6);
});
test('staggered overlapping poison does not stack or drain extra shield charges',()=>{
 const g=new Game(),u=g.add(0,'unit',2,3,8);u.next=100;g.aiAt=999;
 prepare(g,POISON);g.cast(0,3,3,8);g.paused=false;runSeconds(g,1);
 prepare(g,POISON,1);g.cast(1,3,3,8);u.blocks=2;u.shield=9;
 runSeconds(g,2);assert.equal(u.blocks,1);runSeconds(g,2);assert.equal(u.blocks,0);
 runSeconds(g,2);assert.equal(u.hp,12);assert.equal(g.players[0].base.hp,90);
 runSeconds(g,2);assert.equal(u.hp,11);
});
test('single gust rejects allies and structures and only pushes its target for one mana',()=>{
 for(const s of [0,1]){
  const g=new Game(),y=s?2:7,a=g.add(1-s,'unit',MINION,1,y),b=g.add(1-s,'unit',1,2,y);
  g.add(s,'unit',1,4,y);g.add(1-s,'gem',2,5,y);prepare(g,GUST,s);
  for(const x of [0,4,5])assert.ok(g.cast(s,3,x,y));
  assert.equal(g.cast(s,3,1,y),'');assert.deepEqual([a.y,b.y,g.players[s].mana],[s?7:2,y,2]);
 }
});
test('real cooldowns and duration messages agree',()=>{
 const g=new Game(),p=g.players[0];
 prepare(g,2,0,0);prepare(g,1,0,1);
 assert.equal(g.place(0,0,true,1,7),'');assert.match(g.place(0,1,true,2,7),/16秒/);
 assert.equal(g.exchange(0,3),'');assert.match(g.exchange(0,4),/30秒/);
 g.aiAt=999;g.paused=false;runSeconds(g,16);
 assert.equal(g.place(0,1,true,2,7),'');assert.equal(secondsLeft(p.swapAt-g.t),14);
 runSeconds(g,14);assert.equal(g.exchange(0,4),'');
});
test('opening wolves trade lethal strikes regardless of array order',()=>{
 for(const reverse of [false,true]){
  const g=new Game(true);g.aiAt=999;
  if(reverse)g.units.reverse();
  g.paused=false;
  for(let i=0;i<23;i++)g.tick(.05);
  assert.deepEqual(g.units.filter(u=>u.type==='unit'&&u.id===1).map(u=>u.hp),[1,1]);
  g.events.length=0;
  for(let i=0;i<36;i++)g.tick(.05);
  assert.equal(g.units.filter(u=>u.type==='unit'&&u.id===1).length,0);
  assert.deepEqual(g.events.filter(e=>['strike','hit'].includes(e.type)).map(e=>e.type),
    ['strike','strike','hit','hit']);
 }
});
test('simultaneous base kills draw',()=>{
 const g=new Game(false);
 for(const p of g.players)p.base.hp=1;
 g.add(0,'unit',1,3,1);g.add(1,'unit',1,3,8);
 g.paused=false;g.tick(.45);
 assert.equal(g.result,2);
});
test('shield cancels one strike and chained explosions fire once per unit',()=>{
 const g=new Game(false),target=g.add(1,'unit',2,3,4);
 target.shield=4;target.blocks=1;
 const actors=[2,4].map(x=>g.add(0,'unit',1,x,4));
 g.t=1;g.resolve(actors);
 assert.equal(target.hp,target.max-cards[1].atk);
 assert.equal(target.shield,0);
 const a=g.add(0,'unit',0,0,5),b=g.add(1,'unit',0,0,4);
 g.t=2;g.resolve([a,b]);
 assert.deepEqual(g.events.filter(e=>e.type==='blast').map(e=>e.key),[a.key,b.key]);
});
test('both sides can walk through allied troops, minions and crystals but not bases',()=>{
 for(const s of [0,1]){
  const g=new Game(),u=g.add(s,'unit',1,0,5);
  g.add(s,'unit',2,1,5).guard=true;
  g.add(s,'unit',MINION,2,5).next=999;
  g.add(s,'gem',2,3,5);
  g.command(u,4,5);u.guard=true;g.aiAt=999;g.paused=false;
  assert.deepEqual(g.plan(u).route,[{x:4,y:5}]);
  runSeconds(g,6);assert.deepEqual([u.x,u.y,u.order],[4,5,null]);
  const base=g.players[s].base;
  assert.ok(g.path({x:1,y:base.y,s},{x:5,y:base.y},0).length>1);
 }
});
test('a filled goal gets a nearby stop and an impassable wall does not erase orders',()=>{
 const g=new Game(),u=g.add(0,'unit',1,3,7);g.aiAt=999;g.paused=false;
 g.command(u,3,4);u.guard=true;
 const wall=[0,1,2,3].map(i=>g.add(1,'gem',2,.75+i*1.5,5));
 runSeconds(g,1.5);assert.ok(g.plan(u).blocked);assert.deepEqual(u.order,{x:3,y:4});
 g.hurt(wall[1],12);g.hurt(wall[2],12);
 const gem=g.add(0,'gem',2,3,4);
 assert.ok(g.plan(u).alternate);runSeconds(g,5);
 assert.equal(u.order,null);assert.ok(Math.abs(Math.hypot(u.x-gem.x,u.y-gem.y)-GAP)<1e-6);
});
test('guarding during a crossing clears the occupied position without moving the defender',()=>{
 const g=new Game(),u=g.add(0,'unit',1,2,6),v=g.add(0,'unit',2,2,5);
 v.guard=true;g.aiAt=999;g.paused=false;g.command(u,2,3);
 runSeconds(g,2);assert.ok(u.crossing);g.command(u,u.x,u.y);g.toggleGuard(u);
 runSeconds(g,3);assert.ok(g.free(u.x,u.y,u));assert.deepEqual([v.x,v.y],[2,5]);
});
test('attackers spread out at melee range and retain the locked spell target while crossing',()=>{
 const g=new Game(),a=g.add(0,'unit',1,3,6),b=g.add(0,'unit',1,3,5),v=g.add(1,'unit',2,3,3);
 v.next=999;g.aiAt=999;g.paused=false;runSeconds(g,5);
 assert.ok(g.free(a.x,a.y,a)&&g.free(b.x,b.y,b));assert.ok(v.hp<=8);
 a.x=b.x;a.y=b.y;prepare(g,GROW);
 assert.equal(g.cast(0,3,a.x,a.y,null,a),'');assert.equal(a.growth,2);assert.equal(b.growth,0);
});
test('a crowded front spreads around one opponent and excess attackers wait clear',()=>{
 const g=new Game();g.paused=false;g.aiAt=999;
 for(let i=0;i<7;i++)g.add(0,'unit',1,i,7);
 const enemy=g.add(1,'unit',2,3,3);enemy.next=999;enemy.hp=enemy.max=999;
 runSeconds(g,30);
 assert.ok(g.troops(0).every(u=>g.free(u.x,u.y,u)));
 assert.ok(g.troops(0).filter(u=>g.plan(u).attack===enemy).length>=3);
 assert.ok(g.troops(0).some(u=>g.plan(u).blocked));
});
test('preview detours around corners and shared destinations never stack',()=>{
 const g=new Game(false),a=g.add(0,'unit',1,2,5);
 g.add(1,'gem',2,3,5);g.command(a,4,5);
 const path=g.plan(a).route;
 assert.ok(path.length>1);
 a.guard=true;g.aiAt=999;g.paused=false;
 for(let i=0;i<140;i++){
  g.tick(.025);assert.ok(Math.hypot(a.x-3,a.y-5)>=GAP-1e-6);
 }
 assert.deepEqual([a.x,a.y],[4,5]);
 const movers=[1,3].map(x=>g.add(0,'unit',1,x,7));
 for(const u of movers){g.command(u,2,7);u.guard=true}
 runSeconds(g,3);
 assert.ok(Math.abs(movers[0].x-movers[1].x)>=GAP-1e-6);
});
test('direct movement follows arbitrary angles without snapping and stops at the requested point',()=>{
 const g=new Game(),a=g.add(0,'unit',1,1.1,6.2);
 a.guard=true;g.paused=false;g.aiAt=999;
 assert.equal(g.command(a,3.5,4.4),'');
 runSeconds(g,2.1);
 assert.ok(Math.abs(a.x-1.9)<1e-6&&Math.abs(a.y-5.6)<1e-6);
 runSeconds(g,3);assert.deepEqual([a.x,a.y],[3.5,4.4]);
 assert.ok(g.command(a,NaN,1));
 assert.equal(g.command(a,3.68,4.48),'');runSeconds(g,.4);
 assert.deepEqual([a.x,a.y],[3.68,4.48]);
});
test('circular targeting excludes diagonal corners and uses moving centres',()=>{
 const g=new Game(),u=g.add(0,'unit',1,2,4),v=g.add(1,'unit',2,3.15,5.15);
 assert.ok(!g.plan(u).attack);prepare(g,10);
 assert.equal(g.cast(0,3,2,4),'');assert.equal(v.hp,12);v.x=2.4;v.y=4.85;prepare(g,10);g.players[0].mana=3;
 assert.equal(g.plan(u).attack,v);assert.equal(g.cast(0,3,2,4),'');assert.equal(v.hp,9);
});
test('targeting and generic damage effects preserve crystal secrecy',()=>{
 const g=new Game(false),a=g.add(0,'unit',1,2,5),gem=g.add(1,'gem',2,3,5);
 g.command(a,3,5);assert.equal(g.plan(a).attack,gem);
 g.t=1;g.resolve([a]);
 assert.equal(g.visible(gem,0),null);
 assert.ok(g.events.every(e=>e.id===null&&!e.value.includes(cards[2].name)));
});
// Set up known draws without duplicating or removing cards.
function prepare(g,id,s=0,slot=3){
 const p=g.players[s],a=[...p.hand,...p.deck].filter(id=>id!=null);
 let k=a.indexOf(id);
 if(k<0){k=a.findLastIndex(v=>a.indexOf(v)!==a.lastIndexOf(v));assert.ok(k>=0);a[k]=id}
 [a[slot],a[k]]=[a[k],a[slot]];
 p.hand=a.slice(0,5);p.deck=a.slice(5);
}
function checkDeck(p){
 assert.equal(p.hand.length,5);assert.equal(p.deck.length,15+p.hand.filter(id=>id==null).length);
 assert.ok(validDeck([...p.hand,...p.deck].filter(id=>id!=null)));
}
test('spells reject invalid targets, mana shortages, crystal conversion and finished matches',()=>{
 const g=new Game(true),p=g.players[0];prepare(g,9);prepare(g,11,0,4);prepare(g,0,0,0);const before=JSON.stringify(p);
 for(const [x,y] of [[3,0],[1,1],[2,6],[0,0],[-1,2]])assert.ok(g.cast(0,3,x,y));
 assert.ok(g.place(0,3,true,0,7));assert.ok(g.place(0,4,false,0,7));
 assert.ok(g.cast(0,0,1,3));assert.equal(JSON.stringify(p),before);
 p.mana=0;assert.ok(g.cast(0,3,1,3));assert.equal(g.at(1,3).hp,3);
 p.mana=3;g.result=0;assert.ok(g.cast(0,3,1,3));assert.equal(g.at(1,3).hp,3);
});
test('lightning and fireball affect only enemy units and leave their slot empty',()=>{
 const g=new Game(true),p=g.players[0];p.mana=6;prepare(g,9);
 prepare(g,2,0,5);const expected=p.hand.slice();expected[3]=null;
 const ally=g.add(0,'unit',2,2,3),gem=g.add(1,'gem',2,2,2);
 assert.equal(g.cast(0,3,1,3),'');assert.equal(g.at(1,3),undefined);
 assert.deepEqual(p.hand,expected);assert.equal(p.mana,5);prepare(g,10);
 assert.ok(g.cast(0,3,-1,9));assert.equal(g.cast(0,3,2,3),'');
 assert.deepEqual([g.at(3,3).hp,ally.hp,gem.hp,p.mana],[9,12,12,3]);
 checkDeck(p);
});
test('shield refreshes to two charges for twelve real seconds',()=>{
 const g=new Game(true),u=g.at(5,6);
 prepare(g,11);assert.equal(g.cast(0,3,5,6),'');g.t=1;prepare(g,11);g.cast(0,3,5,6);
 assert.equal(u.shield,7);g.hurt(u,5);g.hurt(u,1);assert.equal(u.hp,12);g.hurt(u,1);assert.equal(u.hp,11);
 prepare(g,11);g.cast(0,3,5,6);g.t=7;g.hurt(u,1);assert.equal(u.hp,10);
});
test('return checks adjacent cells and cancels pursuit',()=>{
 const g=new Game(false),u=g.add(0,'unit',1,0,3);
 u.hp=1;g.command(u,3,0);prepare(g,12);
 for(const [x,y] of [[2,8],[3,8],[4,8],[2,9],[4,9]])g.add(0,'unit',2,x,y);
 assert.ok(g.cast(0,3,0,3));assert.equal(u.hp,1);g.hurt(g.at(2,8),12);assert.equal(g.cast(0,3,0,3),'');
 assert.equal(u.hp,3);assert.equal(g.at(2,8),u);assert.equal(u.order,null);assert.ok(u.guard);
});
test('gust pushes from both sides and respects boundaries, allies and obstacles',()=>{
 for(const s of [0,1]){
  const g=new Game(false),dy=s?1:-1;
  const a=g.add(1-s,'unit',1,2,4),b=g.add(1-s,'unit',1,3,4),friend=g.add(s,'unit',1,4,4);
  const wall=g.add(0,'gem',2,3,4+dy),minion=g.add(1-s,'unit',MINION,6,s?1:8);
  prepare(g,13,s);
  assert.equal(g.cast(s,3),'');assert.deepEqual([a.y,friend.y],[s?9:0,4]);
  assert.equal(minion.y,s?6:3);assert.equal(g.players[s].mana,0);assert.equal(wall.y,4+dy);assert.ok(Math.abs(b.y-4-dy*(1-GAP))<1e-5);
  a.y=s?9:0;prepare(g,13,s);g.players[s].mana=3;assert.equal(g.cast(s,3,2,a.y),'');assert.equal(a.y,s?9:0);
 }
});
test('gravity only moves enemies without stacking or pulling structures',()=>{
 const g=new Game(false),a=g.add(0,'unit',1,1,4),b=g.add(1,'unit',1,5,4);
 const gem=g.add(1,'gem',2,3,5);prepare(g,14);
 assert.equal(g.cast(0,3,3,4),'');assert.equal(a.x,1);assert.equal(b.x,3);
 assert.equal(g.at(3,5),gem);assert.equal(new Set(g.units.map(u=>u.x+7*u.y)).size,g.units.length);
});
test('relocation heals a damaged crystal across the board and forced detonation resolves only once',()=>{
 const g=new Game(true),gem=g.at(1,8),bomb=g.at(3,8);
 g.players[0].mana=0;g.hurt(gem,6);gem.production=7;prepare(g,15);
 assert.ok(g.cast(0,3,3,0,gem));assert.ok(g.cast(0,3,2,6,gem));
 assert.equal(g.cast(0,3,0,1,gem),'');assert.equal(g.at(0,1),gem);assert.equal(gem.hp,10);assert.equal(gem.production,7);
 assert.equal(g.gems(0).length,3);prepare(g,16);
 const enemy=g.add(1,'unit',2,3,7);
 assert.equal(g.cast(0,3,3,8),'');assert.equal(enemy.hp,9);assert.equal(g.gems(0).length,2);assert.equal(g.cap(0),3);
 g.hurt(bomb,1);assert.equal(enemy.hp,9);assert.equal(g.players[0].mana,2);
});
test('silence hides identity and disables healing, scouting and detonation for twenty real seconds',()=>{
 const g=new Game(false),gem=g.add(1,'gem',3,2,4),secret=g.add(0,'gem',0,2,5);
 prepare(g,17);assert.equal(g.cast(0,3,2,4),'');g.act(gem);
 assert.ok(!secret.known&&!gem.known);assert.equal(g.inRecovery(1,gem),false);
 g.t=10;g.act(gem);assert.ok(secret.known&&gem.known);assert.ok(g.inRecovery(1,gem));
 const v=g.add(1,'unit',2,3,5);prepare(g,17,1);g.cast(1,3,2,5);g.hurt(secret,1);
 assert.equal(v.hp,12);
});
test('borrowing caps mana and stops regeneration for ten real seconds',()=>{
 const g=new Game(false),p=g.players[0];g.aiAt=999;prepare(g,18);
 assert.ok(g.cast(0,3));p.mana=1;assert.equal(g.cast(0,3),'');assert.equal(p.mana,3);
 p.mana=0;prepare(g,18);assert.ok(g.cast(0,3));g.tick(10);assert.equal(g.t,0);
 g.paused=false;g.tick(5);assert.equal(p.mana,0);g.tick(2);assert.equal(p.mana,1);
});
test('CPU targets visible units, never sees the identity of a hidden enemy crystal',()=>{
 const g=new Game(true);prepare(g,9,1,0);g.tryMagic();assert.equal(g.at(2,6),undefined);
 prepare(g,17,1,0);g.add(1,'unit',2,1,7);g.players[1].mana=5;
 assert.ok(g.tryMagic());assert.ok(g.at(1,8).muted>0);assert.equal(g.visible(g.at(1,8),1),null);
});
test('continuous speed respects pause and keeps attack cadence',()=>{
 for(const [id,frames] of [[1,12],[4,20],[6,30],[2,60]]){
  const g=new Game(false),u=g.add(0,'unit',id,1,8);
  g.aiAt=999;g.paused=false;g.command(u,1,5);
  g.tick(.45);
  for(let i=1;i<=frames;i++){
   g.tick(.05);assert.ok(Math.abs(u.y-(8-i/frames))<1e-6);
  }
  const y=u.y;g.paused=true;g.tick(5);assert.equal(u.y,y);g.paused=false;
  const target=g.add(1,'unit',2,2,y);
  g.command(u,2,y);g.act(u);
  assert.equal(u.next,g.t+1.8);
 }
});
test('recovery pulse is shared, paused with the match, and never reveals a gem',()=>{
 const g=new Game(false),a=g.add(0,'gem',2,1,7),b=g.add(0,'gem',2,3,7);
 const edge=g.add(0,'unit',2,5,7),overlap=g.add(0,'unit',2,3,8);
 const outside=g.add(0,'unit',2,6,5),enemy=g.add(1,'unit',2,1,6);
 for(const u of g.units){u.hp-=2;u.next=100}
 const base=g.players[0].base;
 g.tick(2);assert.equal(edge.hp,10);
 g.paused=false;g.aiAt=100;
 for(let i=0;i<59;i++)g.tick(.05);
 assert.equal(edge.hp,10);g.tick(.05);
 assert.deepEqual([edge.hp,overlap.hp,outside.hp,enemy.hp],[11,11,10,10]);
 assert.deepEqual([base.hp,a.hp,b.hp,a.known,b.known],[88,11,11,false,false]);
 g.hurt(b,b.hp);g.hurt(a,a.hp);g.tick(3);
 assert.equal(edge.hp,11);assert.equal(overlap.hp,12);
 g.tick(3);assert.equal(overlap.hp,12);
});
test('both sides regenerate once per pulse even beside a base and gem, unless silenced',()=>{
 for(const s of [0,1]){
  const g=new Game(false),y=s?1:8;
  const gem=g.add(s,'gem',2,3,y),near=g.add(s,'gem',2,2,y);
  g.hurt(gem,2);g.hurt(near,1);g.hurt(g.players[s].base,1);
  prepare(g,17,1-s);assert.equal(g.cast(1-s,3,3,y),'');
  g.tick(6);assert.equal(near.hp,11);
  g.paused=false;g.aiAt=100;
  for(let i=0;i<60;i++)g.tick(.05);
  assert.deepEqual([gem.hp,near.hp],[10,12]);
  for(let i=0;i<60;i++)g.tick(.05);
  assert.equal(gem.hp,10);runSeconds(g,12);
  assert.deepEqual([gem.hp,near.hp,g.players[s].base.hp],[11,12,89]);
  const heals=g.events.filter(e=>e.type==='heal'&&e.key===gem.key);
  assert.equal(heals.length,1);assert.equal(heals[0].id,null);assert.equal(gem.known,false);
  g.tick(3);g.tick(3);assert.equal(gem.hp,12);
 }
});
test('an isolated crystal heals under attack, but lethal damage resolves before the pulse',()=>{
 for(const hp of [2,12]){
  const g=new Game(false),gem=g.add(0,'gem',2,1,7),wolf=g.add(1,'unit',1,1,6);
  gem.hp=hp;wolf.next=3;g.aiAt=99;g.paused=false;
  for(let i=0;i<60;i++)g.tick(.05);
  assert.equal(gem.hp,hp===2?0:11);
  assert.equal(g.cap(0),3);assert.equal(g.gems(0).length,hp===2?0:1);
  assert.equal(g.events.some(e=>e.key===gem.key&&e.type==='heal'),hp!==2);
 }
});
test('base heals within radius one on both sides, never revives the fallen',()=>{
 for(const s of [0,1]){
  const g=new Game(false),y=s?1:8;
  const u=g.add(s,'unit',1,3,y),v=g.add(s,'unit',1,2,y),dead=g.add(s,'unit',1,4,y);
  u.hp=v.hp=1;g.hurt(dead,3);g.recover();
  assert.deepEqual([u.hp,v.hp,dead.hp],[2,1,0]);
 }
});
test('leaf heals on the first active frame and stacks independently with common recovery',()=>{
 const g=new Game(false),u=g.add(0,'unit',2,2,7),leaf=g.add(0,'gem',4,3,7);
 u.hp=3;u.next=100;g.aiAt=100;runSeconds(g,1);
 assert.equal(u.hp,3);assert.equal(leaf.known,false);
 g.paused=false;runSeconds(g,.05);
 assert.equal(u.hp,5);assert.equal(leaf.known,true);
 runSeconds(g,11.95);assert.equal(u.hp,7);
 runSeconds(g,.05);assert.equal(u.hp,9);
 assert.equal(g.events.filter(e=>e.type==='heal'&&e.from?.key===leaf.key).length,2);
});
test('idle leaf saves its cast, prioritizes lowest ratio in two tiles and respects cooldown on both sides',()=>{
 for(const side of [0,1]){
  const g=new Game(false),leaf=g.add(side,'unit',4,2,4),a=g.add(side,'unit',1,2,5),b=g.add(side,'gem',2,3.2,5.6);
  const enemy=g.add(1-side,'unit',2,3,4),far=g.add(side,'unit',2,5,4);
  leaf.hp=1;enemy.hp=1;g.players[side].base.hp=1;g.t=8;g.support(leaf);
  assert.equal(leaf.heal,0);
  far.hp=1;a.hp=2;b.hp=4;g.act(leaf);
  assert.deepEqual([leaf.hp,a.hp,b.hp,far.hp,enemy.hp],[1,2,6,1,1]);
  assert.equal(g.plan(leaf).patient,b);
  g.t=13.99;g.act(leaf);assert.equal(b.hp,6);
  b.hp=b.max;g.t=14;g.act(leaf);assert.equal(a.hp,3);
  assert.equal(g.events.filter(e=>e.type==='heal').at(-1).value,'＋1');
 }
});
test('leaf follows into range, holds, respects guard and orders, and resumes combat',()=>{
 const g=new Game(false),l=g.add(0,'unit',4,0,5),a=g.add(0,'unit',2,5,5),e=g.add(1,'unit',1,0,4);
 a.hp=4;g.t=1;l.guard=true;assert.equal(g.plan(l).attack,e);
 l.guard=false;assert.equal(g.plan(l).patient,a);
 g.command(l,0,4);assert.equal(g.plan(l).attack,e);
 g.command(l,0,6);assert.equal(g.plan(l).route.at(-1).y,6);
 g.command(l,0,5);
 for(let i=0;i<120;i++){g.act(l);g.t+=.025}
 assert.ok(Math.abs(l.x-3)<1e-6);g.act(l);assert.equal(a.hp,6);
 assert.equal(g.plan(l).route,undefined);assert.equal(e.hp,3);
 a.hp=a.max;g.t++;assert.ok(g.plan(l).target);
});
test('a muted leaf crystal waits for silence to end and never follows',()=>{
 const g=new Game(false),l=g.add(1,'gem',4,1,4),a=g.add(1,'unit',2,4,4);
 a.hp=5;g.t=1;g.act(l);assert.equal(l.x,1);assert.equal(a.hp,5);
 l.muted=6;a.x=3;g.act(l);assert.equal(l.known,false);assert.equal(a.hp,5);
 g.t=6;g.act(l);assert.equal(a.hp,7);assert.equal(l.known,true);
});
test('guard holds the destination, attacks in range, and releases on attack command',()=>{
 const g=new Game(false),u=g.add(0,'unit',1,1,8),v=g.add(1,'unit',2,5,7);
 g.command(u,1,7);g.toggleGuard(u);g.t=1;for(let i=0;i<25;i++){g.act(u);g.t+=.025}
 assert.deepEqual([u.x,u.y,u.guard],[1,7,true]);
 v.x=2;g.act(u);assert.equal(v.hp,10);
 v.x=5;g.t=4;g.act(u);assert.equal(u.x,1);
 g.command(u,5,7);assert.equal(u.guard,false);assert.equal(u.order.target,v);
 g.toggleGuard(u);assert.equal(u.order,null);g.toggleGuard(u);g.act(u);
 assert.notDeepEqual([u.x,u.y],[1,7]);
});
test('setup, placement, mana and cooldown',()=>{
 const g=new Game(false),p=g.players[0];
 for(let i=0;i<3;i++)prepare(g,i,0,i);
 assert.ok(g.place(0,0,false,1,6));
 assert.ok(g.place(0,2,false,1,7));
 assert.equal(g.place(0,2,true,1,7),'');
 assert.equal(g.cap(0),3);assert.equal(g.at(1,7).hp,12);
 assert.ok(g.place(0,1,true,2,7));assert.ok(g.place(0,1,false,1,7));
 g.tick(2);assert.equal(g.t,0);g.paused=false;g.aiAt=100;
 for(let i=0;i<40;i++)g.tick(.05);
 assert.equal(p.mana,3);
 g.hurt(g.at(1,7),12);assert.equal(p.mana,3);
 assert.equal(g.place(0,1,false,2,7),'');assert.equal(p.mana,1);
 assert.ok(g.place(0,0,false,3,7));
 checkDeck(p);
});
test('hidden, scouted, triggered and dead crystals',()=>{
 for(const s of [0,1]){
  const g=new Game(false),u=g.add(s,'gem',0,3,4),v=g.add(1-s,'unit',2,3,5);
  assert.equal(g.visible(u,s),0);assert.equal(g.visible(u,1-s),null);
  const owl=g.add(1-s,'unit',3,3,7);g.act(owl);assert.equal(u.known,false);
  owl.y=6;g.act(owl);assert.equal(g.visible(u,1-s),0);
  g.hurt(u,1);g.hurt(u,1);assert.equal(v.hp,9);assert.equal(owl.hp,2);
  assert.equal(g.events.filter(e=>e.type==='blast').length,1);
 }
});
test('chained explosions resolve once and never hurt allies',()=>{
 const g=new Game(false),a=g.add(0,'gem',0,3,4),b=g.add(1,'gem',0,3,5);
 const friend=g.add(0,'unit',1,3,3);g.hurt(a,1);
 assert.equal(b.hp,0);assert.equal(friend.hp,3);assert.ok(a.known&&b.known);
 assert.equal(g.events.filter(e=>e.type==='blast').length,2);
});
test('healing gem reveals only when it heals',()=>{
 const g=new Game(false),a=g.add(0,'gem',4,2,3),b=g.add(0,'unit',2,1,3);
 g.t=6;g.act(a);assert.equal(a.known,false);g.hurt(b,4);g.t=12;g.act(a);
 assert.equal(b.hp,10);assert.equal(a.known,true);
});
test('orders respect obstacles and repeated commands cannot bypass cooldown',()=>{
 const g=new Game(false),a=g.add(0,'unit',1,1,5),b=g.add(1,'unit',2,2,5);
 g.add(0,'gem',4,1,4);assert.equal(g.command(a,1,4),'');assert.ok(g.plan(a).alternate);
 assert.equal(g.command(a,2,5),'');g.t=1;g.act(a);assert.equal(b.hp,10);
 for(let i=0;i<15;i++){g.command(a,2,5);g.act(a)}assert.equal(b.hp,10);
 g.command(a,1,3);g.t=3;g.act(a);assert.equal(a.x,1);assert.ok(a.y<5);
});
test('win, loss, draw and timeout',()=>{
 for(const r of [0,1,2]){
  const g=new Game(false);g.paused=false;g.aiAt=999;
  if(r<2)g.hurt(g.players[1-r].base,90);else g.t=179.99;
  g.tick(.05);assert.equal(g.result,r);assert.ok(g.paused);assert.ok(g.place(0,0,false,1,7));
 }
});
test('all hand compositions occur, including at easy level, with a 20-card deck',()=>{
 const orders=new Set(),fragile=new Set(),counts=new Set();
 for(let seed=0;seed<3000;seed++){
  const g=new Game(true,0,seed),p=g.players[0];
  assert.deepEqual(p,new Game(true,0,seed).players[0]);
  for(const side of g.players)checkDeck(side);
  orders.add(p.hand.join());counts.add(p.hand.filter(id=>cards[id].spell).length);
  const gem=g.units.find(u=>u.s&&u.type==='gem'&&u.hp===1);
  assert.equal(g.visible(gem,0),null);fragile.add(gem.id);
 }
 assert.deepEqual(counts,new Set([0,1,2,3,4,5]));
 assert.ok(orders.size>500);assert.deepEqual(fragile,new Set([0,19,20]));
});
test('both sides rotate every slot for free on the same 15s cooldown per side',()=>{
 const g=new Game(true);
 for(const s of [0,1]){
  const p=g.players[s];assert.ok(g.exchange(s,-1));assert.ok(g.exchange(s,5));
  for(let n=0;n<40;n++){
   g.t=n*15;
   const i=n%5,expected=p.hand.slice(),used=p.hand[i];expected[i]=p.deck[0];
   assert.equal(g.exchange(s,i),'');assert.deepEqual(p.hand,expected);
   assert.equal(p.deck.at(-1),used);checkDeck(p);assert.equal(p.mana,3);
   g.tick(20);assert.ok(g.exchange(s,(i+1)%5));g.t+=14.99;assert.ok(g.exchange(s,i));
  }
 }
 g.t=600;g.result=1;assert.ok(g.exchange(0,3));
});
test('usage leaves stable slots, draw at 8s intervals, full hands never bank a draw',()=>{
 const g=new Game(true),p=g.players[0];g.aiAt=999;g.paused=false;
 runSeconds(g,8);assert.equal(g.nextDraw,8);
 prepare(g,1,0,4);prepare(g,9,0,0);prepare(g,11,0,5);prepare(g,3,0,6);
 const victim=g.add(1,'unit',2,0,1);
 assert.equal(g.place(0,4,false,0,7),'');assert.equal(p.hand[4],null);assert.equal(p.deck.at(-1),1);
 assert.equal(g.cast(0,0,victim.x,victim.y),'');assert.equal(p.hand[0],null);assert.equal(p.deck.at(-1),9);
 assert.ok(g.exchange(0,4));checkDeck(p);
 g.paused=true;runSeconds(g,15);g.paused=false;
 runSeconds(g,7.95);assert.equal(p.hand[0],null);runSeconds(g,.05);
 assert.equal(p.hand[0],11);assert.equal(p.hand[4],null);
 runSeconds(g,8);assert.equal(p.hand[4],3);checkDeck(p);
});
test('crystals use a card and an empty CPU hand waits for the same draw pulse',()=>{
 const g=new Game(),p=g.players[0],cpu=g.players[1];prepare(g,2);
 assert.equal(g.place(0,3,true,1.2,7.1),'');assert.equal(p.hand[3],null);
 for(let i=0;i<5;i++)g.spend(cpu,i);
 g.cpu();assert.ok(cpu.hand.every(v=>v===null));
 g.aiAt=999;g.paused=false;runSeconds(g,8);
 assert.equal(cpu.hand.filter(v=>v!==null).length,1);assert.notEqual(p.hand[3],null);
 for(const side of g.players)checkDeck(side);
});
test('approved attack values, spell costs and full recall healing',()=>{
 assert.deepEqual([0,1,2,3,4,5,6,19,20,21].map(i=>cards[i].atk),[3,2,1,1,1,3,3,1,1,1]);
 assert.deepEqual(cards.slice(9,19).map(c=>c.cost),[1,2,1,1,3,2,0,0,1,0]);
 const g=new Game(false),u=g.add(0,'unit',2,1,5);u.hp=6;prepare(g,12);
 assert.equal(g.cast(0,3,1,5),'');assert.equal(u.hp,12);assert.ok(u.guard);
});
test('formation only moves original friendly pieces to free legal tiles before play',()=>{
 const g=new Game(true),gem=g.at(3,8),wolf=g.at(2,6);
 for(const u of [g.at(1,3),g.at(3,9),null])assert.ok(g.arrange(u,0,8));
 assert.ok(g.arrange(gem,0,6));assert.ok(g.arrange(wolf,5,6));
 assert.ok(g.arrange(wolf,1,5));assert.ok(g.arrange(wolf,-1,7));
 assert.equal(g.arrange(gem,0,7),'');assert.equal(g.arrange(wolf,0,6),'');
 assert.equal(g.at(0,7),gem);assert.equal(g.at(0,6),wolf);assert.equal(g.players[0].mana,3);
 prepare(g,1,0,1);assert.ok(g.place(0,1,false,0,6));assert.ok(g.canArrange());
 g.place(0,1,false,1,7);assert.ok(g.arrange(wolf,2,6));
 const h=new Game(true);prepare(h,11);h.cast(0,3,2,6);assert.ok(!h.canArrange());
 h.paused=false;h.tick(.1);h.paused=true;assert.ok(!h.canArrange());
});
test('gold respects post-break cap and mute, and cannot pay twice',()=>{
 for(const muted of [0,6]){
  const g=new Game(false),a=g.add(0,'gem',19,3,6),p=g.players[0];a.muted=muted;p.mana=.5;
  g.hurt(a,1);g.hurt(a,1);assert.equal(p.mana,muted?.5:2.5);
  const b=g.add(0,'gem',19,0,7);g.hurt(b,1);assert.equal(p.mana,muted?2.5:3);
 }
});
test('split uses free adjacent cells, never exceeds nine and children cannot split',()=>{
 for(const n of [0,8,9]){
  const g=new Game(false),a=g.add(0,'gem',20,0,0);
  for(let i=0;i<n;i++)g.add(0,'unit',1,i%7,5+Math.floor(i/7));
  g.add(1,'unit',2,0,1);g.hurt(a,1);
  const kids=g.units.filter(u=>u.id===21);
  assert.equal(kids.length,Math.min(2,9-n));
  for(const kid of kids){assert.equal(kid.x,1);assert.ok(kid.y<=1);g.hurt(kid,1)}
  assert.ok(!g.units.some(u=>u.id===21&&u.hp));
 }
 const g=new Game(false),bomb=g.add(1,'unit',0,3,4);g.add(0,'unit',20,3,5);
 g.hurt(bomb,1);assert.equal(g.units.filter(u=>u.id===21&&u.hp).length,2);
});
test('custom decks, presets, invalid counts and generated-only cards',()=>{
 assert.deepEqual(presets.map(p=>p.ids.filter(id=>!cards[id].spell).length),[12,15,13,11,8]);
 const opponents=new Set();
 for(const p of presets){
  assert.ok(validDeck(p.ids));const original=p.ids.slice();
  for(let i=0;i<30;i++){
   const g=new Game(false,1,i,p.ids);opponents.add(g.cpuPreset);
   for(const s of [0,1]){
    const player=g.players[s],ids=s?presets[g.cpuPreset].ids:p.ids;
    assert.deepEqual([...player.hand,...player.deck].sort(),ids.slice().sort());
   }
  }
  assert.deepEqual(p.ids,original);
 }
 assert.equal(opponents.size,5);
 for(const bad of [[],pool,[...pool,21],[...pool,7],[...pool,8],Array(20).fill(0),[...pool,1,2]]){
  assert.throws(()=>new Game(false,1,1,bad));
 }
 for(const type of [true,false]){
  const ids=pool.filter(id=>!!cards[id].spell===type).flatMap(id=>[id,id,id]).slice(0,20);
  const g=new Game(false,1,10,ids);
  assert.ok(g.players[0].hand.every(id=>!!cards[id].spell===type));
 }
});
test('mulligan keeps unselected cards and conserves all copies without spending mana',()=>{
 for(let mask=1;mask<32;mask++){
  const g=new Game(),p=g.players[0],hand=p.hand.slice(),deck=p.deck.slice();
  const slots=hand.flatMap((_,i)=>mask&(1<<i)?[i]:[]);
  assert.equal(g.units.length,2);assert.equal(g.mulligan(0,slots),'');
  slots.forEach((i,j)=>hand[i]=deck[j]);assert.deepEqual(p.hand,hand);
  assert.deepEqual([...p.hand,...p.deck].sort(),presets[0].ids.slice().sort());
  assert.equal(p.mana,3);assert.equal(p.swapAt,0);assert.ok(g.mulligan(0,[1]));
 }
});
test('invalid mulligans do not consume the offer, card actions and play close it',()=>{
 for(const action of ['place','cast','exchange','tick']){
  const g=new Game(true);prepare(g,1,0,0);prepare(g,9,0,1);
  const saved=JSON.stringify(g);
  for(const bad of [[],[0,0],[5],[-1],[1.5]])assert.ok(g.mulligan(0,bad));
  assert.equal(JSON.stringify(g),saved);assert.ok(g.canRedraw(0));
  if(action==='place')assert.equal(g.place(0,0,true,1,7),'');
  if(action==='cast')assert.equal(g.cast(0,1,1,3),'');
  if(action==='exchange')assert.equal(g.exchange(0,0),'');
  if(action==='tick'){g.paused=false;g.tick(.05);g.paused=true}
  assert.ok(g.mulligan(0,[0]));
 }
});
test('36 seeded CPU games have legal positions, bounded mana and finish',()=>{
 for(let n=0;n<36;n++){
  const g=new Game(n%2,n%3,n);g.paused=false;
  for(let i=0;i<3610&&g.result===null;i++){
   g.tick(.05);
   if(i%10===0){
    for(const u of g.units){
      assert.ok(u.x>=0&&u.x<=6&&u.y>=0&&u.y<=9);
      for(const v of g.units)if(u.key<v.key&&Math.hypot(u.x-v.x,u.y-v.y)<GAP-1e-6){
        assert.equal(u.s,v.s);assert.notEqual(u.type,'base');assert.notEqual(v.type,'base');
        assert.ok(u.crossing||v.crossing);
      }
    }
    g.players.forEach((p,s)=>assert.ok(p.mana>=0&&p.mana<=g.cap(s)+(s===1&&presets[g.cpuPreset].ids.includes(BLACK)?2:0)&&g.gems(s).length<=4&&g.minions(s).length<=4&&g.troops(s).length<=9));
   }
  }
  assert.equal(g.result,1);
 }
});

test('offline manifest covers every versioned Crystal Battle script and stylesheet',()=>{
 const html=readFileSync(join(__dirname,'index.html'),'utf8');
 const worker=readFileSync(join(__dirname,'../service-worker.js'),'utf8');
 const assets=Array.from(html.matchAll(/(?:href|src)="([^"]+\.(?:js|css)[^"]*)"/g),match=>match[1]);
 assert.ok(assets.some(a=>a.startsWith('decks.js?')));
 for(const asset of assets){
  assert.match(asset,/\?v=\d+$/);
  assert.ok(worker.includes("'./crystal-battle/"+asset+"'"),asset);
 }
});
