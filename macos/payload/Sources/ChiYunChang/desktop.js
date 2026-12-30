/* macOS JavaScript for Automation. Concatenated after animation-core.js.
 * Native AppKit, local PNG assets, no network or third-party runtime.
 * The applet host owns the Cocoa event loop; do not call NSApp.run().
 */
ObjC.import('Cocoa');

var chi = {
    started: false, panel: null, view: null, timer: null, controller: null,
    menu: null, statusItem: null, images: {}, motion: null,
    size: 256, hidden: false, passThrough: false, dragging: null,
    pose: { frame: 'idle', scaleX: 1, scaleY: 1, angle: 0, dx: 0, dy: 0, pivotX: 0.5, pivotY: 0.86 }, defaults: null,
    refs: [], failed: false, screenCheck: 0,
    osEnabled: true, osPanel: null, osView: null, osLabel: null, osText: '',
    osCurrentKind: null, osAppearStart: 0, osFadeInEnd: 0, osFadeStart: 0, osUntil: 0,
    osPending: null, nextRandomOSAt: 0, autoEventLast: {}, manualSleepEntry: false,
    lastBodyTapAt: -Infinity, dragGrumpyOSShown: false
};

function hmousePass() {
    if (!chi.panel || chi.dragging) return;
    var p=$.NSEvent.mouseLocation,f=hrect(chi.panel.frame);
    var zone=ChiMotion.hitTest((Number(p.x)-f.x)/f.width,1-(Number(p.y)-f.y)/f.height,chi.pose);
    chi.panel.ignoresMouseEvents=chi.passThrough || !zone;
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
    if (!chi.panel || !chi.defaults) return;
    var f = hrect(chi.panel.frame);
    chi.defaults.setDoubleForKey(f.x, 'chi-x');
    chi.defaults.setDoubleForKey(f.y, 'chi-y');
    chi.defaults.setIntegerForKey(chi.size, 'chi-size');
    chi.defaults.setBoolForKey(true, 'chi-has-position');
}
// The original menu tags and saved sizes identify presets. Every pose uses
// the same canvas scale, calibrated from the idle artwork at 5% opacity.
function hextent() {
    var factor = chi.size === 192 ? 1 : chi.size === 320 ? 1.85 : 1.45;
    return 154 * factor * 1254 / (1149 * ChiMotion.layout.scale);
}
function hplace(x, y, screen) {
    var side = hextent();
    var p = ChiMotion.clampPosition(x, y, side, side, screen);
    chi.panel.setFrameDisplay($.NSMakeRect(p.x, p.y, side, side), true);
    chi.view.setFrameSize($.NSMakeSize(side, side));
    hpositionOS();
}
function hrestorePet(){
    var now=Date.now();
    hdayCheck(now);
    chi.hidden=false;
    if(chi.resumeOnShow)hsetHeld(false,now);
    chi.resumeOnShow=false;
    chi.panel.orderFrontRegardless;
    if(chi.osEnabled&&chi.osUntil)chi.osPanel.orderFrontRegardless;
    hmenuState();
}
function hreset() {
    if(chi.hidden)hrestorePet();
    var screen = hrect($.NSScreen.mainScreen.visibleFrame);
    hplace(screen.x + screen.width - hextent() - 24, screen.y + 16, screen);
    chi.hidden = false;
    chi.panel.orderFrontRegardless;
    chi.passThrough = false;
    chi.panel.ignoresMouseEvents = false;
    hmenuState();
    hsave();
}
function hresize(size) {
    var f = hrect(chi.panel.frame);
    chi.size = size;
    var x = f.x + (f.width-hextent())/2;
    hplace(x, f.y, hscreenAt(f.x+f.width/2, f.y+f.height/2));
    hsave();
    hmenuState();
}

function hosScale(){return 1;}
function hconfigureOSGeometry(){
    if(!chi.osPanel||!chi.osView||!chi.osLabel)return {bw:0,bh:0};
    var scale=1,bw=320;
    var bh=82,pad=16,font=14.5;
    chi.osPanel.setContentSize($.NSMakeSize(bw,bh));chi.osView.setFrame($.NSMakeRect(0,0,bw,bh));
    chi.osLabel.setFrame($.NSMakeRect(pad,Math.max(5,8*scale),bw-pad*2,bh-Math.max(10,16*scale)));
    chi.osLabel.font=$.NSFont.systemFontOfSize(font);chi.osView.needsDisplay=true;return {bw:bw,bh:bh};
}
function hpositionOS(){
    if(!chi.osPanel||!chi.panel)return;var pet=hrect(chi.panel.frame),g=hconfigureOSGeometry(),bw=g.bw,bh=g.bh;
    var screen=hscreenAt(pet.x+pet.width/2,pet.y+pet.height/2);
    var visibleTop=pet.y+pet.height*(1-ChiMotion.layout.y),gap=Math.max(3,5*hosScale());
    var x=pet.x+pet.width/2-bw/2,y=visibleTop+gap;
    x=Math.max(screen.x+6,Math.min(x,screen.x+screen.width-bw-6));
    if(y+bh>screen.y+screen.height-6)y=screen.y+screen.height-bh-6;
    if(y<screen.y+6)y=screen.y+6;
    chi.osPanel.setFrameDisplay($.NSMakeRect(x,y,bw,bh),false);
}
function hscheduleRandomOS(now){now=now||Date.now();chi.nextRandomOSAt=now+(4+Math.random()*4)*60*1000;}
function hosActive(now){return !!chi.osUntil&&(now||Date.now())<chi.osUntil;}
function cvrsOSDuration(text){var n=String(text||'').replace(/\s/g,'').length;return Math.max(3700,Math.min(5300,3700+Math.max(0,n-4)*65));}
function hshowOSText(text,kind,duration){
    if(!chi.osEnabled||!chi.osPanel||!chi.osLabel||!text)return false;
    chi.osText=text;chi.osCurrentKind=kind||null;chi.osLabel.stringValue=text;hpositionOS();
    chi.osPanel.alphaValue=0;chi.osPanel.orderFrontRegardless;
    var now=Date.now(),total=hspecialOS(kind)?Math.max(cvrsOSDuration(text),duration||0):cvrsOSDuration(text);chi.osAppearStart=now;chi.osFadeInEnd=now+200;
    chi.osFadeStart=now+Math.max(200,total-300);chi.osUntil=now+total;return true;
}
function hshowOSKind(kind,duration){return hshowOSText(ChiOS.pick(kind),kind,duration);}
function hqueueOS(kind,ttl,priority,requireContinuous){
    var now=Date.now(),item={kind:kind,expiresAt:now+(ttl||5200),priority:priority||1,requireContinuous:!!requireContinuous};
    if(!chi.osPending||item.priority>=chi.osPending.priority)chi.osPending=item;
}
function hrequestOS(kind,opts){
    if(!chi.osEnabled||!kind)return;opts=opts||{};var now=Date.now();
    if(!hosActive(now))hshowOSKind(kind,opts.duration);
    else if(opts.queue!==false)hqueueOS(kind,opts.ttl||5200,opts.priority||1,opts.requireContinuous);
}
function hhideOS(){if(chi.osPanel)chi.osPanel.orderOut(null);chi.osUntil=0;chi.osText='';chi.osCurrentKind=null;chi.osPending=null;}
function hafterOSFinished(now){
    var p=chi.osPending;chi.osPending=null;
    if(!p||now>p.expiresAt)return;
    if(p.requireContinuous&&now-chi.lastBodyTapAt>2000)return;
    hshowOSKind(p.kind);
}
function hmaybeRandomOS(now){
    if(!chi.osEnabled||chi.hidden||chi.dragging||!chi.motion||chi.motion.paused)return;
    var ready=chi.motion.mode==='idle'&&!chi.motion.scene&&!chi.motion.tap&&!hosActive(now)&&!chi.osPending;
    if(ChiOS.holiday.tick(now,chi.motion.sleeping,ready,hshowOSText,hscheduleRandomOS))return;
    if(chi.motion.sleeping)return;
    if(!chi.nextRandomOSAt)hscheduleRandomOS(now);
    if(now<chi.nextRandomOSAt)return;
    if(hosActive(now)||chi.osPending){chi.nextRandomOSAt=now+(45+Math.random()*45)*1000;return;}
    if(chi.motion.mode==='idle'){hshowOSKind('daily');hscheduleRandomOS(now);}else chi.nextRandomOSAt=now+30000;
}
function hmaybeAutoIdleFrameOS(frame,now){
    if(!chi.osEnabled||chi.hidden||hosActive(now)||chi.osPending)return;
    var kind=frame==='glance'?'auto-glance':frame==='ear-flick'?'auto-ear':null;if(!kind)return;
    var last=chi.autoEventLast[kind]||0;if(now-last<55000)return;
    if(Math.random()>0.58)return;
    chi.autoEventLast[kind]=now;hshowOSKind(kind,4300);
}
function hhandleAutoMotionOS(beforeMode,beforeFrame,afterPose,now){
    var afterMode=chi.motion.mode,afterFrame=afterPose.frame;
    if(beforeMode==='idle'&&afterMode==='idle'&&beforeFrame!==afterFrame){
        // A single ear flick now spans several drawings. Roll for its caption
        // once, on entry, and never for the tail or the return stroke.
        if(chi.motion.cue && chi.motion.cueStart===now && (afterFrame==='vrs-1'||afterFrame==='vrs-4')){
            hmaybeAutoIdleFrameOS('ear-flick',now);
        }else if(afterFrame==='glance'||afterFrame==='ear-flick'){
            hmaybeAutoIdleFrameOS(afterFrame,now);
        }
    }
    if(beforeMode!==afterMode&&afterMode==='nap')hrequestOS('auto-nap',{ttl:6500,priority:1,duration:4400});
    if(beforeMode!==afterMode&&afterMode==='drowsy')hrequestOS('auto-drowsy',{ttl:12000,priority:1,duration:4700});
    if(beforeMode!==afterMode&&afterMode==='sleep'){
        if(chi.manualSleepEntry)chi.manualSleepEntry=false;
        else hrequestOS('auto-sleep',{ttl:20000,priority:1,duration:4700});
    }
}
function hupdateOS(now){
    if(!chi.osEnabled){if(chi.osUntil||chi.osPending)hhideOS();return;}
    if(chi.osPanel&&chi.osUntil){
        if(now>=chi.osUntil){chi.osPanel.orderOut(null);chi.osUntil=0;chi.osCurrentKind=null;hafterOSFinished(now);}
        else{
            var alpha=1;
            if(now<chi.osFadeInEnd)alpha=Math.max(0,Math.min(1,(now-chi.osAppearStart)/(chi.osFadeInEnd-chi.osAppearStart)));
            else if(now>=chi.osFadeStart)alpha=Math.max(0,(chi.osUntil-now)/(chi.osUntil-chi.osFadeStart));
            chi.osPanel.alphaValue=alpha;hpositionOS();
        }
    }
    hmaybeRandomOS(now);
}
function hbodyClickOS(wasSleeping){
    if(wasSleeping){hrequestOS('wake-body',{ttl:6500,priority:4});return;}
    chi.lastBodyTapAt=Date.now();
    if(chi.motion.clickCount>=3)hrequestOS('click-repeat',{ttl:2100,priority:4,requireContinuous:true});
    else if(chi.motion.reaction==='shy')hrequestOS('click-shy',{ttl:5400,priority:2});
    else if(chi.motion.reaction==='tsundere')hrequestOS('click-single-grumpy',{ttl:4800,priority:2});
    else hrequestOS('click-glance',{ttl:5400,priority:2});
}
function hzoneOS(zone,wasSleeping){
    if(zone==='ear')hrequestOS(wasSleeping?'wake-ear':'ear-touch',{ttl:6500,priority:wasSleeping?4:2});
    else if(zone==='tail')hrequestOS(wasSleeping?'wake-tail':'tail-touch',{ttl:6500,priority:wasSleeping?4:2});
}

// The OS bubble follows the same timer as the full-frame scene.
function hspecialOS(kind){return kind==='mac'||kind==='joke'||kind==='gift';}
function hsceneOS(){
    var s=chi.motion.scene;
    chi.manualSleepEntry=false;hhideOS();
    if(!s||!chi.osEnabled||chi.hidden)return;
    var line=ChiOS.pick(s.key);
    hshowOSText(line,s.key,chi.motion.remaining()+430+(line.length>20?650:0));
}
function hrefreshSceneOS(now){
    if(!chi.motion.scene || chi.osCurrentKind!==chi.motion.scene.key || !chi.osUntil)return;
    var until=now+chi.motion.remaining()+430+(chi.osText.length>20?650:0);
    if(until>chi.osUntil){chi.osUntil=until;chi.osFadeStart=until-300;}
}
function hcanPlay(){
    return !(chi.motion.paused||chi.motion.scene||chi.motion.tap||chi.dragging||chi.hidden);
}
function hplay(key){
    if(!hcanPlay()||!chi.motion.play(key,Date.now()))return;
    chi.pose=chi.motion.pose();hsceneOS();chi.view.needsDisplay=true;hmenuState();
}
function hordinary(fn){
    return hauthoredAction(function(sender){
        if(hcanPlay())fn(sender);
    });
}
function hsetHeld(value,now){
    if(value===chi.motion.paused)return;
    if(!value){
        var dt=now-chi.motion.pauseAt;
        if(chi.osUntil){chi.osAppearStart+=dt;chi.osFadeInEnd+=dt;chi.osFadeStart+=dt;chi.osUntil+=dt;}
        if(chi.osPending)chi.osPending.expiresAt+=dt;
        chi.nextRandomOSAt+=dt;
    }
    chi.pose=chi.motion.setPaused(value,now);chi.view.needsDisplay=true;
}
function hdayCheck(now){
    var open=ChiMotion.birthday(now);
    if(!open){
        if(chi.osCurrentKind==='gift')hhideOS();
        if(chi.motion.scene&&chi.motion.scene.key==='gift'){
            chi.pose=chi.motion.advance(now,true,true);chi.view.needsDisplay=true;
        }
    }
    if(chi.birthdayOpen!==open){chi.birthdayOpen=open;hmenuState();}
}
function hrateMenu(menu){
    var parent=hitem('随机互动频率','',''),options=$.NSMenu.alloc.initWithTitle('随机互动频率');
    options.autoenablesItems=false;
    chi.rate30=hitem('各 30%（合计 60%）','normalRate:');
    chi.rate15=hitem('各 15%（合计 30%）','quietRate:');
    options.addItem(chi.rate30);options.addItem(chi.rate15);
    parent.submenu=options;menu.addItem(parent);chi.refs.push(options);
}
function hrate(percent){
    chi.motion.chance=percent/100;
    chi.defaults.setIntegerForKey(percent,'chi-scene-percent');hmenuState();
}
function henteredAwake(){
    chi.manualSleepEntry=false;
    if(hspecialOS(chi.osCurrentKind))hhideOS();
}

function hmenuState() {
    if(chi.macItem){
        var allow=hcanPlay(),open=ChiMotion.birthday(Date.now());
        chi.macItem.enabled=allow;chi.jokeItem.enabled=allow;
        chi.giftItem.enabled=allow&&open;
        chi.giftItem.title=open?'送他一份生日礼物':'生日送礼 · 2 月 5 日开放';
        chi.normalItems.forEach(function(item){item.enabled=allow;});
        chi.rate30.state=chi.motion.chance===0.30?1:0;
        chi.rate15.state=chi.motion.chance===0.15?1:0;
    }
    if (!chi.pauseItem) return;
    chi.pauseItem.title = chi.motion.paused ? '继续动画' : '暂停动画';
    chi.sleepItem.title = chi.motion.sleeping ? '醒一醒' : '抱小熊睡觉';
    chi.hideItem.title = chi.hidden ? '显示池允昌' : '暂时隐藏';
    chi.passItem.state = chi.passThrough ? 1 : 0;
    if(chi.osToggleItem)chi.osToggleItem.state=chi.osEnabled?1:0;
    [192,256,320].forEach(function(size, i) {
        chi.sizeItems[i].state = chi.size === size ? 1 : 0;
    });
}
function hfail(error) {
    if (chi.failed) return;
    chi.failed = true;
    if (chi.timer) chi.timer.invalidate;
    var alert = $.NSAlert.alloc.init;
    alert.messageText = '池允昌桌宠暂时没有启动成功';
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
    name: 'VRSChiPetController',
    superclass: 'NSObject',
    methods: {
        'tick:': hauthoredAction(function () {
            if (chi.failed) return;
            var now=Date.now();
            hdayCheck(now);
            if(chi.hidden)return;
            if(chi.motion.paused){hmousePass();return;}
            var beforeMode=chi.motion.mode,beforeFrame=chi.pose?chi.pose.frame:'idle';
            var oldScene=chi.motion.scene;
            chi.pose=chi.motion.advance(now,hosActive(now)||!!chi.osPending,!!chi.dragging);
            if(chi.motion.scene&&!oldScene)hsceneOS();
            if(chi.motion.scene)hrefreshSceneOS(now);
            if(beforeMode==='tap'&&chi.motion.mode==='reaction')hbodyClickOS(false);
            if(beforeMode!==chi.motion.mode)hmenuState();
            hhandleAutoMotionOS(beforeMode,beforeFrame,chi.pose,now);
            if(chi.dragging&&chi.dragging.moved&&chi.motion.mode==='drag'&&chi.motion.dragGrumpy&&!chi.dragGrumpyOSShown&&now-chi.motion.since>=700&&!hosActive(now)){
                chi.dragGrumpyOSShown=true;hshowOSKind('drag-grumpy',4200);
            }
            hupdateOS(now);
            hmousePass();
            if (chi.menuSleeping !== chi.motion.sleeping) { chi.menuSleeping=chi.motion.sleeping; hmenuState(); }
            if (beforeFrame!==chi.pose.frame) chi.view.needsDisplay=true;
            // Recover a pet left on a disconnected external display.
            if (Date.now() > chi.screenCheck && !chi.dragging) {
                chi.screenCheck = Date.now()+3000;
                var f = hrect(chi.panel.frame), all = hscreens();
                var visible = all.some(function(s) {
                    return f.x+f.width > s.x+24 && f.x < s.x+s.width-24 &&
                           f.y+f.height > s.y+24 && f.y < s.y+s.height-24;
                });
                if (!visible) hreset();
            }
        }),
        'ear:': hordinary(function () { henteredAwake(); var was=chi.motion.sleeping;chi.pose=chi.motion.touchEar(Date.now());hzoneOS('ear',was);chi.view.needsDisplay=true;hmenuState(); }),
        'tail:': hordinary(function () { henteredAwake(); var was=chi.motion.sleeping;chi.pose=chi.motion.touchTail(Date.now());hzoneOS('tail',was);chi.view.needsDisplay=true;hmenuState(); }),
        'pat:': hordinary(function () { henteredAwake();
            var was=chi.motion.sleeping;chi.pose = chi.motion.pat(Date.now());
            hrequestOS(was?'wake-normal':'praise',{ttl:6200,priority:was?4:2});
            chi.view.needsDisplay = true;hmenuState();
        }),
        'macaron:': hauthoredAction(function(){hplay('mac');}),
        'tellJoke:': hauthoredAction(function(){hplay('joke');}),
        'sendGift:': hauthoredAction(function(){hplay('gift');}),
        'normalRate:': hauthoredAction(function(){hrate(30);}),
        'quietRate:': hauthoredAction(function(){hrate(15);}),
        'togglePause:': hauthoredAction(function () {
            if(chi.dragging||chi.hidden)return;
            hsetHeld(!chi.motion.paused,Date.now());
            hmenuState();
        }),
        'toggleSleep:': hordinary(function () { henteredAwake();
            var now=Date.now(),was=chi.motion.sleeping;
            if(was){chi.pose=chi.motion.wake(now);chi.manualSleepEntry=false;hrequestOS('wake-normal',{ttl:6500,priority:3});}
            else{chi.manualSleepEntry=true;chi.pose=chi.motion.startDoze(now,true);hrequestOS('menu-sleep',{ttl:7500,priority:2});}
            chi.view.needsDisplay = true;hmenuState();
        }),
        'showDoze:': hordinary(function () { henteredAwake();
            chi.manualSleepEntry=false;chi.pose = chi.motion.startDoze(Date.now(),false);
            hrequestOS('menu-doze',{ttl:6500,priority:2});chi.view.needsDisplay = true;hmenuState();
        }),
        'toggleOS:': hauthoredAction(function () {
            chi.osEnabled=!chi.osEnabled;chi.defaults.setBoolForKey(chi.osEnabled,'chi-os-enabled');
            chi.defaults.setBoolForKey(true,'chi-os-configured');
            if(chi.osEnabled)hscheduleRandomOS(Date.now());else hhideOS();hmenuState();
        }),
        'togglePass:': hauthoredAction(function () {
            chi.passThrough = !chi.passThrough;
            chi.panel.ignoresMouseEvents = chi.passThrough;
            hmenuState();
        }),
        'toggleHidden:': hauthoredAction(function () {
            if(chi.dragging)return;
            if(!chi.hidden){
                chi.hidden=true;chi.resumeOnShow=!chi.motion.paused;
                hsetHeld(true,Date.now());chi.panel.orderOut(null);
                if(chi.osPanel)chi.osPanel.orderOut(null);
            }else hrestorePet();
            hmenuState();
        }),
        'resize:': hauthoredAction(function (sender) { hresize(Number(sender.tag)); }),
        'reset:': hauthoredAction(function () { hreset(); }),
        'quitPet:': hauthoredAction(function () {
            hsave();
            if (chi.timer) chi.timer.invalidate;hhideOS();
            $.NSApplication.sharedApplication.terminate(null);
        })
    }
});

ObjC.registerSubclass({
    name: 'VRSChiOSView',
    superclass: 'NSView',
    methods: {
        'isOpaque': function(){return false;},
        'drawRect:': function(){
            var b=this.bounds,w=Number(b.size.width),h=Number(b.size.height),scale=hosScale();
            $.NSColor.clearColor.setFill;$.NSRectFillUsingOperation(b,1);
            var inset=Math.max(3,6*scale),radius=Math.max(10,18*scale);
            var bubble=$.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius($.NSMakeRect(inset,inset,w-inset*2,h-inset*2),radius,radius);
            $.NSGraphicsContext.saveGraphicsState;
            try{
                var sh=$.NSShadow.alloc.init;sh.shadowColor=$.NSColor.colorWithCalibratedWhiteAlpha(0,0.14);sh.shadowBlurRadius=Math.max(5,10*scale);sh.shadowOffset=$.NSMakeSize(0,-Math.max(1,2*scale));sh.set;
                $.NSColor.colorWithCalibratedWhiteAlpha(1,0.96).setFill;bubble.fill;
            }finally{$.NSGraphicsContext.restoreGraphicsState;}
            $.NSColor.colorWithCalibratedRedGreenBlueAlpha(0.72,0.74,0.76,0.72).setStroke;bubble.lineWidth=Math.max(0.7,scale);bubble.stroke;
        }
    }
});

ObjC.registerSubclass({
    name: 'VRSChiPetView',
    superclass: 'NSView',
    methods: {
        'isOpaque': function () { return false; },
        'acceptsFirstMouse:': function () { return true; },
        'mouseDownCanMoveWindow': function () { return false; },
        'drawRect:': function () {
            if (!chi.panel || !chi.images.idle) return;
            var bounds = this.bounds;
            $.NSGraphicsContext.saveGraphicsState;
            try {
                $.NSColor.clearColor.setFill;
                // NSCompositingOperationCopy clears the previous transparent frame.
                $.NSRectFillUsingOperation(bounds, 1);
                var side = Number(bounds.size.width);
                var pose=chi.pose;
                $.NSGraphicsContext.currentContext.imageInterpolation = $.NSImageInterpolationHigh;
                var picture = chi.images[pose.frame] || chi.images.idle;
                picture.drawInRectFromRectOperationFraction(
                    $.NSMakeRect(side*(ChiMotion.layout.x+pose.dx/640), side*(1-ChiMotion.layout.y-ChiMotion.layout.scale-pose.dy/640), side*ChiMotion.layout.scale, side*ChiMotion.layout.scale), $.NSZeroRect, 2, 1
                );
            } finally { $.NSGraphicsContext.restoreGraphicsState; }
        },
        'mouseDown:': function () {
            if(chi.dragging||chi.hidden||chi.passThrough||chi.motion.paused||chi.motion.scene)return;
            var p = $.NSEvent.mouseLocation, f = hrect(chi.panel.frame);
            var zone=ChiMotion.hitTest((Number(p.x)-f.x)/f.width,1-(Number(p.y)-f.y)/f.height,chi.pose);
            if (!zone || (chi.motion.tap&&zone!=='body')) return;
            chi.dragging = {x:Number(p.x), y:Number(p.y), wx:f.x, wy:f.y, moved:false, zone:zone,
                lastX:Number(p.x),lastAt:Date.now()};
        },
        'mouseDragged:': function () {
            if (!chi.dragging) return;
            var p = $.NSEvent.mouseLocation, drag = chi.dragging;
            var dx=Number(p.x)-drag.x, dy=Number(p.y)-drag.y;
            var now=Date.now();
            if (!drag.moved && Math.abs(dx)+Math.abs(dy) > 4) {
                drag.moved = true;var was=chi.motion.sleeping;chi.dragGrumpyOSShown=false;henteredAwake();
                chi.pose=chi.motion.beginDrag(now);
                hrequestOS(was?'wake-drag':'drag',{ttl:6200,priority:was?4:2});
            }
            if (drag.moved) {
                chi.pose=chi.motion.dragVelocity((Number(p.x)-drag.lastX)/Math.max(0.016,(now-drag.lastAt)/1000));
                hplace(drag.wx+dx, drag.wy+dy, hscreenAt(Number(p.x),Number(p.y)));
                chi.view.needsDisplay=true;
            }
            drag.lastX=Number(p.x);drag.lastAt=now;
        },
        'mouseUp:': function () {
            if (chi.dragging) {
                var now=Date.now();
                if(chi.dragging.moved)chi.pose=chi.motion.endDrag(now);
                else{
                    var was=chi.motion.sleeping,zone=chi.dragging.zone;
                    henteredAwake();
                    if(zone==='body')hhideOS();
                    chi.pose=chi.motion.interact(zone,now);
                    if(zone!=='body')hzoneOS(zone,was);
                    else if(!chi.motion.tap)hbodyClickOS(was);
                }
            }
            chi.dragging = null;chi.dragGrumpyOSShown=false;
            this.needsDisplay = true;
            hmenuState();
            hsave();
        },
        'rightMouseDown:': function (event) {
            hdayCheck(Date.now());hmenuState();
            $.NSMenu.popUpContextMenuWithEventForView(chi.menu, event, this);
        }
    }
});

function hitem(title, action, key) {
    var item = $.NSMenuItem.alloc.initWithTitleActionKeyEquivalent(title, action || null, key || '');
    item.target = chi.controller;
    chi.refs.push(item);
    return item;
}
function hmakeMenu() {
    var menu = $.NSMenu.alloc.initWithTitle('池允昌');
    menu.autoenablesItems = false;
    var heading = hitem('池允昌 · VRS 3.2.14', '', '');
    heading.enabled = false;
    menu.addItem(heading);
    menu.addItem($.NSMenuItem.separatorItem);
    chi.osToggleItem=hitem('OS自动弹出','toggleOS:');menu.addItem(chi.osToggleItem);
    menu.addItem($.NSMenuItem.separatorItem);
    chi.macItem=hitem('喂他马卡龙','macaron:');menu.addItem(chi.macItem);
    chi.jokeItem=hitem('听他讲冷笑话','tellJoke:');menu.addItem(chi.jokeItem);
    chi.giftItem=hitem('生日送礼 · 2 月 5 日开放','sendGift:');menu.addItem(chi.giftItem);
    hrateMenu(menu);
    menu.addItem($.NSMenuItem.separatorItem);
    chi.sleepItem=hitem('抱小熊睡觉','toggleSleep:');
    chi.normalItems=[hitem('夸夸他','pat:'),hitem('摸猫耳','ear:'),hitem('摸尾巴','tail:'),hitem('看看他打瞌睡','showDoze:'),chi.sleepItem];
    chi.normalItems.forEach(function(item){menu.addItem(item);});
    chi.pauseItem = hitem('暂停动画', 'togglePause:'); menu.addItem(chi.pauseItem);
    menu.addItem($.NSMenuItem.separatorItem);
    chi.sizeItems = [];
    [192,256,320].forEach(function(size, i) {
        var item = hitem(['缩小','恢复默认大小','放大'][i], 'resize:');
        item.tag = size; chi.sizeItems.push(item); menu.addItem(item);
    });
    menu.addItem($.NSMenuItem.separatorItem);
    chi.passItem = hitem('鼠标穿透', 'togglePass:'); menu.addItem(chi.passItem);
    chi.hideItem = hitem('暂时隐藏', 'toggleHidden:'); menu.addItem(chi.hideItem);
    menu.addItem(hitem('回到屏幕右下角', 'reset:'));
    menu.addItem($.NSMenuItem.separatorItem);
    menu.addItem(hitem('退出池允昌桌宠', 'quitPet:', 'q'));
    chi.menu = menu;
    chi.statusItem = null; // VRS 合并版由主程序统一提供菜单栏入口。
    hmenuState();
}

function run() {
    if (chi.started) { if (chi.panel) chi.panel.orderFrontRegardless; return; }
    chi.started = true;
    try {
        var app = $.NSApplication.sharedApplication;
        app.setActivationPolicy(1); // Accessory app: menu-bar item, no Dock icon.
        chi.defaults = $.NSUserDefaults.alloc.initWithSuiteName('org.vrs.chiyunchang.desktoppet.v1');
        if(chi.defaults.boolForKey('chi-os-configured'))chi.osEnabled=chi.defaults.boolForKey('chi-os-enabled');
        else{chi.osEnabled=true;chi.defaults.setBoolForKey(true,'chi-os-enabled');chi.defaults.setBoolForKey(true,'chi-os-configured');}
        var savedSize = Number(chi.defaults.integerForKey('chi-size'));
        if ([192,256,320].indexOf(savedSize) !== -1) chi.size = savedSize;
        chi.motion = new ChiMotion.Motion();
        if(Number(chi.defaults.integerForKey('chi-scene-percent'))===15)chi.motion.chance=0.15;
        var root = ObjC.unwrap($.NSBundle.mainBundle.resourcePath);
        ChiMotion.frames.forEach(function(name) {
            var image = $.NSImage.alloc.initWithContentsOfFile(root + '/assets/' + name + '.png');
            if (!image || image.isNil()) throw new Error('找不到图片 assets/' + name + '.png');
            chi.images[name] = image;
        });
        chi.controller = $.VRSChiPetController.alloc.init;
        // Borderless, non-activating panel. No input monitoring / Accessibility access.
        chi.panel = $.NSPanel.alloc.initWithContentRectStyleMaskBackingDefer(
            $.NSMakeRect(0,0,hextent(),hextent()), 128, 2, false
        );
        chi.panel.title = '池允昌桌宠 1.2.1';
        chi.panel.opaque = false;
        chi.panel.backgroundColor = $.NSColor.clearColor;
        chi.panel.hasShadow = false;
        chi.panel.level = 3;
        chi.panel.hidesOnDeactivate = false;
        chi.panel.releasedWhenClosed = false;
        chi.panel.collectionBehavior = 1 | 16 | 256;
        chi.view = $.VRSChiPetView.alloc.initWithFrame($.NSMakeRect(0,0,hextent(),hextent()));
        chi.panel.contentView = chi.view;
        chi.osPanel=$.NSPanel.alloc.initWithContentRectStyleMaskBackingDefer($.NSMakeRect(0,0,300,82),128,2,false);
        chi.osPanel.opaque=false;chi.osPanel.backgroundColor=$.NSColor.clearColor;chi.osPanel.hasShadow=false;
        chi.osPanel.level=3;chi.osPanel.hidesOnDeactivate=false;chi.osPanel.releasedWhenClosed=false;
        chi.osPanel.collectionBehavior=1|16|256;chi.osPanel.ignoresMouseEvents=true;
        chi.osView=$.VRSChiOSView.alloc.initWithFrame($.NSMakeRect(0,0,300,82));
        chi.osLabel=$.NSTextField.alloc.initWithFrame($.NSMakeRect(16,8,268,66));
        chi.osLabel.bezeled=false;chi.osLabel.drawsBackground=false;chi.osLabel.editable=false;chi.osLabel.selectable=false;
        chi.osLabel.alignment=1;chi.osLabel.font=$.NSFont.systemFontOfSize(14.5);chi.osLabel.textColor=$.NSColor.colorWithCalibratedWhiteAlpha(0.18,1);
        chi.osLabel.cell.wraps=true;chi.osLabel.cell.scrollable=false;chi.osLabel.cell.lineBreakMode=0;
        chi.osView.addSubview(chi.osLabel);chi.osPanel.contentView=chi.osView;hconfigureOSGeometry();hscheduleRandomOS(Date.now());
        hmakeMenu();
        if (chi.defaults.boolForKey('chi-has-position')) {
            var x=Number(chi.defaults.doubleForKey('chi-x'));
            var y=Number(chi.defaults.doubleForKey('chi-y'));
            hplace(x,y,hscreenAt(x+hextent()/2,y+hextent()/2));
        } else hreset();
        chi.panel.orderFrontRegardless;
        chi.pose = chi.motion.advance(Date.now());
            hmousePass();
            if (chi.menuSleeping !== chi.motion.sleeping) { chi.menuSleeping=chi.motion.sleeping; hmenuState(); }
        chi.view.needsDisplay = true;
        chi.timer = $.NSTimer.timerWithTimeIntervalTargetSelectorUserInfoRepeats(
            1/30, chi.controller, 'tick:', null, true
        );
        chi.timer.tolerance = 0.008;
        $.NSRunLoop.mainRunLoop.addTimerForMode(chi.timer, $.NSRunLoopCommonModes);
    } catch (error) { hfail(error); }
}

function idle() { return 60; }
function reopen() { if (chi.panel) hreset(); }
