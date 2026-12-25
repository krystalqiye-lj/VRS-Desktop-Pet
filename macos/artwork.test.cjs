'use strict';
// Validate the unpacked files against the indices the five helpers actually load.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = process.argv[2];
assert(root, 'Pass the extracted payload/Sources directory');

function read(file) {
  return fs.readFileSync(path.join(root, file), 'utf8');
}
function load(...files) {
  const context = vm.createContext({});
  for (const filename of files) vm.runInContext(read(filename), context, {filename});
  return context;
}
function check(name, paths) {
  const dir = path.join(root, name);
  const files = fs.readdirSync(dir, {recursive:true}).filter(p => p.endsWith('.png'));
  assert.deepEqual(files.sort(), [...new Set(paths)].sort(), name + ' artwork differs from the runtime index');
  console.log(name, files.length, 'PNG files verified');
}
const png = (names, dir = 'assets') => names.map(s => dir + '/' + s + '.png');
const assets = index => Object.values(index).map(entry => 'assets/' + entry.file);

const {HeYeMotion, HeYeWolf} = load('HeYe/animation-core.js', 'HeYe/wolf-rig.js');
check('HeYe', [
  ...png([...HeYeMotion.frames, ...HeYeWolf.earFrames], 'base-frames'),
  ...png(HeYeWolf.parts, 'wolf-parts'),
  ...png(HeYeWolf.foregroundFrames, 'foreground'),
  ...png(Array.from({length:7}, (_, i) => 'heye_gift' + i))
]);

const {ChiMotion, ChiHitMasks} = load('ChiYunChang/animation-core.js', 'ChiYunChang/hit-masks.js');
assert.deepEqual([...ChiMotion.frames].sort(), Object.keys(ChiHitMasks).sort());
check('ChiYunChang', png(ChiMotion.frames));
const shun = JSON.parse(read('AsaiShun/frames.json'));
for (const state of Object.values(shun.states)) assert(shun.files[state.asset], state.asset);
check('AsaiShun', assets(shun.files));

// The fox helper embeds its index in the compiled source, before the AppKit host.
const fox = read('CuiJaehee/main.js').match(/^var FOX_ASSETS=(.*);$/m);
assert(fox, 'Missing FOX_ASSETS');
check('CuiJaehee', assets(JSON.parse(fox[1]).frames));
const {KwonSprites} = load('Kwon/sprite-data.js');
check('Kwon', Object.values(KwonSprites.frames));
