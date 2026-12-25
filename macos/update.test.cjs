'use strict';
// Run the bundled JXA sources with simulated Foundation, AppKit, networking and user choices.
// The only file I/O is reading the source and its configuration. No child process or network APIs.
const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path'), assert=require('node:assert/strict');
const base=path.resolve(process.argv[2]||path.join(__dirname,'payload'));
const read=file=>fs.readFileSync(path.join(base,file),'utf8');
const check=read('check-update.js');
const js=new vm.Script((check.includes('var VRSUpdate =')?'':read('update-core.js')+'\n')+check+'\nrun(argv);',{filename:'combined-check-update.js'});
const config=JSON.parse(read('update-config.json')), now0=Date.UTC(2030,4,17,11);
const releaseRoot='https://github.com/'+config.repository+'/releases';
const resources='/Users/Test User/Applications/VRS Desktop Pet.app/Contents/Resources';
const local='/Users/Test User/Library/Application Support/VRS-Desktop';
const command=(v,hash)=>local+'/Updates/'+v+'-'+hash+'/安装 VRS Desktop Pet.command';
const [major,minor,patch]=config.version.split('.').map(Number);
const future=[major,minor,patch+1].join('.'), newer=[major,minor,patch+2].join('.');
const hash='b2'.repeat(32), size=15360001;
const fresh=(v=future,tag='macos-v'+v,apple=false)=>{
  const name='VRS-Desktop-Pet-macOS'+(apple?'-AppleSilicon':'')+'-v'+v+'.zip';
  return {tag_name:tag,draft:false,prerelease:false,body:'新版说明\n小修复',assets:[{
    name,size,digest:'sha256:'+hash,state:'uploaded',browser_download_url:releaseRoot+'/download/'+tag+'/'+name,
    updated_at:'2030-04-10T23:20:30Z'
  }]};
};
const unwrap=o=>o&&typeof o==='object'&&Object.hasOwn(o,'raw')?o.raw:o;
const plain=o=>JSON.parse(JSON.stringify(o));
const installer=command(future,hash);
const later='稍后安装', install='立即安装', retry='继续安装', security='前往隐私与安全性', web='查看发布页', close='关闭';
const settings='x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension';
const fallback='x-apple.systempreferences:com.apple.preference.security?General';
function run(opt={}){
  const {manual=true,now=now0,release=fresh(),releases=[release],pages=[releases],choices=[]}=opt;
  const events=[], dialogs=[], notifications=[], requests=[], helpers=[], opens=[], writes=[], violations=[];
  let state=opt.state, pending=opt.pending, quarantined=null, running=!!opt.running, attempts=0;
  function violate(m){violations.push(m);throw Error(m);}
  function requireMock(cond,msg){if(!cond)violate(msg);}
  const wrap=raw=>({raw,writeToFileAtomicallyEncodingError(f,atomic){
    requireMock(atomic,'non-atomic write');
    if(unwrap(f)===local+'/pending-update.json'){
      if(opt.pendingError)return false;
      pending=JSON.parse(raw);events.push('pending');return true;
    }
    requireMock(unwrap(f)===local+'/update-state.json','unexpected write');
    if(opt.writeError)return false;
    state=JSON.parse(raw);writes.push(state);events.push('persist');return true;
  }});
  const app={
    displayDialog(msg,opts){
      const ans=choices[dialogs.length]??opts.buttons[0];
      dialogs.push({msg,...plain(opts),answer:ans});events.push('dialog:'+ans);
      if(ans==='ESC')throw Object.assign(Error('User canceled (-128)'),{errorNumber:-128});
      if(!opt.inject)requireMock(opts.buttons.includes(ans),'unexpected button: '+ans);
      return {buttonReturned:ans};
    },
    displayNotification(msg,opts){notifications.push({msg,...plain(opts)});events.push('notification');if(opt.notifyError)throw Error('Disabled');}
  };
  function mockAlert(){
    const buttons=[];
    return {
      addButtonWithTitle(label){const button={title:unwrap(label)};buttons.push(button);return button;},
      get runModal(){
        requireMock(buttons.length===3 && unwrap(buttons[2].keyEquivalent)==='\u001b','missing Escape');
        const ans=choices[dialogs.length]??later;
        const i=buttons.findIndex(b=>b.title===ans);
        requireMock(ans==='ESC'||i!==-1,'unexpected alert button '+ans);
        dialogs.push({msg:unwrap(this.informativeText),withTitle:unwrap(this.messageText),
          buttons:buttons.map(b=>b.title),answer:ans});
        events.push('dialog:'+ans);
        if(opt.startedInSettings&&events.includes('settings')) running=true;
        return ans==='ESC'?1002:1000+i;
      }
    };
  }
  function mockTask(){
    let drained=false,launched=false,waited=false,output='';
    return {
      get launch(){
        const args=Array.from(unwrap(this.arguments));
        requireMock(!launched&&Boolean(this.standardOutput),'invalid task launch');launched=true;
        if(this.launchPath==='/usr/bin/curl'){
          const i=requests.length;
          requireMock(args.at(-1)==='https://api.github.com/repos/'+config.repository+'/releases?per_page=100&page='+(i+1),'unexpected API URL');
          requests.push(args);events.push('request');
          this.status=opt.httpError||0;
          output=opt.invalidJSON?'invalid json':JSON.stringify(pages[i]||[]);
        } else if(this.launchPath==='/bin/bash'){
          requireMock(args[0]===resources+'/stage-update.sh','unexpected helper');
          requireMock(args.length===6&&['prepare','verify'].includes(args[5]),'invalid mode');
          helpers.push(args);events.push(args[5]);
          if(opt.launchError)throw Error('Cannot launch helper');
          this.status=opt.helperError||opt.helperErrors?.[helpers.length-1]||0;
          output=opt.output??command(args[2],args[4]);
        } else if(this.launchPath==='/bin/kill'){
          requireMock(args.length===2 && args[0]==='-0' && args[1]==='9876','unexpected signal');
          drained=true;this.status=running?0:1;return;
        } else violate('unexpected task: '+this.launchPath);
        this.standardOutput.read=()=>{drained=true;return output;};
      },
      get waitUntilExit(){requireMock(drained,'must drain output before waiting');waited=true;},
      get terminationStatus(){requireMock(waited,'must wait before status');return this.status;}
    };
  }
  const $=Object.assign(wrap,{
    NSUTF8StringEncoding:4, NSHomeDirectory:()=>wrap('/Users/Test User'),
    NSAlert:{alloc:{get init(){return mockAlert();}}},
    NSApplicationActivationPolicyAccessory:1,
    NSApplication:{sharedApplication:{setActivationPolicy(){},activateIgnoringOtherApps(){}}},
    NSFileManager:{defaultManager:{createDirectoryAtPathWithIntermediateDirectoriesAttributesError(d){requireMock(unwrap(d)===local,'wrong directory');return true;}}},
    NSString:{
      stringWithContentsOfFileEncodingError(f){
        const p=unwrap(f);
        if(p===resources+'/update-config.json')return wrap(JSON.stringify(opt.config||config));
        if(p===local+'/update-state.json')return opt.brokenState?wrap('oops'):state?wrap(JSON.stringify(state)):null;
        if(p===local+'/pending-update.json')return pending?wrap(JSON.stringify(pending)):null;
        if(p===local+'/installing.pid')return running||opt.stale?wrap('9876\n'):null;
        violate('unexpected file '+p);
      },
      alloc:{initWithDataEncoding:s=>wrap(s)}
    },
    NSFileHandle:{fileHandleWithNullDevice:{}}, NSTask:{alloc:{get init(){return mockTask();}}},
    NSPipe:{get pipe(){const obj={fileHandleForReading:{get readDataToEndOfFile(){return obj.read();}}};return obj;}},
    NSURL:{URLWithString:unwrap,fileURLWithPath:f=>({
      file:unwrap(f),setResourceValueForKeyError(props,key){
        requireMock(key==='quarantine','unexpected resource property');events.push('origin');
        if(opt.originError)return false;
        quarantined=props.values;return true;
      }
    })},
    NSMutableDictionary:{get dictionary(){return {values:{},setObjectForKey(v,k){this.values[k]=v;}};}},
    NSURLQuarantinePropertiesKey:'quarantine',kLSQuarantineTypeWebDownload:'web',kLSQuarantineTypeKey:'type',
    kLSQuarantineDataURLKey:'data',kLSQuarantineOriginURLKey:'origin',
    NSWorkspace:{sharedWorkspace:{openURL(url){
      if(typeof url==='string'){
        opens.push(url);
        if(url.startsWith('x-apple.systempreferences:')){
          events.push('settings');return !(opt.settingsFailure||(opt.fallback&&url===settings));
        }
        events.push('browser');if(opt.browserThrow)throw Error('Browser unavailable');return !opt.browserError;
      }
      requireMock(!!(quarantined||opt.pending),'installer opened before origin recorded');
      requireMock(events.at(-1)==='verify','no immediate verification');
      opens.push(url.file);events.push('installer');
      const result=opt.launches?.[attempts++]??'started';
      if(result==='throw')throw Error('Cannot open installer');
      running=result==='started';
      return result!=='blocked';
    }}}
  });
  class Clock extends Date{static now(){return now;}}
  const env={delay:t=>requireMock(t===0.25,'unexpected delay'),argv:[opt.resume?'resume':manual?'manual':'automatic',resources],Application:{currentApplication:()=>app},ObjC:{import:()=>{},unwrap},$,Date:Clock};
  js.runInNewContext(env,{timeout:1000});
  assert.deepEqual(violations,[]);
  return {dialogs,notifications,requests,helpers,opens,writes,events,state,pending,quarantined};
}
function noInstall(o){assert.equal(o.helpers.length,0);assert.equal(o.notifications.length,0);assert(!o.events.includes('origin'));assert(!o.events.includes('installer'));}
function noLaunch(o){noInstall(o);assert.deepEqual(o.opens,[]);}
function silent(o){noLaunch(o);assert.equal(o.dialogs.length,0);}
function offered(o,allowed){
  const d=o.dialogs[0];assert(d);
  assert.deepEqual(d.buttons,allowed?[install,security,later]:['稍后提醒',web]);
  assert(d.msg.includes('当前版本 '+config.version));
  if(allowed){
    assert(d.withTitle.includes('已下载并校验'));
    assert(o.pending);assert(o.events.indexOf('origin')<o.events.indexOf('pending'));
    assert(o.events.indexOf('pending')<o.events.indexOf('dialog:'+d.answer));
  }else{
    assert.equal(d.withTitle,'VRS 有新版本');assert.equal(d.cancelButton,'稍后提醒');
    assert(d.msg.includes('不会自动打开安装程序'));
  }
}
let tests=0;
function test(name,fn){
  try {fn();tests++;console.log('OK',name);}
  catch(e){console.error('FAIL',name,e.stack);process.exitCode=1;}
}
test('manual and automatic no update / older / no compatible package',()=>{
  for(const releases of [[fresh(config.version)],[fresh('0.0.1')],[],[{...fresh(),draft:true}],[{...fresh(),prerelease:true}]]){
    const manual=run({releases});noLaunch(manual);assert.equal(manual.dialogs.length,1);
    assert(manual.dialogs[0].msg.includes(config.version));
    assert.deepEqual(manual.dialogs[0].buttons,['好']);
    silent(run({manual:false,releases}));
  }
});
test('manual and automatic explicit consent, both tag and file naming variants',()=>{
  for(const manual of [true,false])for(const tag of ['v'+future,'macos-v'+future])for(const apple of [false,true]){
    const release=fresh(future,tag,apple),o=run({manual,release,choices:[install],notifyError:apple});
    offered(o,true);assert.equal(o.dialogs.length,1);assert(o.dialogs[0].msg.includes('新版说明'));
    assert.equal(o.notifications.length,1);
    assert.deepEqual(o.helpers,['prepare','verify'].map(mode=>[resources+'/stage-update.sh',release.assets[0].browser_download_url,future,String(size),hash,mode]));
    assert.deepEqual(o.opens,[installer]);assert.deepEqual(o.quarantined,{type:'web',data:release.assets[0].browser_download_url,origin:releaseRoot+'/tag/'+tag});
    assert.deepEqual(o.events,['persist','request','persist','notification','prepare','origin','pending','dialog:'+install,'verify','installer']);
  }
});
test('later, Escape, repeated checks, manual bypass, 24-hour reminder and new version',()=>{
  for(const choice of [later,'ESC']){
    const o=run({manual:false,choices:[choice]});offered(o,true);assert.deepEqual(o.opens,[]);assert.equal(o.dialogs.length,1);
    const state=o.state;assert.deepEqual(state,{lastAttempt:now0,remindedVersion:future,remindAfter:now0+86400000});
    const soon=run({manual:false,state,now:now0+299999});silent(soon);assert.equal(soon.requests.length,0);
    const wait=run({manual:false,state,now:now0+300000});silent(wait);assert.equal(wait.requests.length,1);
    silent(run({manual:false,state,now:now0+86399999}));
    for(const next of [run({manual:false,state,now:now0+86400000}),run({manual:false,state,now:now0+300000,release:fresh(newer)}),run({manual:true,state,now:now0+1})]){
      offered(next,true);assert.deepEqual(next.opens,[]);
    }
  }
});
test('blocked, thrown and asynchronously blocked opens retain files and wait for manual retry',()=>{
  for(const result of ['blocked','throw','accepted']){
    const o=run({choices:[install,security,retry],launches:[result,'started']});offered(o,true);
    assert.deepEqual(o.opens,[installer,settings,installer]);
    assert.deepEqual(o.helpers.map(x=>x[5]),['prepare','verify','verify']);
    assert.equal(o.events.filter(x=>x==='origin').length,1);
    assert.deepEqual(o.dialogs[1].buttons,[retry,security,later]);
    assert.deepEqual(o.dialogs[2].buttons,[retry,security,later]);
    const stop=run({choices:[install,later],launches:[result]});
    assert.deepEqual(stop.opens,[installer]);assert(stop.pending);
    const resumed=run({resume:true,pending:stop.pending,httpError:28,choices:[retry]});
    assert.deepEqual(resumed.opens,[installer]);assert.equal(resumed.requests.length,0);
    assert.deepEqual(resumed.helpers.map(x=>x[5]),['verify']);assert(!resumed.quarantined);
  }
});
test('System Settings fallback, repeated interruptions and automatic launch after approval',()=>{
  const o=run({choices:[security,later],fallback:true});
  assert.deepEqual(o.opens,[settings,fallback]);
  const failed=run({choices:[security,later],settingsFailure:true});
  assert(failed.dialogs[1].msg.includes('手动进入'));
  const active=run({choices:[install,security,retry],launches:['accepted'],startedInSettings:true});
  assert.deepEqual(active.opens,[installer,settings]);
  const twice=run({choices:[install,retry,retry,later],launches:['accepted','blocked','throw']});
  assert.deepEqual(twice.opens,[installer,installer,installer]);
  assert.equal(twice.helpers.filter(a=>a[5]==='prepare').length,1);
});
test('restart, saved approval, already running or stale PID and incompatible pending files',()=>{
  const {pending}=run({choices:['ESC']});assert(pending);
  const a=run({pending,choices:[retry],stale:true});
  assert.deepEqual(a.opens,[installer]);assert(!a.quarantined);
  const b=run({resume:true,pending,running:true});silent(b);
  const c=run({resume:true,pending,choices:[later]});noLaunch(c);assert.equal(c.requests.length,0);
  for(const bad of [null,{}, {...pending,releaseURL:'file:///tmp/other'}, {...pending,downloadURL:'file:///tmp/other'},
    {...pending,digest:[pending.digest]}, {...pending,version:[pending.version]}, {...pending,version:config.version},
    {...pending,version:'../../x'}, {...pending,size:0}]){
    const o=run({resume:true,pending:bad});noLaunch(o);assert.equal(o.requests.length,0);
    assert(o.dialogs[0].msg.includes('没有可继续安装'));
  }
  const already=run({resume:true,pending,config:{...config,version:pending.version}});noLaunch(already);
});
test('failed offline verification requires explicit repair and fresh installation consent',()=>{
  const {pending}=run();
  const stop=run({resume:true,pending,choices:[retry,close],helperError:1});
  assert.deepEqual(stop.opens,[]);assert.deepEqual(stop.helpers.map(a=>a[5]),['verify']);
  const repaired=run({resume:true,pending,choices:[retry,'重新下载',install],helperErrors:[1,0,0]});
  assert.deepEqual(repaired.helpers.map(a=>a[5]),['verify','prepare','verify']);
  assert.deepEqual(repaired.opens,[installer]);assert.equal(repaired.requests.length,0);
  const changed=run({choices:[install,close],helperErrors:[0,1]});
  assert.deepEqual(changed.opens,[]);assert(changed.pending);
});
test('missing and malformed digest, mismatched tag and version, excessive size',()=>{
  const cases=[fresh(future,'v'+newer),fresh(future,'macos-v'+config.version),fresh(future,'macos-latest')];
  for(const digest of [undefined,null,42,'','sha256:BAD','sha256:'+hash.slice(0,63),'md5:'+hash,'sha256:'+hash.toUpperCase()]){
    const r=fresh();r.assets[0].digest=digest;cases.push(r);
  }
  for(const n of [2147483649,0.5]){const r=fresh();r.assets[0].size=n;cases.push(r);}
  for(const release of cases){
    for(const manual of [true,false]){
      const o=run({release,manual,choices:[install],inject:true});offered(o,false);noLaunch(o);
      const page=run({release,manual,choices:[web]});offered(page,false);noInstall(page);
      assert.deepEqual(page.opens,[releaseRoot+'/tag/'+release.tag_name]);
    }
  }
});
test('wrong repository URL, name, platform, size, or unpublished asset',()=>{
  for(const patch of [{browser_download_url:'https://example.invalid/file.zip'},{name:'wrong.zip'},{name:'VRS-Desktop-Pet-Windows-v'+future+'.zip'},{size:0},{state:'new'}]){
    const release=fresh();Object.assign(release.assets[0],patch);const o=run({release});noLaunch(o);
    assert.equal(o.dialogs.length,1);assert(o.dialogs[0].msg.includes('没有适用'));
  }
});
test('helper, cache, path and origin failures never launch or create a pending record',()=>{
  for(const manual of [true,false]){
    for(const failure of [{helperError:1},{launchError:true},{output:''},{output:'relative/安装 VRS Desktop Pet.command'},
      {output:'/tmp/wrong.command'},{output:command(newer,hash)},{originError:true},{pendingError:true}]){
      const o=run({manual,...failure,choices:[close]});
      assert.equal(o.helpers.length,1);assert.equal(o.dialogs.length,1);
      assert(o.dialogs[0].msg.includes('当前版本保持不变'));assert.equal(o.dialogs[0].defaultButton,close);
      assert.deepEqual(o.opens,[]);assert(!o.pending);
      if(failure.originError)assert(!o.quarantined);
      const p=run({manual,...failure,choices:[web]});
      assert.equal(p.opens.at(-1),releaseRoot+'/tag/macos-v'+future);
    }
  }
});
test('network and parsing errors, failed state write, malformed config',()=>{
  for(const failure of [{httpError:28},{invalidJSON:true},{releases:{}},{writeError:true},{config:{...config,platform:'Windows'}}]){
    silent(run({manual:false,...failure}));
    const o=run({...failure,choices:[close]});noLaunch(o);assert.equal(o.dialogs.length,1);assert(o.dialogs[0].msg.includes('暂时无法检查更新'));
  }
  const o=run({httpError:28,choices:[web]});noInstall(o);assert.deepEqual(o.opens,[releaseRoot]);
  const broken=run({brokenState:true});offered(broken,true);assert.deepEqual(broken.opens,[]);
});
test('pagination, highest compatible version, capped sanitized release notes',()=>{
  const r=fresh(newer);r.body='title\u0000\n'+'a'.repeat(700);
  const o=run({pages:[Array.from({length:100},()=>fresh()),[r]],choices:[later]});
  offered(o,true);assert.equal(o.requests.length,2);assert.equal(o.pending.version,newer);assert.deepEqual(o.opens,[]);
  assert(!o.dialogs[0].msg.includes('\u0000'));assert(!o.dialogs[0].msg.includes('a'.repeat(601)));
});
test('browser refuses user-requested release URL or throws on fallback',()=>{
  for(const failure of [{browserError:true},{browserThrow:true}]){
    for(const options of [{manual:true,release:fresh(future,'macos-latest')},{manual:false,release:fresh(future,'macos-latest')},{httpError:28}]){
      const o=run({...options,...failure,choices:[web]});noInstall(o);
      assert.equal(o.opens.length,1);assert.equal(o.dialogs.length,2);
      assert(o.dialogs[1].msg.includes(o.opens[0]),'browser refusal should display the requested URL');
    }
  }
});
test('menu restores a newer pending version, handles busy state and respects disabled automatic checks',()=>{
  const saved=run({choices:[later]}).pending;
  const manager=read('manager.js');
  const controller=new vm.Script((manager.includes('var VRSUpdate =')?'':read('update-core.js')+'\n')+manager);
  let pending=saved,reads=0;
  const tasks=[];
  const $=Object.assign(x=>x,{
    NSHomeDirectory:()=>'/Users/Test User',
    NSBundle:{mainBundle:{bundlePath:resources.split('/Contents/Resources')[0]}},
    NSFileHandle:{fileHandleWithNullDevice:{}},
    NSTask:{alloc:{get init(){return {
      get launch(){tasks.push(this);this.running=true;},get terminate(){this.running=false;}
    };}}},
    NSString:{stringWithContentsOfFileEncodingError(path){
      if(path===resources+'/update-config.json')return JSON.stringify(config);
      if(path===local+'/update-preferences.json')return '{"automatic":false}';
      if(path===local+'/pending-update.json'){reads++;return JSON.stringify(pending);}
      throw Error(path);
    }}
  });
  const env={$,ObjC:{import(){},registerSubclass(){},unwrap}};
  controller.runInNewContext(env,{timeout:1000});
  env.vrsResumeItem={};env.vrsUpdateItem={};env.vrsAutoUpdateItem={};
  env.vrsInitUpdates();env.vrsRefreshUpdates();
  const item=env.vrsResumeItem;
  assert.equal(item.hidden,false);assert.equal(item.title,'继续安装 v'+future+'…');
  assert(!env.vrsAutoUpdate);env.vrsNextUpdateAt=1;
  for(let i=0;i<20;i++)env.vrsUpdateTick();
  assert.equal(reads,1);assert.equal(tasks.length,0);
  env.vrsHandle('resume-update');assert.equal(tasks.length,1);
  assert.deepEqual(Array.from(tasks[0].arguments),['-l','JavaScript',resources+'/check-update.js','resume',resources]);
  assert(!item.enabled);assert(!env.vrsUpdateItem.enabled);
  env.vrsHandle('update');assert.equal(tasks.length,1);
  pending=null;tasks[0].running=false;env.vrsUpdateTick();
  assert(item.hidden);assert(env.vrsUpdateItem.enabled);
  env.vrsHandle('update');assert.equal(tasks[1].arguments[3],'manual');
  tasks[1].running=false;env.vrsAutoUpdate=true;env.vrsNextUpdateAt=1;env.vrsUpdateTick();
  assert.equal(tasks[2].arguments[3],'automatic');
});
console.log('Passed groups:',tests);
