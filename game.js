'use strict';
const canvas = document.querySelector('#scene');
const ctx = canvas.getContext('2d');
const resolution=Math.min(2,window.devicePixelRatio||1);
canvas.width=1200*resolution;canvas.height=800*resolution;
ctx.setTransform(resolution,0,0,resolution,0,0);
ctx.imageSmoothingQuality='high';
const controls = document.querySelector('#controls');
const stageNames = ['Уход', 'Причёска', 'Наряд', 'Церемония'];
const names = ['Лети', 'Лео'];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const art = {};
const files = {
  bathroom:'bathroom.jpg', girl:'girl.png', boy:'boy.png', girlHair:'girl-hair.png', boyHair:'boy-hair.png',
  dresses:'dresses.png', menswear:'menswear.png', tools:'tools.png',
  accessories:'accessories.png', girlRoom:'girl-room.jpg', boyRoom:'boy-room.jpg'
};
const hairLabels = [
  ['Длинные волны','Локоны','Косички','Хвостики','Пучки','Высокая укладка'],
  ['Короткая','Пробор','Кудри','Удлинённая','Помпадур','Чёлка']
];
const hairColors = [
  ['Каштановый','#825033'],['Русый','#a58a6a'],['Чёрный','#302a32'],
  ['Рыжий','#c86630'],['Блонд','#e4bd78'],['Розовый','#d77ba6'],
  ['Лавандовый','#a58ad2'],['Мятный','#6cafa3']
];
const careNames = ['Намылить','Смыть','Вытереть','Высушить','Расчесать'];
const careTips = [
  'Возьми губку и потри грязные участки на лице и волосах.',
  'Зажми душ над пеной и смой её водой.',
  'Двигай полотенцем по капелькам на лице и волосах.',
  'Задержи фен у влажных прядей, чтобы высушить их.',
  'Веди расчёску по волосам сверху вниз.'
];
const hairCache = new Map();
let state, particles = [], time = 0, lastTime = 0, stroke = null, fxTime = 0;
let arrivalTime = 0, ringAnimation = null, flash = 0;
let careAdvanceAt=0;
let foam=[];
const avatarLayers = [];
const facePoints = [[464,158],[543,168],[501,207]];
const hairPoints = [[441,86],[500,51],[560,87],[435,122],[564,127]];
const carePoints = [...hairPoints,...facePoints];
const girlArms = [
  [[355,441],[407,455],[371,571],[302,714],[254,793],[185,806],[181,763],[215,717],[282,672],[326,540]],
  [[601,451],[653,439],[683,548],[739,672],[790,727],[809,783],[785,807],[750,784],[698,718],[638,573]]
];
const boyArms = [
  [[277,592],[344,612],[333,717],[352,786],[340,852],[310,864],[279,827],[267,762]],
  [[668,614],[733,591],[749,763],[737,827],[707,863],[678,850],[669,790],[690,720]]
];
function el(tag, className, text) {
  const node=document.createElement(tag);
  if(className) node.className=className;
  if(text!==undefined) node.textContent=text;
  return node;
}
function button(text, action, className='', pressed) {
  const b=el('button',className,text); b.type='button'; b.onclick=action;
  if(pressed!==undefined)b.setAttribute('aria-pressed',String(pressed));
  return b;
}
function fresh() {
  state={person:0,stage:0,care:0,work:carePoints.map(()=>0),tab:'dress',ring:0,
    characters:[{hair:0,color:0,dress:-1,jacket:-1,pants:-1,shirt:0,shoes:0,accessory:0},
                {hair:1,color:0,dress:-1,jacket:-1,pants:-1,shirt:0,shoes:0,accessory:0}]};
  particles=[]; stroke=null; ringAnimation=null; arrivalTime=0;careAdvanceAt=0;foam=[];
  renderControls();
}
function polygon(target,points) {
  target.beginPath();points.forEach(([x,y],i)=>i?target.lineTo(x,y):target.moveTo(x,y));target.closePath();
}
function makeCanvas(w,h) {
  const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
function sprite(key,index,cols,rows) {
  const image=art[key], w=image.width/cols,h=image.height/rows;
  return {image,x:index%cols*w,y:Math.floor(index/cols)*h,w,h};
}
function paint(target,part,x,y,w,h) {
  target.drawImage(part.image,part.x,part.y,part.w,part.h,x,y,w,h);
}
function full(key) {const image=art[key];return {image,x:0,y:0,w:image.width,h:image.height};}
function hairSprite(person,index,color) {
  const key=[person,index,color].join('-');
  if(hairCache.has(key))return hairCache.get(key);
  const part=sprite(person?'boyHair':'girlHair',index,3,2);
  const layer=makeCanvas(512,512), g=layer.getContext('2d');
  paint(g,part,0,0,512,512);
  if(color!==0){
    const pixels=g.getImageData(0,0,512,512),data=pixels.data;
    const rgb=hairColors[color][1].match(/[a-f\d]{2}/gi).map(v=>parseInt(v,16));
    for(let i=0;i<data.length;i+=4){
      if(!data[i+3])continue;
      const light=(data[i]*.3+data[i+1]*.59+data[i+2]*.11)/255;
      const shade=.22+light*1.75;
      for(let c=0;c<3;c++)data[i+c]=Math.min(255,rgb[c]*shade+Math.max(0,light-.7)*100);
    }
    g.putImageData(pixels,0,0);
  }
  const result={image:layer,x:0,y:0,w:512,h:512};hairCache.set(key,result);return result;
}
function buildAvatarLayers(person) {
  const key=person?'boy':'girl',base=makeCanvas(1024,1536),g=base.getContext('2d');
  g.drawImage(art[key],0,0,1024,1536);
  const masks=person?boyArms:girlArms;
  const arms=masks.map(points=>{
    const arm=makeCanvas(1024,1536),a=arm.getContext('2d');
    polygon(a,points);a.clip();a.drawImage(base,0,0);return arm;
  });
  g.globalCompositeOperation='destination-out';
  masks.forEach(points=>{polygon(g,points);g.fill();});
  g.globalCompositeOperation='source-over';
  avatarLayers[person]={base,arms};
}
function hairPlacement(person,index) {
  const centers=person?[270,261,266,257,262,266]:[270,258,253,257,255,250];
  const hairlines=person?[210,198,220,205,198,210]:[88,86,88,159,158,159];
  const scales=person?[.47,.47,.44,.46,.46,.46]:[.96,.96,.96,.88,.86,.91];
  const scale=scales[index];
  return {x:505-centers[index]*scale,y:88-hairlines[index]*scale,w:512*scale,h:512*scale};
}
function drawHair(hair,placement,drying) {
  if(!drying){paint(ctx,hair,placement.x,placement.y,placement.w,placement.h);return;}
  // Keep the scalp fixed, gradually bend only the lower strands.
  const strip=4;
  for(let y=0;y<512;y+=strip){
    const worldY=placement.y+y/512*placement.h;
    const weight=Math.max(0,Math.min(1,(worldY-155)/270));
    const offset=Math.sin(time/125-y/65)*12*weight*weight;
    ctx.drawImage(hair.image,0,y,512,Math.min(strip,512-y),
      placement.x+offset,worldY,placement.w,placement.h*strip/512+.4);
  }
}
function ellipse(target,x,y,rx,ry,fill) {
  target.beginPath();target.ellipse(x,y,rx,ry,0,0,Math.PI*2);target.fillStyle=fill;target.fill();
}
function armAngle(person,side,ceremony) {
  const idle=reducedMotion?0:Math.sin(time/1700+side+person)*.012;
  if(!ceremony||state.ring<1||side!==(person?0:1))return idle;
  const t=Math.min(1,(time-arrivalTime-1100)/700);
  return idle+(person?1:-1)*Math.max(0,t)*.9;
}
function armPivot(person,side) {return person?[side?701:309,610]:[side?626:381,450];}
function handPosition(person) {
  const side=person?0:1, [px,py]=armPivot(person,side);
  const hand=person?[305,810]:[773,758], angle=armAngle(person,side,true);
  const x=px+(hand[0]-px)*Math.cos(angle)-(hand[1]-py)*Math.sin(angle);
  const y=py+(hand[0]-px)*Math.sin(angle)+(hand[1]-py)*Math.cos(angle);
  const placement=characterPlacement(person,true);
  return {x:placement.x+(x-512)*placement.scale,y:placement.y+y*placement.scale};
}
function characterPlacement(person,ceremony=false) {
  if(ceremony){
    const progress=reducedMotion?1:Math.min(1,(time-arrivalTime)/1000);
    return {x:(person?775:425)+(person?1:-1)*220*(1-progress)**2,y:79,scale:.43};
  }
  return {x:600,y:state.stage===0?55:37,scale:state.stage===0?.85:.47};
}
function drawCharacter(person,ceremony=false) {
  const model=state.characters[person],p=characterPlacement(person,ceremony);
  const breathing=reducedMotion?0:Math.sin(time/1300+person)*1.5;
  ctx.save();ctx.translate(p.x,p.y+breathing);ctx.scale(p.scale,p.scale);ctx.translate(-512,0);
const layer=avatarLayers[person];
const hp=hairPlacement(person,model.hair);
const drying=state.stage===0&&state.care===3&&stroke&&!reducedMotion;
const hair=hairSprite(person,model.hair,model.color);
drawHair(hair,hp,drying);
ctx.save();
if(person===0&&model.dress>=0){ctx.beginPath();ctx.rect(0,0,1024,290);ctx.rect(425,280,160,115);ctx.rect(0,1090,1024,446);ctx.clip();}
if(person===1&&model.jacket>=0){ctx.beginPath();ctx.rect(0,0,1024,242);ctx.rect(0,1360,1024,176);ctx.clip();}
ctx.drawImage(layer.base,0,0);ctx.restore();
  for(let side=0;side<2;side++){
    const [x,y]=armPivot(person,side);
    ctx.save();ctx.translate(x,y);ctx.rotate(armAngle(person,side,ceremony));ctx.translate(-x,-y);
    ctx.drawImage(layer.arms[side],0,0);ctx.restore();
  }
  if(person===0&&model.dress>=0){
    const dress=sprite('dresses',model.dress,2,2);
    paint(ctx,dress,104,283,800,1080);
  }
  if(person===1&&model.jacket>=0){
    const image=art.menswear, unit=image.width/1536;
    const center=[320,768,1215];
    if(model.pants>=0)paint(ctx,{image,x:(center[model.pants]-120)*unit,y:image.height*.435,w:240*unit,h:image.height*.56},331,623,320,761);
    paint(ctx,sprite('accessories',11,4,3),330,232,360,465);
    ctx.save();ctx.globalCompositeOperation='source-atop';
    if(model.shirt===1){ctx.fillStyle='#98b9e338';ctx.fillRect(450,240,110,390);}
    if(model.shirt===2){ctx.fillStyle='#dd7ba738';ctx.fillRect(450,240,110,390);}
    ctx.restore();
const jacket={image,x:(center[model.jacket]-212)*unit,y:0,w:424*unit,h:image.height*.43};
ctx.save();ctx.beginPath();ctx.rect(360,0,295,1536);ctx.clip();
paint(ctx,jacket,258,217,486,577);ctx.restore();
for(let side=0;side<2;side++){
  const [ax,ay]=armPivot(person,side);
  ctx.save();ctx.translate(ax,ay);ctx.rotate(armAngle(person,side,ceremony));ctx.translate(-ax,-ay);
  ctx.beginPath();ctx.rect(side?655:0,0,side?369:360,1536);ctx.clip();
  paint(ctx,jacket,258,217,486,577);ctx.restore();
}

  }
  if(model.shoes>0){
    const index=person?(model.shoes===1?6:7):(model.shoes===1?4:5);
    paint(ctx,sprite('accessories',index,4,3),person?326:386,person?1359:1370,person?350:211,151);
  }
ctx.save();
ctx.beginPath();ctx.rect(0,-100,1024,310);
if(!person){ctx.rect(0,210,427,600);ctx.rect(588,210,436,600);}
ctx.clip();
drawHair(hair,hp,drying);
ctx.restore();
  if(model.accessory){
    if(person===0){
      const index=model.accessory-1;
      const positions=[[534,22,143,105],[397,-3,216,110],[433,253,144,93],[416,174,182,95]];
      paint(ctx,sprite('accessories',index,4,3),...positions[index]);
    }else{
      const index=7+model.accessory;
      const positions=[[446,228,125,83],[466,240,90,230],[568,280,75,80]];
      paint(ctx,sprite('accessories',index,4,3),...positions[model.accessory-1]);
    }
  }
  ctx.restore();
}
function sparkle(x,y,r,color='#fff1bb') {
  ctx.beginPath();ctx.moveTo(x-r,y);ctx.quadraticCurveTo(x,y-1,x,y-r);
  ctx.quadraticCurveTo(x+1,y,x+r,y);ctx.quadraticCurveTo(x,y+1,x,y+r);
  ctx.quadraticCurveTo(x-1,y,x-r,y);ctx.fillStyle=color;ctx.fill();
}
function spawn(x,y,type,count=8) {
  for(let i=0;i<count;i++)particles.push({x,y,vx:(Math.random()-.5)*3,vy:-Math.random()*3-1,
    age:0,life:type==='confetti'?230:42,size:2+Math.random()*4,type,
    color:['#ffe1a2','#eaa0bc','#c0a8e4','#add8c2'][i%4]});
}
function drawParticle(p) {
  ctx.save();ctx.globalAlpha=Math.min(1,(p.life-p.age)/20);
  if(p.type==='water')ellipse(ctx,p.x,p.y,p.size*.5,p.size,'#abdff5');
  else if(p.type==='confetti'){
    ctx.translate(p.x,p.y);ctx.rotate(p.age*.05);
    ellipse(ctx,0,0,p.size,p.size*.45,p.color);
  }else sparkle(p.x,p.y,p.size);
  ctx.restore();
}
function progressValue() {
  const indices=state.care>=3?[0,1,2,3,4]:carePoints.map((_,i)=>i);
  return indices.reduce((sum,i)=>sum+state.work[i],0)/(indices.length*100);
}
function pointPosition(index) {
  const [x,y]=carePoints[index],p=characterPlacement(state.person);
  return {x:p.x+(x-512)*p.scale,y:p.y+y*p.scale};
}
function drawCare() {
  const indices=state.care>=3?[0,1,2,3,4]:carePoints.map((_,i)=>i);
  indices.forEach(index=>{
    const p=pointPosition(index),v=state.work[index]/100;
    ctx.save();ctx.translate(p.x,p.y);
    if(state.care===0){
      ctx.globalAlpha=1-v;ellipse(ctx,0,0,14,9,'#725444bb');ellipse(ctx,8,-5,7,5,'#80624eb8');
      ctx.globalAlpha=v;
      for(let j=0;j<7;j++)ellipse(ctx,Math.cos(j)*12,Math.sin(j)*8,7,7,'#f4ffffe8');
    }else if(state.care===1){
      ctx.globalAlpha=1-v;
      for(let j=0;j<7;j++)ellipse(ctx,Math.cos(j)*12,Math.sin(j)*8,7,7,'#f4ffffed');
      ctx.globalAlpha=v;drop(0,4,7);
    }else if(state.care===2||state.care===3){
      ctx.globalAlpha=1-v;drop(0,0,8);
      if(state.care===3){ctx.fillStyle='#30435755';ctx.fillRect(-5,-12,3,28);}
    }else{
      ctx.globalAlpha=1-v;ctx.beginPath();ctx.moveTo(-9,8);ctx.lineTo(-4,-7);ctx.lineTo(3,4);ctx.lineTo(10,-8);
      ctx.strokeStyle='#fce3a6';ctx.lineWidth=2.5;ctx.stroke();
    }
    ctx.restore();
  });
  if(state.care===0||state.care===1){
    for(const bubble of foam){
      ellipse(ctx,bubble.x,bubble.y,bubble.r,bubble.r,'#eefaffdd');
      ellipse(ctx,bubble.x-bubble.r*.3,bubble.y-bubble.r*.35,bubble.r*.25,bubble.r*.18,'#ffffff');
    }
  }
  if(stroke){
    const tool=state.care;
    ctx.save();ctx.translate(stroke.x+28,stroke.y-18);ctx.rotate(reducedMotion?0:Math.sin(time/90)*.06);
    paint(ctx,sprite('tools',tool,3,2),-30,-35,105,105);ctx.restore();
    if(tool===1){
      for(let j=0;j<12;j++){
  const spread=(j-5.5)*3;
  ctx.beginPath();ctx.moveTo(stroke.x+12,stroke.y-19);
  ctx.lineTo(stroke.x+spread,stroke.y+65);
  ctx.strokeStyle=j%2?'#e2f8ffc9':'#8fcfe6a0';ctx.lineWidth=1.5;ctx.stroke();
  drop(stroke.x+spread,stroke.y+(time/3+j*11)%85,2.5);
}
    }
    if(tool===3){
      ctx.strokeStyle='#fff4d5c9';ctx.lineWidth=2;
      for(let j=0;j<3;j++){ctx.beginPath();ctx.moveTo(stroke.x-12,stroke.y+j*8);ctx.quadraticCurveTo(stroke.x-35,stroke.y+Math.sin(time/90+j)*8,stroke.x-65,stroke.y+j*8);ctx.stroke();}
    }
  }
}
function drop(x,y,r) {
  ctx.beginPath();ctx.moveTo(x,y-r);ctx.bezierCurveTo(x+r,y,x+r,y+r,x,y+r);
  ctx.bezierCurveTo(x-r,y+r,x-r,y,x,y-r);ctx.fillStyle='#b5e4f6e0';ctx.fill();
  ellipse(ctx,x-r*.25,y+r*.2,r*.2,r*.3,'#ffffffcc');
}
function drawRing(x,y,r=11) {
  ctx.save();ctx.shadowColor='#ffedb3';ctx.shadowBlur=10;
  ctx.beginPath();ctx.ellipse(x,y,r,r*.7,-.35,0,Math.PI*2);ctx.strokeStyle='#9c6727';ctx.lineWidth=5;ctx.stroke();
  ctx.strokeStyle='#ffdb79';ctx.lineWidth=2.6;ctx.stroke();sparkle(x+r*.3,y-r*.7,5,'#fffaf1');ctx.restore();
}
const ringOrigins=[{x:554,y:681},{x:645,y:681}];
function renderScene() {
  ctx.clearRect(0,0,1200,800);
  if(state.stage===3){
    const room=art.garden;
    ctx.drawImage(room,room.width/2,room.height/2,room.width/2,room.height/2,0,0,1200,800);
    drawCharacter(0,true);drawCharacter(1,true);
    if(state.ring<3){
      paint(ctx,sprite('tools',5,3,2),489,610,222,160);
      ringOrigins.forEach((p,i)=>{if(state.ring<=i+1)drawRing(p.x,p.y);});
    }
    for(let p=0;p<2;p++){if(state.ring>=p+2){const hand=handPosition(p);drawRing(hand.x,hand.y,6);}}
    if(ringAnimation){
      const t=Math.min(1,(time-ringAnimation.start)/750),end=handPosition(ringAnimation.person);
      const start=ringOrigins[ringAnimation.person],ease=1-(1-t)**3;
      drawRing(start.x+(end.x-start.x)*ease,start.y+(end.y-start.y)*ease-Math.sin(t*Math.PI)*90);
      if(t>=1){state.ring++;ringAnimation=null;if(state.ring===3)for(let i=0;i<8;i++)spawn(200+i*110,150,'confetti',18);renderControls();}
    }
  }else{
    ctx.drawImage(state.stage===0?art.bathroom:state.person?art.boyRoom:art.girlRoom,0,0,1200,800);
    ellipse(ctx,600,761,130,14,'#674f5630');drawCharacter(state.person);
    if(state.stage===0)drawCare();
  }
  particles.forEach(drawParticle);
  if(ringDrag)drawRing(ringDrag.x,ringDrag.y);
  if(flash>0){ctx.fillStyle='rgba(255,250,236,'+flash+')';ctx.fillRect(0,0,1200,800);}
}
function frame(now) {
  const dt=Math.min(35,now-lastTime||16);lastTime=now;time=now;
  particles.forEach(p=>{p.age+=dt/16;if(!reducedMotion){p.x+=p.vx*dt/16;p.y+=p.vy*dt/16;p.vy+=.035*dt/16;}});
  particles=particles.filter(p=>p.age<p.life);
  if(stroke&&state.stage===0&&(state.care===1||state.care===3))applyCare(stroke.x,stroke.y,dt*.28);
  if(careAdvanceAt&&now>=careAdvanceAt){careAdvanceAt=0;nextCare();}
  flash=Math.max(0,flash-dt/600);
  renderScene();requestAnimationFrame(frame);
}
function title(text,description) {
  controls.append(el('div','room-tag',state.stage===3?'Свадебный сад':state.stage===0?'Ванная комната':state.person?'Комната Лео':'Комната Лети'),
    el('h2','',text),el('p','',description));
}
function thumbnail(part) {
  const c=makeCanvas(160,120),g=c.getContext('2d');
  const ratio=Math.min(150/part.w,110/part.h);
  paint(g,part,(160-part.w*ratio)/2,(120-part.h*ratio)/2,part.w*ratio,part.h*ratio);
  c.setAttribute('aria-hidden','true');return c;
}
function optionGrid(labels,selected,choose,getPart,className='grid') {
  const grid=el('div',className);
  labels.forEach((label,index)=>{
    const b=button(label,()=>{
      choose(index);
      [...grid.children].forEach((item,i)=>item.setAttribute('aria-pressed',String(i===index)));
      spawn(600,230,'spark',8);
    },'choice',index===selected);
    if(getPart)b.prepend(thumbnail(getPart(index)));
    grid.append(b);
  });
  controls.append(grid);return grid;
}
function updateProgress() {
  const value=Math.floor(progressValue()*100);
  const meter=controls.querySelector('progress');
  if(meter)meter.value=value;
  const status=controls.querySelector('.status');
  if(status)status.textContent=value===100?'Готово! Можно продолжать.':'Готово '+value+'%';
  const next=controls.querySelector('.primary');
  if(next)next.disabled=false;
  if(value===100&&!careAdvanceAt)careAdvanceAt=time+450;
}
function nextCare() {
  careAdvanceAt=0;
  if(state.care!=0)foam=[];
  if(state.care===4){state.stage=1;}else state.care++;
  state.work=carePoints.map(()=>0);stroke=null;renderControls();
  (controls.querySelector('.accessible')||controls.querySelector('button')).focus();
}
function assistCare() {
  const indices=state.care>=3?[0,1,2,3,4]:carePoints.map((_,i)=>i);
  const next=indices.find(i=>state.work[i]<100);
  if(next===undefined)return;
  state.work[next]=100;
  const p=pointPosition(next);spawn(p.x,p.y,'spark',8);updateProgress();
  if(progressValue()===1)controls.querySelector('.primary').focus();
}
function applyCare(x,y,amount) {
  const indices=state.care>=3?[0,1,2,3,4]:carePoints.map((_,i)=>i);
  let changed=false;
  for(const i of indices){
    const p=pointPosition(i);
    if(Math.hypot(x-p.x,y-p.y)>43||state.work[i]>=100)continue;
    state.work[i]=Math.min(100,state.work[i]+amount*1.8);changed=true;
    if(time-fxTime>60){spawn(p.x,p.y,state.care===1?'water':'spark',2);fxTime=time;}
  }
  if(changed){
    if(state.care===0){foam.push({x,y,r:8+Math.random()*7});if(foam.length>180)foam.shift();}
    if(state.care===1)foam=foam.filter(b=>Math.hypot(x-b.x,y-b.y)>46);
    updateProgress();
  }
}
function careControls() {
  title(careNames[state.care],careTips[state.care]);
  const grid=optionGrid(careNames,state.care,()=>{},i=>sprite('tools',i,3,2),'grid tools');
  [...grid.children].forEach((b,i)=>{b.disabled=i!==state.care;b.onclick=()=>canvas.focus();});
  const meter=el('progress','progress');meter.max=100;meter.setAttribute('aria-label','Готовность действия');
  const status=el('p','status');status.setAttribute('aria-live','polite');
  controls.append(meter,status,button('Обработать следующую точку',assistCare,'accessible'));
  controls.append(button(state.care===4?'Выбрать причёску':'Дальше',nextCare,'primary'));
  updateProgress();
}
function hairControls() {
  const model=state.characters[state.person];
  title('Причёска','Выбери форму волос, затем понравившийся цвет.');
  const grid=optionGrid(hairLabels[state.person],model.hair,i=>{model.hair=i;},
    i=>hairSprite(state.person,i,model.color));
  controls.append(el('div','label','Цвет волос'));
  const palette=el('div','palette');
  hairColors.forEach(([label,color],index)=>{
    const b=button('',()=>{
      model.color=index;
      [...palette.children].forEach((item,i)=>item.setAttribute('aria-pressed',String(i===index)));
      [...grid.children].forEach((item,i)=>{
        item.replaceChild(thumbnail(hairSprite(state.person,i,index)),item.firstChild);
      });
    },'',model.color===index);
    b.style.background=color;b.title=label;b.setAttribute('aria-label',label);palette.append(b);
  });
  controls.append(palette,button('Выбрать наряд',()=>{state.stage=2;state.tab=state.person?'jacket':'dress';renderControls();},'primary'));
}
const wardrobe={
  dress:{label:'Платья',names:['Розовый сад','Золотая свадьба','Лесная фея','Звёздная ночь'],part:i=>sprite('dresses',i,2,2)},
  jacket:{label:'Пиджаки',names:['Королевский синий','Золотая церемония','Бархатный вечер'],part:i=>{
    const image=art.menswear;return {image,x:image.width/3*i,y:0,w:image.width/3,h:image.height*.43};
  }},
  pants:{label:'Брюки',names:['Синие','Кремовые','Графитовые'],part:i=>{
    const image=art.menswear;return {image,x:image.width/3*i,y:image.height*.43,w:image.width/3,h:image.height*.57};
  }},
  shirt:{label:'Рубашки',names:['Жемчужная','Небесная','Розовая'],part:()=>sprite('accessories',11,4,3)},
  shoes:{label:'Туфли',names:['Повседневные','Праздничные','Для церемонии'],part:i=>sprite('accessories',(state.person?6:4)+(i===2?1:0),4,3)},
  accessory:{label:'Украшения',names:[],part:i=>sprite('accessories',state.person?7+Math.max(1,i):Math.max(0,i-1),4,3)}
};
function wardrobeControls() {
  const model=state.characters[state.person];
  title('Праздничный наряд','Примеряй вещи — выбранный образ останется на персонаже.');
  const keys=state.person?['jacket','pants','shirt','shoes','accessory']:['dress','shoes','accessory'];
  const tabs=el('div','tabs');
  keys.forEach(key=>tabs.append(button(wardrobe[key].label,()=>{
    state.tab=key;renderControls();
    controls.querySelector('.tabs button[aria-pressed=true]').focus();
  },'',state.tab===key)));
  controls.append(tabs);
  const category=wardrobe[state.tab];
  const labels=state.tab==='accessory'?
    (state.person?['Без украшения','Бабочка','Галстук','Брошь']:['Без украшения','Бант','Диадема','Ожерелье','Серьги']):category.names;
  optionGrid(labels,model[state.tab],i=>{
    model[state.tab]=i;
    if(state.tab==='jacket'&&model.pants<0)model.pants=i;
    const next=controls.querySelector('.primary');next.disabled=state.person?model.jacket<0:model.dress<0;
  },category.part);
  controls.append(button('Вернуться к причёске',()=>{state.stage=1;renderControls();},'accessible'));
  const next=button(state.person?'Отправиться на церемонию':'Подготовить Лео',()=>{
    if(state.person===0){state.person=1;state.stage=0;state.care=0;state.work=carePoints.map(()=>0);}
    else{state.stage=3;state.ring=0;arrivalTime=time;}
    stroke=null;renderControls();
  },'primary');
  next.disabled=state.person?model.jacket<0:model.dress<0;controls.append(next);
}
function beginRing() {
  if(ringAnimation)return;
  if(state.ring===0){state.ring=1;renderControls();return;}
  if(state.ring>2)return;
  ringAnimation={person:state.ring-1,start:time};renderControls();
}
function savePhoto() {
  flash=0;renderScene();
  canvas.toBlob(blob=>{
    if(!blob){controls.append(el('p','status','Не удалось сохранить фото. Попробуй ещё раз.'));return;}
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download='Letici-свадьба-в-саду.png';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);flash=.85;
  },'image/png');
}
function ceremonyControls() {
  const descriptions=[
    'Лети и Лео выходят в сад. Начни церемонию, когда будешь готова.',
    'Перетащи левое кольцо к руке Лети.',
    'Теперь перетащи правое кольцо к руке Лео.',
    'Всё готово! Сохрани фотографию пары на память.'
  ];
  title(state.ring===3?'Счастливый день':'Под цветочной аркой',descriptions[state.ring]);
  const b=button(['Начать церемонию','Надеть кольцо Лети','Надеть кольцо Лео','Сохранить фотографию'][state.ring],
    state.ring===3?savePhoto:beginRing,'primary');
  b.disabled=!!ringAnimation;controls.append(b);
}
function renderControls() {
  controls.replaceChildren();
  const steps=document.querySelector('#steps');steps.replaceChildren();
  stageNames.forEach((name,i)=>{
    const node=el('span',i===state.stage?'active':'',name);
    if(i===state.stage)node.setAttribute('aria-current','step');steps.append(node);
  });
  document.querySelector('#scene-label').textContent=state.stage===3?'Лети и Лео':names[state.person];
  [careControls,hairControls,wardrobeControls,ceremonyControls][state.stage]();
}
function screenPoint(event) {
  const r=canvas.getBoundingClientRect();
  return {x:(event.clientX-r.left)*1200/r.width,y:(event.clientY-r.top)*800/r.height};
}
let ringDrag=null;
canvas.addEventListener('pointerdown',event=>{
  if(!event.isPrimary||event.button!==0)return;
  const p=screenPoint(event);canvas.setPointerCapture(event.pointerId);
  if(state.stage===0){
    stroke={...p,id:event.pointerId};
    if(state.care!==4)applyCare(p.x,p.y,8);
  }else if(state.stage===3&&state.ring>=1&&state.ring<=2&&!ringAnimation){
    const origin=ringOrigins[state.ring-1];
    if(Math.hypot(origin.x-p.x,origin.y-p.y)<48)ringDrag=p;
  }
});
canvas.addEventListener('pointermove',event=>{
  if(!event.isPrimary)return;
  const p=screenPoint(event);
  if(ringDrag){ringDrag=p;return;}
  if(!stroke||state.stage!==0)return;
  const distance=Math.hypot(p.x-stroke.x,p.y-stroke.y);
  if(state.care===0||state.care===2||state.care===4){
    const valid=state.care!==4||p.y>stroke.y;
    if(valid){
      const samples=Math.max(1,Math.ceil(distance/8));
      for(let i=1;i<=samples;i++)applyCare(stroke.x+(p.x-stroke.x)*i/samples,stroke.y+(p.y-stroke.y)*i/samples,Math.min(15,distance/samples)*1.8);
    }
  }
  stroke={...p,id:event.pointerId};
});
function endPointer(event) {
  if(!event.isPrimary)return;
  if(ringDrag&&event.type==='pointerup'){
    const hand=handPosition(state.ring-1);
    if(Math.hypot(ringDrag.x-hand.x,ringDrag.y-hand.y)<75)beginRing();
  }
  stroke=null;ringDrag=null;
}
['pointerup','pointercancel','lostpointercapture'].forEach(name=>canvas.addEventListener(name,endPointer));
canvas.addEventListener('keydown',event=>{
  if(event.key!==' '&&event.key!=='Enter')return;
  event.preventDefault();
  if(state.stage===0)assistCare();
  else if(state.stage===3&&state.ring<3)beginRing();
});
document.querySelector('#restart').onclick=()=>{
  if(confirm('Начать заново? Выбранные образы будут сброшены.'))fresh();
};
async function loadArt() {
  await Promise.all(Object.entries(files).map(([key,file])=>new Promise((resolve,reject)=>{
    const image=new Image();image.onload=()=>{art[key]=image;resolve();};
    image.onerror=()=>reject(new Error(file));image.src='art/'+file+'?v=20261122-care2';
  })));
  await new Promise((resolve,reject)=>{
    const image=new Image();image.onload=()=>{art.garden=image;resolve();};
    image.onerror=reject;image.src='rooms.jpg';
  });
  buildAvatarLayers(0);buildAvatarLayers(1);fresh();
  document.querySelector('#loading').hidden=true;document.querySelector('#game').hidden=false;
  requestAnimationFrame(frame);
}
loadArt().catch(error=>{
  const loading=document.querySelector('#loading');loading.textContent='Не удалось загрузить рисунки. ';
  loading.append(button('Попробовать снова',()=>location.reload()));
  console.error('Asset loading failed',error);
});
