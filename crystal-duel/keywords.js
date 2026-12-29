'use strict';
// The same short definitions appear in the deck editor, hand and help.
// Only the help adds exceptions and examples.
const CardGuide=(()=>{
  const abilities={
    reach:['到達','飛行する敵にも攻撃できる。<span>射程は変わらない。</span>','飛行する敵の通り道もふさぐ。例えば射程1の空狩りの巨人は、距離1以内で飛行する敵を攻撃できる。'],
    air:['飛行','飛行も到達も持たない敵から通常攻撃を受けない。','到達のない敵地上ユニットを通り抜けられる。敵の晶石や本陣は通り抜けられない。魔法の対象にはなる。'],
    haste:['速攻','中立にも直接召喚でき、すぐに動ける。','召喚酔いがない。敵陣への直接召喚や、中立での晶石化はできない。'],
    first:['先制','攻撃の準備が1秒から0.5秒になる。','攻撃後の疲労は通常どおり3秒。'],
    watch:['警戒','攻撃後の疲労中も近くの敵を足止めする。','距離1以内で敵の前進を防ぐ。敵は後退できる。飛行する敵の足止めには到達が必要。'],
    link:['絆魂','通常攻撃で与えた実ダメージ分、自軍本陣を回復。','敵の残り耐久が1なら、攻撃力が3でも回復は1。盾で防がれた分は回復しない。'],
    pierce:['貫通','敵を倒すと余ったダメージが後ろの敵1体に届く。','攻撃した方向の延長上にいる敵が対象。盾で防がれたときは発動しない。'],
    stealth:['潜伏','攻撃準備まで敵から見えず、直接狙われない。','範囲攻撃は受ける。照明弾でも潜伏が解ける。'],
    lethal:['接死','通常攻撃で1以上のダメージを与えた敵ユニットを破壊。','晶石や本陣には効かない。盾で防がれたときは発動しない。'],
    regen:['再生','回復範囲の外でも6秒ごとに自身の耐久を1回復。','本陣や晶石の範囲回復と重なっても、1回の回復量は1。'],
    scout:['偵察','半径2以内の敵晶石の正体を自動で見破る。','一度見破った晶石は離れても正体が分かる。召喚時・晶石破壊時の偵察は距離を問わず、効果文の個数だけ見破る。魔法は指定範囲内のみ。']
  };
  const states={
    shield:['盾','残り回数分、ダメージを防ぐ。','有効時間が切れると消える。盾を無視する攻撃や破壊は防げない。'],
    bind:['拘束','攻撃準備を中断し、移動と攻撃を止める。','拘束中は若葉の精の治療や偵察も止まる。'],
    tired:['疲労','攻撃後の3秒間、移動と次の攻撃ができない。','盤上では「休」が目印。再起で解除できる。'],
    sleep:['召喚酔い','召喚直後の0.9秒間は移動できない。','射程内の敵には攻撃の準備ができる。速攻を持つユニットは召喚酔いしない。']
  };
  // Older cards use special cases in the engine. Never infer abilities from
  // names or text: the rock guardian mentions flight but cannot fly.
  const innate={
    2:['watch','reach'],3:['air','scout'],4:['regen'],5:['air'],6:['pierce'],
    39:['stealth','lethal'],40:['first','link']
  };
  const spells={
    11:['shield'],33:['bind'],83:['shield'],85:['shield'],86:['bind'],88:['air'],
    90:['shield'],91:['bind'],93:['air'],98:['shield'],102:['bind'],
    103:['tired','sleep','bind'],104:['reach'],105:['link'],108:['shield'],
    110:['stealth','recon'],116:['air','bind']
  };
  const terms={...abilities,...states,recon:['偵察','発動時に対象の敵晶石の正体を見破る。']};
  const keys=Object.keys(abilities);
  const triggered={ward:['shield'],wave:['shield'],cold:['bind'],recon:['recon'],reconAll:['recon'],reconWard:['recon','shield']};
  const abilityOptions=keys.map(key=>({key,name:abilities[key][0]}));
  function nativeKeys(card){
    if(card.spell)return [];
    return innate[card.id]?.slice()||keys.filter(k=>card[k]);
  }
  function hasAbilities(card,required){
    if(!required.length)return true;
    const own=nativeKeys(card);
    return required.every(key=>own.includes(key));
  }
  function forCard(card){
    if(card.spell)return spells[card.id]||[];
    const list=nativeKeys(card);
    for(const event of [card.enter,card.death,card.rune]){
      for(const key of triggered[event]||[]){
        if(list.includes(key)||(key==='recon'&&list.includes('scout')))continue;
        list.push(key);
      }
    }
    return list;
  }
  function definitions(list,full=false){
    if(!list.length)return '';
    return '<dl class="keyTerms">'+list.map(key=>{
      const [name,short,extra]=terms[key];
      return '<div><dt>'+name+'</dt><dd>'+short+(full?'<small>'+extra+'</small>':'')+'</dd></div>';
    }).join('')+'</dl>';
  }
  function rules(card){
    const [effect,crystal]=card.info.split('晶石：');
    return '<div class="rules"><p><b>効果</b>'+effect+'</p>'+
      (crystal?'<p class="crystal"><b>晶石化</b>'+crystal+'</p>':'')+
      definitions(forCard(card))+'</div>';
  }
  function preview(card){
    const stats=card.spell?(card.family||'魔法')+' · '+card.kind:
      ['攻撃 '+card.atk,'耐久 '+card.hp,'速度 '+card.speed,'射程 '+card.range]
        .map(value=>'<span>'+value+'</span>').join('');
    return '<div class="peekHead"><canvas data-art="'+card.id+'" width="200" height="200"></canvas>'+
      '<div><b>'+card.name+'　◆'+card.cost+'</b><p>'+stats+'</p></div></div>'+rules(card);
  }
  function glossary(){
    return '<details class="glossary"><summary>キーワード能力と状態の一覧</summary>'+
      '<h3>キーワード能力</h3>'+definitions(keys,true)+
      '<h3>状態と行動制限</h3>'+definitions(Object.keys(states),true)+'</details>';
  }
  return {abilityOptions,hasAbilities,forCard,rules,preview,glossary};
})();
if(typeof module!=='undefined')module.exports=CardGuide;
