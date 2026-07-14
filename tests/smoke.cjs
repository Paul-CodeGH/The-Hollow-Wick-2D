const fs = require('fs');
const vm = require('vm');

class ClassList {
  constructor(){ this.s = new Set(); }
  add(...x){ x.forEach(v=>this.s.add(v)); }
  remove(...x){ x.forEach(v=>this.s.delete(v)); }
  toggle(x,force){ if(force===undefined) force=!this.s.has(x); force?this.s.add(x):this.s.delete(x); return force; }
  contains(x){ return this.s.has(x); }
}
class Element {
  constructor(id=''){ this.id=id; this.classList=new ClassList(); this.style={}; this.children=[]; this.value='0.7'; this.checked=false; this.disabled=false; this.listeners={}; }
  addEventListener(type,fn){ this.listeners[type]=fn; }
  appendChild(x){ this.children.push(x); }
  requestFullscreen(){}
  set innerHTML(v){ this._html=v; this.children=[]; }
  get innerHTML(){ return this._html||''; }
  getBoundingClientRect(){ return {left:0,top:0,width:1280,height:720}; }
}
const gradient = {addColorStop(){}};
const context = new Proxy({createRadialGradient(){return gradient},createLinearGradient(){return gradient}}, {get(o,k){ return k in o?o[k]:(()=>{}); },set(o,k,v){o[k]=v;return true;}});
const ids = ['game','minimap','continue-btn','new-btn','how-btn','settings-btn','pause-screen','pause-settings-btn','resume-btn','abandon-btn','retry-btn','victory-retry-btn','reroll-btn','reroll-count','fullscreen-btn','volume','shake','reduced-flash','game-shell','hud','floor-label','coins','level','xp-fill','xp-label','hearts','weapon-primary','weapon-secondary','boss-wrap','boss-fill','boss-name','room-banner','toast','timer','choice-title','choice-subtitle','choice-cards','death-stats','victory-stats'];
const elements = new Map(ids.map(id=>[id,new Element(id)]));
elements.get('game').getContext=()=>context;
elements.get('minimap').getContext=()=>context;
const screenIds=['title-screen','how-screen','settings-screen','pause-screen','choice-screen','death-screen','victory-screen'];
screenIds.forEach(id=>{if(!elements.has(id))elements.set(id,new Element(id));elements.get(id).classList.add('screen')});
const globalListeners={}; let frame;
const storage=new Map();
const sandbox={
  console,Math,Date,JSON,Set,Map,Promise,performance:{now:()=>0},
  setTimeout:()=>0,clearTimeout(){},confirm:()=>true,
  localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  Image:class{},
  document:{
    getElementById:id=>elements.get(id)||new Element(id),
    querySelectorAll:q=>q==='.screen'?screenIds.map(id=>elements.get(id)):[],
    createElement:()=>new Element(),
    fullscreenElement:null,exitFullscreen(){}
  },
  addEventListener:(type,fn)=>{globalListeners[type]=fn},
  requestAnimationFrame:fn=>{frame=fn},
  window:{},
};
sandbox.window=sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('game.js','utf8'),sandbox,{filename:'game.js'});
elements.get('new-btn').onclick();
for(let i=1;i<=240;i++){const f=frame;frame=null;f(i*16.67)}
if(elements.get('hud').classList.contains('hidden'))throw new Error('HUD did not activate');
if(!elements.get('floor-label').textContent.includes('THE FORSAKEN NAVE'))throw new Error('Floor did not initialize');
if(!storage.has('hollow-wick-save-v1'))throw new Error('Autosave was not created');
const saved=JSON.parse(storage.get('hollow-wick-save-v1'));
if(saved.rooms.length!==17)throw new Error(`Expected 17 rooms on a floor, found ${saved.rooms.length}`);
globalListeners.keydown({code:'Space',preventDefault(){}});
for(let i=241;i<=300;i++){const f=frame;frame=null;f(i*16.67)}
globalListeners.keydown({code:'Escape',preventDefault(){}});
if(!elements.get('pause-screen').classList.contains('active'))throw new Error('Pause screen did not activate');
elements.get('resume-btn').onclick();
if(elements.get('pause-screen').classList.contains('active'))throw new Error('Pause screen did not close');
console.log('Smoke test passed: boot, 17-room floor, render loop, input, pause/resume, and autosave.');
