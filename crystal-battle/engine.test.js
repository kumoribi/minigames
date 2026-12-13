const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,cards}=require('./engine.js');
test('opening wolves trade lethal strikes regardless of array order',()=>{
 for(const reverse of [false,true]){
  const g=new Game(true);
  if(reverse)g.units.reverse();
  g.paused=false;
  for(let i=0;i<21;i++)g.tick(.05);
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
 target.shield=4;
 const actors=[2,4].map(x=>g.add(0,'unit',1,x,4));
 g.t=1;g.resolve(actors);
 assert.equal(target.hp,target.max-cards[1].atk);
 assert.equal(target.shield,0);
 const a=g.add(0,'unit',0,0,5),b=g.add(1,'unit',0,0,4);
 g.t=2;g.resolve([a,b]);
 assert.deepEqual(g.events.filter(e=>e.type==='blast').map(e=>e.key),[a.key,b.key]);
});
test('preview detours around corners and shared destinations never stack',()=>{
 const g=new Game(false),a=g.add(0,'unit',1,2,5);
 g.add(0,'gem',2,3,5);g.command(a,4,5);
 const path=g.plan(a).route;
 assert.equal(path.length,4);
 assert.equal(path[0].x,2);
 g.t=1;g.resolve([a]);
 assert.deepEqual({x:a.x,y:a.y},path[0]);
 const movers=[1,3].map(x=>g.add(0,'unit',1,x,7));
 for(const u of movers)g.command(u,2,7);
 g.t=2;g.resolve(movers);
 assert.equal(movers.filter(u=>u.x===2&&u.y===7).length,1);
});
test('targeting and generic damage effects preserve crystal secrecy',()=>{
 const g=new Game(false),a=g.add(0,'unit',1,2,5),gem=g.add(1,'gem',2,3,5);
 g.command(a,3,5);assert.equal(g.plan(a).attack,gem);
 g.t=1;g.resolve([a]);
 assert.equal(g.visible(gem,0),null);
 assert.ok(g.events.every(e=>e.id===null&&!e.value.includes(cards[2].name)));
});
// Put the requested spell in the first magic slot while preserving the deck.
function prepare(g,id,s=0){
 const p=g.players[s],a=[...p.hand.slice(3),...p.magic];
 const k=a.indexOf(id);assert.ok(k>=0);
 [a[0],a[k]]=[a[k],a[0]];
 p.hand.splice(3,2,...a.slice(0,2));p.magic=a.slice(2);
}
test('spells reject invalid targets, mana shortages, crystal conversion and finished matches',()=>{
 const g=new Game(true),p=g.players[0];prepare(g,9);const before=JSON.stringify(p);
 for(const [x,y] of [[3,0],[1,1],[2,6],[0,0],[-1,2]])assert.ok(g.cast(0,3,x,y));
 assert.ok(g.place(0,3,true,0,7));assert.ok(g.place(0,4,false,0,7));
 assert.ok(g.cast(0,0,1,3));assert.equal(JSON.stringify(p),before);
 p.mana=1;assert.ok(g.cast(0,3,1,3));assert.equal(g.at(1,3).hp,3);
 p.mana=3;g.result=0;assert.ok(g.cast(0,3,1,3));assert.equal(g.at(1,3).hp,3);
});
test('lightning and fireball affect only enemy units and refill only the spell slot',()=>{
 const g=new Game(true),p=g.players[0];p.mana=6;prepare(g,9);
 const next=p.magic[0],other=p.hand[4];
 const ally=g.add(0,'unit',2,2,3),gem=g.add(1,'gem',2,2,2);
 assert.equal(g.cast(0,3,1,3),'');assert.equal(g.at(1,3),undefined);
 assert.deepEqual(p.hand,[0,1,2,next,other]);assert.equal(p.mana,4);prepare(g,10);
 assert.ok(g.cast(0,3,0,9));assert.equal(g.cast(0,3,2,3),'');
 assert.deepEqual([g.at(3,3).hp,ally.hp,gem.hp,p.mana],[10,12,12,1]);
 assert.equal(new Set([...p.hand.slice(3),...p.magic]).size,10);
});
test('shield refreshes for four seconds and absorbs one hit, not multiple hits',()=>{
 const g=new Game(true),u=g.at(5,6);
 prepare(g,11);assert.equal(g.cast(0,3,5,6),'');g.t=1;prepare(g,11);g.cast(0,3,5,6);
 assert.equal(u.shield,5);g.hurt(u,5);assert.equal(u.hp,12);g.hurt(u,1);assert.equal(u.hp,11);
 prepare(g,11);g.cast(0,3,5,6);g.t=5;g.hurt(u,1);assert.equal(u.hp,10);
});
test('return checks adjacent cells and cancels pursuit',()=>{
 const g=new Game(false),u=g.add(0,'unit',1,0,3);
 g.command(u,3,0);prepare(g,12);
 for(const [x,y] of [[2,8],[3,8],[4,8],[2,9],[4,9]])g.add(0,'gem',2,x,y);
 assert.ok(g.cast(0,3,0,3));g.hurt(g.at(2,8),12);assert.equal(g.cast(0,3,0,3),'');
 assert.equal(g.at(2,8),u);assert.equal(u.order,null);assert.ok(u.guard);
});
test('gust pushes from both sides and respects boundaries, allies and obstacles',()=>{
 for(const s of [0,1]){
  const g=new Game(false),dy=s?1:-1;
  const a=g.add(1-s,'unit',1,2,4),b=g.add(1-s,'unit',1,3,4),friend=g.add(s,'unit',1,4,4);
  g.add(0,'gem',2,3,4+dy);prepare(g,13,s);
  assert.equal(g.cast(s,3,3,4),'');assert.deepEqual([a.y,b.y,friend.y],[4+dy*2,4,4]);
  a.y=s?9:0;prepare(g,13,s);g.players[s].mana=3;assert.ok(g.cast(s,3,2,a.y));
 }
});
test('gravity moves both sides without stacking or pulling structures',()=>{
 const g=new Game(false),a=g.add(0,'unit',1,1,4),b=g.add(1,'unit',1,5,4);
 const gem=g.add(1,'gem',2,3,5);prepare(g,14);
 assert.equal(g.cast(0,3,3,4),'');assert.equal(a.x,3);assert.equal(b.x,4);
 assert.equal(g.at(3,5),gem);assert.equal(new Set(g.units.map(u=>u.x+7*u.y)).size,g.units.length);
});
test('relocation preserves a damaged crystal and forced detonation resolves only once',()=>{
 const g=new Game(true),gem=g.at(1,8),bomb=g.at(3,8);
 g.hurt(gem,3);prepare(g,15);
 assert.ok(g.cast(0,3,2,4,gem));assert.ok(g.cast(0,3,2,6,gem));
 assert.equal(g.cast(0,3,0,7,gem),'');assert.equal(g.at(0,7),gem);assert.equal(gem.hp,9);
 assert.equal(g.cap(0),6);prepare(g,16);
 const enemy=g.add(1,'unit',2,3,7);
 assert.equal(g.cast(0,3,3,8),'');assert.equal(enemy.hp,7);assert.equal(g.cap(0),5);
 g.hurt(bomb,1);assert.equal(enemy.hp,7);
});
test('silence hides identity and disables healing, scouting and detonation for six seconds',()=>{
 const g=new Game(false),gem=g.add(1,'gem',3,2,4),secret=g.add(0,'gem',0,2,5);
 prepare(g,17);assert.equal(g.cast(0,3,2,4),'');g.act(gem);
 assert.ok(!secret.known&&!gem.known);assert.equal(g.inRecovery(1,gem),false);
 g.t=6;g.act(gem);assert.ok(secret.known&&gem.known);assert.ok(g.inRecovery(1,gem));
 const v=g.add(1,'unit',2,3,5);prepare(g,17,1);g.cast(1,3,2,5);g.hurt(secret,1);
 assert.equal(v.hp,12);
});
test('borrowing caps mana and stops regeneration for eight active seconds',()=>{
 const g=new Game(false),p=g.players[0];g.aiAt=999;prepare(g,18);
 assert.ok(g.cast(0,3));p.mana=1;assert.equal(g.cast(0,3),'');assert.equal(p.mana,3);
 p.mana=0;prepare(g,18);assert.ok(g.cast(0,3));g.tick(10);assert.equal(g.t,0);
 g.paused=false;g.tick(8);assert.equal(p.mana,0);g.tick(2);assert.equal(p.mana,1);
});
test('CPU targets visible units, never sees the identity of a hidden enemy crystal',()=>{
 const g=new Game(true);prepare(g,9,1);g.tryMagic();assert.equal(g.at(2,6),undefined);
 prepare(g,17,1);g.add(1,'unit',2,1,7);g.players[1].mana=5;
 assert.ok(g.tryMagic());assert.ok(g.at(1,8).muted>0);assert.equal(g.visible(g.at(1,8),1),null);
});
test('normal steps respect speed and pause, attack cadence stays at 1.2 seconds',()=>{
 for(const [id,frames] of [[1,12],[4,20],[6,30],[2,60]]){
  const g=new Game(false),u=g.add(0,'unit',id,1,8);
  g.aiAt=999;g.paused=false;g.command(u,1,5);
  while(u.y===8&&g.t<1)g.tick(.05);
  assert.equal(u.y,7);
  g.paused=true;g.tick(5);g.paused=false;
  for(let i=1;i<frames;i++)g.tick(.05);
  assert.equal(u.y,7);g.tick(.05);assert.equal(u.y,6);
  const target=g.add(1,'unit',2,2,6);
  g.command(u,2,6);g.t=u.next;g.act(u);
  assert.equal(u.next,g.t+1.2);
 }
});
test('recovery pulse is shared, paused with the match, and never reveals a gem',()=>{
 const g=new Game(false),a=g.add(0,'gem',2,1,7),b=g.add(0,'gem',2,3,7);
 const edge=g.add(0,'unit',2,5,5),overlap=g.add(0,'unit',2,2,8);
 const outside=g.add(0,'unit',2,6,5),enemy=g.add(1,'unit',2,1,6);
 for(const u of g.units){u.hp-=2;u.next=100}
 const base=g.players[0].base;
 g.tick(2);assert.equal(edge.hp,10);
 g.paused=false;g.aiAt=100;
 for(let i=0;i<59;i++)g.tick(.05);
 assert.equal(edge.hp,10);g.tick(.05);
 assert.deepEqual([edge.hp,overlap.hp,outside.hp,enemy.hp],[11,11,10,10]);
 assert.deepEqual([base.hp,a.hp,b.hp,a.known,b.known],[88,10,10,false,false]);
 g.hurt(b,10);g.hurt(a,10);g.tick(3);
 assert.equal(edge.hp,11);assert.equal(overlap.hp,12);
 g.tick(3);assert.equal(overlap.hp,12);
});
test('base heals diagonally at one tile on both sides, never revives the fallen',()=>{
 for(const s of [0,1]){
  const g=new Game(false),y=s?1:8;
  const u=g.add(s,'unit',1,2,y),v=g.add(s,'unit',1,1,y),dead=g.add(s,'unit',1,4,y);
  u.hp=v.hp=1;g.hurt(dead,3);g.recover();
  assert.deepEqual([u.hp,v.hp,dead.hp],[2,1,0]);
 }
});
test('leaf ability remains separate from common recovery',()=>{
 const g=new Game(false),u=g.add(0,'unit',2,2,7),leaf=g.add(0,'gem',4,3,7);
 u.hp=3;u.next=100;g.paused=false;g.aiAt=100;g.tick(3);
 assert.equal(u.hp,4);assert.equal(leaf.known,false);
 for(let i=0;i<59;i++)g.tick(.05);
 assert.equal(u.hp,4);assert.equal(leaf.known,false);
 g.tick(.05);assert.equal(u.hp,7);assert.equal(leaf.known,true);
});
test('guard holds the destination, attacks in range, and releases on attack command',()=>{
 const g=new Game(false),u=g.add(0,'unit',1,1,8),v=g.add(1,'unit',2,5,7);
 g.command(u,1,7);g.toggleGuard(u);g.t=1;g.act(u);g.t=2;g.act(u);
 assert.deepEqual([u.x,u.y,u.guard],[1,7,true]);
 v.x=2;g.act(u);assert.equal(v.hp,9);
 v.x=5;g.t=4;g.act(u);assert.equal(u.x,1);
 g.command(u,5,7);assert.equal(u.guard,false);assert.equal(u.order.target,v);
 g.toggleGuard(u);assert.equal(u.order,null);g.toggleGuard(u);g.act(u);
 assert.notDeepEqual([u.x,u.y],[1,7]);
});
test('setup, placement, mana and cooldown',()=>{
 const g=new Game(false),p=g.players[0];
 assert.ok(g.place(0,0,false,1,6));
 assert.ok(g.place(0,2,false,1,7));
 assert.equal(g.place(0,2,true,1,7),'');
 assert.equal(g.cap(0),4);assert.equal(g.at(1,7).hp,12);
 assert.ok(g.place(0,1,true,2,7));assert.ok(g.place(0,1,false,1,7));
 g.tick(2);assert.equal(g.t,0);g.paused=false;g.aiAt=100;
 for(let i=0;i<40;i++)g.tick(.05);
 assert.equal(p.mana,4);
 g.hurt(g.at(1,7),12);assert.equal(p.mana,3);
 assert.equal(g.place(0,1,false,2,7),'');assert.equal(p.mana,1);
 assert.ok(g.place(0,0,false,3,7));assert.equal(new Set([...p.hand.slice(0,3),...p.deck]).size,9);
 assert.equal(new Set([...p.hand.slice(3),...p.magic]).size,10);
});
test('hidden, scouted, triggered and dead crystals',()=>{
 for(const s of [0,1]){
  const g=new Game(false),u=g.add(s,'gem',0,3,4),v=g.add(1-s,'unit',2,3,5);
  assert.equal(g.visible(u,s),0);assert.equal(g.visible(u,1-s),null);
  const owl=g.add(1-s,'unit',3,3,7);g.act(owl);assert.equal(u.known,false);
  owl.y=6;g.act(owl);assert.equal(g.visible(u,1-s),0);
  g.hurt(u,1);g.hurt(u,1);assert.equal(v.hp,7);assert.equal(owl.hp,2);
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
 g.add(0,'gem',4,1,4);assert.ok(g.command(a,1,4));
 assert.equal(g.command(a,2,5),'');g.t=1;g.act(a);assert.equal(b.hp,9);
 for(let i=0;i<15;i++){g.command(a,2,5);g.act(a)}assert.equal(b.hp,9);
 g.command(a,1,3);g.t=3;g.act(a);assert.notEqual(a.x,1);
});
test('win, loss, draw and timeout',()=>{
 for(const r of [0,1,2]){
  const g=new Game(false);g.paused=false;g.aiAt=999;
  if(r<2)g.hurt(g.players[1-r].base,90);else g.t=179.99;
  g.tick(.05);assert.equal(g.result,r);assert.ok(g.paused);assert.ok(g.place(0,0,false,1,7));
 }
});
test('seeded decks have 10 different spells, 3 possible fragile crystals and a guided opening',()=>{
 const orders=new Set(),fragile=new Set();
 for(let seed=0;seed<120;seed++){
  const g=new Game(true,1,seed),p=g.players[0];
  assert.deepEqual(p,new Game(true,1,seed).players[0]);
  const ids=[...p.hand.slice(3),...p.magic];orders.add(ids.join());
  assert.equal(new Set(ids).size,10);
  const gem=g.units.find(u=>u.s&&u.type==='gem'&&u.hp===1);
  assert.equal(g.visible(gem,0),null);fragile.add(gem.id);
 }
 assert.ok(orders.size>100);assert.deepEqual(fragile,new Set([0,19,20]));
 const p=new Game(true,0,10,true).players[0];
 assert.deepEqual([...p.hand.slice(3),p.magic[0]],[9,11,16]);
});
test('spell exchange rotates the preview for free with a shared game-time cooldown',()=>{
 const g=new Game(),p=g.players[0],hand=p.hand.slice(),top=p.magic[0];
 assert.ok(g.exchange(0,1));assert.equal(g.exchange(0,4),'');
 assert.deepEqual(p.hand,[...hand.slice(0,4),top]);assert.equal(p.magic.at(-1),hand[4]);
 assert.equal(p.mana,4);g.tick(20);assert.ok(g.exchange(0,3));
 assert.equal(g.exchange(1,3),'');g.t=14.99;assert.ok(g.exchange(0,4));
 g.t=15;assert.equal(g.exchange(0,3),'');g.t=30;g.result=1;assert.ok(g.exchange(0,4));
});
test('formation only moves original friendly pieces to free legal tiles before play',()=>{
 const g=new Game(),gem=g.at(3,8),wolf=g.at(2,6);
 for(const u of [g.at(1,3),g.at(3,9),null])assert.ok(g.arrange(u,0,8));
 assert.ok(g.arrange(gem,0,6));assert.ok(g.arrange(wolf,5,6));
 assert.ok(g.arrange(wolf,1,5));assert.ok(g.arrange(wolf,-1,7));
 assert.equal(g.arrange(gem,0,7),'');assert.equal(g.arrange(wolf,0,6),'');
 assert.equal(g.at(0,7),gem);assert.equal(g.at(0,6),wolf);assert.equal(g.players[0].mana,4);
 assert.ok(g.place(0,1,false,0,6));assert.ok(g.canArrange());
 g.place(0,1,false,1,7);assert.ok(g.arrange(wolf,2,6));
 const h=new Game();prepare(h,11);h.cast(0,3,2,6);assert.ok(!h.canArrange());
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
test('36 seeded CPU games have legal positions, bounded mana and finish',()=>{
 for(let n=0;n<36;n++){
  const g=new Game(n%2,n%3,n);g.paused=false;
  for(let i=0;i<3610&&g.result===null;i++){
   g.tick(.05);
   if(i%10===0){
    assert.equal(new Set(g.units.map(u=>u.y*7+u.x)).size,g.units.length);
    g.players.forEach((p,s)=>assert.ok(p.mana>=0&&p.mana<=g.cap(s)));
   }
  }
  assert.equal(g.result,1);
 }
});
