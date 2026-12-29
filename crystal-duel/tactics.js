'use strict';
// A profile belongs to the acting side only. Card numbers use the same IDs as the deck editor.
const CrystalTactics=(({cards,within,home,flying,reaches,RATE,H})=>{
  const profile=(style,units,gems,spells)=>({style,units,gems,spells});
  const plans={
    'バランス型':profile('line',[2,1,5],[4,20],[23,11,10]),
    '速攻型':profile('rush',[1,39,3],[20,19],[23,11,9]),
    '重量級':profile('ramp',[6,5,2],[20,4],[42,27,23]),
    '自爆コンボ':profile('bomb',[1,2,3],[0,20],[14,10,28]),
    '魔法制御型':profile('hold',[2,5,1],[20,4],[26,10,24]),
    '墓地再生型':profile('line',[20,6,5],[4,2],[38,34,28]),
    '晶石要塞型':profile('hold',[2,40,1],[5,4,20],[17,11,10]),
    '増殖型':profile('swarm',[20,40,1],[20,4],[38,28,23]),
    '山札破壊型':profile('mill',[2,5,4],[20,4],[41,37,26]),
    '疾風の先陣':profile('rush',[44,45,43],[50,69],[23,103,82]),
    '雲上の翼':profile('rush',[45,47,56],[46,69],[9,108,106]),
    '対空砲陣':profile('hold',[50,49,48],[51,4],[116,88,93]),
    '不落の城壁':profile('hold',[52,51,2],[53,4],[109,107,101]),
    '暁の聖歌':profile('line',[40,55,56],[20,69],[105,23,87]),
    '爆炎の導火線':profile('bomb',[59,57,5],[0,20],[92,28,99]),
    '破晶の尖兵':profile('siege',[61,74,60],[60,62],[96,95,94]),
    '忘却の書庫':profile('mill',[64,65,51],[63,4],[41,114,26]),
    '墓灯の帰還':profile('line',[68,67,20],[20,71],[38,119,34]),
    '黄金の巨兵':profile('ramp',[75,74,70],[4,60],[27,42,100]),
    '月影の奇襲':profile('rush',[72,39,45],[71,47],[85,90,82]),
    '突破の重騎兵':profile('ramp',[74,75,59],[51,69],[100,103,11]),
    '凍土の流星':profile('hold',[77,76,50],[58,4],[92,91,86]),
    '若木の大群':profile('swarm',[20,78,79],[20,4],[115,109,28]),
    '雷鳴の連鎖':profile('line',[80,44,48],[71,68],[84,9,82]),
    '灰の輪廻':profile('cycle',[81,68,51],[20,4],[34,28,119]),
    '魔導工房':profile('hold',[80,51,48],[53,67],[118,120,85]),
    '水晶の庭':profile('hold',[70,78,62],[5,20,4],[42,97,99]),
    '継承の武具':profile('line',[2,51,62],[19,20],[140,135,133,136]),
    '戦場の盟約':profile('line',[1,43,62],[19,20],[121,122,38,34]),
    '電光石火':profile('rush',[43,1,44,45],[57,74],[23,103,11])
  };
  const levels=[
    ['初級','単体のカードを中心に、ゆっくり行動します。',10,14],
    ['中級','2枚の連携や晶石ミサイルを狙います。',6,9],
    ['上級','手札とマナを温存し、3枚の連携や時間差の詠唱を狙います。',3,5.2],
    ['超級','上級と同じ速さで、見えているコンボに備え、妨害札も温存します。',3,5.2]
  ].map(([name,tip,start,interval])=>({name,tip,start:start*RATE,interval:interval*RATE}));
  function mind(name){
    return {profile:plans[name]||plans['バランス型'],pending:null,saving:null};
  }
  function redraw(g,s){
    const p=g.players[s],style=g.minds[s].profile.style;
    const hand=p.hand,keep=new Set();
    // Keep at most two support cards and only alongside an affordable opener.
    if(g.level&&hand.some(id=>!cards[id].spell&&cards[id].cost<=3)){
      const has=id=>hand.includes(id);
      if(style==='bomb'&&has(0)){keep.add(16);keep.add(15)}
      if(has(43)||has(44))keep.add(23);
      if(has(20)&&style==='swarm')keep.add(28);
      if(g.level>=2){
        if(has(44)&&has(23))keep.add(103);
        if(style==='ramp'&&(has(19)||has(69))){keep.add(27);keep.add(has(74)?74:75)}
        if(style==='swarm'&&has(20)&&has(28))keep.add(115);
        if(has(91)&&has(92)){keep.add(91);keep.add(92)}
      }
    }
    const swap=[];
    let saved=0;
    hand.forEach((id,i)=>{
      if(!cards[id].spell&&cards[id].cost<=3)return;
      if(saved<2&&keep.delete(id))saved++;
      else swap.push(i);
    });
    if(swap.length)g.mulligan(s,swap);
  }
  const enemyUnits=(g,s)=>g.units.filter(u=>u.s!==s&&u.type==='unit'&&u.hp>0&&!u.hidden);
  const threat=(g,s)=>g.units.some(u=>u.s!==s&&u.type==='unit'&&u.hp>0&&!u.hidden&&within(u,g.players[s].base,2.7));
  // Keep defenders near the base only while a defensive line is useful. Release
  // them when the army can counterattack, or the clock demands a comeback.
  function direct(g,s,army,foes){
    const {style}=g.minds[s].profile,base=g.players[s].base;
    const raid=foes.filter(v=>within(base,v,3.2));
    const hold=g.level>0&&['hold','mill'].includes(style)&&army.length<(style==='mill'?4:3)&&
      g.t<180&&base.hp>=g.players[1-s].base.hp-4;
    const advance=army.length>=2||g.t>=25||army.some(u=>cards[u.id].haste||u.id===0);
    for(const u of army){
      if(u.guard||u.escort||u.order?.target?.hp>0)continue;
      if(g.level&&raid.length&&within(u,base,4)){
        const intruder=raid.find(v=>!flying(v)||flying(u)||reaches(u));
        if(intruder){g.command(u,intruder.x,intruder.y);continue}
      }
      if(g.level&&style==='siege'&&!raid.length){
        const gem=g.gems(1-s).find(v=>within(v,u,4));
        if(gem){g.command(u,gem.x,gem.y);continue}
      }
      if(!u.order)u.advance=advance&&!hold;
    }
  }
  function score(g,s,c,gem){
    if(!g.level)return 0;
    const plan=g.minds[s].profile;
    const list=gem?plan.gems:plan.units;
    let bonus=list.includes(c.id)?(gem?9:3)+(list.length-list.indexOf(c.id))*.4:0;
    if(gem&&plan.units.includes(c.id)&&!plan.gems.includes(c.id))bonus-=6;
    if(!gem&&plan.style==='rush'&&c.haste)bonus+=2;
    return bonus;
  }
  // Combo actions always go through the same place/cast validation as a human action.
  function summon(g,s,id){
    const p=g.players[s],slot=p.hand.indexOf(id);
    if(slot<0||p.mana<cards[id].cost||g.troops(s).length>=9)return;
    const forward=cards[id].haste&&!enemyUnits(g,s).some(v=>home(s,v.y));
    const lanes=s?[2,4,1,5,3,0,6]:[4,2,5,1,3,6,0];
    for(const row of forward?[4,3,5,6,2,1,0]:[1,2,0])for(const x of lanes){
      const y=s?row:H-1-row;
      if(!g.free(x,y))continue;
      if(g.place(s,slot,false,x,y))return;
      const u=g.at(x,y);
      if(cards[id].haste)u.advance=true;
      return u;
    }
  }
  function spell(g,s,id,u,chosen=[]){
    const i=g.players[s].hand.indexOf(id);
    if(i<0)return false;
    const lock=u?.type&&g.validTarget(s,id,u)?u:null;
    return !g.cast(s,i,u?.x,u?.y,null,lock,chosen);
  }
  function schedule(g,s,kind,unit,seconds,more={}){
    g.minds[s].pending={kind,unit,expires:g.t+seconds*RATE,...more};
    return true;
  }
  // Only the scheduled second half can act between ordinary decisions. Nothing
  // spends mana up front, and a dead target or a raid cancels the commitment.
  function follow(g,s){
    const m=g.minds[s],job=m.pending;
    if(!job)return;
    const {kind,unit:u,entry}=job,p=g.players[s];
    const finish=()=>{m.pending=null};
    if(g.t>job.expires||threat(g,s)||g.result!==null)return finish();
    if(kind==='frost'){
      if(!g.stack.includes(entry))return finish();
      if(g.t<entry.at+1.5*RATE)return;
      finish();
      if(enemyUnits(g,s).some(v=>within(v,entry,1))&&!g.troops(s).some(v=>within(v,entry,1)))
        spell(g,s,91,entry);
      return;
    }
    if(entry&&g.stack.includes(entry))return;
    if(entry&&!entry.resolved)return finish();
    if(kind==='armWolf'){
      if(!u.hp||!p.hand.includes(23))return finish();
      if(p.mana>=2&&spell(g,s,23,u)){
        u.advance=true;
        schedule(g,s,'wolf',u,14,{entry:g.stack.at(-1)});
      }
      return;
    }
    if(kind==='wolf'){
      if(!u.hp||!u.growth)return finish();
      if(p.mana>=1&&!u.windup&&u.next>g.t+RATE&&!(u.bound>g.t)){
        finish();spell(g,s,103,u);
      }
      return;
    }
    if(kind==='gold'){
      finish();
      if(!u.hp&&p.mana>=cards[job.buyer].cost)summon(g,s,job.buyer);
    }else if(kind==='split'){
      finish();
      if(!u.hp&&g.troops(s).some(v=>v.id===21))spell(g,s,115,p.base);
    }else if(kind==='revive'){
      if(u.hp>0)return finish();
      const dead=p.grave.find(v=>v.id===81);
      if(!dead||!p.hand.includes(34))return finish();
      if(p.mana>=4){finish();spell(g,s,34,null,[dead])}
    }
  }
  // Reserve only for an attainable play. A normal decision must be allowed
  // through after the timeout even if a freeze stopped mana regeneration.
  function saving(g,s,id,cost){
    const m=g.minds[s],p=g.players[s];
    if(g.level<2||cost>g.cap(s)||p.mana>=cost||p.freeze>g.t||!g.troops(s).length)return false;
    if(cost-p.mana>2.5)return false;
    if(!m.saving||m.saving.id!==id)m.saving={id,until:g.t+12*RATE};
    if(g.t<m.saving.until)return true;
    m.saving=null;
    return false;
  }
  function combo(g,s,army,foes){
    const m=g.minds[s],p=g.players[s],hard=g.level>=2;
    if(!g.level)return false;
    if(threat(g,s)){m.pending=m.saving=null;return false}
    if(m.pending)return true;
    const has=id=>p.hand.includes(id),mana=p.mana;
    const own=id=>army.find(v=>v.id===id);
    const pair=(id,other)=>(own(id)||has(id))&&has(other);
    // The meteor's 4 s timer runs underneath the 1 s ring. Aim at a real
    // cluster or a durable target, avoiding friendly fire.
    if(hard&&has(91)&&has(92)&&!g.stack.some(e=>e.s===s&&e.id===92)){
      const point=foes.find(v=>(v.hp>=3||foes.some(w=>v!==w&&within(v,w,1)))&&
        !g.units.some(w=>w.type==='unit'&&w.s===s&&w.hp>0&&within(w,v,1.2)));
      if(point){
        if(saving(g,s,92,5))return true;
        if(mana>=5&&spell(g,s,92,point))return schedule(g,s,'frost',null,3.8,{entry:g.stack.at(-1)});
      }
    }
    const cycle=hard&&m.profile.style==='cycle'&&pair(81,28)&&has(34)&&g.drawMargin(s)>=3;
    if(cycle){
      const bird=army.find(v=>v.id===81&&v.card===81&&
        (v.hp<=3||foes.some(e=>e.windup===v)||v.hp<v.max&&p.mana>=4));
      if(!own(81)&&mana>=5){
        const fresh=summon(g,s,81);
        if(fresh)return true;
      }
      if(!own(81)&&saving(g,s,81,5))return true;
      if(bird&&p.hand.includes(null)&&spell(g,s,28,bird))
        return schedule(g,s,'revive',bird,14,{entry:g.stack.at(-1)});
    }
    if(hard&&has(27)&&(own(19)||has(19)||own(69)||has(69))){
      const id=own(19)?19:own(69)?69:has(19)?19:69;
      const paid=own(id)?0:1;
      const later=Math.min(g.cap(s),mana-paid+2)+2;
      const buyer=[75,6,74].find(i=>has(i)&&cards[i].cost<=later);
      if(buyer!==undefined&&mana>=paid){
        const u=own(id)||summon(g,s,id);
        if(u&&spell(g,s,27,u))return schedule(g,s,'gold',u,4,{buyer,entry:g.stack.at(-1)});
      }
    }
    if(!cycle&&pair(20,28)&&g.drawMargin(s)>=2&&army.length<=7){
      const buff=hard&&has(115),cost=(own(20)?0:2)+(buff?2:0);
      if(buff&&saving(g,s,115,cost))return true;
      if(mana>=cost&&(!own(20)||p.hand.includes(null))){
        const u=own(20)||summon(g,s,20);
        if(u&&spell(g,s,28,u)){
          if(buff)schedule(g,s,'split',u,4,{entry:g.stack.at(-1)});
          return true;
        }
      }
    }
    if(has(23)){
      const wolf=own(44);
      if(hard&&has(103)&&(wolf||has(44))){
        // With a low early cap, deploy the wolf first and build up the buff
        // while it waits. Fatigue is monitored only after growth resolves.
        if(!wolf&&mana>=3&&mana<5){
          const u=summon(g,s,44);
          if(u){u.advance=false;return schedule(g,s,'armWolf',u,11)}
        }
        const cost=wolf?2:5;
        if(saving(g,s,44,cost))return true;
        if(mana>=cost){
          const u=wolf||summon(g,s,44);
          if(u&&spell(g,s,23,u)){
            u.advance=true;
            return schedule(g,s,'wolf',u,14,{entry:g.stack.at(-1)});
          }
        }
      }
      if(pair(43,23)&&mana>=(own(43)?2:3)){
        const rabbit=own(43)||summon(g,s,43);
        if(rabbit&&spell(g,s,23,rabbit)){rabbit.advance=true;return true}
      }
    }
    return false;
  }
  function defer(g,s,id){
    if(g.level<2||threat(g,s))return false;
    const hand=g.players[s].hand,has=i=>hand.includes(i);
    if(id===91||id===92)return has(91)&&has(92);
    if([28,34,117].includes(id)&&g.minds[s].profile.style==='cycle'&&
       has(28)&&has(34)&&(has(81)||g.troops(s).some(u=>u.id===81))&&g.drawMargin(s)>=3)return true;
    return false;
  }
  function reserve(g,s,foes,army){
    const p=g.players[s],hand=p.hand,has=id=>hand.includes(id);
    const keep=new Set(),result={keep,mana:0};
    if(!g.level)return result;
    const style=g.minds[s].profile.style;
    if((has(0)||g.gems(s).some(v=>v.id===0))&&(has(15)||has(16))){
      keep.add(15);keep.add(16);
    }
    if(style==='bomb'&&!threat(g,s)){
      // Keep a permanent attacker behind disposable traps. One copy is
      // enough for a future missile, so duplicate spells can still cycle.
      if(hand.some(id=>[0,19,20,57].includes(id)))for(const id of [1,2,3])keep.add(id);
      for(const id of [15,16])if(hand.filter(v=>v===id).length===1)keep.add(id);
    }
    if(g.level<2||threat(g,s))return result;
    const available=id=>has(id)||army.some(u=>u.id===id);
    const save=(...ids)=>ids.forEach(id=>keep.add(id));
    if(has(23)&&available(43))save(43,23);
    if(available(44)&&(has(23)||has(103)))save(44,23,103);
    if(available(20)&&(has(115)||has(28)))save(20,28,115);
    if(style==='ramp'&&has(27)&&(available(19)||available(69)))save(19,69,27,74,75);
    if(available(81)&&style==='cycle'){
      save(81,34);
      if(g.drawMargin(s)>=3)keep.add(28);
    }
    if(has(91)&&has(92))save(91,92);
    if(style==='cycle'&&army.some(v=>v.id===81)&&has(34)&&has(28)&&g.drawMargin(s)>=3)
      result.mana=Math.min(4,Math.floor(p.mana));
    if(g.level===3){
      const enemy=g.players[1-s];
      // Public clues only. Never look at a hidden unit, crystal ID, hand or draw order.
      const risk=foes.some(u=>cards[u.id].haste||u.growth||[19,20,69].includes(u.id))||
        g.gems(1-s).some(v=>g.visible(v,s)===0)||g.stack.some(e=>e.s!==s)||
        (army.length>=2&&enemy.mana>=4);
      if(risk&&army.length){
        const response=[29,30,11,82,9].find(id=>has(id));
        if(response!==undefined){save(response);result.mana=Math.max(result.mana,cards[response].cost)}
      }
    }
    return result;
  }
  // Choose a cheap interruption for a visible setup instead of reflexively
  // spending the counter on the first small spell in a chain.
  function disrupt(g,s,e){
    const p=g.players[s],id=e.id,u=e.target;
    const exposed=u&&u.s!==s&&u.type==='unit'&&!u.hidden&&u.hp>0;
    const bomb=(id===15&&e.source&&(g.visible(e.source,s)===0||
      g.stack.some(v=>v.id===16&&v.target===e.source)))||
      (id===16&&u&&g.visible(u,s)===0);
    const key=bomb||[26,34,38,92,115,119].includes(id)||
      (exposed&&[23,27,28,100,103].includes(id))||
      (id===91&&g.stack.some(v=>v.s!==s&&v.id===92));
    if(exposed&&[23,27,28,100,103].includes(id)&&u.hp<=2&&u.shield<=g.t&&
       spell(g,s,82,u))return true;
    if(exposed&&key&&u.hp<=5&&u.shield<=g.t&&spell(g,s,9,u))return true;
    if(key||e.parent||cards[id].cost>=3){
      for(const i of [29,30])if(p.hand.includes(i)&&spell(g,s,i,null))return true;
    }
    if(u?.s===s&&u.type==='unit'&&[9,82,84,86,87,88].includes(id)&&u.shield<=g.t)
      return spell(g,s,11,u);
    return false;
  }
  return {levels,mind,redraw,enemyUnits,direct,score,follow,combo,defer,reserve,disrupt,threat};
});
if(typeof module!=='undefined')module.exports=CrystalTactics;
