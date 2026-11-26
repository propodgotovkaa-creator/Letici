/* Shared, deterministic game rules. No DOM and no rendering. */
(function(root){
'use strict';
const VERSION=3;
const HAIR_NAMES=[['Длинные волны','Локоны','Косички','Хвостики','Пучки','Высокая укладка'],['Короткая','Пробор','Кудри','Удлинённая','Помпадур','Чёлка']];
const COLORS=[['Каштановый','#805039'],['Русый','#a18b70'],['Чёрный','#302c35'],['Рыжий','#c46b39'],['Блонд','#dfba78'],['Розовый','#cc7ea2'],['Лавандовый','#9d88cd'],['Мятный','#70aaa1']];
const OUTFITS=[['Лавандовый сад','Розовая сказка','Жемчужный свет','Лесная фея'],['Садовый костюм','Королевский синий','Золотая церемония','Бархатный вечер']];
const CARE=['Намылить','Смыть пену','Вытереть','Высушить','Расчесать'];
const SCENES=['care','hair','dress','ceremony'];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function fresh(){return {version:VERSION,person:0,scene:'care',looks:[0,1].map(p=>({hair:p,color:0,outfit:0,accessory:0})),care:[0,1].map(()=>({step:0,values:Array(8).fill(0),done:false})),ready:[false,false],rings:[false,false],theme:0,settings:{auto:true,sound:false,motion:true}};}
function clean(raw){
 if(!raw||raw.version!==VERSION)return fresh();
 const s=fresh(),integer=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max?v:0;
 s.person=integer(raw.person,1);s.scene=SCENES.includes(raw.scene)?raw.scene:'care';
 for(let p=0;p<2;p++){
  const look=raw.looks?.[p]||{};
  for(const [key,max] of Object.entries({hair:5,color:7,outfit:3,accessory:3}))s.looks[p][key]=integer(look[key],max);
  const c=raw.care?.[p]||{};s.care[p].step=integer(c.step,4);s.care[p].done=c.done===true;
  s.care[p].values=Array.from({length:8},(_,i)=>Number.isFinite(c.values?.[i])?clamp(c.values[i],0,1):0);
  s.ready[p]=raw.ready?.[p]===true;s.rings[p]=raw.rings?.[p]===true;
 }
 s.theme=integer(raw.theme,2);
 for(const k of ['auto','sound','motion'])if(typeof raw.settings?.[k]==='boolean')s.settings[k]=raw.settings[k];
 if(s.scene==='ceremony'&&!s.ready.every(Boolean))s.scene='dress';
 return s;
}
function indices(step){return step>=3?[0,1,2,3,4]:[0,1,2,3,4,5,6,7];}
function progress(s){const c=s.care[s.person], ids=indices(c.step);return ids.reduce((n,i)=>n+c.values[i],0)/ids.length;}
function advance(s){const c=s.care[s.person];if(c.step===4){c.done=true;s.scene='hair';}else c.step++;c.values.fill(0);}
function go(s,scene,person=s.person){if(!SCENES.includes(scene)||![0,1].includes(person))return false;if(scene==='ceremony'&&!s.ready.every(Boolean))return false;s.person=person;s.scene=scene;return true;}
function finishLook(s){s.ready[s.person]=true;if(s.ready.every(Boolean)){s.scene='ceremony';s.rings=[false,false];}else{s.person=1-s.person;s.scene='care';}}
function giveRing(s,p){if(s.scene!=='ceremony'||![0,1].includes(p)||s.rings[p])return false;s.rings[p]=true;return true;}
// Each hairstyle is anchored to a face opening, never to an overall image box.
function hairPlacement(person,index){
 const cx=person?[270,261,266,257,262,266]:[270,258,253,257,255,250];
 const line=person?[210,198,220,205,198,210]:[88,86,88,159,158,159];
 const scale=(person?[.47,.47,.44,.46,.46,.46]:[.96,.96,.96,.88,.86,.91])[index];
 return {x:505-cx[index]*scale,y:(person?76:88)-line[index]*scale,w:512*scale,h:512*scale};
}
function hairOffset(y,time,strength){const bend=clamp((y-220)/260,0,1);return Math.sin(time/160-y/85)*8*bend*bend*strength;}
const api={VERSION,HAIR_NAMES,COLORS,OUTFITS,CARE,SCENES,fresh,clean,indices,progress,advance,go,finishLook,giveRing,hairPlacement,hairOffset,clamp};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.LeticiModel=api;
})(typeof globalThis!=='undefined'?globalThis:this);
