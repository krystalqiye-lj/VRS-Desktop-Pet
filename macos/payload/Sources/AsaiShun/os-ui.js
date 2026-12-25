/* Asai Shun OS bubble/runtime. Native AppKit only, no network. */
(function (root) {
  'use strict';
  ObjC.import('Cocoa');

  function numberRect(rect) {
    return {x:Number(rect.origin.x), y:Number(rect.origin.y), width:Number(rect.size.width), height:Number(rect.size.height)};
  }
  function screens() {
    var out=[], list=$.NSScreen.screens;
    for (var i=0;i<Number(list.count);i++) out.push(numberRect(list.objectAtIndex(i).visibleFrame));
    return out;
  }
  function screenAt(x,y) {
    var list=screens(), nearest=list[0], best=Infinity;
    for (var i=0;i<list.length;i++) {
      var s=list[i];
      if (x>=s.x&&x<=s.x+s.width&&y>=s.y&&y<=s.y+s.height) return s;
      var dx=Math.max(s.x-x,0,x-s.x-s.width),dy=Math.max(s.y-y,0,y-s.y-s.height),d=dx*dx+dy*dy;
      if (d<best) {best=d;nearest=s;}
    }
    return nearest||{x:0,y:0,width:1440,height:900};
  }
  function qingmingDay(year) {
    if (year>=2000&&year<=2099) {
      var y=year%100;
      return Math.floor(y*0.2422+4.81)-Math.floor(y/4);
    }
    return 4;
  }
  function specialDateKeys() {
    var nowJS=new Date(),year=nowJS.getFullYear(),month=nowJS.getMonth()+1,day=nowJS.getDate();
    var keys=[];
    if(month===1&&day===1)keys.push('holiday-newyear');
    if(month===2&&day===14)keys.push('holiday-valentine');
    if(month===6&&day===17)keys.push('birthday-shun');
    if(month===12&&day===25)keys.push('holiday-christmas');
    if(month===4&&day===qingmingDay(year))keys.push('holiday-qingming');
    try {
      var chinese=$.NSCalendar.calendarWithIdentifier($.NSCalendarIdentifierChinese);
      chinese.timeZone=$.NSTimeZone.localTimeZone;
      var units=$.NSCalendarUnitMonth|$.NSCalendarUnitDay;
      var comp=chinese.componentsFromDate(units,$.NSDate.date);
      var lm=Number(comp.month),ld=Number(comp.day),isLeap=false;
      try {isLeap=!!comp.isLeapMonth;} catch(ignoreLeap) {}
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
      try {nextLeap=!!next.isLeapMonth;} catch(ignoreNextLeap) {}
      if(!nextLeap&&Number(next.month)===1&&Number(next.day)===1&&!(lm===1&&ld===1&&!isLeap))
        keys.push('holiday-new-years-eve');
    } catch(ignoreCalendar) {}
    return keys;
  }

  ObjC.registerSubclass({
    name:'AsaiJunOSBubbleView', superclass:'NSView',
    methods:{
      'isOpaque':function(){return false;},
      'drawRect:':function(){
        var b=this.bounds,w=Number(b.size.width),h=Number(b.size.height);
        var scale=Math.max(0.55,Math.min(1.6,w/320));
        $.NSColor.clearColor.setFill;$.NSRectFillUsingOperation(b,$.NSCompositingOperationClear);
        var inset=Math.max(3,6*scale),radius=Math.max(9,18*scale);
        var path=$.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius(
          $.NSMakeRect(inset,inset,w-inset*2,h-inset*2),radius,radius);
        $.NSGraphicsContext.saveGraphicsState;
        try {
          var shadow=$.NSShadow.alloc.init;
          shadow.shadowColor=$.NSColor.colorWithCalibratedWhiteAlpha(0,0.14);
          shadow.shadowBlurRadius=Math.max(5,10*scale);
          shadow.shadowOffset=$.NSMakeSize(0,-Math.max(1,2*scale));
          shadow.set;
          $.NSColor.colorWithCalibratedWhiteAlpha(1,0.96).setFill;path.fill;
        } finally { $.NSGraphicsContext.restoreGraphicsState; }
        $.NSColor.colorWithCalibratedRedGreenBlueAlpha(0.72,0.68,0.63,0.68).setStroke;
        path.lineWidth=Math.max(0.7,scale);path.stroke;
      }
    }
  });

  function OSRuntime(osData, defaults, petWindow, getWidth, getHeight) {
    this.data=osData;this.defaults=defaults;this.petWindow=petWindow;
    this.getWidth=getWidth;this.getHeight=getHeight;
    this.enabled=true;this.panel=null;this.view=null;this.label=null;
    this.currentKind=null;this.text='';this.appearStart=0;this.fadeInEnd=0;this.fadeStart=0;this.until=0;
    this.pending=null;this.nextRandomAt=0;
    this.tapStreak=0;this.lastTapAt=-Infinity;
    this.lastSpecialSerial=0;this.lastCompanionSerial=0;this.lastSleeping=false;
    this.context={};
    this.familyPicker=osData.newFamilyPicker();
    this.familySerial=0;this.frozenAt=null;

    var configured=defaults.objectForKey('asai-os-configured');
    if(configured&&ObjC.unwrap(configured)!=null) this.enabled=!!defaults.boolForKey('asai-os-enabled');
    else {this.enabled=true;defaults.setBoolForKey(true,'asai-os-enabled');defaults.setBoolForKey(true,'asai-os-configured');defaults.synchronize;}

    this.panel=$.NSPanel.alloc.initWithContentRectStyleMaskBackingDefer(
      $.NSMakeRect(0,0,320,82),$.NSWindowStyleMaskBorderless|$.NSWindowStyleMaskNonactivatingPanel,$.NSBackingStoreBuffered,false);
    this.panel.opaque=false;this.panel.backgroundColor=$.NSColor.clearColor;this.panel.hasShadow=false;
    this.panel.level=$.NSFloatingWindowLevel;this.panel.hidesOnDeactivate=false;this.panel.releasedWhenClosed=false;
    this.panel.collectionBehavior=$.NSWindowCollectionBehaviorCanJoinAllSpaces|$.NSWindowCollectionBehaviorFullScreenAuxiliary|$.NSWindowCollectionBehaviorIgnoresCycle;
    this.panel.ignoresMouseEvents=true;
    this.view=$.AsaiJunOSBubbleView.alloc.initWithFrame($.NSMakeRect(0,0,320,82));
    this.label=$.NSTextField.alloc.initWithFrame($.NSMakeRect(16,8,288,66));
    this.label.bezeled=false;this.label.drawsBackground=false;this.label.editable=false;this.label.selectable=false;
    this.label.alignment=1;this.label.font=$.NSFont.systemFontOfSize(14.5);
    this.label.textColor=$.NSColor.colorWithCalibratedWhiteAlpha(0.18,1);
    this.label.cell.wraps=true;this.label.cell.scrollable=false;this.label.cell.lineBreakMode=0;
    this.view.addSubview(this.label);this.panel.contentView=this.view;
    this.configureGeometry();this.scheduleRandom(Date.now());
  }
  OSRuntime.prototype.scale=function(){return 1;};
  OSRuntime.prototype.configureGeometry=function(){
    var scale=this.scale(),bw=320*scale,bh=82*scale;
    var margin=Math.max(7,16*scale),font=Math.max(9.8,14.5*scale);
    this.panel.setContentSize($.NSMakeSize(bw,bh));
    this.view.setFrame($.NSMakeRect(0,0,bw,bh));
    this.label.setFrame($.NSMakeRect(margin,Math.max(4,8*scale),bw-margin*2,bh-Math.max(8,16*scale)));
    this.label.font=$.NSFont.systemFontOfSize(font);this.view.needsDisplay=true;
    return {bw:bw,bh:bh};
  };
  OSRuntime.prototype.position=function(){
    if(!this.panel||!this.petWindow)return;
    var pet=numberRect(this.petWindow.frame),g=this.configureGeometry(),bw=g.bw,bh=g.bh;
    var s=screenAt(pet.x+pet.width/2,pet.y+pet.height/2);
    var logicalScale=pet.width/440;
    var visibleTop=pet.y+pet.height-72*logicalScale;
    var gap=Math.max(2,5*this.scale());
    var x=pet.x+pet.width/2-bw/2,y=visibleTop+gap;
    x=Math.max(s.x+6,Math.min(x,s.x+s.width-bw-6));
    if(y+bh>s.y+s.height-6)y=s.y+s.height-bh-6;
    if(y<s.y+6)y=s.y+6;
    this.panel.setFrameDisplay($.NSMakeRect(x,y,bw,bh),false);
  };
  OSRuntime.prototype.save=function(){
    this.defaults.setBoolForKey(this.enabled,'asai-os-enabled');
    this.defaults.setBoolForKey(true,'asai-os-configured');this.defaults.synchronize;
  };
  OSRuntime.prototype.toggle=function(){
    this.enabled=!this.enabled;this.save();
    if(this.enabled){
      this.lastSpecialSerial=Number((this.context&&this.context.specialSerial)||0);
      this.lastCompanionSerial=Number((this.context&&this.context.companionSerial)||0);
      this.lastSleeping=!!(this.context&&this.context.sleeping);
      this.scheduleRandom(Date.now());
    } else this.hide();
    return this.enabled;
  };
  OSRuntime.prototype.scheduleRandom=function(now){this.nextRandomAt=(now||Date.now())+(4+Math.random()*4)*60*1000;};
  OSRuntime.prototype.active=function(now){return !!this.until&&(this.frozenAt!==null||(now||Date.now())<this.until);};
  OSRuntime.prototype.vrsDuration=function(text){var n=String(text||'').replace(/\s/g,'').length;return Math.max(3700,Math.min(5300,3700+Math.max(0,n-4)*65));};
  OSRuntime.prototype.showText=function(text,kind){
    if(!this.enabled||!text)return false;
    this.text=text;this.currentKind=kind||null;this.label.stringValue=text;
    this.position();this.panel.alphaValue=0;this.panel.orderFrontRegardless;
    var now=Date.now(),total=this.vrsDuration(text);this.appearStart=now;this.fadeInEnd=now+200;this.fadeStart=now+Math.max(200,total-300);this.until=now+total;
    return true;
  };
  OSRuntime.prototype.showKind=function(kind){return this.showText(this.data.pick(kind),kind);};
  OSRuntime.prototype.showClick=function(){
    var chosen=this.data.pickInteraction('click');
    return this.showText(chosen.text,chosen.kind);
  };
  OSRuntime.prototype.queueLatest=function(kind,opts){
    opts=opts||{};var now=Date.now();
    var item={kind:kind,expiresAt:now+(opts.ttl||4000),priority:opts.priority||1,stateType:opts.stateType||null,stateName:opts.stateName||null};
    if(!this.pending||item.priority>=this.pending.priority)this.pending=item;
  };
  OSRuntime.prototype.request=function(kind,opts){
    if(!this.enabled||!kind)return;
    opts=opts||{};var now=Date.now();
    if(!this.active(now)) {
      if(kind==='click')this.showClick();else this.showKind(kind);
      return;
    }
    if(opts.queue===false)return;
    this.queueLatest(kind,opts);
  };
  OSRuntime.prototype.handleTap=function(now,isRapid){
    if(!this.enabled)return;
    if(now-this.lastTapAt<=1800)this.tapStreak+=1;else this.tapStreak=1;
    this.lastTapAt=now;
    if(isRapid) {
      if(!this.active(now))this.showKind('rapid');
      else this.queueLatest('rapid',{ttl:1800,priority:3,stateType:'tap'});
      return;
    }
    if(this.tapStreak===1) {
      if(!this.active(now))this.showClick();
      else if(this.currentKind!=='click'&&this.currentKind!=='flirty'&&this.currentKind!=='rapid')
        this.queueLatest('click',{ttl:3000,priority:2});
    }
  };
  OSRuntime.prototype.validPending=function(p,now){
    if(!p||now>p.expiresAt)return false;
    var c=this.context||{};
    if(p.stateType==='special')return c.special===p.stateName;
    if(p.stateType==='companion')return c.companion===p.stateName;
    if(p.stateType==='drag')return !!c.dragging;
    if(p.stateType==='sleep')return !!c.sleeping;
    if(p.stateType==='tap')return this.tapStreak>0&&now-this.lastTapAt<=1800;
    return true;
  };
  OSRuntime.prototype.afterFinished=function(now){
    if(this.tapStreak&&now-this.lastTapAt>1800)this.tapStreak=0;
    var p=this.pending;this.pending=null;
    if(this.validPending(p,now)) {
      if(p.kind==='click')this.showClick();else this.showKind(p.kind);
    }
  };
  OSRuntime.prototype.hide=function(){
    if(this.panel)this.panel.orderOut(null);
    this.frozenAt=null;
    this.until=0;this.text='';this.currentKind=null;this.pending=null;this.tapStreak=0;this.lastTapAt=-Infinity;
  };
  OSRuntime.prototype.showIdle=function(){
    var chosen=this.data.pickIdle(specialDateKeys());
    if(chosen.kind==='idle-special-date'&&this.data.specialPools['birthday-shun'].indexOf(chosen.text)>=0)
      chosen.kind='birthday-shun';
    return this.showText(chosen.text,chosen.kind);
  };
  OSRuntime.prototype.observeEvents=function(now,c){
    if(c.specialSerial!==this.lastSpecialSerial) {
      this.lastSpecialSerial=c.specialSerial;
      if(c.special) {
        var ttl=c.special==='gaze'?14500:c.special==='coax'?10500:10000;
        this.request(c.special,{ttl:ttl,priority:4,stateType:'special',stateName:c.special});
      }
    }
    if(c.companionSerial!==this.lastCompanionSerial) {
      this.lastCompanionSerial=c.companionSerial;
      if(c.companion)this.request(c.companion,{ttl:11200,priority:2,stateType:'companion',stateName:c.companion});
    }
    if(c.sleeping&&!this.lastSleeping)this.request('sleep',{ttl:12000,priority:2,stateType:'sleep'});
    this.lastSleeping=!!c.sleeping;
  };
  OSRuntime.prototype.maybeRandom=function(now,c){
    if(!this.enabled||c.paused||c.dragging)return;
    var ready=c.idleEligible&&!c.family&&!this.active(now)&&!this.pending;
    if(this.data.holiday.tick(now,c.sleeping,ready,this.showText.bind(this),this.scheduleRandom.bind(this)))return;
    if(!this.nextRandomAt)this.scheduleRandom(now);
    if(now<this.nextRandomAt)return;
    if(this.active(now)||this.pending){this.nextRandomAt=now+(45+Math.random()*45)*1000;return;}
    if(c.sleeping){this.showKind('sleeping');this.scheduleRandom(now);return;}
    if(c.idleEligible){this.showIdle();this.scheduleRandom(now);return;}
    this.nextRandomAt=now+30000;
  };
  OSRuntime.prototype.familyUpdate=function(now,c){
    // Check the local calendar even when animation time is paused.
    if(!c.birthdayOpen){
      if(this.currentKind==='birthday-shun'||this.currentKind==='birthday-family')this.hide();
      return false;
    }
    var f=c.family;
    if(f&&this.familySerial!==f.serial){
      this.hide();
      this.familySerial=f.serial;
      this.lastCompanionSerial=c.companionSerial;
      this.lastSpecialSerial=c.specialSerial;
      this.showText(this.familyPicker(f.source),'birthday-family');
      this.panel.alphaValue=1;
    }
    if(this.currentKind==='birthday-family'){
      if(c.paused){
        if(this.frozenAt===null)this.frozenAt=now;
        return true;
      }
      if(this.frozenAt!==null){
        this.until+=now-this.frozenAt;this.fadeStart+=now-this.frozenAt;this.frozenAt=null;
      }
      if(f){
        // Keep the first caption visible until the last frame ends.
        this.fadeStart=Math.max(this.fadeStart,now);
        this.until=Math.max(this.until,now+300);
        return true;
      }
    }
    return !!f;
  };
  OSRuntime.prototype.update=function(now,c){
    this.context=c||{};
    if(!this.enabled){
      if(this.until||this.pending)this.hide();
      if(c.family)this.familySerial=c.family.serial;
      return;
    }
    if(this.familyUpdate(now,c))return;
    if(this.tapStreak&&now-this.lastTapAt>1800){
      this.tapStreak=0;
      if(this.pending&&this.pending.kind==='rapid')this.pending=null;
    }
    this.observeEvents(now,this.context);
    if(this.panel&&this.until) {
      if(now>=this.until) {
        this.panel.orderOut(null);this.until=0;this.currentKind=null;this.afterFinished(now);
      } else {
        var alpha=1;
        if(now<this.fadeInEnd)alpha=Math.max(0,Math.min(1,(now-this.appearStart)/(this.fadeInEnd-this.appearStart)));
        else if(now>=this.fadeStart)alpha=Math.max(0,(this.until-now)/(this.until-this.fadeStart));
        this.panel.alphaValue=alpha;this.position();
      }
    }
    this.maybeRandom(now,this.context);
  };
  OSRuntime.prototype.requestDrag=function(){this.request('drag',{ttl:2200,priority:2,stateType:'drag'});};
  OSRuntime.prototype.requestWake=function(){this.request('wake',{ttl:6500,priority:3});};
  OSRuntime.prototype.requestRapidDemo=function(){this.request('rapid',{ttl:1800,priority:2});};
  root.AsaiJunOSRuntime=OSRuntime;
}(typeof globalThis !== 'undefined' ? globalThis : this));
