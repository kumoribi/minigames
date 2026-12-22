'use strict';
// Repeatable CPU mirror matches. Each pairing is played from both sides.
const {Game,cards,presets,pool,validDeck}=require('./engine.js');
const assert=require('node:assert/strict');
const N=presets.length;
function check(g,side,expected){
  const p=g.players[side];
  const all=[...p.deck,...p.hand,...p.exile,...p.grave.map(x=>x.id),
    ...g.units.filter(u=>u.s===side).map(u=>u.card),
    ...g.gems(side).filter(u=>u.spring).map(()=>42),...g.stack.filter(x=>x.s===side).map(x=>x.id)].filter(x=>x!=null);
  assert.deepEqual(all.sort(),expected);
  assert.ok(p.mana>=0&&g.gems(side).length<=4&&p.hand.length===7&&g.troops(side).length<=9&&g.minions(side).length<=4);
}
function trial(a,b,seed,step,counts){
  const g=new Game(false,1,seed,presets[a].ids,b);
  const p=g.players[0],swap=p.hand.flatMap((id,i)=>cards[id].spell||cards[id].cost>3?[i]:[]);
  if(swap.length)g.mulligan(0,swap);
  const first=[Infinity,Infinity],stuck=[0,0],round=[a,b],expected=round.map(n=>presets[n].ids.slice().sort());
  g.paused=false;g.aiAt=Infinity;
  let next=3,turn=seed%2;
  const place=g.place.bind(g),cast=g.cast.bind(g);
  g.place=(s,i,gem,x,y)=>{
    const id=g.players[s].hand[i],error=place(s,i,gem,x,y);
    if(!error&&!gem){first[s]=Math.min(first[s],g.t*2);counts[id]++}
    return error;
  };
  g.cast=(s,i,...args)=>{
    const id=g.players[s].hand[i],error=cast(s,i,...args);
    if(!error)counts[id]++;
    return error;
  };
  for(let j=0;j<=Math.ceil(481/step)&&g.result===null;j++){
    g.respond(turn);g.respond(1-turn);
    g.advanceReal(step);
    if(g.result!==null)break;
    if(g.t+1e-7>=next){
      for(const side of [turn,1-turn]){
        if(g.result!==null)break;
        g.cpu(side);
        if(g.players[side].hand.every(id=>id!=null)&&!g.troops(side).length)stuck[side]++;
      }
      turn=1-turn;next+=4.5;
    }
    if(j%500===0)for(const side of [0,1])check(g,side,expected[side]);
  }
  assert.notEqual(g.result,null);
  for(const side of [0,1])check(g,side,expected[side]);
  return {round,first,stuck,result:g.result,time:g.t*2,reason:g.reason};
}
function* pairings(n,distance=Math.floor(n/2)){
  for(let j=1;j<=Math.min(distance,n/2);j++){
    // Opposite positions on an even ring repeat the same pair after half a turn.
    const starts=2*j===n?j:n;
    for(let a=0;a<starts;a++)yield [a,(a+j)%n,j];
  }
}
function season(distance,base=9381,step=.1){
  const stats=presets.map((p,i)=>({i,name:p.name,games:0,wins:0,draws:0,late:0,never:0,stuck:0,fallen:0,empty:0}));
  for(const d of presets)assert.ok(validDeck(d.ids));
  const counts=Array(cards.length).fill(0),reasons={};
  let matches=0,total=0;
  for(const [a,b,j] of pairings(N,distance)){
    const seed=base+37337*(a*N+j);
    for(const [i,k] of [[a,b],[b,a]]){
      const m=trial(i,k,seed,step,counts);
      matches++;total+=m.time;reasons[m.reason]=(reasons[m.reason]||0)+1;
      m.round.forEach((n,s)=>{
        const v=stats[n];
        v.games++;v.wins+=Number(m.result===s);v.draws+=Number(m.result===2);
        v.late+=Number(m.first[s]>30);v.never+=Number(!isFinite(m.first[s]));v.stuck+=m.stuck[s];
        if(m.result===1-s){v.fallen+=Number(m.reason==='本陣陥落');v.empty+=Number(m.reason.includes('山札'))}
      });
    }
  }
  return {matches,seconds:Math.round(total/matches),reasons,stats,unused:pool.filter(id=>!counts[id]).map(id=>cards[id].name),counts};
}
if(require.main===module)console.log(JSON.stringify(season(...process.argv.slice(2).map(Number))));
module.exports={season,pairings};
