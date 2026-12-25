'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const path = require('node:path');
const fs = require('node:fs');
const dir = process.argv[2];
const names = {AsaiShun:'AsaiJunOS', ChiYunChang:'ChiOS', HeYe:'HeYeOS', Kwon:'KwonOS', CuiJaehee:'CuiFoxOS'};
const calendar = [
  ['newyear','元旦',1,1], ['valentine','情人节',2,14], ['spring-festival','春节',2,17,1,1],
  ['lantern','元宵',3,3,1,15], ['qingming','清明',4,5], ['dragon-boat','端午',6,19,5,5],
  ['qixi','七夕',8,19,7,7], ['mid-autumn','中秋',9,25,8,15], ['double-ninth','重阳',10,18,9,9],
  ['laba','腊八',1,26,12,8], ['new-years-eve','除夕',2,16,12,29], ['christmas','圣诞',12,25]
];
const day = (m,d) => new Date(2026,m-1,d,12);
const xmas = 'holiday-christmas';
const seen = new Set(), bodies = new Set();
let wall, leap = false;
class Clock extends Date {
  constructor(...a) { super(...(a.length ? a : [wall])); }
  static now() { return wall; }
}
// Mock the Foundation bridge, keeping the calendar and all OS code under test.
const storage = new Map();
const $ = {
  NSCalendar: {calendarWithIdentifier: () => ({
    componentsFromDate(_, d) {
      assert.equal(d.getHours(),12);
      const item = calendar.find(a => a[2] === d.getMonth()+1 && a[3] === d.getDate());
      return {month:item?.[4], day:item?.[5], isLeapMonth:leap};
    }
  })},
  NSDate:{dateWithTimeIntervalSince1970:t => new Date(t*1000)}, NSTimeZone:{},
  NSUserDefaults:{standardUserDefaults:{
    stringForKey:k => storage.get(k), setObjectForKey:(obj,k) => storage.set(k,obj)
  }}
};
function load(member) {
  const fox = member === 'CuiJaehee';
  let src = fs.readFileSync(path.join(dir,member,fox ? 'main.js' : 'os-core.js'),'utf8');
  if (fox) src = src.slice(src.indexOf('var CuiFoxOS ='),src.indexOf('/* macOS JXA host for 崔在熙'));
  const context = {Date:Clock, $, ObjC:{unwrap:x=>x}};
  if (member === 'AsaiShun') {
    src = src.replace("typeof globalThis !== 'undefined' ? globalThis : this", 'this');
    vm.runInNewContext('(function(){'+src+'}).call(this)', context);
  } else vm.runInNewContext(src, context);
  return context[names[member]];
}
for (const member of Object.keys(names)) {
  const os = load(member);
  const groups = Object.keys(os.specialPools).filter(k => k.startsWith('holiday-'));
  assert.equal(groups.length,12);
  for (const [id,label,m,d,lm] of calendar) {
    const key = 'holiday-'+id, list = os.specialPools[key];
    assert.equal(list.length,20,member+' '+id);
    for (const line of list) {
      assert(typeof line === 'string' && line.trim() && !/[\r\n]/.test(line),line);
      assert(!seen.has(line),'Duplicate OS '+line);
      seen.add(line);
      assert(/[（(^=]/.test(line) && !/\p{Emoji_Presentation}/u.test(line),line);
      const body = line.split(/[（(^=]/)[0].replace(/[^\u4e00-\u9fff\w]/g,'');
      assert(body && !bodies.has(body),'Duplicate OS body '+line);
      bodies.add(body);
    }
    wall = +day(m,d);
    assert.deepEqual([...os.holiday.keys(new Date(wall))],[key]);
    if (lm) {
      leap = true;
      assert.deepEqual([...os.holiday.keys(new Date(wall))],[]);
      leap = false;
    }
    const spoken = [];
    const show = line => { spoken.push(line); return true; };
    const tick = (at,r=0) => os.holiday.tick(at,false,true,show,assert.fail,()=>r);
    assert(tick(0)); assert(tick(9999)); assert.equal(spoken.length,0);
    tick(10000); assert(spoken[0].includes(label),spoken[0]);
    tick(129999); assert.equal(spoken.length,1);
    for (let i=1;i<=40;i++) tick(10000+i*120000);
    assert.equal(spoken.length,41);
    for (const i of [0,20]) {
      assert.deepEqual(new Set(spoken.slice(i,i+20)),new Set(list));
      assert.notEqual(spoken[i+19],spoken[i+20]);
    }
    for (const r of [0,0.7999999,0.8,0.9999]) {
      const result = os.pickIdle([key],()=>r);
      assert.equal(list.includes(result.text || result),r<0.8);
    }
  }
  const pool = os.specialPools[xmas];
  let last = load(member), displayed = [], resets = 0;
  const tick = (t,ready=true,sleep=false,r=0.5,accept=true) =>
    last.holiday.tick(t,sleep,ready,text=>{if (accept) displayed.push(text);return accept;},
      ()=>resets++,()=>r);
  storage.clear();
  tick(0); tick(14999); tick(15000,false); tick(26000,true,false,0.5,false);
  assert.equal(displayed.length,0);
  tick(26001); assert.equal(displayed.length,1); assert(pool.includes(displayed[0]));
  tick(206000); assert.equal(displayed.length,1);
  tick(206001,true,false,0.8); assert(!pool.includes(displayed[1]));
  tick(422001,true,false,0.799); assert(pool.includes(displayed[2]));
  tick(450000,false,true); tick(910000,false,true); assert.equal(displayed.length,3);
  tick(920000); tick(934999); assert.equal(displayed.length,3);
  tick(935000); assert(pool.includes(displayed[3]));
  // Reopening a member does not recycle the first caption.
  last = load(member); tick(0); tick(15000); assert(pool.includes(displayed[4]));
  assert.equal(new Set(displayed.filter(l=>pool.includes(l))).size,4);
  wall = +day(12,26);
  assert.equal(tick(600000),false); assert.equal(tick(610000),false);
  assert.equal(resets,1); assert.equal(displayed.length,5);
  wall = +day(1,1); tick(620000,true,false,0.99999); tick(639999);
  assert.equal(displayed.length,5); tick(640000);
  assert(displayed[5].includes('元旦'));
}
assert.equal(seen.size,1200);
console.log('Holiday OS: 5 members, 12 dates, 1200 distinct captions, 80% cutoff, wake, busy, restart, rotation and midnight passed.');
