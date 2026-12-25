// Embedded once in each member's JXA OS module by prepare-holidays.cjs.
// Keep calendar time separate from the pet's clock (Kwon's starts at zero).
function installHolidayOS(os, member, additions) {
    'use strict';
    var names = {
        'holiday-newyear':'元旦', 'holiday-valentine':'情人节',
        'holiday-spring-festival':'春节', 'holiday-lantern':'元宵',
        'holiday-qingming':'清明', 'holiday-dragon-boat':'端午',
        'holiday-qixi':'七夕', 'holiday-mid-autumn':'中秋',
        'holiday-double-ninth':'重阳', 'holiday-laba':'腊八',
        'holiday-new-years-eve':'除夕', 'holiday-christmas':'圣诞'
    };
    var pools = os.specialPools || (os.specialPools = {});
    Object.keys(names).forEach(function (key) {
        pools[key] = (pools[key] || []).concat(additions[key]);
    });

    function holidays(date) {
        var year = date.getFullYear(), month = date.getMonth()+1, day = date.getDate();
        var y = year % 100, keys = [];
        var qingming = year >= 2000 && year <= 2099 ?
            Math.floor(y*0.2422+4.81)-Math.floor(y/4) : 4;
        if (month === 1 && day === 1) keys.push('holiday-newyear');
        if (month === 2 && day === 14) keys.push('holiday-valentine');
        if (month === 4 && day === qingming) keys.push('holiday-qingming');
        if (month === 12 && day === 25) keys.push('holiday-christmas');
        try {
            var cal = $.NSCalendar.calendarWithIdentifier($.NSCalendarIdentifierChinese);
            cal.timeZone = $.NSTimeZone.localTimeZone;
            var units = $.NSCalendarUnitMonth | $.NSCalendarUnitDay;
            // Use consecutive local noons even on a daylight-saving transition.
            var lunar = function (offset) {
                var noon = new Date(year, month-1, day+offset, 12);
                var c = cal.componentsFromDate(units, $.NSDate.dateWithTimeIntervalSince1970(+noon/1000));
                try { if (c.isLeapMonth) return ''; } catch (unavailable) {}
                return Number(c.month)+'/'+Number(c.day);
            };
            var festival = {
                '1/1':'spring-festival', '1/15':'lantern', '5/5':'dragon-boat', '7/7':'qixi',
                '8/15':'mid-autumn', '9/9':'double-ninth', '12/8':'laba'
            };
            var today = lunar(0);
            if (festival[today]) keys.push('holiday-'+festival[today]);
            if (today !== '1/1' && lunar(1) === '1/1') keys.push('holiday-new-years-eve');
        } catch (noCalendar) { /* Solar dates remain available without Foundation. */ }
        return keys;
    }

    var dayID = '', keys = [], bags = {}, due = 0, priority = false, asleep = false;
    var storageKey = 'VRS.holidayOS.'+member;
    // The only persistent data are today's remaining line indices and the last index.
    function restore() {
        try {
            var saved = JSON.parse(ObjC.unwrap($.NSUserDefaults.standardUserDefaults.stringForKey(storageKey)));
            if (!saved || saved.day !== dayID || !saved.bags) return;
            keys.forEach(function (k) {
                var b = saved.bags[k];
                if (b && Array.isArray(b.left) && b.left.every(function (i,n,a) {
                    return typeof i === 'number' && !!pools[k][i] && i !== b.last && a.indexOf(i) === n;
                })) bags[k] = b;
            });
        } catch (noHistory) {}
    }
    function save() {
        try {
            $.NSUserDefaults.standardUserDefaults.setObjectForKey(
                JSON.stringify({day:dayID, bags:bags}), storageKey);
        } catch (noDefaults) {} // In-memory rotation still works.
    }
    function choose(list, first, random) {
        var key = list.length === 1 ? list[0] : list[Math.floor(random()*list.length)];
        var pool = pools[key], bag = bags[key] || (bags[key] = {left:[], last:-1});
        var left = bag.left;
        if (!left.length) {
            for (var i=0; i<pool.length; ++i) left.push(i);
        }
        var candidates = left.filter(function (i) { return i !== bag.last; });
        if (first) {
            var named = candidates.filter(function (i) { return pool[i].indexOf(names[key]) >= 0; });
            if (named.length) candidates = named;
        }
        var index = candidates[Math.floor(random()*candidates.length)];
        return {text:pool[index], kind:'idle-special-date', commit:function () {
            bag.last = index;
            left.splice(left.indexOf(index),1);
            save();
        }};
    }
    // Keep the original daily/rare/team mix, Asai's typed results and birthday picker.
    var oldIdle = os.pickIdle || function (_, random) { return os.pick('daily', random); };
    function idle(list, first, random) {
        var matching = list.filter(function (k) { return !!names[k]; });
        if (matching.length && (first || random() < 0.80)) return choose(matching, first, random);
        var other = list.filter(function (k) { return !names[k]; });
        var result = oldIdle(other, random);
        return typeof result === 'string' ? {text:result, kind:'daily'} : result;
    }
    os.pickIdle = function (list, random) {
        var choice = idle(list || [], false, random || Math.random);
        if (choice.commit) choice.commit();
        return member === 'AsaiShun' ? {text:choice.text, kind:choice.kind} : choice.text;
    };

    // No native calendar calls on the animation hot path.
    var checkedSecond = -1;
    // True means this holiday owns the idle slot. Never queue over an interaction.
    os.holiday = {keys:holidays, tick:function (now, sleeping, ready, show, reset, random) {
        random = random || Math.random;
        var second = Math.floor(Date.now()/1000);
        if (second !== checkedSecond) {
            checkedSecond = second;
            var date = new Date();
            var id = date.getFullYear()+'-'+(date.getMonth()+1)+'-'+date.getDate();
            if (id !== dayID) {
                var wasHoliday = keys.length > 0;
                dayID = id;
                keys = holidays(date);
                bags = {};
                due = 0;
                if (keys.length) restore();
                else if (wasHoliday) reset(now);
            }
        }
        if (!keys.length) return false;
        if (sleeping) {
            asleep = true;
            // Asai has a separate sleeping-only OS on the original 4–8 minute clock.
            return member !== 'AsaiShun';
        }
        if (!due || asleep) {
            asleep = false;
            priority = true;
            due = now + 10000 + random()*10000;
        }
        if (!ready || now < due) return true;
        var choice = idle(keys, priority, random);
        if (show(choice.text, choice.kind)) {
            if (choice.commit) choice.commit();
            priority = false;
            due = now + 120000 + random()*120000;
        }
        return true;
    }};
}
