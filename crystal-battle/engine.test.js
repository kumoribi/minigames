const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,cards}=require('./engine.js');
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
