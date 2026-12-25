'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// The complete artwork and interaction core come from the staged installer.
const dir = process.argv[2];
assert(dir, 'Pass the staged payload/Sources/Kwon directory');
const context = vm.createContext({Date});
const read = name => fs.readFileSync(path.join(dir, name + '.js'), 'utf8');
const core = ['sprite-data', 'interaction-core', 'frame-player', 'os-core', 'native-runtime']
  .map(read).join('');
new vm.Script(core + read('desktop')); // Parse the same concatenation as install.command.
vm.runInContext(core, context);
const {KwonNative, KwonOS, KwonSprites: {frames, birthday}} = context;
assert.equal(Object.keys(frames).length, 124);
assert.equal(new Set(Object.values(frames)).size, 124);
for (const [key, file] of Object.entries(frames)) {
  const png = fs.readFileSync(path.join(dir, file));
  assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a', key);
  assert.equal(png.readUInt32BE(16), 640, key);
  assert.equal(png.readUInt32BE(20), 640, key);
  assert.equal(png[25], 6, key); // RGBA
}

function pet(random = 0.5, day = 1) {
  return new KwonNative.Runtime({
    pools: KwonOS.pools, daily: KwonOS.pools.daily,
    calendarNow: () => new Date(2026, 11, day, 12),
    random: () => random
  });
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
assert.equal(r.tick(3000), 'tail/idle--drop-4');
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
console.log('Kwon artwork, wake timing, interactions and birthday tests passed');
