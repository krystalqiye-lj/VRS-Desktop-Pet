/* Shared by the macOS app and the offline preview. No network or dependencies. */
(function (root) {
  'use strict';
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  var familyDurations = [550, 550, 470, 730, 420, 580, 1300];
  var familyTotal = familyDurations.reduce(function (a,b) { return a+b; },0);
  // Mac local calendar, including when animation time is frozen.
  function birthdayYear(wall) {
    var date = new Date(wall);
    return date.getMonth() === 5 && date.getDate() === 17 ? date.getFullYear() : 0;
  }
  var companions = ['snake', 'rabbit', 'spider', 'chinchilla'];
  var specialNames = ['gaze', 'coax', 'omamori'];
  var specialTiming = {
    gaze: {intro: 5400, wait: 6600, response: 2400, maximum: 14400},
    coax: {intro: 2300, wait: 6000, response: 2000, maximum: 10300},
    omamori: {intro: 9800, wait: 0, response: 0, maximum: 9800}
  };
  var nuzzle = [
    ['half',60],['smile_up',250],['smile',170],['smile_down',270],
    ['lean',110],['rub_up',270],['rub',180],['rub_down',240],['rub',280],
    ['lean',120],['smile',390],['lean',110],['rub_up',240],['rub',180],
    ['rub_down',270],['rub',220],['lean',130],['smile_up',290],['smile',440],
    ['closed',120],['half',60]
  ];
  function lengthOf(clip) {
    return clip.reduce(function (sum, part) { return sum + part[1]; }, 0);
  }
  var rubLength = lengthOf(nuzzle);
  function drawing(clip, elapsed) {
    for (var i = 0; i < clip.length; i++) {
      if (elapsed < clip[i][1]) return clip[i][0];
      elapsed -= clip[i][1];
    }
    return 'rest';
  }
  function DailyIdle(now) {
    this.style = 0; this.hug = false; this.last = null; this.wag = 0;
    this.swapIn = Infinity; this.rub = -1;
    // Keep idle scheduling independent of all existing OS and interaction rolls.
    this.seed = Math.abs(Math.floor(now)) % 2147483646 + 1;
    this.quietSeed=(this.seed*97)%2147483646+1; this.waitQuiet();
    this.rubIn = this.delay(5700, 7300);
  }
  // A quiet cue uses a separate clock. Brief visits by a companion do not
  // reset its countdown, even if they are more frequent than the quiet cues.
  var quietCues=[[[42,1],[38,2],[36,3],[35,4],[36,5],[39,6],[52,11],[114,12],[56,13],[42,14],[40,15],[37,16],[36,17],[43,18],[47,19],[52,20],[56,21]],[[53,22],[42,23],[38,24],[35,25],[39,26],[41,27],[60,28],[85,29],[50,30],[42,31],[37,32],[35,33],[37,34],[41,35],[46,36],[52,37],[54,38]],[[56,39],[41,40],[40,41],[44,42],[61,43],[45,44],[39,45],[36,46],[42,47],[46,48],[54,49]],[[40,50],[36,51],[35,52],[40,53],[67,54],[45,55],[38,56],[46,57],[42,58],[45,59]],[[65,7],[59,8],[56,9],[55,10],[64,60],[75,61],[94,62],[66,63],[56,64],[56,65],[54,66],[50,67],[52,68],[55,69],[69,70],[91,71],[72,72],[58,73],[54,74],[52,75],[56,76],[61,77],[78,78],[75,79],[72,80],[72,81]]];
  DailyIdle.prototype.delayQuiet=function(){
    this.quietSeed=this.quietSeed*16807%2147483647;
    return this.quietSeed/2147483647;
  };
  DailyIdle.prototype.waitQuiet=function(){
    this.currentCue=-1; this.cel=0;
    this.quietIn=20000+Math.floor(20000*this.delayQuiet());
  };
  DailyIdle.prototype.drawQuiet=function(dt) {
    if(this.currentCue<0) return false;
    this.cueAge+=dt;
    var seq=quietCues[this.currentCue], age=this.cueAge;
    for(var i=0;i<seq.length;i++){
      if(age<seq[i][0]){this.cel=seq[i][1];return true;}
      age-=seq[i][0];
    }
    this.waitQuiet();
    return false;
  };
  DailyIdle.prototype.delay = function (low, high) {
    this.seed = this.seed * 48271 % 2147483647;
    return low + Math.floor((high-low+1) * this.seed / 2147483647);
  };
  DailyIdle.prototype.choose = function (style) {
    if ((style !== 0 && style !== 1 && style !== 2) || this.style === style) return;
    this.style = style;
    this.swapIn = style === 2 ? this.delay(18000,36000) : Infinity;
    if (style === 2 || this.hug === (style === 1)) return;
    if(this.currentCue>=0)this.waitQuiet();
    this.hug = style === 1;
    this.last = null; this.wag = 0; this.rub = -1;
    this.rubIn = this.delay(5700,7300);
  };
  DailyIdle.prototype.frame = function (now, previous, blink, pointerDown, available) {
    var dt = previous === null ? 0 : Math.max(0, now - previous);
    this.last = now;
    // Return from a gesture or sleep with eyes open, never partway through a rub.
    if (previous === null) {
      this.wag = 0;
      if (this.rub >= 0) { this.rub = -1; this.rubIn = this.delay(5700,7300); }
    }
    if(previous===null&&this.currentCue>=0)this.waitQuiet();
    if(this.currentCue<0)this.quietIn-=dt;
    if(this.drawQuiet(dt))return this.hug?'daily_hug_rest':'daily_plain_rest';
    this.swapIn -= dt;
    if (this.hug) this.rubIn -= dt;
    this.wag += dt;
    if (this.rub >= 0) {
      this.rub += dt;
      if (this.rub < rubLength) return 'daily_hug_' + drawing(nuzzle, this.rub);
      this.rub = -1; this.rubIn = this.delay(25000,45000); this.wag = 0;
    }
    var blinking = blink >= 0 && blink < 230 && this.wag >= 230;
    if (!pointerDown && !blinking) {
      if (this.swapIn <= 0) {
        this.hug = !this.hug;
        this.swapIn = this.delay(18000,36000); this.wag = 0;
      } else if (this.hug && this.wag >= 750 && available >= rubLength + 100 &&
                 (this.rubIn <= 0 || (this.rubIn < 2000 && available <= rubLength + 240))) {
        this.rub = 0;
        return 'daily_hug_half';
      }
    }
    var prefix = this.hug ? 'daily_hug_' : 'daily_plain_';
    if (blinking) return prefix + (blink < 60 || blink > 175 ? 'half' : 'closed');
    if(!pointerDown&&this.quietIn<=0&&this.wag>=350&&available>1850) {
      this.currentCue=Math.min(4,Math.floor(this.delayQuiet()*8));
      this.cueAge=0;
      this.drawQuiet(0);
    }
    return prefix+'rest';
  };

  function PetEngine(now, random) {
    this.daily = new DailyIdle(now);
    this.random = random || Math.random;
    this.lastTouch = now;
    this.nextBlink = now + 2500 + this.random() * 2500;
    this.blinkStart = -10000;
    this.action = null; this.actionStart = 0; this.actionUntil = 0;
    this.dragging = false; this.dragStart = 0; this.dragLean = 0;
    this.clicks = []; this.rapidReaction = null;
    this.paused = false; this.pauseAt = 0;
    this.napEnabled = true; this.manualSleep = false;
    this.sleepAfter = 75000;
    this.demoState = null;
    this.companionsEnabled = true;
    this.companion = null; this.companionStart = 0; this.companionUntil = 0;
    this.companionBag = []; this.lastCompanion = null; this.companionSerial = 0;
    this.nextCompanion = now + 10000 + this.random() * 5000;
    this.specialsEnabled = true;
    this.special = null; this.specialStart = 0;
    this.specialResponseAt = null; this.specialSuspendedAt = null;
    this.specialAutomatic = false; this.specialSerial = 0;
    this.family = null; this.familySerial = 0;
    this.lastAutomaticSpecial = null;
    this.nextSpecial = now + 26000 + this.random() * 9000;
  }
  PetEngine.prototype.clock = function (now) { return this.paused ? this.pauseAt : now; };
  PetEngine.prototype.birthdayOpen = function (wall) { return !!birthdayYear(wall); };
  PetEngine.prototype.familyEligible = function (wall) {
    return this.birthdayOpen(wall) && !this.paused && !this.family && !this.dragging &&
      !this.special && !this.manualSleep && !(this.napEnabled && wall - this.lastTouch >= this.sleepAfter);
  };
  PetEngine.prototype.startFamily = function (source, wall) {
    if (!this.familyEligible(wall)) return false;
    if (source === 'idle') {
      if (!this.specialsEnabled || this.companion || this.action || this.demoState ||
          (this.napEnabled && wall + familyTotal + 500 >= this.lastTouch + this.sleepAfter)) return false;
    } else if (source === 'click' || source === 'menu') {
      this.wake(wall);
    } else return false;
    this.family = {serial:++this.familySerial, source:source, year:birthdayYear(wall),
      index:0, until:wall + familyDurations[0]};
    this.clicks = []; this.rapidReaction = null;
    return true;
  };
  PetEngine.prototype.familyPose = function (wall) {
    var f=this.family, now=this.clock(wall);
    if (!f) return null;
    var valid=f.year === birthdayYear(wall);
    if (valid && !this.paused && now >= f.until) {
      // One drawing per tick. Preserve the timing grid normally, extend a stalled frame if necessary.
      f.index++;
      if (f.index < familyDurations.length) f.until = (now - f.until > 80 ? now : f.until) + familyDurations[f.index];
    }
    if (!valid || f.index >= familyDurations.length) {
      this.family = null;
      if (f.source === 'idle') this.nextSpecial = now + 90000 + this.random() * 60000;
      this.nextCompanion = now + 10000 + this.random() * 5000;
      this.nextBlink = now + 1600 + this.random() * 2000;
      return null;
    }
    return {frame:'family'+(f.index+1),angle:0,dy:0,hanging:false,companion:null,special:null,waiting:false};
  };
  PetEngine.prototype.cancelSpecial = function () {
    this.special = null; this.specialResponseAt = null; this.specialSuspendedAt = null;
    this.specialAutomatic = false;
  };
  PetEngine.prototype.wake = function (now) {
    if (this.family) return false;
    now = this.clock(now);
    this.lastTouch = now; this.demoState = null; this.action = null; this.manualSleep = false;
    this.clicks = []; this.rapidReaction = null;
    this.blinkStart = -10000; this.nextBlink = now + 2600 + this.random() * 3000;
    this.companion = null;
    this.nextCompanion = now + 10000 + this.random() * 5000;
    this.cancelSpecial();
    this.nextSpecial = now + 26000 + this.random() * 9000;
  };
  PetEngine.prototype.finishSpecial = function (now) {
    this.cancelSpecial();
    this.nextSpecial = now + 90000 + this.random() * 60000;
    this.nextCompanion = now + 10000 + this.random() * 5000;
    this.nextBlink = now + 1600 + this.random() * 2000;
  };
  PetEngine.prototype.syncSpecial = function (now) {
    if (!this.special || this.specialSuspendedAt !== null) return;
    var timing = specialTiming[this.special];
    if (this.specialResponseAt !== null) {
      if (now >= this.specialResponseAt + timing.response) this.finishSpecial(now);
    } else if (now >= this.specialStart + timing.intro + timing.wait) {
      this.finishSpecial(now);
    }
  };
  PetEngine.prototype.beginSpecial = function (name, now, automatic) {
    if (this.family) return false;
    if (specialNames.indexOf(name) < 0) return false;
    this.special = name; this.specialStart = now;
    this.specialResponseAt = null; this.specialSuspendedAt = null;
    this.specialAutomatic = !!automatic; this.specialSerial += 1;
    this.action = null; this.demoState = null; this.companion = null;
    this.clicks = []; this.rapidReaction = null;
    if (automatic) this.lastAutomaticSpecial = name;
    return true;
  };
  PetEngine.prototype.interactSpecial = function (name, now) {
    if (this.family) return false;
    if (specialNames.indexOf(name) < 0) return false;
    now = this.clock(now);
    this.wake(now);
    return this.beginSpecial(name, now, false);
  };
  PetEngine.prototype.setSpecialsEnabled = function (enabled, now) {
    now = this.clock(now);
    this.specialsEnabled = !!enabled;
    this.nextSpecial = now + 26000 + this.random() * 9000;
    // Let an already playing interaction finish. Manual menu actions remain available.
  };
  PetEngine.prototype.click = function (now) {
    if (this.family) return;
    now = this.clock(now);
    if (this.dragging) return;
    this.syncSpecial(now);
    if (this.special) {
      this.lastTouch = now;
      this.clicks = []; this.rapidReaction = null;
      if (this.special !== 'omamori' && this.specialResponseAt === null) {
        // A quick extra click queues the response after all introductory poses.
        this.specialResponseAt = Math.max(now, this.specialStart + specialTiming[this.special].intro);
      }
      return;
    }
    var recent = this.clicks.filter(function (t) { return now - t < 1700; });
    // One roll for a fresh click. Wake-ups, response clicks and tap bursts retain their own reactions.
    if (!recent.length && this.familyEligible(now) && this.random() < 0.50 && this.startFamily('click', now)) return;
    var reaction = recent.length ? this.rapidReaction : null;
    recent.push(now);
    this.wake(now);
    this.clicks = recent; this.rapidReaction = reaction;
    if (recent.length >= 4) {
      if (!reaction) reaction = this.specialsEnabled && this.random() < 0.35 ? 'coax' : 'annoyed';
      this.rapidReaction = reaction;
      if (reaction === 'coax') { this.beginSpecial('coax', now, false); return; }
    }
    this.action = recent.length >= 4 ? 'annoyed' : 'happy';
    this.actionStart = now;
    this.actionUntil = now + (this.action === 'happy' ? 1900 : 1300);
  };
  PetEngine.prototype.startDrag = function (now) {
    if (this.family) return false;
    now = this.clock(now);
    if (this.dragging) return;
    this.syncSpecial(now);
    if (this.special) {
      // Preserve the special timeline while showing the existing lifted artwork.
      this.specialSuspendedAt = now;
      this.lastTouch = now; this.action = null; this.demoState = null; this.companion = null;
      this.clicks = []; this.rapidReaction = null;
    } else this.wake(now);
    this.dragging = true; this.dragStart = now; this.dragLean = 0;
  };
  PetEngine.prototype.dragBy = function (dx) {
    this.dragLean = clamp(this.dragLean * 0.65 - dx * 0.14, -7, 7);
  };
  PetEngine.prototype.endDrag = function (now) {
    now = this.clock(now);
    if (!this.dragging) return;
    if (this.special && this.specialSuspendedAt !== null) {
      var shift = now - this.specialSuspendedAt + 460;
      this.specialStart += shift;
      if (this.specialResponseAt !== null) this.specialResponseAt += shift;
      this.specialSuspendedAt = null;
    }
    this.dragging = false; this.lastTouch = now;
    this.action = 'landing'; this.actionStart = now; this.actionUntil = now + 460;
    this.nextBlink = now + 1700;
    this.nextCompanion = now + 10000 + this.random() * 5000;
  };
  PetEngine.prototype.togglePause = function (now) {
    if (!this.paused) { this.paused = true; this.pauseAt = now; }
    else {
      var delta = now - this.pauseAt;
      if (this.family) this.family.until += delta;
      if (this.daily.last !== null) this.daily.last += delta;
      var fields = ['lastTouch','nextBlink','blinkStart','actionUntil','actionStart','dragStart',
        'nextCompanion','companionStart','companionUntil','nextSpecial','specialStart'];
      for (var i = 0; i < fields.length; i++) this[fields[i]] += delta;
      if (this.specialResponseAt !== null) this.specialResponseAt += delta;
      if (this.specialSuspendedAt !== null) this.specialSuspendedAt += delta;
      this.clicks = this.clicks.map(function (t) { return t + delta; });
      this.paused = false;
    }
    return this.paused;
  };
  PetEngine.prototype.show = function (name, now) {
    if (this.family) return false;
    if (['idle','happy','annoyed','sleep','closed','lifted'].indexOf(name) < 0) return false;
    now = this.clock(now); this.wake(now);
    this.demoState = name; this.actionStart = now; this.actionUntil = now + 3000;
    return true;
  };
  PetEngine.prototype.pickCompanion = function () {
    if (!this.companionBag.length) {
      this.companionBag = companions.slice();
      for (var i = this.companionBag.length - 1; i > 0; i--) {
        var j = Math.floor(this.random() * (i + 1));
        var swap = this.companionBag[i];
        this.companionBag[i] = this.companionBag[j]; this.companionBag[j] = swap;
      }
      if (this.companionBag[0] === this.lastCompanion) {
        var first = this.companionBag[0];
        this.companionBag[0] = this.companionBag[1]; this.companionBag[1] = first;
      }
    }
    return this.companionBag.shift();
  };
  PetEngine.prototype.beginCompanion = function (name, now) {
    if (this.family) return false;
    this.companion = name; this.lastCompanion = name; this.companionSerial += 1;
    this.companionStart = now; this.companionUntil = now + 11000;
  };
  PetEngine.prototype.interactWith = function (name, now) {
    if (this.family) return false;
    if (companions.indexOf(name) < 0) return false;
    now = this.clock(now); this.wake(now); this.beginCompanion(name, now); return true;
  };
  PetEngine.prototype.setCompanionsEnabled = function (enabled, now) {
    now = this.clock(now); this.companionsEnabled = !!enabled;
    this.companion = null; this.nextCompanion = now + 10000 + this.random() * 5000;
  };
  PetEngine.prototype.nap = function (now) {
    if (this.family) return false;
    now = this.clock(now); this.wake(now);
    this.lastTouch = now - this.sleepAfter;
    // An explicit sleep command works even if automatic sleep is disabled.
    this.manualSleep = true;
  };
  PetEngine.prototype.companionFrame = function (now) {
    var t = now - this.companionStart, alternate = false, phase;
    if (this.companion === 'snake') {
      phase = t % 3800;
      alternate = (phase >= 750 && phase < 940) || (phase >= 1300 && phase < 1500);
    } else if (this.companion === 'rabbit') {
      phase = t % 4000; alternate = phase >= 1600 && phase < 2300;
    } else if (this.companion === 'spider') {
      phase = t % 1800; alternate = phase >= 850 && phase < 1250;
    } else if (this.companion === 'chinchilla') {
      phase = t % 2600; alternate = phase >= 900 && phase < 1600;
    }
    return 'pet_' + this.companion + (alternate ? '_b' : '_a');
  };
  PetEngine.prototype.specialFrame = function (now) {
    var t = Math.max(0, now - this.specialStart), n = 0;
    if (this.specialResponseAt !== null && now >= this.specialResponseAt) n = 3;
    else if (this.special === 'gaze') {
      if (t >= 5400) n = Math.floor((t - 5400) / 2400) % 2 ? 1 : 2;
      else n = t < 1300 ? 0 : t < 4800 ? 1 : 2;
    } else if (this.special === 'coax') {
      if (t >= 2300) n = Math.floor((t - 2300) / 800) % 2 ? 1 : 2;
      else n = t < 850 ? 0 : t < 1700 ? 1 : 2;
    } else n = t < 1600 ? 0 : t < 4600 ? 1 : t < 6200 ? 2 : 3;
    return 'special_' + this.special + '_' + n;
  };
  PetEngine.prototype.pose = function (realNow, pointerDown) {
    var lastIdle = this.daily.last;
    this.daily.last = null;
    var portrait = this.familyPose(realNow);
    if (portrait) return portrait;
    var now = this.clock(realNow), frame = 'idle', angle = 0, dy = 0;
    if (this.dragging) {
      frame = 'lifted'; angle = this.dragLean + Math.sin((now - this.dragStart) / 250) * 1.15;
    } else if (this.demoState && now < this.actionUntil) frame = this.demoState;
    else if (this.action && now < this.actionUntil) {
      if (this.action === 'landing') {
        var u = (now - this.actionStart) / 460; dy = Math.sin(u * Math.PI * 2) * 4 * (1 - u);
      } else {
        frame = this.action;
        if (frame === 'happy') dy = -Math.sin(Math.min(1, (now - this.actionStart) / 400) * Math.PI) * 3;
      }
    } else {
      this.demoState = null; this.action = null;
      var sleeping = !!this.manualSleep || (this.napEnabled && now - this.lastTouch >= this.sleepAfter);
      if (sleeping) {
        this.companion = null; this.cancelSpecial();
        frame = 'sleep'; dy = Math.sin(now / 1200) * 0.7; angle = Math.sin(now / 2100) * 0.35;
      } else {
        this.syncSpecial(now);
        if (this.companion && now >= this.companionUntil) {
          this.companion = null; this.nextCompanion = now + 12000 + this.random() * 10000;
        }
        if (!this.special && !this.companion && this.specialsEnabled && now >= this.nextSpecial) {
          var kind = this.lastAutomaticSpecial === 'gaze' ? 'omamori' :
            this.lastAutomaticSpecial === 'omamori' ? 'gaze' : (this.random() < 0.65 ? 'gaze' : 'omamori');
          // Do not begin an automatic sequence that would overlap his sleep deadline.
          if (!this.napEnabled || now + specialTiming[kind].maximum + 500 < this.lastTouch + this.sleepAfter) {
            // One roll per eligible automatic action, never per repaint.
            if (!pointerDown && this.familyEligible(realNow) && this.random() < 0.30 &&
                this.startFamily('idle', realNow)) return this.familyPose(realNow);
            this.beginSpecial(kind, now, true);
          }
        }
        if (!this.special && !this.companion && this.companionsEnabled && now >= this.nextCompanion) {
          this.beginCompanion(this.pickCompanion(), now);
        }
        if (this.special) { frame = this.specialFrame(now); dy = Math.sin((now - this.specialStart) / 1400) * 0.45; }
        else if (this.companion) { frame = this.companionFrame(now); dy = Math.sin((now - this.companionStart) / 1200) * 0.45; }
        else {
          if (now >= this.nextBlink && this.daily.currentCue<0) {
            this.blinkStart = now; this.nextBlink = now + 3200 + this.random() * 3400;
          }
          // Fit the rub into a free slot without delaying pets, specials or sleep.
          var freeUntil = Math.min(this.companionsEnabled ? this.nextCompanion : Infinity,
            this.specialsEnabled && this.nextSpecial > now ? this.nextSpecial : Infinity,
            this.napEnabled ? this.lastTouch + this.sleepAfter : Infinity);
          frame = this.daily.frame(now, lastIdle, now - this.blinkStart, pointerDown, freeUntil - now);
          dy = Math.sin(now / 1150) * 0.65;
        }
      }
    }
    var special = frame.indexOf('special_') === 0 ? this.special : null;
    return {frame:frame, angle:angle, dy:dy, hanging:frame === 'lifted',
      companion:frame.indexOf('pet_') === 0 ? this.companion : null,
      special:special, waiting:!!special && special !== 'omamori' && this.specialResponseAt === null &&
        now - this.specialStart >= specialTiming[special].intro};
  };
  root.PetEngine = PetEngine;
  if (typeof module !== 'undefined' && module.exports) module.exports = PetEngine;
}(typeof globalThis !== 'undefined' ? globalThis : this));
