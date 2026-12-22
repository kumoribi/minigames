'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {presets,pool}=require('./engine.js');
const Book=require('./decks.js');
const roundTrip=book=>Book.restore(JSON.parse(JSON.stringify(Book.snapshot(book))));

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
