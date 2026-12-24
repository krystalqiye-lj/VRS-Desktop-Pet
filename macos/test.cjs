'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const dir = path.join(__dirname, 'payload/Sources/AsaiShun');
const Engine = require(path.join(dir, 'engine.js'));
const context = {};
vm.runInNewContext(fs.readFileSync(path.join(dir, 'os-core.js'), 'utf8'), context);
const os = context.AsaiJunOS;
const captions = new Set();
for (const source of ['idle', 'click', 'menu']) {
  const pick = os.newFamilyPicker();
  for (let i = 0; i < 40; i++) captions.add(pick(source));
}
assert.equal(captions.size, 60);
assert.equal(os.specialPools['birthday-shun'].length, 20);
for (const line of os.specialPools['birthday-shun']) assert(captions.has(line));
for (const [type, lines] of Object.entries({...os.pools, ...os.specialPools})) {
  if (type !== 'birthday-shun') for (const line of lines) assert(!captions.has(line));
}
for (let day = new Date(2027,0,1,12); day.getFullYear() <= 2028; day.setDate(day.getDate()+1)) {
  const t = +day, birthday = day.getMonth() === 5 && day.getDate() === 17;
  for (const [source, threshold] of [['click', 0.5], ['idle', 0.3], ['menu', 1]]) {
    for (const r of [0, 0.2999, 0.3, 0.4999, 0.5, 0.999]) {
      const e = new Engine(t, () => r);
      if (source === 'menu') e.startFamily(source, t);
      if (source === 'click') e.click(t);
      assert.equal(e.pose(source === 'idle' ? e.nextSpecial : t).frame === 'family1', birthday && r < threshold);
    }
  }
}
const t = +new Date(2028,5,17,23,59,59);
const e = new Engine(t, () => 0);
e.click(t);
e.togglePause(t + 20);
assert.equal(e.pose(t + 999).frame, 'family1');
assert(!e.pose(t + 1000).frame.startsWith('family'));
const updater = require('./payload/update-core.js');
const conf = require('./payload/update-config.json');
const [major, minor, patch] = conf.version.split('.').map(Number);
const version = [major, minor, patch + 1].join('.'), tag = 'macos-v' + version;
const name = 'VRS-Desktop-Pet-macOS-AppleSilicon-v' + version + '.zip';
const asset = {name, size:123, state:'uploaded', digest:'sha256:' + 'a'.repeat(64),
  browser_download_url:updater.downloadURL(conf, tag, name)};
const release = {tag_name:tag, draft:false, prerelease:false, assets:[asset]};
const next = updater.select([release], conf);
assert(updater.canInstall(next, conf));
assert(!updater.canInstall({...next,digest:''}, conf));
assert(!updater.canInstall({...next,size:0}, conf));
assert(!updater.canInstall({...next,tag:'macos-v' + [major, minor, patch + 2].join('.')}, conf));
assert(!updater.canInstall(next, {...conf,version}));
assert(!updater.select([{...release,draft:true},{...release,prerelease:true},
  {...release,assets:[{...asset,browser_download_url:'https://example.org/' + name}]}], conf));
console.log(process.env.TZ, 'Birthday calendar, 60 captions and release checks passed.');
