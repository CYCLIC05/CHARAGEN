const test=require('node:test');
const assert=require('node:assert/strict');
const {attachmentWeight}=require('../src/flat/attachment-timing.mjs');

test('attachment transitions in once and releases exactly at its end',()=>{
  assert.equal(attachmentWeight(.9,1,3,.4),0);
  assert.equal(attachmentWeight(1,1,3,.4),0);
  assert.ok(Math.abs(attachmentWeight(1.2,1,3,.4)-.5)<1e-9);
  assert.equal(attachmentWeight(1.4,1,3,.4),1);
  assert.equal(attachmentWeight(2.9,1,3,.4),1);
  assert.equal(attachmentWeight(3,1,3,.4),0);
});

test('attachment evaluation is independent of seek order and invalid timing',()=>{
  const sequence=[1.3,2.5,1.3];
  assert.equal(attachmentWeight(sequence[0],1,3,.4),attachmentWeight(sequence[2],1,3,.4));
  assert.equal(attachmentWeight(2,3,1,.4),0);
  assert.equal(attachmentWeight(NaN,1,3,.4),0);
});
