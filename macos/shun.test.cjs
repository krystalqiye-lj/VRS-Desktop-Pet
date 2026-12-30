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
// Exercise the same JXA key selection as the Mac host without loading AppKit.
const vm = require('node:vm');
const host = fs.readFileSync(path.join(dir, 'pet.js'), 'utf8');
vm.runInNewContext(host, {ObjC: {import() {}}});
const selection = host.match(/var key = spec\.asset;[\s\S]*?(?=var image = images\[key\])/);
assert(selection, 'Missing daily artwork selection');
const keyFor = vm.runInNewContext('(engine, pose, spec) => { ' + selection[0] + ' return key; }');
const range = (a,b) => Array.from({length:b-a+1}, (_, i) => a+i);
const clips = [
  [[1,2,3,4,5,6,...range(11,21)], [42,38,36,35,36,39,52,114,56,42,40,37,36,43,47,52,56]],
  [range(22,38), [53,42,38,35,39,41,60,85,50,42,37,35,37,41,46,52,54]],
  [range(39,49), [56,41,40,44,61,45,39,36,42,46,54]],
  [range(50,59), [40,36,35,40,67,45,38,46,42,45]],
  [[7,8,9,10,...range(60,81)], [65,59,56,55,64,75,94,66,56,56,54,50,52,55,69,91,72,58,54,52,56,61,78,75,72,72]]
];
const used = new Set();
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
// Drive each quiet gesture from its deadline through the final exposure.
for (const style of [0, 1]) {
  const prefix = style ? 'vrs-u-' : 'vrs-';
  for (const [index, [ids, durations]] of clips.entries()) {
    const m = quiet(style);
    m.nextBlink = m.daily.rubIn = Infinity;
    const check = (ms, id) => {
      const pose = m.pose(t + ms);
      assert.equal(pose.frame, style ? 'daily_hug_rest' : 'daily_plain_rest');
      const key = keyFor(m, pose, states[pose.frame]);
      assert.equal(key, prefix + id);
      used.add(key + '.png');
    };
    check(0, 0);
    let age = m.daily.quietIn;
    assert(age >= 20000 && age < 40000);
    check(age - 1, 0);
    m.daily.delayQuiet = () => (index + 0.5) / 8;
    assert.equal(ids.length, durations.length);
    for (const [i, id] of ids.entries()) {
      assert(durations[i] >= 1000 / 30);
      check(age, id);
      age += durations[i];
      check(age - 1, id);
    }
    check(age, 0);
    assert.equal(m.daily.currentCue, -1);
    assert(m.daily.quietIn >= 20000 && m.daily.quietIn < 40000);
    check(age + m.daily.quietIn - 1, 0);
  }
}
assert.equal(used.size, 164);
for (const name of used) {
  const data = fs.readFileSync(path.join(dir, 'assets', name));
  assert.equal(digest.createHash('sha256').update(data).digest('hex'), hashes[name], name);
}
console.log('AsaiShun: 164 idle images, four ear clips and a 26-frame tail in both poses passed.');
// A pending blink must wait for the wag. Pausing freezes the same drawing,
// and switching to the cushion cancels the remainder instead of replaying it.
{
  const m = quiet(0);
  const due = t + m.daily.quietIn;
  m.nextBlink = due + 40;
  m.daily.delayQuiet = () => 0.99;
  m.pose(t);
  m.pose(due);
  assert.equal(m.daily.cel, 7);
  m.togglePause(due + 10);
  m.pose(due + 5010);
  assert.equal(m.daily.cel, 7);
  m.togglePause(due + 5010);
  assert.equal(m.pose(due + 5065).frame, 'daily_plain_rest');
  assert.equal(m.daily.cel, 8);
  m.daily.choose(1);
  assert.equal(m.pose(due + 5066).frame, 'daily_hug_rest');
  assert.equal(m.daily.cel, 0);
  assert.equal(m.daily.currentCue, -1);
}
for (const style of [0,1,2]) {
  const e = quiet(style), all = new Set();
  for (let ms=0; ms<=240000; ms+=33) {
    const pose = e.pose(t+ms);
    assert.equal(pose.angle,0);
    assert(!pose.special && !pose.companion && !pose.hanging);
    all.add(pose.frame);
  }
  // Legacy up/down states remain registered, but the host now selects
  // the full tail sequence while the engine reports the rest state.
  const expected = names.filter(k => !/^daily_(plain|hug)_(up|down)$/.test(k) &&
    (style===2 || k.startsWith(style ? 'daily_hug_' : 'daily_plain_')));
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
console.log('AsaiShun: 16 registered daily frames, mode changes, nuzzle, pause, sleep, companions and specials passed.');
