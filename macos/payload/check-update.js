/* Concatenated after update-core.js. Runs in a separate JXA process. */
ObjC.import('Cocoa');
function updateReadJSON(path) {
  var data = $.NSString.stringWithContentsOfFileEncodingError($(path), $.NSUTF8StringEncoding, $());
  if (!data || ObjC.unwrap(data) == null) throw new Error('Cannot read ' + path);
  return JSON.parse(ObjC.unwrap(data));
}
function updateReadState(path) {
  try { return VRSUpdate.state(updateReadJSON(path)); } catch (ignore) { return VRSUpdate.state(); }
}
function updateWriteState(path, value) {
  var ok = $(JSON.stringify(value)).writeToFileAtomicallyEncodingError($(path), true, $.NSUTF8StringEncoding, $());
  if (!ok) throw new Error('Cannot save update state');
}
function updateFetch(url) {
  var task = $.NSTask.alloc.init, pipe = $.NSPipe.pipe;
  task.launchPath = '/usr/bin/curl';
  task.arguments = $(['-q', '--fail', '--silent', '--show-error', '--proto', '=https',
    '--connect-timeout', '5', '--max-time', '15', '--max-filesize', '8388608',
    '--header', 'Accept: application/vnd.github+json', '--header', 'User-Agent: VRS-Desktop-Pet-Update', url]);
  task.standardOutput = pipe;
  task.standardError = $.NSFileHandle.fileHandleWithNullDevice;
  task.launch;
  // Drain before waiting, so release lists larger than the pipe buffer cannot deadlock.
  var bytes = pipe.fileHandleForReading.readDataToEndOfFile;
  task.waitUntilExit;
  if (Number(task.terminationStatus) !== 0) throw new Error('Update service unavailable');
  var data = $.NSString.alloc.initWithDataEncoding(bytes, $.NSUTF8StringEncoding);
  var releases = JSON.parse(ObjC.unwrap(data));
  if (!Array.isArray(releases)) throw new Error('Unexpected release response');
  return releases;
}
function updateReleases(c) {
  var all = [], page;
  for (page = 1; page <= 10; page++) {
    var batch = updateFetch('https://api.github.com/repos/' + c.repository + '/releases?per_page=100&page=' + page);
    all = all.concat(batch);
    if (batch.length < 100) return all;
  }
  throw new Error('Release list exceeds supported pages');
}
function updateOpen(url) {
  try {
    if ($.NSWorkspace.sharedWorkspace.openURL($.NSURL.URLWithString($(url)))) return;
  } catch (ignore) {}
  var app = Application.currentApplication();
  app.includeStandardAdditions = true;
  app.displayDialog('无法打开浏览器。可复制以下地址查看发布页。\n\n' + url,
    {withTitle:'VRS 更新', buttons:['关闭'], defaultButton:'关闭'});
}
// The downloaded command is never passed to a shell by the updater. Only the
// trusted local staging helper runs here. Launch Services handles user approval.
function updateStage(resources, best, c, dir, mode) {
  if (!VRSUpdate.canInstall(best, c)) throw new Error('Invalid release');
  var task = $.NSTask.alloc.init, pipe = $.NSPipe.pipe, hash = best.digest.slice(7);
  task.launchPath = '/bin/bash';
  task.arguments = $([resources + '/stage-update.sh', best.downloadURL,
    best.version, String(best.size), hash, mode]);
  task.standardOutput = pipe;
  task.standardError = $.NSFileHandle.fileHandleWithNullDevice;
  task.launch;
  var data = pipe.fileHandleForReading.readDataToEndOfFile;
  task.waitUntilExit;
  if (Number(task.terminationStatus) !== 0) throw new Error('Download or verification failed');
  var path = ObjC.unwrap($.NSString.alloc.initWithDataEncoding(data, $.NSUTF8StringEncoding));
  if (path !== dir + '/Updates/' + best.version + '-' + hash + '/安装 VRS Desktop Pet.command')
    throw new Error('Unexpected installer path');
  return $.NSURL.fileURLWithPath($(path));
}
function updatePrepare(app, resources, best, c, dir) {
  try {
    app.displayNotification('正在下载并校验 ' + best.version + '。安装前会先询问你。', {withTitle:'VRS 更新'});
  } catch (ignore) {}
  var installer = updateStage(resources, best, c, dir, 'prepare');
  ObjC.import('CoreServices');
  var properties = $.NSMutableDictionary.dictionary;
  properties.setObjectForKey($.kLSQuarantineTypeWebDownload, $.kLSQuarantineTypeKey);
  properties.setObjectForKey($.NSURL.URLWithString($(best.downloadURL)), $.kLSQuarantineDataURLKey);
  properties.setObjectForKey($.NSURL.URLWithString($(best.releaseURL)), $.kLSQuarantineOriginURLKey);
  if (!installer.setResourceValueForKeyError(properties, $.NSURLQuarantinePropertiesKey, $()))
    throw new Error('Cannot record download origin');
  // Keep the original file and its authorization across cancellation and relaunch.
  // No absolute path, shell command or custom protocol is accepted from disk.
  updateWriteState(dir + '/pending-update.json', best);
}
function updatePending(dir, c) {
  try {
    var pending = updateReadJSON(dir + '/pending-update.json');
    if (VRSUpdate.canInstall(pending, c)) return pending;
  } catch (ignore) {}
  return null;
}
function updateInstalling(dir) {
  try {
    var pid = updateReadJSON(dir + '/installing.pid');
    if (typeof pid !== 'number' || !(pid > 1 && pid <= 99999999 && Math.floor(pid) === pid)) return false;
    var task = $.NSTask.alloc.init;
    task.launchPath = '/bin/kill';
    task.arguments = $(['-0', String(pid)]);
    task.standardOutput = task.standardError = $.NSFileHandle.fileHandleWithNullDevice;
    task.launch;
    task.waitUntilExit;
    return Number(task.terminationStatus) === 0;
  } catch (ignore) { return false; }
}
function updateSettings() {
  var paths = ['com.apple.settings.PrivacySecurity.extension', 'com.apple.preference.security?General'];
  for (var i = 0; i < paths.length; i++) {
    try {
      if ($.NSWorkspace.sharedWorkspace.openURL($.NSURL.URLWithString($('x-apple.systempreferences:' + paths[i])))) return true;
    } catch (ignore) {}
  }
  return false;
}
// AppKit waits for an explicit choice, independent of Apple Event timeouts.
// Do not bring the prompt in front of System Settings when opening that pane.
function updatePrompt(best, c, retry, settings) {
  var app = $.NSApplication.sharedApplication;
  app.setActivationPolicy($.NSApplicationActivationPolicyAccessory);
  var alert = $.NSAlert.alloc.init;
  alert.messageText = $(retry ? '继续安装 VRS ' + best.version + '？' : 'VRS ' + best.version + ' 已下载并校验');
  var text = retry ?
    '如果安装器已打开，请在安装器中完成安装。\n\n如果 macOS 拦截了「安装 VRS Desktop Pet.command」，请在系统设置的「隐私与安全性」中确认来源并允许打开。授权后回到这里，点「继续安装」。' :
    '当前版本 ' + c.version + '　安装包约 ' + Math.ceil(best.size / 1048576) + ' MB\n\n' + VRSUpdate.notes(best.notes);
  text += '\n\n等待时可以照常使用桌宠。稍后可在菜单栏 VRS 中点「继续安装」，无需重新下载。';
  alert.addButtonWithTitle($(retry ? '继续安装' : '立即安装'));
  alert.addButtonWithTitle($('前往隐私与安全性'));
  alert.addButtonWithTitle($('稍后安装')).keyEquivalent = $('\u001b');
  var opened = settings && updateSettings();
  if (settings && !opened) text = '无法打开设置，请手动进入「系统设置」里的「隐私与安全性」。\n\n' + text;
  alert.informativeText = $(text);
  if (!opened) app.activateIgnoringOtherApps(true);
  return Number(alert.runModal);
}
function updateOffer(app, resources, best, c, dir, resume) {
  var retry = resume, settings = false, prepare = !resume;
  while (true) {
    if (updateInstalling(dir)) return;
    if (prepare) {
      try {
        updatePrepare(app, resources, best, c, dir);
      } catch (failure) {
        var action = app.displayDialog('未能下载、校验或保存安装包。当前版本保持不变。请从菜单栏重新检查更新。',
          {withTitle:'VRS 更新未完成', buttons:['关闭','查看发布页'], defaultButton:'关闭'});
        if (action.buttonReturned === '查看发布页') updateOpen(best.releaseURL);
        return;
      }
      prepare = false;
      retry = false;
    }
    var choice = updatePrompt(best, c, retry, settings);
    settings = choice === 1001;
    if (settings) { retry = true; continue; }
    if (choice !== 1000 || updateInstalling(dir)) return;
    // Always recheck the ZIP and both files offline after waiting for a user.
    // Never reset quarantine or replace a valid, previously authorized command.
    var installer;
    try {
      installer = updateStage(resources, best, c, dir, 'verify');
    } catch (invalid) {
      var repair = app.displayDialog('安装文件已缺失或校验失败，未启动安装。是否重新准备安装包？',
        {withTitle:'VRS 更新未完成', buttons:['关闭','重新下载'], defaultButton:'关闭'});
      if (repair.buttonReturned !== '重新下载') return;
      prepare = true;
      continue;
    }
    if (updateInstalling(dir)) return;
    try {
      if ($.NSWorkspace.sharedWorkspace.openURL(installer)) {
        // Launch Services may accept a request before Gatekeeper blocks it.
        // Probe briefly for startup only. Authorization itself has no deadline.
        for (var i = 0; i < 8; i++) {
          if (updateInstalling(dir)) return;
          delay(0.25);
        }
      }
    } catch (blocked) {}
    retry = true;
  }
}
function run(argv) {
  var resume = argv[0] === 'resume', manual = resume || argv[0] === 'manual', app = Application.currentApplication();
  app.includeStandardAdditions = true;
  var resources = String(argv[1] || ''), c = null;
  try {
    c = VRSUpdate.config(updateReadJSON(resources + '/update-config.json'));
    var dir = ObjC.unwrap($.NSHomeDirectory()) + '/Library/Application Support/VRS-Desktop';
    $.NSFileManager.defaultManager.createDirectoryAtPathWithIntermediateDirectoriesAttributesError($(dir), true, $(), $());
    var path = dir + '/update-state.json', s = updateReadState(path), now = Date.now();
    var pending = updatePending(dir, c);
    if (resume) {
      if (!pending) {
        app.displayDialog('没有可继续安装的更新，请从菜单栏重新检查更新。',
          {withTitle:'VRS 更新', buttons:['好'], defaultButton:'好'});
        return;
      }
      updateWriteState(path, VRSUpdate.defer(s, pending.version, now, c));
      updateOffer(app, resources, pending, c, dir, true);
      return;
    }
    if (!VRSUpdate.shouldRequest(s, now, manual)) return;
    s.lastAttempt = now;
    updateWriteState(path, s);
    var best = VRSUpdate.select(updateReleases(c), c);
    if (!best) {
      if (manual) app.displayDialog('发布页暂时没有适用的 Mac 安装包。\n当前版本为 ' + c.version + '。',
        {withTitle:'VRS 检查更新', buttons:['好'], defaultButton:'好'});
      return;
    }
    if (VRSUpdate.compare(best.version, c.version) <= 0) {
      if (manual) app.displayDialog('当前版本 ' + c.version + '，没有可用的新版本。',
        {withTitle:'VRS 检查更新', buttons:['好'], defaultButton:'好'});
      return;
    }
    if (!VRSUpdate.shouldPrompt(best, c, s, now, manual)) return;
    if (!VRSUpdate.canInstall(best, c)) {
      updateWriteState(path, VRSUpdate.defer(s, best.version, now, c));
      var choice = app.displayDialog('发现 Mac 新版本 ' + best.version + '\n当前版本 ' + c.version + '\n\n' +
        VRSUpdate.notes(best.notes) + '\n\n此版本缺少可验证的更新信息。请查看 GitHub 发布页，VRS 不会自动打开安装程序。',
        {withTitle:'VRS 有新版本',buttons:['稍后提醒','查看发布页'],defaultButton:'查看发布页',cancelButton:'稍后提醒'});
      if (choice.buttonReturned === '查看发布页') updateOpen(best.releaseURL);
      return;
    }
    updateWriteState(path, VRSUpdate.defer(s, best.version, now, c));
    var cached = pending && pending.downloadURL === best.downloadURL &&
      pending.digest === best.digest && pending.size === best.size;
    updateOffer(app, resources, best, c, dir, !!cached);
  } catch (e) {
    if (Number(e.errorNumber) === -128 || Number(e.number) === -128 || /\(-128\)/.test(String(e))) return;
    if (manual) {
      var reply = app.displayDialog('暂时无法检查更新。请确认可以连接 GitHub 后重试，也可以直接查看发布页。',
        {withTitle:'VRS 检查更新', buttons:['关闭','查看发布页'], defaultButton:'关闭'});
      if (reply.buttonReturned === '查看发布页' && c) updateOpen('https://github.com/' + c.repository + '/releases');
    }
  }
}
