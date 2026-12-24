'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Load the same globals that the Mac installer concatenates for JXA.
const dir = process.argv[2] || path.join(__dirname, 'payload/Sources/HeYe');
const context = vm.createContext({});
for (const name of ['animation-core.js', 'wolf-rig.js']) {
  const filename = path.join(dir, name);
  vm.runInContext(fs.readFileSync(filename, 'utf8'), context, {filename});
}
const {HeYeMotion: {Motion}, HeYeWolf: {hitTest}} = context;
const PHONE = 0, CUSHION = 1, MIX = 2;
function doll(style, random = 0.5) {
  const m = new Motion(() => random);
  m.advance(0);
  m.setIdleStyle(style);
  return m;
}
function tick(m, ms) {
  for (let i = 0; i < ms; i += 50) m.advance(m.last + 50);
  return m.pose();
}

// Validate the complete set of bundled, precomposed cels, including every
// ear variant. On CI the original phone and birthday files come from the base.
const {HeYeMotion, HeYeWolf} = context;
const art = new Set([...HeYeMotion.frames, ...HeYeWolf.earFrames]);
for (const name of art) {
  if (!process.argv[2] && !HeYeWolf.isHug(name)) continue;
  const bytes = fs.readFileSync(path.join(dir, 'base-frames', name + '.png'));
  assert.equal(bytes.toString('hex',0,8), '89504e470d0a1a0a', name);
  if (HeYeWolf.isHug(name)) {
    assert.equal(bytes.readUInt32BE(16), 832, name);
    assert.equal(bytes.readUInt32BE(20), 832, name);
    assert.equal(bytes[25], 6, name); // RGBA
  }
}
if (process.argv[2]) {
  const script = ['animation-core','wolf-rig','os-core','desktop']
    .map(name => fs.readFileSync(path.join(dir, name + '.js'), 'utf8')).join('');
  new vm.Script(script);
  for (let i=0;i<7;i++) assert(fs.statSync(path.join(dir,'assets','heye_gift'+i+'.png')).size > 0);
}

const direct = doll(CUSHION);
direct.click(10);
assert.equal(direct.touchCushion(50).frame, 'hug-curl1');
tick(direct, 350);
const started = direct.hugSince;
assert.equal(direct.touchCushion(direct.last).frame, 'hug-curl3');
assert.equal(direct.hugSince, started);
tick(direct, 2300);
assert.equal(direct.hugSince, -1);
direct.click(direct.last);
assert.equal(direct.reaction, 'smile');
direct.startDoze(direct.last,true);
for (let i=0;i<80;i++) assert(art.has(HeYeWolf.frameKey(tick(direct,50))));
assert.equal(direct.touchCushion(direct.last).mode, 'sleeping');
const phone = doll(PHONE);
assert.equal(phone.touchCushion(1).frame, 'work');
assert.equal(phone.pose().frame, 'work');
assert.equal(hitTest(phone.pose(), 419, 610), 'body');
assert.equal(phone.cuddle().frame, 'work');
const seated = doll(CUSHION);
for (const [x, y, target] of [
  [419,610,'cuddle'], [342,603,'cuddle'], [475,633,'cuddle'], [410,670,'cuddle'],
  [410,378,'body'], [420,574,'body'], [249,237,'left'], [582,239,'right'],
  [240,638,'tail'], [131,590,null]
]) assert.equal(hitTest(seated.pose(), x, y), target, 'Hit at ' + [x,y]);

for (const m of [phone, seated]) {
  for (const reaction of ['smile', 'annoyed', 'impatient']) {
    m.click(m.last);
    assert.equal(m.reaction, reaction);
    assert.equal(m.mode, 'reaction');
    assert.equal(m.hugSince, -1);
    tick(m, 150);
  }
}
for (const [side, cel] of [['left', 'earL2'], ['right', 'earR2']]) {
  seated.touchEar(seated.last, side);
  assert.deepEqual(Array.from(tick(seated, 150).cels), [cel]);
}
seated.touchTail(seated.last);
assert.match(tick(seated, 300).frame, /^hug-smile[1-5]$/);

const m = doll(CUSHION);
assert.equal(m.cuddle().frame, 'hug-curl1');
assert.equal(tick(m, 300).frame, 'hug-curl3');
assert.equal(hitTest(m.pose(), 410, 670), 'tail');
assert.equal(m.cuddle().frame, 'hug-curl3'); // A repeated tap cannot restart the curl.
assert.equal(m.beginDrag(m.last).frame, 'hug-lift0');
assert.equal(m.hugSince, -1);
m.endDrag(m.last);
assert.equal(tick(m, 800).frame, 'hug-idle0');
m.startDoze(m.last, true);
assert.equal(tick(m, 3600).frame, 'hug-sleep0');
assert.equal(hitTest(m.pose(), 419, 610), 'body');
assert.equal(m.beginDrag(m.last).frame, 'sleep-lift');
m.endDrag(m.last);
assert.equal(tick(m, 800).frame, 'hug-sleep0');
assert.equal(m.click(m.last).mode, 'waking');
assert.equal(tick(m, 3600).mode, 'working');
m.showBird(m.last, 'pet');
assert.match(m.cuddle().frame, /^bird-/);
assert.match(tick(m, 10000).frame, /^hug-/);
m.setIdleStyle(PHONE);
assert.equal(m.hugSince, -1);
assert(!m.pose().frame.startsWith('hug-'));

// Sample both ends of the random range. In mixed mode, only time spent
// sitting with U counts toward a curl. Automatic actions never defer sleep.
for (const style of [PHONE, CUSHION, MIX]) {
  for (const random of [0, 0.999]) {
    const pet = doll(style, random);
    if (style !== PHONE) assert.equal(pet.nextHugAt, 8 + random * 5);
    let sequence = [], curls = 0, switches = 0, elapsed = 0;
    for (let t = 50; t <= 1800000; t += 50) {
      const held = pet.hug;
      if (held && !sequence.length && ['working','ear-play'].includes(pet.mode)) elapsed += 50;
      const current = pet.advance(t);
      const {mode, frame} = current;
      assert(art.has(HeYeWolf.frameKey(current)), frame);
      assert.equal(pet.sleeping, t === 1800000);
      if (held !== pet.hug) switches++;
      if (style === PHONE) assert(!pet.hug && !frame.startsWith('hug-'));
      if (frame.startsWith('hug-curl')) {
        assert(pet.hug && mode === 'working');
        if (!sequence.length) {
          // A returning automatic action can add a one-second settling interval.
          const min = curls ? 30000 : 8000, max = curls ? 61100 : 13050;
          assert(elapsed >= min && elapsed <= max, 'Unexpected idle wait in ms: ' + elapsed);
        }
        if (frame !== sequence.at(-1)) sequence.push(frame);
      } else if (sequence.length && !pet.sleeping) {
        assert.deepEqual(sequence, ['hug-curl1','hug-curl2','hug-curl3','hug-curl2','hug-curl1']);
        const delay = pet.nextHugAt - pet.time;
        assert(Math.abs(delay - (30 + random * 30)) < 1e-6);
        curls++;
        sequence = [];
        elapsed = 0;
      }
    }
    assert.equal(switches > 0, style === MIX);
    if (style !== PHONE) assert(curls >= 2);
    assert.equal(tick(pet, 4500).mode, 'sleeping');
  }
}
console.log('HeYe idle modes, touch regions, tail curls, dragging, birds and sleep passed.');
