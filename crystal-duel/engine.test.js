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
 const p=g.players[s],all=[...p.hand,...p.deck,...p.grave.map(e=>e.id),...p.exile,...g.gems(s).filter(v=>v.spring).map(()=>SPRING),...g.units.filter(u=>u.s===s).map(u=>u.card),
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
test('draw every ten seconds, no catch up, pause and finite mana',()=>{
 const g=new Game(),p=g.players[0];p.mana=0;
 assert.equal(p.base.hp,30);g.advanceReal(8);assert.equal(p.mana,0);
 play(g,5);assert.equal(p.mana,1);play(g,5);assert.equal(p.deck.length,33);
 g.place(0,take(g,2),true,0,8);play(g,5);assert.equal(p.mana,3);
 assert.equal(p.deck.length,33);play(g,5);assert.equal(p.deck.length,32);
 play(g,10);assert.equal(g.cap(0),4);assert.equal(p.mana,3);play(g,4);assert.equal(p.mana,3.92);verify(g);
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

test('every playable card appears in a valid preset and every spell has a resolving path',()=>{
 const {pool,spells}=require('./engine.js');
 assert.equal(pool.length,39);
 for(const id of pool)assert.ok(presets.some(d=>d.ids.includes(id)));
 for(const c of spells){
  const g=new Game(),p=g.players[0];p.mana=c.id===18?0:6;p.hand[0]=c.id;
  const ally=g.add(0,'unit',2,2,7);ally.card=2;
  const enemy=g.add(1,'unit',2,4,4),gem=g.add(0,'gem',2,1,8),other=g.add(1,'gem',2,5,1);
  const entry={id:1};g.players[c.id===EXILE?1:0].grave.push(entry);
  if(c.response)queue(g,1,9,ally);
  const move=c.id===15||c.id===BLINK,source=c.id===15?gem:c.id===BLINK?ally:null;
  const target=[ally,enemy,gem,other].find(v=>g.validTarget(0,c.id,v))||enemy;
  assert.equal(g.cast(0,0,move?6:target.x,move?8:target.y,source,null,c.limit?[entry]:[]),'',c.name);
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
 for(let seed=1;seed<=24;seed++){
  const g=new Game(false,1,seed),p=g.players[1];p.swapAt=100;
  p.hand=[1,6,COUNTER,null,null,null,null];g.cpu();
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
test('all scripts and style sheets are in the offline cache',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const worker=fs.readFileSync(path.join(__dirname,'../service-worker.js'),'utf8');
 const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
 for(const [,asset] of html.matchAll(/(?:href|src)="([^"]+\.(?:css|js)\?v=\d+)"/g)){
  const key=path.posix.normalize('crystal-duel/'+asset);
  assert.ok(worker.includes("'./"+key+"'"),key);
 }
});
