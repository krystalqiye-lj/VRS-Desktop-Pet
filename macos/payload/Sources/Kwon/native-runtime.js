/* Native host adapter. All interactions and frame choices use the approved demo. */
var KwonNative = (function () {
    'use strict';
    function Runtime(options) {
        options=options||{};
        this.engine=new VRSKwonCore.BirthdayDemo(options);
        this.idle=new VRSKwonCore.IdleFramePlayer(options.random);
        this.tail=new VRSKwonCore.TailFramePlayer();
        this.clock=0;this.lastWall=null;this.paused=false;this.hidden=false;
        this.key='cat/idle';
        // Retain every original Mac daily/rare/team/past/desire and holiday pool.
        // Birthday idle remains the approved, independent 30% choice.
        if(options.pickDaily){
            this.engine.tickHoliday=function(now){
                var engine=this;
                var ready=!this.active(now)&&!this.pending&&!this.busy()&&!this.preparingGift&&
                    !this.normal&&!this.press&&!(this.tapSession&&this.tapSession.decision);
                return KwonOS.holiday.tick(now,this.sleepy(),ready,function(text){
                    return engine.show('daily',now,text);
                },function(t){engine.schedule(t);},this.random);
            };
            var originalShow=this.engine.show;
            this.engine.show=function(kind,now,selected){
                if(kind!=='daily')return originalShow.call(this,kind,now);
                if(!this.enabled||this.active(now))return false;
                var text=selected||options.pickDaily(this.random);
                if(!text)return false;
                var hold=Math.max(3200,Math.min(4800,3200+Math.max(0,text.replace(/\s/g,'').length-4)*65));
                this.os={id:++this.sequence,kind:kind,text:text,appear:now,until:now+200+hold+300};
                this.log.unshift(this.os);if(this.log.length>30)this.log.pop();return true;
            };
        }
    }
    Runtime.prototype.frame=function(){
        var e=this.engine,now=this.clock;
        if(e.busy()){
            this.idle.select(now,null,true);
            var age=now-e.giftStart,seq=KwonSprites.birthday.frames;
            for(var i=0;i<seq.length;i++){
                if(age<seq[i].durationMs)return this.key='birthday/'+seq[i].file.replace(/\.png$/,'');
                age-=seq[i].durationMs;
            }
            return this.key='birthday/'+seq[seq.length-1].file.replace(/\.png$/,'');
        }
        var base=this.idle.select(now,e.normal,false,this.tail.returnEnd(now)),name;
        if(base===null)base=e.normalFrame(now);
        name=this.tail.select(base,now,e.normal,this.idle);
        if(!KwonSprites.frames['tail/'+name])throw new Error('缺少完整画帧 '+name);
        return this.key='tail/'+name;
    };
    Runtime.prototype.tick=function(wall){
        if(this.lastWall!==null&&!this.paused&&!this.hidden)this.clock+=Math.max(0,wall-this.lastWall);
        this.lastWall=wall;
        // The date gate stays live even while animations are paused or hidden.
        this.engine.syncDate(this.clock);
        if(!this.paused&&!this.hidden)this.engine.tick(this.clock);
        return this.frame();
    };
    Runtime.prototype.input=function(method,wall,value){
        this.tick(wall);
        if(this.paused||this.hidden)return false;
        var e=this.engine,result;
        if(method==='pointerDown')result=e.pointerDown(value,this.clock);
        else if(method==='action')result=e.action(value,this.clock);
        else result=e[method](this.clock);
        if(result==='birthday-gift')result=e.gift(this.clock)?'birthday-gift':false;
        this.frame();return result;
    };
    Runtime.prototype.cancelInput=function(wall){
        this.tick(wall);this.engine.cancelPress(this.clock);
        if(this.engine.normal&&this.engine.normal.name==='lift')this.engine.endDrag(this.clock);
        this.frame();
    };
    Runtime.prototype.setPaused=function(on,wall){this.tick(wall);if(on)this.cancelInput(wall);this.paused=!!on;};
    Runtime.prototype.setHidden=function(on,wall){
        this.tick(wall);if(on)this.cancelInput(wall);this.hidden=!!on;
        if(on){this.engine.cancelPress(this.clock);this.engine.os=null;this.engine.pending=null;this.engine.tapSession=null;}
    };
    function clampPosition(x,y,w,h,s){return {x:Math.max(s.x,Math.min(x,s.x+Math.max(0,s.width-w))),y:Math.max(s.y,Math.min(y,s.y+Math.max(0,s.height-h)))};}
    return {Runtime:Runtime,clampPosition:clampPosition};
}());
