'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createHash} = require('node:crypto');

// The complete artwork and interaction core come from the staged installer.
const dir = process.argv[2];
assert(dir, 'Pass the staged payload/Sources/Kwon directory');
const context = vm.createContext({Date, ObjC: {import() {}, registerSubclass() {}}});
const read = name => fs.readFileSync(path.join(dir, name + '.js'), 'utf8');
const core = ['sprite-data', 'interaction-core', 'frame-player', 'os-core', 'native-runtime']
  .map(read).join('');
// Also test the actual frame overrides used when AppKit displays a pose.
vm.runInContext(core + read('desktop'), context);
const {KwonNative, KwonOS, kvPictureKey, KwonSprites: {frames, birthday, transitions}} = context;
assert.equal(Object.keys(frames).length, 124);
assert.equal(new Set(Object.values(frames)).size, 124);
assert.deepEqual(Object.keys(transitions).sort(),
  ['birthday/smug--middle', 'tail/blink--drop-1', 'tail/idle--drop-3']);
const approved = {
  'tail/card-offer--tail-1': 'fdc68065540fdfef5a03e2b04f80e6a919c9e6aa257ab7646bf1fa705fbbc178',
  'tail/card-block--tail-1': '3ea163ef68166e245f6a8aeb62fc0b195d4793d5fa67452827920b8dc5cda1c8'
};
for (const [key, file] of Object.entries({...frames, ...transitions})) {
  const png = fs.readFileSync(path.join(dir, file));
  assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a', key);
  assert.equal(png.readUInt32BE(16), 640, key);
  assert.equal(png.readUInt32BE(20), 640, key);
  assert.equal(png[25], 6, key); // RGBA
  if (approved[key]) assert.equal(createHash('sha256').update(png).digest('hex'), approved[key], key);
}

function pet(random = 0.5, day = 1) {
  return new KwonNative.Runtime({
    pools: KwonOS.pools, daily: KwonOS.pools.daily,
    calendarNow: () => new Date(2026, 11, day, 12),
    random: () => random
  });
}

function display(pet, time) {
  pet.tick(time);
  return kvPictureKey(pet);
}
for (const [random, expected, duration] of [[.4, [1,2,3,2,1], 579], [.75, [9,10,9], 770]]) {
  const p = pet(random), ids = [];
  let earStart, earAt;
  for (let ms = 0; ms < 41000; ms++) {
    const cel = display(p, ms);
    if (!/^vrs-[1-9]/.test(cel)) continue;
    if (!ids.length) ({earStart, earAt} = p.idle);
    const id = Number(cel.slice(4));
    if (ids.at(-1) !== id) ids.push(id);
  }
  assert.deepEqual(ids, expected);
  assert(earStart >= 20000 && earStart <= 40000);
  assert(earAt - earStart - duration >= 20000 && earAt - earStart - duration <= 40000);
}
// The credit card leaves his hand before he withdraws his sleeve in both variants.
for (const repeated of [false, true]) {
  const p = pet();
  if (repeated) {
    for (let t = 0; t <= 1500; t += 300) p.input('tap', t);
  } else assert.equal(p.input('action', 0, 'card'), 'card');
  const offset = p.clock, length = repeated ? 3200 : 4250;
  const sequence = [];
  for (let t = 0; t < length; t += 10) {
    const key = display(p, offset + t);
    assert(frames[key], key);
    const step = key.split('--')[0].slice('tail/card-'.length);
    if (sequence.at(-1) !== step) sequence.push(step);
  }
  assert.deepEqual(sequence, repeated
    ? ['block','dismiss','release-annoyed','withdraw-annoyed']
    : ['take','offer','wait','nudge','release','withdraw']);
  assert.equal(display(p, offset + length), 'vrs-0');
}

// Reproduce both an overdue ear cue and one due midway through the wake animation.
for (const [random, side, due] of [[0.25, 'left', -200], [0.75, 'right', 600]]) {
  const r = pet(random);
  for (let t = 0; t <= 66000; t += 33) r.tick(t);
  assert.equal(r.key, 'tail/sleep--tail-4');
  const wake = r.idle.earAt - due;
  assert(wake > r.clock);
  assert.equal(r.input('action', wake, 'wake'), 'wake');
  for (let ms = 0; ms < 1200; ms++) {
    const pose = ms < 160 ? 'blink' : 'idle';
    assert.equal(r.tick(wake + ms), 'tail/' + pose + '--tail-' + (4 - Math.floor(ms / 300)));
  }
  for (let ms = 1200; ms < 2000; ms++) {
    assert.equal(r.tick(wake + ms), 'tail/ear-' + side + '-1--idle-2');
  }
  assert.equal(r.tick(wake + 2000), 'tail/idle--idle-1');
}

for (const [name, duration] of [['card', 4250], ['drink', 9100], ['orange', 5050]]) {
  const r = pet();
  assert.equal(r.input('action', 0, name), name);
  for (let t = 0; t < duration; t += 50) assert(r.tick(t).startsWith('tail/' + name + '-'));
  assert.equal(r.tick(duration), 'tail/idle--idle-1');
}
const r = pet();
assert.equal(r.input('gift', 0), false);
assert.equal(r.input('pointerDown', 0, true), true);
assert.equal(r.tick(480), 'tail/pat--tail-1');
assert.equal(r.input('pointerUp', 500), 'pat');
assert.equal(r.input('beginDrag', 1700), true);
assert.equal(r.tick(2600), 'tail/lift--tail-3');
assert.equal(r.input('endDrag', 2700), true);
assert.equal(r.tick(2800), 'tail/blink--drop-2');
assert.equal(kvPictureKey(r), 'tail/blink--drop-1');
assert.equal(display(r, 2865), 'tail/blink--drop-2');
assert.equal(display(r, 2930), 'tail/idle--drop-2');
assert.equal(r.tick(3000), 'tail/idle--drop-4');
assert.equal(kvPictureKey(r), 'tail/idle--drop-3');
assert.equal(display(r, 3105), 'tail/idle--drop-4');
assert.equal(r.tick(3250), 'tail/idle--idle-1');

assert.equal(r.input('tap', 3500), 'attention');
assert.equal(r.input('tap', 3600), 'annoyed');
r.setPaused(true, 3700);
assert.equal(r.tick(10000), 'tail/annoyed--tail-1');
r.setPaused(false, 10000);
r.setHidden(true, 10000);
assert.equal(r.tick(20000), 'tail/annoyed--tail-1');
r.setHidden(false, 20000);
assert.equal(r.tick(21550), 'tail/idle--idle-1');

const gift = pet(0.5, 6);
assert.equal(gift.input('gift', 0), true);
assert.equal(birthday.frames.length, 12);
let time = 0;
for (const {file, durationMs} of birthday.frames) {
  const key = 'birthday/' + path.basename(file, '.png');
  assert(frames[key], key);
  assert.equal(gift.tick(time), key);
  time += durationMs;
  assert.equal(gift.tick(time - 1), key);
}
assert.equal(time, 5400);
assert.equal(gift.tick(time), 'tail/idle--idle-1');
const openGift = pet(.5, 6);
assert.equal(openGift.input('gift', 0), true);
for (const [ms, tail] of [[3400,'middle'], [3559,'middle'], [3560,'tail-4'],
  [4039,'tail-4'], [4040,'middle'], [4199,'middle'], [4200,'tail-1']]) {
  assert.equal(display(openGift, ms), 'birthday/smug--' + tail);
}
console.log('Kwon artwork, wake timing, interactions and birthday tests passed');
