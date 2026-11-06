const test = require('node:test');
const assert = require('node:assert/strict');
const { validateStory, assertStory } = require('./story-model.cjs');

const story = () => ({version:1, style:'roblox-shorts', duration:4,
  characters:[{id:'mika'}], props:[{id:'key'}],
  beats:[{start:0,end:2,actions:[{type:'attach',actor:'mika',prop:'key',at:1}]},
    {start:2,end:4,actions:[{type:'react',actor:'mika'}]}]});

test('accepts a timed story with stable cast and prop identities', () => {
  assert.deepEqual(validateStory(story()), []);
  assert.equal(assertStory(story()).characters[0].id, 'mika');
});

test('reports unsupported actions, missing props and overlapping beats', () => {
  const value = story();
  value.beats[0].actions[0].prop = 'missing';
  value.beats[1].start = 1;
  value.beats[1].actions.push({type:'teleport'});
  const issues = validateStory(value).join(' ');
  assert.match(issues, /unknown prop/);
  assert.match(issues, /overlaps/);
  assert.match(issues, /unsupported action/);
});

test('requires actors and props for attachments and keeps action cues inside beats', () => {
  const value = story();
  value.beats[0].actions = [{type:'attach',actor:'mika',at:2}];
  assert.match(validateStory(value).join(' '), /needs an actor and prop/);
  assert.match(validateStory(value).join(' '), /outside its beat/);
});
