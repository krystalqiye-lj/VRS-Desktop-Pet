/* Shared, dependency-free controller for the native Mac app and offline preview. */
var ChiMotion = (function () {
    'use strict';
    // Each row is a single cue. Durations are per drawing (milliseconds).
    var quietCues=[
        [[95,1],[84,2],[180,3],[100,2],[120,1]],
        [[88,4],[91,5],[163,6],[96,5],[111,4]],
        [[175,8],[315,7],[182,8],[165,0],[190,9],[365,10],[215,9]]
    ];
    function cueFrame(clip, elapsed) {
        for(var i=0;i<clip.length;i++){
            if(elapsed<clip[i][0])return 'vrs-'+clip[i][1];
            elapsed-=clip[i][0];
        }
        return 'vrs-0';
    }
    var frames=['idle','blink','glance','ear-flick','shy','tsundere','ear-touch','tail-startle','tail-shy','lift','lift-grumpy','drowsy','doze','sleep','praise'];
    var layout={scale:0.8377781413612565,x:0.09714496073298429,y:0.058341513961605695};
    function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
    var scenes={"mac":[["mac1",1100],["mac2",1350],["mac3",1230],["mac4",1150],["mac5",1280]],"joke":[["joke1",1950],["joke2",1350],["joke3",980],["joke4",1250],["joke5",1100]],"gift":[["gift1",720],["gift2",920],["gift3",720],["gift4",1000],["giftHover",840],["giftPeek",1000],["giftPress",480],["giftHover",520],["giftPeek",880],["giftPress",560],["giftGiggle",1560],["gift5",1200]]};
    var offsets={"mac1":[0,-2],"mac2":[-0.5,-2.5],"mac3":[-0.5,-2],"mac4":[-1.5,-2.5],"mac5":[-1.5,-3.5],"joke1":[0,-0.5],"joke2":[-1,-3.5],"joke3":[-0.5,-2],"joke4":[-0.5,-3],"joke5":[-4.5,-5],"gift1":[-0.5,-0.5],"gift2":[-1.5,-1.5],"gift3":[-2.5,-1.5],"gift4":[-3,-2],"gift5":[-1,-1],"giftPeek":[-3,-2],"giftPress":[-3.5,-3],"giftHover":[-3,-2.5],"giftGiggle":[-2,-1.5]};
    frames=frames.concat(Object.keys(offsets));
    for(var celIndex=0;celIndex<=10;celIndex++)frames.push('vrs-'+celIndex);
    function birthday(now){
        var d=new Date(now);
        return d.getMonth()===1 && d.getDate()===5;
    }
    function Motion(random){
        this.random=random||Math.random; this.last=null; this.now=0;
        this.lastInteraction=null; this.paused=false; this.pauseAt=null; this.sleeping=false;
        this.mode='idle'; this.since=0; this.reaction='glance'; this.clickCount=0; this.lastClick=-Infinity;
        this.blinkAt=0; this.blinkUntil=0; this.idleAt=0; this.idleUntil=0; this.idleFrame='idle'; this.napAt=0;
        this.cueAt=Infinity;this.cue=null;this.cueEnd=0;
        this.dragGrumpy=false; this.sleepAfter=600000; this.drowsyAfter=540000;
        this.scene=null; this.tap=null; this.chance=0.30;
        this.readyAt={mac:0,joke:0}; this.idleRollAt=Infinity; this.pendingIdle='';
    }
    Motion.prototype._mode=function(mode){this.mode=mode;this.since=this.now;};
    Motion.prototype._schedule=function(){
        this.cue=null;this.cueEnd=0;
        this.cueAt=this.now+20000+Math.floor(this.random()*20000);
        this.blinkAt=this.now+2500+this.random()*3500;
        this.idleAt=this.now+6000+this.random()*8000;
        this.napAt=this.now+60000+this.random()*60000;
        this.idleUntil=0;this.blinkUntil=0;
    };
    Motion.prototype._nextRoll=function(){this.idleRollAt=this.now+120000+this.random()*120000;};
    Motion.prototype._awake=function(){this.sleeping=false;this._mode('idle');this._schedule();};
    Motion.prototype._touch=function(){
        this.lastInteraction=this.now;this.sleeping=false;this.pendingIdle='';this.tap=null;this._nextRoll();
    };
    Motion.prototype.roll=function(){
        // One draw. Cooling down one scene never increases the other one's chance.
        var r=this.random(),key=r<this.chance?'mac':r<2*this.chance?'joke':'';
        return key && this.now>=this.readyAt[key]?key:'';
    };
    Motion.prototype._start=function(key,auto){
        if(this.scene||this.paused||this.mode==='drag'||!scenes[key]||(key==='gift'&&!birthday(this.now)))return false;
        if(!auto)this._touch();
        this.tap=null;this.clickCount=0;this.lastClick=-Infinity;
        this.sleeping=false;this.pendingIdle='';this.blinkUntil=0;this.idleUntil=0;
        this._mode(key);
        this.scene={key:key,index:0,auto:auto,until:this.now+scenes[key][0][1]};
        this.lastPose=this.pose();
        return true;
    };
    Motion.prototype.play=function(key,now){
        if(this.scene||this.paused||this.tap||this.mode==='drag'||!scenes[key]||(key==='gift'&&!birthday(now)))return false;
        this.now=now;return this._start(key,false);
    };
    Motion.prototype.remaining=function(){
        var s=this.scene;if(!s)return 0;
        var n=Math.max(0,s.until-(this.paused?this.pauseAt:this.now)),seq=scenes[s.key];
        for(var i=s.index+1;i<seq.length;i++)n+=seq[i][1];
        return n;
    };
    Motion.prototype._finish=function(){
        var s=this.scene;
        this.scene=null;
        if(s.key!=='gift')this.readyAt[s.key]=this.now+90000;
        if(!s.auto)this._touch();
        this._awake();
        if(this.paused)this.pauseAt=this.now;
        this._rest();
    };
    Motion.prototype._rest=function(){
        var quiet=this.now-this.lastInteraction;
        if(quiet<this.drowsyAfter)return false;
        this.pendingIdle='';this.idleRollAt=Infinity;
        if(quiet>=this.sleepAfter){this.sleeping=true;this._mode('sleep');}
        else if(this.mode!=='drowsy')this._mode('drowsy');
        return true;
    };
    Motion.prototype._stepScene=function(){
        var s=this.scene,seq=scenes[s.key];
        if(this.now<s.until)return;
        s.index++;
        if(s.index===seq.length){this._finish();return;}
        // Present every drawing even after an AppKit stall, without skipping the intermediate poses.
        var duration=seq[s.index][1];
        s.until=Math.max(s.until+duration,this.now+0.9*duration);
    };
    Motion.prototype.advance=function(now,blockIdle,holdInput){
        this.now=now;
        if(this.last===null){this.since=now;this._schedule();this._touch();}
        this.last=now;
        if(this.scene&&this.scene.key==='gift'&&!birthday(now))this._finish();
        if(this.paused)return this.lastPose=this.pose();
        if(this.scene){
            this._stepScene();
        }else if(this.tap){
            if(now>=this.tap.due&&!holdInput)this._commitTap();
        }else{
            var age=now-this.since;
            if(this.mode==='drag'||this.mode==='sleep'){
                // Persistent until a user gesture.
            }else if(this.mode==='drop'){if(age>=400)this._awake();}
            else if(this.mode==='reaction'){if(age>=2200)this._awake();}
            else if(this.mode==='ear'){if(age>=2600)this._awake();}
            else if(this.mode==='tail'){if(age>=2400)this._awake();}
            else if(this.mode==='sleep-entry'){if(age>=4000){this.sleeping=true;this._mode('sleep');}}
            else if(!this._rest()){
                if(!holdInput&&now>=this.idleRollAt){
                    this.pendingIdle=this.roll();this._nextRoll();
                }
                if(this.mode==='nap'&&age>=6500)this._awake();
                if(this.mode==='idle'){
                    if(this.pendingIdle){
                        if(!blockIdle&&!holdInput&&now>=this.idleUntil&&now>=this.blinkUntil&&now>=this.cueEnd)this._start(this.pendingIdle,true);
                    }else if(now>=this.napAt&&!holdInput&&now>=this.cueEnd)this._mode('nap');
                    else{
                        if(now>=this.cueEnd){
                            this.cue=null;
                            if(!holdInput&&!blockIdle&&now>=this.cueAt&&now>=this.blinkUntil&&now>=this.idleUntil){
                                var choice=this.random();
                                this.cue=quietCues[choice<.25?0:choice<.5?1:2];
                                this.cueStart=now;
                                this.cueEnd=now+this.cue.reduce(function(sum,item){return sum+item[0];},0);
                                this.cueAt=this.cueEnd+20000+Math.floor(this.random()*20000);
                            }else if(now>=this.blinkAt){
                                this.blinkUntil=now+160;this.blinkAt=now+3500+this.random()*3500;
                            }else if(now>=this.idleAt&&now>=this.blinkUntil){
                                if(this.random()>=.65){this.idleFrame='glance';this.idleUntil=now+1100;}
                                this.idleAt=now+7000+this.random()*9000;
                            }
                        }
                    }
                }
            }
        }
        return this.lastPose=this.pose();
    };
    Motion.prototype.pose=function(){
        var t=this.paused?this.pauseAt:this.now,age=t-this.since;
        var p={frame:'idle',scaleX:1,scaleY:1,angle:0,dx:0,dy:0,pivotX:.5,pivotY:.855,mode:this.mode};
        if(this.scene){
            p.frame=scenes[this.scene.key][this.scene.index][0];
            // The same registration as the accepted preview, in panel units.
            var off=offsets[p.frame],unit=640*layout.scale/1254;
            p.dx=off[0]*unit;p.dy=off[1]*unit;
        }else if(this.mode==='drag'){p.frame=age>700&&this.dragGrumpy?'lift-grumpy':'lift';}
        else if(this.mode==='drop'){p.frame=age<100?'lift':age<220?'blink':'idle';}
        else if(this.mode==='reaction'||this.mode==='tap'){p.frame=this.reaction;}
        else if(this.mode==='ear'){p.frame=age<150?'ear-flick':'ear-touch';}
        else if(this.mode==='tail'){p.frame=age<550?'tail-startle':this.tailVariant;}
        else if(this.mode==='sleep'){p.frame='sleep';}
        else if(this.mode==='sleep-entry'){p.frame=age<1600?'drowsy':'doze';}
        else if(this.mode==='nap'){p.frame=age<1700?'drowsy':'doze';}
        else if(this.mode==='drowsy'){p.frame=(Math.floor(age/2500)%3===0)?'drowsy':'doze';}
        else if(t<this.blinkUntil)p.frame='blink';
        else if(t<this.idleUntil)p.frame=this.idleFrame;
        else if(this.mode==='idle')p.frame=this.cue&&t<this.cueEnd?cueFrame(this.cue,t-this.cueStart):'vrs-0';
        return p;
    };
    Motion.prototype._commitTap=function(){
        var key=this.tap.key;this.tap=null;
        if(key)this._start(key,false);
        else this._mode('reaction');
    };
    Motion.prototype.click=function(now){
        if(this.scene||this.paused||this.mode==='drag')return this.pose();
        var prev=this.tap,was=this.sleeping;
        this.now=now;this._touch();
        this.clickCount=prev?prev.n+1:1;this.lastClick=now;
        var key=prev||was?'':this.roll();
        this.reaction=key?'idle':this.clickCount>=3?'tsundere':this.clickCount===2?'shy':this.random()<.62?'glance':this.random()<.8?'shy':'tsundere';
        if(was||this.clickCount>=3)this._mode('reaction');
        else{this.tap={key:key,n:this.clickCount,due:now+380};this._mode('tap');}
        return this.lastPose=this.pose();
    };
    Motion.prototype.interact=function(zone,now){
        if(zone==='ear')return this.touchEar(now);
        if(zone==='tail')return this.touchTail(now);
        return this.click(now);
    };
    Motion.prototype._begin=function(now){
        if(this.paused||this.scene)return false;
        this.now=now;this._touch();this.clickCount=0;return true;
    };
    Motion.prototype.touchEar=function(now){if(this._begin(now))this._mode('ear');return this.lastPose=this.pose();};
    Motion.prototype.touchTail=function(now){if(this._begin(now)){this.tailVariant=this.random()<.65?'shy':'tail-shy';this._mode('tail');}return this.lastPose=this.pose();};
    Motion.prototype.pat=function(now){return this.praise(now);};
    Motion.prototype.praise=function(now){if(this._begin(now)){this.reaction='praise';this._mode('reaction');}return this.lastPose=this.pose();};
    Motion.prototype.startDoze=function(now,stay){if(this._begin(now)){this.sleeping=!!stay;this._mode(stay?'sleep-entry':'nap');}return this.lastPose=this.pose();};
    Motion.prototype.wake=function(now){if(this._begin(now))this._awake();return this.lastPose=this.pose();};
    Motion.prototype.beginDrag=function(now){if(this._begin(now)){this.dragGrumpy=this.random()<.35;this._mode('drag');}return this.lastPose=this.pose();};
    Motion.prototype.dragVelocity=function(){return this.pose();};
    Motion.prototype.endDrag=function(now){if(this.mode==='drag'&&this._begin(now))this._mode('drop');return this.lastPose=this.pose();};
    Motion.prototype.setPaused=function(value,now){
        if(value===this.paused)return this.pose();
        this.now=now;
        if(value)this.pauseAt=now;
        else{
            var d=now-this.pauseAt;
            this.since+=d;this.lastInteraction+=d;this.blinkAt+=d;this.blinkUntil+=d;
            this.cueAt+=d;if(this.cue){this.cueStart+=d;this.cueEnd+=d;}
            this.idleAt+=d;this.idleUntil+=d;this.napAt+=d;this.idleRollAt+=d;
            if(this.tap)this.tap.due+=d;
            if(this.scene)this.scene.until+=d;
            this.pauseAt=null;
        }
        this.paused=!!value;this.last=now;return this.lastPose=this.pose();
    };
    function clampPosition(x,y,w,h,s){return{x:clamp(x,s.x,s.x+Math.max(0,s.width-w)),y:clamp(y,s.y,s.y+Math.max(0,s.height-h))};}
    function imagePoint(x,y,p){
        var dx=x-p.pivotX-p.dx/640,dy=y-p.pivotY-p.dy/640,a=-p.angle*Math.PI/180;
        var xx=(dx*Math.cos(a)-dy*Math.sin(a))/p.scaleX+p.pivotX;
        var yy=(dx*Math.sin(a)+dy*Math.cos(a))/p.scaleY+p.pivotY;
        return{x:(xx-layout.x)/layout.scale,y:(yy-layout.y)/layout.scale};
    }
    function hitTest(x,y,p){
        var q=imagePoint(x,y,p),mask=typeof ChiHitMasks!=='undefined'?ChiHitMasks[p.frame]:null;
        if(q.x<0||q.x>=1||q.y<0||q.y>=1)return null;
        if(mask&&mask[Math.floor(q.y*64)].charAt(Math.floor(q.x*64))!=='1')return null;
        var earLeft=p.frame==='vrs-3' ? .18 : .19;
        if(q.y<.30&&((q.x>earLeft&&q.x<.45)||(q.x>.67&&q.x<.96)))return 'ear';
        var tailMax=p.frame==='sleep'?.33:.32;
        if(q.x<tailMax&&q.y>.55)return 'tail';
        if((p.frame==='vrs-7'||p.frame==='vrs-8')&&q.x<.19&&q.y>.48)return 'tail';
        return 'body';
    }
    return{scenes:scenes,offsets:offsets,birthday:birthday,Motion:Motion,frames:frames,layout:layout,clampPosition:clampPosition,hitTest:hitTest,imagePoint:imagePoint};
}());
if(typeof module!=='undefined')module.exports=ChiMotion;
