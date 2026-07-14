/* The Hollow Wick — dependency-free HTML5 Canvas roguelite */
(() => {
  'use strict';

  const W = 1280, H = 720, TAU = Math.PI * 2;
  const ROOM = { x: 105, y: 82, w: 1070, h: 568 };
  const SAVE_KEY = 'hollow-wick-save-v1';
  const SETTINGS_KEY = 'hollow-wick-settings-v1';
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const mm = document.getElementById('minimap').getContext('2d');
  ctx.imageSmoothingEnabled = true;

  const $ = id => document.getElementById(id);
  const screens = [...document.querySelectorAll('.screen')];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const fmtTime = t => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const roman = ['I','II','III','IV','V'];

  class RNG {
    constructor(seed) { this.s = (seed >>> 0) || 0x9e3779b9; }
    next() { let x = this.s; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.s = x >>> 0; return this.s / 4294967296; }
    float(a, b) { return a + this.next() * (b - a); }
    int(a, b) { return Math.floor(this.float(a, b + 1)); }
    pick(a) { return a[Math.floor(this.next() * a.length)]; }
    shuffle(a) { for (let i=a.length-1;i>0;i--) { const j=this.int(0,i); [a[i],a[j]]=[a[j],a[i]]; } return a; }
  }
  function hashSeed(seed, floor) { let h = (seed ^ (floor * 0x85ebca6b)) >>> 0; h = Math.imul(h ^ h >>> 16, 0x7feb352d); return (h ^ h >>> 15) >>> 0; }

  const THEMES = [
    { name:'THE FORSAKEN NAVE', floor:'#211a21', floor2:'#2d2228', wall:'#493740', trim:'#8d6659', glow:'#d29c55', fog:'#3b2531' },
    { name:'THE OSSUARY GARDEN', floor:'#18231f', floor2:'#23312a', wall:'#344a40', trim:'#6f8164', glow:'#aebd65', fog:'#1d3930' },
    { name:'THE DROWNED ARCHIVE', floor:'#17232b', floor2:'#20333b', wall:'#304b55', trim:'#648291', glow:'#78b7bd', fog:'#1d3544' },
    { name:'THE EMBER CHOIR', floor:'#2b1919', floor2:'#3b2220', wall:'#573632', trim:'#a2624b', glow:'#ee9852', fog:'#4a2021' },
    { name:'THE HOLLOW HEART', floor:'#211827', floor2:'#332039', wall:'#50344f', trim:'#936082', glow:'#e18599', fog:'#442044' }
  ];

  const WEAPONS = {
    cinder:{name:'Cinder Pistol', icon:'✦', damage:15, rate:.28, speed:640, spread:.03, count:1, life:1.1, color:'#ffbd68', size:5, desc:'A faithful ember. Accurate and steady.'},
    censer:{name:'Scatter Censer', icon:'✺', damage:8, rate:.7, speed:520, spread:.22, count:6, life:.72, color:'#f2a56d', size:4, desc:'Six hot coals in a wide fan.'},
    needle:{name:'Reliquary Repeater', icon:'╂', damage:7, rate:.105, speed:760, spread:.065, count:1, life:1, color:'#f6d28b', size:3, desc:'A quick hymn of gilded needles.'},
    lantern:{name:'Lantern Beam', icon:'☼', damage:5.5, rate:.075, speed:900, spread:.015, count:1, life:.55, color:'#fff0a8', size:7, pierce:2, desc:'A narrow ray that passes through foes.'},
    mortar:{name:'Ash Mortar', icon:'●', damage:42, rate:1.05, speed:340, spread:.04, count:1, life:1.35, color:'#d66b54', size:10, blast:92, desc:'Slow cinders bloom into violent ash.'},
    halo:{name:'Thorn Halo', icon:'✣', damage:12, rate:.38, speed:500, spread:.09, count:3, life:1.15, color:'#c889d6', size:5, spiral:true, desc:'Three crooked thorns curl toward prey.'}
  };

  const UPGRADES = [
    {id:'damage',name:'Black Tallow',icon:'◆',tag:'PASSIVE · DAMAGE',desc:'+18% weapon damage.',rarity:'COMMON',max:6,apply:p=>p.damageMul*=1.18},
    {id:'fireRate',name:'Quickened Prayer',icon:'❖',tag:'PASSIVE · HASTE',desc:'+15% firing speed.',rarity:'COMMON',max:6,apply:p=>p.rateMul*=.85},
    {id:'health',name:'Red Communion',icon:'♥',tag:'PASSIVE · VITALITY',desc:'+2 maximum health and heal 2.',rarity:'COMMON',max:5,apply:p=>{p.maxHp+=2;p.hp=Math.min(p.maxHp,p.hp+2)}},
    {id:'speed',name:'Pilgrim Spurs',icon:'➶',tag:'PASSIVE · MOTION',desc:'+9% movement speed.',rarity:'COMMON',max:4,apply:p=>p.speed*=1.09},
    {id:'bullets',name:'Forked Wick',icon:'⋔',tag:'PASSIVE · PROJECTILE',desc:'Fire one extra projectile with modest spread.',rarity:'RARE',max:2,apply:p=>p.extraShots++},
    {id:'pierce',name:'Widow Needle',icon:'⇥',tag:'PASSIVE · PROJECTILE',desc:'Projectiles pierce one additional foe.',rarity:'RARE',max:3,apply:p=>p.pierce++},
    {id:'burn',name:'Saint Ember',icon:'♨',tag:'PASSIVE · ELEMENT',desc:'Hits ignite enemies for lingering damage.',rarity:'RARE',max:3,apply:p=>p.burn+=.35},
    {id:'crit',name:'Mercyless Eye',icon:'◉',tag:'PASSIVE · PRECISION',desc:'+10% critical chance.',rarity:'RARE',max:4,apply:p=>p.crit+=.1},
    {id:'magnet',name:'Ashen Magnet',icon:'∪',tag:'PASSIVE · UTILITY',desc:'Greatly increase pickup reach.',rarity:'COMMON',max:3,apply:p=>p.magnet+=70},
    {id:'armor',name:'Waxen Skin',icon:'⬟',tag:'PASSIVE · GUARD',desc:'Reduce incoming damage by 12%.',rarity:'RARE',max:4,apply:p=>p.armor=1-(1-p.armor)*.88},
    {id:'dash',name:'Wind Votive',icon:'≋',tag:'PASSIVE · DODGE',desc:'Dodge recovers 20% faster.',rarity:'COMMON',max:4,apply:p=>p.dashRate*=.8},
    {id:'healKill',name:'Sanguine Psalm',icon:'†',tag:'PASSIVE · SUSTAIN',desc:'Small chance to heal after a kill.',rarity:'EPIC',max:2,apply:p=>p.healKill+=.035},
    {id:'blast',name:'Bell of Ruin',icon:'◌',tag:'PASSIVE · IMPACT',desc:'Every eighth hit creates a damaging pulse.',rarity:'EPIC',max:1,apply:p=>p.blastEvery=8},
    {id:'orbit',name:'Little Vesper',icon:'☽',tag:'FAMILIAR · GUARD',desc:'A small flame orbits you and harms foes.',rarity:'EPIC',max:2,apply:p=>p.orbits++},
    {id:'xp',name:'Scholar’s Ash',icon:'✧',tag:'PASSIVE · GROWTH',desc:'+25% experience gained.',rarity:'COMMON',max:3,apply:p=>p.xpMul*=1.25},
    {id:'coin',name:'Gilded Soot',icon:'●',tag:'PASSIVE · FORTUNE',desc:'Enemies drop more coins.',rarity:'COMMON',max:3,apply:p=>p.coinLuck+=.2},
    {id:'projectile',name:'Long Vigil',icon:'➵',tag:'PASSIVE · RANGE',desc:'+20% projectile speed and range.',rarity:'COMMON',max:4,apply:p=>{p.projectileSpeed*=1.2;p.projectileLife*=1.12}},
    {id:'knockback',name:'Iron Litany',icon:'»',tag:'PASSIVE · FORCE',desc:'Shots push enemies farther away.',rarity:'COMMON',max:3,apply:p=>p.knockback+=45},
    {id:'regen',name:'Quiet Incense',icon:'♧',tag:'PASSIVE · SUSTAIN',desc:'Heal 1 after every six cleared rooms.',rarity:'RARE',max:2,apply:p=>p.regen++},
    {id:'thorns',name:'Crown of Pins',icon:'✹',tag:'PASSIVE · RETORT',desc:'Contact damage harms the attacker.',rarity:'RARE',max:2,apply:p=>p.thorns+=18},
    {id:'censer',weapon:'censer',name:'Scatter Censer',icon:'✺',tag:'WEAPON · SCATTER',desc:WEAPONS.censer.desc,rarity:'RARE'},
    {id:'needle',weapon:'needle',name:'Reliquary Repeater',icon:'╂',tag:'WEAPON · RAPID',desc:WEAPONS.needle.desc,rarity:'RARE'},
    {id:'lantern',weapon:'lantern',name:'Lantern Beam',icon:'☼',tag:'WEAPON · BEAM',desc:WEAPONS.lantern.desc,rarity:'EPIC'},
    {id:'mortar',weapon:'mortar',name:'Ash Mortar',icon:'●',tag:'WEAPON · BLAST',desc:WEAPONS.mortar.desc,rarity:'EPIC'},
    {id:'halo',weapon:'halo',name:'Thorn Halo',icon:'✣',tag:'WEAPON · ARCANE',desc:WEAPONS.halo.desc,rarity:'EPIC'}
  ];

  const ENEMIES = [
    {name:'Wax Mite',family:'chase',hp:28,speed:95,size:18,damage:1,color:'#b87458',xp:6},
    {name:'Blind Thurifer',family:'shoot',hp:38,speed:52,size:22,damage:1,color:'#9f7280',xp:8},
    {name:'Bone Hound',family:'charge',hp:52,speed:74,size:23,damage:1,color:'#d0b590',xp:9},
    {name:'Mourning Fly',family:'orbit',hp:32,speed:90,size:17,damage:1,color:'#86976c',xp:7},
    {name:'Grave Bloom',family:'burst',hp:65,speed:18,size:27,damage:1,color:'#76976f',xp:11},
    {name:'Ink Wretch',family:'shoot',hp:58,speed:58,size:23,damage:1,color:'#678d99',xp:11},
    {name:'Drowned Scribe',family:'summon',hp:82,speed:42,size:28,damage:1,color:'#699eb1',xp:15},
    {name:'Choir Leech',family:'chase',hp:72,speed:120,size:20,damage:1,color:'#ad604f',xp:12},
    {name:'Censer Knight',family:'charge',hp:110,speed:62,size:30,damage:2,color:'#b07152',xp:18},
    {name:'Ash Cantor',family:'burst',hp:88,speed:35,size:26,damage:1,color:'#d37c54',xp:16},
    {name:'Veil Spider',family:'orbit',hp:92,speed:108,size:23,damage:1,color:'#9b5c91',xp:16},
    {name:'Hollow Deacon',family:'shoot',hp:125,speed:48,size:31,damage:2,color:'#a2698f',xp:21},
    {name:'Wick Eater',family:'chase',hp:150,speed:88,size:34,damage:2,color:'#ca6d78',xp:24},
    {name:'Reliquary Maw',family:'summon',hp:180,speed:30,size:38,damage:2,color:'#8d5577',xp:30},
    {name:'Final Penitent',family:'charge',hp:220,speed:70,size:40,damage:2,color:'#d08b91',xp:35}
  ];

  const BOSSES = [
    {name:'THE BELL WIDOW',color:'#b88b6a',hp:850,size:70},
    {name:'THE GARDENER OF TEETH',color:'#89a166',hp:1150,size:78},
    {name:'THE DROWNED ABBOT',color:'#6aa7b6',hp:1450,size:82},
    {name:'THE CINDER CHOIR',color:'#d66d48',hp:1850,size:86},
    {name:'THE HOLLOW SAINT',color:'#cf769c',hp:2400,size:92}
  ];

  const assets = {};
  [['hero','assets/hero-sheet.png'],['enemies','assets/enemy-sheet.png'],['bosses','assets/boss-sheet.png'],['props','assets/prop-sheet.png']].forEach(([k,src])=>{
    const im = new Image(); im.src=src; im.onload=()=>assets[k]=im;
  });

  const settings = Object.assign({volume:.7,shake:.8,reducedFlash:false}, JSON.parse(localStorage.getItem(SETTINGS_KEY)||'{}'));
  class AudioEngine {
    constructor(){ this.ctx=null; this.master=null; this.music=null; this.beat=0; }
    init(){ if(this.ctx){this.ctx.resume();return} const A=window.AudioContext||window.webkitAudioContext; if(!A)return; this.ctx=new A(); this.master=this.ctx.createGain();this.master.gain.value=settings.volume*.35;this.master.connect(this.ctx.destination); }
    tone(freq=220,dur=.08,type='sine',vol=.08,slide=0){ if(!this.ctx||!settings.volume)return; const t=this.ctx.currentTime,o=this.ctx.createOscillator(),g=this.ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(20,freq+slide),t+dur);g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g);g.connect(this.master);o.start(t);o.stop(t+dur); }
    noise(dur=.08,vol=.05){if(!this.ctx||!settings.volume)return;const len=this.ctx.sampleRate*dur,b=this.ctx.createBuffer(1,len,this.ctx.sampleRate),d=b.getChannelData(0);for(let i=0;i<len;i++)d[i]=Math.random()*2-1;const s=this.ctx.createBufferSource(),g=this.ctx.createGain();s.buffer=b;g.gain.setValueAtTime(vol,this.ctx.currentTime);g.gain.exponentialRampToValueAtTime(.0001,this.ctx.currentTime+dur);s.connect(g);g.connect(this.master);s.start();}
    shoot(w){this.tone(w==='mortar'?90:w==='needle'?420:240,w==='mortar'?.18:.05,w==='mortar'?'sawtooth':'triangle',.07,w==='mortar'?-45:100)}
    hit(){this.noise(.05,.05)} hurt(){this.tone(125,.2,'sawtooth',.12,-60)}
    pickup(){this.tone(520,.06,'sine',.08,180)} level(){[0,90,180].forEach((x,i)=>setTimeout(()=>this.tone(350+x,.25,'triangle',.09,120),i*85))}
    door(){this.tone(70,.4,'sawtooth',.08,-25)} boss(){this.tone(55,.7,'sawtooth',.12,25)}
  }
  const audio = new AudioEngine();

  const input = {keys:new Set(),mouse:{x:W/2,y:H/2,down:false}};
  addEventListener('keydown',e=>{input.keys.add(e.code);if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault(); handleKey(e.code)});
  addEventListener('keyup',e=>input.keys.delete(e.code));
  canvas.addEventListener('mousemove',e=>{const r=canvas.getBoundingClientRect();input.mouse.x=(e.clientX-r.left)/r.width*W;input.mouse.y=(e.clientY-r.top)/r.height*H});
  canvas.addEventListener('mousedown',e=>{if(e.button===0){input.mouse.down=true;audio.init()}});
  addEventListener('mouseup',e=>{if(e.button===0)input.mouse.down=false});
  canvas.addEventListener('wheel',e=>{if(game?.mode==='playing'){switchWeapon();e.preventDefault()}},{passive:false});
  addEventListener('blur',()=>{input.keys.clear();input.mouse.down=false;if(game?.mode==='playing')pause()});

  let game = null;
  function newPlayer(){return {x:W/2,y:H/2,r:18,hp:8,maxHp:8,speed:225,damageMul:1,rateMul:1,projectileSpeed:1,projectileLife:1,extraShots:0,pierce:0,burn:0,crit:.05,magnet:90,armor:0,dashRate:1,healKill:0,blastEvery:0,orbits:0,xpMul:1,coinLuck:0,knockback:40,regen:0,thorns:0,level:1,xp:0,xpNeed:25,coins:0,weapons:['cinder'],activeWeapon:0,upgrades:{},fireCd:0,dashCd:0,dashTime:0,invuln:0,angle:0,anim:0,hitCount:0,roomsCleared:0,rerolls:1};}

  function createGame(seed=Date.now()>>>0){return {seed,rng:new RNG(seed),floor:0,rooms:[],roomId:'0,0',player:newPlayer(),bullets:[],enemyBullets:[],enemies:[],pickups:[],particles:[],texts:[],obstacles:[],time:0,kills:0,mode:'playing',shake:0,flash:0,banner:0,roomStart:0,transition:0,choice:null,pendingChoices:0,shopOffers:[]};}

  function generateFloor(floor,seed){
    const r=new RNG(hashSeed(seed,floor)), rooms=[], used=new Set(['0,0']);
    let path=null;
    const pathLength=12;
    for(let attempt=0;attempt<80&&!path;attempt++){
      const arr=[{x:0,y:0}], seen=new Set(['0,0']);let x=0,y=0;
      for(let i=1;i<pathLength;i++){
        const dirs=r.shuffle([[1,0],[-1,0],[0,1],[0,-1]]),valid=dirs.filter(d=>{const nx=x+d[0],ny=y+d[1],key=`${nx},${ny}`;if(seen.has(key)||Math.abs(nx)>=6||Math.abs(ny)>=6)return false;let neighbors=0;for(const q of [[1,0],[-1,0],[0,1],[0,-1]])if(seen.has(`${nx+q[0]},${ny+q[1]}`))neighbors++;return neighbors===1});
        if(!valid.length)break;const d=valid[0];x+=d[0];y+=d[1];seen.add(`${x},${y}`);arr.push({x,y});
      }
      if(arr.length===pathLength)path=arr;
    }
    if(!path)path=[{x:0,y:0},{x:1,y:0},{x:2,y:0},{x:3,y:0},{x:4,y:0},{x:5,y:0},{x:5,y:1},{x:5,y:2},{x:4,y:2},{x:3,y:2},{x:2,y:2},{x:1,y:2}];
    path.forEach((p,i)=>{used.add(`${p.x},${p.y}`);rooms.push({id:`${p.x},${p.y}`,x:p.x,y:p.y,type:i===0?'start':i===path.length-1?'boss':'combat',cleared:i===0,visited:false,path:i})});
    const branchTypes=['treasure','shop','elite','healing','secret'];
    branchTypes.forEach(type=>{
      let placed=false;
      for(let tries=0;tries<80&&!placed;tries++){
        const base=r.pick(path.slice(1,-2)),d=r.pick([[1,0],[-1,0],[0,1],[0,-1]]),x=base.x+d[0],y=base.y+d[1],key=`${x},${y}`;let neighbors=0;for(const q of [[1,0],[-1,0],[0,1],[0,-1]])if(used.has(`${x+q[0]},${y+q[1]}`))neighbors++;
        if(!used.has(key)&&Math.abs(x)<7&&Math.abs(y)<7&&neighbors===1){used.add(key);rooms.push({id:key,x,y,type,cleared:false,visited:false,path:99});placed=true}
      }
    });
    const map=new Map(rooms.map(o=>[o.id,o])); rooms.forEach(o=>{o.doors={};for(const [key,dx,dy] of [['e',1,0],['w',-1,0],['s',0,1],['n',0,-1]])if(map.has(`${o.x+dx},${o.y+dy}`))o.doors[key]=`${o.x+dx},${o.y+dy}`});
    return rooms;
  }

  function startNew(){
    localStorage.removeItem(SAVE_KEY); game=createGame(); game.rooms=generateFloor(0,game.seed); game.roomId='0,0'; enterRoom(game.roomId,true); showGame(); toast('THE LAST FLAME STIRS'); saveGame();
  }
  function serialize(){return {v:1,seed:game.seed,floor:game.floor,roomId:game.roomId,time:game.time,kills:game.kills,rng:game.rng.s,player:game.player,rooms:game.rooms.map(r=>({id:r.id,cleared:r.cleared,visited:r.visited,claimed:!!r.claimed,shopOffers:r.shopOffers||null,shopBought:r.shopBought||null}))};}
  function saveGame(){if(!game||!['playing','paused','choice'].includes(game.mode))return;try{localStorage.setItem(SAVE_KEY,JSON.stringify(serialize()));updateContinue()}catch(e){console.warn('Autosave failed',e)}}
  function continueGame(){
    try{const s=JSON.parse(localStorage.getItem(SAVE_KEY));if(!s||s.v!==1)throw Error('bad save');game=createGame(s.seed);game.floor=s.floor;game.rooms=generateFloor(s.floor,s.seed);const states=new Map(s.rooms.map(x=>[x.id,x]));game.rooms.forEach(r=>Object.assign(r,states.get(r.id)||{}));game.roomId=s.roomId;game.time=s.time;game.kills=s.kills;game.rng.s=s.rng;game.player=Object.assign(newPlayer(),s.player);enterRoom(game.roomId,true);showGame();}catch(e){localStorage.removeItem(SAVE_KEY);startNew()}
  }
  function updateContinue(){ $('continue-btn').classList.toggle('hidden',!localStorage.getItem(SAVE_KEY)); }

  function currentRoom(){return game.rooms.find(r=>r.id===game.roomId)}
  function enterRoom(id,restore=false){
    game.roomId=id; const room=currentRoom();room.visited=true;game.enemies=[];game.bullets=[];game.enemyBullets=[];game.pickups=[];game.obstacles=makeObstacles(room);game.shopOffers=[];game.roomStart=game.time;game.banner=2.3;
    game.player.x=W/2;game.player.y=H/2;
    if(!room.cleared){
      if(room.type==='combat'||room.type==='elite')spawnEncounter(room.type==='elite');
      if(room.type==='boss')spawnBoss();
      if(room.type==='treasure'){room.cleared=true;if(!room.claimed)spawnInteractable('treasure',W/2,H/2);}
      if(room.type==='shop'){room.cleared=true;spawnShop();}
      if(room.type==='healing'){room.cleared=true;if(!room.claimed)spawnInteractable('fountain',W/2,H/2);}
      if(room.type==='secret'){room.cleared=true;if(!room.claimed)spawnInteractable('secret',W/2,H/2);}
    }
    if(restore&&room.cleared){if(room.type==='shop')spawnShop();if(room.type==='treasure'&&!room.claimed)spawnInteractable('treasure',W/2,H/2);if(room.type==='healing'&&!room.claimed)spawnInteractable('fountain',W/2,H/2);if(room.type==='secret'&&!room.claimed)spawnInteractable('secret',W/2,H/2);if(room.type==='boss')spawnInteractable('portal',W/2,H/2+30)}
    audio.door(); updateHUD();
  }

  function makeObstacles(room){
    const r=new RNG(hashSeed(game.seed+room.x*191+room.y*313,game.floor+17)),out=[];
    if(room.type==='boss'||room.type==='start')return out;
    const layouts=[
      [[390,250,90,60],[800,410,90,60]],[[W/2-55,H/2-55,110,110]],[[320,210,70,170],[890,340,70,170]],
      [[430,190,75,75],[775,190,75,75],[430,455,75,75],[775,455,75,75]],[[300,330,170,55],[810,330,170,55]],
      [[570,180,140,55],[570,485,140,55]],[[320,220,75,75],[885,220,75,75],[602,445,75,75]],[[480,270,320,45],[480,405,320,45]],
      [[260,260,65,200],[955,260,65,200]],[[420,230,65,65],[795,230,65,65],[420,430,65,65],[795,430,65,65]],
      [[530,280,220,160]],[[290,190,80,80],[910,190,80,80],[290,465,80,80],[910,465,80,80]]
    ];
    return r.pick(layouts).map(a=>({x:a[0],y:a[1],w:a[2],h:a[3]}));
  }

  function enemyIndexForFloor(){const start=game.floor*3,end=Math.min(ENEMIES.length,start+5);return game.rng.int(start,end-1)}
  function spawnEncounter(elite=false){
    const count=4+game.floor*2+game.rng.int(0,3)+(elite?2:0);
    for(let i=0;i<count;i++){
      const idx=enemyIndexForFloor(),def=ENEMIES[idx],pos=findSpawn(); spawnEnemy(idx,pos.x,pos.y,elite&&i<2);
    }
  }
  function findSpawn(){for(let n=0;n<30;n++){const p={x:game.rng.float(ROOM.x+60,ROOM.x+ROOM.w-60),y:game.rng.float(ROOM.y+60,ROOM.y+ROOM.h-60)};if(dist(p,game.player)>260&&!game.obstacles.some(o=>circleRect(p.x,p.y,35,o)))return p}return{x:250,y:180}}
  function spawnEnemy(idx,x,y,elite=false){const d=ENEMIES[idx];game.enemies.push({idx,x,y,r:d.size,hp:d.hp*(1+game.floor*.22)*(elite?1.8:1),maxHp:d.hp*(1+game.floor*.22)*(elite?1.8:1),speed:d.speed,damage:d.damage+(elite?1:0),family:d.family,color:elite?'#e6b766':d.color,xp:d.xp*(elite?2:1),elite,vx:0,vy:0,t:game.rng.float(0,4),cd:game.rng.float(.3,1.2),state:'idle',stateT:0,burn:0,dead:false,hit:0});}
  function spawnBoss(){const d=BOSSES[game.floor];game.enemies.push({boss:true,idx:game.floor,x:W/2,y:240,r:d.size,hp:d.hp,maxHp:d.hp,speed:45+game.floor*4,damage:2+(game.floor>2?1:0),family:'boss',color:d.color,xp:150+game.floor*45,vx:0,vy:0,t:0,cd:1.4,state:'idle',stateT:0,burn:0,dead:false,hit:0,phase:1});audio.boss();$('boss-wrap').classList.remove('hidden');$('boss-name').textContent=d.name;}
  function spawnInteractable(kind,x,y,extra={}){game.pickups.push(Object.assign({kind,x,y,r:24,t:0,interact:true},extra))}
  function spawnShop(){const room=currentRoom();const pool=room.shopOffers?room.shopOffers.map(id=>UPGRADES.find(u=>u.id===id)).filter(Boolean):drawChoices(3,true);room.shopOffers=pool.map(u=>u.id);room.shopBought=room.shopBought||[];game.shopOffers=pool;pool.forEach((u,i)=>{if(!room.shopBought.includes(u.id))spawnInteractable('shop',W/2+(i-1)*210,H/2,{upgrade:u,price:18+game.floor*7+(u.rarity==='EPIC'?12:u.rarity==='RARE'?5:0)})});}

  function circleRect(x,y,r,o){const cx=clamp(x,o.x,o.x+o.w),cy=clamp(y,o.y,o.y+o.h);return (x-cx)**2+(y-cy)**2<r*r}
  function moveCircle(e,dx,dy){
    e.x+=dx; if(e.x-e.r<ROOM.x)e.x=ROOM.x+e.r;if(e.x+e.r>ROOM.x+ROOM.w)e.x=ROOM.x+ROOM.w-e.r;for(const o of game.obstacles)if(circleRect(e.x,e.y,e.r,o)){e.x-=dx;break}
    e.y+=dy; if(e.y-e.r<ROOM.y)e.y=ROOM.y+e.r;if(e.y+e.r>ROOM.y+ROOM.h)e.y=ROOM.y+ROOM.h-e.r;for(const o of game.obstacles)if(circleRect(e.x,e.y,e.r,o)){e.y-=dy;break}
  }

  function update(dt){
    if(!game||game.mode!=='playing')return;
    game.time+=dt;game.banner=Math.max(0,game.banner-dt);game.flash=Math.max(0,game.flash-dt*3);game.shake=Math.max(0,game.shake-dt*24);
    const p=game.player;p.fireCd-=dt;p.dashCd-=dt;p.invuln-=dt;p.anim+=dt*8;
    let dx=(input.keys.has('KeyD')?1:0)-(input.keys.has('KeyA')?1:0),dy=(input.keys.has('KeyS')?1:0)-(input.keys.has('KeyW')?1:0);const l=Math.hypot(dx,dy)||1;dx/=l;dy/=l;
    p.angle=Math.atan2(input.mouse.y-p.y,input.mouse.x-p.x);
    if(p.dashTime>0){p.dashTime-=dt;moveCircle(p,p.dashVx*dt,p.dashVy*dt);emit(p.x,p.y,'#e9b768',1,1)}else moveCircle(p,dx*p.speed*dt,dy*p.speed*dt);
    if(input.mouse.down)firePlayer();
    updateBullets(dt); updateEnemies(dt); updatePickups(dt); updateParticles(dt); updateOrbits(dt); checkDoors();
    if(!currentRoom().cleared&&!game.enemies.some(e=>!e.dead)){clearRoom()}
    $('timer').textContent=fmtTime(game.time); updateHUD(false);
  }

  function dodge(){const p=game.player;if(p.dashCd>0||p.dashTime>0)return;let dx=(input.keys.has('KeyD')?1:0)-(input.keys.has('KeyA')?1:0),dy=(input.keys.has('KeyS')?1:0)-(input.keys.has('KeyW')?1:0);if(!dx&&!dy){dx=Math.cos(p.angle);dy=Math.sin(p.angle)}const l=Math.hypot(dx,dy);p.dashVx=dx/l*610;p.dashVy=dy/l*610;p.dashTime=.18;p.invuln=.3;p.dashCd=1.35*p.dashRate;audio.tone(180,.1,'triangle',.06,100);}
  function firePlayer(){const p=game.player,w=WEAPONS[p.weapons[p.activeWeapon]];if(p.fireCd>0)return;p.fireCd=w.rate*p.rateMul;const n=w.count+p.extraShots;for(let i=0;i<n;i++){const offset=(i-(n-1)/2)*(w.spread||0)+game.rng.float(-w.spread,w.spread)*.25;const a=p.angle+offset,crit=game.rng.next()<p.crit;game.bullets.push({x:p.x+Math.cos(a)*25,y:p.y+Math.sin(a)*25,vx:Math.cos(a)*w.speed*p.projectileSpeed,vy:Math.sin(a)*w.speed*p.projectileSpeed,r:w.size,life:w.life*p.projectileLife,damage:w.damage*p.damageMul*(crit?2:1),color:crit?'#fff3c0':w.color,pierce:(w.pierce||0)+p.pierce,blast:w.blast||0,burn:p.burn,knock:p.knockback,spiral:w.spiral,t:0,angle:a});}audio.shoot(p.weapons[p.activeWeapon]);game.shake+=w.blast?4:1;}
  function switchWeapon(){const p=game.player;if(p.weapons.length<2)return;p.activeWeapon=(p.activeWeapon+1)%p.weapons.length;updateHUD();audio.tone(240,.08,'triangle',.05,90)}

  function updateBullets(dt){
    for(const b of game.bullets){b.t+=dt;if(b.spiral){const a=Math.atan2(b.vy,b.vx)+Math.sin(b.t*12)*.014;const s=Math.hypot(b.vx,b.vy);b.vx=Math.cos(a)*s;b.vy=Math.sin(a)*s}b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;emit(b.x,b.y,b.color,.15,.45);if(b.x<ROOM.x||b.x>ROOM.x+ROOM.w||b.y<ROOM.y||b.y>ROOM.y+ROOM.h||game.obstacles.some(o=>circleRect(b.x,b.y,b.r,o))){if(b.blast)explode(b.x,b.y,b.blast,b.damage*.65);b.life=0;continue}for(const e of game.enemies){if(e.dead||b.hitIds?.has(e))continue;if(Math.hypot(e.x-b.x,e.y-b.y)<e.r+b.r){damageEnemy(e,b.damage,b);if(!b.hitIds)b.hitIds=new Set();b.hitIds.add(e);if(b.pierce--<=0){if(b.blast)explode(b.x,b.y,b.blast,b.damage*.65);b.life=0;break}}}}
    game.bullets=game.bullets.filter(b=>b.life>0);
    for(const b of game.enemyBullets){b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;if(Math.hypot(game.player.x-b.x,game.player.y-b.y)<game.player.r+b.r){hurtPlayer(b.damage||1,b.x,b.y);b.life=0}if(b.x<ROOM.x||b.x>ROOM.x+ROOM.w||b.y<ROOM.y||b.y>ROOM.y+ROOM.h||game.obstacles.some(o=>circleRect(b.x,b.y,b.r,o)))b.life=0}
    game.enemyBullets=game.enemyBullets.filter(b=>b.life>0);
  }
  function explode(x,y,r,damage){game.shake+=8;game.flash=settings.reducedFlash?.08:.2;audio.noise(.18,.12);for(let i=0;i<28;i++)emit(x,y,'#ef7957',1.4,1.5);for(const e of game.enemies)if(!e.dead&&Math.hypot(e.x-x,e.y-y)<r+e.r)damageEnemy(e,damage,{x,y,knock:120,burn:.3});}
  function shootEnemy(e,count=1,speed=210,spread=TAU){const base=Math.atan2(game.player.y-e.y,game.player.x-e.x);for(let i=0;i<count;i++){const a=count===1?base:spread===TAU?i/count*TAU:base+(i-(count-1)/2)*spread;game.enemyBullets.push({x:e.x,y:e.y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,r:e.boss?8:6,life:5,color:e.color,damage:e.damage})}audio.tone(100,.08,'square',.025,30)}

  function updateEnemies(dt){
    const p=game.player;
    for(const e of game.enemies){if(e.dead)continue;e.t+=dt;e.cd-=dt;e.hit=Math.max(0,e.hit-dt*5);if(e.burn>0){e.burn-=dt;e.burnTick=(e.burnTick||0)-dt;if(e.burnTick<=0){e.burnTick=.35;damageEnemy(e,3*p.damageMul,null,true)}}
      const a=Math.atan2(p.y-e.y,p.x-e.x),d=Math.hypot(p.x-e.x,p.y-e.y);let vx=0,vy=0;
      if(e.boss){updateBoss(e,dt,a,d);continue}
      if(e.family==='chase'){vx=Math.cos(a)*e.speed;vy=Math.sin(a)*e.speed}
      else if(e.family==='shoot'){if(d>310){vx=Math.cos(a)*e.speed;vy=Math.sin(a)*e.speed}else if(d<220){vx=-Math.cos(a)*e.speed;vy=-Math.sin(a)*e.speed}if(e.cd<=0){shootEnemy(e,1,240+game.floor*15);e.cd=1.45-game.floor*.06}}
      else if(e.family==='charge'){if(e.state==='charge'){vx=e.vx;vy=e.vy;e.stateT-=dt;if(e.stateT<=0){e.state='idle';e.cd=1.4}}else if(e.cd<=0&&d<520){e.state='charge';e.stateT=.55;e.vx=Math.cos(a)*e.speed*4.3;e.vy=Math.sin(a)*e.speed*4.3;telegraph(e)}else{vx=Math.cos(a)*e.speed*.6;vy=Math.sin(a)*e.speed*.6}}
      else if(e.family==='orbit'){const side=Math.sin(e.t*.7)>0?1:-1;vx=Math.cos(a)*e.speed*.55+Math.cos(a+Math.PI/2)*e.speed*side;vy=Math.sin(a)*e.speed*.55+Math.sin(a+Math.PI/2)*e.speed*side;if(e.cd<=0){shootEnemy(e,3,190,.25);e.cd=1.8}}
      else if(e.family==='burst'){if(d>380){vx=Math.cos(a)*e.speed;vy=Math.sin(a)*e.speed}if(e.cd<=0){shootEnemy(e,8,175);e.cd=2.25}}
      else if(e.family==='summon'){if(d>360){vx=Math.cos(a)*e.speed;vy=Math.sin(a)*e.speed}if(e.cd<=0){if(game.enemies.filter(x=>!x.dead).length<12){const pos={x:e.x+game.rng.float(-55,55),y:e.y+game.rng.float(-55,55)};spawnEnemy(Math.max(0,e.idx-2),pos.x,pos.y,false)}else shootEnemy(e,4,190);e.cd=2.8}}
      moveCircle(e,vx*dt,vy*dt);if(d<e.r+p.r)hurtPlayer(e.damage,e.x,e.y,e);
    }
    game.enemies=game.enemies.filter(e=>!e.dead||e.deathT>0);
  }
  function updateBoss(e,dt,a,d){
    const hp=e.hp/e.maxHp;e.phase=hp<.34?3:hp<.68?2:1;e.stateT-=dt;
    if(e.state==='charge'&&e.stateT>0){moveCircle(e,e.vx*dt,e.vy*dt)}else{e.state='idle';const orbit=a+Math.PI/2;moveCircle(e,(Math.cos(a)*e.speed*.35+Math.cos(orbit)*e.speed*.55)*dt,(Math.sin(a)*e.speed*.35+Math.sin(orbit)*e.speed*.55)*dt)}
    if(e.cd<=0){const f=game.floor;if(f===0){shootEnemy(e,8+e.phase*2,185+e.phase*20);if(e.phase===3)bossCharge(e,a)}
      if(f===1){shootEnemy(e,5+e.phase*2,210,.18);for(let i=0;i<e.phase;i++){const q=findSpawn();spawnEnemy(3,q.x,q.y)}}
      if(f===2){shootEnemy(e,12,150+e.phase*25);setTimeout(()=>{if(game?.mode==='playing'&&!e.dead)shootEnemy(e,7,230,.16)},350)}
      if(f===3){shootEnemy(e,6+e.phase*2,230,.23);explode(e.x,e.y,80,0);if(e.phase>1)bossCharge(e,a)}
      if(f===4){shootEnemy(e,10+e.phase*3,195);if(e.phase>=2)shootEnemy(e,5,285,.12);if(e.phase===3)bossCharge(e,a)}
      e.cd=Math.max(.75,1.85-e.phase*.25);}
    if(d<e.r+game.player.r)hurtPlayer(e.damage,e.x,e.y,e);
  }
  function bossCharge(e,a){e.state='charge';e.stateT=.48;e.vx=Math.cos(a)*420;e.vy=Math.sin(a)*420;telegraph(e)}
  function telegraph(e){for(let i=0;i<14;i++)emit(e.x,e.y,'#ffd087',1,.8);audio.tone(70,.35,'sawtooth',.06,100)}

  function damageEnemy(e,amount,b,silent=false){if(e.dead)return;e.hp-=amount;e.hit=.22;if(b){const a=Math.atan2(e.y-b.y,e.x-b.x);e.x+=Math.cos(a)*(b.knock||20);e.y+=Math.sin(a)*(b.knock||20);if(b.burn)e.burn=Math.max(e.burn,b.burn*3);game.player.hitCount++;if(game.player.blastEvery&&game.player.hitCount%game.player.blastEvery===0)explode(e.x,e.y,70,12*game.player.damageMul)}if(!silent){audio.hit();floatText(e.x,e.y-Math.min(40,e.r),Math.round(amount),amount>25?'#ffe59a':'#ead7c0')}for(let i=0;i<3;i++)emit(e.x,e.y,e.color,.7,.7);if(e.hp<=0)killEnemy(e)}
  function killEnemy(e){e.dead=true;e.deathT=.35;game.kills++;const p=game.player;spawnDrop('xp',e.x,e.y,e.xp);if(game.rng.next()<.28+p.coinLuck)spawnDrop('coin',e.x+12,e.y,1);if(game.rng.next()<.045)spawnDrop('heart',e.x-12,e.y,1);if(game.rng.next()<p.healKill)p.hp=Math.min(p.maxHp,p.hp+1);for(let i=0;i<16;i++)emit(e.x,e.y,e.color,1,1.2);if(e.boss){$('boss-wrap').classList.add('hidden');for(let i=0;i<10;i++)spawnDrop(i<7?'coin':'xp',e.x+game.rng.float(-50,50),e.y+game.rng.float(-50,50),i<7?2:25);spawnInteractable('portal',W/2,H/2+30)}}
  function hurtPlayer(amount,x,y,source){const p=game.player;if(p.invuln>0||p.dashTime>0)return;const final=Math.max(.5,amount*(1-p.armor));p.hp-=final;p.invuln=.9;game.shake+=14;game.flash=settings.reducedFlash?.08:.35;audio.hurt();floatText(p.x,p.y-34,`-${Math.ceil(final)}`,'#ff7882');const a=Math.atan2(p.y-y,p.x-x);moveCircle(p,Math.cos(a)*32,Math.sin(a)*32);if(source&&p.thorns)damageEnemy(source,p.thorns,null);updateHUD();if(p.hp<=0)die()}

  function spawnDrop(kind,x,y,value){game.pickups.push({kind,x,y,r:kind==='xp'?6:9,value,t:0,vx:game.rng.float(-45,45),vy:game.rng.float(-45,45),interact:false})}
  function updatePickups(dt){const p=game.player;for(const q of game.pickups){q.t+=dt;if(q.used)continue;if(!q.interact){q.vx*=.92;q.vy*=.92;q.x+=q.vx*dt;q.y+=q.vy*dt;const d=dist(q,p);if(d<p.magnet){const a=Math.atan2(p.y-q.y,p.x-q.x),s=clamp((p.magnet-d)*9,80,650);q.x+=Math.cos(a)*s*dt;q.y+=Math.sin(a)*s*dt}if(d<p.r+q.r+5)collect(q)}}game.pickups=game.pickups.filter(q=>!q.used)}
  function collect(q){q.used=true;const p=game.player;if(q.kind==='xp')gainXP(q.value);if(q.kind==='coin')p.coins+=q.value;if(q.kind==='heart')p.hp=Math.min(p.maxHp,p.hp+2);audio.pickup();for(let i=0;i<7;i++)emit(q.x,q.y,q.kind==='heart'?'#d95265':'#e9b96e',.8,.8);updateHUD()}
  function interact(){if(!game||game.mode!=='playing')return;const q=game.pickups.find(x=>x.interact&&!x.used&&dist(x,game.player)<85);if(!q)return;if(q.kind==='treasure'){q.used=true;openChoice('TREASURE RELIQUARY','Choose what the old saints left behind.',true)}
    else if(q.kind==='fountain'){if(game.player.hp<game.player.maxHp){game.player.hp=Math.min(game.player.maxHp,game.player.hp+5);q.used=true;currentRoom().claimed=true;toast('THE WATER REMEMBERS WARMTH');audio.level();saveGame()}}
    else if(q.kind==='secret'){q.used=true;currentRoom().claimed=true;game.player.coins+=18;game.player.rerolls++;toast('+18 COINS · +1 REROLL');audio.level();saveGame()}
    else if(q.kind==='shop'){if(game.player.coins>=q.price){game.player.coins-=q.price;q.used=true;const room=currentRoom();room.shopBought=room.shopBought||[];room.shopBought.push(q.upgrade.id);applyUpgrade(q.upgrade);toast(`${q.upgrade.name.toUpperCase()} ACQUIRED`);saveGame()}else toast('NOT ENOUGH COIN')}
    else if(q.kind==='portal'){q.used=true;advanceFloor()}}
  function gainXP(n){const p=game.player;p.xp+=n*p.xpMul;let levels=0;while(p.xp>=p.xpNeed){p.xp-=p.xpNeed;p.level++;levels++;p.xpNeed=Math.round(25+p.level*13+p.level*p.level*1.4)}game.pendingChoices+=levels;if(levels&&game.mode==='playing')openLevelChoice()}

  function drawChoices(n,shop=false){let pool=UPGRADES.filter(u=>u.weapon?!game.player.weapons.includes(u.weapon):(game.player.upgrades[u.id]||0)<(u.max||99));pool=game.rng.shuffle([...pool]);const weighted=[];for(const u of pool){const weight=u.rarity==='COMMON'?4:u.rarity==='RARE'?2:1;for(let i=0;i<weight;i++)weighted.push(u)}const out=[];while(out.length<n&&weighted.length){const u=game.rng.pick(weighted);if(!out.includes(u))out.push(u);else weighted.splice(weighted.indexOf(u),1)}return out}
  function openLevelChoice(){if(game.pendingChoices<=0)return;game.pendingChoices--;openChoice('CHOOSE A BLESSING','The flame has learned another shape.',false,true)}
  function openChoice(title,subtitle,treasure=false,level=false){game.mode='choice';game.choice={title,subtitle,treasure,level};$('choice-title').textContent=title;$('choice-subtitle').textContent=subtitle;renderChoices(drawChoices(3));showScreen('choice-screen');audio.level()}
  function renderChoices(choices){const wrap=$('choice-cards');wrap.innerHTML='';choices.forEach(u=>{const b=document.createElement('button');b.className='choice-card';b.innerHTML=`<div class="art">${u.icon}</div><span class="rarity">${u.rarity}</span><h3>${u.name}</h3><p>${u.desc}</p><span class="tag">${u.tag}</span>`;b.onclick=()=>chooseUpgrade(u);wrap.appendChild(b)});$('reroll-count').textContent=game.player.rerolls;$('reroll-btn').disabled=game.player.rerolls<=0}
  function chooseUpgrade(u){const wasTreasure=game.choice?.treasure;applyUpgrade(u);if(wasTreasure)currentRoom().claimed=true;game.choice=null;if(game.pendingChoices>0)openLevelChoice();else{game.mode='playing';hideScreens()}saveGame()}
  function applyUpgrade(u){const p=game.player;if(u.weapon){if(p.weapons.length<2)p.weapons.push(u.weapon);else p.weapons[p.activeWeapon]=u.weapon}else{p.upgrades[u.id]=(p.upgrades[u.id]||0)+1;u.apply(p)}updateHUD();audio.level()}

  function clearRoom(){const r=currentRoom();if(r.cleared)return;r.cleared=true;game.player.roomsCleared++;if(game.player.regen&&game.player.roomsCleared%6===0)game.player.hp=Math.min(game.player.maxHp,game.player.hp+game.player.regen);toast('CHAMBER PURIFIED');audio.level();saveGame()}
  function checkDoors(){const r=currentRoom(),p=game.player;if(!r.cleared)return;let target=null,side='';if(p.x<ROOM.x+25&&r.doors.w){target=r.doors.w;side='w'}if(p.x>ROOM.x+ROOM.w-25&&r.doors.e){target=r.doors.e;side='e'}if(p.y<ROOM.y+25&&r.doors.n){target=r.doors.n;side='n'}if(p.y>ROOM.y+ROOM.h-25&&r.doors.s){target=r.doors.s;side='s'}if(target){enterRoom(target);const q=game.player;if(side==='w')q.x=ROOM.x+ROOM.w-55;if(side==='e')q.x=ROOM.x+55;if(side==='n')q.y=ROOM.y+ROOM.h-55;if(side==='s')q.y=ROOM.y+55;saveGame()}}
  function advanceFloor(){if(game.floor>=4){victory();return}game.floor++;game.rooms=generateFloor(game.floor,game.seed);game.roomId='0,0';game.player.hp=Math.min(game.player.maxHp,game.player.hp+3);game.player.rerolls++;enterRoom(game.roomId);toast(`${roman[game.floor]} · ${THEMES[game.floor].name}`);saveGame()}

  function updateOrbits(dt){const p=game.player;if(!p.orbits)return;for(let i=0;i<p.orbits;i++){const a=game.time*2.3+i/p.orbits*TAU,x=p.x+Math.cos(a)*65,y=p.y+Math.sin(a)*65;for(const e of game.enemies)if(!e.dead&&Math.hypot(e.x-x,e.y-y)<e.r+9&&(!e.orbitHit||game.time-e.orbitHit>.45)){e.orbitHit=game.time;damageEnemy(e,9*p.damageMul,{x,y,knock:25})}}}
  function emit(x,y,color,amount=1,speed=1){if(game.particles.length>500)return;for(let i=0;i<amount;i++)game.particles.push({x,y,vx:game.rng.float(-70,70)*speed,vy:game.rng.float(-70,70)*speed,life:game.rng.float(.18,.5),max:.5,r:game.rng.float(1,4),color})}
  function floatText(x,y,text,color){game.texts.push({x,y,text,color,life:.7})}
  function updateParticles(dt){for(const p of game.particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=.96;p.vy*=.96;p.life-=dt}game.particles=game.particles.filter(p=>p.life>0);for(const t of game.texts){t.y-=30*dt;t.life-=dt}game.texts=game.texts.filter(t=>t.life>0)}

  function draw(){
    if(!game){drawTitleBackdrop();return}const th=THEMES[game.floor];ctx.save();const sh=game.shake*settings.shake;ctx.translate(game.rng?.float(-sh,sh)||0,game.rng?.float(-sh,sh)||0);drawRoom(th);drawObstacles(th);drawDoors(th);drawPickups();drawBullets();drawEnemies();drawPlayer();drawParticles();ctx.restore();drawMinimap();
    if(game.flash>0){ctx.fillStyle=`rgba(255,225,190,${game.flash})`;ctx.fillRect(0,0,W,H)}$('room-banner').style.opacity=game.banner>0?Math.min(1,game.banner):0;$('room-banner').textContent=roomTitle(currentRoom());
  }
  function drawTitleBackdrop(){const t=performance.now()/1000;ctx.fillStyle='#09070c';ctx.fillRect(0,0,W,H);for(let i=0;i<40;i++){const x=(i*173%W),y=(i*97+t*4*(i%3+1))%H;ctx.fillStyle=`rgba(204,145,94,${.05+(i%4)*.018})`;ctx.beginPath();ctx.arc(x,y,1+i%2,0,TAU);ctx.fill()}}
  function drawRoom(th){ctx.fillStyle=th.wall;ctx.fillRect(0,0,W,H);const g=ctx.createRadialGradient(W/2,H/2,80,W/2,H/2,650);g.addColorStop(0,th.floor2);g.addColorStop(1,th.floor);ctx.fillStyle=g;ctx.fillRect(ROOM.x,ROOM.y,ROOM.w,ROOM.h);ctx.strokeStyle=th.trim;ctx.lineWidth=4;ctx.strokeRect(ROOM.x,ROOM.y,ROOM.w,ROOM.h);ctx.globalAlpha=.16;ctx.strokeStyle=th.trim;ctx.lineWidth=1;for(let x=ROOM.x+35;x<ROOM.x+ROOM.w;x+=70){ctx.beginPath();ctx.moveTo(x,ROOM.y);ctx.lineTo(x,ROOM.y+ROOM.h);ctx.stroke()}for(let y=ROOM.y+35;y<ROOM.y+ROOM.h;y+=70){ctx.beginPath();ctx.moveTo(ROOM.x,y);ctx.lineTo(ROOM.x+ROOM.w,y);ctx.stroke()}ctx.globalAlpha=1;const glow=ctx.createRadialGradient(game.player.x,game.player.y,15,game.player.x,game.player.y,260);glow.addColorStop(0,th.glow+'28');glow.addColorStop(1,'transparent');ctx.fillStyle=glow;ctx.fillRect(ROOM.x,ROOM.y,ROOM.w,ROOM.h)}
  function drawObstacles(th){for(const o of game.obstacles){ctx.fillStyle='#100d13aa';ctx.fillRect(o.x+7,o.y+9,o.w,o.h);ctx.fillStyle=th.wall;ctx.fillRect(o.x,o.y,o.w,o.h);ctx.strokeStyle=th.trim;ctx.lineWidth=3;ctx.strokeRect(o.x,o.y,o.w,o.h);ctx.globalAlpha=.18;ctx.fillStyle='#fff';ctx.fillRect(o.x+7,o.y+7,o.w-14,4);ctx.globalAlpha=1}}
  function drawDoors(th){const r=currentRoom();for(const [side,id] of Object.entries(r.doors)){const open=r.cleared;let x=W/2-45,y=ROOM.y-12,w=90,h=25;if(side==='s')y=ROOM.y+ROOM.h-12;if(side==='w'){x=ROOM.x-12;y=H/2-45;w=25;h=90}if(side==='e'){x=ROOM.x+ROOM.w-12;y=H/2-45;w=25;h=90}ctx.fillStyle=open?'#09070c':th.trim;ctx.fillRect(x,y,w,h);ctx.strokeStyle=th.glow;ctx.lineWidth=2;ctx.strokeRect(x,y,w,h);if(!open){ctx.fillStyle=th.glow;ctx.globalAlpha=.5;ctx.beginPath();ctx.arc(x+w/2,y+h/2,7,0,TAU);ctx.fill();ctx.globalAlpha=1}}}
  function sprite(img,row,col,frames,x,y,w,h,flip=false,cols=4,rows=4){if(!img)return false;const cw=img.width/cols,ch=img.height/rows;ctx.save();ctx.translate(x,y);if(flip)ctx.scale(-1,1);ctx.drawImage(img,(col%cols)*cw,(row%rows)*ch,cw,ch,-w/2,-h/2,w,h);ctx.restore();return true}
  function drawPlayer(){const p=game.player,a=p.angle,frame=Math.floor(p.anim)%4,row=Math.abs(Math.sin(a))>.7?(Math.sin(a)>0?0:3):(Math.cos(a)>0?1:2);ctx.save();if(p.invuln>0&&Math.floor(p.invuln*16)%2===0)ctx.globalAlpha=.35;ctx.shadowBlur=25;ctx.shadowColor='#f0a24f';if(!sprite(assets.hero,row,frame,4,p.x,p.y,64,64,a>Math.PI/2||a<-Math.PI/2)){ctx.fillStyle='#e8d8bb';ctx.beginPath();ctx.arc(p.x,p.y,18,0,TAU);ctx.fill();ctx.fillStyle='#5c3343';ctx.fillRect(p.x-14,p.y+3,28,22);ctx.fillStyle='#ffbe66';ctx.beginPath();ctx.ellipse(p.x,p.y-22,8,18,0,0,TAU);ctx.fill()}ctx.shadowBlur=0;ctx.translate(p.x,p.y);ctx.rotate(a);ctx.fillStyle='#3d2930';ctx.fillRect(8,-4,28,8);ctx.fillStyle='#d3a260';ctx.fillRect(31,-3,8,6);ctx.restore();if(p.orbits)for(let i=0;i<p.orbits;i++){const o=game.time*2.3+i/p.orbits*TAU,x=p.x+Math.cos(o)*65,y=p.y+Math.sin(o)*65;ctx.fillStyle='#ffd379';ctx.shadowColor='#ff8f4f';ctx.shadowBlur=18;ctx.beginPath();ctx.arc(x,y,8,0,TAU);ctx.fill();ctx.shadowBlur=0}}
  function drawEnemies(){for(const e of game.enemies){if(e.dead){e.deathT-=1/60;ctx.globalAlpha=clamp(e.deathT/.35,0,1)}ctx.save();ctx.shadowBlur=e.elite?18:8;ctx.shadowColor=e.color;const frame=Math.floor(e.t*6)%4;if(e.boss){if(!sprite(assets.bosses,0,e.idx,4,e.x,e.y,e.r*2.45,e.r*2.45,false,5,4)){ctx.fillStyle=e.color;ctx.beginPath();ctx.arc(e.x,e.y,e.r,0,TAU);ctx.fill();ctx.fillStyle='#191019';ctx.beginPath();ctx.arc(e.x-22,e.y-12,9,0,TAU);ctx.arc(e.x+22,e.y-12,9,0,TAU);ctx.fill()}}else if(!sprite(assets.enemies,e.idx%4,frame,4,e.x,e.y,e.r*2.65,e.r*2.65)){ctx.fillStyle=e.hit?'#fff0df':e.color;ctx.beginPath();ctx.arc(e.x,e.y+Math.sin(e.t*7)*2,e.r,0,TAU);ctx.fill();ctx.fillStyle='#171018';ctx.beginPath();ctx.arc(e.x-e.r*.32,e.y-e.r*.15,3,0,TAU);ctx.arc(e.x+e.r*.32,e.y-e.r*.15,3,0,TAU);ctx.fill()}ctx.shadowBlur=0;if(e.elite){ctx.strokeStyle='#e8bd68';ctx.lineWidth=2;ctx.beginPath();ctx.arc(e.x,e.y,e.r+6+Math.sin(e.t*4)*2,0,TAU);ctx.stroke()}if(e.boss||e.elite){ctx.fillStyle='#140d12';ctx.fillRect(e.x-e.r,e.y+e.r+8,e.r*2,5);ctx.fillStyle=e.color;ctx.fillRect(e.x-e.r,e.y+e.r+8,e.r*2*clamp(e.hp/e.maxHp,0,1),5)}ctx.restore();ctx.globalAlpha=1}}
  function drawBullets(){for(const b of game.bullets){ctx.fillStyle=b.color;ctx.shadowBlur=12;ctx.shadowColor=b.color;ctx.beginPath();ctx.arc(b.x,b.y,b.r,0,TAU);ctx.fill()}ctx.shadowBlur=0;for(const b of game.enemyBullets){ctx.fillStyle=b.color;ctx.strokeStyle='#f3c1b5';ctx.lineWidth=1;ctx.beginPath();ctx.arc(b.x,b.y,b.r,0,TAU);ctx.fill();ctx.stroke()}}
  function drawPickups(){for(const p of game.pickups){const bob=Math.sin(p.t*3)*5;ctx.save();ctx.translate(p.x,p.y+bob);ctx.shadowBlur=16;ctx.shadowColor=p.kind==='heart'?'#e3485d':'#dbaf63';if(p.kind==='xp'){if(!sprite(assets.props,1,3,4,0,0,28,28)){ctx.fillStyle='#d994c0';ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(6,0);ctx.lineTo(0,8);ctx.lineTo(-6,0);ctx.fill()}}else if(p.kind==='coin'){if(!sprite(assets.props,1,2,4,0,0,30,30)){ctx.fillStyle='#d5a653';ctx.beginPath();ctx.arc(0,0,9,0,TAU);ctx.fill()}}else if(p.kind==='heart'){ctx.fillStyle='#c9465a';ctx.font='23px Georgia';ctx.textAlign='center';ctx.fillText('♥',0,7)}else{const cell=p.kind==='portal'?[3,3]:p.kind==='shop'?[2,3]:p.kind==='treasure'?[1,0]:p.kind==='fountain'?[1,1]:[3,1];const size=p.kind==='portal'?125:p.kind==='shop'?110:95;if(!sprite(assets.props,cell[0],cell[1],4,0,0,size,size)){ctx.fillStyle=p.kind==='portal'?'#b15d92':'#c6a363';ctx.font=p.kind==='portal'?'58px Georgia':'42px Georgia';ctx.textAlign='center';ctx.fillText(p.kind==='portal'?'◉':p.kind==='shop'?p.upgrade.icon:p.kind==='treasure'?'▣':p.kind==='fountain'?'♨':'✦',0,14)}ctx.shadowBlur=0;ctx.fillStyle='#e7d6bb';ctx.font='10px Arial';ctx.textAlign='center';const near=dist(p,game.player)<85;if(near)ctx.fillText(p.kind==='shop'?`E · ${p.upgrade.name.toUpperCase()} · ${p.price} COINS`:`E · ${p.kind==='portal'?'DESCEND':p.kind==='fountain'?'DRINK':'OPEN'}`,0,size*.48)}ctx.restore()}}
  function drawParticles(){for(const p of game.particles){ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.fillStyle=p.color;ctx.fillRect(p.x-p.r/2,p.y-p.r/2,p.r,p.r)}ctx.globalAlpha=1;ctx.font='bold 13px Arial';ctx.textAlign='center';for(const t of game.texts){ctx.globalAlpha=clamp(t.life/.7,0,1);ctx.fillStyle=t.color;ctx.fillText(t.text,t.x,t.y)}ctx.globalAlpha=1}
  function drawMinimap(){if(!game)return;const rooms=game.rooms,cur=currentRoom();mm.clearRect(0,0,190,130);const minX=Math.min(...rooms.map(r=>r.x)),maxX=Math.max(...rooms.map(r=>r.x)),minY=Math.min(...rooms.map(r=>r.y)),maxY=Math.max(...rooms.map(r=>r.y)),s=Math.min(19,115/(maxX-minX+1),165/(maxY-minY+1)),ox=95-(minX+maxX+1)*s/2,oy=65-(minY+maxY+1)*s/2;for(const r of rooms){if(!r.visited&&r.type==='secret')continue;if(!r.visited&&!Object.values(cur.doors).includes(r.id))continue;const x=ox+r.x*s,y=oy+r.y*s;mm.fillStyle=r.id===cur.id?'#f0c578':r.cleared?'#766369':'#352b32';if(r.type==='boss')mm.fillStyle=r.id===cur.id?'#f0c578':'#8c3549';if(r.type==='treasure'&&r.visited)mm.fillStyle='#ae8a4f';if(r.type==='shop'&&r.visited)mm.fillStyle='#668282';mm.fillRect(x+2,y+2,s-4,s-4);mm.strokeStyle='#d6b98a';mm.globalAlpha=.45;mm.strokeRect(x+2,y+2,s-4,s-4);mm.globalAlpha=1}}
  function roomTitle(r){return r.type==='boss'?BOSSES[game.floor].name:r.type==='elite'?'THE GILDED TRIAL':r.type==='treasure'?'FORGOTTEN RELIQUARY':r.type==='shop'?'THE ASHEN APOTHECARY':r.type==='healing'?'FONT OF QUIET MERCY':r.type==='secret'?'A WALL THAT DREAMED':r.type==='start'?THEMES[game.floor].name:'SEALED CHAMBER'}

  function updateHUD(force=true){if(!game)return;const p=game.player;$('floor-label').textContent=`${roman[game.floor]} · ${THEMES[game.floor].name}`;$('coins').textContent=Math.floor(p.coins);$('level').textContent=`Lv. ${p.level}`;$('xp-fill').style.width=`${clamp(p.xp/p.xpNeed*100,0,100)}%`;$('xp-label').textContent=`${Math.floor(p.xp)} / ${p.xpNeed}`;if(force||!$('hearts').children.length){$('hearts').innerHTML='';for(let i=0;i<Math.ceil(p.maxHp/2);i++){const s=document.createElement('span');s.className='heart'+(p.hp<=i*2?' empty':'');s.textContent=p.hp>i*2?(p.hp<i*2+2?'♡':'♥'):'♡';$('hearts').appendChild(s)}}const a=p.weapons[p.activeWeapon],b=p.weapons[(p.activeWeapon+1)%p.weapons.length];$('weapon-primary').textContent=WEAPONS[a].name;$('weapon-secondary').textContent=p.weapons.length>1?WEAPONS[b].name:'Empty reliquary';$('weapon-secondary').classList.toggle('locked',p.weapons.length<2);const boss=game.enemies.find(e=>e.boss&&!e.dead);if(boss)$('boss-fill').style.width=`${clamp(boss.hp/boss.maxHp*100,0,100)}%`}
  let toastTimer;function toast(text){$('toast').textContent=text;$('toast').style.opacity=1;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').style.opacity=0,1700)}

  function showScreen(id){screens.forEach(s=>s.classList.toggle('active',s.id===id))}
  function hideScreens(){screens.forEach(s=>s.classList.remove('active'))}
  function showGame(){$('hud').classList.remove('hidden');hideScreens();game.mode='playing';audio.init();updateHUD()}
  function title(){$('hud').classList.add('hidden');game=null;showScreen('title-screen');updateContinue()}
  function pause(){if(!game||game.mode!=='playing')return;game.mode='paused';showScreen('pause-screen');saveGame()}
  function resume(){if(!game)return;game.mode='playing';hideScreens();audio.init()}
  function die(){game.mode='dead';localStorage.removeItem(SAVE_KEY);$('death-stats').innerHTML=statsHTML();showScreen('death-screen');$('boss-wrap').classList.add('hidden')}
  function victory(){game.mode='victory';localStorage.removeItem(SAVE_KEY);$('victory-stats').innerHTML=statsHTML();showScreen('victory-screen');$('boss-wrap').classList.add('hidden');audio.level()}
  function statsHTML(){return `<div><strong>${fmtTime(game.time)}</strong>TIME</div><div><strong>${game.kills}</strong>FOES</div><div><strong>${game.player.level}</strong>LEVEL</div><div><strong>${game.player.roomsCleared}</strong>ROOMS</div>`}
  function handleKey(code){if(!game)return;if(code==='Escape'){if(game.mode==='playing')pause();else if(game.mode==='paused')resume()}if(game.mode!=='playing')return;if(code==='Space')dodge();if(code==='KeyQ')switchWeapon();if(code==='KeyE')interact()}

  $('new-btn').onclick=startNew;$('continue-btn').onclick=continueGame;$('how-btn').onclick=()=>showScreen('how-screen');$('settings-btn').onclick=()=>showScreen('settings-screen');document.querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>game?.mode==='paused'?showScreen('pause-screen'):showScreen('title-screen'));$('resume-btn').onclick=resume;$('pause-settings-btn').onclick=()=>showScreen('settings-screen');$('abandon-btn').onclick=()=>{if(confirm('Abandon this descent? The autosave will be erased.')){localStorage.removeItem(SAVE_KEY);title()}};$('retry-btn').onclick=startNew;$('victory-retry-btn').onclick=startNew;document.querySelectorAll('.title-btn').forEach(b=>b.onclick=title);$('reroll-btn').onclick=()=>{if(game.player.rerolls>0){game.player.rerolls--;renderChoices(drawChoices(3));audio.tone(240,.12,'triangle',.07,200)}};$('fullscreen-btn').onclick=()=>document.fullscreenElement?document.exitFullscreen():$('game-shell').requestFullscreen();
  $('volume').value=settings.volume;$('shake').value=settings.shake;$('reduced-flash').checked=settings.reducedFlash;
  function persistSettings(){settings.volume=+$('volume').value;settings.shake=+$('shake').value;settings.reducedFlash=$('reduced-flash').checked;if(audio.master)audio.master.gain.value=settings.volume*.35;localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings))}
  $('volume').oninput=persistSettings;$('shake').oninput=persistSettings;$('reduced-flash').onchange=persistSettings;

  let last=performance.now();function loop(now){const dt=Math.min(.033,(now-last)/1000);last=now;update(dt);draw();requestAnimationFrame(loop)}
  updateContinue();requestAnimationFrame(loop);
})();
