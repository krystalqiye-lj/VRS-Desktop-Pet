/* Approved black-wolf artwork, drawn behind the unchanged 832px character.
 * One imagegen atlas is sampled directly; source PNGs are never repainted.
 * Layout, hit regions and source rectangles are shared by AppKit and Canvas.
 */
var HeYeWolf=(function(){
 'use strict';
 var anchors={
  'work':[0,0,261,522], 'work-tilt':[-7,7,261,522],
  'blink':[-4,0,261,522], 'annoyed':[8,-5,261,522],
  'smile':[-1,3,261,522], 'impatient':[14,-6,261,522],
  'lift':[-4,-2,303,526], 'drowsy':[9,-4,261,522],
  'doze':[15,7,258,522], 'wake':[0,0,261,522],
  'sleep':[20,8,244,522], 'sleep-lift':[-6,8,249,541],
  'put-phone':[8,3,261,522], 'sleep-wake':[13,5,247,522],
  'sleep-land':[15,9,250,522], 'bird-pet':[0,0,261,522],
  'bird-perch':[0,0,261,522], 'bird-necklace':[0,0,261,522],
  'bird-arrive':[0,0,261,522], 'bird-nuzzle':[0,0,261,522],
  'bird-return':[0,0,261,522], 'bird-leave':[0,0,261,522]
 };
 var sources={left:{x:40,y:440,width:360,height:440},
  right:{x:440,y:440,width:360,height:440},
  tail:{x:800,y:440,width:440,height:440}};
 function rotate(x,y,angle){var a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return{x:x*c-y*s,y:x*s+y*c};}
 function ear(name,x,y,pivotX,a,extra){
  var p=rotate(x-416,y-398,a[1]);
  return{name:name,source:sources[name],x:416+p.x,y:398+p.y+a[0],width:150,height:150*440/360,
   pivotX:pivotX,pivotY:.84,angle:a[1]+extra,scaleX:1,scaleY:1};
 }
 function layout(frame,motion){
  var a=anchors[frame]||anchors.work,m=motion||{};
  return {
   left:ear('left',309,328,.66,a,m.left||0),
   right:ear('right',533,344,.35,a,m.right||0),
   tail:{name:'tail',source:sources.tail,x:a[2]+66,y:a[3]+160,width:165,height:165,
    pivotX:.86,pivotY:.80,angle:m.tail||0,scaleX:1,scaleY:m.tailScale||1}
  };
 }
 function drawPart(ctx,atlas,p){
  var s=p.source;
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle*Math.PI/180);ctx.scale(p.scaleX,p.scaleY);
  ctx.drawImage(atlas,s.x,s.y,s.width,s.height,-p.pivotX*p.width,-p.pivotY*p.height,p.width,p.height);
  ctx.restore();
 }
 // Every bird interaction shares the unchanged work portrait. Edited sources
 // contribute only the expression, arm and bird regions, never a new head.
 var birdRegions={
  'bird-arrive':[[[523,510],[541,535],[558,531],[674,514],[679,537],[636,584],[618,610],[637,641],[686,679],[659,679],[605,652],[565,630],[521,621],[511,600],[507,575],[512,557],[524,548]]],
  'bird-perch':[[[486,570],[503,571],[516,585],[530,609],[548,636],[612,683],[590,681],[531,653],[502,643],[480,632],[480,616],[476,597],[477,582]]],
  'bird-pet':[[[438,581],[475,585],[498,591],[540,590],[556,631],[555,663],[435,663]],[[500,613],[515,608],[538,612],[558,637],[589,668],[688,704],[633,710],[552,706],[531,702],[519,678],[504,650],[495,627]]],
  'bird-nuzzle':[[[487,557],[508,557],[523,575],[531,602],[548,636],[622,688],[599,688],[538,657],[505,640],[479,629],[480,608],[474,581]]],
  'bird-necklace':[[[438,581],[479,588],[504,596],[542,596],[551,635],[538,662],[435,663]],[[538,599],[559,590],[580,595],[605,620],[627,661],[706,707],[663,709],[577,705],[555,698],[548,665],[532,685],[527,678],[531,641]]],
  'bird-return':[[[438,581],[479,588],[506,596],[541,595],[546,634],[539,663],[435,663]],[[539,597],[556,590],[577,593],[605,618],[630,660],[729,706],[684,709],[577,705],[553,699],[548,667],[539,685],[518,679],[519,643],[525,614]]],
  'bird-leave':[[[613,509],[650,541],[682,549],[710,520],[753,511],[760,548],[752,605],[728,641],[699,652],[623,675],[565,680],[597,657],[632,625],[622,588]]]
 };
 var eyeRegions=[[[350,501],[377,502],[407,515],[410,547],[397,561],[342,562],[337,544],[343,521]],
  [[468,516],[495,518],[521,525],[521,553],[507,573],[465,574],[462,551]]];
 function bodyPlan(frame){
  if(!birdRegions[frame])return [{image:frame}];
  var out=[{image:'work'}],regions=birdRegions[frame];
  if(frame==='bird-pet'||frame==='bird-nuzzle'||frame==='bird-necklace'||frame==='bird-return')
   eyeRegions.forEach(function(p){out.push({image:frame,clip:p,replace:true});});
  regions.forEach(function(p,i){out.push({image:frame,clip:p,replace:i===0&&(frame==='bird-pet'||frame==='bird-necklace'||frame==='bird-return')});});
  return out;
 }
 function drawBody(ctx,bodyImages,frame){
  bodyPlan(frame).forEach(function(layer){
   ctx.save();
   if(layer.clip){ctx.beginPath();layer.clip.forEach(function(p,i){if(i)ctx.lineTo(p[0],p[1]);else ctx.moveTo(p[0],p[1]);});ctx.closePath();ctx.clip();}
   if(layer.replace)ctx.clearRect(0,0,832,832);
   var asset=bodyImages[layer.image]||bodyImages.work;
   ctx.drawImage(asset,0,0,832,832);
   ctx.restore();
  });
 }
 // Seated hug artwork already contains the wolf ears and tail on the 832px canvas.
 function isHug(frame){return frame.indexOf('hug-')===0;}
 // Ear twitches and drooping ears change the same seated pose. Each
 // combination is baked into one transparent frame before display.
 var earFrames=[
   'hug-idle0-earL1','hug-idle0-earL2','hug-idle0-earR1','hug-idle0-earR2',
   'hug-half0-earL1','hug-half0-earL1-earR1','hug-blink0-earL1'
 ];
 function frameKey(pose){
   var key=pose.frame;
   (pose.cels||[]).forEach(function(cel){if(cel.indexOf('ear')===0)key+='-'+cel;});
   return key;
 }
 function drawCanvas(ctx,bodyImages,partImages,pose){
   if(pose.tap){
     pose.tap.forEach(function(key){ctx.drawImage(bodyImages[key],0,0);});
     return;
   }
   if(!isHug(pose.frame)||pose.source){
     var p=layout(pose.source||pose.frame,pose.wolf),atlas=partImages.atlas;
     drawPart(ctx,atlas,p.tail);drawPart(ctx,atlas,p.left);drawPart(ctx,atlas,p.right);
   }
   drawBody(ctx,bodyImages,frameKey(pose));
 }
 function inPolygon(x,y,points){
  var inside=false;
  for(var i=0,j=points.length-1;i<points.length;j=i++){
   var a=points[i],b=points[j];
   if(((a[1]>y)!==(b[1]>y))&&(x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]))inside=!inside;
  }
  return inside;
 }
 function localPoint(x,y,p){
  var q=rotate(x-p.x,y-p.y,-p.angle);
  return{x:q.x/p.scaleX/p.width+p.pivotX,y:q.y/p.scaleY/p.height+p.pivotY};
 }
 function hugTarget(x,y,frame){
  if(frame==='hug-curl3'&&inPolygon(x,y,[[278,620],[342,634],[382,654],[480,634],[449,688],[418,708],[302,707],[268,668]]))return 'tail';
  if(frame==='hug-curl2'&&inPolygon(x,y,[[230,615],[300,635],[393,654],[428,691],[309,711],[238,686]]))return 'tail';
  if(inPolygon(x,y,[[356,606],[363,586],[391,582],[410,590],[414,631],[428,631],[435,591],[459,584],[484,590],[489,605],[457,625],[464,645],[449,680],[380,680],[375,646],[378,623]]))return 'cuddle';

  if(inPolygon(x,y,[[243,188],[323,237],[239,300],[229,256]]))return 'left';
  if(inPolygon(x,y,[[531,240],[594,198],[606,253],[598,308]]))return 'right';
  if(inPolygon(x,y,[[248,556],[253,583],[271,595],[299,591],[320,606],[313,685],[276,695],[232,683],[205,660],[195,625],[204,593]]))return 'tail';
  if(inPolygon(x,y,[[230,292],[323,237],[401,214],[484,232],[539,244],[598,298],[635,391],[616,483],[589,531],[508,581],[526,675],[506,706],[447,696],[399,696],[368,708],[305,683],[318,602],[330,578],[260,544],[219,487],[197,416],[206,341]]))return 'body';
  return null;
 }
 function hitTest(pose,x,y){
  if(isHug(pose.frame)){
    if(pose.source&&pose.source.indexOf('lift')>=0&&x>407&&x<594&&y>605&&y<775)return 'body';
    if(pose.source&&x>302&&x<470&&y>555&&y<703)return 'body';
    if(pose.cels&&y>211&&y<299){if(x>190&&x<285&&pose.cels.indexOf('earL2')>=0)return 'left';if(x>565&&x<660&&pose.cels.indexOf('earR2')>=0)return 'right';}
    var target=hugTarget(x,y,pose.frame);
    // Sleeping and lifted poses have their own actions. Follow the chin line on the seated drawing.
    if(pose.source || ['working','ear-play','reaction'].indexOf(pose.mode)<0)return target==='cuddle'?'body':target;
    if(target==='tail')return target;
    if(inPolygon(x,y,[[342,565],[374,573],[414,578],[454,580],[482,578],[499,594],[512,619],[510,647],[521,660],[523,685],[510,702],[489,708],[465,701],[441,691],[406,692],[394,708],[374,710],[347,703],[319,689],[313,674],[316,656],[322,644],[322,616],[331,590]]))return 'cuddle';
    return target;
  }
  var px=pose.pivotX*832,py=pose.pivotY*832;
  var q=rotate(x-px-pose.dx,y-py-pose.dy,-pose.angle);
  x=q.x/pose.scaleX+px;y=q.y/pose.scaleY+py;
  var p=layout(pose.frame,pose.wolf),l=localPoint(x,y,p.left),r=localPoint(x,y,p.right),t=localPoint(x,y,p.tail);
  // Only the exposed upper parts of the ears receive ear touches.
  if(inPolygon(l.x,l.y,[[.21,.08],[.63,.36],[.76,.54],[.12,.61],[.10,.32]]))return 'left';
  if(inPolygon(r.x,r.y,[[.80,.09],[.89,.39],[.82,.62],[.19,.54],[.41,.34]]))return 'right';
  if(x<p.tail.x-22&&inPolygon(t.x,t.y,[[.36,.08],[.28,.29],[.64,.36],[.92,.52],[.92,.77],[.73,.89],[.34,.84],[.12,.64],[.08,.42],[.19,.21]]))return 'tail';
  if(inPolygon(x,y,[[300,222],[460,222],[610,330],[630,470],[570,590],[560,723],[288,755],[272,595],[178,468],[187,333]]))return 'body';
  if(pose.frame.indexOf('bird-')===0&&x>530&&x<790&&y>490&&y<740)return 'body';
  return null;
 }
 return {frameKey:frameKey,earFrames:earFrames,parts:['atlas'],atlasSize:1254,sources:sources,foregroundFrames:[],frames:anchors,
  layout:layout,drawPart:drawPart,drawCanvas:drawCanvas,drawBody:drawBody,bodyPlan:bodyPlan,hitTest:hitTest,isHug:isHug};
}());
