'use strict';
const M=LeticiModel, W=1200,H=900,VERSION='20261126-3',SAVE_KEY='letici-story-v3';
const $=s=>document.querySelector(s),canvas=$('#scene'),ctx=canvas.getContext('2d'),controls=$('#controls');
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
let state=M.fresh(),time=0,lastTime=0,stroke=null,ringDrag=null,ringFlight=null,autoAt=0,zoom=false;
let foam=[],particles=[],history=[[],[]],tab='outfit',toastTimer,saveTimer,audioContext,fxAt=0,transitionAt=0;
const art={},hairCache=new Map(),bodyCache=new Map();
const names=['Лети','Лео'],bodyKeys=[['girl','girlRose','girlIvory','girlSage'],['boy','boyBlue','boyIvory','boyWine']];
const files={girl:'girl.png',boy:'boy.png',girlRose:'girl-rose.png',girlIvory:'girl-ivory.png',girlSage:'girl-sage.png',boyBlue:'boy-blue.png',boyIvory:'boy-ivory.png',boyWine:'boy-wine.png',girlHair:'girl-hair.png',boyHair:'boy-hair.png',tools:'tools.png',accessories:'accessories.png',bathroom:'bathroom.jpg',girlRoom:'girl-room.jpg',boyRoom:'boy-room.jpg',garden:'../rooms.jpg'};
const careTips=['Проведи губкой по волосам и щёчкам. Там, где ты трёшь, появляется пена.','Зажми душ и проведи водой по пене. Нескольких движений достаточно.','Проведи мягким полотенцем по капелькам на лице и волосах.','Задержи фен около влажных волос. Кончики мягко колышутся от воздуха.','Проведи расчёской по волосам сверху вниз.'];
const careZones=[[[438,95],[501,61],[565,100],[423,204],[584,208],[459,183],[548,183],[503,218]],[[447,75],[499,47],[555,77],[435,112],[566,111],[466,139],[538,139],[504,181]]];
const accessoryNames=[['Без украшения','Розовый бант','Диадема','Серьги'],['Без украшения','Золотая брошь','Цветок на лацкан','Карманный платок']];
const themes=[['Розовый сад',['#f0b4c8','#ffcdd6','#e3b8d5']],['Золотой свет',['#e6be71','#ffdf9f','#fff0cb']],['Лавандовый вечер',['#c7b1e5','#e2d2f6','#b9cae6']]];
function element(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function button(label,fn,cls='',selected){const b=element('button',cls,label);b.type='button';b.onclick=()=>{tone('click');fn();};if(selected!==undefined)b.setAttribute('aria-pressed',String(selected));return b;}
function newCanvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function sprite(key,index,cols,rows){const image=art[key],w=image.width/cols,h=image.height/rows;return {image,x:index%cols*w,y:Math.floor(index/cols)*h,w,h};}
function full(key){const image=art[key];return {image,x:0,y:0,w:image.width,h:image.height};}
function paint(g,s,x,y,w,h){g.drawImage(s.image,s.x,s.y,s.w,s.h,x,y,w,h);}
function ellipse(g,x,y,rx,ry,color){g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fillStyle=color;g.fill();}
function polygon(g,points){g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();}
function rounded(g,x,y,w,h,r){g.beginPath();g.roundRect(x,y,w,h,r);}
function moving(){return state.settings.motion&&!reduceMotion.matches&&!document.hidden;}
function tone(type){
 if(!state.settings.sound)return;
 try{audioContext??=new (window.AudioContext||window.webkitAudioContext)();if(audioContext.state==='suspended')audioContext.resume();const t=audioContext.currentTime,o=audioContext.createOscillator(),g=audioContext.createGain();o.type='sine';o.frequency.setValueAtTime(type==='done'?660:440,t);o.frequency.exponentialRampToValueAtTime(type==='done'?880:520,t+.12);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.035,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+.2);o.connect(g);g.connect(audioContext.destination);o.start();o.stop(t+.22);}catch{}
}
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),2600);}
function save(){clearTimeout(saveTimer);try{localStorage.setItem(SAVE_KEY,JSON.stringify(state));$('#save-status').textContent='Прогресс сохранён';}catch{$('#save-status').textContent='В этой вкладке';}}
function scheduleSave(){clearTimeout(saveTimer);saveTimer=setTimeout(save,300);}
function readSave(){try{const raw=localStorage.getItem(SAVE_KEY);if(raw){state=M.clean(JSON.parse(raw));return true;}}catch{}return false;}
function resetInteraction(){stroke=null;ringDrag=null;ringFlight=null;autoAt=0;foam=[];particles=[];zoom=false;$('#zoom').setAttribute('aria-pressed','false');$('#zoom').textContent='Приблизить';transitionAt=time;}
function go(scene,p=state.person){if(!M.go(state,scene,p)){toast('Сначала заверши образы Лети и Лео.');return;}resetInteraction();tab='outfit';renderUI();save();}
function choose(key,value){const p=state.person;if(state.looks[p][key]===value)return;history[p].push({...state.looks[p]});if(history[p].length>20)history[p].shift();state.looks[p][key]=value;renderUI();save();}
function undo(){const prev=history[state.person].pop();if(prev){state.looks[state.person]=prev;renderUI();save();}}
function thumb(part,kind='item'){
 const c=newCanvas(240,210),g=c.getContext('2d');g.imageSmoothingQuality='high';
 const scale=Math.min(224/part.w,194/part.h);paint(g,part,(240-part.w*scale)/2,(210-part.h*scale)/2,part.w*scale,part.h*scale);c.setAttribute('aria-hidden','true');return c;
}
function choiceGrid(labels,selected,fn,getPart,cls='grid'){
 const grid=element('div',cls);
 labels.forEach((label,i)=>{const b=button('',()=>fn(i),'choice'+(selected===i?' selected':''),selected===i);b.setAttribute('aria-label',label);if(getPart){const p=getPart(i);if(p)b.append(thumb(p));}b.append(element('span','',label));grid.append(b);});controls.append(grid);return grid;
}
function heading(kicker,title,description){controls.append(element('div','eyebrow',kicker),element('h2','',title));if(description)controls.append(element('p','',description));}
function roomName(){return state.scene==='ceremony'?'Свадебный сад':state.scene==='care'?'Ванная комната':state.person?'Комната Лео':'Комната Лети';}
function careUI(){
 const c=state.care[state.person];heading('Маленький ритуал · '+(c.step+1)+' из 5',M.CARE[c.step],careTips[c.step]);
 choiceGrid(M.CARE,c.step,i=>{state.care[state.person].step=i;state.care[state.person].values.fill(0);resetInteraction();renderUI();save();},i=>sprite('tools',i,3,2),'grid tools');
 const showcase=element('div','active-tool');showcase.append(thumb(sprite('tools',c.step,3,2)));controls.append(showcase);
 const line=element('div','progress-row');line.append(element('span','','Готовность'),element('span','care-percent','0%'));controls.append(line);
 const progress=element('progress');progress.max=1;progress.setAttribute('aria-label','Готовность действия');controls.append(progress);
 controls.append(button(c.step===4?'К причёске':'Дальше',advanceCare,'primary'),button('Помочь с действием',assistCare,'secondary'));
 controls.append(element('p','helper',state.settings.auto?'Когда всё готово, следующий инструмент включится сам. Можно перейти дальше в любой момент.':'Переходи к следующему инструменту кнопкой «Дальше».'));
 updateProgress();
}
function hairUI(){
 const model=state.looks[state.person];heading('Салон красоты','Причёска','Выбери укладку и оттенок. Для близкой примерки нажми «Приблизить».');
 choiceGrid(M.HAIR_NAMES[state.person],model.hair,i=>choose('hair',i),i=>hairSprite(state.person,i,model.color).raw);
 const label=element('div','section-label','Цвет волос');label.append(element('small','',M.COLORS[model.color][0]));controls.append(label);
 const palette=element('div','palette');M.COLORS.forEach(([name,color],i)=>{const b=button('',()=>choose('color',i),'',i===model.color);b.setAttribute('aria-label',name);b.title=name;b.style.background=color;palette.append(b);});controls.append(palette);
 styleToolbar();controls.append(button('Выбрать наряд',()=>go('dress'),'primary'));
}
function styleToolbar(){const bar=element('div','toolbar');const u=button('Отменить выбор',undo);u.disabled=!history[state.person].length;bar.append(u,button('Случайный образ',()=>{const old={...state.looks[state.person]};history[state.person].push(old);const l=state.looks[state.person];l.hair=Math.floor(Math.random()*6);l.color=Math.floor(Math.random()*8);if(state.scene==='dress')l.outfit=1+Math.floor(Math.random()*3);renderUI();save();}));controls.append(bar);}
function accessoryPart(p,i){if(i===0)return null;if(!p)return sprite('accessories',[0,0,1,3][i],4,3);const c=newCanvas(100,110),g=c.getContext('2d');g.translate(-570,-300);drawAccessories(g,1,{accessory:i});return {image:c,x:0,y:0,w:100,h:110};}
function dressUI(){
 const p=state.person,look=state.looks[p];heading('Праздничный гардероб','Твой особенный образ','Каждый наряд сшит по фигуре. Выбери любимый и добавь украшение.');
 const tabs=element('div','tabs');tabs.append(button(p?'Костюмы':'Платья',()=>{tab='outfit';renderUI();},'',tab==='outfit'),button('Украшения',()=>{tab='accessory';renderUI();},'',tab==='accessory'));controls.append(tabs);
 if(tab==='outfit')choiceGrid(M.OUTFITS[p],look.outfit,i=>choose('outfit',i),i=>{const s=full(bodyKeys[p][i]);return {...s,y:s.h*.17,h:s.h*.83};},'grid looks');
 else choiceGrid(accessoryNames[p],look.accessory,i=>choose('accessory',i),i=>accessoryPart(p,i));
 styleToolbar();
 controls.append(button(state.ready[1-p]?'В свадебный сад':p?'Готово! К Лети':'Готово! К Лео',()=>{M.finishLook(state);resetInteraction();renderUI();save();toast(state.scene==='ceremony'?'Оба образа готовы. Пора на праздник!':'Образ сохранён. Подготовим второго героя.');},'primary'));
 controls.append(button('Вернуться к причёске',()=>go('hair'),'secondary'));
}
function ceremonyUI(){
 const complete=state.rings.every(Boolean);
 heading('Финал вашей истории',complete?'Счастливый день':'Кольца для двоих',complete?'Лети и Лео вместе. Спасибо, что помогла им подготовиться к этому дню!':'Возьми кольцо с подушечки и перенеси к подсвеченной руке. Можно начать с любого героя.');
 if(!complete){const actions=element('div','ring-actions');for(let p=0;p<2;p++){const b=button(state.rings[p]?'Кольцо у '+names[p]:'Передать кольцо '+names[p],()=>startRing(p),'',state.rings[p]);b.disabled=state.rings[p]||!!ringFlight;b.append(element('small','',state.rings[p]?'Готово':'Или перетащи кольцо в сцене'));actions.append(b);}controls.append(actions);}
 else controls.append(element('div','completed','Кольца подарены. Праздник начинается!'));
 controls.append(element('div','section-label','Лепестки праздника'));
 const themesBox=element('div','theme-options');themes.forEach(([label],i)=>themesBox.append(button(label,()=>{state.theme=i;renderUI();save();if(complete)confetti(40);},'',state.theme===i)));controls.append(themesBox);
 if(complete)controls.append(button('Ещё лепестков',()=>{confetti(70);tone('done');},'primary'));
 controls.append(button('Изменить образ Лети',()=>go('dress',0),'secondary'),button('Изменить образ Лео',()=>go('dress',1),'secondary'));
}
function renderUI(){
 const active=document.activeElement,restoreFocus=controls.contains(active)||$('#steps').contains(active)||$('#people').contains(active),focusLabel=active?.getAttribute('aria-label')||active?.textContent;
 controls.replaceChildren();const people=$('#people');people.replaceChildren();for(let p=0;p<2;p++){const b=button(names[p],()=>go(state.scene==='ceremony'?'dress':state.scene,p),'',state.scene!=='ceremony'&&state.person===p);b.append(element('small','',state.ready[p]?'Готово':'В процессе'));people.append(b);}
 const steps=$('#steps');steps.replaceChildren();['Уход','Причёска','Наряд','Церемония'].forEach((label,i)=>{const b=button(label,()=>go(M.SCENES[i]));if(state.scene===M.SCENES[i])b.setAttribute('aria-current','step');if(i===3&&!state.ready.every(Boolean)){b.disabled=true;b.title='Заверши образы обоих героев';}steps.append(b);});
 $('#scene-room').textContent=roomName();$('#scene-label').textContent=state.scene==='ceremony'?'Лети и Лео':names[state.person];$('#zoom').hidden=state.scene==='care'||state.scene==='ceremony';
 $('#scene-hint').textContent=state.scene==='care'?'Играй мышкой или пальцем. Кнопка «Помочь с действием» доступна для клавиатуры.':state.scene==='ceremony'?(state.rings.every(Boolean)?'Ваша сказка начинается.':'Перетащи кольца с подушечки к героям.'):'Все изменения видны сразу. Можно вернуться и поменять любой выбор.';
 ({care:careUI,hair:hairUI,dress:dressUI,ceremony:ceremonyUI}[state.scene])();
 if(restoreFocus){const target=[...document.querySelectorAll('#controls button,#steps button,#people button')].find(b=>(b.getAttribute('aria-label')||b.textContent)===focusLabel);if(target)target.focus({preventScroll:true});else{const h=controls.querySelector('h2');h.tabIndex=-1;h.focus({preventScroll:true});}}
}
function updateProgress(){if(state.scene!=='care')return;const progress=M.progress(state),meter=controls.querySelector('progress'),text=controls.querySelector('.care-percent');if(meter)meter.value=progress;if(text)text.textContent=progress>=.999?'Готово!':Math.floor(progress*100)+'%';if(progress>=.999&&state.settings.auto&&!autoAt)autoAt=time+750;}
function advanceCare(){const previous=state.care[state.person].step;stroke=null;autoAt=0;M.advance(state);if(previous!==0)foam=[];renderUI();save();tone('done');if(state.scene==='hair')toast('Уход завершён. Выбери причёску!');}
function assistCare(){const c=state.care[state.person],i=M.indices(c.step).find(i=>c.values[i]<1);if(i===undefined){advanceCare();return;}c.values[i]=1;const [x,y]=careZones[state.person][i];if(c.step===0)for(let j=0;j<5;j++)foam.push({x:x+Math.cos(j)*12,y:y+Math.sin(j)*10,r:10});updateProgress();save();}
function placement(p=state.person,scene=state.scene){
 const breathe=moving()?Math.sin(time/1700+p)*1.3:0;
 if(scene==='ceremony')return {x:p?815:365,y:135+breathe,s:.46};
 if(scene==='care')return {x:600,y:110+breathe,s:1.38};
 if(zoom)return {x:600,y:120+breathe,s:1.18};
 return {x:600,y:105+breathe,s:.47};
}
function localPoint(point,p=state.person){const a=placement(p);return {x:(point.x-a.x)/a.s+512,y:(point.y-a.y)/a.s};}
function worldPoint(x,y,p=state.person){const a=placement(p);return {x:a.x+(x-512)*a.s,y:a.y+y*a.s};}
function careHit(point,amount){
 if(state.scene!=='care')return;const c=state.care[state.person],local=localPoint(point);let hit=false;
 for(const i of M.indices(c.step)){const [x,y]=careZones[state.person][i];if(Math.hypot(local.x-x,local.y-y)>57||c.values[i]>=1)continue;c.values[i]=Math.min(1,c.values[i]+amount);hit=true;}
 if(hit){if(c.step===0&&time-fxAt>20){foam.push({x:local.x,y:local.y,r:9+Math.random()*8});if(foam.length>130)foam.shift();fxAt=time;}
 if(c.step===1)foam=foam.filter(b=>Math.hypot(local.x-b.x,local.y-b.y)>55);
 updateProgress();scheduleSave();}
 return hit;
}
function hairSprite(p,index,color){
 const key=[p,index,color].join(':');if(hairCache.has(key))return hairCache.get(key);
 const source=sprite(p?'boyHair':'girlHair',index,3,2),raw=newCanvas(512,512),g=raw.getContext('2d');paint(g,source,0,0,512,512);
 if(color){const pixels=g.getImageData(0,0,512,512),d=pixels.data,rgb=M.COLORS[color][1].match(/[a-f\d]{2}/gi).map(v=>parseInt(v,16));for(let i=0;i<d.length;i+=4){if(!d[i+3])continue;const light=(d[i]*.3+d[i+1]*.59+d[i+2]*.11)/255;for(let c=0;c<3;c++)d[i+c]=Math.min(255,rgb[c]*(.25+light*1.65)+Math.max(0,light-.72)*90);}g.putImageData(pixels,0,0);}
 const hp=M.hairPlacement(p,index),back=newCanvas(1024,720),front=newCanvas(1024,720);back.getContext('2d').drawImage(raw,hp.x,hp.y,hp.w,hp.h);const f=front.getContext('2d');f.drawImage(back,0,0);
 // Central locks belong behind the neck and garment. Side locks stay in front.
 if(!p){f.globalCompositeOperation='destination-out';f.beginPath();f.moveTo(505,116);f.bezierCurveTo(475,116,450,125,442,150);f.bezierCurveTo(435,185,451,215,473,234);f.bezierCurveTo(471,268,446,305,418,335);f.lineTo(410,720);f.lineTo(603,720);f.lineTo(592,335);f.bezierCurveTo(564,305,539,268,537,234);f.bezierCurveTo(559,215,575,185,568,150);f.bezierCurveTo(560,125,535,116,505,116);f.closePath();f.fill();}
 const result={raw:{image:raw,x:0,y:0,w:512,h:512},back,front};while(hairCache.size>=8)hairCache.delete(hairCache.keys().next().value);hairCache.set(key,result);return result;
}
function drawHairLayer(g,image,wind){
 if(!wind){g.drawImage(image,0,0);return;}
 for(let y=0;y<720;y+=4){const shift=M.hairOffset(y,time,wind);g.drawImage(image,0,y,1024,4,shift,y,1024,4.2);}
}
function drawAccessories(g,p,look){
 if(!look.accessory)return;
 if(!p){const pos={1:[536,37,116,88],2:[405,4,195,98],3:[420,163,171,99]},idx={1:0,2:1,3:3};paint(g,sprite('accessories',idx[look.accessory],4,3),...pos[look.accessory]);}
 else{const a=look.accessory;if(a===1)paint(g,sprite('accessories',10,4,3),579,313,76,84);else if(a===2){for(let i=0;i<5;i++)ellipse(g,615+Math.cos(i*1.256)*11,350+Math.sin(i*1.256)*11,8,12,'#efd3c5');ellipse(g,615,350,6,6,'#e2b971');g.strokeStyle='#71855e';g.lineWidth=3;g.beginPath();g.moveTo(615,365);g.lineTo(607,389);g.stroke();}else{polygon(g,[[586,374],[598,342],[611,363],[627,346],[635,374]]);g.fillStyle='#f5e7d5';g.fill();}}
}
function drawAvatar(g,p,position,look=state.looks[p],care=false){
 const hair=hairSprite(p,look.hair,look.color),c=state.care[p];
 let wind=0;if(care&&c.step===3&&stroke&&moving()){const l=localPoint(stroke,p);if(l.y<450&&Math.abs(l.x-505)<230)wind=.85;}
 g.save();g.translate(position.x,position.y);g.scale(position.s,position.s);g.translate(-512,0);
 drawHairLayer(g,hair.back,wind);
 // Complete, registered body sprites. No cut arms or overlaid garments.
 paint(g,full(bodyKeys[p][look.outfit]),0,0,1024,1536);
 drawHairLayer(g,hair.front,wind);drawAccessories(g,p,look);
 if(care)drawCareOnAvatar(g,p);
 g.restore();
}
function bubble(g,x,y,r,alpha=1){g.save();g.globalAlpha*=alpha;const grad=g.createRadialGradient(x-r*.2,y-r*.3,1,x,y,r);grad.addColorStop(0,'#ffffffed');grad.addColorStop(.75,'#e9f7f8d9');grad.addColorStop(1,'#c7e4eac0');ellipse(g,x,y,r,r,grad);g.strokeStyle='#fffef5';g.lineWidth=1.1;g.beginPath();g.arc(x-r*.1,y-r*.1,r*.6,3.5,4.7);g.stroke();g.restore();}
function drop(g,x,y,r,alpha=1){g.save();g.globalAlpha*=alpha;g.beginPath();g.moveTo(x,y-r*1.5);g.bezierCurveTo(x+r*.7,y-r*.1,x+r,y+r,x,y+r);g.bezierCurveTo(x-r,y+r,x-r*.7,y-r*.1,x,y-r*1.5);g.fillStyle='#abdcebe0';g.fill();ellipse(g,x-r*.2,y+r*.1,r*.17,r*.35,'#fffffff0');g.restore();}
function drawCareOnAvatar(g,p){
 const c=state.care[p];for(const i of M.indices(c.step)){const [x,y]=careZones[p][i],v=c.values[i];g.save();
 if(c.step===0){g.globalAlpha=(1-v)*.67;g.translate(x,y);g.rotate(i*.8);g.beginPath();g.moveTo(-11,-4);g.bezierCurveTo(-19,-14,13,-15,18,-3);g.bezierCurveTo(27,7,0,15,-10,7);g.closePath();g.fillStyle='#887059';g.fill();for(let j=0;j<4;j++)ellipse(g,Math.cos(j+i)*17,Math.sin(j*2)*7,2,1.6,'#766148');g.globalAlpha=v;for(let j=0;j<5;j++)bubble(g,Math.cos(j*2)*12,Math.sin(j*2)*8,7+j%3);}
 else if(c.step===1){for(let j=0;j<5;j++)bubble(g,x+Math.cos(j*2)*12,y+Math.sin(j*2)*9,8+j%3,1-v);if(v)drop(g,x+4,y+9,4,v*.8);}
 else if(c.step===2||c.step===3){drop(g,x-5,y+4,5,1-v);if(c.step===3){g.strokeStyle=`rgba(53,48,48,${(1-v)*.16})`;g.lineWidth=3;g.beginPath();g.moveTo(x-12,y-10);g.quadraticCurveTo(x-17,y+3,x-9,y+16);g.stroke();}}
 else if(v<1){g.globalAlpha=(1-v)*.28;g.strokeStyle='#f0d8a0';g.lineWidth=1.7;g.beginPath();g.moveTo(x-10,y+10);g.quadraticCurveTo(x-15,y-9,x,y-8);g.quadraticCurveTo(x+10,y-10,x+8,y+11);g.stroke();}
 g.restore();}
 if(c.step<=1)foam.forEach(b=>bubble(g,b.x,b.y,b.r,.85));
}
function drawTool(){
 if(!stroke||state.scene!=='care')return;const c=state.care[state.person],x=stroke.x,y=stroke.y;
 if(c.step===1){ctx.save();ctx.lineCap='round';for(let i=0;i<11;i++){const dx=(i-5)*4;ctx.strokeStyle=i%2?'#e5faffb8':'#95d3eaa0';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+32,y-85);ctx.lineTo(x+dx,y+28);ctx.stroke();const t=((time/500+i/11)%1);drop(ctx,x+32+(dx-32)*t,y-85+113*t,3);}ctx.restore();}
 if(c.step===3){ctx.save();ctx.strokeStyle='#fff7e1b0';ctx.lineWidth=2.5;for(let j=0;j<3;j++){ctx.beginPath();ctx.moveTo(x+30,y-8+j*13);ctx.bezierCurveTo(x+4,y-12+j*13,x-10,y+Math.sin(time/130+j)*9+j*13,x-40,y+j*13);ctx.stroke();}ctx.restore();}
 ctx.save();ctx.translate(x+(c.step===1?63:54),y-(c.step===1?84:24));if(moving()&&[0,2,4].includes(c.step))ctx.rotate(Math.sin(time/110)*.05);paint(ctx,sprite('tools',c.step,3,2),-60,-60,120,120);ctx.restore();
}
function cover(g,image){const ratio=Math.max(W/image.width,H/image.height),w=image.width*ratio,h=image.height*ratio;g.drawImage(image,(W-w)/2,(H-h)/2,w,h);}
function drawGarden(){const im=art.garden;ctx.drawImage(im,im.width/2,im.height/2,im.width/2,im.height/2,0,0,W,H);}
function spark(x,y,r,color){ctx.beginPath();ctx.moveTo(x-r,y);ctx.quadraticCurveTo(x,y,x,y-r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.quadraticCurveTo(x,y,x,y+r);ctx.quadraticCurveTo(x,y,x-r,y);ctx.fillStyle=color;ctx.fill();}
function confetti(n=90){for(let i=0;i<n;i++)particles.push({x:Math.random()*W,y:-50-Math.random()*250,vx:(Math.random()-.5)*1.2,vy:1.3+Math.random()*2.4,r:4+Math.random()*5,rotation:Math.random()*6,age:0,life:450+Math.random()*180,color:themes[state.theme][1][i%3]});}
function drawParticles(dt){particles=particles.filter(p=>p.age<p.life);for(const p of particles){if(moving()){p.x+=p.vx*dt/16;p.y+=p.vy*dt/16;p.rotation+=.018*dt/16;}p.age+=dt/16;ctx.save();ctx.globalAlpha=Math.min(1,(p.life-p.age)/50);ctx.translate(p.x,p.y);ctx.rotate(p.rotation);ellipse(ctx,0,0,p.r,p.r*.5,p.color);ctx.restore();}}
function ringOrigin(p){return {x:p?665:535,y:744};}
function ringTarget(p){return worldPoint(p?310:778,p?810:754,p);}
function drawRing(x,y,r=19){ctx.save();ctx.shadowBlur=7;ctx.shadowColor='#ffe3a9';ctx.beginPath();ctx.ellipse(x,y,r,r*.65,-.35,0,Math.PI*2);ctx.strokeStyle='#966328';ctx.lineWidth=6;ctx.stroke();ctx.strokeStyle='#ffe1a2';ctx.lineWidth=3;ctx.stroke();spark(x+r*.4,y-r*.6,5,'#fffef4');ctx.restore();}
function startRing(p,from){if(state.scene!=='ceremony'||state.rings[p]||ringFlight)return;ringDrag=null;ringFlight={p,from:from||ringOrigin(p),start:time};tone('click');renderUI();}
function drawCeremony(){
 drawGarden();for(let p=0;p<2;p++){const a=placement(p);ellipse(ctx,a.x,839,125,13,'#66515726');drawAvatar(ctx,p,a);}
 const done=state.rings.every(Boolean);
 if(!done){ctx.save();ctx.shadowColor='#56424b35';ctx.shadowBlur=16;ellipse(ctx,600,785,140,24,'#49333e20');rounded(ctx,457,700,286,85,32);const grad=ctx.createLinearGradient(0,700,0,785);grad.addColorStop(0,'#fff3e2');grad.addColorStop(1,'#e7ccab');ctx.fillStyle=grad;ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle='#cba679';ctx.lineWidth=2;ctx.stroke();rounded(ctx,468,711,264,63,25);ctx.strokeStyle='#fffbf0';ctx.stroke();ctx.restore();}
 for(let p=0;p<2;p++){
  const target=ringTarget(p);
  if(state.rings[p]){drawRing(target.x,target.y,7);continue;}
  ctx.save();ctx.globalAlpha=ringDrag?.p===p?.9:.45;ctx.setLineDash([5,6]);ctx.strokeStyle='#ffe8b8';ctx.lineWidth=3;ctx.beginPath();ctx.arc(target.x,target.y,30+(moving()?Math.sin(time/450)*2:0),0,Math.PI*2);ctx.stroke();ctx.restore();
  if(ringDrag?.p!==p&&ringFlight?.p!==p){const o=ringOrigin(p);drawRing(o.x,o.y);ctx.font='15px system-ui';ctx.textAlign='center';ctx.fillStyle='#725143';ctx.fillText(names[p],o.x,o.y+30);}
 }
 if(ringDrag)drawRing(ringDrag.x,ringDrag.y);
 if(ringFlight){const f=ringFlight,target=ringTarget(f.p),t=Math.min(1,(time-f.start)/500),e=1-(1-t)**3;drawRing(f.from.x+(target.x-f.from.x)*e,f.from.y+(target.y-f.from.y)*e-Math.sin(t*Math.PI)*35,19-12*e);if(t===1){M.giveRing(state,f.p);ringFlight=null;save();tone('done');renderUI();if(state.rings.every(Boolean)){confetti();toast('Счастливый день для Лети и Лео!');}}}
 if(done){ctx.save();const grad=ctx.createLinearGradient(0,0,0,170);grad.addColorStop(0,'#fff9eeeb');grad.addColorStop(1,'#fff9ee00');ctx.fillStyle=grad;ctx.fillRect(0,0,W,180);ctx.textAlign='center';ctx.fillStyle='#72526a';ctx.font='italic 43px Georgia';ctx.fillText('И жили они долго и счастливо',600,77);ctx.restore();}
}
function drawScene(dt=16){ctx.clearRect(0,0,W,H);if(state.scene==='ceremony')drawCeremony();else{cover(ctx,art[state.scene==='care'?'bathroom':state.person?'boyRoom':'girlRoom']);if(state.scene!=='care'&&!zoom)ellipse(ctx,600,836,145,14,'#684b5a24');drawAvatar(ctx,state.person,placement(),state.looks[state.person],state.scene==='care');drawTool();}drawParticles(dt);}
function frame(now){const dt=Math.min(40,now-lastTime||16);time=now;lastTime=now;if(stroke&&state.scene==='care'&&[1,3].includes(state.care[state.person].step))careHit(stroke,dt/280);if(autoAt&&now>=autoAt&&!$('#settings-dialog').open&&!$('#restart-dialog').open)advanceCare();drawScene(dt);requestAnimationFrame(frame);}
function screenPoint(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};}
canvas.addEventListener('pointerdown',e=>{if(e.isPrimary===false||e.button!==0)return;const point=screenPoint(e);if(state.scene==='care'){canvas.setPointerCapture(e.pointerId);stroke={...point,id:e.pointerId};if(state.care[state.person].step!==4)careHit(point,.10);}else if(state.scene==='ceremony'&&!ringFlight){for(let p=0;p<2;p++){const origin=ringOrigin(p);if(!state.rings[p]&&Math.hypot(point.x-origin.x,point.y-origin.y)<53){canvas.setPointerCapture(e.pointerId);ringDrag={...point,p,id:e.pointerId};break;}}}});
canvas.addEventListener('pointermove',e=>{if(e.isPrimary===false)return;const point=screenPoint(e);if(ringDrag){ringDrag={...ringDrag,...point};return;}if(!stroke||state.scene!=='care')return;const distance=Math.hypot(point.x-stroke.x,point.y-stroke.y),step=state.care[state.person].step;if([0,2,4].includes(step)&&(step!==4||point.y>stroke.y)){const samples=Math.max(1,Math.ceil(distance/12));for(let i=1;i<=samples;i++)careHit({x:stroke.x+(point.x-stroke.x)*i/samples,y:stroke.y+(point.y-stroke.y)*i/samples},Math.min(15,distance/samples)/65);}stroke={...point,id:e.pointerId};});
function release(e){if(e.isPrimary===false)return;if(ringDrag&&e.type==='pointerup'){const target=ringTarget(ringDrag.p),distance=Math.hypot(ringDrag.x-target.x,ringDrag.y-target.y);if(distance<75)startRing(ringDrag.p,{x:ringDrag.x,y:ringDrag.y});else toast('Поднеси кольцо к подсвеченной руке.');}stroke=null;ringDrag=null;scheduleSave();}
['pointerup','pointercancel','lostpointercapture'].forEach(type=>canvas.addEventListener(type,release));
canvas.addEventListener('keydown',e=>{if(![' ','Enter'].includes(e.key))return;e.preventDefault();if(state.scene==='care')assistCare();else if(state.scene==='ceremony'){const p=state.rings.findIndex(v=>!v);if(p>=0)startRing(p);}});
window.addEventListener('blur',()=>{stroke=null;ringDrag=null;});document.addEventListener('visibilitychange',()=>{if(document.hidden){stroke=null;ringDrag=null;save();}});window.addEventListener('pagehide',save);
$('#zoom').onclick=()=>{zoom=!zoom;$('#zoom').setAttribute('aria-pressed',String(zoom));$('#zoom').textContent=zoom?'Во весь рост':'Приблизить';};
$('#settings-button').onclick=()=>{stroke=null;ringDrag=null;for(const k of ['auto','sound','motion'])$('#'+k+'-setting').checked=state.settings[k];$('#settings-dialog').showModal();};
for(const k of ['auto','sound','motion'])$('#'+k+'-setting').onchange=e=>{state.settings[k]=e.target.checked;if(k==='auto'){autoAt=0;updateProgress();}if(k==='sound')tone('done');save();};
$('#close-settings').onclick=()=>{$('#settings-dialog').close();renderUI();};
$('#restart').onclick=()=>{stroke=null;ringDrag=null;$('#restart-dialog').showModal();};$('#cancel-restart').onclick=()=>$('#restart-dialog').close();$('#confirm-restart').onclick=()=>{const settings=state.settings;state=M.fresh();state.settings=settings;history=[[],[]];resetInteraction();$('#restart-dialog').close();renderUI();save();toast('Новая история начинается.');};
async function load(){
 const total=Object.keys(files).length;let loaded=0;
 await Promise.all(Object.entries(files).map(async([key,file])=>{const image=new Image();image.decoding='async';await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error('Не загрузился рисунок: '+file));image.src='art/'+file+'?v='+VERSION;});await image.decode();art[key]=image;$('#loading progress').value=++loaded/total;}));
 const resume=readSave();const dpr=Math.min(devicePixelRatio||1,2);canvas.width=W*dpr;canvas.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.imageSmoothingQuality='high';
 $('#loading').hidden=true;$('#game').hidden=false;renderUI();requestAnimationFrame(frame);if(resume)toast('Продолжаем с того места, где остановились.');
}
load().catch(error=>{console.error(error);$('#loading').replaceChildren(element('h1','','Не удалось открыть комнату'),element('p','','Проверь подключение и попробуй ещё раз. Твой прогресс сохранён.'),button('Повторить загрузку',()=>location.reload(),'primary'));});
