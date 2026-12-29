'use strict';
// Castable cards use the shared stack. Only ordinary spells go straight to the grave.
const CrystalRelics=({cards,RATE,home,within,MINION})=>{
  const definitions=[
    [121,'死者の行軍',4,'墓地から復活した味方に攻撃＋1、耐久＋1を永続付与。'],
    [122,'血の契約',3,'味方モンスターの死亡時にマナ＋1。6秒に1回まで。'],
    [123,'魔力の奔流',4,'自軍の通常魔法の詠唱を4秒から3秒に短縮。'],
    [124,'聖域',3,'自陣内の味方ユニットの自然回復量＋1。回復源が必要。'],
    [125,'戦場の狂気',3,'両軍の全モンスターの攻撃＋2。'],
    [126,'重力結界',3,'両軍の飛行ユニットが飛行を失う。'],
    [127,'沈黙の世界',5,'両軍の魔法コスト＋1。装備とエンチャントは対象外。'],
    [128,'侵略の号令',3,'敵陣にいる味方モンスターの攻撃＋2。'],
    [129,'死の連鎖',4,'両軍のモンスターが死亡するたび、半径1の他の全ユニットに1ダメージ。'],
    [130,'豊穣の時代',2,'両軍のマナ自然回復速度＋30％。'],
    [131,'解呪',2,'エンチャントかアーティファクトを1個破壊。'],
    [132,'浄化の嵐',5,'両軍のエンチャントをすべて破壊。'],
    [133,'吸血の剣',3,'通常攻撃で与えた実ダメージ分、装備者自身の耐久を回復。'],
    [134,'風の靴',2,'装備者の移動速度＋40％。複数の靴・鎧は乗算。'],
    [135,'巨人の鎧',3,'装備時に耐久と最大耐久＋8。移動速度−25％。'],
    [136,'狙撃の弓',3,'装備者の射程＋1。到達を付与し、飛行を迎撃。'],
    [137,'狂戦士の兜',2,'装備者の現在耐久が最大耐久の半分以下なら攻撃＋4。'],
    [138,'不死鳥の羽',4,'死亡時にこの羽を1枚消費し、その場で耐久半分に復活。ほかの装備は保持。'],
    [139,'魔封じの盾',3,'装備後、最初に受ける敵の単体魔法を1回無効化。範囲・全体魔法は防げない。'],
    [140,'継承の剣',2,'攻撃＋1。装備者が死亡するたび、この剣の攻撃補正＋1。最大＋4。'],
    [141,'粉砕',1,'装備中または本陣に保管中のアーティファクトを1個破壊。'],
    [142,'封印',1,'エンチャントまたはアーティファクト1個の効果を20秒間停止。'],
  ];
  const catalog=definitions.map(([id,name,cost,info])=>{
    const enchant=id<=130,gear=id>=133&&id<=140,select=[131,141,142].includes(id);
    const family=enchant?'エンチャント':gear?'アーティファクト':'魔法';
    return {id,name,cost,info,spell:true,seconds:4,family,enchant,gear,permanent:enchant||gear,
      select,kind:enchant?'戦場':gear?'味方装備':select?'効果選択':'全体解除',global:!gear,target:gear?'ally':null};
  });
  const presets=[
    {name:'戦場の盟約',tip:'血の契約でマナを得て、死者の行軍と死霊術で部隊を再建。不要な効果は解呪。',
      ids:[1,1,2,2,3,4,5,5,19,19,20,20,43,43,44,44,46,46,62,62,72,72,81,81,121,122,123,124,125,126,127,128,129,130,131,141,34,38,38,119]},
    {name:'継承の武具',tip:'衛兵に弓や鎧を重ねて前線へ。倒れたら本陣の武具を次の味方に引き継ぐ。',
      ids:[1,1,2,2,3,4,19,19,20,20,43,43,44,44,46,46,51,51,62,62,133,133,134,134,135,135,136,136,137,138,139,140,140,132,142,131,11,11,103,103]},
  ];
  const rules={
    field(s,id){
      return this.players[s].enchantments.find(a=>a.id===id&&a.muted<=this.t);
    },
    world(id){
      return Number(!!this.field(0,id))+Number(!!this.field(1,id));
    },
    cost(s,id){
      const c=cards[id];
      return c.cost+(c.spell&&!c.permanent?this.world(127):0);
    },
    castSeconds(s,id){
      const c=cards[id];
      return !c.permanent&&c.seconds===4&&this.field(s,123)?3:c.seconds;
    },
    refreshGravity(){
      this.gravity=this.world(126)>0;
      for(const u of this.units)u.grounded=this.gravity;
    },
    expireSeals(){
      if(!(this.sealAt<=this.t))return;
      this.sealAt=Infinity;
      for(const p of this.players)for(const a of [...p.enchantments,...p.items]){
        if(!a.muted)continue;
        if(a.muted>this.t){this.sealAt=Math.min(this.sealAt,a.muted);continue}
        a.muted=0;
        if(a.id===126)this.refreshGravity();
        if(a.owner)this.syncGear(a.owner);
        this.log(a.s,cards[a.id].name+'の封印が解けた','field');
      }
    },
    effects(s){
      return [...this.players[s].enchantments,...this.players[s].items];
    },
    // A specific copy stays targeted, even if another identical copy enters play.
    removable(s,id){
      return [1-s,s].flatMap(side=>this.effects(side)).filter(a=>
        (!a.owner?.hidden||a.s===s)&&(id!==141||cards[a.id].gear)&&(id!==142||!a.muted));
    },
    discardEffect(a){
      const p=this.players[a.s],pile=cards[a.id].gear?p.items:p.enchantments;
      const i=pile.indexOf(a);
      if(i<0)return;
      pile.splice(i,1);p.grave.push({id:a.id});
      if(a.owner)this.detach(a);
      if(a.id===126)this.refreshGravity();
    },
    relicSpell(e,preview){
      const {s,id,relic:a}=e,p=this.players[s],c=cards[id];
      if(c.enchant){
        const held=p.enchantments.concat(preview?this.stack.filter(x=>x.s===s&&cards[x.id].enchant):[]);
        if(held.some(x=>x.id===id))return '同名のエンチャントは1枚まで';
        if(held.length>=2)return 'エンチャントは2枚まで。解除して空けてください';
        if(preview)return '';
        p.enchantments.push({id,s,muted:0,ready:0});
        if(id===126)this.refreshGravity();
      }else if(c.gear){
        return this.equipCast(e,preview);
      }else if(id===132){
        const all=this.players.flatMap(side=>side.enchantments);
        if(!all.length)return 'エンチャントがありません';
        if(preview)return '';
        for(const effect of all)this.discardEffect(effect);
        this.log(s,'浄化の嵐で両軍の'+all.length+'枚を解除','field');
      }else{
        if(!this.removable(s,id).includes(a))return '対象の効果がありません';
        if(preview)return '';
        if(id===142){
          a.muted=this.t+20*RATE;
          this.sealAt=Math.min(this.sealAt??Infinity,a.muted);
          if(a.id===126)this.refreshGravity();
          if(a.owner)this.syncGear(a.owner);
        }else this.discardEffect(a);
        this.log(s,c.name+'で'+(a.s===s?'自軍':'敵軍')+'の'+cards[a.id].name+(id===142?'を20秒封印':'を破壊'),'field');
      }
      this.emit('spell',p.base,c.name,null,'',e);
      return '';
    },
    // Items belong to the army, not the unit card. A unit only stores derived stats.
    syncGear(u,grant=false){
      const old=u.armor||0;
      u.gearCount=u.armor=u.bows=u.leech=u.helms=u.sword=0;
      u.stride=1;
      for(const a of this.players[u.s].items){
        if(a.owner!==u)continue;
        u.gearCount++;
        if(a.muted)continue;
        switch(a.id){
          case 133:u.leech++;break;
          case 134:u.stride*=1.4;break;
          case 135:u.armor+=8;u.stride*=.75;break;
          case 136:u.bows++;break;
          case 137:u.helms++;break;
          case 140:u.sword+=a.power;break;
        }
      }
      u.max+=u.armor-old;
      // Waking from a seal must not become a repeatable healing source.
      if(grant)u.hp+=Math.max(0,u.armor-old);
      u.hp=Math.min(u.hp,u.max);
    },
    range(u){return cards[u.id].range+(u.bows||0)},
    speed(u){return cards[u.id].speed*(u.stride??1)},
    attach(a,u){
      a.owner=u;a.spent=false;
      this.syncGear(u,true);
      this.emit('spell',u,cards[a.id].name,null,'',a);
    },
    equipCast(e,preview){
      const {id,s,target}=e;
      if(!this.units.includes(target)||!this.validTarget(s,id,target)){
        return preview?'装備する味方ユニットが必要です':'詠唱中に装備先の味方がいなくなりました';
      }
      if(preview)return '';
      const a={id,s,owner:null,power:1,muted:0};
      this.players[s].items.push(a);this.attach(a,target);
      return '';
    },
    reEquip(s,a,u){
      const p=this.players[s];
      if(this.result!==null)return '対戦は終了しました';
      if(!p.items.includes(a)||a.owner)return '本陣に保管されていません';
      if(a.muted)return '封印が解けてから再装備できます';
      if(!this.units.includes(u)||!this.validTarget(s,a.id,u))return '装備する味方を選び直してください';
      if(p.mana<1)return '再装備にはマナが1必要です';
      p.mana-=1;this.attach(a,u);
      this.log(s,cards[a.id].name+'を'+this.publicName(u)+'に再装備','field');
      return '';
    },
    detach(a){
      const u=a.owner;
      a.owner=null;
      if(u)this.syncGear(u);
    },
    returnGear(u,death){
      if(!u.gearCount)return;
      const items=this.players[u.s].items.filter(a=>a.owner===u);
      for(const a of items){
        if(death&&a.id===140&&!a.muted)a.power=Math.min(4,a.power+1);
        a.owner=null;
      }
      this.syncGear(u);
      if(!u.s||!u.hidden)this.log(u.s,'装備'+items.length+'個が本陣に戻った','field');
    },
    saveWithFeather(u){
      if(!u.gearCount)return false;
      const feather=this.players[u.s].items.find(a=>a.id===138&&a.owner===u&&!a.muted);
      if(!feather)return false;
      this.discardEffect(feather);
      u.hp=Math.ceil(u.max/2);
      this.emit('heal',u,'不死鳥の羽');
      if(!u.s||!u.hidden)this.log(u.s,this.publicName(u)+'が不死鳥の羽で復活','field');
      return true;
    },
    blockSpell(e){
      const u=e.target;
      if(!u?.gearCount||u.s===e.s||u.hp<=0)return false;
      const shield=this.players[u.s].items.find(a=>a.id===139&&a.owner===u&&!a.muted&&!a.spent);
      if(!shield)return false;
      shield.spent=true;
      this.log(u.s,'魔封じの盾で'+cards[e.id].name+'を無効化','block');
      this.emit('block',u,'魔封じの盾',null,'',e);
      return true;
    },
    bestWearer(s,id,allies){
      const score=u=>u.hp+(u.id===MINION||u.id===0?-20:0)+(id===136&&this.range(u)===1?3:0)+this.attackPower(u);
      return allies.filter(u=>u.hp>0).sort((a,b)=>score(b)-score(a))[0];
    },
    deathEffects(u){
      if(u.type!=='unit'||u.id===MINION)return;
      const pact=this.field(u.s,122),p=this.players[u.s];
      if(pact&&pact.ready<=this.t&&p.mana<this.cap(u.s)){
        pact.ready=this.t+6*RATE;
        p.mana=Math.min(this.cap(u.s),p.mana+1);
        this.emit('mana',p.base,'血の契約 ＋1');
      }
      for(const s of [0,1]){
        const chain=this.field(s,129);
        if(!chain)continue;
        this.emit('spell',u,'死の連鎖',null,'',chain);
        for(const v of this.units.slice())if(v!==u&&v.hp>0&&v.type==='unit'&&within(u,v,1))this.hurt(v,1,false,chain);
      }
    },
    useRelic(s,slot,allies,foes){
      const p=this.players[s],id=p.hand[slot],c=cards[id];
      if(c.enchant){
        if(!allies.length&&id!==124)return false;
        if(id===126&&!foes.some(u=>!u.grounded&&(cards[u.id].air||[3,5].includes(u.id))))return false;
        if(id===125&&foes.length>allies.length)return false;
        if(id===129&&allies.length>foes.length)return false;
        return !this.cast(s,slot);
      }
      if(c.gear){
        const u=this.bestWearer(s,id,allies);
        return !!u&&!this.cast(s,slot,u.x,u.y,null,u);
      }
      if(id===132)return this.players[1-s].enchantments.length>p.enchantments.length&&!this.cast(s,slot);
      const target=this.removable(s,id).filter(a=>a.s!==s).sort((a,b)=>cards[b.id].cost-cards[a.id].cost)[0];
      return !!target&&!this.cast(s,slot,undefined,undefined,target);
    }
  };
  return {catalog,presets,rules};
};
if(typeof module!=='undefined')module.exports=CrystalRelics;
