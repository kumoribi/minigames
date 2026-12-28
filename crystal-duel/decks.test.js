'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {presets,pool,cards,Game,flying}=require('./engine.js');
const Guide=require('./keywords.js');
const Book=require('./decks.js');
const roundTrip=book=>Book.restore(JSON.parse(JSON.stringify(Book.snapshot(book))));

test('リセットは編集枠だけを0枚で保存し、適用済みデッキとほかの枠は維持する',()=>{
  for(const custom of [false,true]){
    const book=Book.restore();
    if(custom)Book.create(book,'自作デッキ');
    const d=book.slots[book.index];
    d.ids=presets[3].ids.slice();
    assert.ok(Book.apply(book));
    const before=roundTrip(book);
    Book.reset(book);
    assert.equal(Book.apply(book),false);
    before.slots[book.index].ids=[];
    assert.deepEqual(roundTrip(book),before);
    assert.ok(Book.adjust(book.slots[book.index],0,1));
    assert.deepEqual(roundTrip(book).slots[book.index].ids,[0]);
  }
});

test('能力の組み合わせは常時持つものだけに一致し、魔法や単発の偵察を除く',()=>{
  const matching=(...keys)=>pool.filter(id=>Guide.hasAbilities(cards[id],keys));
  assert.deepEqual(matching(),pool);
  assert.deepEqual(matching('reach'),[2,48,49,50,59,65,70,77]);
  assert.deepEqual(matching('reach','first'),[50]);
  assert.deepEqual(matching('air','haste'),[45,81]);
  assert.deepEqual(matching('scout'),[3,46]);
  assert.deepEqual(matching('stealth','haste'),[72]);
  assert.deepEqual(matching('stealth','lethal'),[39]);
  assert.deepEqual(matching('watch','air'),[]);
  for(const {key} of Guide.abilityOptions){
    const expected=pool.filter(id=>!cards[id].spell&&Guide.forCard(cards[id]).includes(key));
    assert.deepEqual(matching(key),expected,key);
  }
});

test('全ステータスで同値は標準順、値のないカードは昇降順とも末尾、元の一覧は不変',()=>{
  const original=pool.slice();
  for(const field of ['cost','atk','hp','speed','range','seconds']){
    const stat=id=>cards[id][field];
    const values=[...new Set(original.map(stat).filter(Number.isFinite))].sort((a,b)=>a-b);
    for(const direction of ['asc','desc']){
      const order=direction==='asc'?values:values.slice().reverse();
      const expected=[...order,undefined].flatMap(value=>original.filter(id=>stat(id)===value));
      assert.deepEqual(Book.orderedPool(field+'-'+direction),expected);
    }
  }
  assert.deepEqual(Book.orderedPool(''),original);
  assert.deepEqual(pool,original);
});

for(const size of [9,27,28]){
  test('旧'+size+'枠の編集内容・選択位置・対戦デッキを維持する',()=>{
    const slots=presets.slice(0,size).map(Book.copy);
    const active=Book.copy(slots[size-1]);
    slots[size-1].name='作成途中';
    slots[size-1].ids.pop();
    const book=Book.restore({slots,index:size-1,active});
    assert.equal(book.view,'cards');
    assert.equal(book.index,size-1);
    assert.deepEqual(book.slots,slots.concat(presets.slice(size).map(Book.copy)));
    assert.deepEqual(book.active,active);
    assert.equal(Book.remove(book),false);
    assert.deepEqual(roundTrip(book),book);
  });
}
test('0枚と未完成のデッキを別々に保存し、追加枠の選択と表示形式も復元する',()=>{
  const book=Book.restore(),before=structuredClone(book);
  assert.equal(Book.create(book,'   '),false);
  assert.equal(Book.create(book,'あ'.repeat(17)),false);
  assert.deepEqual(book,before);
  assert.ok(Book.create(book,'  甲  '));
  assert.ok(Book.adjust(book.slots[book.index],pool[0],1));
  assert.ok(Book.create(book,'乙'));
  book.view='list';
  const saved=Book.snapshot(book);
  assert.deepEqual(saved.slots,before.slots);
  assert.deepEqual(saved.active,before.active);
  assert.deepEqual(saved.custom,[{name:'甲',ids:[pool[0]]},{name:'乙',ids:[]}]);
  assert.deepEqual(roundTrip(book),book);
  const restored=roundTrip(book);
  restored.index=Book.base;
  assert.ok(Book.remove(restored));
  assert.equal(restored.slots[restored.index].name,'乙');
  assert.ok(Book.remove(restored));
  assert.deepEqual(restored.slots,before.slots);
  assert.equal(restored.index,0);
  assert.equal(Book.remove(restored),false);
});
test('同名4枚と合計40枚を守り、適用後に変更・削除しても対戦用の40枚は独立する',()=>{
  const book=Book.restore(),original=Book.copy(book.active);
  Book.create(book,'私のデッキ');
  const d=book.slots[book.index];
  assert.equal(Book.apply(book),false);
  assert.equal(Book.adjust(d,pool[0],-1),false);
  assert.equal(Book.adjust(d,-1,1),false);
  for(const id of pool.slice(0,10)){
    for(let i=0;i<4;i++){
      assert.equal(Book.apply(book),false);
      assert.ok(Book.adjust(d,id,1));
    }
    assert.equal(Book.adjust(d,id,1),false);
  }
  assert.deepEqual(book.active,original);
  assert.equal(Book.adjust(d,pool[10],1),false);
  const completed=Book.copy(d);
  assert.ok(Book.apply(book));
  assert.ok(Book.adjust(d,pool[0],-1));
  assert.equal(Book.apply(book),false);
  assert.ok(Book.remove(book));
  assert.deepEqual(roundTrip(book).active,completed);
});
test('不正な追加枠だけ除外し、残る追加枠の選択をずらさない',()=>{
  const bad={name:'壊れたデータ',ids:[-1]},ok={name:'作成中',ids:[]};
  const book=Book.restore({slots:[bad],custom:[bad,null,ok],customIndex:2,active:bad,view:'unknown'});
  assert.deepEqual(book.slots,presets.map(Book.copy).concat(ok));
  assert.equal(book.index,Book.base);
  assert.equal(book.view,'cards');
  assert.deepEqual(book.active,Book.copy(presets[0]));
});

test('飛行を迎撃できる地上部隊と、実際に飛ぶ部隊の説明を区別する',()=>{
  for(const id of pool.filter(id=>!cards[id].spell)){
    const g=new Game(),u=g.add(0,'unit',id,3,6),bird=g.add(1,'unit',3,3,5);
    const terms=Guide.forCard(cards[id]);
    assert.equal(terms.includes('air'),flying(u),cards[id].name);
    assert.equal(terms.includes('air')||terms.includes('reach'),g.command(u,bird.x,bird.y)==='',cards[id].name);
    assert.equal(terms.includes('haste'),u.sleep===g.t,cards[id].name);
  }
  assert.deepEqual(Guide.forCard(cards[2]),['watch','reach']);
  assert.deepEqual(Guide.forCard(cards[104]),['reach']);
  assert.deepEqual(Guide.forCard(cards[105]),['link']);
});
test('常時の偵察と発動時だけの偵察を区別し、同じ用語を繰り返さない',()=>{
  for(const id of [3,46]){
    assert.ok(Guide.forCard(cards[id]).includes('scout'));
    assert.ok(!Guide.forCard(cards[id]).includes('recon'));
  }
  for(const id of [43,62,72,110]){
    assert.ok(Guide.forCard(cards[id]).includes('recon'));
    assert.ok(!Guide.forCard(cards[id]).includes('scout'));
  }
  for(const id of pool){
    const card=cards[id],terms=Guide.forCard(card);
    assert.equal(terms.length,new Set(terms).size,card.name);
    assert.doesNotMatch(Guide.rules(card),/undefined|null/);
  }
  assert.deepEqual(Guide.forCard(cards[76]),['air','bind']);
  assert.deepEqual(Guide.forCard(cards[62]),['watch','recon','shield']);
  assert.deepEqual(Guide.forCard(cards[72]),['haste','first','stealth','recon']);
  assert.deepEqual(Guide.forCard(cards[103]),['tired','sleep','bind']);
  assert.deepEqual(Guide.forCard(cards[0]),[]);
});
