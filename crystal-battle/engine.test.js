const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,cards}=require('./engine.js');
test('recovery pulse is shared, paused with the match, and never reveals a gem',()=>{
 const g=new Game(false),a=g.add(0,'gem',2,1,7),b=g.add(0,'gem',2,3,7);
 const edge=g.add(0,'unit',2,5,5),overlap=g.add(0,'unit',2,2,8);
 const outside=g.add(0,'unit',2,6,5),enemy=g.add(1,'unit',2,1,6);
 for(const u of g.units){u.hp-=2;u.next=100}
 const base=g.players[0].base;
 g.tick(2);assert.equal(edge.hp,10);
 g.paused=false;g.aiAt=100;
 for(let i=0;i<39;i++)g.tick(.05);
 assert.equal(edge.hp,10);g.tick(.05);
 assert.deepEqual([edge.hp,overlap.hp,outside.hp,enemy.hp],[11,11,10,10]);
 assert.deepEqual([base.hp,a.hp,b.hp,a.known,b.known],[88,10,10,false,false]);
 g.hurt(b,10);g.hurt(a,10);g.tick(2);
 assert.equal(edge.hp,11);assert.equal(overlap.hp,12);
 g.tick(2);assert.equal(overlap.hp,12);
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
 u.hp=3;u.next=100;g.paused=false;g.aiAt=100;g.tick(2);
 assert.equal(u.hp,4);assert.equal(leaf.known,false);
 g.tick(2);assert.equal(u.hp,7);assert.equal(leaf.known,true);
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
 assert.ok(g.place(0,0,false,3,7));assert.equal(new Set([...p.hand,...p.deck]).size,7);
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
 g.t=4;g.act(a);assert.equal(a.known,false);g.hurt(b,4);g.t=8;g.act(a);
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
