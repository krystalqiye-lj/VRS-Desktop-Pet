
/* VRS 3.2.11. Use the same exposure sheet as the offline frame viewer.
   The clock is the host's pause-aware elapsed time, in milliseconds. */
var vrsExposure=[[420,0],[515,1],[599,2],[779,3],[879,2],[999,1],[1769,0],[1944,8],[2259,7],[2441,8],[2606,0],[2796,9],[3161,10],[3376,9],[4336,0],[4424,4],[4515,5],[4678,6],[4774,5],[4885,4],[5445,0],[5549,4],[5639,5],[5755,4],[6595,0],[6785,9],[7150,10],[7365,9],[7610,0],[7785,8],[8100,7],[8282,8],[9072,0],[9197,1],[9417,0],[9532,1],[9644,2],[9789,1],[10729,0]];
function vrsCel(nowMs, hugging) {
    var t=Math.max(0,Number(nowMs)||0)%10729, i=0;
    while (i<vrsExposure.length-1 && t>=vrsExposure[i][0]) ++i;
    return (hugging?'vrs-u-':'vrs-')+vrsExposure[i][1];
}
/* macOS JavaScript for Automation. After animation-core.js and wolf-rig.js.
 * Native AppKit, local PNG assets, no network or third-party runtime.
 * The applet host owns the Cocoa event loop; do not call NSApp.run().
 */
ObjC.import('Cocoa');

var heye = {
    started: false, panel: null, view: null, timer: null, controller: null,
    menu: null, statusItem: null, images: {}, parts: {}, fronts: {}, motion: null,
    size: 256, hidden: false, passThrough: false, dragging: null,
    pose: { frame: 'work', scaleX: 1, scaleY: 1, angle: 0, dx: 0, dy: 0, pivotX: 0.5, pivotY: 710/832 }, defaults: null,
    refs: [], failed: false, screenCheck: 0,
    osEnabled: true, osPanel: null, osView: null, osLabel: null, osText: '',
    osCurrentKind: null, osAppearStart: 0, osFadeInEnd: 0, osUntil: 0, osFadeStart: 0,
    osPending: null, nextRandomOSAt: 0,
    tapStreak: 0, lastTapAt: -Infinity, tapEscalated: false
};

function hrect(rect) {
    return { x: Number(rect.origin.x), y: Number(rect.origin.y),
        width: Number(rect.size.width), height: Number(rect.size.height) };
}
// The original menu tags and saved sizes identify presets. Every pose uses
// the same canvas scale, calibrated from the idle artwork at 5% opacity.
function hextent() {
    var factor = heye.size === 192 ? 1 : heye.size === 320 ? 1.85 : 1.45;
    return 148 * factor * HeYeMotion.canvasSize / 523;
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
    if (!heye.panel || !heye.defaults) return;
    var f = hrect(heye.panel.frame);
    heye.defaults.setDoubleForKey(f.x, 'heye-x');
    heye.defaults.setDoubleForKey(f.y, 'heye-y');
    heye.defaults.setIntegerForKey(heye.size, 'heye-size');
    heye.defaults.setIntegerForKey(HeYeMotion.canvasSize, 'heye-canvas-size');
    heye.defaults.setBoolForKey(heye.osEnabled, 'heye-os-enabled');
    heye.defaults.setBoolForKey(true, 'heye-os-configured');
    heye.defaults.setBoolForKey(true, 'heye-has-position');
}
function hplace(x, y, screen) {
    var side=hextent();
    var p = HeYeMotion.clampPosition(x, y, side, side, screen);
    heye.panel.setFrameDisplay($.NSMakeRect(p.x, p.y, side, side), true);
    heye.view.setFrameSize($.NSMakeSize(side, side));
}
function hreset() {
    var screen = hrect($.NSScreen.mainScreen.visibleFrame);
    hplace(screen.x + screen.width - hextent() - 24, screen.y + 16, screen);
    heye.hidden = false;
    heye.panel.orderFrontRegardless;
    heye.passThrough = false;
    heye.panel.ignoresMouseEvents = false;
    hmenuState();
    hsave();
}
function hresize(size) {
    var f = hrect(heye.panel.frame);
    heye.size = size;
    var x = f.x + (f.width-hextent())/2;
    hplace(x, f.y, hscreenAt(f.x+f.width/2, f.y+f.height/2));
    hsave();
    hmenuState();
    if(heye.osUntil) hpositionOS();
}


var hgTimes=[900, 1800, 2100, 1900, 950, 1150, 1150, 2900],hgLines=[
  "欸，还特意给我准备了礼物。( ´ ▽ ` )",
  "包得这么认真，拆的时候得小心一点。(´-ω-`)",
  "嗯……今天这工作，好像可以晚点再做。(￣ー￣)",
  "她还记得这个日子啊。( ´ ▽ ` )",
  "欸，怎么光是接过来就有点想笑。(￣▽￣)",
  "先把手机放好，这个得认真收。(・_・)",
  "刚才还想着工作，现在一点都不急了。(´-ω-`)",
  "这个盒子也留着好了，舍不得丢。(￣ー￣)",
  "齁，收个礼物还把自己弄得这么开心。( ´ ▽ ` )",
  "居然一点风声都没让我听到，蛮会藏喔。(￣ー￣)",
  "好啦，今天允许自己高兴得明显一点。(￣▽￣)",
  "每年都有生日，被惦记着还是会开心。( ´ ▽ ` )",
  "有点想知道，她准备的时候在想什么。(´-ω-`)",
  "她什么时候偷偷准备的啊。(・_・)",
  "明明还没拆，心情就已经很好了。( ´ ▽ ` )",
  "礼物先抱稳，别光顾着高兴。(・_・)",
  "今天这条工作消息，晚几分钟回也没关系。(￣ー￣)",
  "嗯……被人认真准备惊喜，还挺享受的。(´-ω-`)",
  "这个生日，好像一下就有实感了。( ´ ▽ ` )",
  "先看看她送的，其他事情等会儿再想。(￣ー￣)",
  "这小玩意儿，咋还抢上了。(¬_¬)",
  "我才戴了多久，它就惦记上了。=_=",
  "平时叼项链，今天连皇冠都不放过。(-_-)",
  "好家伙，过个生日还得防着它。(¬_¬)",
  "这嘴是真不闲着啊。=_=",
  "它咋这么会挑时候呢。(¬_¬)",
  "刚才就该留意它那小眼神。(-_-)",
  "搁这儿等半天，原来是等我的皇冠。(¬_¬)",
  "这小玩意儿，胆儿是越来越肥了。=_=",
  "今天寿星是我，它咋比我还忙。(¬_¬)",
  "皇冠得拿回来，礼盒也得看住。(-_-)",
  "行，今天算是让它给忙活上了。=_=",
  "平时叫半天不来，抢东西倒是利索。(¬_¬)",
  "何花这眼光，全用在挑我的东西上了。(-_-)",
  "它是不是觉得，亮晶晶的都归它。=_=",
  "这还没高兴完，又得给它收拾残局。(´-ω-`)",
  "咋的，它也想当今天的寿星啊。(¬_¬)",
  "可得拿稳了，别让它给磕坏了。(・_・)",
  "我就知道，它凑过来肯定有事。(-_-)",
  "先收好皇冠，再跟这小捣蛋算账。(¬_¬)",
  "好了，戴正了。给她好好看看。( ´ ▽ ` )",
  "嗯……这个皇冠，今天就一直戴着好了。(￣ー￣)",
  "礼物得收好，不能再让何花找着了。(´-ω-`)",
  "总算拿回来了，还是戴我头上合适。(￣ー￣)",
  "好啦，现在可以安心对她笑了。( ´ ▽ ` )",
  "刚才那点小插曲，倒也蛮好笑的。(￣▽￣)",
  "嗯，今天是真的很开心。( ´ ▽ ` )",
  "这个生日，连抢皇冠都能记上一笔。(￣ー￣)",
  "她送的东西，得挑个好地方放。(´-ω-`)",
  "戴着这种小皇冠，居然还挺舍不得摘。( ´ ▽ ` )",
  "耳朵没压住，皇冠也没歪，刚刚好。(￣ー￣)",
  "今年的生日愿望，好像已经实现了一点。(´-ω-`)",
  "嗯……有点想把今天过得慢一点。( ´ ▽ ` )",
  "收了礼物，还想再讨个抱抱。(￣ー￣)",
  "刚才那副着急的样子，肯定被她看到了。=_=",
  "齁，嘴角怎么还放不下来啦。(￣▽￣)",
  "今天有人专门哄我开心，这感觉蛮好。( ´ ▽ ` )",
  "平时总顾着安排事情，今天这样也不错。(´-ω-`)",
  "等会儿得找个地方，把礼盒一起收好。(・_・)",
  "嗯，有她记着，过生日就是会不一样。( ´ ▽ ` )"
],hgBags=[[],[],[]],hgLast=[-1,-1,-1],hg=null,hgImages=[];
function hgDay(){var d=new Date();return d.getMonth()===6&&d.getDate()===14;}
function hgPick(k){
    var bag=hgBags[k],i,j,t;
    if(!bag.length){
        for(i=0;i<20;i++)bag.push(i);
        for(i=19;i>0;i--){j=Math.floor(Math.random()*(i+1));t=bag[i];bag[i]=bag[j];bag[j]=t;}
        if(bag[19]===hgLast[k]){t=bag[0];bag[0]=bag[19];bag[19]=t;}
    }
    hgLast[k]=bag.pop();return hgLines[k*20+hgLast[k]];
}
function hgShow(){
    if(!hg||!hg.line||!heye.osEnabled||heye.hidden)return;
    hhideOS();hshowOSText(hg.line,'heye-gift');
    heye.osPanel.alphaValue=1;heye.osUntil=Date.now()+60000;
}
function hgStart(){
    if(hg||!hgDay()||heye.dragging||heye.motion.mode==='bird')return;
    var now=Date.now();
    if(heye.hidden)hreset();
    heye.motion.setPaused(false,now);heye.motion._touch(now);heye.motion._work();
    heye.pose=heye.motion.pose();heye.pose.frame='put-phone';
    hresetTapStreak();hhideOS();
    hg={step:0,last:now,age:0,line:null};
    heye.view.needsDisplay=true;hmenuState();
}
function hgEnd(now){
    hg=null;hhideOS();heye.motion._touch(now);heye.motion._work();
    heye.pose=heye.motion.pose();heye.view.needsDisplay=true;
    hscheduleRandomOS(now);hmenuState();
}
function hgTick(now){
    if(!hgDay()){hgEnd(now);return;}
    if(!heye.motion.paused)hg.age+=Math.min(150,Math.max(0,now-hg.last));
    hg.last=now;
    if(hg.age>=hgTimes[hg.step]){
        hg.age-=hgTimes[hg.step];hg.step++;
        if(hg.step===8){hgEnd(now);return;}
        if(hg.step%3===1){hg.line=hgPick((hg.step-1)/3);hgShow();}
        heye.view.needsDisplay=true;
    }
    if(hg.line&&heye.osEnabled&&!heye.hidden)hpositionOS();
}
function hmenuState() {
    if(heye.giftItem)heye.giftItem.title=hg?'正在拆礼物…':hgDay()?'送他一份生日礼物':'生日送礼 · 7 月 14 日开放';
    if (!heye.pauseItem) return;
    var style = heye.motion.mix ? 2 : heye.motion.hug ? 1 : 0;
    heye.idleItems.forEach(function(item, i) { item.state = i === style ? 1 : 0; });
    heye.pauseItem.title = heye.motion.paused ? '继续动画' : '暂停动画';
    heye.sleepItem.title = heye.motion.sleeping ? '醒一醒' : heye.motion.hug ? '抱着 U，好好睡觉' : '收起手机，好好睡觉';
    heye.hideItem.title = heye.hidden ? '显示何晔' : '暂时隐藏';
    heye.passItem.state = heye.passThrough ? 1 : 0;
    if(heye.osToggleItem) heye.osToggleItem.state = heye.osEnabled ? 1 : 0;
    [192,256,320].forEach(function(size, i) {
        heye.sizeItems[i].state = heye.size === size ? 1 : 0;
    });
}
function hfail(error) {
    if (heye.failed) return;
    heye.failed = true;
    if (heye.timer) heye.timer.invalidate;
    var alert = $.NSAlert.alloc.init;
    alert.messageText = '何晔桌宠暂时没有启动成功';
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

function hvPictureKey(p,m){
    if(!p || !m || p.mode!=='working' || p.source)return null;
    if(p.frame==='work')return vrsCel(m.time*1000,false);
    if(m.hugSince<0 && /^hug-idle[0-5]$/.test(p.frame))return vrsCel(m.time*1000,true);
    return null;
}
var hvTargets={"1":[166,"left",[[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[215,222],[216,287],[217,298],[217,323],[218,318],[218,311],[220,301],[221,291],[223,283],[223,285],[226,278],[229,273],[232,268],[234,263],[235,255],[232,249],[230,251],[226,248],[225,245],[233,242],[231,239],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0]]],"2":[166,"left",[[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[295,301],[271,291],[224,283],[198,285],[201,278],[203,273],[207,268],[209,263],[213,255],[219,249],[223,251],[226,248],[237,245],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0]]],"3":[166,"left",[[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[305,310],[299,320],[277,318],[267,311],[259,301],[247,291],[241,283],[238,285],[234,278],[230,273],[226,268],[222,263],[217,255],[212,249],[208,251],[205,248],[204,245],[203,242],[203,239],[205,212],[208,208],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0]]],"4":[170,"right",[[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[621,629],[592,629],[554,628],[546,628],[535,627],[537,625],[545,626],[549,623],[557,622],[562,621],[573,619],[575,616],[577,614],[580,614],[583,610],[587,606],[592,607],[596,605],[600,608],[596,611],[599,614],[602,616],[603,608],[607,609],[990,0],[990,0],[990,0],[990,0],[990,0]]],"5":[170,"right",[[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[562,585],[573,604],[575,642],[577,652],[580,648],[583,646],[587,641],[592,640],[596,634],[600,628],[596,624],[599,620],[602,611],[603,603],[605,607],[990,0],[990,0],[990,0],[990,0],[990,0]]],"6":[170,"right",[[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[535,567],[537,582],[545,593],[549,599],[557,608],[562,613],[573,615],[575,619],[577,622],[580,626],[583,631],[587,636],[592,640],[596,643],[600,645],[596,647],[599,646],[602,646],[603,643],[607,609],[990,0],[990,0],[990,0],[990,0],[990,0]]],"7":[490,"tail",[[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[231,232],[229,243],[227,237],[226,245],[223,246],[223,245],[217,258],[216,259],[215,264],[211,262],[210,267],[210,268],[209,270],[210,275],[210,280],[207,282],[208,282],[209,309],[210,317],[213,319],[212,319],[215,319],[215,319],[218,319],[222,319],[225,319],[223,319],[225,317],[227,315],[230,314],[231,313],[235,312],[239,312],[240,313],[244,314],[251,312],[254,311],[255,311],[261,312],[265,315],[276,319],[293,304],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0]]],"8":[490,"tail",[[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[234,238],[220,231],[212,228],[208,226],[201,231],[199,230],[198,238],[197,237],[192,238],[192,244],[191,247],[192,261],[188,318],[188,319],[189,319],[190,319],[189,319],[188,319],[189,319],[192,319],[195,319],[199,317],[202,315],[202,314],[207,313],[209,312],[212,312],[218,313],[220,314],[231,312],[233,311],[235,311],[250,312],[253,315],[259,319],[275,319],[289,308],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0]]],"9":[490,"tail",[[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[205,207],[196,201],[182,198],[179,202],[176,301],[171,319],[170,319],[170,319],[171,319],[166,319],[167,319],[169,317],[169,315],[171,314],[175,313],[176,312],[182,312],[182,313],[189,314],[199,312],[202,311],[215,311],[215,312],[224,315],[242,319],[255,319],[260,319],[300,306],[990,0],[990,0],[990,0],[990,0],[990,0]]],"10":[490,"tail",[[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[990,0],[317,319],[278,319],[275,319],[267,319],[212,319],[203,319],[194,319],[188,317],[185,315],[178,314],[178,313],[175,312],[172,312],[170,313],[169,314],[166,312],[165,311],[163,311],[162,312],[161,315],[163,319],[163,319],[163,319],[166,316],[167,173],[169,170],[171,172],[990,0],[990,0]]]};
function hvHit(key,x,y){
    var mask=hvTargets[Number(key.split('-').pop())];
    if(!mask)return null;
    var row=mask[2][Math.round((y-mask[0])/4)];
    return row&&x>=row[0]&&x<=row[1]?mask[1]:null;
}
function htarget(point) {
    var f=hrect(heye.panel.frame),logical=HeYeMotion.canvasSize;
    var x=(Number(point.x)-f.x)/f.width*logical,y=(f.y+f.height-Number(point.y))/f.height*logical;
    var key=hvPictureKey(heye.pose,heye.motion);
    var target=key && hvHit(key,x,y);
    if(target)return target;
    return HeYeWolf.hitTest(heye.pose,x,y);
}
// A click is resolved on release. Holding still for 300 ms also lifts the pet.
function hbeginPickup(now) {
    var drag = heye.dragging;
    if (!drag || drag.moved || !drag.target || hg) return;
    drag.moved = true;
    heye.pose = heye.motion.beginDrag(now);
    hrequestOS(heye.motion.sleeping ? 'drag-sleep' : 'drag', {ttl:5200,priority:1});
    heye.view.needsDisplay = true;
}
function hosScale() { return 1; }
function hconfigureOSGeometry() {
    if(!heye.osPanel||!heye.osView||!heye.osLabel) return {bw:320,bh:82};
    var scale=hosScale(),bw=320*scale,bh=82*scale;
    var margin=Math.max(7,16*scale),font=Math.max(9.8,14.5*scale);
    heye.osPanel.setContentSize($.NSMakeSize(bw,bh));
    heye.osView.setFrame($.NSMakeRect(0,0,bw,bh));
    heye.osLabel.setFrame($.NSMakeRect(margin,Math.max(4,8*scale),bw-margin*2,bh-Math.max(8,16*scale)));
    heye.osLabel.font=$.NSFont.systemFontOfSize(font);
    heye.osView.needsDisplay=true;
    return {bw:bw,bh:bh};
}
function hpositionOS() {
    if(!heye.osPanel||!heye.panel) return;
    var pet=hrect(heye.panel.frame),g=hconfigureOSGeometry(),bw=g.bw,bh=g.bh;
    var screen=hscreenAt(pet.x+pet.width/2,pet.y+pet.height/2);
    var visibleTop=pet.y+pet.height*(1-150/HeYeMotion.canvasSize);
    var gap=Math.max(2,5*hosScale());
    var x=pet.x+pet.width/2-bw/2,y=visibleTop+gap;
    x=Math.max(screen.x+6,Math.min(x,screen.x+screen.width-bw-6));
    if(y+bh>screen.y+screen.height-6)y=screen.y+screen.height-bh-6;
    if(y<screen.y+6)y=screen.y+6;
    heye.osPanel.setFrameDisplay($.NSMakeRect(x,y,bw,bh),false);
}
function hqingmingDay(year) {
    if(year>=2000&&year<=2099) {
        var y=year%100;
        return Math.floor(y*0.2422+4.81)-Math.floor(y/4);
    }
    return 4;
}
function hspecialDateKeys() {
    var nowJS=new Date(),year=nowJS.getFullYear(),month=nowJS.getMonth()+1,day=nowJS.getDate();
    var keys=[];
    if(month===1&&day===1)keys.push('holiday-newyear');
    if(month===2&&day===14)keys.push('holiday-valentine');
    if(month===7&&day===14)keys.push('birthday-heye');
    if(month===12&&day===25)keys.push('holiday-christmas');
    if(month===4&&day===hqingmingDay(year))keys.push('holiday-qingming');
    try {
        var chinese=$.NSCalendar.calendarWithIdentifier($.NSCalendarIdentifierChinese);
        chinese.timeZone=$.NSTimeZone.localTimeZone;
        var units=$.NSCalendarUnitMonth|$.NSCalendarUnitDay;
        var comp=chinese.componentsFromDate(units,$.NSDate.date);
        var lm=Number(comp.month),ld=Number(comp.day),isLeap=false;
        try{isLeap=!!comp.isLeapMonth;}catch(ignoreLeap){}
        if(!isLeap) {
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
        if(!nextLeap&&Number(next.month)===1&&Number(next.day)===1&&!(lm===1&&ld===1&&!isLeap))
            keys.push('holiday-new-years-eve');
    } catch(ignoreCalendar) {}
    return keys;
}
function hshowIdleOS() {
    var keys=hspecialDateKeys();
    return hshowOSText(HeYeOS.pickIdle(keys),keys.length?'idle-special-date':'daily');
}
function hscheduleRandomOS(now) {
    now=now||Date.now();
    heye.nextRandomOSAt=now+(4+Math.random()*4)*60*1000;
}
function hvrsOSDuration(text){var n=String(text||'').replace(/\s/g,'').length;return Math.max(3700,Math.min(5300,3700+Math.max(0,n-4)*65));}
function hshowOSText(text,kind) {
    if(!heye.osEnabled||!heye.osPanel||!heye.osLabel||!text)return false;
    heye.osText=text;heye.osCurrentKind=kind||null;heye.osLabel.stringValue=text;
    hpositionOS();heye.osPanel.alphaValue=0;heye.osPanel.orderFrontRegardless;
    var now=Date.now(),total=hvrsOSDuration(text);
    heye.osAppearStart=now;heye.osFadeInEnd=now+200;heye.osFadeStart=now+Math.max(200,total-300);heye.osUntil=now+total;
    return true;
}
function hshowOSKind(kind) { return hshowOSText(HeYeOS.pick(kind),kind); }
function hinteractionKind(kind) {
    // Physical user interactions may rarely reveal a more intimate inner thought.
    // The pool itself is weighted 16 ordinary-flirty / 8 slightly-yellow lines,
    // so with a 12% entrance rate the yellow subset remains a true low-probability easter egg.
    if((kind==='smile'||kind==='pat'||kind==='ear'||kind==='tail')&&Math.random()<0.12)
        return 'interaction-rare';
    return kind;
}
function hosActive(now) { return !!heye.osUntil && (now||Date.now())<heye.osUntil; }
function hresetTapStreak() { heye.tapStreak=0;heye.lastTapAt=-Infinity;heye.tapEscalated=false; }
function hrecordTap(now) {
    if(now-heye.lastTapAt<=1800)heye.tapStreak+=1;
    else {heye.tapStreak=1;heye.tapEscalated=false;}
    heye.lastTapAt=now;
    if(heye.tapStreak>=6)heye.tapEscalated=true;
}
function hqueueLatest(kind,ttl,priority) {
    var now=Date.now(),item={kind:kind,expiresAt:now+(ttl||4000),priority:priority||1};
    if(!heye.osPending||item.priority>=heye.osPending.priority)heye.osPending=item;
}
function hrequestOS(kind,opts) {
    if(!heye.osEnabled||!kind)return;
    opts=opts||{};var now=Date.now();
    if(opts.resetTap!==false)hresetTapStreak();
    var chosen=opts.allowRare?hinteractionKind(kind):kind;
    if(!hosActive(now)) { hshowOSKind(chosen);return; }
    if(opts.queue===false)return;
    hqueueLatest(chosen,opts.ttl||5200,opts.priority||1);
}
function hrequestTapOS(kind,now) {
    if(!heye.osEnabled)return;
    hrecordTap(now);
    if(!hosActive(now)) {
        if(heye.tapStreak>=6) {
            hresetTapStreak();hshowOSKind('tap-northeast');return;
        }
        if(heye.tapStreak>=2) {
            hresetTapStreak();hshowOSKind('click');return;
        }
        hshowOSKind(hinteractionKind('smile'));return;
    }
    // Repeated body taps never queue a stale normal reaction. They only update
    // the live streak. If another unrelated OS is on screen, the first tap may
    // keep one short-lived reaction for after that bubble finishes.
    if(heye.tapStreak===1&&heye.osCurrentKind!=='smile'&&
       heye.osCurrentKind!=='click'&&heye.osCurrentKind!=='interaction-rare')
        hqueueLatest(hinteractionKind('smile'),3000,2);
}
function hrequestWakeByTouch() {
    hresetTapStreak();
    hrequestOS('wake-by-touch',{ttl:6500,priority:3,resetTap:false});
}
function hrequestAutoOS(kind) {
    if(!heye.osEnabled||heye.hidden||!kind)return;
    hresetTapStreak();
    if(!hosActive(Date.now()))hshowOSKind(kind);
    else hqueueLatest(kind,12000,1);
}
function hhandleAutoMotionOS(beforeMode,beforeSleeping) {
    if(!heye.osEnabled||heye.hidden||!heye.motion)return;
    var afterMode=heye.motion.mode;
    if(beforeMode===afterMode)return;
    if(afterMode==='bird') hrequestAutoOS('bird-'+heye.motion.birdKind);
    else if(afterMode==='dozing') hrequestAutoOS('doze-start');
    else if(beforeMode==='dozing'&&afterMode==='working') hrequestAutoOS('doze-wake-self');
    else if(afterMode==='sleep-enter') hrequestAutoOS('sleep-enter');
    else if(afterMode==='sleeping'&&beforeMode!=='sleep-enter'&&!beforeSleeping) hrequestAutoOS('sleeping');
}
function hmaybeRandomOS(now) {
    if(!heye.osEnabled||heye.hidden||heye.dragging||!heye.motion||heye.motion.paused)return;
    var idle=heye.pose&&(heye.pose.mode==='working'||heye.pose.mode==='ear-play');
    var ready=idle&&!hg&&!hosActive(now)&&!heye.osPending;
    if(HeYeOS.holiday.tick(now,heye.motion.sleeping,ready,hshowOSText,hscheduleRandomOS))return;
    if(!heye.nextRandomOSAt)hscheduleRandomOS(now);
    if(now<heye.nextRandomOSAt)return;
    if(hosActive(now)||heye.osPending){heye.nextRandomOSAt=now+(45+Math.random()*45)*1000;return;}
    var mode=heye.pose&&heye.pose.mode;
    if(mode==='working'||mode==='ear-play'){hshowIdleOS();hscheduleRandomOS(now);}
    else heye.nextRandomOSAt=now+30000;
}
function hhideOS() {
    if(heye.osPanel)heye.osPanel.orderOut(null);
    heye.osUntil=0;heye.osText='';heye.osCurrentKind=null;heye.osPending=null;
}
function hafterOSFinished(now) {
    // Continuous-tap emotions only exist while tapping is still happening.
    // They are not ordinary pending lines, so stopping for >1.8s cancels them.
    if(heye.tapStreak&&now-heye.lastTapAt<=1800) {
        if(heye.tapStreak>=6) {
            heye.osPending=null;hresetTapStreak();hshowOSKind('tap-northeast');return;
        }
        if(heye.tapStreak>=2) {
            heye.osPending=null;hresetTapStreak();hshowOSKind('click');return;
        }
    }
    if(now-heye.lastTapAt>1800)hresetTapStreak();
    var p=heye.osPending;heye.osPending=null;
    if(p&&now<=p.expiresAt){hshowOSKind(p.kind);return;}
}
function hupdateOS(now) {
    if(!heye.osEnabled){if(heye.osUntil||heye.osPending)hhideOS();return;}
    if(heye.tapStreak&&now-heye.lastTapAt>1800)hresetTapStreak();
    if(heye.osPanel&&heye.osUntil) {
        if(now>=heye.osUntil) {
            heye.osPanel.orderOut(null);heye.osUntil=0;heye.osCurrentKind=null;
            hafterOSFinished(now);
        } else {
            var alpha=1;
            if(now<heye.osFadeInEnd)alpha=Math.max(0,Math.min(1,(now-heye.osAppearStart)/(heye.osFadeInEnd-heye.osAppearStart)));
            else if(now>=heye.osFadeStart)alpha=Math.max(0,(heye.osUntil-now)/(heye.osUntil-heye.osFadeStart));
            heye.osPanel.alphaValue=alpha;hpositionOS();
        }
    }
    hmaybeRandomOS(now);
}

function hdrawPart(part,side) {
    var image=heye.parts.atlas,unit=side/HeYeMotion.canvasSize;
    var width=part.width*unit,height=part.height*unit;
    $.NSGraphicsContext.saveGraphicsState;
    try {
        var transform=$.NSAffineTransform.transform;
        transform.translateXByYBy(part.x*unit,side-part.y*unit);
        transform.rotateByDegrees(-part.angle);transform.scaleXByYBy(part.scaleX,part.scaleY);
        transform.concat;
        image.drawInRectFromRectOperationFraction(
            $.NSMakeRect(-part.pivotX*width,-(1-part.pivotY)*height,width,height),
            $.NSMakeRect(part.source.x,HeYeWolf.atlasSize-part.source.y-part.source.height,part.source.width,part.source.height),2,1);
    } finally { $.NSGraphicsContext.restoreGraphicsState; }
}

ObjC.registerSubclass({
    name: 'VRSHeYePetController',
    superclass: 'NSObject',
    methods: {
        'tick:': hauthoredAction(function () {
            if (heye.failed) return;
            var now=Date.now(),wasSleeping=heye.motion.sleeping,beforeMode=heye.motion.mode;
            if(hg){
                hgTick(now);
                heye.panel.ignoresMouseEvents=heye.passThrough||!htarget($.NSEvent.mouseLocation);
                return;
            }
            var hadCushion=heye.motion.hug;
            var drag=heye.dragging;
            if (drag && !drag.moved && now-drag.downAt>=300) hbeginPickup(now);
            heye.pose = heye.motion.advance(now);
            hhandleAutoMotionOS(beforeMode,wasSleeping);
            hupdateOS(now);
            if(wasSleeping!==heye.motion.sleeping || hadCushion!==heye.motion.hug) hmenuState();
            // Hidden pets still accumulate real inactivity and settle to sleep.
            if(heye.hidden) return;
            // The transparent safety margin must not block clicks on the desktop.
            if(!heye.dragging) heye.panel.ignoresMouseEvents=heye.passThrough||!htarget($.NSEvent.mouseLocation);
            if (!heye.motion.paused) heye.view.needsDisplay = true;
            // Recover a pet left on a disconnected external display.
            if (Date.now() > heye.screenCheck && !heye.dragging) {
                heye.screenCheck = Date.now()+3000;
                var f = hrect(heye.panel.frame), all = hscreens();
                var visible = all.some(function(s) {
                    return f.x+f.width > s.x+24 && f.x < s.x+s.width-24 &&
                           f.y+f.height > s.y+24 && f.y < s.y+s.height-24;
                });
                if (!visible) hreset();
            }
        }),
        'gift:': hauthoredAction(hgStart),
        'setIdleStyle:': hauthoredAction(function(sender) {
            var style = Number(sender.tag);
            heye.motion.setIdleStyle(style);
            // Remember the user's choice independently of the current random pose.
            heye.defaults.setBoolForKey(style === 1, 'heye-hug-idle');
            heye.defaults.setBoolForKey(style === 2, 'heye-mix-idle');
            if (!hg && !heye.motion.paused) {
                heye.pose = heye.motion.pose();
                heye.view.needsDisplay = true;
            }
            hmenuState();
        }),
        'pat:': hauthoredAction(function () {
            if(hg)return;
            var now=Date.now(),wasSleepy=heye.motion.sleeping||heye.motion.mode==='dozing';
            heye.pose = heye.motion.pat(now);
            if(wasSleepy)hrequestWakeByTouch();else hrequestOS('pat',{ttl:5200,priority:1,allowRare:true});
            heye.view.needsDisplay = true;hmenuState();
        }),
        'touchEar:': hauthoredAction(function(sender) {
            if(hg)return;
            var now=Date.now(),wasSleepy=heye.motion.sleeping||heye.motion.mode==='dozing';
            heye.pose=heye.motion.touchEar(now,Number(sender.tag)===1?'right':'left');
            if(wasSleepy)hrequestWakeByTouch();else hrequestOS('ear',{ttl:5200,priority:1,allowRare:true});
            heye.view.needsDisplay=true;hmenuState();
        }),
        'touchTail:': hauthoredAction(function() {
            if(hg)return;
            var now=Date.now(),wasSleepy=heye.motion.sleeping||heye.motion.mode==='dozing';
            heye.pose=heye.motion.touchTail(now);
            if(wasSleepy)hrequestWakeByTouch();else hrequestOS('tail',{ttl:5200,priority:1,allowRare:true});
            heye.view.needsDisplay=true;hmenuState();
        }),
        'togglePause:': hauthoredAction(function () {
            heye.pose=heye.motion.setPaused(!heye.motion.paused, Date.now());
            if(hg){hg.last=Date.now();heye.pose.frame='put-phone';}
            heye.view.needsDisplay=true;
            hmenuState();
        }),
        'toggleSleep:': hauthoredAction(function () {
            if(hg)return;
            var now=Date.now(),wasSleeping=heye.motion.sleeping;
            heye.pose = wasSleeping ? heye.motion.wake(now) : heye.motion.startDoze(now,true);
            if(wasSleeping)hrequestWakeByTouch();else hrequestOS('sleep-enter',{ttl:7000,priority:1});
            heye.view.needsDisplay = true;hmenuState();
        }),
        'showDoze:': hauthoredAction(function () {
            if(hg)return;
            heye.pose = heye.motion.startDoze(Date.now(),false);
            hrequestOS('doze-start',{ttl:7000,priority:1});
            heye.view.needsDisplay = true;hmenuState();
        }),
        'showBird:': hauthoredAction(function(sender) {
            if(hg)return;
            var kind=['perch','pet','necklace'][Number(sender.tag)];
            heye.pose=heye.motion.showBird(Date.now(),kind);
            hrequestOS('bird-'+kind,{ttl:9000,priority:1});
            heye.view.needsDisplay=true;hmenuState();
        }),
        'toggleOS:': hauthoredAction(function () {
            heye.osEnabled=!heye.osEnabled;
            heye.defaults.setBoolForKey(heye.osEnabled,'heye-os-enabled');
            heye.defaults.setBoolForKey(true,'heye-os-configured');
            hresetTapStreak();
            if(heye.osEnabled){hscheduleRandomOS(Date.now());hgShow();}else hhideOS();
            hmenuState();
        }),
        'togglePass:': hauthoredAction(function () {
            heye.passThrough = !heye.passThrough;
            heye.panel.ignoresMouseEvents = heye.passThrough;
            hmenuState();
        }),
        'toggleHidden:': hauthoredAction(function () {
            heye.hidden = !heye.hidden;
            if (heye.hidden) { heye.panel.orderOut(null);hhideOS(); }
            else {
                if (!hg) heye.pose=heye.motion.advance(Date.now());
                heye.view.needsDisplay=true;heye.panel.orderFrontRegardless;
            }
            hmenuState();
        }),
        'resize:': hauthoredAction(function (sender) { hresize(Number(sender.tag)); }),
        'reset:': hauthoredAction(function () { hreset(); }),
        'quitPet:': hauthoredAction(function () {
            hsave();
            if (heye.timer) heye.timer.invalidate;
            hhideOS();
            $.NSApplication.sharedApplication.terminate(null);
        })
    }
});

ObjC.registerSubclass({
    name: 'VRSHeYeOSView',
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
                var shadow=$.NSShadow.alloc.init;
                shadow.shadowColor=$.NSColor.colorWithCalibratedWhiteAlpha(0,0.15);
                shadow.shadowBlurRadius=Math.max(5,10*scale);
                shadow.shadowOffset=$.NSMakeSize(0,-Math.max(1,2*scale));shadow.set;
                $.NSColor.colorWithCalibratedWhiteAlpha(1,0.96).setFill;bubble.fill;
            } finally { $.NSGraphicsContext.restoreGraphicsState; }
            $.NSColor.colorWithCalibratedRedGreenBlueAlpha(0.76,0.70,0.70,0.72).setStroke;
            bubble.lineWidth=Math.max(0.7,scale);bubble.stroke;
        }
    }
});

ObjC.registerSubclass({
    name: 'VRSHeYePetView',
    superclass: 'NSView',
    methods: {
        'isOpaque': function () { return false; },
        'acceptsFirstMouse:': function () { return true; },
        'mouseDownCanMoveWindow': function () { return false; },
        'drawRect:': function () {
            if (!heye.panel || !heye.images.work) return;
            var bounds = this.bounds;
            $.NSGraphicsContext.saveGraphicsState;
            try {
                $.NSColor.clearColor.setFill;
                // NSCompositingOperationCopy clears the previous transparent frame.
                $.NSRectFillUsingOperation(bounds, 1);
                var side = Number(bounds.size.width);
                if(hg&&hg.step>0){
                    hgImages[hg.step-1].drawInRectFromRectOperationFraction(bounds,$.NSZeroRect,2,1);
                    return;
                }
                var idleKey=hvPictureKey(heye.pose,heye.motion);
                if(idleKey){
                    $.NSGraphicsContext.currentContext.imageInterpolation=$.NSImageInterpolationHigh;
                    heye.images[idleKey].drawInRectFromRectOperationFraction(bounds,$.NSZeroRect,2,1);
                    return;
                }
                var pose = heye.pose, transform = $.NSAffineTransform.transform;
                var px=side*pose.pivotX,py=side*(1-pose.pivotY);
                transform.translateXByYBy(px+pose.dx*side/HeYeMotion.canvasSize,py-pose.dy*side/HeYeMotion.canvasSize);
                transform.rotateByDegrees(-pose.angle);
                transform.scaleXByYBy(pose.scaleX, pose.scaleY);
                transform.translateXByYBy(-px, -py);
                transform.concat;
                $.NSGraphicsContext.currentContext.imageInterpolation = $.NSImageInterpolationHigh;
                // Seated frames already contain the ears and tail. Lifted and
                // sleeping bodies use the original rig and the original pivot.
                if (HeYeWolf.isHug(pose.frame) && !pose.source) {
                    heye.images[HeYeWolf.frameKey(pose)].drawInRectFromRectOperationFraction(bounds,$.NSZeroRect,2,1);
                    return;
                }
                var parts=HeYeWolf.layout(pose.source || pose.frame,pose.wolf);
                hdrawPart(parts.tail,side);hdrawPart(parts.left,side);hdrawPart(parts.right,side);
                HeYeWolf.bodyPlan(pose.frame).forEach(function(layer) {
                    $.NSGraphicsContext.saveGraphicsState;
                    try {
                        if(layer.clip) {
                            var path=$.NSBezierPath.bezierPath;
                            layer.clip.forEach(function(point,index) {
                                var p=$.NSMakePoint(point[0]*side/832,(832-point[1])*side/832);
                                if(index) path.lineToPoint(p); else path.moveToPoint(p);
                            });
                            path.closePath;
                            path.addClip;
                        }
                        if(layer.replace) {
                            $.NSColor.clearColor.setFill;
                            $.NSRectFillUsingOperation($.NSMakeRect(0,0,side,side),1);
                        }
                        var picture=heye.images[layer.image]||heye.images.work;
                        picture.drawInRectFromRectOperationFraction(
                            $.NSMakeRect(0,0,side,side),$.NSZeroRect,2,1);
                    } finally { $.NSGraphicsContext.restoreGraphicsState; }
                });
            } finally { $.NSGraphicsContext.restoreGraphicsState; }
        },
        'mouseDown:': function () {
            if(hg)return;
            var p = $.NSEvent.mouseLocation, f = hrect(heye.panel.frame);
            var now=Date.now(), target=htarget(p);
            if (!target) return;
            heye.dragging = {x:Number(p.x), y:Number(p.y), wx:f.x, wy:f.y, moved:false,
                lastX:Number(p.x),lastAt:now,downAt:now,target:target};
        },
        'mouseDragged:': function () {
            if(hg)return;
            if (!heye.dragging) return;
            var p = $.NSEvent.mouseLocation, drag = heye.dragging;
            var dx=Number(p.x)-drag.x, dy=Number(p.y)-drag.y;
            var now=Date.now();
            if (!drag.moved && Math.abs(dx)+Math.abs(dy) > 4) {
                hbeginPickup(now);
            }
            if (drag.moved) {
                heye.pose=heye.motion.dragVelocity((Number(p.x)-drag.lastX)/Math.max(0.016,(now-drag.lastAt)/1000));
                hplace(drag.wx+dx, drag.wy+dy, hscreenAt(Number(p.x),Number(p.y)));
                heye.view.needsDisplay=true;
            }
            drag.lastX=Number(p.x);drag.lastAt=now;
        },
        'mouseUp:': function () {
            if(hg)return;
            if (heye.dragging) {
                var target=heye.dragging.target,now=Date.now();
                if(!heye.dragging.moved && now-heye.dragging.downAt>=300) hbeginPickup(now);
                if(heye.dragging.moved) heye.pose=heye.motion.endDrag(now);
                else if(target==='cuddle' && heye.motion.hug && !heye.motion.sleeping &&
                    ['working','ear-play','reaction'].indexOf(heye.motion.mode)>=0) {
                    hresetTapStreak();
                    heye.pose=heye.motion.touchCushion(now);
                }
                else if(target==='left'||target==='right') {
                    var earSleepy=heye.motion.sleeping||heye.motion.mode==='dozing';
                    heye.pose=heye.motion.touchEar(now,target);
                    if(earSleepy)hrequestWakeByTouch();else hrequestOS('ear',{ttl:5200,priority:1,allowRare:true});
                } else if(target==='tail') {
                    var tailSleepy=heye.motion.sleeping||heye.motion.mode==='dozing';
                    heye.pose=heye.motion.touchTail(now);
                    if(tailSleepy)hrequestWakeByTouch();else hrequestOS('tail',{ttl:5200,priority:1,allowRare:true});
                } else if(target && (target!=='cuddle'||heye.motion.sleeping||heye.motion.mode==='dozing')) {
                    var tapSleepy=heye.motion.sleeping||heye.motion.mode==='dozing';
                    heye.pose=heye.motion.click(now);
                    if(tapSleepy)hrequestWakeByTouch();
                    else hrequestTapOS(heye.motion.reaction==='smile'?'smile':'click',now);
                }
            }
            heye.dragging = null;
            this.needsDisplay = true;
            hmenuState();
            hsave();
        },
        'rightMouseDown:': function (event) {
            hmenuState();
            $.NSMenu.popUpContextMenuWithEventForView(heye.menu, event, this);
        }
    }
});

function hitem(title, action, key) {
    var item = $.NSMenuItem.alloc.initWithTitleActionKeyEquivalent(title, action || null, key || '');
    item.target = heye.controller;
    heye.refs.push(item);
    return item;
}
function hmakeMenu() {
    var menu = $.NSMenu.alloc.initWithTitle('何晔');
    menu.autoenablesItems = false;
    var heading = hitem('何晔 · 黑狼版 3.13.0', '', '');
    heading.enabled = false;
    menu.addItem(heading);
    menu.addItem($.NSMenuItem.separatorItem);
    heye.idleItems = [];
    ['普通待机','抱 U 待机','随机切换'].forEach(function(title, i) {
        var item = hitem(title, 'setIdleStyle:');
        item.tag = i;
        heye.idleItems.push(item);
        menu.addItem(item);
    });
    menu.addItem($.NSMenuItem.separatorItem);
    heye.osToggleItem=hitem('OS自动弹出','toggleOS:');menu.addItem(heye.osToggleItem);
    menu.addItem($.NSMenuItem.separatorItem);
    heye.giftItem=hitem('生日送礼 · 7 月 14 日开放','gift:');menu.addItem(heye.giftItem);
    menu.addItem(hitem('摸摸头', 'pat:'));
    ['摸摸左狼耳','摸摸右狼耳'].forEach(function(title,i) {
        var item=hitem(title,'touchEar:');item.tag=i;menu.addItem(item);
    });
    menu.addItem(hitem('轻碰小尾巴','touchTail:'));
    menu.addItem(hitem('看看他打瞌睡', 'showDoze:'));
    heye.sleepItem = hitem('收起手机，好好睡觉', 'toggleSleep:'); menu.addItem(heye.sleepItem);
    menu.addItem($.NSMenuItem.separatorItem);
    ['何花飞来陪他工作','何花飞来，被何晔摸摸头','何花叼着项链过来'].forEach(function(title,i) {
        var item=hitem(title,'showBird:');item.tag=i;menu.addItem(item);
    });
    menu.addItem($.NSMenuItem.separatorItem);
    heye.pauseItem = hitem('暂停动画', 'togglePause:'); menu.addItem(heye.pauseItem);
    menu.addItem($.NSMenuItem.separatorItem);
    heye.sizeItems = [];
    [192,256,320].forEach(function(size, i) {
        var item = hitem(['缩小','恢复默认大小','放大'][i], 'resize:');
        item.tag = size; heye.sizeItems.push(item); menu.addItem(item);
    });
    menu.addItem($.NSMenuItem.separatorItem);
    heye.passItem = hitem('鼠标穿透', 'togglePass:'); menu.addItem(heye.passItem);
    heye.hideItem = hitem('暂时隐藏', 'toggleHidden:'); menu.addItem(heye.hideItem);
    menu.addItem(hitem('回到屏幕右下角', 'reset:'));
    menu.addItem($.NSMenuItem.separatorItem);
    menu.addItem(hitem('退出何晔桌宠', 'quitPet:', 'q'));
    heye.menu = menu;
    heye.statusItem = null; // VRS 合并版由主程序统一提供菜单栏入口。
    hmenuState();
}

function run() {
    if (heye.started) { if (heye.panel) heye.panel.orderFrontRegardless; return; }
    heye.started = true;
    try {
        var app = $.NSApplication.sharedApplication;
        app.setActivationPolicy(1); // Accessory app: menu-bar item, no Dock icon.
        heye.defaults = $.NSUserDefaults.alloc.initWithSuiteName('org.vrs.heye.desktoppet.v2');
        if(heye.defaults.boolForKey('heye-os-configured'))heye.osEnabled=heye.defaults.boolForKey('heye-os-enabled');
        else {heye.osEnabled=true;heye.defaults.setBoolForKey(true,'heye-os-enabled');heye.defaults.setBoolForKey(true,'heye-os-configured');}
        var savedSize = Number(heye.defaults.integerForKey('heye-size'));
        if ([192,256,320].indexOf(savedSize) !== -1) heye.size = savedSize;
        heye.motion = new HeYeMotion.Motion();
        if (heye.defaults.boolForKey('heye-mix-idle')) heye.motion.setIdleStyle(2);
        else if (heye.defaults.boolForKey('heye-hug-idle')) heye.motion.setIdleStyle(1);
        var root = ObjC.unwrap($.NSBundle.mainBundle.resourcePath);
        for(var gi=0;gi<7;gi++){
            var pic=$.NSImage.alloc.initWithContentsOfFile(root+'/assets/heye_gift'+gi+'.png');
            if(!pic||pic.isNil())throw new Error('生日图片缺失 '+gi);
            hgImages.push(pic);
        }
        var extraIdle=[];
        for(var vi=0;vi<11;vi++)extraIdle.push('vrs-'+vi,'vrs-u-'+vi);
        HeYeMotion.frames.concat(HeYeWolf.earFrames,extraIdle).forEach(function(name) {
            var image = $.NSImage.alloc.initWithContentsOfFile(root + '/base-frames/' + name + '.png');
            if (!image || image.isNil()) throw new Error('找不到图片 base-frames/' + name + '.png');
            heye.images[name] = image;
        });
        HeYeWolf.parts.forEach(function(name) {
            var image=$.NSImage.alloc.initWithContentsOfFile(root+'/wolf-parts/'+name+'.png');
            if(!image||image.isNil())throw new Error('找不到黑狼部件 '+name);
            image.size=$.NSMakeSize(HeYeWolf.atlasSize,HeYeWolf.atlasSize);
            heye.parts[name]=image;
        });
        HeYeWolf.foregroundFrames.forEach(function(name) {
            var image=$.NSImage.alloc.initWithContentsOfFile(root+'/foreground/'+name+'.png');
            if(!image||image.isNil())throw new Error('找不到小鸟图层 '+name);
            heye.fronts[name]=image;
        });
        heye.controller = $.VRSHeYePetController.alloc.init;
        // Borderless, non-activating panel. No input monitoring / Accessibility access.
        heye.panel = $.NSPanel.alloc.initWithContentRectStyleMaskBackingDefer(
            $.NSMakeRect(0,0,hextent(),hextent()), 128, 2, false
        );
        heye.panel.title = '何晔黑狼版桌宠 3.13.0';
        heye.panel.opaque = false;
        heye.panel.backgroundColor = $.NSColor.clearColor;
        heye.panel.hasShadow = false;
        heye.panel.level = 3;
        heye.panel.hidesOnDeactivate = false;
        heye.panel.releasedWhenClosed = false;
        heye.panel.collectionBehavior = 1 | 16 | 256;
        heye.view = $.VRSHeYePetView.alloc.initWithFrame($.NSMakeRect(0,0,hextent(),hextent()));
        heye.panel.contentView = heye.view;
        heye.osPanel=$.NSPanel.alloc.initWithContentRectStyleMaskBackingDefer($.NSMakeRect(0,0,320,82),128,2,false);
        heye.osPanel.opaque=false;heye.osPanel.backgroundColor=$.NSColor.clearColor;heye.osPanel.hasShadow=false;
        heye.osPanel.level=3;heye.osPanel.hidesOnDeactivate=false;heye.osPanel.releasedWhenClosed=false;
        heye.osPanel.collectionBehavior=1|16|256;heye.osPanel.ignoresMouseEvents=true;
        heye.osView=$.VRSHeYeOSView.alloc.initWithFrame($.NSMakeRect(0,0,320,82));
        heye.osLabel=$.NSTextField.alloc.initWithFrame($.NSMakeRect(16,8,288,66));
        heye.osLabel.bezeled=false;heye.osLabel.drawsBackground=false;heye.osLabel.editable=false;heye.osLabel.selectable=false;
        heye.osLabel.alignment=1;heye.osLabel.font=$.NSFont.systemFontOfSize(14.5);
        heye.osLabel.textColor=$.NSColor.colorWithCalibratedWhiteAlpha(0.18,1);
        heye.osLabel.cell.wraps=true;heye.osLabel.cell.scrollable=false;heye.osLabel.cell.lineBreakMode=0;
        heye.osView.addSubview(heye.osLabel);heye.osPanel.contentView=heye.osView;
        hconfigureOSGeometry();hscheduleRandomOS(Date.now());
        hmakeMenu();
        if (heye.defaults.boolForKey('heye-has-position')) {
            var x=Number(heye.defaults.doubleForKey('heye-x'));
            var y=Number(heye.defaults.doubleForKey('heye-y'));
            var previousCanvas=Number(heye.defaults.integerForKey('heye-canvas-size'))||704;
            // Preserve the doll's centre and baseline when adding transparent margins.
            x-=(HeYeMotion.canvasSize-previousCanvas)/2*hextent()/HeYeMotion.canvasSize;
            hplace(x,y,hscreenAt(x+hextent()/2,y+hextent()/2));
        } else hreset();
        hsave();
        heye.panel.orderFrontRegardless;
        heye.pose = heye.motion.advance(Date.now());
        heye.view.needsDisplay = true;
        heye.timer = $.NSTimer.timerWithTimeIntervalTargetSelectorUserInfoRepeats(
            1/30, heye.controller, 'tick:', null, true
        );
        heye.timer.tolerance = 0.008;
        $.NSRunLoop.mainRunLoop.addTimerForMode(heye.timer, $.NSRunLoopCommonModes);
    } catch (error) { hfail(error); }
}

function idle() { return 60; }
function reopen() { if (heye.panel) hreset(); }
