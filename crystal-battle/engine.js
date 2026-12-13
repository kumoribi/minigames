'use strict';
const Battle = (() => {
  // All rules share one simulation clock. Only the frame loop and UI convert seconds.
  const RATE=0.5, MATCH_SECONDS=180;
  const secondsLeft=duration=>Math.max(0,Math.ceil(duration/RATE-1e-8));
  const MOVE_SECONDS=3, RECOVERY_SECONDS=3, LEAF_SECONDS=6, LEAF_RANGE=2;
  // name, attack, health, speed, mana, base attack range, rules
  const cards = [
    ['爆裂スライム',3,1,3,2,1,'接敵で自爆。破壊時も周囲8マスの敵に3ダメージ'],
    ['氷狼',2,3,5,2,1,'高速で目標を追う近接型'],
    ['岩の守護者',1,12,1,4,1,'耐久12の前衛。晶石の壁にも最適'],
    ['偵察フクロウ',1,2,5,2,2,'2マス以内の敵晶石を見破る。射程2'],
    ['若葉の精',1,2,3,1,1,'負傷した味方を追従。'+LEAF_RANGE+'マス内で耐久割合が最低の味方1体を即座に2回復。再使用'+secondsLeft(LEAF_SECONDS)+'秒（自身・本陣以外）'],
    ['赤竜',3,8,3,5,2,'射程2の遠距離攻撃'],
    ['溶岩の巨人',3,15,2,6,1,'攻撃3・耐久15の大型前衛']
  ].map(([name,atk,hp,speed,cost,range,info],id)=>({id,name,atk,hp,speed,cost,range,info}));
  const spells=[
    ['雷撃',1,'敵単体','敵モンスター1体に3ダメージ'],
    ['火球',2,'範囲','3×3の敵モンスターに2ダメージ',1],
    ['マナシールド',1,'味方','8秒間、味方1体の次の被ダメージを無効化'],
    ['帰還',1,'味方','味方1体を本陣の隣へ転送し、耐久を最大3回復して防衛'],
    ['突風',1,'範囲','3×3の敵を敵陣方向へ最大2マス押す',1],
    ['引力',2,'範囲','5×5の敵味方を中心へ最大2マス引く',2],
    ['晶石移設',0,'自晶石','自分の晶石を選び、自陣の空きマスへ移す'],
    ['強制起動',0,'自晶石','自分の晶石を破壊し、破壊時特性を発動'],
    ['魔力遮断',1,'敵晶石','敵晶石の回復と特性を12秒停止'],
    ['魔力の前借り',0,'マナ','マナ＋3（上限まで）。自然回復を16秒停止']
  ].map(([name,cost,kind,info,radius=0],i)=>({id:9+i,name,cost,kind,info,radius,spell:true}));
  // IDs 7 and 8 are reserved for the crystal and stronghold sprites.
  for(const c of spells)cards[c.id]=c;
  cards[19]={id:19,name:'黄金スライム',atk:1,hp:1,speed:4,cost:1,range:1,info:'破壊時にマナ＋2（上限まで）'};
  cards[20]={id:20,name:'分裂スライム',atk:1,hp:1,speed:3,cost:2,range:1,info:'破壊時、周囲8マスの空きに子を最大2体出す'};
  cards[21]={id:21,name:'子スライム',atk:1,hp:1,speed:3,cost:0,range:1,info:'分裂で出現。子は分裂しない'};
  const pool=[0,1,2,3,4,5,6,19,20,...spells.map(c=>c.id)];
  const presets=[
    ['バランス型',[0,1,1,2,2,3,4,4,5,6,19,20,9,9,10,11,12,13,16,17]],
    ['速攻型',[0,0,1,1,1,3,3,4,4,19,19,19,20,20,20,9,9,11,13,18]],
    ['重量級',[1,2,2,2,3,4,4,5,5,6,6,19,19,9,10,11,11,12,17,18]],
    ['自爆コンボ',[0,0,0,1,2,3,4,19,19,20,20,10,13,14,14,15,15,16,16,16]],
    ['魔法制御型',[1,2,2,3,4,5,19,20,9,9,9,10,10,11,12,13,13,14,17,17]]
  ].map(([name,ids])=>({name,ids}));
  function validDeck(ids,draft=false){
    if(!Array.isArray(ids)||ids.length>20||(!draft&&ids.length!==20))return false;
    const counts=new Map();
    for(const id of ids){
      const n=(counts.get(id)||0)+1;
      if(!pool.includes(id)||n>3)return false;
      counts.set(id,n);
    }
    return true;
  }
  const W=7,H=10;
  const distance=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
  const inside=(x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<W&&y>=0&&y<H;
  const home=(side,y)=>side?y<3:y>=H-3;
  const steps=[[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[1,-1],[-1,1],[1,1]];
  class Game {
    constructor(open=false,level=1,seed=1,deck=presets[0].ids){
      if(!validDeck(deck))throw new Error('デッキは20枚、同名は3枚までです');
      this.beforeStart=true;
      this.formationOpen=open;
      this.seed=seed; this.level=level; this.t=0; this.paused=true; this.result=null;
      this.units=[]; this.serial=0; this.events=[]; this.aiAt=[5,3,1.5][level];
      this.nextPulse=RECOVERY_SECONDS;
      this.players=[0,1].map(side=>({
        mana:open?4:3,ready:0,freeze:0,swapAt:0,hand:[],deck:side?[]:deck.slice(),redraw:true,
        base:this.add(side,'base',8,3,side?0:9)
      }));
      for(const p of this.players){
        if(p===this.players[1]){
          this.cpuPreset=Math.floor(this.random()*presets.length);
          p.deck=presets[this.cpuPreset].ids.slice();
        }
        this.shuffle(p.deck);
        p.hand=p.deck.splice(0,5);
      }
      const cpu=this.players[1];
      const replace=cpu.hand.flatMap((id,i)=>cards[id].spell||cards[id].cost>3?[i]:[]);
      if(replace.length)this.mulligan(1,replace);
      if(open) for(const s of [0,1]){
        const row=s?1:8;
        const ids=s?[4,2,[0,19,20][Math.floor(this.random()*3)]]:[2,0,4];
        if(s)this.shuffle(ids);
        ids.forEach((id,i)=>this.add(s,'gem',id,1+i*2,row));
        this.add(s,'unit',1,s?1:2,s?3:6);
        this.add(s,'unit',2,s?3:5,s?3:6);
      }
    }
    random(){
      this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;
      return this.seed/4294967296;
    }
    shuffle(list){
      for(let i=list.length-1;i>0;i--){
        const j=Math.floor(this.random()*(i+1));
        [list[i],list[j]]=[list[j],list[i]];
      }
    }
    canRedraw(s){
      return this.beforeStart&&this.paused&&this.t===0&&this.result===null&&this.players[s].redraw;
    }
    mulligan(s,slots){
      if(!this.canRedraw(s))return '引き直しは開戦前の最初の1回のみです';
      if(!Array.isArray(slots)||!slots.length||new Set(slots).size!==slots.length||
        slots.some(i=>!Number.isInteger(i)||i<0||i>=5))return '引き直すカードを選択';
      const p=this.players[s];
      // Draw the full batch before putting any discarded copy back.
      const returned=[];
      for(const i of [...slots].sort((a,b)=>a-b)){
        returned.push(p.hand[i]);p.hand[i]=p.deck.shift();
      }
      p.deck.push(...returned);
      this.shuffle(p.deck);
      p.redraw=false;
      return '';
    }
    refill(p,i){
      p.redraw=false;
      p.deck.push(p.hand[i]);
      p.hand[i]=p.deck.shift();
    }
    exchange(s,i){
      const p=this.players[s];
      if(this.result!==null)return '対戦は終了しました';
      if(!Number.isInteger(i)||i<0||i>=p.hand.length)return '交換するカードを選択';
      if(this.t+1e-8<p.swapAt)return '交換まであと'+secondsLeft(p.swapAt-this.t)+'秒';
      this.refill(p,i);
      p.swapAt=this.t+15;
      return '';
    }
    canArrange(){
      return this.formationOpen&&this.paused&&this.t===0&&this.result===null;
    }
    arrange(u,x,y){
      if(!this.canArrange())return '布陣は開戦・カード使用前のみです';
      if(!this.units.includes(u)||u.s||u.type==='base')return '青のモンスターか晶石を選択';
      if(!inside(x,y)||y<(u.type==='gem'?7:6))return u.type==='gem'?'晶石は下3列のみ':'モンスターは下4列のみ';
      if(this.at(x,y))return '空きマスを選択';
      Object.assign(u,{x,y,order:null,prev:null});
      return '';
    }
    add(s,type,id,x,y){
      const hp=type==='base'?90:cards[id].hp;
      const u={key:++this.serial,s,type,id,x,y,hp,max:hp,known:type!=='gem',since:this.t,next:this.t+.45,
        heal:this.t,order:null,guard:false,shield:0,muted:0};
      this.units.push(u); return u;
    }
    at(x,y){return this.units.find(u=>u.x===x&&u.y===y&&u.hp>0)}
    cap(s){return 3+this.units.filter(u=>u.s===s&&u.type==='gem'&&u.hp>0).length}
    visible(u,s){return u.s===s||u.known?u.id:null}
    emit(type,u,value='',from=null){
      // Generic crystal effects carry no hidden card ID.
      const snapshot=v=>({x:v.x,y:v.y,key:v.key,s:v.s,kind:v.type,id:v.type==='unit'?v.id:null});
      this.events.push({type,...snapshot(u),value,from:from&&snapshot(from)});
      if(this.events.length>80)this.events.shift();
    }
    place(s,i,gem,x,y){
      const p=this.players[s],id=p.hand[i],c=cards[id];
      if(this.result!==null)return '対戦は終了しました';
      if(!c)return 'カードを選んでください';
      if(c.spell)return '魔法は召喚・晶石化できません';
      if(!inside(x,y)||!home(s,y))return '自陣の3列に配置できます';
      if(this.at(x,y))return '空いているマスを選択';
      if(gem&&this.cap(s)>=10)return 'マナ上限は最大10です';
      if(gem&&p.ready>this.t)return '晶石化まであと'+secondsLeft(p.ready-this.t)+'秒';
      if(!gem&&Math.floor(p.mana+1e-8)<c.cost)return this.cap(s)<c.cost?'先に晶石化で上限を増やしてください':'マナが'+(c.cost-Math.floor(p.mana))+'不足しています';
      if(!gem&&this.units.filter(u=>u.s===s&&u.type==='unit').length>=9)return '召喚は同時に9体まで';
      this.formationOpen=false;
      const u=this.add(s,gem?'gem':'unit',id,x,y);
      if(gem)p.ready=this.t+8;else p.mana=Math.max(0,p.mana-c.cost);
      this.refill(p,i);
      this.emit('spawn',u,gem?'上限＋1':'召喚'); return '';
    }
    validTarget(s,id,u){
      if(!u||u.hp<=0)return false;
      if(id===9)return u.type==='unit'&&u.s!==s;
      if(id===11||id===12)return u.type==='unit'&&u.s===s;
      if(id===15||id===16)return u.type==='gem'&&u.s===s;
      return id===17&&u.type==='gem'&&u.s!==s;
    }
    // Plan forced movement against a temporary board before spending any mana.
    displacement(s,id,center,units){
      const wind=id===13,dy=s?1:-1;
      units.sort((a,b)=>wind?dy*(b.y-a.y):distance(a,center)-distance(b,center));
      const occupied=new Set(this.units.filter(u=>u.hp>0).map(u=>u.y*W+u.x));
      const moves=[];
      for(const u of units){
        let {x,y}=u;
        for(let n=0;n<2;n++){
          const nx=x+(wind?0:Math.sign(center.x-x)),ny=y+(wind?dy:Math.sign(center.y-y));
          if(!inside(nx,ny)||occupied.has(ny*W+nx))break;
          if(nx!==x&&ny!==y&&(occupied.has(y*W+nx)||occupied.has(ny*W+x)))break;
          occupied.delete(y*W+x);occupied.add(ny*W+nx);x=nx;y=ny;
        }
        if(x!==u.x||y!==u.y)moves.push({u,x,y});
      }
      return moves;
    }
    cast(s,i,x,y,source=null){
      const p=this.players[s],id=p.hand[i],c=cards[id],cell={x,y};
      if(this.result!==null)return '対戦は終了しました';
      if(!c?.spell)return '魔法を選択してください';
      if(p.mana<c.cost)return 'マナが'+(c.cost-Math.floor(p.mana))+'不足しています';
      if(id!==18&&!inside(x,y))return '盤面を選択してください';
      const target=this.at(x,y);
      let moves=[],victims=[];
      if(c.radius){
        victims=this.units.filter(u=>u.hp>0&&u.type==='unit'&&(id===14||u.s!==s)&&distance(u,cell)<=c.radius);
        if(!victims.length)return '範囲内に対象がいません';
        if(id!==10){
          moves=this.displacement(s,id,cell,victims);
          if(!moves.length)return '移動できる対象がいません';
        }
      }else if(id===18){
        if(p.freeze>this.t)return '前借り中です';
        if(p.mana>=this.cap(s))return 'マナが満タンです';
      }else if(id===15){
        if(!this.units.includes(source)||!this.validTarget(s,id,source))return '自分の晶石を選択してください';
        if(target||!home(s,y))return '自陣の空きマスを選択';
        moves=[{u:source,x,y}];
      }else if(!this.validTarget(s,id,target))return c.kind+'を選択してください';
      if(id===12){
        const b=p.base;
        const dest=steps.map(([dx,dy])=>({x:b.x+dx,y:b.y+dy}))
          .filter(a=>inside(a.x,a.y)&&!this.at(a.x,a.y))
          .sort((a,b)=>distance(a,target)-distance(b,target))[0];
        if(!dest)return '本陣の隣に空きがありません';
        moves=[{u:target,...dest}];
      }
      p.mana-=c.cost;
      this.formationOpen=false;
      this.refill(p,i);
      this.emit('spell',id===18?p.base:cell,c.name);
      if(id===9)this.hurt(target,3);
      if(id===10)for(const u of victims)this.hurt(u,2);
      if(id===11)target.shield=this.t+4;
      if(id===16)this.hurt(target,target.hp);
      if(id===17)target.muted=this.t+6;
      if(id===18){p.mana=Math.min(this.cap(s),p.mana+3);p.freeze=this.t+8}
      for(const m of moves){
        const u=m.u;
        u.prev=id===12||id===15?null:{x:u.x,y:u.y,t:this.t};
        u.x=m.x;u.y=m.y;
        if(id===12){
          u.order=null;u.guard=true;
          const heal=Math.min(3,u.max-u.hp);
          if(heal){u.hp+=heal;this.emit('heal',u,'＋'+heal)}
        }
      }
      this.units=this.units.filter(u=>u.hp>0);
      this.checkResult();
      return '';
    }
    inRecovery(s,cell){
      return this.units.some(v=>v.s===s&&v.hp>0&&v.muted<=this.t+1e-8&&v.type!=='unit'&&
        distance(v,cell)<=(v.type==='gem'?2:1));
    }
    recover(){
      // Check each recipient once, regardless of the number of nearby sources.
      for(const u of this.units){
        if(u.type==='base'||u.hp<=0||u.hp>=u.max)continue;
        // A muted crystal cannot use a nearby source to bypass its own suppression.
        if(u.type==='gem' ? u.muted>this.t+1e-8 : !this.inRecovery(u.s,u))continue;
        u.hp++;
        this.emit('heal',u,'＋1');
      }
    }
    toggleGuard(u){
      if(!u||u.type!=='unit'||u.hp<=0||this.result!==null)return;
      u.guard=!u.guard;
      if(u.order?.target)u.order=null;
    }
    command(u,x,y){
      if(!u||u.type!=='unit'||u.hp<=0||!inside(x,y)||this.result!==null)return '移動できません';
      const target=this.at(x,y);
      if(target===u){u.order=null;return ''}
      if(target&&target.s===u.s)return '味方がいます';
      if(target)u.guard=false;
      u.order=target?{target}:{x,y};return '';
    }
    reveal(u){
      if(u.type==='gem'&&!u.known){
        u.known=true; this.emit('reveal',u,cards[u.id].name);
      }
    }
    hurt(u,n,selfDestruct=false){
      if(u.hp<=0)return;
      if(!selfDestruct&&u.shield>this.t){u.shield=0;this.emit('block',u,'防御');return}
      u.hp=Math.max(0,u.hp-n); this.emit('hit',u,'−'+n);
      if(u.hp)return;
      if(u.type==='unit')this.emit('defeat',u);
      if(u.type==='gem'){
        const p=this.players[u.s];p.mana=Math.min(p.mana,this.cap(u.s));this.emit('break',u,'上限−1');
      }
      if(u.muted>this.t)return;
      if(u.id===19){
        this.reveal(u);
        const p=this.players[u.s],before=p.mana;
        p.mana=Math.min(this.cap(u.s),before+2);
        this.emit('gold',u,'マナ＋'+(Math.floor(p.mana)-Math.floor(before)));
      }
      if(u.id===20){
        this.reveal(u);
        let count=Math.min(2,9-this.units.filter(v=>v.s===u.s&&v.type==='unit'&&v.hp>0).length);
        for(const [dx,dy] of steps){
          if(count<=0)break;
          const x=u.x+dx,y=u.y+(u.s?-dy:dy);
          if(!inside(x,y)||this.at(x,y))continue;
          this.emit('spawn',this.add(u.s,'unit',21,x,y),'分裂');
          count--;
        }
      }
      if(u.id===0){
        this.reveal(u);this.emit('blast',u,'自爆');
        for(const v of this.units.slice())if(v.s!==u.s&&v.hp>0&&distance(u,v)<=1)this.hurt(v,cards[u.id].atk);
      }
    }
    // Breadth-first path to a free destination or to attack range. No diagonal corner cutting.
    path(u,goal,range){
      if(distance(u,goal)<=range)return [];
      const cells=new Set(this.units.filter(v=>v.hp>0).map(v=>v.y*W+v.x));
      const queue=[{x:u.x,y:u.y}],seen=new Set([u.y*W+u.x]);
      for(let j=0;j<queue.length;j++){
        const a=queue[j];
        for(const [dx,dy] of steps){
          const x=a.x+dx,y=a.y+dy,k=y*W+x;
          if(!inside(x,y)||seen.has(k)||cells.has(k))continue;
          if(dx&&dy&&(cells.has(a.y*W+x)||cells.has(y*W+a.x)))continue;
          seen.add(k);
          const b={x,y,parent:a};
          if(distance(b,goal)<=range){
            const route=[];
            for(let v=b;v.parent;v=v.parent)route.push({x:v.x,y:v.y});
            return route.reverse();
          }
          queue.push(b);
        }
      }
      return null;
    }
    leafTargets(u,range){
      return this.units.filter(v=>v!==u&&v.s===u.s&&v.type!=='base'&&v.hp>0&&v.hp<v.max&&distance(u,v)<=range)
        .sort((a,b)=>a.hp*b.max-b.hp*a.max||distance(u,a)-distance(u,b)||a.key-b.key);
    }
    support(u){
      if(u.muted>this.t)return;
      if(u.id===3)for(const v of this.units){
        if(v.hp>0&&v.s!==u.s&&v.type==='gem'&&!v.known&&distance(u,v)<=2){
          this.reveal(v);this.reveal(u);
        }
      }
      if(u.id===4&&this.t+1e-8>=u.heal){
        const [a]=this.leafTargets(u,LEAF_RANGE);
        if(!a)return;
        const n=Math.min(2,a.max-a.hp);
        a.hp+=n;
        u.heal=this.t+LEAF_SECONDS;
        this.reveal(u);
        this.emit('heal',a,'＋'+n,u);
      }
    }
    // Shared by the simulation and the tactical overlay. Never mutate orders here.
    plan(u){
      if(!u||u.hp<=0||u.type!=='unit')return {};
      const c=cards[u.id],foes=this.units.filter(v=>v.s!==u.s&&v.hp>0);
      const move=u.order&&!u.order.target?u.order:null;
      if(u.id===4&&!move&&!(u.order?.target?.hp>0)){
        // Hold position while tending a patient, even between casts.
        const allies=this.leafTargets(u,u.guard?LEAF_RANGE:Infinity);
        const near=allies.find(v=>distance(u,v)<=LEAF_RANGE);
        if(near)return {patient:near};
        if(u.heal===this.t+LEAF_SECONDS)return {};
        for(const patient of allies){
          const route=this.path(u,patient,LEAF_RANGE);
          if(route)return {patient,route};
        }
      }
      const score=v=>distance(u,v)+(v.type==='unit'?0:.35)+(this.visible(v,u.s)===0&&c.range===1?1:0);
      foes.sort((a,b)=>score(a)-score(b)||a.key-b.key);
      const close=foes.find(v=>distance(u,v)<=c.range);
      if(u.guard&&!move)return {attack:close};
      const goal=move||((u.order?.target?.hp>0)?u.order.target:foes[0]);
      if(!goal)return {};
      if(move&&(!distance(u,goal)||this.at(goal.x,goal.y)))return {cancel:true};
      if(!move&&distance(u,goal)<=c.range)return {attack:goal};
      const route=this.path(u,goal,move?0:c.range);
      if(!route)return close?{attack:close}:{blocked:true};
      return {route,target:move?null:goal};
    }
    // All ready units use a single pre-damage board. Commit strikes before resolving
    // any shield, death or explosion, including lethal counterattacks.
    resolve(actors){
      const ready=actors.filter(u=>u.hp>0&&u.type==='unit'&&u.next<=this.t+1e-8);
      const intents=ready.map(u=>({u,...this.plan(u)}));
      for(const {u,attack} of intents){
        if(u.order?.target?.hp===0)u.order=null;
        if(!attack)continue;
        this.emit('strike',attack,'',u);
        u.since=this.t;u.next=this.t+1.8;
      }
      for(const {u,attack} of intents){
        if(!attack)continue;
        if(u.id===0)this.hurt(u,u.hp,true);
        else this.hurt(attack,cards[u.id].atk);
      }
      for(const {u,route,cancel,blocked,target} of intents){
        if(u.hp<=0)continue;
        if(cancel||blocked){u.order=null;if(blocked){u.since=this.t;u.next=this.t+.25}continue}
        if(!route||target?.hp===0)continue;
        const next=route[0];
        // A prior move may have claimed this tile or closed a diagonal gap.
        if(this.at(next.x,next.y))continue;
        if(next.x!==u.x&&next.y!==u.y&&(this.at(next.x,u.y)||this.at(u.x,next.y)))continue;
        u.prev={x:u.x,y:u.y,t:this.t,walking:true};Object.assign(u,next);
        u.since=this.t;u.next=this.t+MOVE_SECONDS/cards[u.id].speed;
        if(u.order&&!u.order.target&&!distance(u,u.order))u.order=null;
      }
    }
    act(u){
      this.support(u);
      this.resolve([u]);
    }
    tryMagic(){
      const p=this.players[1],allies=this.units.filter(u=>u.s&&u.type==='unit'),
        foes=this.units.filter(u=>!u.s&&u.type==='unit'),
        gems=this.units.filter(u=>u.s&&u.type==='gem');
      const near=(a,b,r)=>b.some(u=>distance(a,u)<=r);
      for(let i=0;i<p.hand.length;i++){
        const id=p.hand[i];
        if(!cards[id].spell||p.mana<cards[id].cost)continue;
        let aim,source;
        switch(id){
          case 9: aim=foes.find(u=>u.hp<=3&&u.shield<=this.t);break;
          case 10: aim=foes.find(u=>foes.filter(v=>distance(u,v)<=1).length>=2);break;
          case 11: aim=allies.find(u=>u.shield<=this.t&&near(u,foes,2));break;
          case 12: aim=allies.find(u=>u.hp<=u.max/2&&u.y>2);break;
          case 13: aim=foes.find(u=>u.y<=2);break;
          case 14: aim=gems.find(u=>u.id===0&&near(u,foes,2)&&!near(u,foes,1));break;
          case 15:
            source=gems.find(u=>u.id===0&&!near(u,foes,1));
            if(source)for(let y=0;y<3&&!aim;y++)for(let x=0;x<W;x++){
              if(!this.at(x,y)&&near({x,y},foes,1)){aim={x,y};break}
            }
            break;
          case 16: source=gems.find(u=>u.id===0&&u.muted<=this.t&&near(u,foes,1));aim=source;break;
          case 17: aim=this.units.find(u=>!u.s&&u.type==='gem'&&u.muted<=this.t&&near(u,allies,2));break;
          case 18: if(p.mana<2)aim=p.base;break;
        }
        if(aim&&!this.cast(1,i,aim.x,aim.y,source))return true;
      }
      return false;
    }
    cpu(){
      const p=this.players[1];
      const cast=this.tryMagic();
      if(this.result!==null)return;
      const cap=this.cap(1);
      if(!cast&&this.t>=p.swapAt){
        const unused=p.hand.filter(id=>cards[id].spell);
        if(unused.length)this.exchange(1,p.hand.indexOf(unused[Math.floor(this.random()*unused.length)]));
        else if(cards[p.deck[0]].spell)this.exchange(1,p.hand.indexOf(p.hand.reduce((a,b)=>cards[a].cost>cards[b].cost?a:b)));
      }
      const monsters=p.hand.filter(id=>!cards[id].spell);
      const gem=(cap<6||monsters.every(id=>cards[id].cost>cap))&&this.t>=p.ready;
      if(this.level===2){
        // Use only revealed identities. Ranged units can safely prioritize a known trap.
        for(const u of this.units.filter(v=>v.s===1&&v.type==='unit'&&!v.order&&!v.guard)){
          const trap=this.units.find(v=>!v.s&&v.type==='gem'&&this.visible(v,1)===0&&distance(u,v)<=3);
          if(trap&&cards[u.id].range===2)this.command(u,trap.x,trap.y);
        }
      }
      const options=monsters.map(id=>cards[id]).filter(c=>gem||c.cost<=p.mana);
      if(!options.length)return;
      const wantsScout=this.units.some(v=>v.s===0&&this.visible(v,1)===null)&&!this.units.some(v=>v.s&&v.id===3);
      const rating=c=>gem?c.hp+(c.id===0?9:0):c.cost+(wantsScout&&c.id===3?4:0);
      options.sort((a,b)=>rating(b)-rating(a));
      const choice=options[this.random()<.72?0:Math.floor(this.random()*options.length)];
      const start=Math.floor(this.random()*W);
      for(const y of gem?[1,0,2]:[2,1,0])for(let n=0;n<W;n++){
        const x=(n+start)%W;
        if(!this.at(x,y)){this.place(1,p.hand.indexOf(choice.id),gem,x,y);return}
      }
    }
    advanceReal(dt){
      this.tick(dt*RATE);
    }
    tick(dt){
      if(this.paused||this.result!==null)return;
      this.beforeStart=false;
      this.t=Math.round((this.t+dt)*1e9)/1e9;
      this.players.forEach((p,s)=>{
        const active=Math.max(0,Math.min(dt,this.t-p.freeze));
        p.mana=Math.min(this.cap(s),Math.round((p.mana+active/2)*1e6)/1e6);
      });
      if(this.t+1e-8>=this.aiAt){this.cpu();this.aiAt=this.t+[7,4.5,2.6][this.level]}
      if(this.result!==null)return;
      const actors=this.units.filter(u=>u.hp>0&&u.type!=='base').sort((a,b)=>a.key-b.key);
      for(const u of actors)this.support(u);
      this.resolve(actors);
      for(const u of actors)if(u.order?.target?.hp===0)u.order=null;
      if(this.t+1e-8>=this.nextPulse){
        this.nextPulse+=RECOVERY_SECONDS;
        this.recover();
      }
      this.units=this.units.filter(u=>u.hp>0);
      this.checkResult();
    }
    checkResult(){
      const [a,b]=this.players.map(p=>p.base.hp);
      if(!a||!b||this.t>=MATCH_SECONDS){this.result=a===b?2:a>b?0:1;this.paused=true}
    }
  }
  return {Game,cards,spells,W,H,home,pool,presets,validDeck,MATCH_SECONDS,secondsLeft,LEAF_RANGE};
})();
if(typeof module!=='undefined')module.exports=Battle;
