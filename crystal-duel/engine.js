'use strict';
const Battle = (() => {
  // All rules share one simulation clock. Only the frame loop and UI convert seconds.
  const RATE=0.5, MATCH_SECONDS=240, HAND_LIMIT=7;
  const DRAW_SECONDS=10*RATE, LATE_DRAW_START=120*RATE, LATE_DRAW_SECONDS=20*RATE;
  // Advance from the scheduled time so the draw at 2:00 is followed by 2:20.
  const nextDrawAfter=at=>at+(at>=LATE_DRAW_START?LATE_DRAW_SECONDS:DRAW_SECONDS);
  const CAP_STEP=15, CAP_MAX=10, GEM_LIMIT=4, GEM_BONUS=.15;
  const secondsLeft=duration=>Math.max(0,Math.ceil(duration/RATE-1e-8));
  const MINION=22, MINION_LIMIT=4, PRODUCTION=15;
  const MOVE_SECONDS=3, RECOVERY_SECONDS=3, LEAF_SECONDS=6, LEAF_RANGE=2;
  // name, attack, health, speed, mana, base attack range, rules
  const cards = [
    ['爆裂スライム',3,1,3,2,1,'接敵で自爆。破壊時も半径1以内の敵に3ダメージ'],
    ['氷狼',2,3,5,2,1,'高速で目標を追う近接型'],
    ['岩の守護者',1,12,1,4,1,'耐久12の前衛。晶石の壁にも最適'],
    ['偵察フクロウ',1,2,5,2,2,'半径2以内の敵晶石を見破る。射程2'],
    ['若葉の精',1,2,3,1,1,'負傷した味方を追従。半径'+LEAF_RANGE+'以内で耐久割合が最低の味方1体を即座に2回復。再使用'+secondsLeft(LEAF_SECONDS)+'秒（自身・本陣以外）'],
    ['赤竜',3,8,3,5,2,'射程2の遠距離攻撃'],
    ['溶岩の巨人',3,15,2,6,1,'攻撃3・耐久15の大型前衛']
  ].map(([name,atk,hp,speed,cost,range,info],id)=>({id,name,atk,hp,speed,cost,range,info}));
  // IDs 19–22 are creatures. Existing decks keep global wind at 13.
  const GROW=23, POISON=24, GUST=25, COLLAPSE=26, BLACK=27, RED=28;
  // Maximum cards spent from our deck, including three milled by 深淵の研究.
  const EXTRA_DRAWS={[RED]:2,99:2,106:1,111:2,112:5};
  const COUNTER=29,TAX=30,BLINK=31,RESCUE=32,BIND=33;
  const REVIVE=34,RECLAIM=35,EXILE=36,RECYCLE=37,RAISE=38,MILL=41,SPRING=42;
  const isRevival=id=>id===REVIVE||id===RAISE||id===119;
  const POISON_INTERVAL=1, POISON_DURATION=6;
  const spells=[
    ['雷撃',1,'敵単体','敵1体に5ダメージ'],
    ['火球',2,'範囲','半径1.5以内の敵に3ダメージ',1.5],
    ['マナシールド',1,'味方','12秒間、味方1体の被ダメージを2回まで無効化'],
    ['帰還',1,'味方','味方1体を本陣の隣へ転送し、耐久を最大6回復して防衛'],
    ['大突風',3,'敵全体','敵モンスターとミニオン全体を敵陣へ最大距離5押す'],
    ['引力',2,'範囲','半径2.5以内の敵だけを中心へ最大距離2引く',2.5],
    ['晶石移設',0,'自晶石','敵陣を含む空き位置へ移設し耐久＋4。生産進捗を維持'],
    ['強制起動',0,'自晶石','自分の晶石を破壊し、破壊時特性を発動。マナ＋2'],
    ['魔力遮断',1,'敵晶石','敵晶石の回復・加速・生産・特性を20秒停止'],
    ['魔力の前借り',0,'マナ','マナ＋4（上限まで）。自然回復を10秒停止']
  ].map(([name,cost,kind,info,radius=0],i)=>({id:9+i,name,cost,kind,info,radius,spell:true}));
  spells.push(
    {id:GROW,name:'巨大化',cost:2,kind:'味方',info:'味方1体の攻撃・現在耐久・最大耐久を永続＋2。重ね掛け可'},
    {id:POISON,name:'毒エリア',cost:3,kind:'範囲',radius:2,info:'半径2の敵味方に2秒ごとに1ダメージ。12秒間、重複なし'},
    {id:GUST,name:'突風',cost:1,kind:'敵単体',info:'敵1体を敵陣へ最大距離5押す'},
    {id:COLLAPSE,name:'大崩壊',cost:6,kind:'全体',info:'敵味方の全ユニットを破壊。晶石・本陣は対象外。破壊時能力は発動'},
    {id:BLACK,name:'黒の祭壇',cost:0,kind:'生け贄',info:'味方1体を生け贄にしてマナ＋2。上限超過可'},
    {id:RED,name:'赤の祭壇',cost:0,kind:'生け贄',info:'味方1体を生け贄にして2枚引く。手札7枚まで'},
    {id:COUNTER,name:'呪文破棄',cost:2,kind:'対応',info:'直前の敵魔法を打ち消す'},
    {id:TAX,name:'魔力徴収',cost:1,kind:'対応',info:'相手が追加で2マナを支払わなければ、直前の敵魔法を打ち消す'},
    {id:BLINK,name:'瞬間移動',cost:1,kind:'転送',info:'味方1体を盤面の空き位置へ転送'},
    {id:RESCUE,name:'退避',cost:1,kind:'味方',info:'戦場の味方モンスターカード1枚を手札に戻す'},
    {id:BIND,name:'時間拘束',cost:2,kind:'敵単体',info:'敵1体の行動を6秒間停止'},
    {id:REVIVE,name:'死者蘇生',cost:4,kind:'墓地',limit:1,info:'墓地のモンスター1体を本陣付近に復活。混雑時は敵を押し出す'},
    {id:RECLAIM,name:'回収',cost:2,kind:'墓地',limit:1,info:'墓地からカード1枚を手札に戻す'},
    {id:EXILE,name:'墓荒らし',cost:1,kind:'敵墓地',limit:3,info:'相手の墓地から最大3枚を追放'},
    {id:RECYCLE,name:'再循環',cost:3,kind:'墓地',limit:5,info:'墓地から最大5枚を選び山札に混ぜる'},
    {id:RAISE,name:'死霊術',cost:5,kind:'墓地',limit:3,info:'墓地からコスト2以下を最大3体、本陣付近に復活。混雑時は敵を押し出す'},
    {id:MILL,name:'忘却の潮',cost:3,kind:'山札',info:'敵の山札の上から最大4枚を墓地へ送る'},
    {id:SPRING,name:'晶脈の泉',cost:2,kind:'永続',info:'味方晶石1個に付与。マナ自然回復速度＋20％。重複不可'}

  );
  for(const spell of spells){
    spell.spell=true;
    spell.seconds=spell.id===COLLAPSE?6:
      [11,12,15,16,18,GROW,GUST,BLACK,RED,COUNTER,BLINK,RESCUE,EXILE].includes(spell.id)?1:4;
    spell.response=spell.id===COUNTER||spell.id===TAX;
  }
  // IDs 7 and 8 are reserved for the crystal and stronghold sprites.
  for(const c of spells)cards[c.id]=c;
  cards[19]={id:19,name:'黄金スライム',atk:1,hp:1,speed:4,cost:1,range:1,info:'破壊時にマナ＋2（上限まで）'};
  cards[20]={id:20,name:'分裂スライム',atk:1,hp:1,speed:3,cost:2,range:1,info:'破壊時、周囲の空き位置に子を最大2体出す'};
  cards[21]={id:21,name:'子スライム',atk:1,hp:1,speed:3,cost:0,range:1,info:'分裂で出現。子は分裂しない'};
  cards[MINION]={id:MINION,name:'ミニオン',atk:1,hp:1,speed:2,cost:0,range:1,info:'分裂晶石から30秒ごとに出現。自動進軍し、各軍4体まで'};
  const SHADE=39,PRIEST=40;
  cards[SHADE]={id:SHADE,name:'影牙の狼',atk:1,hp:2,speed:3,cost:4,range:1,info:'潜伏・接死。攻撃準備まで隠れ、ダメージを与えた敵ユニットを破壊'};
  cards[PRIEST]={id:PRIEST,name:'暁の司祭',atk:1,hp:4,speed:2,cost:3,range:1,info:'先制・絆魂。準備0.5秒、与えた実ダメージだけ本陣を回復'};
  cards[1].haste=true;
  const traits=['','速攻（中立にも召喚可・召喚酔いなし）','警戒・到達（疲労中も足止め、飛行を迎撃）','飛行（地上部隊を通過）','再生（6秒ごとに自分も1回復）','飛行（地上部隊を通過）','貫通（余剰ダメージが後方に届く）'];
  const crystals={0:'破壊時に自爆',1:'半径2の移動速度＋25％',2:'半径2の味方ユニットの被害を1軽減（最低1）',
    3:'半径2の敵晶石を偵察',4:'負傷した味方を治療',5:'8秒ごとに半径2の敵1体に2ダメージ',
    19:'破壊時マナ＋2',20:'30秒ごとにミニオンを生産、破壊時に分裂'};
  const pool=[0,1,2,3,4,5,6,19,20,SHADE,PRIEST,...spells.map(c=>c.id)];
  for(const id of pool){
    const c=cards[id];
    if(c.spell)continue;
    c.crystal=crystals[id]||'マナ加速と回復';
    c.info=(traits[id]?traits[id]+'。':'')+c.info+'。晶石：'+c.crystal;
  }
  const expansion=typeof module!=='undefined'?require('./expansion.js'):CrystalExpansion;
  for(const c of [...expansion.units,...expansion.spells]){cards[c.id]=c;pool.push(c.id)}
  spells.push(...expansion.spells);
  pool.sort((a,b)=>Number(!!cards[a].spell)-Number(!!cards[b].spell));
  const flying=u=>u.type==='unit'&&!u.grounded&&(u.id===3||u.id===5||!!cards[u.id].air);
  const reaches=u=>u.id===2||u.bows>0||u.reach||cards[u.id]?.reach;
  const presets=[
    ['バランス型',[0,1,2,3,4,5,6,19,20,9,10,11,12,13,16,COUNTER,GROW,POISON,GUST,RED]],
    ['速攻型',[0,0,1,1,3,SHADE,4,19,19,20,20,9,10,11,13,18,GUST,GROW,BLINK,RED]],
    ['重量級',[1,2,2,3,4,PRIEST,5,5,6,6,19,20,SPRING,10,11,12,BIND,18,GROW,BLACK]],
    ['自爆コンボ',[0,0,1,2,3,4,19,19,20,20,10,13,14,15,16,16,COLLAPSE,BLACK,RED,RED]],
    ['魔法制御型',[1,2,3,4,5,19,20,9,COUNTER,10,11,TAX,13,14,RESCUE,GROW,POISON,GUST,COLLAPSE,RED]],
    ['墓地再生型',[0,1,2,3,4,5,6,19,20,20,RED,BLACK,REVIVE,REVIVE,RECLAIM,EXILE,RECYCLE,RAISE,COLLAPSE,11]],
    ['晶石要塞型',[1,2,2,3,4,4,5,5,6,20,PRIEST,10,11,12,13,15,17,COUNTER,RECYCLE,RECLAIM]],
    ['増殖型',[0,1,1,2,3,4,19,19,20,20,PRIEST,11,14,15,16,GROW,RED,BLACK,RAISE,RAISE]],
    ['山札破壊型',[2,2,3,4,5,19,20,MILL,MILL,COUNTER,COUNTER,TAX,EXILE,RECLAIM,RECYCLE,13,10,11,COLLAPSE,BIND]]
  ].map(([name,ids])=>({name,ids:ids.concat(ids)}));
  presets.forEach((p,i)=>p.tip=expansion.tips[i]);
  presets.push(...expansion.presets);
  function validDeck(ids,draft=false){
    if(!Array.isArray(ids)||ids.length>40||(!draft&&ids.length!==40))return false;
    const counts=new Map();
    for(const id of ids){
      const n=(counts.get(id)||0)+1;
      if(!pool.includes(id)||n>4)return false;
      counts.set(id,n);
    }
    return true;
  }
  const W=7,H=10;
  // World coordinates retain the former centre spacing as one distance unit.
  const GAP=.9, EPS=1e-8;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const within=(a,b,range)=>distance(a,b)<=range+EPS;
  const inside=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&x<=W-1&&y>=0&&y<=H-1;
  // Coordinates are measured at unit centres. Boundary lines belong to the home zones.
  const HOME_ROWS=3;
  const home=(side,y)=>side?y<=HOME_ROWS-.5:y>=H-HOME_ROWS-.5;
  const relics=(typeof module!=='undefined'?require('./relics.js'):CrystalRelics)({cards,RATE,home,within,MINION});
  for(const c of relics.catalog){
    cards[c.id]=c;pool.push(c.id);
    if(!c.permanent)spells.push(c);
  }
  presets.push(...relics.presets);
  const canSummonNeutral=(card,gem)=>!!card?.haste&&!card.spell&&!gem;
  function zoneError(side,card,gem,x,y){
    if(!inside(x,y))return '盤面の中を選択してください';
    if(home(side,y))return '';
    if(gem)return '晶石化は自陣のみです';
    if(home(1-side,y))return '敵陣には召喚できません';
    return canSummonNeutral(card,gem)?'':'中立エリアに召喚できるのは速攻持ちだけです';
  }
  const clamp=(value,max)=>Math.min(max,Math.max(0,value));
  function toward(a,b,length){
    const d=distance(a,b);
    if(d<=length+EPS)return {x:b.x,y:b.y};
    return {x:a.x+(b.x-a.x)*length/d,y:a.y+(b.y-a.y)*length/d};
  }
  // Sweep the moving body's centre along the entire segment, including its ends.
  function clear(a,b,bodies,ignore){
    const dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy;
    for(const v of bodies){
      if(v===ignore||v.hp<=0)continue;
      const x=v.x-a.x,y=v.y-a.y;
      const t=len?clamp((x*dx+y*dy)/len,1):0;
      if((x-dx*t)**2+(y-dy*t)**2<GAP*GAP-EPS)return false;
    }
    return true;
  }
  const steps=[[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[1,-1],[-1,1],[1,1]];
  // Extra positions for a crowded base. Mirror the same search for either army.
  const reserveSpots=[];
  for(let y=0;y<=HOME_ROWS-.5;y+=.25){
    for(let x=0;x<=W-1;x+=.25)reserveSpots.push({x,y});
  }
  const baseDistance=p=>Math.hypot(p.x-(W-1)/2,p.y);
  reserveSpots.sort((a,b)=>baseDistance(a)-baseDistance(b));

  // Find a short outward push that frees this spot without passing through a body.
  function pushAside(base,spot,body,bodies){
    const away=Math.atan2(body.y-base.y,body.x-base.x);
    const dx=body.x-spot.x,dy=body.y-spot.y;
    const gap=GAP*GAP-dx*dx-dy*dy;
    let best=null;
    for(let i=0;i<=12;i++){
      const a=away+Math.ceil(i/2)*(i%2?1:-1)*Math.PI/12;
      const vx=Math.cos(a),vy=Math.sin(a),dot=dx*vx+dy*vy;
      // Intersect the ray with the minimum separation circle around the spawn.
      const length=Math.sqrt(dot*dot+gap)-dot;
      if(best&&length>=best.length-EPS)continue;
      const x=body.x+length*vx,y=body.y+length*vy;
      if(x<-EPS||x>W-1+EPS||y<-EPS||y>H-1+EPS)continue;
      const end={x:clamp(x,W-1),y:clamp(y,H-1)};
      if(clear(body,end,bodies,body))best={...end,length};
    }
    return best;
  }

  // Try the nearest group together so one central choice cannot consume two places.
  function nearbyGroup(base,bodies,count){
    const open=[];
    for(const point of reserveSpots){
      const p={x:point.x,y:base.s?point.y:H-1-point.y};
      if(clear(p,p,bodies))open.push(p);
    }
    const group=[];
    function choose(start,n){
      if(!n)return true;
      for(let i=start;i<=open.length-n;i++){
        const p=open[i];
        if(!clear(p,p,group))continue;
        group.push(p);
        if(choose(i+1,n-1))return true;
        group.pop();
      }
      return false;
    }
    while(count&&!choose(0,count))count--;
    return group;
  }
  const tactics=(typeof module!=='undefined'?require('./tactics.js'):CrystalTactics)(
    {cards,within,home,flying,reaches,RATE,H});
  const levels=tactics.levels;
  class Game {
    constructor(open=false,level=1,seed=1,deck=presets[0].ids,opponent=null){
      if(!validDeck(deck))throw new Error('デッキは40枚、同名は4枚までです');
      this.beforeStart=true;
      this.formationOpen=open;
      this.seed=seed; this.level=level; this.t=0; this.paused=true; this.result=null;
      this.history=[];this.stack=[];this.zones=[]; this.units=[]; this.serial=0; this.events=[]; this.aiAt=levels[level].start;
      this.nextPulse=RECOVERY_SECONDS;this.nextDraw=DRAW_SECONDS;
      this.players=[0,1].map(side=>({
        enchantments:[],items:[],mana:3,ready:0,freeze:0,swapAt:0,hand:[],grave:[],exile:[],exhausted:false,deck:side?[]:deck.slice(),redraw:true,
        base:this.add(side,'base',8,3,side?0:9)
      }));
      for(const p of this.players){
        if(p===this.players[1]){
          this.cpuPreset=opponent??Math.floor(this.random()*presets.length);
          p.deck=presets[this.cpuPreset].ids.slice();
        }
        this.shuffle(p.deck);
        p.hand=p.deck.splice(0,HAND_LIMIT);
      }
      this.minds=[tactics.mind(presets.find(d=>d.ids===deck)?.name),tactics.mind(presets[this.cpuPreset].name)];
      this.cpuRedraw(1);
      if(open) for(const s of [0,1]){
        const row=s?1:8;
        const ids=s?[4,2,[0,19,20][Math.floor(this.random()*3)]]:[2,0,4];
        if(s)this.shuffle(ids);
        ids.forEach((id,i)=>this.add(s,'gem',id,1+i*2,row));
        this.add(s,'unit',1,s?1:2,s?3:6);
        this.add(s,'unit',2,s?3:5,s?3:6);
      }
    }
    cpuRedraw(s){tactics.redraw(this,s)}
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
        slots.some(i=>!Number.isInteger(i)||i<0||i>=HAND_LIMIT))return '引き直すカードを選択';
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
    spend(p,i,exchange=false){
      p.redraw=false;
      if(exchange)p.deck.push(p.hand[i]);
      p.hand[i]=exchange?p.deck.shift():null;
    }
    exchange(s,i){
      const p=this.players[s];
      if(this.result!==null)return '対戦は終了しました';
      if(!Number.isInteger(i)||i<0||i>=p.hand.length||p.hand[i]==null)return '交換するカードを選択';
      if(!p.deck.length)return '山札が空です';
      if(this.t+1e-8<p.swapAt)return '交換まであと'+secondsLeft(p.swapAt-this.t)+'秒';
      this.spend(p,i,true);
      p.swapAt=this.t+15;
      return '';
    }
    canArrange(){
      return this.formationOpen&&this.paused&&this.t===0&&this.result===null;
    }
    arrange(u,x,y){
      if(!this.canArrange())return '布陣は開戦・カード使用前のみです';
      if(!this.units.includes(u)||u.id===MINION||u.s||u.type==='base')return '青のモンスターか晶石を選択';
      if(!inside(x,y)||y<(u.type==='gem'?6.5:5.5))return u.type==='gem'?'晶石は下側30％のみ':'モンスターは下側40％のみ';
      if(!this.free(x,y,u))return '空き位置を選択';
      Object.assign(u,{x,y,order:null});
      return '';
    }
    add(s,type,id,x,y){
      if(type==='gem'&&this.gems(s).length>=GEM_LIMIT)return null;
      if(id===MINION&&(type!=='unit'||this.minions(s).length>=MINION_LIMIT))return null;
      const hp=type==='base'?30:cards[id].hp;
      const u={key:++this.serial,s,type,id,x,y,hp,max:hp,hidden:(id===SHADE||!!cards[id]?.stealth)&&type==='unit',known:type!=='gem',since:this.t,next:this.t,sleep:this.t+(cards[id]?.haste?0:.45),
        grounded:!!this.gravity,growth:0,heal:this.t,order:null,guard:false,advance:id===MINION,escort:null,windup:null,shield:0,blocks:0,muted:0};
      if(type==='gem')u.production=0;
      this.units.push(u); return u;
    }
    free(x,y,ignore){
      return inside(x,y)&&clear({x,y},{x,y},this.units,ignore);
    }
    at(x,y){
      let hit,best=.5+EPS;
      for(const u of this.units){
        const d=distance(u,{x,y});
        if(u.hp>0&&d<=best){best=d;hit=u}
      }
      return hit;
    }
    cap(side,time=this.t){return Math.min(CAP_MAX,3+Math.floor(time/CAP_STEP))}
    capWait(){return this.cap()===CAP_MAX?0:secondsLeft((this.cap()-2)*CAP_STEP-this.t)}
    gems(s){return this.units.filter(u=>u.s===s&&u.type==='gem'&&u.hp>0)}
    minions(s){return this.units.filter(u=>u.s===s&&u.id===MINION&&u.hp>0)}
    troops(s){return this.units.filter(u=>u.s===s&&u.type==='unit'&&u.id!==MINION&&u.hp>0)}
    produce(start){
      for(const gem of this.units){
        if(gem.type!=='gem'||gem.hp<=0||gem.muted>this.t||![5,20].includes(gem.id))continue;
        const interval=gem.id===5?4:PRODUCTION;
        gem.production+=Math.max(0,this.t-Math.max(start,gem.muted));
        if(gem.production+EPS<interval)continue;
        // A missed cycle never creates a backlog.
        gem.production=Math.max(0,gem.production-interval)%interval;
        if(gem.id===5){
          const target=this.units.filter(u=>u.type==='unit'&&u.s!==gem.s&&u.hp>0&&!u.hidden&&within(gem,u,2))
            .sort((a,b)=>distance(gem,a)-distance(gem,b))[0];
          if(target){this.reveal(gem);this.emit('spell',target,'炎',gem);this.hurt(target,2,false,gem)}
          continue;
        }
        if(this.minions(gem.s).length>=MINION_LIMIT)continue;
        for(const [dx,dy] of steps){
          const x=gem.x+dx,y=gem.y+(gem.s?-dy:dy);
          if(!this.free(x,y))continue;
          const child=this.add(gem.s,'unit',MINION,x,y);
          this.reveal(gem);this.emit('spawn',child,'',gem);
          break;
        }
      }
    }
    manaBonus(s){return .3*this.world(130)+this.gems(s).filter(u=>u.muted<=this.t).reduce((n,g)=>n+GEM_BONUS+(g.spring ? .2 : 0),0)}
    regenerate(s,start){
      const p=this.players[s],gems=this.gems(s);
      // Only accrue under the cap in force during each interval. Full mana
      // before a cap increase does not bank recovery for the new slot.
      let from=Math.max(start,p.freeze);
      while(from<this.t){
        const cap=this.cap(s,from);
        const end=cap===CAP_MAX?this.t:Math.min(this.t,(cap-2)*CAP_STEP);
        let active=end-from;
        for(const player of this.players)for(const a of player.enchantments){
          if(a.id===130)active+=.3*Math.max(0,end-Math.max(from,a.muted));
        }
        for(const u of gems)active+=(GEM_BONUS+(u.spring ? .2 : 0))*Math.max(0,end-Math.max(from,u.muted));
        if(p.mana<cap)p.mana=Math.min(cap,Math.round((p.mana+active/2.5)*1.2e9)/1.2e9);
        from=end;
      }
    }
    visible(u,s){return u.s===s||u.known&&!u.hidden?u.id:null}
    aura(u,id){
      return this.units.find(g=>g.type==='gem'&&g.id===id&&g.s===u.s&&g.hp>0&&g.muted<=this.t&&within(g,u,2));
    }
    log(s,text,kind='',spell=null){
      this.history.unshift({s,text,kind,spell,at:this.t,time:Math.floor(this.t/RATE)});
      if(this.history.length>60)this.history.pop();
    }
    publicName(u){
      if(u.type==='base')return '本陣';
      if(u.type==='gem')return this.visible(u,0)===null?'晶石':cards[u.id].name+'の晶石';
      if(u.hidden&&u.s)return '潜伏ユニット';
      return cards[u.id].name;
    }
    causeName(source){
      if(!source)return '';
      const name=source.type?this.publicName(source):cards[source.id].name;
      return (source.s?'敵の':'自軍の')+name+(source.id===0?'の自爆':'');
    }
    emit(type,u,value='',from=null,reason='',spell=null){
      if((u.hidden&&(u.s||!spell))||from?.hidden)return;
      // Generic crystal effects carry no hidden card ID.
      const snapshot=v=>({x:v.x,y:v.y,key:v.key,s:v.s,kind:v.type,id:v.type==='unit'?v.id:null});
      const event={type,...snapshot(u),value,from:from&&snapshot(from),reason};
      if(spell){
        event.spell=spell.id;event.caster=spell.s;
        if(spell.id===84||spell.id===95)event.center={x:spell.target.x,y:spell.target.y};
      }
      this.events.push(event);
      if(this.events.length>80)this.events.shift();
    }
    place(s,i,gem,x,y){
      const p=this.players[s],id=p.hand[i],c=cards[id];
      if(this.result!==null)return '対戦は終了しました';
      if(!c||id===MINION)return 'カードを選んでください';
      if(c.spell)return '魔法は召喚・晶石化できません';
      const error=zoneError(s,c,gem,x,y);
      if(error)return error;
      if(!this.free(x,y))return '空いている位置を選択';
      if(gem&&this.gems(s).length>=GEM_LIMIT)return '晶石は同時に4個までです';
      if(gem&&p.ready>this.t)return '晶石化まであと'+secondsLeft(p.ready-this.t)+'秒';
      if(!gem&&Math.floor(p.mana+1e-8)<c.cost)return this.cap(s)<c.cost?'マナ上限が'+c.cost+'になるまであと'+secondsLeft((c.cost-3)*CAP_STEP-this.t)+'秒':'マナが'+(c.cost-Math.floor(p.mana))+'不足しています';
      if(!gem&&this.troops(s).length>=9)return '召喚は同時に9体まで';
      this.formationOpen=false;
      const u=this.add(s,gem?'gem':'unit',id,x,y);
      u.card=id;
      if(gem)p.ready=this.t+7.5;else p.mana=Math.max(0,p.mana-c.cost);
      this.spend(p,i);
      if(!u.hidden||s===0)this.log(s,gem?'晶石を設置':c.name+'を召喚');
      this.emit('spawn',u,gem?'回復速度＋15％':'召喚');
      if(!gem&&c.enter){this.pulse(u,c.enter);this.checkResult()}
      return '';
    }
    validTarget(s,id,u){
      if(!u||u.hp<=0||(u.hidden&&u.s!==s))return false;
      switch(cards[id]?.target){
        case 'enemy':return u.type==='unit'&&u.s!==s;
        case 'ally':return u.type==='unit'&&u.s===s;
        case 'gem':return u.type==='gem'&&u.s===s;
        case 'rival':return u.type==='gem'&&u.s!==s;
      }
      if(id===RESCUE)return u.type==='unit'&&u.card!=null&&u.s===s;
      if(id===BLINK)return u.type==='unit'&&u.s===s;
      if(id===9||id===GUST||id===BIND)return u.type==='unit'&&u.s!==s;
      if(id===11||id===12||id===GROW||id===BLACK||id===RED)return u.type==='unit'&&u.s===s;
      if(id===SPRING)return u.type==='gem'&&u.s===s&&!u.spring;
      if(id===15||id===16)return u.type==='gem'&&u.s===s;
      return id===17&&u.type==='gem'&&u.s!==s;
    }
    // Plan forced movement against a temporary board before spending any mana.
    displacement(s,id,center,units){
      const wind=id===13||id===GUST,dy=s?1:-1;
      units.sort((a,b)=>wind?dy*(b.y-a.y):distance(a,center)-distance(b,center));
      const occupied=this.units.filter(u=>u.hp>0).map(u=>({u,x:u.x,y:u.y}));
      const moves=[];
      for(const u of units){
        const body=occupied.find(v=>v.u===u);
        const end=wind?{x:u.x,y:clamp(u.y+dy*5,H-1)}:toward(u,center,2);
        end.x=clamp(end.x,W-1);end.y=clamp(end.y,H-1);
        let lo=0,hi=distance(u,end);
        if(clear(u,end,occupied,body))lo=hi;
        else for(let i=0;i<20;i++){
          const mid=(lo+hi)/2;
          if(clear(u,toward(u,end,mid),occupied,body))lo=mid;
          else hi=mid;
        }
        if(lo<1e-5)continue;
        Object.assign(body,toward(u,end,lo));
        moves.push({u,x:body.x,y:body.y});
      }
      return moves;
    }
    graveChoices(s,id){
      const grave=this.players[id===EXILE?1-s:s].grave;
      return grave.filter(entry=>{
        const c=cards[entry.id];
        if(id===118)return !!c.spell&&!c.permanent;
        if(id===119)return !c.spell&&c.cost<=3;
        return id===RAISE?!c.spell&&c.cost<=2:id===REVIVE?!c.spell:true;
      });
    }
    // Preview and resolution use the same dry run. No references to moving bodies
    // are kept on the cast, so a counterspell never moves a single unit.
    revivalPlan(s,count){
      const base=this.players[s].base,slots=Math.max(0,9-this.troops(s).length);
      const wanted=Math.min(count,slots);
      let places=[],moves=[];
      if(!wanted)return {places,moves,reason:'召喚上限9体に達しています'};
      const bodies=this.units.filter(u=>u.hp>0).map(u=>({u,x:u.x,y:u.y}));
      const neighbors=steps.map(([dx,dy])=>({x:base.x+dx,y:base.y+dy})).filter(p=>inside(p.x,p.y));
      while(places.length<wanted){
        const vacant=neighbors.find(p=>clear(p,p,bodies));
        if(vacant){
          places.push(vacant);bodies.push(vacant);continue;
        }
        // A friendly unit, a crystal or several simultaneous blockers cannot be pushed.
        let best=null;
        for(const p of neighbors){
          const blockers=bodies.filter(b=>!clear(p,p,[b]));
          if(blockers.length!==1)continue;
          const body=blockers[0],u=body.u;
          if(!u||u.s===s||u.type!=='unit'||body.moved)continue;
          const end=pushAside(base,p,body,bodies);
          if(end&&(!best||end.length<best.end.length-EPS))best={body,end};
        }
        if(!best)break;
        const {body,end}=best;
        body.x=end.x;body.y=end.y;body.moved=true;
        moves.push({u:body.u,x:end.x,y:end.y});
      }
      if(places.length<wanted){
        places.push(...nearbyGroup(base,bodies,wanted-places.length));
        // A push can close off the only remaining landing spot. Prefer a larger
        // group on the original field over a partial revival next to the base.
        if(places.length<wanted){
          const alternate=nearbyGroup(base,this.units,wanted);
          if(alternate.length>places.length){places=alternate;moves=[]}
        }
      }
      const reason=places.length<wanted?'自陣の空き不足':slots<count?'召喚上限9体':'';
      return {places,moves,reason};
    }
    revive(e,live,preview){
      const {s,id,chosen}=e,p=this.players[s];
      const {places,moves,reason}=this.revivalPlan(s,live.length);
      if(!places.length)return reason;
      if(preview)return reason?reason+' · '+places.length+'体まで選択できます':'';
      for(const {u,x,y} of moves){
        this.emit('shift',{...u,x,y},'押出',u);
        u.x=x;u.y=y;u.crossing=false;
      }
      for(const [i,dest] of places.entries()){
        const entry=live[i],v=this.add(s,'unit',entry.id,dest.x,dest.y);
        v.card=entry.id;
        if(id===119)this.strengthen(v,0,2);
        if(this.field(s,121))this.strengthen(v,1,1);
        p.grave.splice(p.grave.indexOf(entry),1);
        this.emit('spawn',v,'復活');
      }
      const missing=chosen.length-live.length;
      const why=[missing?'墓地から離脱 '+missing+'枚':'',reason].filter(Boolean).join('・');
      e.report=places.length+'/'+chosen.length+'体復活'+(why?' · '+why:'');
      this.emit('spell',p.base,cards[id].name+' ×'+places.length,null,why);
      return '';
    }
    graveSpell(e,preview){
      const {s,id,chosen}=e,p=this.players[s],owner=this.players[id===EXILE?1-s:s];
      const eligible=this.graveChoices(s,id);
      if(!Array.isArray(chosen)||!chosen.length||chosen.length>cards[id].limit||
         new Set(chosen).size!==chosen.length)return '墓地の対象を選び直してください';
      const live=chosen.filter(entry=>eligible.includes(entry));
      if(!live.length||(preview&&live.length!==chosen.length))return '墓地の対象がありません';
      if(isRevival(id))return this.revive(e,live,preview);
      if(preview)return '';
      if((id===RECLAIM||id===118)&&!p.hand.includes(null))return '手札満杯';
      let moved=0;
      for(const entry of live){
        if(id===EXILE)owner.exile.push(entry.id);
        else if(id===RECYCLE)p.deck.push(entry.id);
        else if(id===RECLAIM||id===118)p.hand[p.hand.indexOf(null)]=entry.id;
        owner.grave.splice(owner.grave.indexOf(entry),1);moved++;
      }
      if(id===RECYCLE)this.shuffle(p.deck);
      this.emit('spell',p.base,cards[id].name+' ×'+moved);
      return '';
    }
    cast(s,i,x,y,source=null,locked=null,chosen=[]){
      const p=this.players[s],id=p.hand[i],c=cards[id];
      if(this.result!==null)return '対戦は終了しました';
      if(!c?.spell)return '魔法を選択してください';
      const cost=this.cost(s,id);
      if(p.mana<cost)return 'マナが'+(cost-Math.floor(p.mana))+'不足しています';
      const parent=this.stack.at(-1);
      if(c.response&&(!parent||parent.s===s))return '相手の詠唱中に使えます';
      const e={id,s,x,y,source:c.select?null:source,relic:c.select?source:null,chosen:chosen.slice(),parent:c.response?parent:null,at:this.t,due:this.t+this.castSeconds(s,id)*RATE};
      if(!c.response){
        if(locked&&(!this.units.includes(locked)||!within(locked,{x,y},EPS)))return '対象がいなくなりました';
        if(!c.limit&&!c.radius&&!c.global&&![13,18,15,BLINK,COLLAPSE,MILL].includes(id))e.target=locked||this.at(x,y);
        const error=this.applySpell(e,true);
        if(error)return error;
      }
      p.mana-=cost;
      this.formationOpen=false;
      this.spend(p,i);
      this.log(s,c.name+'を詠唱');
      this.stack.push(e);
      return '';
    }
    payTax(s){
      const e=this.stack.at(-1),p=this.players[s];
      if(this.result!==null||e?.id!==TAX||s===e.s||e.paid||p.mana<2)return false;
      p.mana-=2;e.paid=true;return true;
    }
    settle(){
      // Timers run concurrently. An expired parent waits behind its responses.
      while(this.stack.length&&this.result===null){
        const e=this.stack.at(-1);
        if(e.due>this.t+EPS)break;
        this.stack.pop();
        const p=this.players[e.s];
        if(e.id!==SPRING&&!cards[e.id].permanent)p.grave.push({id:e.id});
        if(e.parent){
          if(!e.paid&&this.stack.at(-1)===e.parent){
            const lost=this.stack.pop(),opponent=this.players[lost.s];
            opponent.grave.push({id:lost.id});
            this.log(e.s,cards[e.id].name+'で'+cards[lost.id].name+'を打ち消した','cancel');
            this.emit('spell',opponent.base,cards[lost.id].name+' 無効');
          }
        }else{
          if(this.blockSpell(e))continue;
          let reason=this.applySpell(e,false);
          if(reason&&isRevival(e.id))reason='復活 0/'+e.chosen.length+'体 · '+reason;
          if(!reason){
            e.resolved=true;
            if(cards[e.id].permanent)this.log(e.s,cards[e.id].name+(cards[e.id].gear?'を装備':'が発動'),'field');
            else if(e.report)this.log(e.s,cards[e.id].name+' '+e.report,'revive');
            else this.log(e.s,cards[e.id].name+'を解決');
            continue;
          }
          if(e.id===SPRING||cards[e.id].permanent)p.grave.push({id:e.id});
          this.log(e.s,cards[e.id].name+'は不発 · '+reason,'fizzle');
          this.emit('spell',p.base,cards[e.id].name+' 不発',null,reason);
        }
      }
    }
    applySpell(e,preview){
      const damage=(v,n,bypass=false)=>this.hurt(v,n,bypass,e);
      const {s,id,source,target}=e,p=this.players[s],c=cards[id];
      if(id>=121)return this.relicSpell(e,preview);
      if(c.limit)return this.graveSpell(e,preview);
      if(id===MILL){
        const enemy=this.players[1-s];
        if(!enemy.deck.length)return '相手の山札は空です';
        if(preview)return '';
        const discarded=enemy.deck.splice(0,4);
        enemy.grave.push(...discarded.map(id=>({id})));
        this.emit('spell',enemy.base,'山札 −'+discarded.length);
        return '';
      }
      if(target&&(!this.units.includes(target)||target.hp<=0))return '対象がいなくなりました';
      const x=target?.x??e.x,y=target?.y??e.y,cell={x,y};
      const onField=c.radius?Number.isFinite(x)&&Number.isFinite(y)&&x>=-.5&&x<W-.5&&y>=-.5&&y<H-.5:inside(x,y);
      if(!c.global&&id!==18&&!((id===13||id===COLLAPSE)&&x===undefined&&y===undefined)&&!onField)return '盤面を選択してください';
      if(c.target)return this.expansionSpell(e,preview);
      let moves=[],victims=[];
      if(id===COLLAPSE){
        victims=this.units.filter(u=>u.hp>0&&u.type==='unit');
        if(!victims.length)return '破壊できるユニットがいません';
      }else if(id===10||id===14||id===13){
        victims=this.units.filter(u=>u.hp>0&&u.type==='unit'&&u.s!==s&&(id===13||within(u,cell,c.radius)));
        if(id!==10)moves=this.displacement(s,id,cell,victims);
      }else if(id===18){
        if(p.freeze>this.t)return '前借り中です';
        if(p.mana>=this.cap(s))return 'マナが満タンです';
      }else if(id===15||id===BLINK){
        if(!this.units.includes(source)||!this.validTarget(s,id,source))return id===BLINK?'味方を選択してください':'自分の晶石を選択してください';
        if(!this.free(x,y)||distance(source,cell)<EPS)return '盤面の空き位置を選択';
        moves=[{u:source,x,y}];
      }else if(id!==POISON&&!this.validTarget(s,id,target))return c.kind+'を選択してください';
      if(id===GUST)moves=this.displacement(s,id,cell,[target]);
      if(id===12){
        const b=p.base;
        const dest=steps.map(([dx,dy])=>({x:b.x+dx,y:b.y+dy}))
          .filter(a=>this.free(a.x,a.y))
          .sort((a,b)=>distance(a,target)-distance(b,target))[0];
        if(!dest)return '本陣の隣に空きがありません';
        moves=[{u:target,...dest}];
      }
      if(preview)return '';
      if(id===SPRING)target.spring=true;
      if(id===RESCUE){
        const slot=p.hand.indexOf(null);
        if(slot<0)return '手札満杯';
        p.hand[slot]=target.card;target.card=null;target.hp=0;this.returnGear(target,false);
        this.releaseQueuedTarget(target);
      }
      if(id===BIND)this.bindUnit(target,6);
      this.emit('spell',id===18||id===13||id===COLLAPSE?p.base:cell,c.name,null,'',e);
      if(id===COLLAPSE){
        // Remove the whole wave before resolving any triggers, then split last.
        for(const u of victims)u.hp=0;
        victims=victims.filter(u=>!this.saveWithFeather(u));
        victims.sort((a,b)=>(a.id===20)-(b.id===20));
        for(const u of victims)this.onDestroyed(u,e);
      }
      if(id===BLACK||id===RED){
        damage(target,target.hp,true);
        if(id===BLACK){
          p.mana+=2;
          this.emit('mana',p.base,'マナ＋2');
        }else{
          const drawn=this.drawCards(p,2);
          this.emit('draw',p.base,'手札＋'+drawn);
        }
      }
      if(id===GROW){
        target.growth+=2;target.hp+=2;target.max+=2;
        this.emit('grow',target,'＋2 / ＋2');
      }
      if(id===POISON)this.zones.push({id,s,x,y,next:this.t+POISON_INTERVAL,end:this.t+POISON_DURATION});
      if(id===9)damage(target,5);
      if(id===10)for(const u of victims)damage(u,3);
      if(id===11){target.shield=this.t+6;target.blocks=2}
      if(id===16){
        damage(target,target.hp,true);
        const before=p.mana;
        p.mana=Math.max(before,Math.min(this.cap(s),before+2));
        this.emit('mana',p.base,'マナ＋'+(Math.floor(p.mana)-Math.floor(before)));
      }
      if(id===17)target.muted=this.t+10;
      if(id===18){p.mana=Math.min(this.cap(s),p.mana+4);p.freeze=this.t+5}
      for(const m of moves){
        const u=m.u;
        if(id===13||id===14||id===GUST)this.emit('shift',{...u,x:m.x,y:m.y},'',u);
        u.x=m.x;u.y=m.y;u.crossing=!this.free(u.x,u.y,u);
        if(id===12||id===15){
          if(id===12){u.order=u.escort=u.windup=null;u.advance=u.id===MINION;u.guard=!u.advance;u.next=Math.max(this.t+1.5,u.bound||0)}
          const heal=Math.min(id===12?6:4,u.max-u.hp);
          if(heal){u.hp+=heal;this.emit('heal',u,'＋'+heal)}
        }
      }
      this.units=this.units.filter(u=>u.hp>0);
      this.checkResult();
      return '';
    }
    drawCards(p,count){
      let drawn=0;
      while(drawn<count){
        const slot=p.hand.indexOf(null);
        if(slot<0||slot>=HAND_LIMIT)break;
        if(!p.deck.length){p.exhausted=true;break}
        p.hand[slot]=p.deck.shift();
        drawn++;
      }
      return drawn;
    }
    healBy(u,n){
      if(!u||u.hp<=0||u.hp>=u.max||n<=0)return;
      const delta=Math.min(u.max-u.hp,n);
      u.hp+=delta;this.emit('heal',u,'＋'+delta);
    }
    drawUp(s,n){
      const p=this.players[s],drawn=this.drawCards(p,n);
      this.emit('draw',p.base,drawn?'手札＋'+drawn:'手札＋0');
    }
    discardTop(s,n){
      const p=this.players[s],discarded=p.deck.splice(0,n);
      p.grave.push(...discarded.map(id=>({id})));
      if(discarded.length)this.emit('spell',p.base,'山札 −'+discarded.length);
    }
    bindUnit(u,seconds){
      if(!u.hp)return;
      u.bound=Math.max(u.bound||0,this.t+seconds*RATE);u.windup=null;
      u.since=this.t;u.next=Math.max(u.next,u.bound);
      this.emit('spell',u,'拘束');
    }
    strengthen(u,attack,hp){
      u.growth+=attack;u.max+=hp;u.hp+=hp;
      this.emit('grow',u,'＋'+attack+' / ＋'+hp);
    }
    ward(u,seconds){
      // A small ward never replaces a stronger shield.
      if(u.shield<=this.t){u.shield=this.t+seconds*RATE;u.blocks=1;this.emit('block',u,'盾')}
    }
    crystalTargets(s,origin,kind){
      if(!['recon','reconAll','reconWard','sabotage'].includes(kind))return [];
      const targets=this.gems(1-s).filter(v=>kind==='sabotage'||!v.known);
      if(kind==='reconAll')return targets;
      // Ties go to the earlier crystal. Never use the hidden card or its stats.
      return targets.sort((a,b)=>distance(origin,a)-distance(origin,b)||a.key-b.key).slice(0,1);
    }
    pulse(u,kind){
      if(!kind)return;
      const s=u.s,p=this.players[s];
      const around=(r,ally=false,types=['unit'])=>this.units.filter(v=>v!==u&&v.hp>0&&
        (v.s===s)===ally&&types.includes(v.type)&&within(u,v,r));
      switch(kind){
        case 'ward': this.ward(u,12);break;
        case 'study': this.drawUp(s,1);break;
        case 'sow': this.discardTop(s,1);break;
        case 'archive': {
          const saved=p.grave.splice(0,3);
          p.deck.push(...saved.map(x=>x.id));
          if(saved.length)this.emit('spell',p.base,'山札＋'+saved.length);break;
        }
        case 'mill': this.discardTop(1-s,2);break;
        case 'home': this.healBy(p.base,2);break;
        case 'gold': {
          const old=p.mana;
          p.mana=Math.max(old,Math.min(old+2,this.cap(s)));
          this.emit('gold',p.base,'マナ＋'+(Math.floor(p.mana)-Math.floor(old)));break;
        }
        case 'mend': for(const v of around(2,true,['unit','gem']))this.healBy(v,2);break;
        case 'rally': for(const v of around(2,true))this.strengthen(v,0,1);break;
        case 'wave': for(const v of around(2,true))this.ward(v,10);break;
        case 'recon': case 'reconAll': case 'reconWard': case 'sabotage':
          for(const v of this.crystalTargets(s,u,kind)){
            if(kind==='sabotage')this.hurt(v,2,false,u);
            else this.reveal(v);
          }
          if(kind==='reconWard')this.ward(u,12);
          break;
        case 'spark': for(const v of around(1.5))this.hurt(v,2,false,u);break;
        case 'cold': for(const v of around(2))this.bindUnit(v,3);break;
        case 'break': for(const v of around(2,false,['gem']))this.hurt(v,3,false,u);break;
        case 'bolt': {
          const v=around(2.5).filter(v=>!v.hidden).sort((a,b)=>distance(u,a)-distance(u,b))[0];
          if(v)this.hurt(v,3,false,u);break;
        }
      }
    }
    expansionSpell(e,preview){
      const damage=(v,n,bypass=false)=>this.hurt(v,n,bypass,e);
      const {s,id,target:u}=e,c=cards[id],p=this.players[s];
      if(!c.radius&&!c.global&&!this.validTarget(s,id,u))return c.kind+'を選択してください';
      if(id===113&&p.base.hp>=p.base.max)return '本陣は全快です';
      if(id===115&&!this.units.some(v=>v.s===s&&v.hp>0&&[21,MINION].includes(v.id)))return '子スライムかミニオンが必要です';
      if(id===116&&!this.units.some(v=>v.s!==s&&v.hp>0&&flying(v)&&!v.hidden))return '飛行する敵がいません';
      if(preview)return '';
      const area=(r,center=e)=>this.units.filter(v=>v.hp>0&&v.type!=='base'&&within(v,center,r));
      const enemies=c.radius&&id!==92&&![107,108,109].includes(id);
      const nearby=c.radius?area(c.radius).filter(v=>id===92||(v.s!==s)===enemies):[];
      const units=nearby.filter(v=>v.type==='unit');
      this.emit('spell',u||(c.global?p.base:e),c.name,null,'',e);
      switch(id){
        case 82:damage(u,2);break;
        case 83:damage(u,4,true);break;
        case 84:case 95:{
          const group=area(1.5,u).filter(v=>v!==u&&v.type==='unit'&&v.s!==s);
          damage(u,3);for(const v of group)damage(v,id===84?2:3);break;
        }
        case 85:if(u.hp<=5)damage(u,u.hp,true);else damage(u,2);break;
        case 86:damage(u,2);this.bindUnit(u,3);break;
        case 87:this.healBy(p.base,damage(u,3)||0);break;
        case 88:damage(u,flying(u)?6:2);break;
        case 89:u.weakened=Math.min((u.weakened||0)+2,cards[u.id].atk+u.growth-1);break;
        case 90:
          u.shield=u.blocks=u.growth=0;u.max=cards[u.id].hp+(u.armor||0);u.hp=Math.min(u.hp,u.max);
          damage(u,1);break;
        case 91:for(const v of units)this.bindUnit(v,3);break;
        case 92:for(const v of units)damage(v,5);break;
        case 93:for(const v of units)damage(v,flying(v)?4:1);break;
        case 94:for(const v of nearby)if(!flying(v))damage(v,2);break;
        case 96:u.muted=Math.max(u.muted,this.t+8*RATE);damage(u,3);break;
        case 97:this.strengthen(u,0,5);break;
        case 98:this.healBy(u,3);this.ward(u,12);break;
        case 99:damage(u,u.hp,true);this.drawUp(s,2);break;
        case 100:this.strengthen(u,3,0);break;
        case 101:this.strengthen(u,0,6);break;
        case 102:case 103:
          if(!u.windup&&(u.bound>this.t||id===103))u.next=this.t;
          u.bound=0;
          if(id===102)u.weakened=0;else u.sleep=this.t;
          this.healBy(u,id===102?6:2);break;
        case 104:u.reach=true;this.strengthen(u,2,0);break;
        case 105:u.link=true;this.strengthen(u,0,2);break;
        case 106:this.strengthen(u,1,0);this.drawUp(s,1);break;
        case 107:for(const v of nearby)this.healBy(v,4);break;
        case 108:for(const v of units)this.ward(v,10);break;
        case 109:for(const v of units)this.strengthen(v,1,1);break;
        case 110:
          for(const v of nearby){
            if(v.type==='gem')this.reveal(v);
            else{v.hidden=false;damage(v,1)}
          }
          break;
        case 111:this.drawUp(s,2);break;
        case 112:this.discardTop(s,3);this.drawUp(s,2);break;
        case 113:this.healBy(p.base,4);break;
        case 114:this.discardTop(1-s,2);this.healBy(p.base,2);break;
        case 115:
          for(const v of this.units)if(v.hp>0&&v.s===s&&[21,MINION].includes(v.id))this.strengthen(v,1,2);
          break;
        case 116:
          for(const v of this.units.slice())if(v.s!==s&&v.hp>0&&flying(v)){damage(v,2);this.bindUnit(v,6)}
          break;
        case 117:{const n=Math.min(7,u.hp);damage(u,u.hp,true);this.healBy(p.base,n);break}
        case 120:{
          // The resolving spell is already in the grave; it must not recycle itself.
          const choices=p.grave.slice(0,-1).reverse().filter(x=>cards[x.id].spell&&!cards[x.id].permanent).slice(0,2);
          for(const x of choices){p.grave.splice(p.grave.indexOf(x),1);p.deck.push(x.id)}
          this.drawUp(s,1);break;
        }
      }
      this.units=this.units.filter(v=>v.hp>0);
      this.checkResult();return '';
    }
    attackPower(u){
      const monster=u.type==='unit'&&u.id!==MINION;
      const invasion=monster&&home(1-u.s,u.y)&&this.field(u.s,128)?2:0;
      const gear=(u.sword||0)+(u.hp*2<=u.max?4*(u.helms||0):0);
      return Math.max(1,cards[u.id].atk+u.growth-(u.weakened||0)+gear+invasion+(monster?2*this.world(125):0));
    }
    poisonTick(){
      if(!this.zones.length)return;
      // Resolve pulses in time order. A shield absorbs one pulse even under overlapping clouds.
      for(;;){
        const at=Math.min(...this.zones.map(z=>z.next));
        if(at>this.t+EPS)break;
        const due=this.zones.filter(z=>z.next<=at+EPS);
        for(const u of this.units.slice()){
          if(u.hp<=0||u.type!=='unit'||u.poisonUntil>at+EPS)continue;
          const zone=due.find(z=>within(u,z,cards[POISON].radius));
          if(!zone)continue;
          u.poisonUntil=at+POISON_INTERVAL;
          this.hurt(u,1,false,zone);
        }
        for(const z of due)z.next+=POISON_INTERVAL;
        this.zones=this.zones.filter(z=>z.next<=z.end+EPS);
      }
    }
    inRecovery(s,cell){
      return this.units.some(v=>v.s===s&&v.hp>0&&v.muted<=this.t+1e-8&&v.type!=='unit'&&
        within(v,cell,(v.type==='gem'?2:1)));
    }
    recover(){
      // Check each recipient once, regardless of the number of nearby sources.
      for(const u of this.units){
        if(u.type==='base'||u.hp<=0||u.hp>=u.max)continue;
        // A muted crystal cannot use a nearby source to bypass its own suppression.
        if(u.type==='gem' ? u.muted>this.t+1e-8 : u.id!==4&&!cards[u.id].regen&&!this.inRecovery(u.s,u))continue;
        this.healBy(u,u.type==='unit'&&home(u.s,u.y)&&this.field(u.s,124)?2:1);
      }
    }
    advanceArmy(s){
      if(this.result!==null)return 0;
      const army=this.troops(s);
      for(const u of army){
        u.advance=true;u.guard=false;u.order=u.escort=null;
      }
      return army.length;
    }
    toggleGuard(u){
      if(!u||u.id===MINION||u.type!=='unit'||u.hp<=0||this.result!==null)return;
      u.guard=!u.guard;u.advance=false;u.escort=null;
      if(u.order?.target)u.order=null;
    }
    queuedTarget(u){
      return u?.order?.previous?u.order.target:null;
    }
    cancelTarget(u){
      const previous=u?.order?.previous;
      if(!previous||this.result!==null)return false;
      Object.assign(u,previous);
      if(u.order?.target?.hp<=0)u.order=null;
      if(u.escort?.hp<=0)u.escort=null;
      return true;
    }
    releaseQueuedTarget(target){
      for(const u of this.units)if(this.queuedTarget(u)===target)this.cancelTarget(u);
    }
    command(u,x,y){
      if(!u||u.id===MINION||u.type!=='unit'||u.hp<=0||!inside(x,y)||this.result!==null)return '移動できません';
      const target=this.at(x,y);
      if(target?.s===1-u.s&&target.hidden)return '空き位置を指定してください';
      if(target?.s===1-u.s&&flying(target)&&!flying(u)&&!reaches(u))return '飛行には飛行か到達が必要です';
      // One replaceable order per unit. Never copy attack timers or the committed strike.
      if(this.paused&&target&&target.s!==u.s){
        const previous=u.order?.previous||{order:u.order,advance:u.advance,guard:u.guard,escort:u.escort};
        u.order={target,previous};
        u.advance=u.guard=false;u.escort=null;
        return '';
      }
      // A move changes the guard post. Attacking or escorting replaces that duty.
      if(target&&target!==u)u.guard=false;
      u.advance=false;u.escort=u.order=null;
      if(target===u&&distance(u,{x,y})<EPS)return '';
      if(target&&target!==u&&target.s===u.s){u.escort=target;return ''}
      u.order=target&&target.s!==u.s?{target}:{x,y};return '';
    }
    // A defender pins one opponent during its strike. Walking back remains legal.
    blocker(u){
      return this.units.find(v=>v.s!==u.s&&v.hp>0&&(v.windup===u||(v.id===2||cards[v.id]?.watch)&&v.next>this.t&&!(v.bound>this.t))&&
        cards[v.id].range===1&&within(v,u,1)&&(!flying(u)||reaches(v)));
    }
    reveal(u){
      if(u.type==='gem'&&!u.known){
        u.known=true; this.emit('reveal',u,cards[u.id].name);
      }
    }
    hurt(u,n,bypassShield=false,cause=null){
      if(u.hp<=0)return;
      const spell=cards[cause?.id]?.spell?cause:null;
      if(!bypassShield&&u.shield>this.t){
        if(--u.blocks<=0)u.shield=0;
        this.emit('block',u,'防御',null,'',spell);
        if(spell&&!(u.hidden&&u.s))this.log(u.s,this.publicName(u)+'が'+this.causeName(spell)+'を盾で防いだ','block');
        return;
      }
      if(!bypassShield&&u.type==='unit'&&n>1){
        const cover=this.aura(u,2);
        if(cover){this.reveal(cover);n--}
      }
      const dealt=Math.min(u.hp,n);
      u.hp=Math.max(0,u.hp-n);this.emit('hit',u,'−'+dealt,null,'',spell);
      if(!u.hp){if(!this.saveWithFeather(u))this.onDestroyed(u,cause)}
      else if(spell&&!(u.hidden&&u.s))this.log(u.s,this.causeName(spell)+'で'+this.publicName(u)+' −'+dealt,'damage');
      return dealt;
    }
    onDestroyed(u,cause=null){
      const spell=cards[cause?.id]?.spell?cause:null;
      this.releaseQueuedTarget(u);
      if(!(u.s&&u.hidden)){
        const name=this.publicName(u),by=cause?this.causeName(cause)+'で':'';
        const end=u.type==='unit'?'が倒れた':'が破壊された';
        this.log(u.s,u===cause?name+'が自爆した':by+name+end,'loss',spell?.id);
      }
      if(u.spring){this.players[u.s].grave.push({id:SPRING});u.spring=false}
      if(u.card!=null){this.players[u.s].grave.push({id:u.card});u.card=null}
      if(u.type==='unit')this.emit('defeat',u,'',null,'',spell);
      if(u.type==='gem'){
        this.emit('break',u,'晶石破壊');
      }
      // Snapshot the blast while the dying slime still wears its equipment.
      const blast=u.id===0?this.attackPower(u):0;
      this.returnGear(u,true);
      this.deathEffects(u);
      if(u.muted>this.t)return;
      const trigger=u.type==='gem'?cards[u.id]?.rune:cards[u.id]?.death;
      if(trigger){this.reveal(u);this.pulse(u,trigger)}
      if(u.id===19){
        this.reveal(u);
        const p=this.players[u.s],before=p.mana;
        p.mana=Math.max(before,Math.min(this.cap(u.s),before+2));
        this.emit('gold',u,'マナ＋'+(Math.floor(p.mana)-Math.floor(before)));
      }
      if(u.id===20){
        this.reveal(u);
        let count=Math.min(2,9-this.troops(u.s).length);
        for(const [dx,dy] of steps){
          if(count<=0)break;
          const x=u.x+dx,y=u.y+(u.s?-dy:dy);
          if(!this.free(x,y))continue;
          this.emit('spawn',this.add(u.s,'unit',21,x,y),'分裂');
          count--;
        }
      }
      if(u.id===0){
        this.reveal(u);this.emit('blast',u,'自爆');
        for(const v of this.units.slice())if(v.s!==u.s&&v.hp>0&&within(u,v,1))this.hurt(v,blast,false,u);
      }
    }
    // Straight steering first. Only search for waypoints when a body blocks the
    // segment. The search mesh never quantizes units, destinations or ranges.
    // Friendly bodies only constrain resting positions, never a walking segment.
    walls(u){
      return this.units.filter(v=>v.type==='base'||v.s!==u.s&&(!flying(u)||v.type!=='unit'||flying(v)||reaches(v)));
    }
    // Search outward from a contested destination, preferring the approach side.
    nearby(u,goal,walls){
      const start=Math.atan2(u.y-goal.y,u.x-goal.x);
      let triedDetour=false;
      for(let i=1;i<=40;i++){
        const radius=i*GAP/8;
        for(let j=0;j<24;j++){
          const angle=start+Math.ceil(j/2)*(j%2?1:-1)*Math.PI/12;
          const x=goal.x+radius*Math.cos(angle),y=goal.y+radius*Math.sin(angle);
          if(!this.free(x,y,u))continue;
          const p={x,y};
          if(clear(u,p,walls,u))return [p];
          if(!triedDetour){
            triedDetour=true;
            const route=this.path(u,p,0,walls);
            if(route)return route;
          }
        }
      }
      return null;
    }
    path(u,goal,range,walls=this.walls(u)){
      const finish=a=>toward(a,goal,Math.max(0,distance(a,goal)-range));
      if(within(u,goal,range))return [];
      const direct=finish(u);
      if(clear(u,direct,walls,u))return [direct];
      const scale=4,cols=(W-1)*scale+1,rows=(H-1)*scale+1;
      const best=new Float64Array(cols*rows).fill(Infinity);
      const open=[{x:u.x,y:u.y,cost:0,rank:0}];
      while(open.length){
        let idx=0;
        for(let i=1;i<open.length;i++)if(open[i].rank<open[idx].rank)idx=i;
        const a=open[idx];open[idx]=open.at(-1);open.pop();
        if(a.parent&&a.cost>best[a.key])continue;
        if(a.parent){
          const end=within(a,goal,range)?{x:a.x,y:a.y}:finish(a);
          if(clear(a,end,walls,u)){
            const route=[end];
            let p=a;
            while(p.parent){
              if(!clear(p.parent,route[0],walls,u))route.unshift({x:p.x,y:p.y});
              p=p.parent;
            }
            return route;
          }
        }
        const ix=Math.round(a.x*scale),iy=Math.round(a.y*scale);
        for(const [dx,dy] of steps){
          const x=ix+dx,y=iy+dy;
          if(x<0||x>=cols||y<0||y>=rows)continue;
          const key=y*cols+x,b={x:x/scale,y:y/scale};
          const cost=a.cost+distance(a,b);
          if(cost>=best[key]-EPS||!clear(a,b,walls,u))continue;
          best[key]=cost;
          open.push({...b,key,parent:a,cost,rank:cost+distance(b,goal)});
        }
      }
      return null;
    }
    leafTargets(u,range){
      return this.units.filter(v=>v!==u&&v.s===u.s&&v.type!=='base'&&v.hp>0&&v.hp<v.max&&within(u,v,range))
        .sort((a,b)=>a.hp*b.max-b.hp*a.max||distance(u,a)-distance(u,b)||a.key-b.key);
    }
    support(u){
      if(u.hp<=0||u.muted>this.t||u.bound>this.t)return;
      if(u.id===3||(u.type==='unit'&&cards[u.id]?.scout))for(const v of this.units){
        if(v.hp>0&&v.s!==u.s&&v.type==='gem'&&!v.known&&within(u,v,2)){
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
      if(u.windup)return u.windup.hp>0?{attack:u.windup}:{};
      const plan=this.intent(u);
      const passing=u.crossing&&!this.free(u.x,u.y,u);
      const foe=plan.attack||plan.target,range=this.range(u);
      // Approach a crowded target from the side, or wait outside the front line.
      if(foe&&within(u,foe,range+1)&&(!plan.attack||passing)){
        const angle=Math.atan2(u.y-foe.y,u.x-foe.x),walls=this.walls(u);
        for(let i=0;i<36;i++){
          const a=angle+Math.ceil(i/2)*(i%2?1:-1)*Math.PI/18;
          const p={x:foe.x+range*Math.cos(a),y:foe.y+range*Math.sin(a)};
          if(!this.free(p.x,p.y,u))continue;
          if(passing&&distance(p,u)<EPS)continue;
          const route=this.path(u,p,0,walls);
          if(route)return {route,target:foe};
        }
        if(!passing)return {blocked:true};
      }else if(!passing||plan.route?.length)return plan;
      const walls=this.walls(u);
      const route=this.nearby(u,u,walls);
      return route?{route,spacing:true}:{blocked:true};
    }
    intent(u){
      const c=cards[u.id],foes=this.units.filter(v=>v.s!==u.s&&v.hp>0&&!v.hidden&&
        (!flying(v)||flying(u)||reaches(u)));
      const move=u.order&&!u.order.target?u.order:null;
      if(u.id===4&&!move&&!u.escort&&!(u.order?.target?.hp>0)){
        // Hold position while tending a patient, even between casts.
        const allies=this.leafTargets(u,u.advance?Infinity:LEAF_RANGE);
        const near=allies.find(v=>within(u,v,LEAF_RANGE));
        if(near)return {patient:near};
        if(u.heal===this.t+LEAF_SECONDS)return {};
        for(const patient of allies){
          const route=this.path(u,patient,LEAF_RANGE);
          if(route)return {patient,route};
        }
      }
      const score=v=>distance(u,v)+(v.type==='unit'?0:.35)+(this.visible(v,u.s)===0&&this.range(u)===1?1:0);
      foes.sort((a,b)=>score(a)-score(b)||a.key-b.key);
      const close=foes.find(v=>within(u,v,this.range(u)));
      const block=this.blocker(u);
      if(block&&(!move||distance(move,block)<=distance(u,block)))return {attack:block};
      if(u.escort?.hp>0){
        if(close)return {attack:close};
        if(within(u,u.escort,1.2))return {escort:u.escort};
        const route=this.path(u,u.escort,1.12);
        return route?{route,escort:u.escort}:{blocked:true};
      }
      if(!move&&!u.order?.target&&!u.advance)return {attack:close};
      // A paused order outranks incidental enemies, but not a melee pin above.
      if(!move&&close&&!this.queuedTarget(u)&&!within(u,u.order?.target||close,this.range(u)))return {attack:close};
      if(!move&&u.advance&&close)return {attack:close};
      const goal=move||((u.order?.target?.hp>0)?u.order.target:foes[0]);
      if(!goal)return {};
      if(move&&distance(u,goal)<EPS)return {cancel:true};
      if(move&&!this.free(goal.x,goal.y,u)){
        const route=this.nearby(u,goal,this.walls(u));
        if(route)return {route,alternate:true};
        return {blocked:true};
      }
      if(!move&&within(u,goal,this.range(u)))return {attack:goal};
      const route=this.path(u,goal,move?0:this.range(u));
      if(!route){
        if(this.queuedTarget(u))return {blocked:true};
        if(close)return {attack:close};
        if(!move)for(const foe of foes){
          if(foe===goal)continue;
          const detour=this.path(u,foe,this.range(u));
          if(detour)return {route:detour,target:foe};
        }
        return {blocked:true};
      }
      return {route,target:move?null:goal};
    }
    // All ready units use a single pre-damage board. Commit strikes before resolving
    // any shield, death or explosion, including lethal counterattacks.
    resolve(actors,dt=.025){
      const ready=actors.filter(u=>u.hp>0&&u.type==='unit'&&u.next<=this.t+1e-8);
      const intents=ready.map(u=>({u,...this.plan(u)}));
      const strikes=[];
      for(const {u,attack} of intents){
        if(u.windup){
          u.windup=null;
          if(attack?.hp>0&&within(u,attack,this.range(u))&&(!flying(attack)||flying(u)||reaches(u))){
            this.emit('strike',attack,'',u);
            strikes.push({u,attack});
          }
          u.since=this.t;u.next=this.t+1.5;
        }else if(attack){
          if(this.queuedTarget(u)===attack)u.order={target:attack};
          u.hidden=false;u.windup=attack;u.since=this.t;u.next=this.t+(u.id===PRIEST||cards[u.id].first ? .25 : .5);
        }
      }
      for(const {u,attack} of strikes){
        if(u.id===0)this.hurt(u,u.hp,true,u);
        else{
          const old=attack.hp,power=this.attackPower(u);
          const dealt=this.hurt(attack,power,false,u)||0;
          if(dealt&&u.leech)this.healBy(u,dealt*u.leech);
          if(dealt&&dealt<old&&(u.id===SHADE||cards[u.id].lethal)&&attack.type==='unit')this.hurt(attack,attack.hp,true,u);
          if(dealt&&(u.id===PRIEST||cards[u.id].link||u.link)){
            const base=this.players[u.s].base;
            if(base.hp>0&&base.hp<base.max){
              const amount=Math.min(base.max-base.hp,dealt);base.hp+=amount;
              this.emit('heal',base,'＋'+amount);
            }
          }
          if(dealt&&(u.id===6||cards[u.id].pierce)&&!attack.hp&&power>old){
            const end={x:attack.x*2-u.x,y:attack.y*2-u.y};
            const behind=this.units.find(v=>v.s!==u.s&&v.hp>0&&within(v,end,.75));
            if(behind)this.hurt(behind,power-old,false,u);
          }
        }
      }
      for(const {u,route,cancel,blocked,target,patient,alternate} of intents){
        if(u.hp<=0)continue;
        if(cancel||blocked){if(cancel)u.order=null;if(blocked){u.since=this.t;u.next=this.t+.15}continue}
        if(this.t<u.sleep||!route||target?.hp===0||patient?.hp===0)continue;
        let remaining=Math.min(dt,Math.max(0,this.t-u.next))*this.speed(u)/MOVE_SECONDS;
        const wind=this.aura(u,1);
        if(wind){this.reveal(wind);remaining*=1.25}
        for(const point of route){
          if(remaining<=EPS)break;
          const next=toward(u,point,remaining);
          const block=this.blocker(u);
          if(block&&distance(next,block)<=distance(u,block)+EPS)break;
          if(!clear(u,next,this.walls(u),u))break;
          remaining-=distance(u,next);
          Object.assign(u,next);
          u.crossing=!this.free(u.x,u.y,u);
        }
        if(u.order&&!u.order.target&&distance(u,alternate?route.at(-1):u.order)<EPS&&this.free(u.x,u.y,u))u.order=null;
      }
      for(const u of actors)if(u.crossing&&this.free(u.x,u.y,u))u.crossing=false;
    }
    act(u){
      this.support(u);
      this.resolve([u]);
    }
    remainingDraws(){
      let n=0;
      for(let at=this.nextDraw;at<=MATCH_SECONDS;at=nextDrawAfter(at))n++;
      return n;
    }
    drawMargin(s){
      // Only count cards and visible effects. Never inspect the next card.
      let margin=this.players[s].deck.length-this.remainingDraws();
      for(const e of this.stack)if(e.s===s)margin-=EXTRA_DRAWS[e.id]||0;
      return margin;
    }
    tryMagic(s=1,budget=0){
      const margin=this.drawMargin(s);
      const p=this.players[s],allies=this.units.filter(u=>u.s===s&&u.type==='unit'&&u.hp>0),
        foes=this.units.filter(u=>u.s!==s&&!u.hidden&&u.type==='unit'&&u.hp>0),
        gems=this.gems(s),rivals=this.gems(1-s);
      const waiting=p.items.find(a=>!a.owner&&!a.muted);
      if(waiting&&p.mana-budget>=1&&allies.length){
        const wearer=this.bestWearer(s,waiting.id,allies);
        if(!this.reEquip(s,waiting,wearer))return true;
      }
      const depth=u=>s?u.y:H-1-u.y;
      const near=(a,b,r)=>b.some(u=>within(a,u,r));
      // Intercept flying threats first. Detonate a trap while the target is still nearby.
      foes.sort((a,b)=>Number(flying(b))-Number(flying(a))||depth(a)-depth(b));
      const trigger=p.hand.indexOf(16);
      const trap=gems.find(u=>[0,57,71,80].includes(u.id)&&u.muted<=this.t&&near(u,foes,u.id===0?1:1.5));
      if(trigger>=0&&trap&&!this.cast(s,trigger,trap.x,trap.y,null,trap))return true;
      // The relocation on top resolves first. The earlier activation stays
      // locked to the same crystal, even if it has moved in the meantime.
      const move=p.hand.indexOf(15),bomb=gems.find(v=>v.id===0&&v.muted<=this.t);
      if(this.level>0&&move>=0&&trigger>=0&&bomb&&!tactics.threat(this,s)){
        const base=this.players[1-s].base;
        const positions=steps.map(([dx,dy])=>({x:base.x+dx,y:base.y+dy}))
          .filter(v=>within(v,base,1)&&this.free(v.x,v.y))
          .sort((a,b)=>Number(near(b,foes,1))-Number(near(a,foes,1)));
        const dst=positions[0];
        if(dst&&!this.cast(s,trigger,bomb.x,bomb.y,null,bomb)){
          this.cast(s,move,dst.x,dst.y,bomb);return true;
        }
      }
      const slots=[...p.hand.keys()];
      if(this.level){
        const order=this.minds[s].profile.spells;
        const rank=id=>order.includes(id)?order.indexOf(id):order.length;
        slots.sort((a,b)=>rank(p.hand[a])-rank(p.hand[b]));
      }
      if(margin<0){
        // Prefer returning cards to the deck while the deficit can still be covered.
        const priority=i=>p.hand[i]===RECYCLE?2:p.hand[i]===120?1:0;
        slots.sort((a,b)=>priority(b)-priority(a));
      }
      for(const i of slots){
        const id=p.hand[i];
        if(id==null||!cards[id].spell||p.mana-budget<this.cost(s,id))continue;
        if(id>=121){if(this.useRelic(s,i,allies,foes))return true;continue}
        if(tactics.defer(this,s,id))continue;
        if(EXTRA_DRAWS[id]&&margin<EXTRA_DRAWS[id])continue;
        if(cards[id].limit){
          if(id===RECYCLE&&margin>=0)continue;
          const list=this.graveChoices(s,id).sort((a,b)=>cards[b.id].cost-cards[a.id].cost);
          if(id===RAISE&&list.length<2)continue;
          let count=Math.min(list.length,cards[id].limit);
          if(id===RAISE&&count>1)count=this.revivalPlan(s,count).places.length;
          if(count&&!this.cast(s,i,undefined,undefined,null,null,list.slice(0,count)))return true;
          continue;
        }
        let aim,source;
        switch(id){
          case 82:aim=foes.find(u=>u.hp<=2)||foes[0];break;
          case 83:aim=foes.find(u=>u.shield>this.t)||foes.find(u=>u.hp>=3);break;
          case 84:aim=foes.find(u=>foes.some(v=>v!==u&&within(u,v,1.5)))||foes.find(u=>u.hp<=3);break;
          case 85:aim=foes.find(u=>u.hp<=5&&u.hp>1);break;
          case 86:aim=foes.find(u=>near(u,allies,2)||depth(u)<=3);break;
          case 87:aim=foes.find(u=>u.hp>=3)||foes[0];break;
          case 88:aim=foes.find(flying)||foes.find(u=>u.hp<=2);break;
          case 89:aim=foes.find(u=>this.attackPower(u)>=2&&u.hp>=3);break;
          case 90:aim=foes.find(u=>u.shield>this.t||u.growth||u.max>cards[u.id].hp);break;
          case 91:aim=foes.find(u=>near(u,allies,1.5)||depth(u)<2);break;
          case 92:aim=foes.find(u=>!near(u,allies,1.1)&&(u.hp>=3||depth(u)<3));break;
          case 93:aim=foes.find(flying)||foes.find(u=>u.hp===1);break;
          case 94:aim=rivals.find(u=>near(u,foes,2))||foes.find(u=>!flying(u)&&u.hp<=2);break;
          case 95:case 96:aim=rivals.find(u=>near(u,foes,1.5))||rivals[0];break;
          case 97:case 98:aim=gems.find(u=>u.hp<u.max||near(u,foes,2.5));break;
          case 99:aim=p.hand.includes(null)&&gems.find(u=>u.hp<=2&&gems.length>1);break;
          case 100:case 101:case 104:case 105:case 106:
            aim=allies.filter(u=>u.hp>=2&&(id!==105||!u.link&&!cards[u.id].link&&u.id!==PRIEST))
              .sort((a,b)=>b.hp-a.hp)[0];break;
          case 102:aim=allies.find(u=>u.hp<=u.max-3||u.bound>this.t||u.weakened);break;
          case 103:aim=allies.find(u=>u.bound>this.t||u.next>this.t+.7&&!u.windup||u.hp<=u.max-2);break;
          case 107:aim=allies.concat(gems).find(u=>u.hp<=u.max-2);break;
          case 108:aim=allies.find(u=>u.shield<=this.t&&near(u,foes,2));break;
          case 109:aim=allies.find(u=>allies.some(v=>v!==u&&within(u,v,2)));break;
          case 110:aim=foes.find(u=>u.hp===1)||rivals.find(u=>!u.known);break;
          case 111:case 112:if(p.hand.includes(null))aim=p.base;break;
          case 113:if(p.base.hp<=26)aim=p.base;break;
          case 114:if(this.players[1-s].deck.length||p.base.hp<=28)aim=p.base;break;
          case 115:if(allies.some(u=>[MINION,21].includes(u.id)))aim=p.base;break;
          case 116:if(foes.some(flying))aim=p.base;break;
          case 117:if(p.base.hp<27)aim=allies.find(u=>u.hp<=4&&(cards[u.id].death||[19,20,21,MINION].includes(u.id)));break;
          case 120:
            // Restoring just one spell breaks even after the mandatory draw.
            if(p.grave.filter(entry=>cards[entry.id].spell&&!cards[entry.id].permanent).length>=(margin<0?2:1))aim=p.base;
            break;
          case COLLAPSE:
            if(foes.length>=allies.length+2&&foes.reduce((n,u)=>n+u.hp,0)>allies.reduce((n,u)=>n+u.hp,0)+4)aim=p.base;
            break;
          case BLACK: case RED:
            if(id===BLACK?p.mana>=this.cap(s):!p.hand.includes(null))break;
            aim=allies.find(u=>u.id===0&&near(u,foes,1))||
              allies.find(u=>!u.growth&&[19,20,MINION,21].includes(u.id));
            break;
          case GROW: aim=allies.filter(u=>u.id!==0||near(u,foes,2)).sort((a,b)=>b.hp-a.hp)[0];break;
          case POISON:
            aim=foes.find(u=>!near(u,allies,2)&&!near(u,this.zones,2)&&foes.filter(v=>within(u,v,2)).length>=2);
            break;
          case GUST: aim=foes.find(u=>depth(u)<4);break;
          case MILL: if(this.players[1-s].deck.length)aim=p.base;break;
          case SPRING: aim=gems.find(v=>!v.spring&&v.hp>1);break;
          case BIND: aim=foes.find(u=>depth(u)<5&&!(u.bound>this.t));break;
          case RESCUE: aim=allies.find(u=>u.card!=null&&u.hp<u.max/3);break;
          case BLINK:
            source=allies.find(u=>depth(u)>6&&u.hp<u.max/2);
            if(source)aim=[{x:2,y:p.base.y},{x:4,y:p.base.y}].find(v=>this.free(v.x,v.y));
            break;
          case 9: aim=foes.find(u=>u.hp<=5&&u.shield<=this.t);break;
          case 10: aim=foes.find(u=>foes.filter(v=>within(u,v,1.5)).length>=2);break;
          case 11: aim=allies.find(u=>u.shield<=this.t&&near(u,foes,2));break;
          case 12: aim=allies.find(u=>u.hp<=u.max/2&&depth(u)>2);break;
          case 13: aim=foes.find(u=>depth(u)<=2)||foes.filter(u=>depth(u)<5).at(2);break;
          case 14: aim=gems.find(u=>u.id===0&&near(u,foes,2.5)&&!near(u,foes,1));break;
          case 15:
            source=gems.find(u=>[0,57,59,71].includes(u.id)&&!near(u,foes,1));
            if(source)for(let row=0;row<H&&!aim;row++)for(let x=0;x<W;x++){
              const y=s?H-1-row:row;
              if(this.free(x,y)&&near({x,y},foes,1)){aim={x,y};break}
            }
            break;
          case 16: source=gems.find(u=>u.id===0&&u.muted<=this.t&&near(u,foes,1));aim=source;break;
          case 17: aim=rivals.find(u=>u.muted<=this.t&&near(u,allies,2));break;
          case 18: if(p.mana<2)aim=p.base;break;
        }
        if(aim&&!this.cast(s,i,aim.x,aim.y,source,aim.type&&this.validTarget(s,id,aim)?aim:null))return true;
      }
      return false;
    }
    cpu(s=1){
      const p=this.players[s];
      const army=this.troops(s);
      const foes=tactics.enemyUnits(this,s);
      tactics.direct(this,s,army,foes);
      if(tactics.combo(this,s,army,foes))return;
      const style=this.minds[s].profile.style;
      // With the whole missile in hand, prepare the crystal instead of
      // spending the last slime as an ordinary unit.
      if(this.level&&style==='bomb'&&!tactics.threat(this,s)&&[0,15,16].every(id=>p.hand.includes(id))&&
         !this.gems(s).some(v=>v.id===0)&&this.free(3,s?1:8)&&!this.place(s,p.hand.indexOf(0),true,3,s?1:8)){
        this.tryMagic(s);return;
      }
      const {keep,mana:budget}=tactics.reserve(this,s,foes,army);
      // During the opening, follow the first crystal with a unit before spending
      // its mana on an offensive spell or investing in another crystal.
      const count=this.gems(s).length;
      const deployFirst=!army.length&&count>0&&this.t<=CAP_STEP&&
        p.hand.some(id=>id!=null&&!cards[id].spell&&cards[id].cost<=p.mana);
      const defendNow=(!army.length&&foes.some(u=>within(p.base,u,4))||tactics.threat(this,s)&&!army.some(u=>within(p.base,u,3)))&&
        p.hand.some(id=>id!=null&&!cards[id].spell&&cards[id].cost<=p.mana);
      const cast=!deployFirst&&!defendNow&&this.tryMagic(s,budget);
      if(this.result!==null)return;
      const cap=this.cap(s);
      const available=p.hand.filter(id=>id!=null);
      if(!available.length)return;
      const preserve=this.drawMargin(s)<=0;
      if(!cast&&p.deck.length&&this.t>=p.swapAt){
        const unused=available.filter(id=>!keep.has(id)&&cards[id].spell&&!cards[id].response&&
          !(preserve&&(id===RECYCLE||id===120)));
        if(unused.length)this.exchange(s,p.hand.indexOf(unused[Math.floor(this.random()*unused.length)]));
        else if(!army.length){
          // Choose only from our hand. The next draw is private until the exchange.
          const spare=available.find(id=>!keep.has(id)&&cards[id].response)??available.find(id=>!keep.has(id)&&cards[id].cost>cap);
          if(spare!=null)this.exchange(s,p.hand.indexOf(spare));
        }
      }
      const monsters=p.hand.filter(id=>id!=null&&!cards[id].spell);
      // With no troops, keep the cheapest monster available to summon.
      const spare=monsters.filter(id=>!keep.has(id));
      if(!army.length&&monsters.length){
        const cheapest=monsters.reduce((a,b)=>cards[a].cost<=cards[b].cost?a:b);
        if(spare.includes(cheapest))spare.splice(spare.indexOf(cheapest),1);
      }
      const fast=this.level&&style==='rush'&&monsters.some(id=>cards[id].haste&&cards[id].cost<=p.mana-budget);
      const sortie=this.level&&style==='bomb'&&monsters.includes(1)&&p.mana>=2&&!army.length&&
        !(spare.includes(0)&&p.hand.includes(15)&&p.hand.includes(16));
      const gem=!deployFirst&&!defendNow&&!sortie&&spare.length>0&&count<GEM_LIMIT&&this.t>=p.ready&&
        !(fast&&!army.length&&monsters.length>1&&monsters.every(id=>cards[id].haste))&&
        (count<(style==='ramp'&&this.level?3:2)||monsters.every(id=>cards[id].cost>cap)||monsters.length>=3);
      if(this.level>=2){
        // Use only revealed identities. Ranged units can safely prioritize a known trap.
        for(const u of this.units.filter(v=>v.s===s&&v.type==='unit'&&!v.order&&!v.guard)){
          const trap=this.units.find(v=>v.s!==s&&v.type==='gem'&&this.visible(v,s)===0&&within(u,v,3));
          if(trap&&this.range(u)>=2)this.command(u,trap.x,trap.y);
        }
      }
      let options=(gem?spare:monsters).map(id=>cards[id]).filter(c=>gem||c.cost<=p.mana-budget);
      if(preserve){
        const safe=options.filter(c=>gem?!['study','sow'].includes(c.rune):
          !['study','sow'].includes(c.enter)&&c.death!=='study');
        // Still defend with the only available unit, unless summoning it loses immediately.
        options=safe.length?safe:options.filter(c=>gem||c.enter!=='study'||p.deck.length>0);
      }
      if(!options.length)return;
      const enemyGems=this.gems(1-s),unseen=enemyGems.filter(v=>!v.known).length;
      const wantsScout=unseen&&!army.some(u=>u.id===3||cards[u.id].scout);
      const airThreat=this.units.some(u=>u.s!==s&&!u.hidden&&flying(u))&&
        !army.some(u=>flying(u)||reaches(u));
      const rating=c=>{
        const intercept=airThreat&&(c.id===2||c.id===3||c.id===5||c.reach||c.air);
        let bonus=tactics.score(this,s,c,gem);
        // Keep an immediate answer in hand when there is something to scout or hit.
        if(unseen&&['recon','reconAll','reconWard'].includes(c.enter)){
          const value=c.enter==='reconAll'&&unseen>1?5:2;
          bonus+=gem?-value:value;
        }
        if(enemyGems.length&&c.enter==='sabotage')bonus+=gem?-3:3;
        if(gem)return bonus+c.hp+(this.level&&c.id===0?(p.hand.includes(15)&&p.hand.includes(16)?16:7):0)+(this.level&&c.id===20&&p.hand.includes(115)?12:0)-(intercept?12:0);
        return bonus+c.cost+(wantsScout&&c.id===3?4:0)+(intercept?8:0);
      };
      options.sort((a,b)=>rating(b)-rating(a));
      const choice=options[this.random()<.72?0:Math.floor(this.random()*options.length)];
      const start=Math.floor(this.random()*W);
      // Use the near half of neutral territory first. Keep defenders at home during a raid.
      const forward=canSummonNeutral(choice,gem)&&!defendNow&&
        !this.units.some(v=>v.s!==s&&v.type==='unit'&&v.hp>0&&!v.hidden&&home(s,v.y));
      const rows=gem?[1,0,2]:forward?[4,3,5,6,2,1,0]:[2,1,0];
      for(const row of rows)for(let n=0;n<W;n++){
        const x=(n+start)%W,y=s?row:H-1-row;
        if(this.free(x,y)){
          const error=this.place(s,p.hand.indexOf(choice.id),gem,x,y);
          if(!error&&!gem&&this.level&&choice.haste&&(style==='rush'||style==='bomb')&&forward)this.at(x,y).advance=true;
          return;
        }
      }
    }
    respond(s){
      if(this.minds[s].pending)tactics.follow(this,s);
      const top=this.stack.at(-1),cpu=this.players[s];
      if(top?.s===1-s&&this.t-top.at>=.4&&!top.seen){
        top.seen=true;
        if(top.id===TAX&&cpu.mana>=2)this.payTax(s);
        else if(this.level===3)tactics.disrupt(this,s,top);
        else{
          const slot=cpu.hand.findIndex(id=>cards[id]?.response&&this.cost(s,id)<=cpu.mana);
          if(slot>=0&&cards[top.id].cost>=2)this.cast(s,slot);
          else if(top.target?.s===s&&top.id===9&&cpu.hand.includes(11))this.cast(s,cpu.hand.indexOf(11),top.target.x,top.target.y,null,top.target);
        }
      }
    }
    advanceReal(dt){
      this.tick(dt*RATE);
    }
    tick(dt){
      if(this.paused||this.result!==null)return;
      this.beforeStart=false;
      const start=this.t;
      this.t=Math.round((this.t+dt)*3e9)/3e9;
      // Skipped draws expire even when both hands are full. Never shift a held card.
      while(this.nextDraw<=MATCH_SECONDS&&this.nextDraw<=this.t+1e-8){
        for(const p of this.players)this.drawCards(p,1);
        this.nextDraw=nextDrawAfter(this.nextDraw);
        if(this.players.some(p=>p.exhausted)){this.checkResult();return}
      }
      this.regenerate(0,start);
      this.regenerate(1,start);
      this.expireSeals();
      this.produce(start);
      this.units=this.units.filter(u=>u.hp>0);
      if(Number.isFinite(this.aiAt))this.respond(1);
      this.settle();
      if(this.result!==null)return;
      if(this.t+1e-8>=this.aiAt){this.cpu();this.aiAt=this.t+levels[this.level].interval}
      if(this.result!==null)return;
      const actors=this.units.filter(u=>u.hp>0&&u.type!=='base').sort((a,b)=>a.key-b.key);
      for(const u of actors)this.support(u);
      this.resolve(actors,dt);
      this.poisonTick();
      for(const u of actors){
        if(u.order?.target?.hp===0)u.order=null;
        if(u.escort?.hp===0)u.escort=null;
      }
      if(this.t+1e-8>=this.nextPulse){
        this.nextPulse+=RECOVERY_SECONDS;
        this.recover();
      }
      this.units=this.units.filter(u=>u.hp>0);
      this.checkResult();
    }
    checkResult(){
      if(this.result!==null)return;
      const [me,enemy]=this.players.map(p=>p.exhausted);
      if(me||enemy){
        this.result=me&&enemy?2:me?1:0;
        this.reason=(me&&enemy?'両軍':me?'自軍':'敵軍')+'の山札切れ';
        this.paused=true;
        return;
      }
      const [a,b]=this.players.map(p=>p.base.hp);
      this.reason=!a||!b?'本陣陥落':this.t>=MATCH_SECONDS?'時間切れ':'';
      if(!a||!b||this.t>=MATCH_SECONDS){this.result=a===b?2:a>b?0:1;this.paused=true}
    }
  }
  Object.assign(Game.prototype,relics.rules);
  return {Game,cards,spells,isRevival,flying,levels,W,H,HOME_ROWS,home,canSummonNeutral,zoneError,pool,presets,validDeck,MATCH_SECONDS,secondsLeft,LEAF_RANGE,GAP,HAND_LIMIT,GEM_LIMIT,MINION,MINION_LIMIT,PRODUCTION,GROW,POISON,GUST,COLLAPSE,BLACK,RED,COUNTER,TAX,BLINK,RESCUE,BIND,SHADE,PRIEST,REVIVE,RECLAIM,EXILE,RECYCLE,RAISE,MILL,SPRING};
})();
if(typeof module!=='undefined')module.exports=Battle;
