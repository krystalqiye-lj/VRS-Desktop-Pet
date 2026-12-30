'use strict';
// Validate the unpacked files against the indices the five helpers actually load.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createHash} = require('node:crypto');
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

// The AppKit hosts also register frames outside their static manifests.
// Evaluate just those declarations so this test still runs without Cocoa.
function section(filename, pattern) {
  const match = read(filename).match(pattern);
  assert(match, 'Missing frame registration in ' + filename);
  return match[0];
}
function checkIdle(names, count, paired = false) {
  const keys = Array.from({length:count}, (_, i) => 'vrs-' + i);
  if (paired) keys.push(...Array.from({length:count}, (_, i) => 'vrs-u-' + i));
  assert.deepEqual([...names].filter(k => k.startsWith('vrs-')).sort(), keys.sort());
}

const {HeYeMotion, HeYeWolf} = load('HeYe/animation-core.js', 'HeYe/wolf-rig.js');
const heye = {};
vm.runInNewContext(section('HeYe/desktop.js', /var extraIdle\s*=[\s\S]*?(?=HeYeMotion\.frames\.concat)/), heye);
checkIdle(heye.extraIdle, 11, true);
check('HeYe', [
  ...png([...HeYeMotion.frames, ...HeYeWolf.earFrames, ...heye.extraIdle], 'base-frames'),
  ...png(HeYeWolf.parts, 'wolf-parts'),
  ...png(HeYeWolf.foregroundFrames, 'foreground'),
  ...png(Array.from({length:7}, (_, i) => 'heye_gift' + i))
]);

const {ChiMotion, ChiHitMasks} = load('ChiYunChang/animation-core.js', 'ChiYunChang/hit-masks.js');
assert.deepEqual([...ChiMotion.frames].sort(), Object.keys(ChiHitMasks).sort());
checkIdle(ChiMotion.frames, 11);
check('ChiYunChang', png(ChiMotion.frames));

const shun = JSON.parse(read('AsaiShun/frames.json'));
for (const state of Object.values(shun.states)) assert(shun.files[state.asset], state.asset);
vm.runInNewContext(section('AsaiShun/pet.js', /\['vrs-'[\s\S]*?(?=Object\.keys\(frames\.files\))/), {frames:shun});
checkIdle(Object.keys(shun.files), 82, true);
for (const [key, {file, width, height}] of Object.entries(shun.files)) {
  if (!key.startsWith('vrs-')) continue;
  assert.equal(file, key + '.png');
  const bytes = fs.readFileSync(path.join(root, 'AsaiShun/assets', file));
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20), bytes[25]], [width, height, 6], key);
}
check('AsaiShun', assets(shun.files));

// The fox helper embeds its index in the compiled source, before the AppKit host.
const fox = read('CuiJaehee/main.js').match(/^var FOX_ASSETS=(.*);$/m);
assert(fox, 'Missing FOX_ASSETS');
const foxFrames = JSON.parse(fox[1]).frames;
checkIdle(Object.keys(foxFrames), 20);
for (const [key, entry] of Object.entries(foxFrames)) {
  const bytes = fs.readFileSync(path.join(root, 'CuiJaehee/assets', entry.file));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256, key);
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20), bytes[25]],
    [entry.width, entry.height, 6], key);
  if (key.startsWith('vrs-')) {
    assert.equal(entry.mask.length, entry.maskHeight, key);
    assert(entry.mask.every(row => row.length === entry.maskWidth), key);
    assert.equal(entry.ears.length, 2, key);
    assert(entry.tail.length >= 3, key);
  }
}
check('CuiJaehee', assets(foxFrames));

// Kwon resolves idle cels lazily in hgetImage, outside the 124 sprite entries.
const {KwonSprites} = load('Kwon/sprite-data.js');
const lookup = section('Kwon/desktop.js', /var file=[^;]*KwonSprites\.frames\[name\][^;]*;/);
const fileFor = vm.runInNewContext('(name) => { ' + lookup + ' return file; }', {KwonSprites});
const kwonIdle = Array.from({length:11}, (_, i) => 'vrs-' + i);
const transitions = ['tail/idle--drop-3', 'tail/blink--drop-1', 'birthday/smug--middle'];
assert.deepEqual(Object.keys(KwonSprites.transitions).sort(), transitions.slice().sort());
const kwonFiles = [...Object.keys(KwonSprites.frames), ...kwonIdle, ...transitions].map(fileFor);
assert.deepEqual(kwonFiles, [...Object.values(KwonSprites.frames), ...png(kwonIdle),
  ...png(['idle--drop-3', 'blink--drop-1'], 'assets/tail-frames'), 'assets/birthday/smug--middle.png']);
for (const name of transitions) {
  const bytes = fs.readFileSync(path.join(root, 'Kwon', fileFor(name)));
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20), bytes[25]], [640, 640, 6], name);
}
check('Kwon', kwonFiles);
