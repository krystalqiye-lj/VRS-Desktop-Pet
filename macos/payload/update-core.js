/* Shared, side-effect-free update rules. ES5 for macOS JXA. */
var VRSUpdate = (function () {
  'use strict';
  function version(text) {
    var m = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(String(text || ''));
    if (!m) return null;
    var v = [Number(m[1]), Number(m[2]), Number(m[3])];
    return v.every(function (n) { return n <= 999999999; }) ? v : null;
  }
  function compare(a, b) {
    var av = version(a), bv = version(b);
    if (!av || !bv) throw new Error('Invalid version');
    for (var i = 0; i < 3; i++) if (av[i] !== bv[i]) return av[i] > bv[i] ? 1 : -1;
    return 0;
  }
  function config(c) {
    if (!c || c.schemaVersion !== 1 || !/^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/.test(c.repository || '') ||
        !version(c.version) || c.platform !== 'macOS' || c.architecture !== 'arm64' ||
        c.automaticCheckHours !== 6 || c.remindAfterHours !== 24) throw new Error('Invalid update configuration');
    return c;
  }
  function releaseURL(c, tag) {
    return 'https://github.com/' + c.repository + '/releases/tag/' + encodeURIComponent(tag);
  }
  function downloadURL(c, tag, name) {
    return 'https://github.com/' + c.repository + '/releases/download/' + encodeURIComponent(tag) + '/' + encodeURIComponent(name);
  }
  function sameURL(a, b) {
    try { return typeof a === 'string' && a.indexOf('https://github.com/') === 0 &&
      a.indexOf('?') < 0 && a.indexOf('#') < 0 && decodeURIComponent(a) === decodeURIComponent(b); }
    catch (ignore) { return false; }
  }
  function select(releases, c) {
    config(c);
    if (!Array.isArray(releases)) throw new Error('Release response is not an array');
    var best = null;
    releases.forEach(function (r) {
      if (!r || r.draft !== false || r.prerelease !== false || typeof r.tag_name !== 'string' || !Array.isArray(r.assets)) return;
      r.assets.forEach(function (a) {
        if (!a || a.state !== 'uploaded' || !(a.size > 0)) return;
        // Original AppleSilicon name and the current public name are both supported.
        var m = /^VRS-Desktop-Pet-macOS(?:-AppleSilicon)?-v(\d+\.\d+\.\d+)\.zip$/.exec(a.name || '');
        if (!m || !version(m[1])) return;
        var url = downloadURL(c, r.tag_name, a.name);
        if (!sameURL(a.browser_download_url, url)) return;
        var candidate = { version: m[1], tag: r.tag_name, name: a.name, size: a.size,
          digest: typeof a.digest === 'string' ? a.digest : '',
          downloadURL: url, releaseURL: releaseURL(c, r.tag_name),
          notes: typeof r.body === 'string' ? r.body : '',
          updatedAt: Date.parse(a.updated_at || r.published_at || '') || 0 };
        if (!best || compare(candidate.version, best.version) > 0 ||
            (compare(candidate.version, best.version) === 0 && candidate.updatedAt > best.updatedAt)) best = candidate;
      });
    });
    return best;
  }
  // The in-app installer accepts only versioned release tags from this project.
  function canInstall(asset, c) {
    return !!asset && c.repository === 'krystalqiye-lj/VRS-Desktop-Pet' &&
      typeof asset.version === 'string' && !!version(asset.version) &&
      typeof asset.digest === 'string' && asset.releaseURL === releaseURL(c, asset.tag) && compare(asset.version, c.version) > 0 &&
      (asset.tag === 'macos-v' + asset.version || asset.tag === 'v' + asset.version) &&
      (asset.name === 'VRS-Desktop-Pet-macOS-AppleSilicon-v' + asset.version + '.zip' ||
       asset.name === 'VRS-Desktop-Pet-macOS-v' + asset.version + '.zip') &&
      asset.downloadURL === downloadURL(c, asset.tag, asset.name) &&
      asset.size > 0 && asset.size <= 2147483648 && Math.floor(asset.size) === asset.size &&
      /^sha256:[a-f0-9]{64}$/.test(asset.digest);
  }
  function finiteTime(n) { return typeof n === 'number' && isFinite(n) && n >= 0 ? n : 0; }
  function state(s) {
    s = s || {};
    return { lastAttempt: finiteTime(s.lastAttempt),
      remindedVersion: version(s.remindedVersion) ? s.remindedVersion : '',
      remindAfter: finiteTime(s.remindAfter) };
  }
  function shouldRequest(s, now, manual) {
    s = state(s);
    return !!manual || !s.lastAttempt || now < s.lastAttempt || now - s.lastAttempt >= 5 * 60 * 1000;
  }
  function shouldPrompt(best, c, s, now, manual) {
    if (!best || compare(best.version, c.version) <= 0) return false;
    s = state(s);
    return !!manual || s.remindedVersion !== best.version || now >= s.remindAfter ||
      s.remindAfter - now > c.remindAfterHours * 3600000;
  }
  function defer(s, v, now, c) {
    s = state(s); s.remindedVersion = v; s.remindAfter = now + c.remindAfterHours * 3600000; return s;
  }
  function notes(text) {
    text = String(text || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
    if (!text) return '发布者暂未填写更新说明。';
    var short = text.split(/\r?\n/).slice(0, 12).join('\n').slice(0, 600);
    return short.length < text.length ? short + '\n\n更多内容可在发布页查看。' : short;
  }
  return { version: version, compare: compare, config: config, select: select, canInstall: canInstall,
    state: state, shouldRequest: shouldRequest, shouldPrompt: shouldPrompt, defer: defer,
    notes: notes, releaseURL: releaseURL, downloadURL: downloadURL };
}());
if (typeof module !== 'undefined' && module.exports) module.exports = VRSUpdate;
