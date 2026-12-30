
/* VRS 3.2.12. Use the same exposure sheet as the offline frame viewer.
   The clock is the host's pause-aware elapsed time, in milliseconds. */
var vrsExposure=[[420,0],[462,1],[500,2],[536,3],[571,4],[607,5],[646,6],[698,11],[812,12],[868,13],[910,14],[950,15],[987,16],[1023,17],[1066,18],[1113,19],[1165,20],[1221,21],[1769,0],[1944,8],[2259,7],[2441,8],[2606,0],[2796,9],[3161,10],[3376,9],[4336,0],[4389,22],[4431,23],[4469,24],[4504,25],[4543,26],[4584,27],[4644,28],[4729,29],[4779,30],[4821,31],[4858,32],[4893,33],[4930,34],[4971,35],[5017,36],[5069,37],[5123,38],[5445,0],[5485,50],[5521,51],[5556,52],[5596,53],[5663,54],[5708,55],[5746,56],[5792,57],[5834,58],[5879,59],[6595,0],[6785,9],[7150,10],[7365,9],[7610,0],[7785,8],[8100,7],[8282,8],[9072,0],[9128,39],[9169,40],[9209,41],[9253,42],[9314,43],[9359,44],[9398,45],[9434,46],[9476,47],[9522,48],[9576,49],[10729,0]];
function vrsCel(nowMs, hugging) {
    var t=Math.max(0,Number(nowMs)||0)%10729, i=0;
    while (i<vrsExposure.length-1 && t>=vrsExposure[i][0]) ++i;
    return (hugging?'vrs-u-':'vrs-')+vrsExposure[i][1];
}
/* macOS JavaScript for Automation / AppKit adapter. */
ObjC.import('Cocoa');

function run() {
  'use strict';
  var resourceDir = ObjC.unwrap($.NSBundle.mainBundle.resourcePath);
  var readyFile = null;
  var announcedReady = false;
  if (!resourceDir) throw new Error('Missing app resource directory');
  function readText(path) {
    var error = $();
    var value = $.NSString.stringWithContentsOfFileEncodingError(path, $.NSUTF8StringEncoding, error);
    if (!value || ObjC.unwrap(value) == null) throw new Error('Cannot read ' + path);
    return ObjC.unwrap(value);
  }
  var engineScope = {};
  Function(readText(resourceDir + '/engine.js').replace(
    "typeof globalThis !== 'undefined' ? globalThis : this", 'this')).call(engineScope);
  var engine = new engineScope.PetEngine(Date.now());
  var osScope = {};
  Function(readText(resourceDir + '/os-core.js').replace(
    "typeof globalThis !== 'undefined' ? globalThis : this", 'this')).call(osScope);
  Function(readText(resourceDir + '/os-ui.js').replace(
    "typeof globalThis !== 'undefined' ? globalThis : this", 'this')).call(osScope);
  var frames = JSON.parse(readText(resourceDir + '/frames.json'));
  var app = $.NSApplication.sharedApplication;
  app.setActivationPolicy($.NSApplicationActivationPolicyAccessory);
  var defaults = $.NSUserDefaults.alloc.initWithSuiteName('local.vrs.asaijun.desktop-pet');
  var idleItems = [];
  engine.daily.choose(Number(defaults.integerForKey('shunIdleStyle')));
  var companionPreference = defaults.objectForKey('companionsEnabled');
  if (companionPreference && ObjC.unwrap(companionPreference) != null) {
    engine.companionsEnabled = !!defaults.boolForKey('companionsEnabled');
  }
  ['specialsEnabled', 'napEnabled'].forEach(function (key) {
    var pref = defaults.objectForKey(key);
    if (pref && ObjC.unwrap(pref) != null) engine[key] = !!defaults.boolForKey(key);
  });
  var logicalWidth = frames.logicalWidth, logicalHeight = frames.logicalHeight;
  // Keep old preset IDs in preferences, including widths rounded by AppKit.
  var smallWidth = 206.25;
  function restorePreset(width) {
    if (Math.abs(width - 150) < 2 || Math.abs(width - 175) < 2 || Math.abs(width - 195) < 2 ||
        Math.abs(width - smallWidth) < 1) return smallWidth;
    if (Math.abs(width - 250) < 3 || Math.abs(width - 292) < 3 || Math.abs(width - 343.75) < 1) return 343.75;
    if (Math.abs(width - 320) < 3 || Math.abs(width - 440) < 1) return 440;
    return Math.max(smallWidth, Math.min(550, width));
  }
  function displayWidth(preset) {
    var factor = preset === smallWidth ? 1 : preset === 343.75 ? 1.45 : preset === 440 ? 1.85 : 0;
    if (!factor) return preset;
    // Both daily idles have 608 visible rows at 5% opacity. This scale applies
    // to the entire logical stage, including the older cropped animations.
    var idle = frames.states.daily_plain_rest;
    return 149 * factor * logicalWidth * idle.crop[3] / (608 * idle.dest[3]);
  }
  var presetWidth = restorePreset(Number(defaults.doubleForKey('width')) || 343.75);
  var width = displayWidth(presetWidth);
  var height = width * logicalHeight / logicalWidth;
  var window, view, timer, handler, menu, statusItem, osRuntime, osToggleItem;
  var images = {}, press = null, lastDragX = 0, lastPose = null;
  var stopped = false, familyItem = null, familyMenuState = '';
  function refreshFamilyItem(now) {
    var open = engine.birthdayOpen(now);
    var state = open ? (engine.family ? 'playing' : engine.familyEligible(now) && !press ? 'ready' : 'busy') : 'closed';
    if (!familyItem || state === familyMenuState) return;
    familyMenuState = state;
    familyItem.title = state === 'playing' ? '正在拍全家福…' : open ? '送他一份生日礼物 · 全家福' : '生日全家福 · 6 月 17 日开放';
    familyItem.enabled = state === 'ready';
  }

  ['vrs-', 'vrs-u-'].forEach(function (prefix) {
    var ref = frames.files[prefix === 'vrs-u-' ? 'daily_hug_rest' : 'daily_plain_rest'];
    for (var i = 0; i < 60; i++) {
      var key = prefix + i;
      frames.files[key] = {file:key + '.png', width:ref.width, height:ref.height};
    }
  });
  Object.keys(frames.files).forEach(function (key) {
    var image = $.NSImage.alloc.initWithContentsOfFile(resourceDir + '/assets/' + frames.files[key].file);
    if (!image || ObjC.unwrap(image) == null) throw new Error('Missing image: ' + frames.files[key].file);
    image.size = $.NSMakeSize(frames.files[key].width, frames.files[key].height);
    images[key] = image;
  });
  function save() {
    if (!window) return;
    var r = window.frame;
    defaults.setDoubleForKey(r.origin.x, 'x');
    defaults.setDoubleForKey(r.origin.y, 'y');
    defaults.setDoubleForKey(presetWidth, 'width');
    defaults.setBoolForKey(true, 'hasPosition');
    defaults.setIntegerForKey(engine.daily.style, 'shunIdleStyle');
    defaults.setBoolForKey(engine.companionsEnabled, 'companionsEnabled');
    defaults.setBoolForKey(engine.specialsEnabled, 'specialsEnabled');
    defaults.setBoolForKey(engine.napEnabled, 'napEnabled');
    if (osRuntime) osRuntime.save();
    defaults.synchronize;
  }
  function screenAt(x, y) {
    var screens = $.NSScreen.screens;
    for (var i = 0; i < Number(screens.count); i++) {
      var s = screens.objectAtIndex(i), r = s.frame;
      if (x >= r.origin.x && x < r.origin.x + r.size.width &&
          y >= r.origin.y && y < r.origin.y + r.size.height) return s;
    }
    return $.NSScreen.mainScreen;
  }
  function fitOrigin(x, y, w, h, screen) {
    var r = screen.visibleFrame;
    return $.NSMakePoint(
      Math.max(r.origin.x, Math.min(r.origin.x + r.size.width - w, x)),
      Math.max(r.origin.y, Math.min(r.origin.y + r.size.height - h, y)));
  }
  function resetPosition() {
    var r = $.NSScreen.mainScreen.visibleFrame;
    window.setFrameOrigin($.NSMakePoint(r.origin.x + r.size.width - width - 32, r.origin.y + 22));
    window.orderFrontRegardless;
    if (osRuntime && osRuntime.active(Date.now())) osRuntime.position();
    save();
  }
  function resize(newWidth) {
    var r = window.frame, cx = r.origin.x + r.size.width / 2;
    presetWidth = newWidth;
    width = displayWidth(presetWidth); height = width * logicalHeight / logicalWidth;
    var origin = fitOrigin(cx - width / 2, r.origin.y, width, height,
      screenAt(cx, r.origin.y + r.size.height / 2));
    window.setFrameDisplay($.NSMakeRect(origin.x, origin.y, width, height), true);
    view.setFrameSize($.NSMakeSize(width, height));
    view.needsDisplay = true;
    if (osRuntime && osRuntime.active(Date.now())) osRuntime.position();
    save();
  }
  function render() {
    var pose = lastPose || engine.pose(Date.now());
    if (pose.frame.indexOf('family') === 0 && !engine.birthdayOpen(Date.now())) pose = engine.pose(Date.now());
    lastPose = pose;
    var spec = frames.states[pose.frame] || frames.states.idle;
    var key = spec.asset;
    // Keep the engine's original state name for the menu and OS. Its idle
    // clock stops on pause and resets after a special, sleep or a U nuzzle.
    if (/^daily_(plain|hug)_(rest|up|down)$/.test(pose.frame)) {
      key = vrsCel(engine.daily.wag, pose.frame.indexOf('daily_hug_') === 0);
    }
    var image = images[key], file = frames.files[key];
    var scale = Number(view.bounds.size.width) / logicalWidth;
    var d = spec.dest, c = spec.crop;
    var top = d[1] + pose.dy, x = d[0];
    var dest = $.NSMakeRect(x * scale, (logicalHeight - top - d[3]) * scale,
      d[2] * scale, d[3] * scale);
    var src = $.NSMakeRect(c[0], file.height - c[1] - c[3], c[2], c[3]);
    $.NSGraphicsContext.saveGraphicsState;
    $.NSColor.clearColor.set;
    $.NSRectFillUsingOperation(view.bounds, $.NSCompositingOperationClear);
    var cx = logicalWidth / 2 * scale;
    var cy = (pose.hanging ? 385 : 90) * scale;
    var transform = $.NSAffineTransform.transform;
    transform.translateXByYBy(cx, cy);
    transform.rotateByDegrees(-pose.angle);
    transform.translateXByYBy(-cx, -cy);
    transform.concat;
    image.drawInRectFromRectOperationFractionRespectFlippedHints(
      dest, src, $.NSCompositingOperationSourceOver, 1, false, $());
    $.NSGraphicsContext.restoreGraphicsState;
  }
  function poseSleeping(pose) { return !!pose && pose.frame === 'sleep'; }
  function performClick(now) {
    if (engine.family) return;
    if (lastPose && lastPose.frame.indexOf('family')===0 && !engine.birthdayOpen(now)) lastPose=engine.pose(now);
    var wasSleeping = poseSleeping(lastPose);
    var hadSpecial = !!engine.special;
    var serialBefore = Number(engine.specialSerial || 0);
    engine.click(now);
    if (engine.family) return;
    if (!osRuntime || !osRuntime.enabled) return;
    if (hadSpecial) return; // A response click belongs to the same special interaction: no second OS.
    if (wasSleeping) { osRuntime.requestWake(); return; }
    if (Number(engine.specialSerial || 0) !== serialBefore && engine.special) return; // coax OS is observed once by the runtime.
    osRuntime.handleTap(now, engine.action === 'annoyed');
  }
  function osContext(now) {
    var p = lastPose || engine.pose(Date.now());
    var sleeping = poseSleeping(p);
    return {
      paused: !!engine.paused,
      birthdayOpen: engine.birthdayOpen(now),
      family: engine.family,
      dragging: !!engine.dragging,
      sleeping: sleeping,
      special: engine.special || null,
      specialSerial: Number(engine.specialSerial || 0),
      companion: engine.companion || null,
      companionSerial: Number(engine.companionSerial || 0),
      idleEligible: !engine.family && !sleeping && !engine.dragging && !engine.special && !engine.companion && !engine.action && !engine.demoState
    };
  }
  function touchDown(event) {
    var now = Date.now(), p = $.NSEvent.mouseLocation, r = window.frame;
    if (Number(event.modifierFlags) & Number($.NSEventModifierFlagControl)) {
      $.NSMenu.popUpContextMenuWithEventForView(menu, event, view); return;
    }
    if (engine.family) { press=null; return; }
    // Resolve click versus drag on release/movement; do not erase an active sequence here.
    press = {x:p.x, y:p.y, wx:r.origin.x, wy:r.origin.y, dragged:false};
    lastDragX = p.x;
  }
  function touchDrag() {
    if (!press || engine.family) return;
    var p = $.NSEvent.mouseLocation, dx = p.x - press.x, dy = p.y - press.y;
    if (!press.dragged && dx * dx + dy * dy > 16) {
      press.dragged = true;
      engine.startDrag(Date.now());
      if (osRuntime) osRuntime.requestDrag();
    }
    if (press.dragged) {
      engine.dragBy(p.x - lastDragX); lastDragX = p.x;
      window.setFrameOrigin($.NSMakePoint(press.wx + dx, press.wy + dy));
      view.needsDisplay = true;
    }
  }
  function touchUp() {
    if (!press) return;
    if (press.dragged) {
      engine.endDrag(Date.now());
      var p = $.NSEvent.mouseLocation, r = window.frame;
      window.setFrameOrigin(fitOrigin(r.origin.x, r.origin.y, width, height, screenAt(p.x,p.y)));
      save();
    } else performClick(Date.now());
    press = null;
    view.needsDisplay = true;
  }

  ObjC.registerSubclass({
    name:'AsaiJunPetView', superclass:'NSView',
    methods:{
      'isOpaque':function(){return false;},
      'acceptsFirstMouse:':function(){return true;},
      'drawRect:':function(){render();},
      'mouseDown:':function(event){touchDown(event);},
      'mouseDragged:':function(){touchDrag();},
      'mouseUp:':function(){touchUp();},
      'rightMouseDown:':function(event){$.NSMenu.popUpContextMenuWithEventForView(menu,event,view);}
    }
  });
  ObjC.registerSubclass({
    name:'AsaiJunPetHandler', superclass:'NSObject',
    methods:{
      'tick:':{types:['void',['id']], implementation:function(){
        if (!announcedReady && readyFile) {
          announcedReady = true;
          $(String($.NSProcessInfo.processInfo.processIdentifier)).writeToFileAtomicallyEncodingError(
            readyFile, true, $.NSUTF8StringEncoding, $());
        }
        var now = Date.now();
        var previousFrame = lastPose && lastPose.frame;
        lastPose = engine.pose(now, !!press);
        refreshFamilyItem(now);
        if (osRuntime) osRuntime.update(now, osContext(now));
        if (!stopped && (!engine.paused || (previousFrame && previousFrame.indexOf('family')===0 && lastPose.frame !== previousFrame))) view.needsDisplay = true;
      }},
      'choose:':{types:['void',['id']], implementation:function(sender){
        var tag = Number(sender.tag), now = Date.now();
        if (engine.family && [1,2,3,4,11,40,41,42,43,50,51,52,53].indexOf(tag)!==-1) return;
        if (tag >= 60 && tag <= 62) {
          engine.daily.choose(tag - 60);
          idleItems.forEach(function (entry, i) { entry.state = i === engine.daily.style ? 1 : 0; });
          if (lastPose && lastPose.frame.indexOf('daily_') === 0 && !engine.paused) {
            lastPose = engine.pose(now, !!press);
          }
          save();
        }
        if (tag === 53 && !press) engine.startFamily('menu',now);
        if (tag === 1) performClick(now);
        if (tag === 2) engine.nap(now);
        if (tag === 3) {engine.wake(now);}
        if (tag === 4) {engine.show('annoyed',now);if(osRuntime)osRuntime.requestRapidDemo();}
        if (tag === 14) {if(osRuntime){sender.state=osRuntime.toggle()?1:0;}}
        if (tag === 10) {engine.togglePause(now);sender.title = engine.paused ? '继续动画' : '暂停动画';}
        if (tag === 11) {engine.napEnabled = !engine.napEnabled;sender.state = engine.napEnabled ? 1 : 0;engine.wake(now);save();}
        if (tag === 12) {
          engine.setCompanionsEnabled(!engine.companionsEnabled, now);
          sender.state = engine.companionsEnabled ? 1 : 0;
          save();
        }
        if (tag === 13) {
          engine.setSpecialsEnabled(!engine.specialsEnabled, now);
          sender.state = engine.specialsEnabled ? 1 : 0; save();
        }
        if (tag >= 50 && tag <= 52) engine.interactSpecial(['gaze','coax','omamori'][tag-50], now);
        if (tag === 20) resize(smallWidth);
        if (tag === 21) resize(343.75);
        if (tag === 22) resize(440);
        if (tag === 30) resetPosition();
        if (tag >= 40 && tag <= 43) engine.interactWith(['snake','rabbit','spider','chinchilla'][tag-40],now);
        if (tag === 99) {stopped=true;save();if(osRuntime)osRuntime.hide();timer.invalidate;app.terminate($());}
        view.needsDisplay = true;
      }}
    }
  });

  handler = $.AsaiJunPetHandler.alloc.init;
  window = $.NSPanel.alloc.initWithContentRectStyleMaskBackingDefer(
    $.NSMakeRect(0,0,width,height), $.NSWindowStyleMaskBorderless | $.NSWindowStyleMaskNonactivatingPanel,
    $.NSBackingStoreBuffered, false);
  window.title = '浅井骏';
  window.opaque = false;
  window.backgroundColor = $.NSColor.clearColor;
  window.hasShadow = false;
  window.level = $.NSFloatingWindowLevel;
  window.hidesOnDeactivate = false;
  window.floatingPanel = true;
  window.releasedWhenClosed = false;
  window.collectionBehavior = $.NSWindowCollectionBehaviorCanJoinAllSpaces |
    $.NSWindowCollectionBehaviorFullScreenAuxiliary | $.NSWindowCollectionBehaviorIgnoresCycle;
  view = $.AsaiJunPetView.alloc.initWithFrame($.NSMakeRect(0,0,width,height));
  view.autoresizingMask = $.NSViewWidthSizable | $.NSViewHeightSizable;
  window.contentView = view;
  osRuntime = new osScope.AsaiJunOSRuntime(osScope.AsaiJunOS, defaults, window,
    function(){return width;}, function(){return height;});

  menu = $.NSMenu.alloc.initWithTitle('浅井骏');
  menu.autoenablesItems = false;
  function item(title, tag, checked) {
    var m = $.NSMenuItem.alloc.initWithTitleActionKeyEquivalent(title,'choose:','');
    m.target = handler; m.tag = tag;
    if (checked) m.state = 1;
    menu.addItem(m);
    return m;
  }
  var title = $.NSMenuItem.alloc.initWithTitleActionKeyEquivalent('浅井骏 · v0.4.5 双待机',$(),'');
  title.enabled = false;menu.addItem(title);
  menu.addItem($.NSMenuItem.separatorItem);
  ['普通待机','抱 U 待机','随机切换'].forEach(function (name, i) {
    idleItems.push(item(name, 60 + i, i === engine.daily.style));
  });
  menu.addItem($.NSMenuItem.separatorItem);
  osToggleItem=item('OS自动弹出',14,osRuntime.enabled);
  menu.addItem($.NSMenuItem.separatorItem);
  item('摸摸他',1);item('让他睡一会儿',2);item('叫醒',3);item('看他微微不爽',4);
  menu.addItem($.NSMenuItem.separatorItem);
  item('和小蛇玩一会儿',40);item('抱抱垂耳兔',41);item('看看手上的蜘蛛',42);item('摸摸龙猫',43);
  item('待机时和宠物玩',12,engine.companionsEnabled);
  menu.addItem($.NSMenuItem.separatorItem);
  item('让他看着你',50);item('看看装委屈',51);item('结缘御守许愿',52);
  familyItem=item('生日全家福 · 6 月 17 日开放',53);
  refreshFamilyItem(Date.now());
  item('自动触发专属互动',13,engine.specialsEnabled);
  menu.addItem($.NSMenuItem.separatorItem);
  item('缩小',20);item('恢复默认大小',21);item('放大',22);
  menu.addItem($.NSMenuItem.separatorItem);
  item('久置后直接入睡',11,engine.napEnabled);item('暂停动画',10);item('回到屏幕右下角',30);
  menu.addItem($.NSMenuItem.separatorItem);item('退出浅井骏',99);
  statusItem = null; // VRS 合并版由主程序统一提供菜单栏入口。

  if (defaults.boolForKey('hasPosition')) {
    var sx = Number(defaults.doubleForKey('x')), sy = Number(defaults.doubleForKey('y'));
    window.setFrameOrigin(fitOrigin(sx,sy,width,height,screenAt(sx+width/2,sy+height/2)));
  } else resetPosition();
  lastPose = engine.pose(Date.now());
  if (osRuntime) osRuntime.update(Date.now(), osContext(Date.now()));
  timer = $.NSTimer.timerWithTimeIntervalTargetSelectorUserInfoRepeats(1/30,handler,'tick:',$(),true);
  $.NSRunLoop.mainRunLoop.addTimerForMode(timer,$.NSRunLoopCommonModes);
  window.orderFrontRegardless;
  app.run;
}
