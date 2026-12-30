/* ES5 frame selection for the native Kwon player. */
"use strict";

(function (root) {
  'use strict';

  // The original blink has its own schedule. A second timer chooses one ear or tail cue.
  // This selects complete PNG frames only.
  function IdleFramePlayer(random) {
    if (random === void 0) random = Math.random;
    this.random = random;
    this.ready = false;
    this.previous = null;
    this.wasBusy = false;
  }
  IdleFramePlayer.prototype.scheduleCue = function (after) {
    this.cueDeadline = after + 40000;
    this.earAt = after + 20000 + this.random() * 20000;
  };
  IdleFramePlayer.prototype.reset = function (now, first) {
    if (first === void 0) first = false;
    this.blinkAt = now + 2800 + this.random() * (first ? 2500 : 3200);
    this.blinkEnd = -1;
    this.scheduleCue(now);
    this.cueType = null;
    this.interruptedAt = -Infinity;
    this.earStart = -Infinity;
    this.earSide = 'left';
    this.ready = true;
  };
  IdleFramePlayer.prototype.select = function (now, normal, busy, earNotBefore) {
    if (busy === void 0) busy = false;
    if (!this.ready) this.reset(now, true);
    if (normal || busy) {
      if (normal && normal.name === 'drowsy' && (!this.previous || this.previous.name !== 'drowsy')) {
        this.scheduleCue(now);
      }
      if (this.cueType === 'tail' && now >= this.earStart && now < this.earStart + 780) {
        this.interruptedAt = now;
        this.interruptedCell = this.earSide === 'right' ? (now - this.earStart >= 185 && now - this.earStart < 555 ? 4 : 3) : 1;
      }
      this.previous = normal;
      this.wasBusy = busy;
      this.earStart = -Infinity;
      return null;
    }
    if (this.wasBusy || (this.previous == null ? void 0 : this.previous.user)) this.reset(now);
    this.previous = null;
    this.wasBusy = false;
    if (now >= this.blinkAt) {
      this.blinkEnd = now + 160;
      this.blinkAt = now + 3500 + this.random() * 3600;
    }
    // Make space before a late blink if waiting for it would exceed 40 s.
    if (this.blinkAt + 200 >= this.cueDeadline && this.earAt >= this.blinkAt - 820 && this.earAt <= this.blinkAt + 160) {
      this.earAt = this.blinkAt - 920;
    }
    if (now >= this.earAt && ((now >= this.blinkEnd && this.blinkAt - now >= 820) || earNotBefore > now)) {
      // No ear + returning tail sprites exist. Queue the full ear cue,
      // keeping the original blink clock and random draws.
      this.earStart = earNotBefore > now ? earNotBefore : now;
      this.earSide = this.random() < .5 ? 'left' : 'right';
      this.cueType = this.random() < .5 ? 'ear' : 'tail';
      var duration = this.cueType === 'ear' ? 579 : this.earSide === 'left' ? 672 : 770;
      this.scheduleCue(this.earStart + duration);
    }
    var blink = now < this.blinkEnd,
      age = now - this.earStart;
    var frame = blink ? 'blink' : 'idle';
    if (age >= 0 && age < 800) frame = 'ear-' + this.earSide + (blink ? '-blink' : '') + '-1';
    return frame;
  };
  root.IdleFramePlayer = IdleFramePlayer;
  // One small movement per interaction. Idle tail movement shares the ear cue,
  // so separate timers cannot create frequent alternating motions.
  var tailStepMs = 300, returnMs = 4 * tailStepMs;
  function TailFramePlayer() {
    this.liftCell = 3;
    this.family = 'seated';
    this.restStart = 0;
    this.returnStart = -Infinity;
  }
  TailFramePlayer.prototype.returnEnd = function (now) {
    // Idle is selected before the tail sees the first frame out of rest.
    return (this.family === 'rest' ? now : this.returnStart) + returnMs;
  };
  TailFramePlayer.prototype.select = function (base, now, normal, idle) {
    var age = normal ? Math.max(0, now - normal.started) : 0;
    var family = (normal == null ? void 0 : normal.name) === 'drowsy' || (normal == null ? void 0 : normal.name) === 'sleep' ? 'rest' : (normal == null ? void 0 : normal.name) === 'lift' ? 'lift' : (normal == null ? void 0 : normal.name) === 'drop' ? 'drop' : 'seated';
    if (family === 'rest' && this.family !== 'rest') this.restStart = now;
    if (family === 'seated' && this.family === 'rest') this.returnStart = now;
    this.family = family;
    if (base === 'lift') {
      if ((normal == null ? void 0 : normal.name) !== 'drop') this.liftCell = age < 400 ? 1 : age < 900 ? 2 : 3;
      return base + '--tail-' + this.liftCell;
    }
    if ((normal == null ? void 0 : normal.name) === 'drop') {
      var cell = age < 300 ? 2 : 4;
      return base + '--drop-' + cell;
    }
    if ((normal == null ? void 0 : normal.name) === 'drowsy' || (normal == null ? void 0 : normal.name) === 'sleep') {
      var cell = Math.min(4, 1 + Math.floor((now - this.restStart) / 600));
      return base + (base === 'blink' ? '--rest-' : '--tail-') + cell;
    }
    if (now - this.returnStart < returnMs) return base + '--tail-' + (4 - Math.floor((now - this.returnStart) / tailStepMs));
    if (!normal) {
      var cell = base.indexOf('ear-') === 0 ? 2 : 1;
      return base + '--idle-' + cell;
    }
    if (idle && now - idle.interruptedAt < 330 && idle.interruptedCell > 1) {
      return base + '--tail-' + Math.max(2, idle.interruptedCell - Math.floor((now - idle.interruptedAt) / 110));
    }
    var cell = age >= 300 && age < 1000 ? 2 : 1;
    return base + '--tail-' + cell;
  };
  root.TailFramePlayer = TailFramePlayer;
  if (typeof module === 'object') module.exports = {
    IdleFramePlayer: IdleFramePlayer,
    TailFramePlayer: TailFramePlayer
  };
})(typeof window === 'object' ? window : VRSKwonCore);
