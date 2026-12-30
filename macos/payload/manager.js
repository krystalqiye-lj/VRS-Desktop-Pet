/* VRS Desktop Pet merged manager v3.2.14. macOS JXA / AppKit.
   Startup behavior: show a character selector first; do not auto-launch all five.
   State is stored in a tiny text file, not NSUserDefaults. */
ObjC.import('Cocoa');

var vrsApp = null, vrsStatus = null, vrsMenu = null, vrsController = null, vrsTimer = null;
var vrsItems = {}, vrsStarted = false, vrsLogFile = null, vrsStateFile = null;
var vrsEnabled = {heye:false, asai:false, kwon:false, cui:false, chi:false};

var VRS_CHARACTERS = [
  {key:'heye', name:'何晔', bundle:'com.vrs.desktop.merged.heye', file:'HeYe.app'},
  {key:'asai', name:'浅井骏', bundle:'com.vrs.desktop.merged.asai', file:'AsaiShun.app'},
  {key:'kwon', name:'权时焕', bundle:'com.vrs.desktop.merged.kwon', file:'Kwon.app'},
  {key:'cui', name:'崔在熙', bundle:'com.vrs.desktop.merged.cui', file:'CuiJaehee.app'},
  {key:'chi', name:'池允昌', bundle:'com.vrs.desktop.merged.chi', file:'ChiYunChang.app'}
];

function vrsBundlePath() { return ObjC.unwrap($.NSBundle.mainBundle.bundlePath); }
function vrsInitFiles() {
  try {
    var home = ObjC.unwrap($.NSHomeDirectory());
    var logDir = home + '/Library/Logs/VRS-Desktop-Pet';
    var stateDir = home + '/Library/Application Support/VRS-Desktop';
    var fm = $.NSFileManager.defaultManager;
    fm.createDirectoryAtPathWithIntermediateDirectoriesAttributesError($(logDir), true, $(), $());
    fm.createDirectoryAtPathWithIntermediateDirectoriesAttributesError($(stateDir), true, $(), $());
    vrsLogFile = logDir + '/manager.log';
    vrsStateFile = stateDir + '/manager-state.txt';
  } catch(ignore) {}
}
function vrsLog(msg) {
  try {
    if (!vrsLogFile) return;
    var line = new Date().toISOString() + '  ' + String(msg) + '\n';
    var fm=$.NSFileManager.defaultManager;
    if (!fm.fileExistsAtPath($(vrsLogFile))) $(line).writeToFileAtomicallyEncodingError($(vrsLogFile), true, $.NSUTF8StringEncoding, $());
    else {
      var h=$.NSFileHandle.fileHandleForWritingAtPath($(vrsLogFile));
      h.seekToEndOfFile; h.writeData($(line).dataUsingEncoding($.NSUTF8StringEncoding)); h.closeFile;
    }
  } catch(ignore) {}
}
function vrsLoadState() {
  try {
    if (!vrsStateFile || !$.NSFileManager.defaultManager.fileExistsAtPath($(vrsStateFile))) return;
    var s = $.NSString.stringWithContentsOfFileEncodingError($(vrsStateFile), $.NSUTF8StringEncoding, $());
    if (!s) return;
    var text = ObjC.unwrap(s);
    String(text).split(/\r?\n/).forEach(function(line){
      var p=line.split('='); if(p.length!==2) return;
      if(Object.prototype.hasOwnProperty.call(vrsEnabled,p[0])) vrsEnabled[p[0]]=(p[1]==='1');
    });
  } catch(e) { vrsLog('state read failed '+String(e)); }
}
function vrsSaveState() {
  try {
    if (!vrsStateFile) return;
    var lines=[];
    VRS_CHARACTERS.forEach(function(c){lines.push(c.key+'='+(vrsEnabled[c.key]?'1':'0'));});
    $(lines.join('\n')+'\n').writeToFileAtomicallyEncodingError($(vrsStateFile), true, $.NSUTF8StringEncoding, $());
  } catch(e) { vrsLog('state write failed '+String(e)); }
}
function vrsHelperPath(c) { return vrsBundlePath() + '/Contents/Helpers/' + c.file; }
function vrsApps(c) { return $.NSRunningApplication.runningApplicationsWithBundleIdentifier($(c.bundle)); }
function vrsRunning(c) { try { return Number(vrsApps(c).count) > 0; } catch(e) { return false; } }
function vrsLaunch(c) {
  var path = vrsHelperPath(c);
  if (!$.NSFileManager.defaultManager.fileExistsAtPath($(path))) { vrsLog('missing helper '+c.name+' '+path); return false; }
  var task = $.NSTask.alloc.init;
  task.launchPath = '/usr/bin/open';
  task.arguments = $(['-n', path]);
  try { task.launch; vrsLog('launch requested '+c.name); return true; }
  catch(e) { vrsLog('launch failed '+c.name+' '+String(e)); return false; }
}
function vrsQuit(c) {
  try {
    var apps=vrsApps(c), i;
    for(i=0;i<Number(apps.count);i++) try { apps.objectAtIndex(i).terminate; } catch(ignore) {}
  } catch(ignore2) {}
}
function vrsRefreshMenu() {
  VRS_CHARACTERS.forEach(function(c){
    var item=vrsItems[c.key]; if(!item)return;
    var running=vrsRunning(c);
    item.state=running?1:0;
    item.title=(running?'关闭 ':'打开 ')+c.name;
  });
}
function vrsItem(title, actionable, represented) {
  var item=$.NSMenuItem.alloc.initWithTitleActionKeyEquivalent($(title), actionable?'choose:':$(), $(''));
  if(actionable){ item.target=vrsController; item.representedObject=$(represented); }
  else item.enabled=false;
  vrsMenu.addItem(item); return item;
}
function vrsShowHelp() {
  var a=$.NSAlert.alloc.init;
  a.messageText=$('VRS Desktop Pet');
  a.informativeText=$('启动时会先让你选择今天想开启的角色，不再默认五个人一起出现。\n\n之后可随时从菜单栏 VRS → 选择角色… 增减角色。五个人仍是独立窗口，可以分别移动、调整大小，并保留各自互动。\n\nOS 气泡公共规格为 320×82，统一字号、内边距与显示节奏。');
  a.addButtonWithTitle($('知道了'));
  vrsApp.activateIgnoringOtherApps(true); a.runModal;
}
function vrsApplySelection(checks) {
  VRS_CHARACTERS.forEach(function(c){
    var selected = Number(checks[c.key].state) === 1;
    vrsEnabled[c.key] = selected;
    if(selected){ if(!vrsRunning(c)) vrsLaunch(c); }
    else { if(vrsRunning(c)) vrsQuit(c); }
  });
  vrsSaveState();
  vrsRefreshMenu();
}
function vrsShowSelector() {
  try {
    var a=$.NSAlert.alloc.init;
    a.messageText=$('选择今天想开启的角色');
    a.informativeText=$('可以只开一个，也可以同时开多个。未勾选的角色会保持关闭。之后可从菜单栏 VRS 随时重新选择。');

    var view=$.NSView.alloc.initWithFrame($.NSMakeRect(0,0,300,170));
    var checks={};
    var startY=138;
    VRS_CHARACTERS.forEach(function(c,idx){
      var b=$.NSButton.alloc.initWithFrame($.NSMakeRect(12,startY-(idx*30),260,24));
      b.buttonType=3; // NSSwitchButton, kept numeric for broad macOS compatibility.
      b.title=$(c.name);
      b.state=vrsEnabled[c.key]?1:0;
      view.addSubview(b);
      checks[c.key]=b;
    });
    a.accessoryView=view;
    a.addButtonWithTitle($('开启选中角色'));
    a.addButtonWithTitle($('取消'));
    vrsApp.activateIgnoringOtherApps(true);
    var result=Number(a.runModal);
    if(result===1000) vrsApplySelection(checks);
    else vrsLog('selector cancelled');
  } catch(e) {
    vrsLog('selector failed '+String(e));
    var fallback=$.NSAlert.alloc.init;
    fallback.messageText=$('角色选择器没有正常打开');
    fallback.informativeText=$('请从菜单栏 VRS 中分别打开需要的角色。\n\n错误：'+String(e));
    fallback.addButtonWithTitle($('知道了'));
    vrsApp.activateIgnoringOtherApps(true); fallback.runModal;
  }
}
function vrsQuitAll(terminateManager){
  VRS_CHARACTERS.forEach(function(c){vrsQuit(c);});
  if(terminateManager){ vrsStopUpdates(); if(vrsTimer)vrsTimer.invalidate; vrsApp.terminate(null); }
}
var updateTask = null, vrsUpdateConfig = null, vrsAutoUpdate = true, vrsUpdateWasManual = false;
var vrsUpdatePreferenceFile = null, vrsNextUpdateAt = 0, vrsLastUpdateTick = 0;
var vrsUpdateItem = null, vrsAutoUpdateItem = null, vrsResumeItem = null, vrsLastBusy = null;
function vrsPendingVersion() {
  try {
    var dir = ObjC.unwrap($.NSHomeDirectory()) + '/Library/Application Support/VRS-Desktop';
    var asset = vrsReadUpdateJSON(dir + '/pending-update.json');
    if (vrsUpdateConfig && VRSUpdate.canInstall(asset, vrsUpdateConfig)) return asset.version;
  } catch (ignore) {}
  return '';
}
function vrsUpdateResources() { return vrsBundlePath() + '/Contents/Resources'; }
function vrsReadUpdateJSON(path) {
  var value = $.NSString.stringWithContentsOfFileEncodingError($(path), $.NSUTF8StringEncoding, $());
  if (!value || ObjC.unwrap(value) == null) throw new Error('Cannot read update settings');
  return JSON.parse(ObjC.unwrap(value));
}
function vrsInitUpdates() {
  try { vrsUpdateConfig = VRSUpdate.config(vrsReadUpdateJSON(vrsUpdateResources() + '/update-config.json')); }
  catch(e) { vrsLog('update configuration failed ' + String(e)); }
  vrsUpdatePreferenceFile = ObjC.unwrap($.NSHomeDirectory()) + '/Library/Application Support/VRS-Desktop/update-preferences.json';
  try {
    var prefs = vrsReadUpdateJSON(vrsUpdatePreferenceFile);
    if (typeof prefs.automatic === 'boolean') vrsAutoUpdate = prefs.automatic;
  } catch(ignore) {}
}
function vrsUpdateBusy() {
  try { return !!(updateTask && updateTask.running); } catch(ignore) { return false; }
}
function vrsRefreshUpdates() {
  var busy = vrsUpdateBusy();
  if (vrsResumeItem && busy !== vrsLastBusy) {
    // Read the manifest only on startup and when the checker finishes, not on every tick.
    if (!busy) {
      var version = vrsPendingVersion();
      vrsResumeItem.hidden = !version;
      vrsResumeItem.title = version ? '继续安装 v' + version + '…' : '继续安装…';
    }
    vrsResumeItem.enabled = !busy;
    vrsLastBusy = busy;
  }
  if (vrsUpdateItem) { vrsUpdateItem.enabled = !busy; vrsUpdateItem.title = busy ? '正在处理更新…' : '检查更新…'; }
  if (vrsAutoUpdateItem) vrsAutoUpdateItem.state = vrsAutoUpdate ? 1 : 0;
}
function vrsStopUpdates() {
  try { if (vrsUpdateBusy()) updateTask.terminate; } catch(ignore) {}
  vrsNextUpdateAt = 0;
}
function vrsToggleAutomaticUpdates() {
  vrsAutoUpdate = !vrsAutoUpdate;
  if (!vrsAutoUpdate && !vrsUpdateWasManual) vrsStopUpdates();
  try {
    var saved = $(JSON.stringify({automatic:vrsAutoUpdate})).writeToFileAtomicallyEncodingError($(vrsUpdatePreferenceFile), true, $.NSUTF8StringEncoding, $());
    if (!saved) throw new Error('Cannot save update preferences');
  } catch(e) { vrsLog('update preference write failed ' + String(e)); }
  vrsNextUpdateAt = vrsAutoUpdate ? Date.now() + 15000 : 0;
  vrsRefreshUpdates();
}
function vrsUpdateTick() {
  var now = Date.now();
  if (now < vrsLastUpdateTick && vrsAutoUpdate) vrsNextUpdateAt = now + 15000;
  vrsLastUpdateTick = now;
  vrsRefreshUpdates();
  if (vrsAutoUpdate && vrsNextUpdateAt && now >= vrsNextUpdateAt && !vrsUpdateBusy()) vrsCheckUpdate(false);
}
function vrsCheckUpdate(manual, resume) {
  if (vrsUpdateBusy()) return;
  vrsUpdateWasManual = !!manual;
  vrsNextUpdateAt = Date.now() + (vrsUpdateConfig ? vrsUpdateConfig.automaticCheckHours : 6) * 3600000;
  try {
    vrsLastBusy = null;
    updateTask = $.NSTask.alloc.init;
    updateTask.launchPath = '/usr/bin/osascript';
    updateTask.arguments = $(['-l', 'JavaScript', vrsUpdateResources() + '/check-update.js', resume ? 'resume' : (manual ? 'manual' : 'automatic'), vrsUpdateResources()]);
    updateTask.standardOutput = $.NSFileHandle.fileHandleWithNullDevice;
    updateTask.standardError = $.NSFileHandle.fileHandleWithNullDevice;
    updateTask.launch;
  } catch(e) {
    vrsLog('update launch failed ' + String(e));
    if (manual) {
      var a = $.NSAlert.alloc.init;
      a.messageText = $('无法打开更新检查');
      a.informativeText = $('请重新安装完整的 VRS 安装包后重试。');
      a.addButtonWithTitle($('好')); vrsApp.activateIgnoringOtherApps(true); a.runModal;
    }
  }
  vrsRefreshUpdates();
}
function vrsHandle(action){
  var i,c;
  if(action==='resume-update') vrsCheckUpdate(true, true);
  else if(action==='update') vrsCheckUpdate(true);
  else if(action==='auto-update') vrsToggleAutomaticUpdates();
  else if(action==='select'){
    vrsShowSelector();
  } else if(action==='all-on'){
    VRS_CHARACTERS.forEach(function(ch){vrsEnabled[ch.key]=true; if(!vrsRunning(ch))vrsLaunch(ch);}); vrsSaveState();
  } else if(action==='all-off'){
    VRS_CHARACTERS.forEach(function(ch){vrsEnabled[ch.key]=false; vrsQuit(ch);}); vrsSaveState();
  } else if(action==='help') vrsShowHelp();
  else if(action==='quit'){vrsQuitAll(true); return;}
  else if(action.indexOf('char:')===0){
    var key=action.slice(5);
    for(i=0;i<VRS_CHARACTERS.length;i++) if(VRS_CHARACTERS[i].key===key){c=VRS_CHARACTERS[i];break;}
    if(c){
      if(vrsRunning(c)){vrsEnabled[c.key]=false; vrsQuit(c);}
      else {vrsEnabled[c.key]=true; vrsLaunch(c);}
      vrsSaveState();
    }
  }
  vrsRefreshMenu();
}
function vrsAction(fn){return {types:['void',['id']],implementation:function(sender){try{fn(sender);}catch(e){vrsLog('action error '+String(e));}}};}
ObjC.registerSubclass({name:'VRSDesktopManagerControllerV110',superclass:'NSObject',methods:{
  'choose:':vrsAction(function(sender){vrsHandle(ObjC.unwrap(sender.representedObject));}),
  'tick:':vrsAction(function(){vrsRefreshMenu();vrsUpdateTick();})
}});

function run(){
  if(vrsStarted)return; vrsStarted=true;
  vrsInitFiles(); vrsLog('manager v3.2.14 run'); vrsLoadState(); vrsInitUpdates();
  vrsApp=$.NSApplication.sharedApplication;
  vrsApp.setActivationPolicy($.NSApplicationActivationPolicyAccessory);
  vrsController=$.VRSDesktopManagerControllerV110.alloc.init;
  vrsMenu=$.NSMenu.alloc.initWithTitle($('VRS')); vrsMenu.autoenablesItems=false;
  vrsItem('VRS Desktop Pet · v' + (vrsUpdateConfig ? vrsUpdateConfig.version : ObjC.unwrap($.NSBundle.mainBundle.objectForInfoDictionaryKey($('CFBundleShortVersionString')))),false,'');
  vrsMenu.addItem($.NSMenuItem.separatorItem);
  vrsItem('选择角色…',true,'select');
  vrsItem('全部打开',true,'all-on'); vrsItem('全部关闭',true,'all-off');
  vrsMenu.addItem($.NSMenuItem.separatorItem);
  VRS_CHARACTERS.forEach(function(c){vrsItems[c.key]=vrsItem('打开 '+c.name,true,'char:'+c.key);});
  vrsMenu.addItem($.NSMenuItem.separatorItem);
  vrsUpdateItem = vrsItem('检查更新…',true,'update');
  vrsResumeItem = vrsItem('继续安装…',true,'resume-update');
  vrsAutoUpdateItem = vrsItem('自动检查并下载更新',true,'auto-update');
  vrsRefreshUpdates();
  vrsItem('使用说明',true,'help'); vrsItem('退出 VRS',true,'quit');
  vrsStatus=$.NSStatusBar.systemStatusBar.statusItemWithLength($.NSVariableStatusItemLength);
  vrsStatus.button.title=$('VRS'); vrsStatus.button.toolTip=$('VRS Desktop Pet'); vrsStatus.menu=vrsMenu;
  vrsTimer=$.NSTimer.timerWithTimeIntervalTargetSelectorUserInfoRepeats(1.0,vrsController,'tick:',$(),true);
  $.NSRunLoop.mainRunLoop.addTimerForMode(vrsTimer,$.NSRunLoopCommonModes);
  vrsRefreshMenu();
  // Important: do not auto-launch characters. Always ask first.
  vrsShowSelector();
  vrsNextUpdateAt = vrsAutoUpdate ? Date.now() + 15000 : 0;
}
function idle(){return 60;}
function reopen(){
  try {
    vrsLog('manager reopen -> selector');
    vrsShowSelector();
    vrsRefreshMenu();
  } catch(e) { vrsLog('reopen failed '+String(e)); }
}
function quit(){try{vrsStopUpdates();VRS_CHARACTERS.forEach(function(c){vrsQuit(c);});if(vrsTimer)vrsTimer.invalidate;}catch(ignore){}vrsStarted=false;}
