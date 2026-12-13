'use strict';
const Battle = (() => {
  // name, attack, health, speed, mana, base attack range, rules
  const cards = [
    ['爆裂スライム',5,1,3,2,1,'接敵で自爆。破壊時も周囲8マスの敵に5ダメージ'],
    ['氷狼',3,3,5,2,1,'高速で目標を追う近接型'],
    ['岩の守護者',2,12,1,4,1,'耐久12の前衛。晶石の壁にも最適'],
    ['偵察フクロウ',1,2,5,2,2,'2マス以内の敵晶石を見破る。射程2'],
    ['若葉の精',1,2,3,1,1,'4秒ごとに周囲の傷ついた味方1体を2回復（本陣以外）'],
    ['赤竜',4,8,3,5,2,'射程2の遠距離攻撃'],
    ['溶岩の巨人',5,15,2,6,1,'攻撃5・耐久15の大型前衛']
  ].map(([name,atk,hp,speed,cost,range,info],id)=>({id,name,atk,hp,speed,cost,range,info}));
  const W=7,H=10;
  const distance=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
  const inside=(x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<W&&y>=0&&y<H;
  const home=(side,y)=>side?y<3:y>=H-3;
  const steps=[[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[1,-1],[-1,1],[1,1]];
  class Game {
    constructor(open=true,level=1,seed=1){
      this.seed=seed; this.level=level; this.t=0; this.paused=true; this.result=null;
      this.units=[]; this.serial=0; this.events=[]; this.aiAt=[5,3,1.5][level];
      this.nextPulse=2;
      this.players=[0,1].map(side=>({
        mana:open?4:3,ready:0,hand:[0,1,2,3,4],deck:[5,6],
        base:this.add(side,'base',8,3,side?0:9)
      }));
      if(open) for(const s of [0,1]){
        const row=s?1:8;
        const ids=s?[4,2,0]:[2,0,4];
        if(s)for(let i=2;i>0;i--){
          const j=Math.floor(this.random()*(i+1));
          [ids[i],ids[j]]=[ids[j],ids[i]];
        }
        ids.forEach((id,i)=>this.add(s,'gem',id,1+i*2,row));
        this.add(s,'unit',1,s?1:2,s?3:6);
        this.add(s,'unit',2,s?3:5,s?3:6);
      }
    }
    random(){
      this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;
      return this.seed/4294967296;
    }
    add(s,type,id,x,y){
      const hp=type==='base'?90:cards[id].hp;
      const u={key:++this.serial,s,type,id,x,y,hp,max:hp,known:type!=='gem',next:this.t+.45,
        heal:this.t+4,order:null,guard:false};
      this.units.push(u); return u;
    }
    at(x,y){return this.units.find(u=>u.x===x&&u.y===y&&u.hp>0)}
    cap(s){return 3+this.units.filter(u=>u.s===s&&u.type==='gem'&&u.hp>0).length}
    visible(u,s){return u.s===s||u.known?u.id:null}
    emit(type,u,value='',from=null){
      this.events.push({type,x:u.x,y:u.y,value,from:from&&{x:from.x,y:from.y}});
      if(this.events.length>32)this.events.shift();
    }
    place(s,i,gem,x,y){
      const p=this.players[s],id=p.hand[i],c=cards[id];
      if(this.result!==null)return '対戦は終了しました';
      if(!c)return 'カードを選んでください';
      if(!inside(x,y)||!home(s,y))return '自陣の3列に配置できます';
      if(this.at(x,y))return '空いているマスを選択';
      if(gem&&this.cap(s)>=10)return 'マナ上限は最大10です';
      if(gem&&p.ready>this.t)return '晶石化まであと'+Math.ceil(p.ready-this.t)+'秒';
      if(!gem&&Math.floor(p.mana+1e-8)<c.cost)return this.cap(s)<c.cost?'先に晶石化で上限を増やしてください':'マナが'+(c.cost-Math.floor(p.mana))+'不足しています';
      if(!gem&&this.units.filter(u=>u.s===s&&u.type==='unit').length>=9)return '召喚は同時に9体まで';
      const u=this.add(s,gem?'gem':'unit',id,x,y);
      if(gem)p.ready=this.t+8;else p.mana=Math.max(0,p.mana-c.cost);
      p.hand[i]=p.deck.shift();p.deck.push(id);
      this.emit('spawn',u,gem?'上限＋1':'召喚'); return '';
    }
    inRecovery(s,cell){
      return this.units.some(v=>v.s===s&&v.hp>0&&v.type!=='unit'&&
        distance(v,cell)<=(v.type==='gem'?2:1));
    }
    recover(){
      // Check each recipient once, regardless of the number of nearby sources.
      for(const u of this.units){
        if(u.type!=='unit'||u.hp<=0||u.hp>=u.max||!this.inRecovery(u.s,u))continue;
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
    hurt(u,n){
      if(u.hp<=0)return;
      u.hp=Math.max(0,u.hp-n); this.emit('hit',u,'−'+n);
      if(u.hp)return;
      if(u.type==='gem'){
        const p=this.players[u.s];p.mana=Math.min(p.mana,this.cap(u.s));this.emit('break',u,'上限−1');
      }
      if(u.id===0){
        this.reveal(u);this.emit('blast',u,'自爆');
        for(const v of this.units)if(v.s!==u.s&&v.hp>0&&distance(u,v)<=1)this.hurt(v,cards[u.id].atk);
      }
    }
    // Breadth-first path to a free destination or to attack range. No diagonal corner cutting.
    path(u,goal,range){
      const cells=new Set(this.units.filter(v=>v.hp>0).map(v=>v.y*W+v.x));
      const queue=[u],seen=new Set([u.y*W+u.x]);
      for(let j=0;j<queue.length;j++){
        const a=queue[j];
        for(const [dx,dy] of steps){
          const x=a.x+dx,y=a.y+dy,k=y*W+x;
          if(!inside(x,y)||seen.has(k)||cells.has(k))continue;
          if(dx&&dy&&(cells.has(a.y*W+x)||cells.has(y*W+a.x)))continue;
          seen.add(k);
          const b={x,y,first:j?a.first:{x,y}};
          if(distance(b,goal)<=range)return b.first;
          queue.push(b);
        }
      }
      return null;
    }
    act(u){
      const c=cards[u.id], foes=this.units.filter(v=>v.s!==u.s&&v.hp>0);
      if(u.id===3)for(const v of foes)if(distance(u,v)<=2)this.reveal(v);
      if(u.id===4&&this.t>=u.heal){
        u.heal=this.t+4;
        const a=this.units.find(v=>v!==u&&v.s===u.s&&v.type!=='base'&&v.hp>0&&v.hp<v.max&&distance(u,v)<=1);
        if(a){this.reveal(u);const n=Math.min(2,a.max-a.hp);a.hp+=n;this.emit('heal',a,'＋'+n,u)}
      }
      if(u.type!=='unit'||u.next>this.t)return;
      if(u.order?.target?.hp===0)u.order=null;
      const move=u.order&&!u.order.target;
      const score=v=>distance(u,v)+(v.type==='unit'?0:.35)+(this.visible(v,u.s)===0&&c.range===1?1:0);
      foes.sort((a,b)=>score(a)-score(b));
      const goal=u.order?.target||u.order||foes[0];
      if(!goal)return;
      if(move&&(!distance(u,goal)||this.at(goal.x,goal.y))){u.order=null;return}
      const attack=v=>{
        this.emit('strike',v,'',u);
        if(u.id===0)this.hurt(u,u.hp);else this.hurt(v,c.atk);
        u.next=this.t+1.2;
      };
      if(u.guard&&!move){
        const close=foes.find(v=>distance(u,v)<=c.range);
        if(close)attack(close);
        return;
      }
      if(!move&&distance(u,goal)<=c.range){attack(goal);return}
      const next=this.path(u,goal,move?0:c.range);
      if(next){
        u.prev={x:u.x,y:u.y,t:this.t};Object.assign(u,next);
        u.next=this.t+2.1/c.speed;
        if(move&&!distance(u,goal))u.order=null;
      }else{
        const obstacle=foes.find(v=>distance(u,v)<=c.range);
        if(obstacle)attack(obstacle);
        else {u.next=this.t+.25;u.order=null}
      }
    }
    cpu(){
      const p=this.players[1],cap=this.cap(1);
      const gem=(cap<6||p.hand.every(id=>cards[id].cost>cap))&&this.t>=p.ready;
      if(this.level===2){
        // Use only revealed identities. Ranged units can safely prioritize a known trap.
        for(const u of this.units.filter(v=>v.s===1&&v.type==='unit'&&!v.order&&!v.guard)){
          const trap=this.units.find(v=>!v.s&&v.type==='gem'&&this.visible(v,1)===0&&distance(u,v)<=3);
          if(trap&&cards[u.id].range===2)this.command(u,trap.x,trap.y);
        }
      }
      const options=p.hand.map(id=>cards[id]).filter(c=>gem||c.cost<=p.mana);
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
    tick(dt){
      if(this.paused||this.result!==null)return;
      this.t+=dt;
      this.players.forEach((p,s)=>p.mana=Math.min(this.cap(s),Math.round((p.mana+dt/2)*1e6)/1e6));
      if(this.t>=this.aiAt){this.cpu();this.aiAt=this.t+[7,4.5,2.6][this.level]}
      for(const u of this.units)if(u.hp>0&&u.type!=='base')this.act(u);
      if(this.t+1e-8>=this.nextPulse){
        this.nextPulse+=2;
        this.recover();
      }
      this.units=this.units.filter(u=>u.hp>0);
      const [a,b]=this.players.map(p=>p.base.hp);
      if(!a||!b||this.t>=180){this.result=a===b?2:a>b?0:1;this.paused=true}
    }
  }
  return {Game,cards,W,H,home};
})();
if(typeof module!=='undefined')module.exports=Battle;
