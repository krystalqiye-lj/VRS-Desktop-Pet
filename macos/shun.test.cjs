'use strict';
// Verify the same files and frame registry installed by install.command.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const digest = require('node:crypto');
const dir = path.resolve(process.argv[2]);
const Engine = require(path.join(dir, 'engine.js'));
const {states, files} = require(path.join(dir, 'frames.json'));
const hashes = require(path.join(dir, 'artwork-sha256.json'));
// The renderer maps the engine's daily states to two frame sequences.
const renderer = {ObjC: {import() {}}};
require('node:vm').runInNewContext(fs.readFileSync(path.join(dir, 'pet.js'), 'utf8'), renderer);
const sheet = renderer.vrsExposure;
assert.equal(sheet.length, 76);
const used = new Set();
const tail = [];
let start = 0;
for (const [end, id] of sheet) {
  assert(Number.isInteger(id) && id >= 0 && id < 60);
  assert(Number.isInteger(end) && end - start >= 1000 / 30);
  if (id >= 7 && id <= 10) tail.push([start, end, id]);
  for (const hug of [false, true]) {
    const key = (hug ? 'vrs-u-' : 'vrs-') + id;
    for (const t of [start, end - 1, start + 10729]) assert.equal(renderer.vrsCel(t, hug), key);
    used.add(key + '.png');
  }
  start = end;
}
assert.equal(start, 10729);
assert.equal(used.size, 120);
assert.deepEqual(tail, [
  [1769,1944,8], [1944,2259,7], [2259,2441,8], [2606,2796,9], [2796,3161,10], [3161,3376,9],
  [6595,6785,9], [6785,7150,10], [7150,7365,9], [7610,7785,8], [7785,8100,7], [8100,8282,8]
]);
for (const name of used) {
  const data = fs.readFileSync(path.join(dir, 'assets', name));
  assert.equal(digest.createHash('sha256').update(data).digest('hex'), hashes[name], name);
}
console.log('AsaiShun: 120 idle images, 76 cues per pose and original tail timing passed.');
const names = Object.keys(states).filter(k => k.startsWith('daily_'));
assert.equal(names.length, 16);
const ref = states.daily_plain_rest;
// Both idle sequences use 704px cels. The sleep drawing uses its own
// canvas. Check the two sole contact points in the shared window space.
const sleep = states.sleep;
const nap = files[sleep.asset];
assert.equal(nap.file, 'sleep-original.png');
const sleepData = fs.readFileSync(path.join(dir, 'assets', nap.file));
assert.equal(digest.createHash('sha256').update(sleepData).digest('hex'), hashes[nap.file]);
assert.deepEqual([sleepData.readUInt32BE(16), sleepData.readUInt32BE(20), sleepData[25]], [1254, 1254, 6]);
assert.deepEqual(sleep.crop, [0, 0, 1254, 1254]);
const point = (state, x, y) => [x, y].map((v, i) =>
  state.dest[i] + (v - state.crop[i]) * state.dest[i + 2] / state.crop[i + 2]);
for (const [awake, asleep] of [[[365.5,655],[639.5,1183]], [[470.5,650],[832.5,1174]]]) {
  const a = point(ref, ...awake), b = point(sleep, ...asleep);
  assert(a.every((v, i) => Math.abs(v - b[i]) < 0.5), 'Sleep sole shifted');
}
for (const key of names) {
  const spec = states[key], file = files[spec.asset];
  assert.deepEqual(spec.dest, ref.dest);
  assert.deepEqual(spec.crop, [0,0,file.width,file.height]);
  const data = fs.readFileSync(path.join(dir,'assets',file.file));
  assert.equal(data.readUInt32BE(16),file.width);
  assert.equal(data.readUInt32BE(20),file.height);
  assert.equal(data[25],6, 'Expected RGBA');
  assert.equal(digest.createHash('sha256').update(data).digest('hex'),hashes[file.file]);
}
const t = +new Date(2026,11,25,12);
function quiet(style) {
  const e = new Engine(t, () => 0.5);
  e.napEnabled = e.specialsEnabled = e.companionsEnabled = false;
  e.daily.choose(style);
  return e;
}
for (const style of [0,1,2]) {
  const e = quiet(style), all = new Set();
  for (let ms=0; ms<=240000; ms+=33) {
    const pose = e.pose(t+ms);
    assert.equal(pose.angle,0);
    assert(!pose.special && !pose.companion && !pose.hanging);
    all.add(pose.frame);
  }
  const expected = names.filter(k => style===2 || k.startsWith(style ? 'daily_hug_' : 'daily_plain_'));
  assert.deepEqual([...all].sort(), expected.sort());
}
const e = quiet(0);
assert.equal(e.pose(t).frame,'daily_plain_rest');
e.daily.choose(1);
assert.equal(e.pose(t).frame,'daily_hug_rest');
e.daily.choose(99);
assert.equal(e.daily.style,1);
let sequence = [], last;
for (let ms=0; ms<=14000; ms+=10) {
  const pose = e.pose(t+ms);
  if (pose.frame!==last) sequence.push(pose.frame.slice('daily_hug_'.length));
  last=pose.frame;
}
const first = sequence.indexOf('smile_up');
assert(first>0);
assert.deepEqual(sequence.slice(first-1,first+21),
  ['half','smile_up','smile','smile_down','lean','rub_up','rub','rub_down','rub','lean',
   'smile','lean','rub_up','rub','rub_down','rub','lean','smile_up','smile','closed','half','rest']);

const p = quiet(2);
p.pose(t);
p.pose(t+3000);
const before = p.daily.swapIn;
p.togglePause(t+3000);
p.pose(t+40000);
p.togglePause(t+40000);
p.pose(t+40000);
assert.equal(p.daily.swapIn,before);
p.nap(t+40001);
p.daily.choose(1);
assert.equal(p.pose(t+80000).frame,'sleep');
p.wake(t+81000);
assert.equal(p.pose(t+81000).frame,'daily_hug_rest');
p.startDrag(t+82000);
assert.equal(p.pose(t+82000).frame,'lifted');
p.endDrag(t+82100);
assert.equal(p.pose(t+82559).frame,'idle');
assert.equal(p.pose(t+82560).frame,'daily_hug_rest');
for (const kind of ['snake','rabbit','spider','chinchilla']) {
  const m = quiet(0);
  m.interactWith(kind,t);
  m.daily.choose(1);
  assert(m.pose(t+10999).frame.startsWith('pet_'+kind));
  assert.equal(m.pose(t+11000).frame,'daily_hug_rest');
}
for (const [kind,duration] of [['gaze',12000],['coax',8300],['omamori',9800]]) {
  const m = quiet(1);
  m.interactSpecial(kind,t);
  assert(m.pose(t+duration-1).frame.startsWith('special_'+kind));
  assert.equal(m.pose(t+duration).frame,'daily_hug_rest');
}
for (let i=0; i<101; i++) {
  const r = i/101, m = new Engine(t+i, () => r);
  m.daily.choose(1);
  let rub=false, returned=false;
  const deadline = m.nextCompanion;
  for (let n=t+i; n<deadline; n+=33) {
    const frame=m.pose(n).frame;
    if (frame==='daily_hug_rub') rub=true;
    if (rub && frame==='daily_hug_rest') returned=true;
  }
  assert(returned, 'Nuzzle must fit before first companion');
  assert(m.pose(deadline).companion);
}
console.log('AsaiShun: all 16 idle frames, mode changes, nuzzle, pause, sleep, companions and specials passed.');
