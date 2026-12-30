/* Shared offline controller, ES5 for macOS JXA.
 * Wall-clock inactivity is separate from animation time. Automatic actions
 * never reset idleSince; only direct interaction with the doll does.
 */
var HeYeMotion = (function () {
    'use strict';
    var frames = ['work','work-tilt','blink','annoyed','smile','impatient',
        'lift','drowsy','doze','wake','sleep','sleep-lift','put-phone',
        'sleep-wake','sleep-land','bird-pet','bird-perch','bird-necklace',
        'bird-arrive','bird-nuzzle','bird-return','bird-leave'];
    var hugFrames = [
        'hug-idle0','hug-idle1','hug-idle2','hug-idle3','hug-idle4','hug-idle5',
        'hug-half0','hug-half1','hug-half2','hug-half3','hug-half4','hug-half5',
        'hug-blink0','hug-blink1','hug-blink2','hug-blink3','hug-blink4','hug-blink5',
        'hug-smile0','hug-smile1','hug-smile2','hug-smile3','hug-smile4','hug-smile5',
        'hug-curl1','hug-curl2','hug-curl3'
    ];
    var hugAction = [
        ['hug-curl1',0.10],['hug-curl2',0.13],['hug-curl3',2.00],
        ['hug-curl2',0.13],['hug-curl1',0.10]
    ];
    frames = frames.concat(hugFrames,["hug-lift0","hug-sleep-lift0","hug-sleep-land0","hug-sleep0","hug-sleep-wake0","hug-narrow0"]);
    // The same phone art sits over two small, already registered drawings.
    // A touch uses the corresponding ear, then a shorter second flick;
    // the tail settles independently after the original expression ends.
    var tapFaces=['smile','annoyed','impatient','work'];
    tapFaces.forEach(function(face){
        for(var i=0;i<5;i++)frames.push('tap-'+face+'-'+i);
    });
    for(var ti=0;ti<=5;ti++)frames.push('tap-tail-'+ti);
    var tapEars=[[0,.10],[1,.18],[2,.48],[1,.23],[2,.13],[1,.27],
        [0,.17],[1,.25],[0,.18],[1,.12],[0,.49]];
    var tapTail=[[0,.17],[1,.09],[2,.10],[3,.11],[4,.11],[5,.17],[4,.11],
        [3,.10],[2,.09],[1,.10],[0,.17],[1,.12],[2,.12],[3,.14],[4,.13],
        [3,.11],[2,.10],[1,.11],[0,.14],[1,.17],[0,.14]];
    function phoneTap(face,side,age) {
        var ear=sequenceFrame(tapEars,age+1e-9)||0;
        var tail=sequenceFrame(tapTail,age+1e-9)||0;
        if(ear&&side==='right')ear+=2;
        return ['tap-tail-'+tail,'tap-'+face+'-'+ear,face];
    }
    var hugLength = hugAction.reduce(function(t,cel) { return t+cel[1]; },0);
    var IDLE_SLEEP_MS = 30 * 60 * 1000;
    // One quiet gesture at a time. Values are the original drawing exposures in seconds.
    var quietCues=[
        [[1,.095],[2,.084],[3,.180],[2,.100],[1,.120]],
        [[4,.088],[5,.091],[6,.163],[5,.096],[4,.111]],
        [[8,.175],[7,.315],[8,.182],[0,.165],[9,.190],[10,.365],[9,.215]]
    ];
    var birdSequences = {
        perch: [['bird-arrive',0.9],['bird-perch',5.8],['bird-leave',1.1]],
        pet: [['bird-arrive',0.9],['bird-perch',1.4],['bird-pet',2.0],
            ['bird-nuzzle',1.8],['bird-pet',1.5],['bird-perch',0.9],['bird-leave',1.1]],
        necklace: [['bird-necklace',2.0],['bird-return',1.5],['bird-leave',1.1]]
    };
    function clamp(v,lo,hi) { return Math.max(lo,Math.min(hi,v)); }
    function smooth(v) { v=clamp(v,0,1);return v*v*(3-2*v); }
    function sequenceFrame(sequence, age) {
        for(var i=0;i<sequence.length;i++) {
            if(age<sequence[i][1]) return sequence[i][0];
            age-=sequence[i][1];
        }
        return null;
    }
    function Motion(random) {
        this.random=random||Math.random;
        this.time=0;this.last=null;this.wallNow=null;this.idleSince=null;
        this.paused=false;this.sleeping=false;this.sleepFromBird=false;
        this.mode='working';this.since=0;this.reaction='smile';this.afterWake=null;
        this.blinkAt=2.5+this.random()*2;this.blinkEnd=-1;
        this.nextDozeAt=120+this.random()*180;
        this.nextBirdAt=120+this.random()*180;this.lastBirdKind=null;this.birdKind='perch';
        this.nextWorkAt=4+this.random()*3;this.workUntil=-1;
        this.lastClick=-Infinity;this.clickCount=0;
        this.swing=0;this.swingSpeed=0;this.swingTarget=0;this.dragStamp=0;
        this.earSince=-100;this.earSide='left';this.nextEarAt=20+this.random()*20;this.quietDeadline=40;
        this.cue=null;this.cueStart=-1;this.cueEnd=-1;
        this.tailSince=-100;
        this.hug=false;this.mix=false;this.hugSince=-1;this.firstCurl=true;
        this.nextHugAt=Infinity;this.nextMixAt=Infinity;
        this.lastPose=null;this.touchKind='body';this.resumeNap=false;
    }
    Motion.prototype._queueQuiet=function(from) {
        this.nextEarAt=from+20+this.random()*20;
        this.quietDeadline=from+40;
    };
    Motion.prototype._quietDue=function() {
        var t=this.time;
        if(t+1e-9>=this.nextEarAt || t+.10>=this.quietDeadline)return true;
        // Near the deadline, use the available slot before a blink, head
        // tilt or cuddle instead of interrupting it halfway through.
        if(t<this.quietDeadline-5.3)return false;
        return t+.10>=this.blinkAt || (!this.hug&&t+.10>=this.nextWorkAt) ||
            (this.hug&&t+1.90>=this.nextHugAt) || (this.mix&&t+1.90>=this.nextMixAt);
    };
    Motion.prototype._stopQuiet=function() {
        this.cue=null;this.cueEnd=-1;
    };
    Motion.prototype._startQuiet=function() {
        var roll=this.random();
        this.cue=quietCues[roll<.25?0:roll<.5?1:2];
        this.cueStart=this.time;
        this.cueEnd=this.time+this.cue.reduce(function(total,cel){return total+cel[1];},0);
        this._queueQuiet(this.cueEnd);
    };
    Motion.prototype._mode=function(mode) {
        this._stopQuiet();
        // A touch or an authored event owns the doll until its last frame.
        if(this.hugSince>=0) this._finishHug();
        this.mode=mode;this.since=this.time;
    };
    Motion.prototype._settleHug=function() {
        this.blinkEnd=-1;this.blinkAt=this.time+2.3+this.random()*2.1;
    };
    Motion.prototype._finishHug=function() {
        this.hugSince=-1;
        this.nextHugAt=this.time+(this.firstCurl?8+this.random()*5:30+this.random()*30);
        this._settleHug();
    };
    Motion.prototype.setIdleStyle=function(style) {
        if(style!==0&&style!==1&&style!==2) return;
        if(style===(this.mix?2:this.hug?1:0)) return;
        this._stopQuiet();
        this.mix=style===2;
        this.nextMixAt=this.mix?this.time+18+this.random()*18:Infinity;
        if(style===0) {
            this.hug=false;this.hugSince=-1;this.nextHugAt=Infinity;
        } else if(style===1&&!this.hug) {
            this.hug=true;this._finishHug();
        } else if(this.mix&&!this.hug) {
            this.nextHugAt=this.time+(this.firstCurl?8+this.random()*5:30+this.random()*30);
        }
        if(!this.paused) this.lastPose=this.pose();
    };
    Motion.prototype.setHug=function(enabled) { this.setIdleStyle(enabled?1:0); };
    Motion.prototype.cuddle=function() {
        if(this.hug&&this.mode==='working'&&!this.paused&&this.hugSince<0) {
            this._stopQuiet();this.firstCurl=false;this.hugSince=this.time;
            this.lastPose=this.pose();
        }
        return this.lastPose;
    };
    Motion.prototype.touchCushion=function(now) {
        if(!this.hug || this.sleeping || ['working','ear-play','reaction'].indexOf(this.mode)<0)
            return this.pose();
        if(this.paused) this.setPaused(false,now);
        if(this.hugSince>=0) return this.pose();
        if(this.mode!=='working') this._work();
        this.clickCount=0;this.lastClick=-Infinity;
        this._touch(now);
        return this.cuddle();
    };
    Motion.prototype._hugIdle=function() {
        if(this.hugSince>=0) {
            if(this.time-this.hugSince+1e-9<hugLength) return true;
            this._finishHug();
            // Show the settled drawing before any other automatic event.
            if(this.mix) this.nextMixAt=Math.max(this.nextMixAt,this.time+1.0);
            return true;
        }
        if(this.hug&&this.time>=this.nextHugAt) {
            this.cuddle();
            return true;
        }
        if(this.mix&&this.time>=this.nextMixAt) {
            this.hug=!this.hug;
            this.nextMixAt=this.time+18+this.random()*18;
            if(this.hug) this._settleHug();
        }
        return false;
    };
    Motion.prototype._hugFrame=function() {
        if(this.hugSince>=0) return sequenceFrame(hugAction,this.time-this.hugSince+1e-9)||'hug-idle0';
        var tail=0;
        var age=this.time-this.since, shut=this.blinkEnd-this.time, face='idle';
        if(this.mode==='ear-play') {
            if(age>=0.55&&age<2.15) face=age<0.61||age>=2.08?'half':age<0.80||age>=2.00?'blink':'smile';
        } else if(shut>0) face=shut>0.18||shut<=0.06?'half':'blink';
        return 'hug-'+face+tail;
    };
    Motion.prototype._clock=function(now) {
        this.wallNow=this.wallNow===null?now:Math.max(this.wallNow,now);
        if(this.idleSince===null) this.idleSince=this.wallNow;
    };
    Motion.prototype._touch=function(now) {
        this._clock(now);this.idleSince=this.wallNow;
        this.nextDozeAt=this.time+180+this.random()*180;
    };
    Motion.prototype.idleMilliseconds=function(now) {
        if(this.idleSince===null) return 0;
        return Math.max(0,Math.max(this.wallNow,now)-this.idleSince);
    };
    Motion.prototype._scheduleBird=function() { this.nextBirdAt=this.time+150+this.random()*210; };
    Motion.prototype._work=function() {
        var fromBird=this.mode==='bird',fromEar=this.mode==='ear-play';
        this.sleeping=false;this.sleepFromBird=false;this.afterWake=null;
        this._mode('working');this.resumeNap=false;
        if(this.hug){this.nextHugAt=Math.max(this.nextHugAt,this.time+1);if(this.mix)this.nextMixAt=Math.max(this.nextMixAt,this.time+1);}
        this.nextDozeAt=fromEar?this.nextDozeAt:fromBird?Math.max(this.nextDozeAt,this.time+25):this.time+180+this.random()*240;
        this.blinkAt=this.time+2+this.random()*3;
        this.nextWorkAt=this.time+4+this.random()*4;this.workUntil=-1;
        if(this.nextEarAt<this.time+5) this._queueQuiet(this.time);
        if(!fromEar&&this.nextBirdAt<this.time+25) this._scheduleBird();
        // No _touch here: automatic returns never postpone deep sleep.
    };
    Motion.prototype._sleep=function(immediate) {
        this.sleepFromBird=this.mode==='bird';this.sleeping=true;this.afterWake=null;
        this._mode(immediate||this.paused?'sleeping':'sleep-enter');this.clickCount=0;
    };
    Motion.prototype._wake=function(reaction) {
        var wasAsleep=this.sleeping;
        this.sleeping=false;this.sleepFromBird=false;this._scheduleBird();
        if(wasAsleep&&!this.paused) { this.afterWake=reaction||null;this._mode('waking'); }
        else if(reaction) { this.reaction=reaction;this._mode('reaction'); }
        else this._work();
    };
    Motion.prototype._bird=function(kind) {
        if(!birdSequences[kind]) {
            var choices=['perch','pet','necklace'].filter(function(k){return k!==this.lastBirdKind;},this);
            kind=choices[Math.min(choices.length-1,Math.floor(this.random()*choices.length))];
        }
        this.birdKind=kind;this.lastBirdKind=kind;this.sleeping=false;
        this._mode('bird');this._scheduleBird();
    };
    Motion.prototype.advance=function(now) {
        this._clock(now);
        var dt=this.last===null?0:clamp((now-this.last)/1000,0,0.10);
        this.last=now;
        if(this.paused) return this.lastPose||this.pose();
        this.time+=dt;
        // Count only idle time with U. A short mix slot carries unused time
        // into the next one, without delaying the 30-minute sleep deadline.
        if(this.hug||this.mix) {
            var idle=this.mode==='working'||this.mode==='ear-play';
            if(!idle||!this.hug) this.nextHugAt+=dt;
            if(!idle&&this.mix) this.nextMixAt+=dt;
        }
        if(!this.sleeping&&this.mode!=='drag'&&this.mode!=='drop'&&
           this.idleMilliseconds(now)>=IDLE_SLEEP_MS) {
            // Resume directly in deep sleep after long Mac sleep/suspension.
            this._sleep(this.idleMilliseconds(now)>=IDLE_SLEEP_MS+5000);
        }
        var age=this.time-this.since;
        if(this.mode==='drag') {
            if(this.time-this.dragStamp>0.10) this.swingTarget*=Math.exp(-dt*7);
            var acceleration=(this.swingTarget-this.swing)*70-this.swingSpeed*12;
            this.swingSpeed+=acceleration*dt;
            this.swing=clamp(this.swing+this.swingSpeed*dt,-10,10);
        } else if(this.mode==='drop'&&age>=0.7) {
            if(this.resumeNap&&this.sleeping&&this.hug){
                this.resumeNap=false;this.sleeping=false;this._mode('dozing');this.since=this.time-4;
            }else if(this.sleeping) this._mode('sleeping');else this._work();
        } else if(this.mode==='reaction'&&age>=1.65) this._work();
        else if(this.mode==='ear-play'&&age>=2.6) this._work();
        else if(this.mode==='dozing'&&age>=10.6) this._work();
        else if(this.mode==='sleep-enter'&&age>=3.4+(this.sleepFromBird?0.9:0)) this._mode('sleeping');
        else if(this.mode==='waking'&&age>=1.8) {
            var reaction=this.afterWake;this.afterWake=null;
            if(reaction) { this.reaction=reaction;this._mode('reaction'); }
            else this._work();
        } else if(this.mode==='bird'&&!sequenceFrame(birdSequences[this.birdKind],age)) this._work();
        else if(this.mode==='working') {
            if(this.cue && this.time+1e-9<this.cueEnd) {
                this.lastPose=this.pose();return this.lastPose;
            }
            if(this.cue)this._stopQuiet();
            if((this.hug||this.mix)&&this._hugIdle()) {
                this.lastPose=this.pose();return this.lastPose;
            }
            if(this.time>=this.nextBirdAt) this._bird();
            else if(this.time>=this.nextDozeAt) this._mode('dozing');
            else if(this._quietDue()&&this.time>=this.blinkEnd&&
                    (this.hug||this.time>=this.workUntil)&&
                    (!this.hug||this.nextHugAt-this.time>1.7)&&
                    (!this.mix||this.nextMixAt-this.time>1.7)) {
                this._startQuiet();
            }
            else {
                if(this.time>=this.blinkAt&&(!this.hug||this.nextHugAt-this.time>0.3)) {
                    this.blinkEnd=this.time+(this.hug?0.24:0.17);this.blinkAt=this.time+3.4+this.random()*3.6;
                }
                if(this.time>=this.nextWorkAt) {
                    this.workUntil=this.time+1.7+this.random()*1.3;
                    this.nextWorkAt=this.workUntil+4+this.random()*6;
                }
            }
        }
        this.lastPose=this.pose();return this.lastPose;
    };
    // Retain both original lift poses, including the hand positions, the
    // pickup pivot and spring, and the release. Only the held item changes.
    Motion.prototype._withCushion=function(p,age) {
        function original(name){
            p.source=name;
            p.frame='hug-'+name+'0';
        }
        function face(name,wag,L,R){
            p.frame='hug-'+name+(wag||0);
            p.cels=[];
            if(wag)p.cels.push('wag'+wag);
            if(name!=='idle')p.cels.push(name);
            if(L)p.cels.push('earL'+L);
            if(R)p.cels.push('earR'+R);
        }
        function flick(t){
            return t<0?0:t<.09?1:t<.27?2:t<.37?1:t<.55?0:t<.66?1:t<.81?2:t<.94?1:0;
        }
        var mode=this.mode, t=age,nap=mode==='dozing',awake=mode==='waking';
        if(p.frame.indexOf('bird-')===0||mode==='working')return;
        // The closed-eye pickup has its own two-handed grip, including during
        // the release delay. Keep the existing pickup height and leg pivot.
        if(p.frame==='sleep-lift'){
            original('sleep-lift');
            p.angle=0;p.scaleX=p.scaleY=1;
            return;
        }
        if(p.frame==='lift'){
            original(p.frame);return;
        }
        if(mode==='drop'){
            if(this.sleeping) {
                original('sleep-land');
                p.angle=0;p.scaleX=p.scaleY=1;
                p.dy=3*Math.sin(Math.PI*clamp((t-.12)/.23,0,1));
            }
            else face(t<.32?'blink':t<.39?'half':'idle',0);
            return;
        }
        p.angle=0;p.dx=p.dy=0;p.scaleX=p.scaleY=1;
        if(mode==='ear-play'||mode==='reaction'){
            var kind=mode==='ear-play'?'ear':this.touchKind;
            var e=kind==='ear'?flick(age):0;
            var tail=0,eye='idle';
            if(kind==='ear'){
                face(eye,0,this.earSide==='left'?e:0,this.earSide==='right'?e:0);
                return;
            }
            if(kind==='tail'){
                var swish=[1,3,5,5,3,1,0,2,4,5,5,3,1,0,2,4,5,4,3,2,1];
                tail=swish[Math.floor(t/.073)]||0;
                eye=t<.10?'half':t<.24?'blink':t<1.32?'smile':t<1.45?'half':'idle';
            }else if(this.reaction==='smile'){
                tail=[0,1,2,3,3,2,1,0,1,2,2,1,0][Math.floor(t/.12)]||0;
                eye=t<.07||t>=1.47?'half':'smile';
            }else eye=this.reaction==='annoyed'?'narrow':'half';
            face(eye,tail);
            return;
        }
        if(mode==='sleeping'){original('sleep');return;}
        if(nap||mode==='sleep-enter'||awake){
            if(awake||nap&&age>=8.9){
                t=awake?age:age-8.9;
                if(t<.12)original('sleep-land');
                else if(t<.94)original('sleep-wake');
                else face(t<1.18?'half':t<1.35?'blink':t<1.45?'half':'idle',0);
                return;
            }
            if(!nap&&this.sleepFromBird)t-=.9;
            if(t<1.52){
                var a=t<.18?'narrow':t<.73?'half':t<.99?'blink':'half';
                face(a,0,t>.92?1:0,t>1.13?1:0);
            }else if(t<2.3)original('sleep-wake');
            else if(t<2.95||nap&&t>8.43)original('sleep-land');
            else original('sleep');
        }
    };
    Motion.prototype.pose=function() {
        var t=this.time,age=t-this.since;
        var pose={frame:'work',scaleX:1,scaleY:1+Math.sin(t*1.55)*0.004,
            angle:Math.sin(t*0.8)*0.32,dx:0,dy:0,pivotX:0.5,pivotY:710/832,mode:this.mode};
        if(this.hug&&(this.mode==='working'||this.mode==='ear-play')) {
            // The complete cel already includes ears, hands, feet and tail.
            pose.frame=this._hugFrame();pose.scaleY=1;pose.angle=0;
        } else if(this.mode==='drag') {
            pose.frame=this.sleeping?'sleep-lift':'lift';pose.angle=this.swing;
            pose.pivotY=247.68/832;pose.dy=-4*smooth(age/0.12);pose.scaleY=1;
        } else if(this.mode==='drop') {
            if(age<0.12) {
                pose.frame=this.sleeping?'sleep-lift':'lift';pose.angle=this.swing*(1-age/0.12);
                pose.dy=-4+4*smooth(age/0.12);pose.pivotY=247.68/832;
            } else {
                var p=(age-0.12)/0.58;
                pose.frame=this.sleeping?'sleep-land':age<0.32?'blink':'work';pose.angle=0;
                var bounce=Math.sin(p*Math.PI*2)*Math.exp(-p*4);
                pose.scaleY=1-0.028*bounce;pose.scaleX=1+0.008*bounce;
            }
        } else if(this.mode==='reaction') {
            pose.frame=this.reaction;var pulse=Math.sin(clamp(age/0.42,0,1)*Math.PI);
            if(this.reaction==='smile') pose.angle+=pulse;
            else if(this.reaction==='annoyed') pose.angle-=pulse*0.8;
            else pose.angle=Math.sin(age*10)*0.45*Math.exp(-age*3);
        } else if(this.mode==='ear-play') {
            pose.frame=age<0.6?'work':age<0.8?'blink':age<2.0?'smile':'work';
        } else if(this.mode==='dozing') {
            if(age<2.6) {
                pose.frame=(age>0.8&&age<1.03)?'blink':'drowsy';pose.dy=smooth(age/2.6)*2;
            } else if(age<8.9) {
                pose.frame='doze';var nod=(Math.sin((age-2.6)*1.4)+1)/2;
                pose.dy=2+nod*2.5;pose.angle=nod*0.55;
            } else {
                pose.frame=age<9.03?'blink':'wake';
                pose.dy=-1.8*Math.sin(clamp((age-8.9)/0.55,0,1)*Math.PI);pose.angle=0;
            }
        } else if(this.mode==='sleep-enter') {
            if(this.sleepFromBird&&age<0.9) pose.frame='bird-leave';
            else {
                var a=age-(this.sleepFromBird?0.9:0);
                pose.frame=a<0.9?'drowsy':a<2.1?'put-phone':a<2.8?'sleep-land':'sleep';
                pose.angle=0;pose.dy=smooth(a/3.4)*1.5;
            }
        } else if(this.mode==='sleeping') {
            pose.frame='sleep';pose.scaleY=1+Math.sin(t*1.1)*0.003;
            pose.angle=Math.sin(t*0.45)*0.18;pose.dy=1.5;
        } else if(this.mode==='waking') {
            pose.frame=age<1.35?'sleep-wake':'wake';pose.angle=0;pose.dy=1.5*(1-smooth(age/1.8));
        } else if(this.mode==='bird') {
            pose.frame=sequenceFrame(birdSequences[this.birdKind],age)||'work';
            // Approved frames already contain the doll and bird at the same scale.
            pose.angle=Math.sin(t*0.9)*0.25;
        } else {
            if(t<this.blinkEnd) pose.frame='blink';else if(t<this.workUntil) pose.frame='work-tilt';
            pose.angle+=Math.sin(t*3.3)*0.22*Math.max(0,Math.sin(t*0.71));
        }
        if(this.hug)this._withCushion(pose,age);
        if(this.mode==='working'&&this.cue&&this.time<this.cueEnd){
            pose.quietCel=sequenceFrame(this.cue,t-this.cueStart+1e-9)||0;
        }
        var earAge=t-this.earSince;
        if(!this.hug&&this.touchKind==='ear'&&earAge>=0&&earAge<2.6-1e-9&&
           (this.mode==='reaction'||this.mode==='working')&&tapFaces.indexOf(pose.frame)>=0) {
            pose.tap=phoneTap(pose.frame,this.earSide,earAge);
            pose.angle=pose.dx=pose.dy=0;pose.scaleX=pose.scaleY=1;
            pose.wolf={left:0,right:0,tail:0,tailScale:1};
        } else pose.wolf=this.wolfPose();
        return pose;
    };
    Motion.prototype.wolfPose=function() {
        var t=this.time,quiet=this.sleeping?0.2:this.mode==='dozing'?0.5:1;
        // Changing from seated to carried must not restart the ear droop.
        if(this.hug&&this.sleeping&&this.mode!=='sleep-enter')
            return {left:-8,right:8,tail:5,tailScale:1};
        if(this.mode==='working'&&t-this.earSince>=2.6&&t-this.tailSince>=2)
            return {left:0,right:0,tail:0,tailScale:1};
        var r={left:Math.sin(t*1.18)*1.8*quiet,right:Math.sin(t*1.03+0.7)*1.6*quiet,
            tail:Math.sin(t*1.25+0.3)*2.6*quiet,tailScale:1+Math.sin(t*1.55)*0.010*quiet};
        var rest=this.sleeping?smooth((t-this.since)/2.2):0;
        r.left-=rest*8;r.right+=rest*8;r.tail+=rest*5;
        var age=t-this.earSince;
        if(!this.sleeping&&age>=0&&age<2.6) {
            var fold=age<0.65?smooth(age/0.65):1-smooth((age-0.65)/1.45);
            var twitch=age>0.9?Math.sin((age-0.9)*14)*Math.exp(-(age-0.9)*3)*3:0;
            r[this.earSide]+=(this.earSide==='left'?-1:1)*(fold*11+twitch);
            r.tail+=Math.sin(age*9)*Math.sin(Math.min(age/2.6,1)*Math.PI)*3;
        }
        var tailAge=t-this.tailSince;
        if(!this.sleeping&&tailAge>=0&&tailAge<2) r.tail+=Math.sin(tailAge*11)*Math.exp(-tailAge*1.8)*8;
        if(this.mode==='drag') {
            r.left-=this.swing*0.65;r.right-=this.swing*0.5;r.tail-=this.swing*0.35;
        } else if(this.mode==='drop') {
            var ageDrop=t-this.since,settle=Math.exp(-ageDrop*6)*Math.cos(ageDrop*14);
            r.left-=this.swing*0.65*settle;r.right-=this.swing*0.5*settle;
        }
        return r;
    };
    Motion.prototype.touchEar=function(now,side) {
        this.click(now);this.touchKind='ear';if(this.hug)this.clickCount=0;this.earSide=side==='right'?'right':'left';this.earSince=this.time;
        this._queueQuiet(this.time+2.6);
        this.lastPose=this.pose();return this.lastPose;
    };
    Motion.prototype.touchTail=function(now) {
        this.click(now);this.touchKind='tail';if(this.hug)this.clickCount=0;this.tailSince=this.time;this._queueQuiet(this.time+2);this.lastPose=this.pose();return this.lastPose;
    };
    Motion.prototype.click=function(now) {
        this.advance(now);if(this.mode==='drag') return this.pose();this._touch(now);
        if(this.hug&&this.mode==='dozing'&&this.time-this.since>=2.3&&this.time-this.since<8.9)this.sleeping=true;
        this.touchKind='body';this.clickCount=this.wallNow-this.lastClick<1800?this.clickCount+1:1;this.lastClick=this.wallNow;
        var sleepy=this.sleeping||this.mode==='dozing'||this.mode==='waking';
        // A normal single tap is always the approved smile reaction. Repeated taps
        // escalate visually; the OS layer separately handles live streak wording.
        var reaction=this.clickCount>=3?'impatient':this.clickCount===2?'annoyed':
            sleepy?'annoyed':'smile';
        this._wake(reaction);this.lastPose=this.pose();return this.lastPose;
    };
    Motion.prototype.pat=function(now) {
        this.advance(now);this._touch(now);this.touchKind='head';this.clickCount=0;this._wake('smile');
        this.lastPose=this.pose();return this.lastPose;
    };
    Motion.prototype.beginDrag=function(now) {
        this.advance(now);this._touch(now);
        var napAge=this.time-this.since;
        this.resumeNap=this.hug&&((this.mode==='dozing'&&napAge>=2.3&&napAge<8.9)||(this.mode==='drop'&&this.resumeNap));
        if(this.resumeNap)this.sleeping=true;
        // Carry sleeping through pickup and landing. Dragging is not waking.
        this.swing=0;this.swingSpeed=0;this.swingTarget=0;this.dragStamp=this.time;
        this._mode('drag');this.lastPose=this.pose();return this.lastPose;
    };
    Motion.prototype.dragVelocity=function(pixelsPerSecond) {
        this.swingTarget=clamp(-pixelsPerSecond*0.010,-9,9);this.dragStamp=this.time;
        if(this.paused) this.swing=this.swingTarget;
        this.lastPose=this.pose();return this.lastPose;
    };
    Motion.prototype.endDrag=function(now) {
        this.advance(now);this._touch(now);this._mode('drop');this.clickCount=0;
        if(this.paused) { if(this.sleeping) this._mode('sleeping');else this._work(); }
        this.lastPose=this.pose();return this.lastPose;
    };
    Motion.prototype.startDoze=function(now,stayAsleep) {
        this.advance(now);this._touch(now);this.clickCount=0;
        if(stayAsleep) this._sleep(false);else { this.sleeping=false;this._mode('dozing'); }
        this.lastPose=this.pose();return this.lastPose;
    };
    Motion.prototype.wake=function(now) {
        this.advance(now);this._touch(now);this.clickCount=0;if(this.hug&&this.mode==='dozing'&&this.time-this.since>=2.3&&this.time-this.since<8.9)this.sleeping=true;this._wake(null);
        this.lastPose=this.pose();return this.lastPose;
    };
    Motion.prototype.showBird=function(now,kind) {
        this.advance(now);this._touch(now);this.clickCount=0;this._bird(kind);
        this.lastPose=this.pose();return this.lastPose;
    };
    Motion.prototype.setPaused=function(value,now) {
        this.advance(now);this.paused=!!value;this.last=now;
        if(!this.paused) this.advance(now);
        this.lastPose=this.pose();return this.lastPose;
    };
    function clampPosition(x,y,width,height,screen) {
        return {x:clamp(x,screen.x,screen.x+Math.max(0,screen.width-width)),
            y:clamp(y,screen.y,screen.y+Math.max(0,screen.height-height))};
    }
    return {Motion:Motion,frames:frames,canvasSize:832,referenceSize:640,
        idleSleepMilliseconds:IDLE_SLEEP_MS,clampPosition:clampPosition};
}());
