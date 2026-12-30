'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const root = path.resolve(process.argv[2]);
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const {Motion} = require(path.join(root, 'ChiYunChang/animation-core.js'));
const chiHost = read('ChiYunChang/desktop.js');
const foxHost = read('CuiJaehee/main.js');
new vm.Script(foxHost);
new vm.Script(['hit-masks', 'animation-core', 'os-core', 'desktop']
  .map(file => read('ChiYunChang/' + file + '.js')).join(''));
const fox = vm.createContext({});
vm.runInContext(foxHost.slice(0, foxHost.indexOf('var FOX_ASSETS=')), fox);
const ears = [[1,2,3,2,1], [4,5,6,5,4]];
const chiTail = [8,7,8,0,9,10,9];
const foxTail = [7,8,9,10,11,12,11,10,9,8,7,0,13,14,15,16,17,18,19,18,17,16,15,14,13,0,7,8,7];
function record(ids, name) {
  assert.match(name, /^vrs-\d+$/);
  const id = Number(name.slice(4));
  if (ids.at(-1) !== id) ids.push(id);
}
for (const [i, value] of [.1,.4,.8].entries()) {
  const motion = new Motion(() => value);
  const captions = [];
  const host = {chi: {motion, osEnabled:true, autoEventLast:{}},
    Math: {random: () => .25}, hosActive: () => false, hshowOSKind: kind => captions.push(kind)};
  vm.runInNewContext(chiHost.slice(chiHost.indexOf('function hmaybeAutoIdleFrameOS'),
    chiHost.indexOf('function hupdateOS(')), host);
  const start = 1000000;
  let prior = motion.advance(start);
  const due = motion.cueAt;
  assert(due >= start + 20000 && due <= start + 40000);
  const ids = [];
  for (let t = due; t <= due + 1650; t += 10) {
    const p = motion.advance(t);
    host.hhandleAutoMotionOS(prior.mode, prior.frame, p, t);
    if (motion.cue) record(ids, p.frame);
    prior = p;
  }
  assert.deepEqual(ids, ears[i] || chiTail);
  assert.deepEqual(captions, i < 2 ? ['auto-ear'] : []);
  assert(motion.cueAt >= motion.cueEnd + 20000 && motion.cueAt <= motion.cueEnd + 40000);
  const tap = due + 2000;
  assert.equal(motion.touchEar(tap).frame, 'ear-flick');
  assert.equal(motion.advance(tap + 150).frame, 'ear-touch');
  assert.equal(motion.advance(tap + 2599).frame, 'ear-touch');
  assert.equal(motion.advance(tap + 2600).frame, 'vrs-0');

  const engine = new fox.FoxCore.Engine({now:0, random: () => value, autoEgg:false});
  const at = engine.nextRest, frames = [];
  assert(at >= 20 && at <= 40);
  const duration = [579,549,1607][i];
  for (let ms = 0; ms < duration; ms += 10) {
    const pose = engine.frame(at + ms / 1000);
    assert.equal(pose.key, 'idle');
    if (engine.restClip) record(frames, pose.artKey);
  }
  assert.deepEqual(frames, ears[i] || foxTail);
  assert.equal(engine.frame(at + (duration + 1) / 1000).artKey, 'vrs-0');
  engine.pointerDown('ear', at + 2);
  assert.equal(engine.pointerUp(at + 2.1), 'ear_touch');
  assert.equal(engine.frame(at + 2.94).key, 'ear_touch');
  assert.equal(engine.frame(at + 2.96).artKey, 'vrs-0');
  assert(engine.nextRest >= at + 22.1);
}
console.log('Chi and Cui idle timing, ear reactions, captions and tail sequences passed.');
