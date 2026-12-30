/* The movement timer belongs to the host's pause-aware idle player.
   Full-size painted cels only. A cue plays once and returns to rest. */
function vrsCel(idle, now) {
    var t = now - idle.earStart;
    if (t < 0 || t >= 800) return 'vrs-0';
    if (idle.cueType === 'tail') {
        if (idle.earSide === 'left') return t < 175 ? 'vrs-8' : t < 490 ? 'vrs-7' : t < 672 ? 'vrs-8' : 'vrs-0';
        return t < 185 ? 'vrs-9' : t < 555 ? 'vrs-10' : t < 770 ? 'vrs-9' : 'vrs-0';
    }
    var cell = t < 95 ? 1 : t < 179 ? 2 : t < 359 ? 3 : t < 459 ? 2 : t < 579 ? 1 : 0;
    return 'vrs-' + (cell && idle.earSide === 'right' ? cell + 3 : cell);
}
/* macOS JavaScript for Automation. Concatenated after native-runtime.js.
 * Native AppKit, local PNG assets, no network or third-party runtime.
 * The applet host owns the Cocoa event loop; do not call NSApp.run().
 */
ObjC.import('Cocoa');

var kwon = {
    started: false, panel: null, view: null, timer: null, controller: null,
    menu: null, statusItem: null, images: {}, imageOrder: [], runtime: null, assetRoot: null,
    size: 256, hidden: false, passThrough: false, dragging: null,
    pose: { frame: 'idle', scaleX: 1, scaleY: 1, angle: 0, dx: 0, dy: 0, pivotX: 0.5, pivotY: 0.86 }, defaults: null,
    refs: [], failed: false, screenCheck: 0, menuSleeping: false,
    osEnabled: true, osPanel: null, osView: null, osLabel: null, osText: '',
    osCurrentKind: null, osAppearStart: 0, osFadeInEnd: 0, osUntil: 0, osFadeStart: 0,
    osPending: null, nextRandomOSAt: 0, tapStreak: 0, lastTapAt: -Infinity
};


function kvPictureKey(r) {
    var k = r.key, n = r.engine.normal, elapsed = n ? r.clock - n.started : 0;
    if (k === 'tail/idle--idle-1') return 'vrs-0';
    if (k === 'tail/ear-left-1--idle-2' || k === 'tail/ear-right-1--idle-2') return vrsCel(r.idle, r.clock);
    if (n && n.name === 'drop') {
        // The hanging tail passes through a diagonal and a low curl before settling.
        if (r.tail.liftCell === 3 && elapsed >= 100 && elapsed < 165) return 'tail/blink--drop-1';
        if (elapsed >= 262 && elapsed < 405) return 'tail/idle--drop-3';
    }
    if (k === 'birthday/smug--tail-4') {
        var giftAge = r.clock - r.engine.giftStart;
        if (giftAge < 3560 || giftAge >= 4040) return 'birthday/smug--middle';
    }
    return k;
}
function hgetImage(name) {
    var index=kwon.imageOrder.indexOf(name);
    if(index>=0)kwon.imageOrder.splice(index,1);
    if(!kwon.images[name]) {
        var file=/^vrs-([0-9]|10)$/.test(name)?'assets/'+name+'.png':KwonSprites.frames[name]||KwonSprites.transitions[name];
        if(!file)throw new Error('找不到画帧 '+name);
        var picture=$.NSImage.alloc.initWithContentsOfFile(kwon.assetRoot+'/'+file);
        if(!picture||picture.isNil())throw new Error('无法读取图片 '+file);
        picture.size=$.NSMakeSize(640,640);kwon.images[name]=picture;
    }
    kwon.imageOrder.push(name);
    while(kwon.imageOrder.length>32)delete kwon.images[kwon.imageOrder.shift()];
    return kwon.images[name];
}
function hbuildFrames(root) {
    kwon.assetRoot=root;
    Object.keys(KwonSprites.frames).forEach(function(name){
        if(!$.NSFileManager.defaultManager.fileExistsAtPath(root+'/'+KwonSprites.frames[name]))
            throw new Error('找不到图片 '+KwonSprites.frames[name]);
    });
    hgetImage('cat/idle');hgetImage('tail/idle--idle-1');hgetImage('tail/blink--idle-1');
}
function hprepareGift() {
    if(!hBirthday()||kwon.runtime.engine.locked())return;
    KwonSprites.birthday.frames.forEach(function(step){hgetImage('birthday/'+step.file.replace(/\.png$/,''));});
}

function hrect(rect) {
    return { x: Number(rect.origin.x), y: Number(rect.origin.y),
        width: Number(rect.size.width), height: Number(rect.size.height) };
}
function hscreens() {
    var result = [], screens = $.NSScreen.screens;
    for (var i = 0; i < Number(screens.count); i++) {
        result.push(hrect(screens.objectAtIndex(i).visibleFrame));
    }
    return result;
}
function hscreenAt(x, y) {
    var screens = hscreens(), nearest = screens[0], best = Infinity;
    for (var i = 0; i < screens.length; i++) {
        var s = screens[i];
        if (x >= s.x && x <= s.x+s.width && y >= s.y && y <= s.y+s.height) return s;
        var dx = Math.max(s.x-x, 0, x-s.x-s.width);
        var dy = Math.max(s.y-y, 0, y-s.y-s.height);
        if (dx*dx+dy*dy < best) { best = dx*dx+dy*dy; nearest = s; }
    }
    return nearest || {x:0, y:0, width:1440, height:900};
}
function hsave() {
    if (!kwon.panel || !kwon.defaults) return;
    var f = hrect(kwon.panel.frame);
    kwon.defaults.setDoubleForKey(f.x, 'kwon-x');
    kwon.defaults.setDoubleForKey(f.y, 'kwon-y');
    kwon.defaults.setIntegerForKey(kwon.size, 'kwon-size');
    kwon.defaults.setBoolForKey(true, 'kwon-has-position');
}
function hrestoreSize() {
    var savedSize=Number(kwon.defaults.integerForKey('kwon-size'));
    // v2 used a new bundle ID and forgot the original app's chosen size.
    // Restore it once; later launches respect changes made in this version.
    if (!kwon.defaults.boolForKey('kwon-size-restored-v21')) {
        var original=kwon.defaults.persistentDomainForName('org.vrs.kwon.desktoppet.v1');
        if (original && !original.isNil()) {
            var originalValue=original.objectForKey('kwon-size');
            if (originalValue && !originalValue.isNil()) {
                var originalSize=Number(ObjC.unwrap(originalValue));
                if ([192,256,320].indexOf(originalSize)!==-1) savedSize=originalSize;
            }
        }
        kwon.defaults.setBoolForKey(true, 'kwon-size-restored-v21');
    }
    kwon.size=[192,256,320].indexOf(savedSize)!==-1?savedSize:KwonSprites.defaultSize;
    kwon.defaults.setIntegerForKey(kwon.size, 'kwon-size');
}
// The original menu tags and saved sizes identify presets. Every pose uses
// the same canvas scale, calibrated from the idle artwork at 5% opacity.
function hextent() {
    var factor = kwon.size === 192 ? 1 : kwon.size === 320 ? 1.85 : 1.45;
    return 152 * factor * 640 / 511;
}
function hplace(x, y, screen) {
    var side = hextent();
    var p = KwonNative.clampPosition(x, y, side, side, screen);
    kwon.panel.setFrameDisplay($.NSMakeRect(p.x, p.y, side, side), true);
    kwon.view.setFrameSize($.NSMakeSize(side, side));
}
function hreset() {
    var screen = hrect($.NSScreen.mainScreen.visibleFrame);
    hplace(screen.x + screen.width - hextent() - 24, screen.y + 16, screen);
    kwon.hidden = false;
    if(kwon.runtime)kwon.runtime.setHidden(false,Date.now());
    kwon.panel.orderFrontRegardless;
    kwon.passThrough = false;
    kwon.panel.ignoresMouseEvents = false;
    hmenuState();
    hsave();
}
function hresize(size) {
    var f = hrect(kwon.panel.frame);
    kwon.size = size;
    var x = f.x + (f.width-hextent())/2;
    hplace(x, f.y, hscreenAt(f.x+f.width/2, f.y+f.height/2));
    hsave();
    hmenuState();
}

function hosScale() { return 1; }
function hconfigureOSGeometry() {
    if(!kwon.osPanel||!kwon.osView||!kwon.osLabel)return {bw:0,bh:0};
    var scale=1,bw=320;
    var bh=82,margin=16,font=14.5;
    kwon.osPanel.setContentSize($.NSMakeSize(bw,bh));
    kwon.osView.setFrame($.NSMakeRect(0,0,bw,bh));
    kwon.osLabel.setFrame($.NSMakeRect(margin,Math.max(4,8*scale),bw-margin*2,bh-Math.max(8,16*scale)));
    kwon.osLabel.font=$.NSFont.systemFontOfSize(font);kwon.osView.needsDisplay=true;
    return {bw:bw,bh:bh};
}
function hpositionOS() {
    if(!kwon.osPanel||!kwon.panel)return;
    var pet=hrect(kwon.panel.frame),g=hconfigureOSGeometry(),bw=g.bw,bh=g.bh;
    var screen=hscreenAt(pet.x+pet.width/2,pet.y+pet.height/2);
    // idle.png top visible pixel is around y=40 on the 640 canvas.
    var visibleTop=pet.y+pet.height*(1-40/640),gap=Math.max(2,5*hosScale());
    var x=pet.x+pet.width/2-bw/2,y=visibleTop+gap;
    x=Math.max(screen.x+6,Math.min(x,screen.x+screen.width-bw-6));
    if(y+bh>screen.y+screen.height-6)y=screen.y+screen.height-bh-6;
    if(y<screen.y+6)y=screen.y+6;
    kwon.osPanel.setFrameDisplay($.NSMakeRect(x,y,bw,bh),false);
}
function hqingmingDay(year) {
    if(year>=2000&&year<=2099){var y=year%100;return Math.floor(y*0.2422+4.81)-Math.floor(y/4);}return 4;
}
function hspecialDateKeys() {
    var nowJS=new Date(),year=nowJS.getFullYear(),month=nowJS.getMonth()+1,day=nowJS.getDate(),keys=[];
    if(month===1&&day===1)keys.push('holiday-newyear');
    if(month===2&&day===14)keys.push('holiday-valentine');
    if(month===12&&day===6)keys.push('birthday-kwon');
    if(month===12&&day===25)keys.push('holiday-christmas');
    if(month===4&&day===hqingmingDay(year))keys.push('holiday-qingming');
    try {
        var chinese=$.NSCalendar.calendarWithIdentifier($.NSCalendarIdentifierChinese);
        chinese.timeZone=$.NSTimeZone.localTimeZone;
        var units=$.NSCalendarUnitMonth|$.NSCalendarUnitDay;
        var comp=chinese.componentsFromDate(units,$.NSDate.date);
        var lm=Number(comp.month),ld=Number(comp.day),isLeap=false;
        try{isLeap=!!comp.isLeapMonth;}catch(ignoreLeap){}
        if(!isLeap){
            if(lm===1&&ld===1)keys.push('holiday-spring-festival');
            if(lm===1&&ld===15)keys.push('holiday-lantern');
            if(lm===5&&ld===5)keys.push('holiday-dragon-boat');
            if(lm===7&&ld===7)keys.push('holiday-qixi');
            if(lm===8&&ld===15)keys.push('holiday-mid-autumn');
            if(lm===9&&ld===9)keys.push('holiday-double-ninth');
            if(lm===12&&ld===8)keys.push('holiday-laba');
        }
        var tomorrow=$.NSDate.dateWithTimeIntervalSinceNow(86400);
        var next=chinese.componentsFromDate(units,tomorrow),nextLeap=false;
        try{nextLeap=!!next.isLeapMonth;}catch(ignoreNextLeap){}
        if(!nextLeap&&Number(next.month)===1&&Number(next.day)===1&&!(lm===1&&ld===1&&!isLeap))keys.push('holiday-new-years-eve');
    }catch(ignoreCalendar){}
    return keys;
}
function hBirthday(){return kwon.runtime.engine.available();}
function hhideOS(){
    if(kwon.osPanel)kwon.osPanel.orderOut(null);
    kwon.osUntil=0;kwon.osText='';kwon.osCurrentKind=null;kwon.osShownId=null;
}
function hupdateOS(){
    var e=kwon.runtime.engine,now=kwon.runtime.clock,os=e.os;
    if(!e.enabled||kwon.hidden||!os||now>=os.until){hhideOS();return;}
    if(kwon.osShownId!==os.id){
        kwon.osShownId=os.id;kwon.osText=os.text;kwon.osCurrentKind=os.kind;
        kwon.osLabel.stringValue=os.text;kwon.osUntil=os.until;
        kwon.osPanel.alphaValue=0;kwon.osPanel.orderFrontRegardless;
    }
    var alpha=Math.min(1,(now-os.appear)/200,(os.until-now)/300);
    kwon.osPanel.alphaValue=Math.max(0,alpha);hpositionOS();
}
function hsync(){
    kwon.view.needsDisplay=true;hupdateOS();hmenuState();
}
function hGiftStart(){
    if(kwon.hidden||kwon.runtime.paused||kwon.runtime.engine.locked())return;
    hprepareGift();kwon.runtime.input('gift',Date.now());hsync();
}
function haction(name){kwon.runtime.input('action',Date.now(),name);hsync();}
function hmenuState() {
    if (!kwon.pauseItem) return;
    kwon.giftItem.hidden = !hBirthday();
    var canAct=!kwon.runtime.paused&&!kwon.hidden&&!kwon.runtime.engine.locked();
    kwon.actionItems.forEach(function(item){item.enabled=canAct;});
    kwon.pauseItem.title = kwon.runtime.paused ? '继续动画' : '暂停动画';
    kwon.sleepItem.title = kwon.runtime.engine.sleepy() ? '醒一醒' : '戴眼罩睡觉';
    kwon.hideItem.title = kwon.hidden ? '显示权时焕' : '暂时隐藏';
    kwon.passItem.state = kwon.passThrough ? 1 : 0;
    if(kwon.osToggleItem)kwon.osToggleItem.state=kwon.osEnabled?1:0;
    if (kwon.statusItem && kwon.statusItem.button) kwon.statusItem.button.toolTip = '权时焕 · 猫耳娃娃';
    [192,256,320].forEach(function(size, i) {
        kwon.sizeItems[i].state = kwon.size === size ? 1 : 0;
    });
}
function hfail(error) {
    if (kwon.failed) return;
    kwon.failed = true;
    if (kwon.timer) kwon.timer.invalidate;
    var alert = $.NSAlert.alloc.init;
    alert.messageText = '权时焕桌宠暂时没有启动成功';
    alert.informativeText = '请把下面的内容截图发回对话，方便继续修复。\n\n' + String(error);
    alert.addButtonWithTitle('关闭');
    alert.runModal;
    $.NSApplication.sharedApplication.terminate(null);
}
function hauthoredAction(fn) {
    return { types: ['void', ['id']], implementation: function(sender) {
        try { fn(sender); } catch (error) { hfail(error); }
    }};
}

ObjC.registerSubclass({
    name: 'VRSKwonPetController',
    superclass: 'NSObject',
    methods: {
        'tick:': hauthoredAction(function () {
            if(kwon.failed)return;
            var now=Date.now();kwon.runtime.tick(now);
            hupdateOS();hmenuState();
            if(!kwon.hidden)kwon.view.needsDisplay=true;
            if(!kwon.hidden&&now>kwon.screenCheck&&!kwon.dragging){
                kwon.screenCheck=now+3000;
                var f=hrect(kwon.panel.frame),all=hscreens();
                var visible=all.some(function(s){return f.x+f.width>s.x+24&&f.x<s.x+s.width-24&&f.y+f.height>s.y+24&&f.y<s.y+s.height-24;});
                if(!visible)hreset();
            }
        }),
        'birthdayGift:': hauthoredAction(hGiftStart),
        'pat:': hauthoredAction(function(){haction('pat');}),
        'feed:': hauthoredAction(function(){haction('drink');}),
        'orange:': hauthoredAction(function(){haction('orange');}),
        'togglePause:': hauthoredAction(function(){kwon.runtime.setPaused(!kwon.runtime.paused,Date.now());kwon.dragging=null;hsync();}),
        'toggleSleep:': hauthoredAction(function(){haction(kwon.runtime.engine.sleepy()?'wake':'sleep');}),
        'showDoze:': hauthoredAction(function(){haction('drowsy');}),
        'toggleOS:': hauthoredAction(function () {
            kwon.osEnabled=!kwon.osEnabled;kwon.defaults.setBoolForKey(kwon.osEnabled,'kwon-os-enabled');
            kwon.defaults.setBoolForKey(true,'kwon-os-configured');
            kwon.runtime.engine.toggleOS(kwon.osEnabled,kwon.runtime.clock);hupdateOS();hmenuState();
        }),
        'togglePass:': hauthoredAction(function () {
            kwon.passThrough = !kwon.passThrough;
            if(kwon.passThrough){kwon.runtime.cancelInput(Date.now());kwon.dragging=null;}
            kwon.panel.ignoresMouseEvents = kwon.passThrough;
            hmenuState();
        }),
        'toggleHidden:': hauthoredAction(function () {
            kwon.hidden = !kwon.hidden;kwon.runtime.setHidden(kwon.hidden,Date.now());kwon.dragging=null;
            if (kwon.hidden) { kwon.panel.orderOut(null);hhideOS(); }
            else { kwon.panel.orderFrontRegardless; }
            hmenuState();
        }),
        'resize:': hauthoredAction(function (sender) { hresize(Number(sender.tag)); }),
        'reset:': hauthoredAction(function () { hreset(); }),
        'quitPet:': hauthoredAction(function () {
            hsave();
            if (kwon.timer) kwon.timer.invalidate;hhideOS();
            $.NSApplication.sharedApplication.terminate(null);
        })
    }
});

ObjC.registerSubclass({
    name: 'VRSKwonOSView',
    superclass: 'NSView',
    methods: {
        'isOpaque': function(){return false;},
        'drawRect:': function(){
            var b=this.bounds,w=Number(b.size.width),h=Number(b.size.height),scale=hosScale();
            $.NSColor.clearColor.setFill;$.NSRectFillUsingOperation(b,1);
            var inset=Math.max(3,6*scale),radius=Math.max(9,18*scale);
            var bubble=$.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius(
                $.NSMakeRect(inset,inset,w-inset*2,h-inset*2),radius,radius);
            $.NSGraphicsContext.saveGraphicsState;
            try {
                var shadow=$.NSShadow.alloc.init;shadow.shadowColor=$.NSColor.colorWithCalibratedWhiteAlpha(0,0.15);
                shadow.shadowBlurRadius=Math.max(5,10*scale);shadow.shadowOffset=$.NSMakeSize(0,-Math.max(1,2*scale));shadow.set;
                $.NSColor.colorWithCalibratedWhiteAlpha(1,0.96).setFill;bubble.fill;
            } finally { $.NSGraphicsContext.restoreGraphicsState; }
            $.NSColor.colorWithCalibratedRedGreenBlueAlpha(0.69,0.72,0.69,0.72).setStroke;
            bubble.lineWidth=Math.max(0.7,scale);bubble.stroke;
        }
    }
});

ObjC.registerSubclass({
    name: 'VRSKwonPetView',
    superclass: 'NSView',
    methods: {
        'isOpaque': function () { return false; },
        'acceptsFirstMouse:': function () { return true; },
        'mouseDownCanMoveWindow': function () { return false; },
        'drawRect:': function () {
            if(!kwon.panel||!kwon.runtime)return;
            var bounds = this.bounds;
            $.NSGraphicsContext.saveGraphicsState;
            try {
                $.NSColor.clearColor.setFill;
                // NSCompositingOperationCopy clears the previous transparent frame.
                $.NSRectFillUsingOperation(bounds, 1);
                var side = Number(bounds.size.width);
                // Each frame already contains the full character; only uniform size changes.
                $.NSGraphicsContext.currentContext.imageInterpolation=$.NSImageInterpolationHigh;
                var picture=hgetImage(kvPictureKey(kwon.runtime));
                picture.drawInRectFromRectOperationFraction(
                    $.NSMakeRect(0, 0, side, side), $.NSZeroRect, 2, 1
                );
            } finally { $.NSGraphicsContext.restoreGraphicsState; }
        },
        'mouseDown:': function () {
            var now=Date.now(),p=$.NSEvent.mouseLocation,f=hrect(kwon.panel.frame);
            var localX=Number(p.x)-f.x,localY=f.height-(Number(p.y)-f.y);
            var head=localX>f.width*0.12&&localX<f.width*0.88&&localY>f.height*0.04&&localY<f.height*0.68;
            if(!kwon.runtime.input('pointerDown',now,head))return;
            kwon.dragging={x:Number(p.x),y:Number(p.y),wx:f.x,wy:f.y,moved:false};
        },
        'mouseDragged:': function () {
            if(!kwon.dragging)return;
            var p=$.NSEvent.mouseLocation,drag=kwon.dragging,now=Date.now();
            var dx=Number(p.x)-drag.x,dy=Number(p.y)-drag.y;
            if(!drag.moved&&Math.abs(dx)+Math.abs(dy)>4){
                if(!kwon.runtime.input('beginDrag',now))return;
                drag.moved=true;
            }
            if(drag.moved){hplace(drag.wx+dx,drag.wy+dy,hscreenAt(Number(p.x),Number(p.y)));kwon.runtime.tick(now);hsync();}
        },
        'mouseUp:': function () {
            if(!kwon.dragging)return;
            if(kwon.dragging.moved)kwon.runtime.input('endDrag',Date.now());
            else{hprepareGift();kwon.runtime.input('pointerUp',Date.now());}
            kwon.dragging=null;hsync();hsave();
        },
        'rightMouseDown:': function (event) {
            kwon.runtime.cancelInput(Date.now());kwon.dragging=null;
            hmenuState();
            $.NSMenu.popUpContextMenuWithEventForView(kwon.menu, event, this);
        }
    }
});

function hitem(title, action, key) {
    var item = $.NSMenuItem.alloc.initWithTitleActionKeyEquivalent(title, action || null, key || '');
    item.target = kwon.controller;
    kwon.refs.push(item);
    return item;
}
function hmakeMenu() {
    var menu = $.NSMenu.alloc.initWithTitle('权时焕');
    menu.autoenablesItems = false;kwon.actionItems=[];
    var heading = hitem('权时焕 · 猫耳版 2.4.2', '', '');
    heading.enabled = false;
    menu.addItem(heading);
    menu.addItem($.NSMenuItem.separatorItem);
    kwon.osToggleItem=hitem('OS自动弹出','toggleOS:');menu.addItem(kwon.osToggleItem);
    menu.addItem($.NSMenuItem.separatorItem);
    kwon.giftItem = hitem('送生日礼物','birthdayGift:');kwon.actionItems.push(kwon.giftItem); menu.addItem(kwon.giftItem);
    var actionItem=hitem('摸摸头','pat:');kwon.actionItems.push(actionItem);menu.addItem(actionItem);
    var actionItem=hitem('递给他星冰乐','feed:');kwon.actionItems.push(actionItem);menu.addItem(actionItem);
    var actionItem=hitem('顶个橘子','orange:');kwon.actionItems.push(actionItem);menu.addItem(actionItem);
    var actionItem=hitem('看看他打瞌睡','showDoze:');kwon.actionItems.push(actionItem);menu.addItem(actionItem);
    kwon.sleepItem = hitem('戴眼罩睡觉', 'toggleSleep:');kwon.actionItems.push(kwon.sleepItem); menu.addItem(kwon.sleepItem);
    kwon.pauseItem = hitem('暂停动画', 'togglePause:'); menu.addItem(kwon.pauseItem);
    menu.addItem($.NSMenuItem.separatorItem);
    kwon.sizeItems = [];
    [192,256,320].forEach(function(size, i) {
        var item = hitem(['缩小','恢复默认大小','放大'][i], 'resize:');
        item.tag = size; kwon.sizeItems.push(item); menu.addItem(item);
    });
    menu.addItem($.NSMenuItem.separatorItem);
    kwon.passItem = hitem('鼠标穿透', 'togglePass:'); menu.addItem(kwon.passItem);
    kwon.hideItem = hitem('暂时隐藏', 'toggleHidden:'); menu.addItem(kwon.hideItem);
    menu.addItem(hitem('回到屏幕右下角', 'reset:'));
    menu.addItem($.NSMenuItem.separatorItem);
    menu.addItem(hitem('退出权时焕桌宠', 'quitPet:', 'q'));
    kwon.menu = menu;
    kwon.statusItem = null; // VRS 合并版由主程序统一提供菜单栏入口。
    hmenuState();
}

function run() {
    if (kwon.started) { if (kwon.panel) kwon.panel.orderFrontRegardless; return; }
    kwon.started = true;
    try {
        var app = $.NSApplication.sharedApplication;
        app.setActivationPolicy(1); // Accessory app: menu-bar item, no Dock icon.
        kwon.defaults = $.NSUserDefaults.alloc.initWithSuiteName('org.vrs.kwon.desktoppet.v2');
        if(kwon.defaults.boolForKey('kwon-os-configured'))kwon.osEnabled=kwon.defaults.boolForKey('kwon-os-enabled');
        else {kwon.osEnabled=true;kwon.defaults.setBoolForKey(true,'kwon-os-enabled');kwon.defaults.setBoolForKey(true,'kwon-os-configured');}
        hrestoreSize();
        kwon.runtime=new KwonNative.Runtime({pools:KwonOS.pools,daily:KwonOS.pools.daily,
            pickDaily:function(random){return KwonOS.pickIdle(hspecialDateKeys().filter(function(key){return key!=='birthday-kwon';}),random);}
        });
        kwon.runtime.engine.enabled=kwon.osEnabled;
        var root = ObjC.unwrap($.NSBundle.mainBundle.resourcePath);
        hbuildFrames(root);
        app.applicationIconImage=hgetImage('cat/idle');
        kwon.controller = $.VRSKwonPetController.alloc.init;
        // Borderless, non-activating panel. No input monitoring / Accessibility access.
        kwon.panel = $.NSPanel.alloc.initWithContentRectStyleMaskBackingDefer(
            $.NSMakeRect(0,0,hextent(),hextent()), 128, 2, false
        );
        kwon.panel.title = '权时焕桌宠 2.4.2';
        kwon.panel.opaque = false;
        kwon.panel.backgroundColor = $.NSColor.clearColor;
        kwon.panel.hasShadow = false;
        kwon.panel.level = 3;
        kwon.panel.hidesOnDeactivate = false;
        kwon.panel.releasedWhenClosed = false;
        kwon.panel.collectionBehavior = 1 | 16 | 256;
        kwon.view = $.VRSKwonPetView.alloc.initWithFrame($.NSMakeRect(0,0,hextent(),hextent()));
        kwon.panel.contentView = kwon.view;
        kwon.osPanel=$.NSPanel.alloc.initWithContentRectStyleMaskBackingDefer($.NSMakeRect(0,0,320,82),128,2,false);
        kwon.osPanel.opaque=false;kwon.osPanel.backgroundColor=$.NSColor.clearColor;kwon.osPanel.hasShadow=false;
        kwon.osPanel.level=3;kwon.osPanel.hidesOnDeactivate=false;kwon.osPanel.releasedWhenClosed=false;
        kwon.osPanel.collectionBehavior=1|16|256;kwon.osPanel.ignoresMouseEvents=true;
        kwon.osView=$.VRSKwonOSView.alloc.initWithFrame($.NSMakeRect(0,0,320,82));
        kwon.osLabel=$.NSTextField.alloc.initWithFrame($.NSMakeRect(16,8,288,66));
        kwon.osLabel.bezeled=false;kwon.osLabel.drawsBackground=false;kwon.osLabel.editable=false;kwon.osLabel.selectable=false;
        kwon.osLabel.alignment=1;kwon.osLabel.font=$.NSFont.systemFontOfSize(14.5);
        kwon.osLabel.textColor=$.NSColor.colorWithCalibratedWhiteAlpha(0.18,1);
        kwon.osLabel.cell.wraps=true;kwon.osLabel.cell.scrollable=false;kwon.osLabel.cell.lineBreakMode=0;
        kwon.osView.addSubview(kwon.osLabel);kwon.osPanel.contentView=kwon.osView;
        hconfigureOSGeometry();
        hmakeMenu();
        if (kwon.defaults.boolForKey('kwon-has-position')) {
            var x=Number(kwon.defaults.doubleForKey('kwon-x'));
            var y=Number(kwon.defaults.doubleForKey('kwon-y'));
            hplace(x,y,hscreenAt(x+hextent()/2,y+hextent()/2));
        } else hreset();
        kwon.panel.orderFrontRegardless;
        kwon.runtime.tick(Date.now());
        kwon.view.needsDisplay = true;
        kwon.timer = $.NSTimer.timerWithTimeIntervalTargetSelectorUserInfoRepeats(
            1/30, kwon.controller, 'tick:', null, true
        );
        kwon.timer.tolerance = 0.008;
        $.NSRunLoop.mainRunLoop.addTimerForMode(kwon.timer, $.NSRunLoopCommonModes);
    } catch (error) { hfail(error); }
}

function idle() { return 60; }
function reopen() { if (kwon.panel) hreset(); }
