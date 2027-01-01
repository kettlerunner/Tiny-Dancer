import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../web/coach.js', import.meta.url), 'utf8');
const {validate, encode, decode, readBoard, train, picks} =
  await import('data:text/javascript;charset=utf-8,' + encodeURIComponent(source));

const move = {v:1,name:'Café disco',steps:[0,59],parent:7};
assert.deepEqual(decode(encode(move)), move);
assert.throws(()=>validate({...move, steps:[60]}));
assert.throws(()=>encode({...move, private:'No extra fields'}));
assert.throws(()=>decode('404-DANCE:broken'));
const post = {number:15,user:{login:'dj'},title:'[Move] sample',body:encode(move)};
assert.equal(readBoard([post, {...post,body:post.body+'\n'+post.body}, {...post,pull_request:{}}]).length,1);
assert.equal(readBoard([post])[0].move.parent,7);

const example = [4,[7,4,2],1];
const context = {style:'rock',tempo:120,energy:.5};
const random = Math.random;
try {
  Math.random = ()=>.15;
  const trained = train(Array(6).fill(example),context);
  assert.equal(trained.n,6);
  assert.equal(trained.steps[0],4);
  assert.equal(new Set(trained.steps).size,4);
  assert.notEqual(train([],context).steps[0],4);
} finally { Math.random=random; }

const songs = [1,2,3,4,5].map(id=>({id,vec:[id/10,0],liked:0,plays:0,passed:id===3}));
assert.deepEqual(picks(songs,{seed:1,exclude:[4]}).map(p=>p.id),[2,5]);
console.log('Passed move packets, board filtering, local training, discovery and exclusions.');
