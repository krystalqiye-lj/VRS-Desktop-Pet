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
function downloadUpdate(resources, best, config) {
  if (!VRSUpdate.canInstall(best, config)) throw new Error('No verified release');
  var task = $.NSTask.alloc.init, pipe = $.NSPipe.pipe;
  task.launchPath = '/bin/bash';
  task.arguments = $([resources + '/stage-update.sh', best.downloadURL,
    best.version, String(best.size), best.digest.slice(7)]);
  task.standardOutput = pipe;
  task.standardError = $.NSFileHandle.fileHandleWithNullDevice;
  task.launch;
  var data = pipe.fileHandleForReading.readDataToEndOfFile;
  task.waitUntilExit;
  if (Number(task.terminationStatus) !== 0) throw new Error('Download or verification failed');
  var path = ObjC.unwrap($.NSString.alloc.initWithDataEncoding(data, $.NSUTF8StringEncoding));
  if (!path || path[0] !== '/' || !/\/VRS-update\.[a-zA-Z0-9]+\/安装 VRS Desktop Pet\.command$/.test(path))
    throw new Error('Invalid installer path');
  try {
    // Leave opening the installer and any system prompts to Launch Services.
    var installer = $.NSURL.fileURLWithPath($(path));
    ObjC.import('CoreServices');
    var properties = $.NSMutableDictionary.dictionary;
    properties.setObjectForKey($.kLSQuarantineTypeWebDownload, $.kLSQuarantineTypeKey);
    properties.setObjectForKey($.NSURL.URLWithString($(best.downloadURL)), $.kLSQuarantineDataURLKey);
    properties.setObjectForKey($.NSURL.URLWithString($(best.releaseURL)), $.kLSQuarantineOriginURLKey);
    if (!installer.setResourceValueForKeyError(properties, $.NSURLQuarantinePropertiesKey, $()))
      throw new Error('Cannot record download origin');
    if (!$.NSWorkspace.sharedWorkspace.openURL(installer)) throw new Error('Cannot open installer');
  } catch (error) {
    // Remove only the two files created by this attempt, never the parent directory tree.
    var fm = $.NSFileManager.defaultManager;
    fm.removeItemAtPathError($(path), $());
    fm.removeItemAtPathError($(path.slice(0, path.lastIndexOf('/') + 1) + 'VRS-Payload.tar.gz'), $());
    throw error;
  }
}
function run(argv) {
  var manual = argv[0] === 'manual', app = Application.currentApplication();
  app.includeStandardAdditions = true;
  var resources = String(argv[1] || ''), c = null;
  try {
    c = VRSUpdate.config(updateReadJSON(resources + '/update-config.json'));
    var dir = ObjC.unwrap($.NSHomeDirectory()) + '/Library/Application Support/VRS-Desktop';
    $.NSFileManager.defaultManager.createDirectoryAtPathWithIntermediateDirectoriesAttributesError($(dir), true, $(), $());
    var path = dir + '/update-state.json', s = updateReadState(path), now = Date.now();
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
    // Persist before showing the dialog, including when it is closed or the app is restarted.
    updateWriteState(path, VRSUpdate.defer(s, best.version, now, c));
    var verified = VRSUpdate.canInstall(best, c);
    var message = '发现 Mac 新版本 ' + best.version + '\n当前版本 ' + c.version +
      '\n安装包约 ' + Math.ceil(best.size / 1048576) + ' MB\n\n' + VRSUpdate.notes(best.notes) +
      (verified ? '\n\n确认后，VRS 会在后台下载并校验更新，再通过 macOS 打开安装程序。更新会保留原有设置。' :
        '\n\n此版本缺少可验证的更新信息。请查看 GitHub 发布页，VRS 不会自动打开安装程序。');
    var choice = app.displayDialog(message, {withTitle:'VRS 有新版本',
      buttons:verified ? ['稍后提醒','查看发布页','下载并安装'] : ['稍后提醒','查看发布页'],
      defaultButton:verified ? '下载并安装' : '查看发布页', cancelButton:'稍后提醒'});
    if (choice.buttonReturned === '查看发布页') updateOpen(best.releaseURL);
    if (verified && choice.buttonReturned === '下载并安装') {
      try {
        app.displayNotification('正在下载 ' + best.version + '，校验通过后将打开安装程序。', {withTitle:'VRS 更新'});
      } catch (ignore) {}
      try {
        downloadUpdate(resources, best, c);
      } catch (failure) {
        var action = app.displayDialog('未能完成下载、校验或打开安装程序。当前版本保持不变。可从菜单栏重新检查更新。',
          {withTitle:'VRS 更新未完成', buttons:['关闭','查看发布页'], defaultButton:'关闭'});
        if (action.buttonReturned === '查看发布页') updateOpen(best.releaseURL);
      }
    }
  } catch (e) {
    if (Number(e.errorNumber) === -128 || Number(e.number) === -128 || /\(-128\)/.test(String(e))) return;
    if (manual) {
      var reply = app.displayDialog('暂时无法检查更新。请确认可以连接 GitHub 后重试，也可以直接查看发布页。',
        {withTitle:'VRS 检查更新', buttons:['关闭','查看发布页'], defaultButton:'关闭'});
      if (reply.buttonReturned === '查看发布页' && c) updateOpen('https://github.com/' + c.repository + '/releases');
    }
  }
}
