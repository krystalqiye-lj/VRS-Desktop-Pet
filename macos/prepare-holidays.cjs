'use strict';
// Run on the temporary installer payload, never on the original base archive.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const sources = path.join(process.argv[2], 'Sources');
const read = file => fs.readFileSync(file, 'utf8');
const shared = read(path.join(__dirname, 'holiday-os.js'));
const members = {
  AsaiShun: 'this.AsaiJunOS', ChiYunChang: 'ChiOS', HeYe: 'HeYeOS',
  Kwon: 'KwonOS', CuiJaehee: 'CuiFoxOS'
};
function once(source, marker, replacement) {
  assert(source.includes(marker) && source.indexOf(marker) === source.lastIndexOf(marker), marker);
  return source.replace(marker, () => replacement);
}
for (const [member, object] of Object.entries(members)) {
  const additions = JSON.parse(read(path.join(__dirname, 'holidays', member + '.json')));
  const code = '\n;(' + shared + ')(' + object + ', ' + JSON.stringify(member) + ', ' +
    JSON.stringify(additions, null, 2) + ');\n';
  const fox = member === 'CuiJaehee';
  const file = path.join(sources, member, fox ? 'main.js' : 'os-core.js');
  let source = read(file);
  if (fox) {
    // Cui's pinned base bundles art, animations and the OS host in a single file.
    const host = '/* macOS JXA host for 崔在熙';
    source = once(source, host, code + host);
    const marker = 'if(!foxOS.nextRandom)foxScheduleRandomOS(now);';
    source = once(source, marker, `
  var frame=foxSnapshot&&foxSnapshot.key;
  var idle=frame==='idle'||frame==='blink_half'||frame==='blink_closed';
  var ready=idle&&!foxMouse&&!foxEngine.isGivingGift()&&!foxBodySession.decisionAt&&
      !foxOSActive(now)&&!foxOS.pending;
  if(CuiFoxOS.holiday.tick(now,foxEngine.sleeping,ready,foxShowOSText,foxScheduleRandomOS))return;
  ` + marker);
  } else {
    // Asai evaluates this module with its own 'this' in pet.js.
    source += code;
  }
  fs.writeFileSync(file, source);
}
// All gesture, birthday and pending OS decisions run before this idle-only hook.
// Keep the core usable on its own without the native adapter.
const kwon = path.join(sources, 'Kwon', 'interaction-core.js');
const marker = '    if (!this.nextRandom) this.schedule(now);';
fs.writeFileSync(kwon, once(read(kwon), marker,
  '    if (this.enabled && this.tickHoliday && this.tickHoliday(now)) return;\n' + marker));
