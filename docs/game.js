'use strict';
const el = id => document.getElementById(id);
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const canvas = el('game');
const ctx = canvas.getContext('2d');
const mobile = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && matchMedia('(hover: none)').matches);
el('pause-btn').textContent = mobile ? '暫停' : '暫停 · Esc';
document.body.classList.toggle('is-touch', mobile);

let repaint = true;
function resize() {
    canvas.width = Math.max(1, canvas.clientWidth);
    canvas.height = Math.max(1, canvas.clientHeight);
    repaint = true;
}
addEventListener('resize', resize);
resize();

const BEST_KEY = 'blockman_3d_best_score_v1';
let bestScore = 0;
try { bestScore = Math.max(0, Number(localStorage.getItem(BEST_KEY)) || 0); } catch {}

function recordScore() {
    if (player.score <= bestScore) return;
    bestScore = player.score;
    try { localStorage.setItem(BEST_KEY, String(bestScore)); } catch {}
}

const sounds = {
    pistol: ['triangle', 186, 36, .096, .14],
    swing: ['triangle', 168, 61, .19, .15],
    shield: ['sine', 385, 810, .26, .13],
    rifle: ['sawtooth', 164, 40, .09, .09],
    shotgun: ['triangle', 116, 27, .18, .18],
    sniper: ['sawtooth', 95, 30, .23, .18],
    hit: ['sine', 720, 1130, .07, .12],
    head: ['sine', 920, 1470, .12, .18],
    kill: ['triangle', 570, 1000, .19, .12],
    pickup: ['sine', 460, 880, .15, .13],
    reload: ['triangle', 280, 430, .09, .10],
    empty: ['square', 170, 120, .05, .06],
    enemy: ['triangle', 230, 83, .14, .095],
    dash: ['triangle', 145, 310, .16, .1],
    ready: ['sine', 330, 440, .12, .11],
    go: ['sine', 515, 780, .22, .15],
    win: ['triangle', 485, 945, .29, .16],
    lose: ['triangle', 300, 130, .30, .15]
};

let audioContext = null;
let muted = false;
function unlockAudio() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio || muted) return;
    try {
        audioContext ||= new Audio();
        if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
    } catch {}
}

function playSound(type) {
    if (muted || !audioContext || audioContext.state !== 'running') return;
    const [wave, start, end, duration, level] = sounds[type];
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(start, now);
    oscillator.frequency.exponentialRampToValueAtTime(end, now + duration);
    gain.gain.setValueAtTime(level, now);
    gain.gain.exponentialRampToValueAtTime(.001, now + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + duration);
}

const EYE_HEIGHT = 2.5;
const PLAYER_RADIUS = .72;
const WIN_TARGET = 5;
const ROUND_SECONDS = 45;
const DASH_TIME = 2.6;
const player = {x: 0, y: EYE_HEIGHT, z: 23, yaw: 0, pitch: 0, velY: 0, canJump: true, hp: 100, maxHp: 100, score: 0, wave: 1, dash: 0, dashLeft: 0, dashX: 0, dashZ: 0};
const legacyWeaponSpecs = [
    { name: '突擊步槍', short:'步槍', model:'rifle', sound: 'rifle', cooldown: .118, damage: 24, pellets: 1, spread: .017, zoomFov: 51, magSize: 24, reloadTime: .98, recoilPitch: .010, recoilKick: 14, color: '#baffd8', range: 125, automatic: true },
    { name: '脈衝散彈', short:'散彈', model:'shotgun', sound: 'shotgun', cooldown: .55, damage: 18, pellets: 7, spread: .112, zoomFov: 57, magSize: 7, reloadTime: 1.22, recoilPitch: .047, recoilKick: 28, color: '#ffc378', range: 64, automatic: false },
    { name: '遠程狙擊', short:'狙擊', model:'sniper', sound: 'sniper', cooldown: .94, damage: 81, pellets: 1, spread: .009, zoomFov: 25, magSize: 5, reloadTime: 1.38, recoilPitch: .059, recoilKick: 33, color: '#c5b8ff', range: 135, automatic: false }
];

const weapons = legacyWeaponSpecs.map(weapon=>({...weapon}));
const canyonCover = [];
function cover(x, z, w, d, h, color, top, style) {
    return {x, y: 0, z, w, d, h, color, top, style};
}
for (const side of [-1, 1]) {
    const teal = side === 1;
    const cargo = teal ? '#358779' : '#ae603d';
    const trim = teal ? '#62baa1' : '#e69b60';
    canyonCover.push(
        cover(side * 13, side * 12, 8, 4, 5.4, cargo, trim, 'cargo'),
        cover(side * 17, side * -11, 4.8, 7, 4.1, '#596669', '#819393', 'stone'),
        cover(side * 5.4, side * 10.5, 4, 2.9, 2.18, cargo, trim, 'cargo'),
        cover(side * 9.4, side * -1.6, 3.4, 5.1, 4.6, '#66736e', '#96a393', 'stone'),
        cover(side * 25, 0, 1.2, 51.2, 4.6, '#68534a', '#aa7762', 'wall'),
        cover(0, side * 25.6, 51.2, 1.2, 4.6, '#63544e', '#a4816e', 'wall')
    );
}
canyonCover.push(cover(0, 0, 5.6, 3.1, 4.5, '#526265', '#879e96', 'stone'));

const enemies = [];
const pickups = [];
const tracers = [];
const sparks = [];
const state = {
    mode: 'survival', mapID:'docks', pkMap:'harbor', spawnGrace:0, difficulty:1, screen: 'menu', phase: 'ready', paused: false, round: 1, wins: 0, losses: 0,
    time: ROUND_SECONDS, phaseTime: 0, countdown: null, elapsed: 0, shots: 0, hits: 0, kills: 0, summary: null, shield:0
};
let activeMap = null;
let obstacles = canyonCover;
let arenaBound = 24.2;
let navPoints = [], navEdges = [];
let currentWeaponIdx = 0;
let shotDelay = 0, reloadLeft = 0, equipLeft = 0;
let isScoped = false, autoFire = false, triggerHeld = false;
let recoilOffset = 0, recoilPitch = 0, muzzleFlash = 0, bobTimer = 0, moving = 0;
let hitTimer = 0, damageTimer = 0, toastTimer = 0, fov = 70;
let fallbackAim = false, requestedLock = false;

const keys = new Set();
let joyX = 0, joyY = 0, joyPointer = null, lookPointer = null;
let lookX = 0, lookY = 0, firePointer = null;
const blocker = el('blocker');
const hud = el('hud');
const startBtn = el('start-btn');
const crosshair = el('crosshair');
const roundMessage = el('round-message');
const ammoEl = el('ammo');
const toastEl = el('toast');

function isDuel() { return state.mode === 'duel' || state.mode === 'classic' || state.mode === 'online'; }
function currentWeapon() { return weapons[currentWeaponIdx]; }
function inGame() { return state.screen === 'match' && !state.paused; }
function fighting() { return inGame() && state.phase === 'fight'; }

function updateAmmoHud() {
    const weapon = currentWeapon();
    el('weapon-name').textContent = weapon.name;
    ammoEl.textContent = weapon.gadget ? `${gadgetCharges} 次` : reloadLeft > 0 ? '換彈中' : `${weapon.mag} / ${weapon.reserve}`;
    el('btn-shoot').textContent=weapon.gadget ? '使用' : '射擊';
    el('reload-track').hidden = reloadLeft === 0;
}

function updateVitals() {
    el('hp').textContent = player.hp;
    el('hp-bar').style.transform = `scaleX(${player.hp / player.maxHp})`;
    el('hp-bar').style.background = player.hp <= 30 ? '#ff795d' : 'var(--teal)';
}

function updateMatchHud() {
    const duel = isDuel();
    for (const id of ['duel-balance', 'duel-rival']) el(id).hidden = !duel;
    for (const id of ['survival-balance', 'survival-wave', 'auto-fire-btn']) el(id).hidden = duel;
    el('player-wins').textContent = state.wins;
    el('bot-wins').textContent = state.losses;
    el('duel-opponent-name').textContent=state.mode==='online'?(window.BlockmanBattle?.rivalName || '對手'):'電腦';
    el('score').textContent = player.score;
    el('wave').textContent = player.wave;
    el('round-label').textContent = duel ? `第 ${state.round} 回合` : '殭屍圍城';
    el('map-label').textContent=activeMap.name;
    refreshClock();
}

function refreshClock() {
    const duel = isDuel();
    const sec = Math.max(0, duel ? Math.ceil(state.time) : Math.floor(state.elapsed));
    const label = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    if (el('clock').textContent !== label) el('clock').textContent = label;
    el('clock').style.color = duel && sec <= 10 ? 'var(--amber)' : '';
}

function showToast(message, color = '#72eac3') {
    toastEl.textContent = message;
    toastEl.style.borderColor = color;
    toastEl.style.opacity = '1';
    toastTimer = 1.45;
}

function showRound(title = '', subtitle = '', color = 'var(--mint)') {
    roundMessage.hidden = !title;
    const heading = roundMessage.firstElementChild;
    heading.textContent = title;
    heading.style.color = color;
    roundMessage.lastElementChild.textContent = subtitle;
}

function setScope(active) {
    isScoped = active && !currentWeapon().gadget;
    const sniper = isScoped && currentWeapon().model === 'sniper';
    el('sniper-scope').style.display = inGame() && sniper ? 'block' : 'none';
    crosshair.hidden = !inGame() || sniper;
    el('btn-scope').setAttribute('aria-pressed', String(isScoped));
}

function selectWeapon(index, instant = false) {
    if (!weapons[index] || ((!inGame() || currentWeaponIdx === index) && !instant)) return;
    reloadLeft = 0;
    recoilPitch = 0;
    currentWeaponIdx = index;
    equipLeft = instant ? 0 : .19;
    if (!instant) playSound('reload');
    for (let i = 0; i < weapons.length; i++) {
        const selected = i === index;
        el(`w-${i}`).classList.toggle('active', selected);
        el(`w-${i}`).setAttribute('aria-pressed', String(selected));
    }
    setScope(false);
    updateAmmoHud();
}

function toggleAutoFire(value = !autoFire) {
    autoFire = value;
    const button = el('auto-fire-btn');
    button.classList.toggle('active', value);
    button.setAttribute('aria-pressed', String(value));
    button.textContent = value ? '自動開火開' : '自動開火關';
}

function reloadWeapon() {
    if(window.BlockmanBattle?.active) return window.BlockmanBattle.reload();
    const weapon = currentWeapon();
    if (!fighting() || weapon.gadget || reloadLeft > 0 || weapon.mag >= weapon.magSize || weapon.reserve <= 0) return;
    reloadLeft = weapon.reloadTime;
    el('reload-bar').style.transform = 'scaleX(0)';
    playSound('reload');
    updateAmmoHud();
}

function resetInput() {
    keys.clear();
    triggerHeld = false;
    joyX = 0;
    joyY = 0;
    joyPointer = null;
    lookPointer = null;
    firePointer = null;
    el('joystick-knob').style.transform = 'translate(-50%, -50%)';
}

function resetEffects() {
    shotDelay = 0;
    reloadLeft = 0;
    equipLeft = 0;
    recoilOffset = 0;
    recoilPitch = 0;
    muzzleFlash = 0;
    bobTimer = 0;
    moving = 0;
    hitTimer = 0;
    damageTimer = 0;
    toastTimer = 0;
    toastEl.style.opacity = '0';
    el('hit-marker').style.opacity = '0';
    el('damage-flash').style.opacity = '0';
    tracers.length = 0;
    sparks.length = 0;
    hitLabels.length=0;
    targetTimer=0;
    el('target-hud').hidden=true;
}

function refill() {
    for (const weapon of weapons) {
        if (weapon.gadget) continue;
        weapon.mag = weapon.magSize;
        weapon.reserve = weapon.magSize * 4;
    }
    updateAmmoHud();
}

function resetPlayer(x, z, yaw) {
    Object.assign(player, {x, y: EYE_HEIGHT, z, yaw, pitch: 0, velY: 0, canJump: true, hp: 100, dash: 0, dashLeft: 0});
    fov = 70;
    state.shield=0;
    el('shield-status').hidden=true;
    resetEffects();
    refill();
    setScope(false);
    updateVitals();
}

function updateScreen() {
    repaint=true;
    const active=inGame();
    const briefing=state.screen==='briefing' || state.screen==='editor';
    blocker.hidden=active || briefing;
    hud.hidden=!active;
    el('briefing').hidden=!briefing;
    el('mobile-controls').hidden=!active || !mobile;
    setScope(active && isScoped);
    updateMenuOptions();
    if(active || briefing) return;

    const menu=state.screen==='menu';
    el('mode-buttons').hidden=!menu;
    el('menu-btn').hidden=menu;
    el('menu-actions').hidden=!menu;
    el('release-notes').hidden=!menu;
    el('personal-record').textContent=`殭屍圍城最高分 ${bestScore.toLocaleString('zh-TW')}`;
    el('control-guide').textContent=mobile ? '左搖桿移動 · 右側滑動瞄準 · 手機橫放可看見更多戰場' : 'WASD 移動 · 左鍵射擊 · 右鍵瞄準 · 空白鍵跳躍 · Shift 衝刺 · R 換彈 · 1–4 切換 · Esc 暫停';
    el('control-guide').hidden=!menu;
    const title=el('menu-title');
    const description=el('menu-description');
    const survival=state.mode==='survival';
    if(menu) {
        title.innerHTML=survival ? '殭屍<span>圍城</span>' : state.mode==='classic' ? '經典<span>決鬥</span>' : '五境<span>對決</span>';
        el('menu-kicker').textContent='方塊人 3D 槍戰';
        description.textContent=survival ? '從三張戰場選一張。出擊前有 10 秒選槍與道具。'
            : state.mode==='classic' ? '使用上一版峽谷地圖和電腦對手，先拿下五回合。'
            : '選戰場和難度，出擊前有 10 秒配裝。先拿下五回合獲勝。';
        startBtn.textContent=survival || state.mode==='duel' ? '開始配裝' : '開始決鬥';
    } else if(state.paused) {
        title.textContent='遊戲暫停';
        el('menu-kicker').textContent=activeMap.name;
        description.textContent=state.mode==='online'?'連線對局仍在進行。':'繼續後從暫停處接著玩。';
        startBtn.textContent=state.mode==='online'?'繼續對戰':'繼續遊戲';
        el('menu-btn').textContent=state.mode==='online'?'離開對局':'回主選單';
    } else {
        const accuracy=state.shots ? Math.round(state.hits*100/state.shots) : 0;
        title.textContent=state.summary;
        el('menu-kicker').textContent=survival ? activeMap.name : '決鬥結果';
        description.textContent=survival
            ? `得分 ${player.score.toLocaleString('zh-TW')}　·　第 ${player.wave} 波　·　命中率 ${accuracy}%`
            : `你 ${state.wins}：${state.losses} ${state.mode==='online'?(window.BlockmanBattle?.rivalName || '對手'):'電腦'}　·　命中率 ${accuracy}%`;
        startBtn.textContent=state.mode==='online'?'回連線大廳':survival?'重新配裝':'再玩一場';
        el('menu-btn').hidden=state.mode==='online';
    }
}

const gunLibrary = {
    sentry:{name:'哨兵連發步槍',short:'哨兵',model:'heavy',summary:'精準連射，彈匣較小',sound:'rifle',damage:31,cooldown:.19,pellets:1,spread:.010,zoomFov:47,magSize:17,reloadTime:1.23,recoilPitch:.015,recoilKick:18,color:'#9fe2ff',range:154,automatic:true},
    ember:{name:'餘燼近戰散彈',short:'餘燼',model:'shotgun',summary:'近距離火力強，換彈稍慢',sound:'shotgun',damage:15,cooldown:.39,pellets:8,spread:.14,zoomFov:60,magSize:6,reloadTime:1.49,recoilPitch:.054,recoilKick:31,color:'#ffa56f',range:61,automatic:false},
    sparrow:{name:'雲雀速射手槍',short:'雲雀',model:'pistol',summary:'長按可連射，近距離補槍',sound:'pistol',damage:14,cooldown:.14,pellets:1,spread:.041,zoomFov:63,magSize:18,reloadTime:.87,recoilPitch:.014,recoilKick:13,color:'#b9ffc8',range:70,automatic:true},
    'rook': { name:'守衛步槍', short:'守衛', model:'rifle', summary:'傷害穩定，適合連射', sound:'rifle', damage:25, cooldown:.12, pellets:1, spread:.021, zoomFov:53, magSize:26, reloadTime:1.08, recoilPitch:.012, recoilKick:14, color:'#80ead1', range:132, automatic:true },
    'vector': { name:'疾風卡賓', short:'卡賓', model:'carbine', summary:'射速快，單發傷害較低', sound:'rifle', damage:18, cooldown:.086, pellets:1, spread:.026, zoomFov:57, magSize:32, reloadTime:1.12, recoilPitch:.010, recoilKick:12, color:'#9bc0ff', range:105, automatic:true },
    'anchor': { name:'重型步槍', short:'重步槍', model:'heavy', summary:'傷害高，後座力較大', sound:'rifle', damage:38, cooldown:.26, pellets:1, spread:.017, zoomFov:48, magSize:14, reloadTime:1.3, recoilPitch:.034, recoilKick:23, color:'#f6bd76', range:154, automatic:false },
    'scatter': { name:'赤焰散彈', short:'散彈', model:'shotgun', summary:'近距離多發彈丸', sound:'shotgun', damage:18, cooldown:.53, pellets:7, spread:.125, zoomFov:57, magSize:7, reloadTime:1.24, recoilPitch:.046, recoilKick:31, color:'#ff9768', range:66, automatic:false },
    'longshot': { name:'霜矛狙擊', short:'狙擊', model:'sniper', summary:'遠距高傷害，可開高倍率鏡', sound:'sniper', damage:94, cooldown:.93, pellets:1, spread:.008, zoomFov:23, magSize:5, reloadTime:1.36, recoilPitch:.058, recoilKick:34, color:'#c6b9ff', range:182, automatic:false },
    'needle': { name:'蜂刺衝鋒', short:'衝鋒', model:'smg', summary:'射速最高，適合近距離', sound:'rifle', damage:14, cooldown:.069, pellets:1, spread:.034, zoomFov:59, magSize:37, reloadTime:1.1, recoilPitch:.008, recoilKick:9, color:'#95f385', range:78, automatic:true },
    'swift': { name:'輕型手槍', short:'輕手槍', model:'pistol', summary:'換彈快，適合補槍', sound:'pistol', damage:24, cooldown:.22, pellets:1, spread:.024, zoomFov:61, magSize:13, reloadTime:.7, recoilPitch:.023, recoilKick:15, color:'#b7d9ff', range:88, automatic:false },
    'hammer': { name:'重型手槍', short:'重手槍', model:'handcannon', summary:'單發傷害高，彈匣較小', sound:'pistol', damage:45, cooldown:.42, pellets:1, spread:.018, zoomFov:56, magSize:6, reloadTime:.91, recoilPitch:.042, recoilKick:25, color:'#f5ba87', range:110, automatic:false }
};

const gadgets = {
    aid:{name:'治療包', short:'治療', summary:'恢復最多 45 點生命', color:'#84ffbb'},
    guard:{name:'能量護盾', short:'護盾', summary:'6 秒內減少 65% 傷害', color:'#86d7ff'},
    pulse:{name:'震盪裝置', short:'震盪', summary:'短距離範圍震暈敵人 3 秒', color:'#e8a6ff'}
};

const modifications = {
    stock:{name:'原廠配置', summary:'使用武器原始性能', apply: gun => gun},
    steady:{name:'穩定握把', summary:'降低後座力和散布，換彈略慢', apply: gun => ({...gun, recoilPitch:gun.recoilPitch*.70, spread:gun.spread*.80, reloadTime:gun.reloadTime*1.08})},
    extended:{name:'擴充彈匣', summary:'彈匣加大 35%，換彈略慢', apply: gun => ({...gun, magSize:Math.ceil(gun.magSize*1.35), reloadTime:gun.reloadTime*1.15})},
    quick:{name:'快拆彈匣', summary:'換彈加快 22%，彈匣略小', apply: gun => ({...gun, magSize:Math.max(3,Math.floor(gun.magSize*.86)), reloadTime:gun.reloadTime*.78})}
};

const slots = [
    {name:'第一把步槍', options:['rook','vector','anchor','sentry']},
    {name:'第二把長槍', options:['rook','vector','anchor','sentry','scatter','longshot','needle','ember']},
    {name:'手槍', options:['swift','hammer','sparrow']},
    {name:'特殊道具', options:['aid','guard','pulse']}
];

const kits = {
    balanced:{name:'均衡', guns:['rook','anchor','swift','aid'], mods:['steady','stock','quick']},
    assault:{name:'突擊', guns:['vector','needle','hammer','guard'], mods:['extended','quick','stock']},
    precision:{name:'精準', guns:['anchor','longshot','swift','pulse'], mods:['steady','steady','stock']}
};

const difficulty = [
    {name:'初階',speed:5.3,accuracy:1.06,fireGap:.95,damage:11,strafe:.38},
    {name:'適中',speed:6.7,accuracy:.85,fireGap:.73,damage:14,strafe:.62},
    {name:'困難',speed:7.7,accuracy:.73,fireGap:.63,damage:16,strafe:.75},
    {name:'極難',speed:8.6,accuracy:.61,fireGap:.52,damage:18,strafe:.88},
    {name:'極限',speed:9.3,accuracy:.48,fireGap:.44,damage:21,strafe:1.02}
];

const enemyClasses = {
    runner:{name:'刀兵殭屍', skin:'#8dc49a', shirt:'#41745c', armor:'#243e35', accent:'#b3ffc6', weapon:'knife', hp:65, speed:6.8},
    gunner:{name:'黃衣槍手', skin:'#dfc88a', shirt:'#e5ad32', armor:'#756030', accent:'#ffdf64', weapon:'rifle', hp:82, speed:5.5, range:42, aim:.67, gap:1.30, damage:12},
    sniper:{name:'狙擊殭屍', skin:'#bca0db', shirt:'#7664ba', armor:'#413c70', accent:'#e6c6ff', weapon:'sniper', hp:59, speed:4.2, range:75, aim:1.25, gap:2.65, damage:24},
    duelist:{name:'競技對手', skin:'#fed3a3', shirt:'#db744e', armor:'#744735', accent:'#ffc785', weapon:'carbine', hp:100, speed:6.3, range:46, aim:.46, gap:.65, damage:16}
};

function worldBox(x,y,z,w,h,d,color,top,style) {
    return {...cover(x,z,w,d,h,color,top,style),y};
}

function field(definition) {
    const {bound, wall, trim, layout} = definition;
    const length = bound*2+2;
    const walls = [
        cover(-bound,0,1.4,length,6.2,wall,trim,'wall'), cover(bound,0,1.4,length,6.2,wall,trim,'wall'),
        cover(0,-bound,length,1.4,6.2,wall,trim,'wall'), cover(0,bound,length,1.4,6.2,wall,trim,'wall')
    ];
    const styles = {
        c:[definition.crate,definition.crateTop,'cargo'],
        r:[wall,trim,'stone'],
        l:[definition.rail,definition.crateTop,'rail'],
        t:[definition.crate,trim,'tower'],
        i:[definition.wall,definition.ice || definition.crateTop,'ice']
    };
    return {...definition, boxes:[...walls,...layout.map(([x,z,w,d,h,type]) => cover(x,z,w,d,h,...styles[type]))]};
}

const maps = {
    docks:field({
        name:'廢棄貨港', info:'交錯貨櫃、吊車與三條迴轉路線', bound:70, spawn:[0,38,0],
        wall:'#455761', trim:'#809b9d', crate:'#348780', crateTop:'#72c0ad', rail:'#8a6645',
        sky:['#213c55','#6fa4b3','#d4c6a0'], ground:['#81978d','#485e61','#233c43'], mark:'#c5e5c286', landscape:'docks',
        layout:[
            [-25,29,17,5,5,'c'],[23,30,15,7,5.5,'c'],[-8,24,5,4,2,'l'],
            [10,14,6,7,3.8,'r'],[-23,7,6,16,5.6,'c'],[27,6,6,16,6,'c'],
            [-42,23,7,17,7,'t'],[44,20,8,19,6,'t'],[-43,-15,9,23,6,'c'],[43,-18,9,19,7.6,'c'],
            [0,-8,14,5,5.8,'c'],[-15,-18,6,7,2.1,'l'],[17,-21,9,6,4.2,'r'],
            [-24,-39,18,5,5.2,'c'],[25,-40,20,7,5.8,'c'],[0,-49,13,8,8.6,'t'],
            [-49,-42,8,10,5,'r'],[51,-39,12,11,5,'r'],[-37,48,9,5,4,'r'],[36,47,9,5,4,'r']
        ]
    }),
    frost:field({
        name:'霜原基地', info:'寬闊雪地、冰牆與雷達塔，適合長距離交火', bound:81, spawn:[0,45,0],
        wall:'#4e6b87', trim:'#a1c7d4', crate:'#59779b', crateTop:'#a0dce8', rail:'#768ea9', ice:'#c4f2f2',
        sky:['#253e66','#91b9d9','#eaf3ec'], ground:['#becbd2','#829eaa','#587c90'], mark:'#effbad9c', landscape:'frost',
        layout:[
            [-14,31,5,4,2,'l'],[11,35,5,5,2,'l'],[-28,19,19,7,6,'i'],[31,17,19,6,6,'i'],
            [-48,33,13,12,8,'t'],[49,34,13,12,8,'t'],[-39,-4,7,22,7,'i'],[42,-2,6,22,7,'i'],
            [0,4,7,6,5,'r'],[-12,-13,8,12,4,'r'],[15,-14,8,12,4,'r'],
            [-21,-30,11,7,3,'c'],[18,-31,11,7,3,'c'],[0,-45,15,11,10,'t'],
            [-52,-35,15,6,7,'i'],[53,-35,15,6,7,'i'],[-29,-53,12,8,4,'r'],[31,-51,12,8,5,'r'],
            [-38,57,12,6,4,'r'],[38,57,12,6,4,'r'],[0,61,18,6,6,'i']
        ]
    }),
    mine:field({
        name:'熔岩礦場', info:'多條窄巷與外圍環道，適合近戰迴避', bound:90, spawn:[0,52,0],
        wall:'#684d49', trim:'#bb7d5b', crate:'#a25744', crateTop:'#eb9d62', rail:'#8b5945',
        sky:['#32273b','#8f625e','#ffc780'], ground:['#9c7760','#6e4f49','#3d3239'], mark:'#ffb6608d', landscape:'mine',
        layout:[
            [-12,34,9,6,3,'c'],[14,35,9,6,3,'c'],[-30,38,7,24,7,'r'],[34,38,7,22,8,'r'],
            [-50,45,8,8,2,'l'],[50,46,8,8,2,'l'],[-55,17,13,17,10,'r'],[56,16,14,15,9,'r'],
            [-22,11,9,14,6,'t'],[24,10,9,14,6,'t'],[0,13,8,7,2.1,'l'],
            [-7,-7,12,7,6,'r'],[12,-10,7,13,5,'c'],[-28,-15,12,7,6,'r'],[29,-17,12,8,7,'r'],
            [-47,-22,7,22,8,'r'],[49,-26,8,22,7,'r'],[-21,-40,18,7,6,'c'],[23,-43,18,7,6,'c'],
            [0,-53,16,11,11,'t'],[-52,-54,13,8,5,'r'],[49,-55,13,8,5,'r'],
            [0,69,19,8,9,'r'],[-66,-5,7,20,6,'r'],[66,-4,7,20,6,'r']
        ]
    })
};

const arenaMap = field({
    name:'峽谷對決', bound:37, spawn:[-6,29,0], wall:'#5a594f', trim:'#a88b69',
    crate:'#39877a', crateTop:'#77baa0', rail:'#9c714e',
    sky:['#243d53','#719e9f','#e1cbb0'], ground:['#98a08b','#646f61','#394d49'], mark:'#dbe7a980', landscape:'canyon',
    layout:[[-16,19,11,5,5.4,'c'],[16,-19,11,5,5.4,'c'],[21,16,5,11,5,'r'],[-21,-16,5,11,5,'r'],
        [-6,11,5,4,2.1,'l'],[6,-11,5,4,2.1,'l'],[-12,-2,4,8,4.7,'r'],[12,2,4,8,4.7,'r'],
        [0,0,6,4,4.7,'t'],[-27,4,6,9,3.5,'c'],[27,-4,6,9,3.5,'c'],[-4,-23,6,4,2.3,'l'],[4,23,6,4,2.3,'l']]
});

const PK_RULES=Object.freeze({prep:10000,grace:2200,round:65000});

function buildArena(spec) {
    const map=field(spec);
    const modules=[];
    const add=(x,y,z,w,h,d,color,top,style)=>modules.push(worldBox(x,y,z,w,h,d,color,top,style));
    const lit=spec.highlight;
    const plate=spec.crateTop;
    const dark=spec.wall;
    const bright=spec.trim;
    for(const direction of [-1,1]) {
        const z=direction*spec.home;
        const x=direction*spec.lane;
        add(x,0,z-direction*7,19,5.8,2.3,dark,bright,'blast');
        add(x-9.5,0,z+direction*.5,1.6,4.3,12,dark,bright,'blast');
        add(x+9.5,0,z+direction*.5,1.6,4.3,12,dark,bright,'blast');
        add(x,5.8,z-direction*7,19.2,.28,2.8,lit,plate);
        for(const side of [-1,1]) {
            add(x+side*9.6,0,z+direction*6,2.2,5.9,2.0,spec.crate,plate,'tower');
            add(x+side*9.6,5.9,z+direction*6,1.12,.55,1.12,lit,plate);
        }
        add(x,5.1,z+direction*6,19.5,.70,1.4,dark,bright,'beam');
    }
    const decor=[];
    const prop=(...args)=>decor.push(worldBox(...args));
    spec.signature({add,prop,lit,plate,dark,bright});
    map.boxes.push(...modules);
    return {...map,decor,groundMarks:spec.marks,accent:lit};
}

const pkMaps={
    harbor:buildArena({
        name:'潮汐貨港',info:'橘色門式吊車、雙排貨櫃與港邊裝卸線。',bound:54,home:41,lane:9,spawn:[9,41,0],
        wall:'#344954',trim:'#8db8b1',crate:'#216b6d',crateTop:'#78bcb2',rail:'#8c6642',highlight:'#ffb566',
        sky:['#182f4e','#6598ad','#efbb7d'],ground:['#7e9890','#4c6264','#2d434c'],mark:'#d9f2c48e',landscape:'docks',
        layout:[[-28,-23,8,15,5,'c'],[28,23,8,15,5,'c'],[4,-25,11,4.8,4.3,'c'],[-4,25,11,4.8,4.3,'c'],
            [-21,23,7,7,2.1,'l'],[21,-23,7,7,2.1,'l'],[-34,6,7,17,5.6,'c'],[34,-6,7,17,5.6,'c'],
            [0,0,16,6,6.4,'c'],[14,10,6,4,3.6,'r'],[-14,-10,6,4,3.6,'r'],
            [-25,-5,5,7,2,'l'],[25,5,5,7,2,'l'],[-40,26,9,11,4.7,'r'],[40,-26,9,11,4.7,'r'],
            [24,36,7,4,2,'l'],[-24,-36,7,4,2,'l']],
        marks:[[-40,-32,.43,64],[40,-32,.43,64],[-5,-18,10,.38],[-5,18,10,.38]],
        signature({add,prop,lit,dark,bright}) {
            for(const s of [-1,1]) {
                add(s*19,0,s*9,3,13.5,4,'#aa653c',lit,'rail');
                add(s*43,0,s*9,3,13.5,4,'#aa653c',lit,'rail');
                add(s*31,12.5,s*9,27,1.1,3,'#b67443',lit,'beam');
                prop(s*30,13.6,s*9,14,1.8,4,dark,bright,'tower');
                prop(s*32,7.7,s*9,.16,5.0,.16,'#d9c190',lit);
                prop(s*32,6.8,s*9,3.4,.75,1.25,'#b98151',lit,'beam');
                for(let i=0;i<4;i++) prop(s*49,0,s*11+i*6,.67,1.1,.67,'#86734a',lit);
            }
        }
    }),
    aurora:buildArena({
        name:'極光觀測站',info:'高架觀測艙與冰牆，兩側有長距離射線。',bound:61,home:47,lane:11,spawn:[11,47,0],
        wall:'#446983',trim:'#a6cadf',crate:'#537e9e',crateTop:'#adf0ef',rail:'#638ca7',ice:'#d5f4ff',highlight:'#9cfff4',
        sky:['#182b5b','#6588b7','#cde4f0'],ground:['#becdda','#829daf','#526c8a'],mark:'#efffffaa',landscape:'frost',
        layout:[[-31,25,8,18,6.3,'i'],[31,-25,8,18,6.3,'i'],[27,27,12,7,4.0,'c'],[-27,-27,12,7,4.0,'c'],
            [-10,24,5,6,2.2,'l'],[10,-24,5,6,2.2,'l'],[-40,-12,6,18,6.5,'i'],[40,12,6,18,6.5,'i'],
            [-19,-5,8,5,4.1,'r'],[19,5,8,5,4.1,'r'],[-35,4,7,6,2.2,'l'],[35,-4,7,6,2.2,'l'],
            [5,12,6,9,3.3,'c'],[-5,-12,6,9,3.3,'c'],[23,-38,8,7,4,'i'],[-23,38,8,7,4,'i']],
        marks:[[-10,-30,.32,60],[10,-30,.32,60],[-37,0,74,.24],[-29,-19,6,.33],[23,19,6,.33]],
        signature({add,prop,lit,dark,bright}) {
            add(-7.7,0,0,5.9,11.1,9.3,dark,bright,'tower');
            add(7.7,0,0,5.9,11.1,9.3,dark,bright,'tower');
            add(0,8.2,0,19,3.6,7.3,'#4e8198',lit,'glass');
            prop(0,12.4,0,13,.72,2.4,'#436984',lit,'beam');
            for(const s of [-1,1]) {
                prop(s*6,11.7,0,.32,5.9,.32,bright,lit);
                prop(s*6,17.4,0,.7,.42,.7,lit,'#f4fff4');
                prop(s*51,0,s*14,2.3,15,2.3,dark,bright,'tower');
                for(let k=0;k<4;k++) prop(s*(49+k*2.4),13.1,s*14,1.8,.26,5.9,'#385f81',lit,'glass');
            }
        }
    }),
    forge:buildArena({
        name:'熾岩工廠',info:'高爐、冷卻管與迴轉近巷，適合短距離埋伏。',bound:57,home:44,lane:8,spawn:[8,44,0],
        wall:'#533d43',trim:'#cc8b63',crate:'#88503e',crateTop:'#dca571',rail:'#684942',highlight:'#ff8c52',
        sky:['#252134','#805158','#ffc088'],ground:['#926d62','#66474b','#3c2938'],mark:'#ffb575a4',landscape:'mine',
        layout:[[-19,-31,7,13,5.4,'r'],[19,31,7,13,5.4,'r'],[-28,24,14,6,5,'c'],[28,-24,14,6,5,'c'],
            [-7,16,15,5,5,'r'],[7,-16,15,5,5,'r'],[-30,-9,7,16,7,'r'],[30,9,7,16,7,'r'],
            [-12,-4,6,5,2.1,'l'],[12,4,6,5,2.1,'l'],[0,0,6.4,7,5.4,'t'],[42,-2,6,8,3.9,'c'],[-42,2,6,8,3.9,'c'],
            [-44,-30,9,11,5.8,'r'],[44,30,9,11,5.8,'r'],[-22,37,6,5,2.1,'l'],[22,-37,6,5,2.1,'l']],
        marks:[[-33,-39,1.55,78],[31.5,-39,1.55,78],[-25,-1.7,50,.21],[-25,1.7,50,.21]],
        signature({add,prop,lit,dark,bright}) {
            for(const s of [-1,1]) {
                const x=s*19,z=s*10;
                add(x,0,z,7.6,10,8.4,dark,bright,'furnace');
                add(x,10,z,5,4,5,'#694949',lit,'furnace');
                add(x,14,z,2.6,5.3,2.6,'#7c514a',lit,'beam');
                prop(x,19.33,z,3.1,.28,3.1,lit,'#ffd58e');
                prop(x+s*7,8.6,z,13,1.5,2.8,'#79544b',bright,'beam');
                for(let k=0;k<5;k++) prop(x+s*(3.5+k*1.65),8.49,z,.22,1.8,3.12,lit,bright);
                prop(s*36,.03,s*28,3.4,.06,9,lit,'#ffd18b');
            }
        }
    }),
    canopy:buildArena({
        name:'翡翠遺跡',info:'苔石拱門、階壇與樹蔭迴廊，路線交錯。',bound:53,home:40,lane:10,spawn:[10,40,0],
        wall:'#46584f',trim:'#a5a986',crate:'#6b7760',crateTop:'#b8c694',rail:'#6b7755',highlight:'#c9e79c',
        sky:['#224440','#7caf8e','#f4d6a2'],ground:['#a0ac81','#657952','#3a5847'],mark:'#eff2ba73',landscape:'canopy',
        layout:[[-30,-21,8,18,5.6,'r'],[30,21,8,18,5.6,'r'],[-17,17,12,5,4.4,'r'],[17,-17,12,5,4.4,'r'],
            [18,27,5,7,2.2,'l'],[-18,-27,5,7,2.2,'l'],[8,10,7,8,5.9,'t'],[-8,-10,7,8,5.9,'t'],
            [27,2,6,10,4.4,'r'],[-27,-2,6,10,4.4,'r'],[0,0,8,8,3.8,'r'],
            [35,-23,8,9,5.2,'r'],[-35,23,8,9,5.2,'r'],[-9,27,6,4,2,'l'],[9,-27,6,4,2,'l']],
        marks:[[-21,-25,.2,50],[21,-25,.2,50],[-21,-25,42,.25],[-21,25,42,.25]],
        signature({add,prop,lit,dark,bright}) {
            for(const s of [-1,1]) {
                const x=s*19,z=s*8;
                add(x-4,0,z,2.8,7,3.6,dark,bright,'ruin');
                add(x+4,0,z,2.8,7,3.6,dark,bright,'ruin');
                add(x,6.7,z,11.3,1.55,3.9,'#778461','#bac69a','ruin');
                add(x,8.25,z,6.4,1.32,2.6,'#6c7d54',lit,'ruin');
                prop(x,9.56,z,2.3,.54,2.3,lit,'#e2f2b2');
                add(s*45,0,s*11,2.1,10,2.1,'#615340','#a38d69','ruin');
                for(let layer=0;layer<3;layer++) {
                    prop(s*45,8+layer*1.65,s*11,8.8-layer*1.8,2.2,8.8-layer*1.42,'#4f7553','#a2c275','leaves');
                }
                for(let k=0;k<3;k++) add(s*35,0,s*34+k*2.8,5.2,.32+k*.34,2.8,'#758568',bright,'ruin');
            }
        }
    }),
    skyline:buildArena({
        name:'霓虹天台',info:'通風設備、發光天橋與寬窄交錯的屋頂通道。',bound:64,home:50,lane:13,spawn:[13,50,0],
        wall:'#303856',trim:'#777aaf',crate:'#594c88',crateTop:'#bb9ee9',rail:'#3b5276',highlight:'#cb9aff',
        sky:['#0e173a','#3e4b84','#a479bd'],ground:['#8292aa','#4e5c80','#2c3657'],mark:'#c4acff9e',landscape:'skyline',
        layout:[[-38,-24,8,16,5.5,'t'],[38,24,8,16,5.5,'t'],[-27,35,12,6,4.7,'c'],[27,-35,12,6,4.7,'c'],
            [6,-31,8,6,2,'l'],[-6,31,8,6,2,'l'],[-17,22,5,10,3.8,'r'],[17,-22,5,10,3.8,'r'],
            [-23,-6,10,8,4.6,'c'],[23,6,10,8,4.6,'c'],[4,14,8,6,5.4,'t'],[-4,-14,8,6,5.4,'t'],
            [-43,1,5,13,5.2,'r'],[43,-1,5,13,5.2,'r'],[-31,-41,6,6,2.2,'l'],[31,41,6,6,2.2,'l']],
        marks:[[-52,-40,.34,80],[52,-40,.34,80],[-14,-19,28,.27],[-14,19,28,.27],[-3,-3,6,.26],[-3,3,6,.26]],
        signature({add,prop,lit,dark,bright}) {
            for(const s of [-1,1]) {
                add(s*10,0,0,4.8,10,5.4,dark,bright,'tower');
                add(s*47,0,s*18,8,7.3,8,'#39496d',bright,'vent');
                add(s*47,7.3,s*18,5,1.2,5.2,'#5d6193',lit,'vent');
                prop(s*47,8.5,s*18,.23,6,.26,bright,lit);
                prop(s*47,14.5,s*18,.62,.35,.62,lit,'#ffffff');
            }
            add(0,7.0,0,25,2.3,5.6,'#574e87',lit,'glass');
            prop(0,9.4,0,18,.20,2.6,'#77a7d9',lit,'beam');
            prop(0,.03,0,13,.04,6,'#765ba9','#906fc8');
        }
    })
};

function spawnInArena(map,side,round) {
    const sign=(side==='h'?1:-1)*(round%2===1?1:-1);
    return {x:sign*map.lane,y:2.5,z:sign*map.home,a:sign===1?0:Math.PI};
}

function chosenArena(id) {
    return pkMaps[id] || pkMaps.harbor;
}

function packKit(kit) {
    return {a:kit.guns[0],b:kit.guns[1],c:kit.guns[2],d:kit.guns[3],m0:kit.mods[0],m1:kit.mods[1],m2:kit.mods[2]};
}

function unpackKit(kit) {
    const fallback=kits.balanced;
    const guns=['a','b','c','d'].map((key,i)=>slots[i].options.includes(kit?.[key])?kit[key]:fallback.guns[i]);
    const mods=['m0','m1','m2'].map((key,i)=>Object.hasOwn(modifications,kit?.[key])?kit[key]:fallback.mods[i]);
    return {guns,mods};
}

function weaponsFromKit(kit) {
    return kit.guns.slice(0,3).map((id,i)=>({
        ...modifications[kit.mods[i]].apply(gunLibrary[id]),modification:kit.mods[i]
    }));
}

const classicMap = {...arenaMap, name:'經典峽谷', boxes:canyonCover, bound:25, spawn:[-4.3,22.5,-.24], landscape:'classic'};

function pickMap(mode) {
    if (mode==='survival') return maps[state.mapID];
    return mode==='classic' ? classicMap : chosenArena(state.pkMap);
}

let savedKit = {guns:[...kits.balanced.guns],mods:[...kits.balanced.mods]};
try {
    const read = JSON.parse(localStorage.getItem('blockman_arsenal_loadout') || 'null');
    if (read && slots.every((slot,i)=>slot.options.includes(read.guns?.[i])) &&
        [0,1,2].every(i=>Object.hasOwn(modifications,read.mods?.[i]))) savedKit = read;
} catch {}
let draft = null;
let briefDeadline = 0;
let onlineBrief = null;
let briefLocked = false;
let displayedSecond = -1;
let selectedGadget = null;
let gadgetCharges = 0;
let pendingCapture = false;

function buttonOption(label, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'option';
    button.textContent = label;
    button.addEventListener('click',action);
    return button;
}

function updateMenuOptions() {
    const isMenu = state.screen === 'menu';
    el('options').hidden = !isMenu || state.mode==='classic';
    el('difficulty-controls').hidden = state.mode !== 'duel';
    el('pk-map-controls').hidden=state.mode!=='duel';
    el('pk-map-help').textContent=chosenArena(state.pkMap).info;
    [...el('pk-map-options').children].forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.map===state.pkMap)));
    el('map-controls').hidden = state.mode !== 'survival';
    el('configure-btn').hidden = !isMenu || state.mode !== 'survival';
    el('difficulty-help').textContent = botProfiles[state.difficulty].text;
    el('map-help').textContent = maps[state.mapID].info;
    [...el('difficulty-options').children].forEach((button,i)=>button.setAttribute('aria-pressed',String(i===state.difficulty)));
    [...el('map-options').children].forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.map===state.mapID)));
}

difficulty.forEach((level,index)=> {
    el('difficulty-options').append(buttonOption(level.name,()=>{
        state.difficulty=index;
        updateMenuOptions();
    }));
});
Object.entries(maps).forEach(([id,map])=>{
    const button=buttonOption(map.name,()=>{
        state.mapID=id;
        updateMenuMode('survival');
    });
    button.dataset.map=id;
    el('map-options').append(button);
});

Object.entries(pkMaps).forEach(([id,map])=>{
    const button=buttonOption(map.name,()=>{
        state.pkMap=id;
        updateMenuMode('duel');
    });
    button.dataset.map=id;
    el('pk-map-options').append(button);
});

function formatSlot(index) {
    const library = index===3 ? gadgets : gunLibrary;
    const item = library[draft.guns[index]];
    const mod = index===3 ? null : modifications[draft.mods[index]];
    const summary = el(`slot-summary-${index}`);
    if (!mod) {
        summary.textContent = item.summary;
        return;
    }
    const gun = mod.apply(item);
    summary.textContent = `傷害 ${gun.damage}${gun.pellets>1 ? `×${gun.pellets}` : ''} · ${gun.magSize} 發 · 換彈 ${gun.reloadTime.toFixed(2)} 秒`;
    summary.title = item.summary + '　' + mod.summary;
}

function fillSelect(select, entries) {
    for (const [id,label] of entries) {
        const option = document.createElement('option');
        option.value = id;
        option.textContent = label;
        select.append(option);
    }
}

for(const [id,kit] of Object.entries(kits)) {
    const button=buttonOption(kit.name,()=>{
        draft={guns:[...kit.guns],mods:[...kit.mods]};
        updateDraft();
    });
    button.dataset.kit=id;
    el('kit-options').append(button);
}

slots.forEach((slot,index)=>{
    const card = document.createElement('div');
    card.className='slot-card';
    const label=document.createElement('label');
    label.htmlFor=`slot-${index}`;
    label.textContent=`${index+1}　${slot.name}`;
    const select=document.createElement('select');
    select.id=label.htmlFor;
    fillSelect(select,slot.options.map(id=>[id,(index===3 ? gadgets : gunLibrary)[id].name]));
    select.addEventListener('change',()=>{
        draft.guns[index]=select.value;
        updateDraft();
    });
    card.append(label,select);
    if(index<3) {
        const modify=document.createElement('select');
        modify.id=`modify-${index}`;
        modify.setAttribute('aria-label',`${slot.name}的改裝`);
        fillSelect(modify,Object.entries(modifications).map(([id,item])=>[id,item.name]));
        modify.addEventListener('change',()=>{
            draft.mods[index]=modify.value;
            updateDraft();
        });
        card.append(modify);
    }
    const note=document.createElement('p');
    note.id=`slot-summary-${index}`;
    card.append(note);
    el('slot-grid').append(card);
});

function updateDraft() {
    slots.forEach((slot,index)=>{
        el(`slot-${index}`).value=draft.guns[index];
        if (index < 3) el(`modify-${index}`).value=draft.mods[index];
        formatSlot(index);
    });
    if(onlineBrief && !briefLocked) onlineBrief.change(packKit(draft));
    for(const button of el('kit-options').children) {
        const kit=kits[button.dataset.kit];
        const matches=kit.guns.every((value,index)=>value===draft.guns[index]) && kit.mods.every((value,index)=>value===draft.mods[index]);
        button.setAttribute('aria-pressed',String(matches));
    }
}

function setBriefLocked(locked) {
    briefLocked=locked;
    for(const item of document.querySelectorAll('#slot-grid select,#kit-options button')) item.disabled=locked;
    el('brief-confirm').disabled=locked;
}
function openBriefing(timed,remote=null) {
    onlineBrief=remote;
    setBriefLocked(false);
    draft={guns:[...savedKit.guns],mods:[...savedKit.mods]};
    state.screen=timed?'briefing':'editor';
    state.paused=false;
    briefDeadline=timed ? (remote ? remote.deadline() : performance.now()+PK_RULES.prep) : 0;
    displayedSecond=-1;
    el('brief-title').textContent=remote || state.mode==='duel' ? 'PK 配裝' : timed ? '出擊配裝' : '編輯 PvE 配裝';
    el('brief-note').textContent=remote ? `${activeMap.name} · 雙方同步倒數，時間到自動採用目前裝備。` : timed ? '時間到會用目前的配裝出擊。' : '先配好三把槍與一件道具，下次出擊時可以直接使用。';
    el('brief-clock').hidden=!timed;
    el('brief-progress').hidden=!timed;
    el('brief-cancel').textContent=remote?'離開對局':'返回';
    el('brief-confirm').textContent=remote?'確認裝備':timed?'確認出擊':'儲存配裝';
    updateDraft();
    updateScreen();
    tickBriefing(performance.now());
    el('brief-confirm').focus({preventScroll:true});
}
function rememberDraft() {
    savedKit={guns:[...draft.guns],mods:[...draft.mods]};
    try {localStorage.setItem('blockman_arsenal_loadout',JSON.stringify(savedKit));} catch {}
}
function closeBriefing(confirmed,userGesture=false) {
    if(!['briefing','editor'].includes(state.screen)) return;
    if(onlineBrief) {
        if(!confirmed) {
            onlineBrief.cancel();
            return;
        }
        rememberDraft();
        onlineBrief.change(packKit(draft));
        setBriefLocked(true);
        el('brief-note').textContent='配裝已確認。倒數結束後開戰。';
        return;
    }
    const launch=state.screen==='briefing' && confirmed;
    if(confirmed) rememberDraft();
    briefDeadline=0;
    if(!launch) {
        goToMenu();
        return;
    }
    unlockAudio();
    startMatch();
    pendingCapture=!mobile && !userGesture;
    updateScreen();
    if(userGesture) lockMouse();
    else if(pendingCapture) showToast('點一下戰場啟用滑鼠瞄準');
}
function finishOnlineBrief() {
    if(onlineBrief && draft) rememberDraft();
    onlineBrief=null;
    briefDeadline=0;
    setBriefLocked(false);
}
function tickBriefing(now) {
    if(!briefDeadline || state.screen!=='briefing') return;
    const remaining=Math.max(0,onlineBrief ? onlineBrief.deadline()-onlineBrief.now() : briefDeadline-now);
    const seconds=Math.ceil(remaining/1000);
    if(displayedSecond!==seconds) {
        displayedSecond=seconds;
        el('brief-clock').textContent=seconds ? `${seconds} 秒` : '即將出擊';
    }
    el('brief-bar').style.transform=`scaleX(${clamp(remaining/PK_RULES.prep,0,1)})`;
    if(remaining===0) {
        if(onlineBrief) setBriefLocked(true);
        else closeBriefing(true);
    }
}
function equipMatchKit(assigned=null) {
    const custom=state.mode!=='classic';
    const kit=assigned || savedKit;
    const options=custom ? weaponsFromKit(kit) : legacyWeaponSpecs.map(gun=>({...gun}));
    selectedGadget=custom ? {...gadgets[kit.guns[3]],id:kit.guns[3],gadget:true,model:'gadget',automatic:false,zoomFov:70} : null;
    if(selectedGadget) options.push(selectedGadget);
    weapons.splice(0,weapons.length,...options);
    gadgetCharges=custom?1:0;
    for(let i=0;i<4;i++) {
        const button=el(`w-${i}`);
        button.hidden=i>=options.length;
        if(!options[i]) continue;
        button.textContent=`${i+1} ${options[i].short}`;
        button.setAttribute('aria-label',`${i+1} ${options[i].name}`);
    }
}

el('configure-btn').addEventListener('click',()=>openBriefing(false));
el('brief-cancel').addEventListener('click',()=>closeBriefing(false));
el('brief-confirm').addEventListener('click',()=>closeBriefing(true,true));

function rayIntersectsBox(ox, oy, oz, dx, dy, dz, box, maxDist) {
    const minX = box.x - box.w / 2, maxX = box.x + box.w / 2;
    const minY = box.y, maxY = box.y + box.h;
    const minZ = box.z - box.d / 2, maxZ = box.z + box.d / 2;

    let tmin = 0, tmax = maxDist;
    const axes = [
        [ox, dx, minX, maxX],
        [oy, dy, minY, maxY],
        [oz, dz, minZ, maxZ]
    ];
    for (const [o, d, bmin, bmax] of axes) {
        if (Math.abs(d) < 1e-6) {
            if (o < bmin || o > bmax) return null;
        } else {
            let t1 = (bmin - o) / d;
            let t2 = (bmax - o) / d;
            if (t1 > t2) [t1, t2] = [t2, t1];
            tmin = Math.max(tmin, t1);
            tmax = Math.min(tmax, t2);
            if (tmin > tmax) return null;
        }
    }
    return tmin;
}

function spawnPickup(x, z) {
    if (Math.random() > 0.65) return; // 65% 機率掉落
    const type = Math.random() < 0.5 ? 'medkit' : 'ammo';
    pickups.push({
        x, z, type,
        phase: Math.random() * Math.PI * 2,
        life: 25
    });
}

function getCameraForward(yaw, pitch) {
    const cp = Math.cos(pitch);
    return {
        x: Math.sin(yaw) * cp,
        y: Math.sin(pitch),
        z: -Math.cos(yaw) * cp
    };
}

function obstructed(x, y, z, radius) {
    return obstacles.some(box =>
        y < box.y + box.h - .025 && y + 2.63 > box.y + .025 &&
        Math.abs(box.x - x) < box.w / 2 + radius &&
        Math.abs(box.z - z) < box.d / 2 + radius
    );
}

function moveEntity(entity, dx, dz, radius, feet = 0) {
    const x = clamp(entity.x + dx, -arenaBound, arenaBound);
    const z = clamp(entity.z + dz, -arenaBound, arenaBound);
    if (!obstructed(x, feet, entity.z, radius)) entity.x = x;
    if (!obstructed(entity.x, feet, z, radius)) entity.z = z;
}

function coverDistance(x, y, z, direction, limit, boxes = obstacles) {
    let nearest = limit;
    for (const box of boxes) {
        const hit = rayIntersectsBox(x, y, z, direction.x, direction.y, direction.z, box, nearest);
        if (hit !== null && hit < nearest) nearest = hit;
    }
    return nearest;
}

function horizontalDirection(x, z, targetX, targetZ) {
    const dx = targetX - x, dz = targetZ - z;
    const distance = Math.hypot(dx, dz);
    return {x: distance ? dx / distance : 0, y: 0, z: distance ? dz / distance : 0, distance};
}

let navCover = [];
const navCache=new WeakMap();
function walkable(from, to) {
    const dir = horizontalDirection(from.x, from.z, to.x, to.z);
    return coverDistance(from.x, 1, from.z, dir, dir.distance, navCover) >= dir.distance - .001;
}

function setMap(mode) {
    activeMap=pickMap(mode);
    obstacles=activeMap.boxes;
    arenaBound=activeMap.bound-.8;
    if(mode==='online') return;
    const cached=navCache.get(activeMap);
    if(cached) {
        ({cover:navCover,points:navPoints,edges:navEdges}=cached);
        return;
    }
    navCover=obstacles.filter(box=>box.y<.8 && box.h>1).map(box=>({...box,w:box.w+1.65,d:box.d+1.65}));
    navPoints = [];
    for (const box of navCover) {
        if (box.style === 'wall') continue;
        for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
                const point = {x: box.x + sx * (box.w / 2 + .2), z: box.z + sz * (box.d / 2 + .2)};
                if (Math.abs(point.x) < arenaBound && Math.abs(point.z) < arenaBound && !obstructed(point.x, 0, point.z, .92)) {
                    navPoints.push(point);
                }
            }
        }
    }
    navEdges = navPoints.map((from, i) => navPoints.flatMap((to, j) =>
        i !== j && walkable(from, to) ? [{index: j, distance: Math.hypot(to.x - from.x, to.z - from.z)}] : []
    ));
    navCache.set(activeMap,{cover:navCover,points:navPoints,edges:navEdges});
}

function nextWaypoint(from, to) {
    const distances = new Float64Array(navPoints.length).fill(Infinity);
    const first = new Int16Array(navPoints.length).fill(-1);
    const visited = new Uint8Array(navPoints.length);
    for (let i = 0; i < navPoints.length; i++) {
        if (!walkable(from, navPoints[i])) continue;
        distances[i] = Math.hypot(navPoints[i].x - from.x, navPoints[i].z - from.z);
        first[i] = i;
    }
    let best = Infinity, route = null;
    for (let step = 0; step < navPoints.length; step++) {
        let index = -1, smallest = best;
        for (let i = 0; i < distances.length; i++) {
            if (!visited[i] && distances[i] < smallest) {
                index = i;
                smallest = distances[i];
            }
        }
        if (index === -1) break;
        visited[index] = 1;
        const point = navPoints[index];
        const total = smallest + Math.hypot(point.x - to.x, point.z - to.z);
        if (total < best && walkable(point, to)) {
            best = total;
            route = navPoints[first[index]];
        }
        for (const edge of navEdges[index]) {
            const candidate = smallest + edge.distance;
            if (candidate < distances[edge.index]) {
                distances[edge.index] = candidate;
                first[edge.index] = first[index];
            }
        }
    }
    return route;
}

function newEnemy(x, z, hp, speed, role) {
    return {x,z,hp,maxHp:hp,speed,role,age:Math.random()*6,hitFlash:0,attack:0,windup:0,
        pathRefresh:0,waypoint:null, yaw:Math.PI, lift:0, jumpV:0, slide:0, dodge:0, dodgeX:0, dodgeZ:0,
        sidestep:Math.random()<.5?-1:1, rhythm:0, recover:0, slash:0, shotFlash:0, stun:0, stride:0};
}

function spawnWave() {
    const count=Math.min(5+player.wave,24);
    for(let i=0;i<count;i++) {
        const role=i%6===4 ? 'gunner' : i%6===5 ? 'sniper' : 'runner';
        const spec=enemyClasses[role];
        const phase=2*Math.PI*i/count+Math.random()*.24;
        const base=role==='sniper' ? 48 : role==='gunner' ? 33 : 25;
        let spawn=null;
        for(let attempt=0;attempt<40;attempt++) {
            const angle=phase+attempt*.72;
            const radius=base+Math.random()*11+Math.floor(attempt/8)*4;
            const x=clamp(player.x+Math.cos(angle)*radius,-arenaBound+2,arenaBound-2);
            const z=clamp(player.z+Math.sin(angle)*radius,-arenaBound+2,arenaBound-2);
            const separate=enemies.every(enemy=>Math.hypot(enemy.x-x,enemy.z-z)>3.5);
            if(separate && !obstructed(x,0,z,.95) && Math.hypot(player.x-x,player.z-z)>16) {
                spawn={x,z};
                break;
            }
        }
        if(!spawn) {
            const point=navPoints.find(point=>Math.hypot(player.x-point.x,player.z-point.z)>17 &&
                enemies.every(enemy=>Math.hypot(enemy.x-point.x,enemy.z-point.z)>3.5));
            if(!point) continue;
            spawn=point;
        }
        const enemy=newEnemy(spawn.x,spawn.z,spec.hp+Math.min((player.wave-1)*8,78),spec.speed+Math.min((player.wave-1)*.21,2.4),role);
        enemy.attack=.8+Math.random()*.7;
        enemies.push(enemy);
    }
    updateMatchHud();
}

function startRound() {
    state.phase = 'ready';
    state.phaseTime = 2.15;
    state.countdown = null;
    state.time = state.mode==='duel'?PK_RULES.round/1000:ROUND_SECONDS;
    state.spawnGrace=0;
    el('spawn-protection').hidden=true;
    enemies.length = 0;
    pickups.length = 0;
    const side = state.round % 2 === 1 ? 1 : -1;
    const lane = state.round % 4 < 2 ? -1 : 1;
    const classic=state.mode==='classic';
    const level=difficulty[state.difficulty];
    const home=classic?{x:3.6*side*lane,z:20.6*side,a:side===1?0:Math.PI}:spawnInArena(activeMap,'h',state.round);
    const away=classic?{x:6.7*side*lane,z:-18.6*side}:spawnInArena(activeMap,'g',state.round);
    resetPlayer(home.x,home.z,home.a);
    if(!classic) gadgetCharges=1;
    updateAmmoHud();
    const rival=newEnemy(away.x,away.z,100,classic?6.3+Math.min(state.round*.11,.6):level.speed,'duelist');
    rival.attack=classic ? .85 : botProfiles[state.difficulty].aim;
    rival.yaw=side===1 ? Math.PI : 0;
    enemies.push(rival);
    updateMatchHud();
    el('dash-bar').style.transform = 'scaleX(1)';
    el('dash-state').textContent = '就緒';
    showRound('3', '準備決鬥');
}

function startMatch() {
    Object.assign(state, {
        screen: 'match', paused: false, phase: 'fight', phaseTime: 0, round: 1, wins: 0, losses: 0,
        time: ROUND_SECONDS, elapsed: 0, shots: 0, hits: 0, kills: 0, summary: null, shield:0
    });
    resetInput();
    setMap(state.mode);
    pendingCapture=false;
    equipMatchKit();
    player.score = 0;
    player.wave = 1;
    enemies.length = 0;
    pickups.length = 0;
    selectWeapon(0, true);
    if (isDuel()) {
        toggleAutoFire(false);
        startRound();
    } else {
        resetPlayer(...activeMap.spawn);
        spawnWave();
        state.phase='ready';
        state.phaseTime=2.1;
        state.countdown=null;
        showRound('3','第 1 波即將開始');
    }
    el('threat-status').hidden=true;
    updateMatchHud();
}

function finishRound(result, reason) {
    if (state.phase !== 'fight') return;
    state.phase = 'between';
    state.phaseTime = 2.2;
    if (result === 'win') state.wins++;
    if (result === 'lose') state.losses++;
    setScope(false);
    triggerHeld = false;
    reloadLeft = 0;
    updateAmmoHud();
    updateMatchHud();
    const title = result === 'win' ? '回合勝利' : result === 'lose' ? '回合失利' : '回合平手';
    showRound(title, reason, result === 'lose' ? 'var(--amber)' : 'var(--mint)');
    if (result !== 'draw') playSound(result);
}

function finishMatch(title) {
    state.summary = title;
    state.screen = 'results';
    state.paused = false;
    requestedLock = false;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    resetInput();
    showRound();
    updateScreen();
}

function hurtPlayer(damage) {
    if(state.mode==='duel' && state.spawnGrace>0) return;
    if (!fighting()) return;
    if(state.shield>0) damage=Math.max(1,Math.round(damage*.35));
    player.hp = Math.max(0, player.hp - damage);
    damageTimer = .28;
    updateVitals();
    if (player.hp > 0) return;
    if (isDuel()) finishRound('lose', '電腦對手拿下一分');
    else {
        recordScore();
        playSound('lose');
        finishMatch('挑戰結束');
    }
}

function addSparks(x, y, z, color, count) {
    for (let i = 0; i < count; i++) {
        const life = .15 + Math.random() * .22;
        sparks.push({
            x, y, z, color, life, duration: life,
            vx: (Math.random() - .5) * 5.5, vy: .8 + Math.random() * 4, vz: (Math.random() - .5) * 5.5
        });
    }
}

function shoot() {
    if(window.BlockmanBattle?.active) return window.BlockmanBattle.fire();
    if(state.mode==='duel' && state.spawnGrace>0) return;
    if (!fighting() || reloadLeft > 0 || equipLeft > 0 || shotDelay > 0) return;
    const weapon = currentWeapon();
    if(weapon.gadget) {
        useGadget();
        return;
    }
    if (weapon.mag <= 0) {
        shotDelay = .20;
        if (weapon.reserve > 0) reloadWeapon();
        else {
            playSound('empty');
            showToast('彈藥用完，切換武器', weapon.color);
        }
        return;
    }

    shotDelay = weapon.cooldown;
    state.shots++;
    weapon.mag--;
    updateAmmoHud();
    playSound(weapon.sound);
    const spread = weapon.spread * (isScoped ? .36 : 1) * (1 + moving * .35 + (player.canJump ? 0 : .25));
    let totalDamage = 0, headHit = false, defeated = false;
    const shotHits=new Map();

    for (let pellet = 0; pellet < weapon.pellets; pellet++) {
        const jitter=pellet===0 && (weapon.automatic===false || state.mode==='classic') ? 0 : spread;
        const direction = getCameraForward(
            player.yaw + (Math.random() - .5) * jitter,
            player.pitch + recoilPitch + (Math.random() - .5) * jitter
        );
        let distance = coverDistance(player.x, player.y, player.z, direction, weapon.range);
        const floor = direction.y < -.0001 ? -player.y / direction.y : Infinity;
        distance = Math.min(distance, floor);
        let target = null, headshot = false;

        for (const enemy of enemies) {
            const pose=enemyPose(enemy);
            const boxes=[
                {x:enemy.x,y:pose.base+2.37*pose.scale,z:enemy.z,w:1.15,h:1.1*pose.scale,d:1.15},
                {x:enemy.x,y:pose.base+.12,z:enemy.z,w:1.85,h:2.25*pose.scale,d:1.45}
            ];
            for (let part = 0; part < boxes.length; part++) {
                const hit = rayIntersectsBox(player.x, player.y, player.z, direction.x, direction.y, direction.z, boxes[part], distance);
                if (hit === null || hit >= distance) continue;
                distance = hit;
                target = enemy;
                headshot = part === 0;
            }
        }

        const x = player.x + direction.x * distance;
        const y = player.y + direction.y * distance;
        const z = player.z + direction.z * distance;
        if (pellet < 4 || target) tracers.push({x, y, z, color: weapon.color, life: .10});
        if (!target) {
            if (pellet < 3 && distance < weapon.range - .1) addSparks(x, y, z, '#f4cc91', 3);
            continue;
        }
        let damage = weapon.damage;
        if (weapon.model === 'shotgun') damage *= clamp(1.13 - distance * .026, .34, 1);
        damage = Math.round(damage * (headshot ? 1.55 : 1));
        const actual=Math.min(damage,target.hp);
        target.hp=Math.max(0,target.hp-damage);
        target.hitFlash=.11;
        const prior=shotHits.get(target);
        shotHits.set(target,{damage:(prior?.damage || 0)+actual,head:headshot || !!prior?.head});
        totalDamage+=actual;
        headHit ||= headshot;
        if (pellet < 3) addSparks(x, y, z, headshot ? '#ffd081' : '#d4fff2', 5);

        if (target.hp <= 0) {
            defeated = true;
            state.kills++;
            enemies.splice(enemies.indexOf(target), 1);
            addSparks(target.x, 1.7, target.z, '#ffa36f', 12);
            if (state.mode === 'survival') {
                spawnPickup(target.x, target.z);
                player.score += headshot ? 150 : 100;
                recordScore();
                updateMatchHud();
            }
        }
    }

    recoilOffset = Math.min(recoilOffset + weapon.recoilKick, 45);
    recoilPitch = Math.min(recoilPitch + weapon.recoilPitch * (isScoped ? .76 : 1), .105);
    muzzleFlash = .055;
    if (totalDamage) {
        for(const [enemy, impact] of shotHits) showHitHealth(enemy,impact.damage,impact.head);
        state.hits++;
        hitTimer = defeated ? .25 : .17;
        el('hit-marker').style.color = defeated ? '#ff9077' : headHit ? '#ffd080' : '#eefff8';
        playSound(defeated ? 'kill' : headHit ? 'head' : 'hit');
        if (headHit && !defeated) showToast(`爆頭 · ${totalDamage} 傷害`, '#ffc578');
    }
    if (isDuel() && defeated) {
        finishRound('win', headHit ? '爆頭擊倒對手' : '擊倒對手');
    } else if (weapon.mag === 0 && weapon.reserve > 0) {
        reloadWeapon();
    }
}

function fireClassic(enemy, distance) {
    const originY = 1.85;
    const feet = player.y - EYE_HEIGHT;
    const error = (.33 + distance * .028) * (moving > .45 ? 1.42 : 1) * (player.dashLeft > 0 ? 1.65 : 1);
    const yaw = Math.atan2(player.x - enemy.x, enemy.z - player.z);
    const pitch = Math.atan2(feet + 1.63 - originY, distance);
    const direction = getCameraForward(
        yaw + (Math.random() - .5) * error * 2.9 / Math.max(2, distance),
        pitch + (Math.random() - .5) * error * 1.85 / Math.max(2, distance)
    );
    let limit = coverDistance(enemy.x, originY, enemy.z, direction, 70);
    if (direction.y < -.0001) limit = Math.min(limit, -originY / direction.y);
    const hitbox = {x: player.x, y: feet, z: player.z, w: 1.46, h: 2.63, d: 1.46};
    const hit = rayIntersectsBox(enemy.x, originY, enemy.z, direction.x, direction.y, direction.z, hitbox, limit);
    const end = hit === null ? limit : hit;
    tracers.push({
        from: {x: enemy.x, y: originY, z: enemy.z},
        x: enemy.x + direction.x * end, y: originY + direction.y * end, z: enemy.z + direction.z * end,
        color: '#ff9965', life: .15
    });
    playSound('enemy');
    if (hit !== null) hurtPlayer(enemy.role === 'duelist' ? Math.min(15 + Math.floor(state.round / 2), 21) : 10);
}

function updateClassic(enemy, dt) {
    enemy.age += dt;
    enemy.shotFlash=Math.max(0,enemy.shotFlash-dt);
    enemy.yaw=Math.atan2(player.x-enemy.x,enemy.z-player.z);
    enemy.stride+=dt*8;
    enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
    enemy.attack = Math.max(0, enemy.attack - dt);
    const toPlayer = horizontalDirection(enemy.x, enemy.z, player.x, player.z);
    const distance = toPlayer.distance;
    const ranged = enemy.role !== 'runner';
    const aimHeight = player.y - .52;
    const shotLength = Math.hypot(distance, aimHeight - 1.85);
    const aimDir = {x: toPlayer.x * distance / (shotLength || 1), y: (aimHeight - 1.85) / (shotLength || 1), z: toPlayer.z * distance / (shotLength || 1)};
    const visible = ranged && distance < (enemy.role === 'duelist' ? 34 : 22)
        && coverDistance(enemy.x, 1.85, enemy.z, aimDir, shotLength) >= shotLength - .01;

    if (visible) {
        if (enemy.windup > 0) {
            enemy.windup -= dt;
            if (enemy.windup <= 0) {
                enemy.shotFlash=.11;
                fireClassic(enemy,distance);
                enemy.attack = (enemy.role === 'duelist' ? .54 : 1.45) + Math.random() * .30;
            }
        } else if (enemy.attack === 0) {
            enemy.windup = enemy.role === 'duelist' ? .37 : .52;
        }
    } else {
        enemy.windup = 0;
    }
    if (!fighting()) return;

    let move = toPlayer;
    let speed = enemy.speed;
    if (visible && distance < 19) {
        const side = Math.sin(enemy.age * 1.75) > 0 ? .78 : -.78;
        const push = distance > 13 ? .62 : distance < 7 ? -.7 : .05;
        move = {x: toPlayer.x * push - toPlayer.z * side, z: toPlayer.z * push + toPlayer.x * side};
        if (enemy.windup > 0) speed *= .56;
    } else if (!walkable(enemy, player)) {
        enemy.pathRefresh -= dt;
        if (enemy.pathRefresh <= 0 || (enemy.waypoint && Math.hypot(enemy.x - enemy.waypoint.x, enemy.z - enemy.waypoint.z) < .55)) {
            enemy.pathRefresh = .52 + Math.random() * .23;
            enemy.waypoint = nextWaypoint(enemy, player);
        }
        if (enemy.waypoint) move = horizontalDirection(enemy.x, enemy.z, enemy.waypoint.x, enemy.waypoint.z);
        else if (obstructed(enemy.x + toPlayer.x, 0, enemy.z + toPlayer.z, .75)) {
            const sign = Math.sin(enemy.age * 1.4) > 0 ? 1 : -1;
            move = {x: -toPlayer.z * sign, z: toPlayer.x * sign};
        }
    } else {
        enemy.waypoint = null;
        enemy.pathRefresh = 0;
    }

    const approach = !ranged && distance < 1.6 ? 0 : speed * dt;
    moveEntity(enemy, move.x * approach, move.z * approach, .72);
    if (!ranged && distance < 2.12 && player.y < 3.65 && enemy.attack === 0) {
        enemy.attack = .88;
        hurtPlayer(12);
    }
}

function updatePickups(dt) {
    for (let i = pickups.length - 1; i >= 0; i--) {
        const pickup = pickups[i];
        pickup.phase += dt * 3.2;
        pickup.life -= dt;
        if (pickup.life <= 0) {
            pickups.splice(i, 1);
            continue;
        }
        if (Math.hypot(player.x - pickup.x, player.z - pickup.z) > 1.75 || player.y > 4.1) continue;
        if (pickup.type === 'medkit') {
            const healed = Math.min(player.maxHp - player.hp, 30);
            if (!healed) continue;
            player.hp += healed;
            updateVitals();
            showToast(`生命 +${healed}`);
        } else {
            for (const weapon of weapons) if(!weapon.gadget) weapon.reserve=Math.max(weapon.reserve,Math.min(weapon.magSize*6,weapon.reserve+weapon.magSize*2));
            updateAmmoHud();
            showToast('已補充所有武器的備用彈藥', '#ffc578');
        }
        playSound('pickup');
        pickups.splice(i, 1);
    }
}

function movementInput() {
    let forward = -joyY + Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown'));
    let right = joyX + Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
    const magnitude = Math.hypot(forward, right);
    if (magnitude > 1) {
        forward /= magnitude;
        right /= magnitude;
    }
    return {
        x: Math.sin(player.yaw) * forward + Math.cos(player.yaw) * right,
        z: -Math.cos(player.yaw) * forward + Math.sin(player.yaw) * right,
        magnitude: Math.min(1, magnitude)
    };
}

function jump() {
    if (!fighting() || !player.canJump) return;
    player.velY = 10.5;
    player.canJump = false;
}

function dash() {
    if (!fighting() || player.dash > 0) return;
    const input = movementInput();
    player.dash = DASH_TIME;
    player.dashLeft = .21;
    player.dashX = input.magnitude > .07 ? input.x / input.magnitude : Math.sin(player.yaw);
    player.dashZ = input.magnitude > .07 ? input.z / input.magnitude : -Math.cos(player.yaw);
    setScope(false);
    playSound('dash');
}

function updatePlayer(dt) {
    const move = movementInput();
    moving = move.magnitude;
    const sprint = player.dashLeft > 0;
    const speed = isScoped ? 6.7 : 11.2;
    moveEntity(player, (sprint ? player.dashX * 27 : move.x * speed) * dt,
        (sprint ? player.dashZ * 27 : move.z * speed) * dt, PLAYER_RADIUS, player.y - EYE_HEIGHT);

    const oldFeet = player.y - EYE_HEIGHT;
    player.velY -= 23 * dt;
    player.y += player.velY * dt;
    let floor = 0;
    for (const box of obstacles) {
        const surface = box.y + box.h;
        if (oldFeet >= surface - .03 && Math.abs(player.x - box.x) < box.w / 2 + .45 && Math.abs(player.z - box.z) < box.d / 2 + .45) {
            floor = Math.max(floor, surface);
        }
    }
    if (player.velY <= 0 && player.y <= floor + EYE_HEIGHT) {
        player.y = floor + EYE_HEIGHT;
        player.velY = 0;
        player.canJump = true;
    } else {
        player.canJump = false;
    }

    bobTimer += dt * (sprint ? 19 : moving * 12);
    player.dash = Math.max(0, player.dash - dt);
    player.dashLeft = Math.max(0, player.dashLeft - dt);
    el('dash-bar').style.transform = `scaleX(${1 - player.dash / DASH_TIME})`;
    el('dash-state').textContent = player.dash > 0 ? `${player.dash.toFixed(1)} 秒` : '就緒';
}

function tickMatch(dt) {
    if(window.BlockmanBattle?.active) return window.BlockmanBattle.tick(dt);
    if (state.phase === 'ready') {
        const count = Math.max(1, Math.ceil(state.phaseTime / .72));
        if (state.countdown !== count) {
            state.countdown = count;
            showRound(String(count), isDuel() ? '準備決鬥' : '準備迎戰第 1 波');
            playSound('ready');
        }
        state.phaseTime -= dt;
        if (state.phaseTime <= 0) {
            state.phase = 'fight';
            state.spawnGrace=state.mode==='duel'?PK_RULES.grace/1000:0;
            showRound();
            showToast(isDuel() ? '開戰 · 先贏五回合' : pendingCapture ? '點一下戰場啟用滑鼠瞄準' : '第 1 波 · 殭屍來襲');
            playSound('go');
        }
        return;
    }
    if (state.phase === 'between') {
        state.phaseTime -= dt;
        if (state.phaseTime > 0) return;
        if (state.wins === WIN_TARGET || state.losses === WIN_TARGET) {
            finishMatch(state.wins === WIN_TARGET ? '決鬥勝利' : '決鬥失利');
        } else {
            state.round++;
            startRound();
        }
        return;
    }

    updatePlayer(dt);
    updateSpawnGrace(Math.max(0,state.spawnGrace-dt));
    if(state.shield>0) {
        state.shield=Math.max(0,state.shield-dt);
        el('shield-status').hidden=state.shield===0;
        el('shield-status').textContent=`護盾 ${Math.ceil(state.shield)} 秒`;
    }
    shotDelay = Math.max(0, shotDelay - dt);
    equipLeft = Math.max(0, equipLeft - dt);
    if (reloadLeft > 0) {
        const weapon = currentWeapon();
        reloadLeft = Math.max(0, reloadLeft - dt);
        el('reload-bar').style.transform = `scaleX(${1 - reloadLeft / weapon.reloadTime})`;
        if (reloadLeft === 0) {
            const rounds = Math.min(weapon.magSize - weapon.mag, weapon.reserve);
            weapon.mag += rounds;
            weapon.reserve -= rounds;
            playSound('reload');
            updateAmmoHud();
        }
    }
    if ((triggerHeld && currentWeapon().automatic) || (autoFire && !currentWeapon().gadget)) shoot();
    if (!fighting()) return;

    for (const enemy of enemies) {
        if(state.mode==='classic') updateClassic(enemy,dt);
        else updateCombatant(enemy,dt);
        if (!fighting()) return;
    }

    if (isDuel()) {
        state.time = Math.max(0, state.time - dt);
        if (state.time === 0) {
            const health = enemies[0].hp;
            if (player.hp === health) finishRound('draw', '時間到，雙方生命相同');
            else finishRound(player.hp > health ? 'win' : 'lose', '時間到，剩餘生命較多的一方獲勝');
        }
    } else {
        state.elapsed += dt;
        el('threat-status').hidden=!enemies.some(enemy=>enemy.role==='sniper' && enemy.windup>0);
        updatePickups(dt);
        if (!enemies.length) {
            player.wave++;
            const healed = Math.min(20, player.maxHp - player.hp);
            player.hp += healed;
            for (const weapon of weapons) if(!weapon.gadget) weapon.reserve=Math.max(weapon.reserve,weapon.magSize*2);
            gadgetCharges=1;
            updateVitals();
            updateAmmoHud();
            spawnWave();
            showToast(`第 ${player.wave} 波 · ${healed ? `生命 +${healed}` : '已到達滿血'}`);
        }
    }
    refreshClock();
}

function updateSpawnGrace(seconds) {
    state.spawnGrace=seconds;
    const banner=el('spawn-protection');
    banner.hidden=seconds<=0;
    if(seconds>0) banner.textContent=`出生保護 · ${seconds.toFixed(1)} 秒`;
}
function pauseGame() {
    if (!inGame()) return;
    state.paused = true;
    requestedLock = false;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    resetInput();
    updateScreen();
    startBtn.focus({preventScroll: true});
}

function activateFallback() {
    if (!requestedLock || !inGame() || document.pointerLockElement === canvas) return;
    requestedLock = false;
    fallbackAim = true;
    showToast('可按住滑鼠右鍵拖曳轉向', '#ffc578');
}

function lockMouse() {
    if (mobile || fallbackAim) return;
    requestedLock = true;
    if (!canvas.requestPointerLock) {
        activateFallback();
        return;
    }
    try {
        const request = canvas.requestPointerLock();
        if (request) request.catch(activateFallback);
    } catch {
        activateFallback();
    }
}

function goToMenu() {
    if(window.BlockmanBattle?.active) return window.BlockmanBattle.leave();
    el('menu-btn').textContent='回主選單';
    state.screen = 'menu';
    state.paused = false;
    requestedLock = false;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    resetInput();
    updateMenuMode(state.mode);
    startBtn.focus({preventScroll: true});
}

function updateMenuMode(mode) {
    state.mode=mode;
    for(const choice of ['duel','survival','classic']) el(`mode-${choice}`).setAttribute('aria-pressed',String(mode===choice));
    setMap(mode);
    enemies.length=0;
    pickups.length=0;
    equipMatchKit();
    selectWeapon(0,true);
    const [x,z,yaw]=activeMap.spawn;
    resetPlayer(mode==='duel'?x-18:x,mode==='duel'?z-14:z,yaw-.12);
    player.pitch=-.023;
    const preview=newEnemy(x+3.6,z-10,100,0,mode==='survival' ? 'gunner' : 'duelist');
    preview.yaw=Math.PI+.22;
    enemies.push(preview);
    updateScreen();
}

startBtn.addEventListener('click',()=>{
    if(window.BlockmanBattle?.active && state.screen==='results') return window.BlockmanBattle.leave();
    unlockAudio();
    if(state.paused) state.paused=false;
    else if(state.mode==='survival' || state.mode==='duel') {
        openBriefing(true);
        return;
    } else startMatch();
    updateScreen();
    lockMouse();
    startBtn.blur();
});
el('menu-btn').addEventListener('click',goToMenu);
for(const mode of ['duel','survival','classic']) el(`mode-${mode}`).addEventListener('click',()=>updateMenuMode(mode));

el('pause-btn').addEventListener('click', pauseGame);
el('sound-btn').addEventListener('click', () => {
    muted = !muted;
    if (!muted) unlockAudio();
    el('sound-btn').textContent = muted ? '音效關' : '音效開';
    el('sound-btn').setAttribute('aria-pressed', String(muted));
});
el('auto-fire-btn').addEventListener('click', () => toggleAutoFire());
for(let index=0;index<4;index++) el(`w-${index}`).addEventListener('click',()=>selectWeapon(index));

document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === canvas) {
        requestedLock = false;
        if (!inGame()) document.exitPointerLock();
    } else if (!mobile && !fallbackAim && inGame()) {
        pauseGame();
    }
});
document.addEventListener('pointerlockerror', activateFallback);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });
window.addEventListener('blur', () => { if (inGame()) pauseGame(); });

const preventKeys = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
window.addEventListener('keydown', event => {
    if (!inGame()) return;
    if (preventKeys.has(event.code)) event.preventDefault();
    keys.add(event.code);
    if (event.repeat) return;
    if (event.code === 'Escape') pauseGame();
    if (event.code === 'KeyR') reloadWeapon();
    if (event.code === 'KeyM') el('sound-btn').click();
    if (event.code === 'KeyF' && state.mode === 'survival') toggleAutoFire();
    if (event.code === 'Space') jump();
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') dash();
    if(event.code==='KeyG') useGadget();
    const index=['Digit1','Digit2','Digit3','Digit4'].indexOf(event.code);
    if (index !== -1) selectWeapon(index);
});
window.addEventListener('keyup', event => keys.delete(event.code));

function look(dx, dy, sensitivity) {
    const amount = sensitivity * (isScoped ? (currentWeapon().model==='sniper' ? .37 : .68) : 1);
    player.yaw = (player.yaw + dx * amount) % (2 * Math.PI);
    player.pitch = clamp(player.pitch - dy * amount, -1.23, 1.23);
}

window.addEventListener('mousemove', event => {
    if (!inGame() || mobile) return;
    if (document.pointerLockElement === canvas || (fallbackAim && (event.buttons & 2))) {
        look(event.movementX, event.movementY, .00245);
    }
});
canvas.addEventListener('mousedown', event => {
    if (!inGame() || mobile) return;
    if(pendingCapture) {
        pendingCapture=false;
        lockMouse();
        return;
    }
    if (event.button === 0) {
        triggerHeld = true;
        shoot();
    }
    if (event.button === 2) setScope(!isScoped);
});
window.addEventListener('mouseup', event => { if (event.button === 0) triggerHeld = false; });
canvas.addEventListener('contextmenu', event => event.preventDefault());

const joystick = el('joystick-zone');
const lookZone = el('look-zone');
const shootButton = el('btn-shoot');

function dragJoystick(event) {
    if (event.pointerId !== joyPointer) return;
    const box = joystick.getBoundingClientRect();
    const radius = box.width * .33;
    let x = event.clientX - (box.left + box.width / 2);
    let y = event.clientY - (box.top + box.height / 2);
    const scale = Math.max(1, Math.hypot(x, y) / radius);
    x /= scale;
    y /= scale;
    joyX = x / radius;
    joyY = y / radius;
    el('joystick-knob').style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
}

joystick.addEventListener('pointerdown', event => {
    if (joyPointer !== null || !inGame()) return;
    joyPointer = event.pointerId;
    joystick.setPointerCapture(event.pointerId);
    dragJoystick(event);
});
joystick.addEventListener('pointermove', dragJoystick);
lookZone.addEventListener('pointerdown', event => {
    if (lookPointer !== null || !inGame()) return;
    lookPointer = event.pointerId;
    lookX = event.clientX;
    lookY = event.clientY;
    lookZone.setPointerCapture(event.pointerId);
});
lookZone.addEventListener('pointermove', event => {
    if (event.pointerId !== lookPointer) return;
    look(event.clientX - lookX, event.clientY - lookY, .0044);
    lookX = event.clientX;
    lookY = event.clientY;
});
shootButton.addEventListener('pointerdown', event => {
    if (firePointer !== null || !inGame()) return;
    firePointer = event.pointerId;
    shootButton.setPointerCapture(event.pointerId);
    triggerHeld = true;
    shoot();
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    joystick.addEventListener(type, event => {
        if (event.pointerId !== joyPointer) return;
        joyPointer = null;
        joyX = 0;
        joyY = 0;
        el('joystick-knob').style.transform = 'translate(-50%, -50%)';
    });
    lookZone.addEventListener(type, event => {
        if (event.pointerId === lookPointer) lookPointer = null;
    });
    shootButton.addEventListener(type, event => {
        if (event.pointerId !== firePointer) return;
        firePointer = null;
        triggerHeld = false;
    });
}
el('btn-jump').addEventListener('click', jump);
el('btn-reload').addEventListener('click', reloadWeapon);
el('btn-dash').addEventListener('click', dash);
el('btn-scope').addEventListener('click', () => setScope(!isScoped));

const hitLabels=[];
let targetTimer=0;

function enemyPose(enemy) {
    return {base:enemy.lift, scale:enemy.slide>0 ? .70 : 1};
}

function showHitHealth(enemy, damage, head) {
    const name = enemyClasses[enemy.role].name;
    const hp=clamp(enemy.hp,0,enemy.maxHp);
    el('target-name').textContent=name;
    el('target-hp').textContent=hp+' / '+enemy.maxHp;
    el('target-bar').style.transform=`scaleX(${hp/enemy.maxHp})`;
    el('target-hud').hidden=false;
    targetTimer=1.9;
    const existing=hitLabels.find(label=>label.enemy===enemy && label.life>.76);
    if(existing) {
        existing.damage+=damage;
        existing.head ||= head;
        existing.life=1.18;
        return;
    }
    if(hitLabels.length>=18) hitLabels.shift();
    hitLabels.push({enemy,damage,head,life:1.18,offset:Math.random()*.38-.19});
}

function useGadget() {
    if(window.BlockmanBattle?.active) return window.BlockmanBattle.gadget();
    if(state.mode==='duel' && state.spawnGrace>0) return;
    if(!fighting() || !selectedGadget) return;
    if(!gadgetCharges) {
        showToast('道具將在下一波補充','#ffc578');
        return;
    }
    const id=selectedGadget.id;
    if(id==='aid') {
        const gain=Math.min(45,player.maxHp-player.hp);
        if(!gain) {
            showToast('生命已滿，治療包可留著');
            return;
        }
        player.hp+=gain;
        updateVitals();
        showToast(`治療包 · 生命 +${gain}`,selectedGadget.color);
    } else if(id==='guard') {
        state.shield=6;
        showToast('能量護盾啟動 · 持續 6 秒',selectedGadget.color);
    } else {
        const stunned=enemies.filter(enemy=>Math.hypot(enemy.x-player.x,enemy.z-player.z)<13 && lineOfFire(enemy,15));
        if(!stunned.length) {
            showToast('震盪範圍內沒有敵人','#ffc578');
            return;
        }
        for(const enemy of stunned) {
            enemy.stun=3;
            enemy.windup=0;
            addSparks(enemy.x,2,enemy.z,selectedGadget.color,9);
        }
        showToast(`震暈 ${stunned.length} 名敵人`,selectedGadget.color);
    }
    gadgetCharges--;
    updateAmmoHud();
    playSound('shield');
}

function enemyOrigin(enemy) {
    const direction=getCameraForward(enemy.yaw,0);
    const pose=enemyPose(enemy);
    const desired=enemy.role==='sniper'?1.7:1.26;
    const y=pose.base+1.98*pose.scale;
    const offset=Math.max(0,coverDistance(enemy.x,y,enemy.z,direction,desired)-.035);
    return {x:enemy.x+direction.x*offset,y,z:enemy.z+direction.z*offset};
}

function lineOfFire(enemy, range) {
    const pose=enemyPose(enemy);
    const height=pose.base+1.99*pose.scale;
    const dx=player.x-enemy.x, dy=player.y-.76-height, dz=player.z-enemy.z;
    const horizontal=Math.hypot(dx,dz);
    if(horizontal>range) return false;
    const distance=Math.hypot(horizontal,dy);
    if(distance<.02) return true;
    return coverDistance(enemy.x,height,enemy.z,{x:dx/distance,y:dy/distance,z:dz/distance},distance)>=distance-.025;
}

function aimPoint(enemy, initialize) {
    if(initialize) {
        enemy.aimX=player.x;
        enemy.aimY=player.y-.84;
        enemy.aimZ=player.z;
        return;
    }
    const tracking = enemy.role==='sniper' ? .085 : .20;
    enemy.aimX+=(player.x-enemy.aimX)*tracking;
    enemy.aimY+=(player.y-.84-enemy.aimY)*tracking;
    enemy.aimZ+=(player.z-enemy.aimZ)*tracking;
}

function shootRanged(enemy,spec) {
    const pose=enemyPose(enemy);
    const origin={x:enemy.x,y:pose.base+1.98*pose.scale,z:enemy.z};
    const dx=enemy.aimX-origin.x, dy=enemy.aimY-origin.y, dz=enemy.aimZ-origin.z;
    const horizontal=Math.hypot(dx,dz);
    const spread=(enemy.role==='sniper'?.27:.78)*
        (1+horizontal*.028) * (player.dashLeft>0 ? 1.36 : 1);
    const direction=getCameraForward(Math.atan2(dx,-dz)+(Math.random()-.5)*spread/Math.max(3,horizontal),
        Math.atan2(dy,horizontal)+(Math.random()-.5)*spread*.64/Math.max(3,horizontal));
    const cap=coverDistance(origin.x,origin.y,origin.z,direction,Math.min(128,spec.range+18));
    const ground=direction.y<-.001 ? -origin.y/direction.y : Infinity;
    const max=Math.min(ground,cap);
    const feet=player.y-EYE_HEIGHT;
    const hitbox={x:player.x,y:feet,z:player.z,w:1.45,d:1.45,h:2.64};
    const hit=rayIntersectsBox(origin.x,origin.y,origin.z,direction.x,direction.y,direction.z,hitbox,max);
    const end=hit ?? max;
    tracers.push({from:origin,x:origin.x+end*direction.x,y:origin.y+end*direction.y,z:origin.z+end*direction.z,
        color:spec.accent,life:enemy.role==='sniper' ? .22 : .13});
    enemy.shotFlash=.12;
    playSound(enemy.role==='sniper' ? 'sniper' : 'enemy');
    if(hit!==null && hit<max-.01) hurtPlayer(spec.damage);
}

function routeDirection(enemy,target,dt) {
    const direct=horizontalDirection(enemy.x,enemy.z,target.x,target.z);
    if(walkable(enemy,target)) {
        enemy.pathRefresh=0;
        enemy.waypoint=null;
        return direct;
    }
    enemy.pathRefresh-=dt;
    if(enemy.pathRefresh<=0 || (enemy.waypoint && Math.hypot(enemy.x-enemy.waypoint.x,enemy.z-enemy.waypoint.z)<.6)) {
        enemy.waypoint=nextWaypoint(enemy,target);
        enemy.pathRefresh=.45+Math.random()*.32;
    }
    if(enemy.waypoint) return horizontalDirection(enemy.x,enemy.z,enemy.waypoint.x,enemy.waypoint.z);
    if(obstructed(enemy.x+direct.x,0,enemy.z+direct.z,.75)) return {x:-direct.z*enemy.sidestep,z:direct.x*enemy.sidestep};
    return direct;
}

const DUEL_BOT_RADIUS=.77;
const botNavCache=new WeakMap();
const botProfiles=[
    {text:'會繞過牆找你，探頭次數少，瞄準較慢。', sight:46,turn:4.5,burst:1,exposure:1.23,hide:.92,reach:16,aim:.85,dash:0},
    {text:'會貼牆切角、探頭打一輪，再退回掩體。', sight:50,turn:6.7,burst:2,exposure:1.04,hide:.74,reach:19,aim:.54,dash:0},
    {text:'會換掩體和側跳，打完一輪會換位置。', sight:55,turn:8.3,burst:2,exposure:.88,hide:.63,reach:23,aim:.39,dash:1},
    {text:'會貼牆滑步、換邊繞路，換彈時會躲起來。', sight:60,turn:9.5,burst:3,exposure:.72,hide:.48,reach:27,aim:.30,dash:2},
    {text:'會假探頭、換邊、跳切和短連發，並用掩體反擊。', sight:66,turn:11.4,burst:3,exposure:.63,hide:.38,reach:31,aim:.24,dash:3}
];

function botObstacles(map) {
    return map.boxes.filter(box=>box.y<3.50 && box.y+box.h>.04);
}

function botRect(box,radius) {
    return {box,minX:box.x-box.w/2-radius,maxX:box.x+box.w/2+radius,
        minZ:box.z-box.d/2-radius,maxZ:box.z+box.d/2+radius};
}

// Intersect a horizontal sweep with an expanded obstacle. The entering normal
// lets a corner cut keep its tangential motion without crossing the barrier.
function botRayRect(x,z,dx,dz,rect) {
    let entry=-Infinity,exit=Infinity,nx=0,nz=0;
    if(Math.abs(dx)<1e-8) {
        if(x<=rect.minX || x>=rect.maxX) return null;
    } else {
        const t0=((dx>0?rect.minX:rect.maxX)-x)/dx;
        const t1=((dx>0?rect.maxX:rect.minX)-x)/dx;
        if(t0>entry) {entry=t0;nx=dx>0?-1:1;nz=0;}
        exit=Math.min(exit,t1);
    }
    if(Math.abs(dz)<1e-8) {
        if(z<=rect.minZ || z>=rect.maxZ) return null;
    } else {
        const t0=((dz>0?rect.minZ:rect.maxZ)-z)/dz;
        const t1=((dz>0?rect.maxZ:rect.minZ)-z)/dz;
        if(t0>entry) {entry=t0;nx=0;nz=dz>0?-1:1;}
        exit=Math.min(exit,t1);
    }
    return entry>=-1e-6 && entry<=1 && exit>Math.max(0,entry)+1e-7
        ? {t:Math.max(0,entry),nx,nz} : null;
}

function botInside(point,rect,padding=0) {
    return point.x>rect.minX+padding && point.x<rect.maxX-padding &&
        point.z>rect.minZ+padding && point.z<rect.maxZ-padding;
}

function botDirect(from,to,rects,escape=false) {
    const dx=to.x-from.x,dz=to.z-from.z;
    for(const rect of rects) {
        if(Math.max(from.x,to.x)<=rect.minX || Math.min(from.x,to.x)>=rect.maxX ||
            Math.max(from.z,to.z)<=rect.minZ || Math.min(from.z,to.z)>=rect.maxZ) continue;
        if(botInside(from,rect)) {
            if(!escape || botInside(to,rect)) return false;
            const distances=[from.x-rect.minX,rect.maxX-from.x,from.z-rect.minZ,rect.maxZ-from.z];
            const components=[-dx,dx,-dz,dz];
            const edge=Math.min(...distances);
            if(!distances.some((distance,index)=>distance<=edge+.03 && components[index]>=-.0002)) return false;
            continue;
        }
        if(botRayRect(from.x,from.z,dx,dz,rect)) return false;
    }
    return true;
}

function botNav(map) {
    const cached=botNavCache.get(map);
    if(cached) return cached;
    const bound=map.bound-.88;
    const rectangles=botObstacles(map).map(box=>botRect(box,DUEL_BOT_RADIUS+.10));
    const points=[];
    function add(x,z) {
        const point={x,z};
        if(Math.abs(x)>bound || Math.abs(z)>bound || rectangles.some(rect=>botInside(point,rect))) return;
        if(points.some(other=>Math.hypot(other.x-x,other.z-z)<.36)) return;
        points.push(point);
    }
    for(const rect of rectangles) {
        if(rect.box.style==='wall') continue;
        const gap=.19;
        for(const x of [rect.minX-gap,rect.maxX+gap]) {
            add(x,rect.minZ-gap);
            add(x,rect.maxZ+gap);
        }
    }
    for(let x=-36;x<=36;x+=12) for(let z=-36;z<=36;z+=12) add(x,z);
    const edges=points.map(()=>[]);
    for(let a=0;a<points.length;a++) for(let b=a+1;b<points.length;b++) {
        const distance=Math.hypot(points[a].x-points[b].x,points[a].z-points[b].z);
        if(!botDirect(points[a],points[b],rectangles)) continue;
        edges[a].push({to:b,distance});
        edges[b].push({to:a,distance});
    }
    const nav={rectangles,points,edges,bound};
    botNavCache.set(map,nav);
    return nav;
}

function botPath(nav,from,goal) {
    const {points,edges,rectangles}=nav;
    if(!goal) return [];
    if(botDirect(from,goal,rectangles,true)) return [goal];
    const count=points.length;
    const costs=new Float64Array(count).fill(Infinity);
    const previous=new Int16Array(count).fill(-1);
    const visited=new Uint8Array(count);
    for(let i=0;i<count;i++) {
        const point=points[i];
        if(botDirect(from,point,rectangles,true)) costs[i]=Math.hypot(point.x-from.x,point.z-from.z);
    }
    let best=Infinity,exit=-1,partial=-1,partialCost=Infinity;
    while(true) {
        let node=-1,known=best;
        for(let i=0;i<count;i++) if(!visited[i] && costs[i]<known) {
            node=i;known=costs[i];
        }
        if(node<0) break;
        visited[node]=1;
        const point=points[node];
        const remaining=Math.hypot(point.x-goal.x,point.z-goal.z);
        if(remaining+known*.23<partialCost) {
            partialCost=remaining+known*.23;
            partial=node;
        }
        if(remaining+known<best && botDirect(point,goal,rectangles)) {
            best=remaining+known;
            exit=node;
        }
        for(const edge of edges[node]) {
            const total=known+edge.distance;
            if(total>=costs[edge.to]) continue;
            costs[edge.to]=total;
            previous[edge.to]=node;
        }
    }
    const route=exit<0?[]:[goal];
    for(let node=exit<0?partial:exit;node>=0;node=previous[node]) route.push(points[node]);
    return route.reverse();
}

function botSolidRectangles(enemy) {
    const height=enemy.slide>0?2.46:3.50;
    return obstacles.filter(box=>enemy.lift<box.y+box.h-.025 && enemy.lift+height>box.y+.025)
        .map(box=>botRect(box,DUEL_BOT_RADIUS));
}

function botSweep(enemy,dx,dz) {
    const rectangles=botSolidRectangles(enemy);
    dx=clamp(enemy.x+dx,-arenaBound,arenaBound)-enemy.x;
    dz=clamp(enemy.z+dz,-arenaBound,arenaBound)-enemy.z;
    // If a jump or stance change leaves the cylinder against a casing,
    // resolve toward the nearest free side before advancing along a wall.
    for(const rect of rectangles) {
        if(!botInside(enemy,rect,.0005)) continue;
        const exits=[
            {x:rect.minX-.016,z:enemy.z,d:enemy.x-rect.minX},
            {x:rect.maxX+.016,z:enemy.z,d:rect.maxX-enemy.x},
            {x:enemy.x,z:rect.minZ-.016,d:enemy.z-rect.minZ},
            {x:enemy.x,z:rect.maxZ+.016,d:rect.maxZ-enemy.z}
        ];
        exits.sort((a,b)=>a.d-b.d);
        const escape=exits.find(point=>Math.abs(point.x)<=arenaBound && Math.abs(point.z)<=arenaBound &&
            rectangles.every(other=>other===rect || !botInside(point,other,.0005)));
        if(escape) {enemy.x=escape.x;enemy.z=escape.z;}
    }
    let contact=null;
    for(let attempt=0;attempt<3 && Math.hypot(dx,dz)>.0001;attempt++) {
        let first=null;
        for(const rect of rectangles) {
            const hit=botRayRect(enemy.x,enemy.z,dx,dz,rect);
            if(hit && (!first || hit.t<first.t)) first=hit;
        }
        if(!first) {
            enemy.x+=dx;enemy.z+=dz;
            break;
        }
        contact=first;
        const step=Math.max(0,first.t-.008/Math.hypot(dx,dz));
        enemy.x+=dx*step;
        enemy.z+=dz*step;
        dx*=1-step;dz*=1-step;
        const into=dx*first.nx+dz*first.nz;
        if(into<0) {
            dx-=into*first.nx;
            dz-=into*first.nz;
        }
    }
    enemy.x=clamp(enemy.x,-arenaBound,arenaBound);
    enemy.z=clamp(enemy.z,-arenaBound,arenaBound);
    return contact;
}

function botAir(enemy,dt) {
    const previous=enemy.lift;
    let floor=0;
    let ceiling=Infinity;
    const height=enemy.slide>0?2.46:3.5;
    for(const box of obstacles) {
        if(Math.abs(enemy.x-box.x)>box.w/2+.38 || Math.abs(enemy.z-box.z)>box.d/2+.38) continue;
        const top=box.y+box.h;
        if(previous>=top-.05) floor=Math.max(floor,top);
        if(previous+height<=box.y+.025) ceiling=Math.min(ceiling,box.y-height-.016);
    }
    enemy.jumpV-=24*dt;
    enemy.lift=previous+enemy.jumpV*dt;
    if(enemy.jumpV<=0 && enemy.lift<=floor) {
        enemy.lift=floor;
        enemy.jumpV=0;
    } else if(enemy.jumpV>0 && enemy.lift>=ceiling) {
        enemy.lift=ceiling;
        enemy.jumpV=0;
    }
    enemy.bot.grounded=enemy.jumpV===0 && enemy.lift<=floor+.03;
}

function botTrace(from,to) {
    const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
    const distance=Math.hypot(dx,dy,dz);
    return distance<.045 || coverDistance(from.x,from.y,from.z,
        {x:dx/distance,y:dy/distance,z:dz/distance},distance)>=distance-.025;
}

function botEye(enemy) {
    const pose=enemyPose(enemy);
    return {x:enemy.x,y:pose.base+2.93*pose.scale,z:enemy.z};
}

function botObserve(enemy,profile) {
    const brain=enemy.bot, eye=botEye(enemy);
    const dx=player.x-enemy.x,dz=player.z-enemy.z;
    const distance=Math.hypot(dx,dz);
    const aim=Math.atan2(dx,-dz);
    const angle=Math.abs(Math.atan2(Math.sin(aim-enemy.yaw),Math.cos(aim-enemy.yaw)));
    const looking=distance<8 || angle<(brain.seen?.age+1.15>enemy.age?1.75:1.46);
    let visible=null;
    if(distance<profile.sight && looking) {
        const torso={x:player.x,y:player.y-.77,z:player.z};
        const head={x:player.x,y:player.y-.065,z:player.z};
        visible=botTrace(eye,torso)?torso:botTrace(eye,head)?head:null;
    }
    if(visible) {
        const last=brain.seen;
        const elapsed=last?enemy.age-last.age:1;
        if(last && elapsed>=.055) {
            brain.velocity.x=clamp((visible.x-last.x)/elapsed,-16,16)*.63+brain.velocity.x*.37;
            brain.velocity.z=clamp((visible.z-last.z)/elapsed,-16,16)*.63+brain.velocity.z*.37;
        }
        if(!last || elapsed>=.055) brain.seen={...visible,age:enemy.age};
        brain.memory={...visible,age:enemy.age};
        brain.searchUntil=enemy.age+7;
    } else {
        const loud=brain.lastPlayerShot!==state.shots;
        if((loud && distance<39) || (moving>.29 && distance<12 && enemy.age>brain.listenAt)) {
            brain.memory={x:Math.round(player.x/4)*4,y:2.0,z:Math.round(player.z/4)*4,age:enemy.age};
            brain.listenAt=enemy.age+.85;
            brain.searchUntil=enemy.age+5.5;
        }
    }
    brain.lastPlayerShot=state.shots;
    if(visible) brain.seenFor+=brain.dt;
    else brain.seenFor=0;
    return {visible,distance};
}

function botPhase(enemy,phase,seconds=0) {
    const brain=enemy.bot;
    if(brain.phase!==phase) {
        brain.aim=0;
        brain.path=[];
        brain.destination=null;
        brain.repath=0;
    }
    brain.phase=phase;
    brain.until=enemy.age+seconds;
}

function botRoute(enemy,point,pace=1) {
    const brain=enemy.bot;
    const direct=horizontalDirection(enemy.x,enemy.z,point.x,point.z);
    if(direct.distance<.045) return {x:0,z:0,pace:0};
    const changed=!brain.destination || Math.hypot(point.x-brain.destination.x,point.z-brain.destination.z)>2.3;
    if(changed || enemy.age>brain.repath) {
        brain.path=botPath(brain.nav,enemy,point);
        brain.destination={x:point.x,z:point.z};
        brain.repath=enemy.age+.73;
    }
    while(brain.path.length>1 && (Math.hypot(brain.path[0].x-enemy.x,brain.path[0].z-enemy.z)<.13 ||
        botDirect(enemy,brain.path[1],brain.nav.rectangles,true))) brain.path.shift();
    const waypoint=brain.path[0];
    if(!waypoint) {
        brain.repath=enemy.age+.25;
        return {x:0,z:0,pace:0};
    }
    const direction=horizontalDirection(enemy.x,enemy.z,waypoint.x,waypoint.z);
    const speed=Math.min(pace,direction.distance/Math.max(.05,enemy.speed*brain.dt));
    return {x:direction.x,z:direction.z,pace:speed};
}

function botCover(enemy,threat,profile) {
    const brain=enemy.bot, {nav}=brain, options=[];
    for(const rect of nav.rectangles) {
        const box=rect.box;
        if(box.style==='wall' || box.h<2.32 || box.y>.6) continue;
        const gap=Math.hypot(enemy.x-box.x,enemy.z-box.z);
        if(gap>profile.reach || Math.hypot(threat.x-box.x,threat.z-box.z)<4) continue;
        const alongX=Math.abs(threat.x-box.x)/box.w>Math.abs(threat.z-box.z)/box.d;
        const sign=alongX?Math.sign(box.x-threat.x)||1:Math.sign(box.z-threat.z)||1;
        const normal=alongX?{x:sign,z:0}:{x:0,z:sign};
        const tangent={x:-normal.z,z:normal.x};
        const depth=(alongX?box.w:box.d)/2;
        const width=(alongX?box.d:box.w)/2;
        for(const side of [-1,1]) {
            const inset=Math.min(2.2,width*.60);
            for(const extra of [.22,1.65,3]) {
                const anchor={x:box.x+normal.x*(depth+1.18)+tangent.x*(width-inset)*side,
                    z:box.z+normal.z*(depth+1.18)+tangent.z*(width-inset)*side};
                const peek={x:box.x+normal.x*(depth+1.18-extra*.53)+tangent.x*(width+1.22+extra)*side,
                    z:box.z+normal.z*(depth+1.18-extra*.53)+tangent.z*(width+1.22+extra)*side};
                if([anchor,peek].some(point=>Math.abs(point.x)>nav.bound || Math.abs(point.z)>nav.bound ||
                    nav.rectangles.some(obstacle=>botInside(point,obstacle)))) continue;
                if(!botDirect(anchor,peek,nav.rectangles)) continue;
                if(botTrace({x:anchor.x,y:2.65,z:anchor.z},threat) || !botTrace({x:peek.x,y:2.08,z:peek.z},threat)) continue;
                const penalty=brain.lastCover===box && brain.lastSide===side?8.5:0;
                const sourceDistance=Math.hypot(enemy.x-anchor.x,enemy.z-anchor.z);
                const distanceToTarget=Math.hypot(peek.x-threat.x,peek.z-threat.z);
                const score=sourceDistance+extra*.8+Math.abs(20-distanceToTarget)*.13+penalty;
                options.push({box,anchor,peek,side,score});
                break;
            }
        }
    }
    options.sort((a,b)=>a.score-b.score);
    for(const option of options.slice(0,8)) {
        if(botDirect(enemy,option.anchor,nav.rectangles,true)) return option;
        const route=botPath(nav,enemy,option.anchor);
        if(route.length && route[route.length-1]===option.anchor) return option;
    }
    return null;
}

function botFlank(enemy,target,profile) {
    const nav=enemy.bot.nav, output=[];
    const present=Math.atan2(enemy.z-target.z,enemy.x-target.x);
    for(const point of nav.points) {
        const distance=Math.hypot(point.x-enemy.x,point.z-enemy.z);
        const radius=Math.hypot(point.x-target.x,point.z-target.z);
        if(distance<7 || distance>profile.reach+10 || radius<11 || radius>45) continue;
        const bearing=Math.atan2(point.z-target.z,point.x-target.x);
        const turn=Math.abs(Math.atan2(Math.sin(bearing-present),Math.cos(bearing-present)));
        if(turn<.38 || !botTrace({x:point.x,y:2.08,z:point.z},target)) continue;
        output.push({point,score:distance+Math.abs(radius-22)*.4-turn*8.5});
    }
    output.sort((a,b)=>a.score-b.score);
    for(const {point} of output.slice(0,6)) {
        const route=botPath(nav,enemy,point);
        if(route.length && route[route.length-1]===point) return point;
    }
    return null;
}

function botDodge(enemy,toward,profile) {
    const brain=enemy.bot;
    if(profile.dash===0 || brain.nextDodge>enemy.age || !brain.grounded || brain.phase!=='open') return false;
    const x=-toward.z*brain.side,z=toward.x*brain.side;
    for(const sign of [1,-1]) {
        const goal={x:enemy.x+x*sign*3.6,z:enemy.z+z*sign*3.6};
        if(Math.abs(goal.x)>brain.nav.bound || Math.abs(goal.z)>brain.nav.bound ||
            !botDirect(enemy,goal,brain.nav.rectangles,true)) continue;
        brain.dodge={x:x*sign,z:z*sign,until:enemy.age+.23+(profile.dash-1)*.035};
        brain.side*=sign;
        brain.nextDodge=enemy.age+1.25+Math.random()*.45;
        if(profile.dash===1 || (profile.dash===3 && brain.switches%3===1)) enemy.jumpV=8.25;
        else enemy.slide=.43;
        return true;
    }
    brain.nextDodge=enemy.age+.40;
    return false;
}

function botRoam(enemy,memory) {
    const brain=enemy.bot;
    if(!brain.roam || Math.hypot(brain.roam.x-enemy.x,brain.roam.z-enemy.z)<1.7) {
        const {nav}=brain;
        const points=nav.points.filter(point=>{
            const from=Math.hypot(point.x-enemy.x,point.z-enemy.z);
            return from>9 && from<26 && Math.hypot(point.x-memory.x,point.z-memory.z)<37;
        });
        points.sort((a,b)=>{
            const score=point=>Math.hypot(point.x-memory.x,point.z-memory.z)-
                Math.hypot(point.x-enemy.x,point.z-enemy.z)*.34;
            return score(a)-score(b);
        });
        brain.roam=points[Math.floor(Math.random()*Math.min(points.length,5))] ||
            {x:-Math.sign(enemy.x||1)*8,z:-Math.sign(enemy.z||1)*10};
        brain.repath=0;
    }
    return botRoute(enemy,brain.roam,1.08);
}

function botMovement(enemy,level,profile,contact) {
    const brain=enemy.bot, {visible,distance}=contact;
    const sinceFight=enemy.age-brain.started;
    const toward=visible?horizontalDirection(enemy.x,enemy.z,visible.x,visible.z):null;
    if(brain.dodge && enemy.age<brain.dodge.until) return {x:brain.dodge.x,z:brain.dodge.z,pace:1.73};
    brain.dodge=null;
    const tactical=profile.dash>0 || state.difficulty===1;
    if(brain.cover && (brain.coverUntil<enemy.age || (visible && !botTrace(
        {x:brain.cover.peek.x,y:2.10,z:brain.cover.peek.z},brain.memory)))) {
        brain.cover=null;
        botPhase(enemy,'open');
    }
    if(brain.cover) {
        const cover=brain.cover;
        if(brain.phase==='cover' || brain.phase==='tuck') {
            if(Math.hypot(cover.anchor.x-enemy.x,cover.anchor.z-enemy.z)>.52) {
                if(brain.phase==='tuck' && profile.dash>=2 && brain.grounded) enemy.slide=Math.max(enemy.slide,.19);
                return botRoute(enemy,cover.anchor,brain.phase==='tuck'?1.46:1.18);
            }
            if(brain.magazine===0 && !brain.reloadAt) brain.reloadAt=enemy.age+1.07;
            botPhase(enemy,'hidden',brain.reloadAt?Math.max(profile.hide,brain.reloadAt-enemy.age):profile.hide);
        }
        if(brain.phase==='hidden') {
            if(enemy.age<brain.until) return {x:0,z:0,pace:0};
            brain.peekShot=0;
            brain.switches++;
            brain.feint=profile.dash===3 && brain.switches%4===0;
            botPhase(enemy,'peek',1.45);
            if(profile.dash===3 && brain.grounded && brain.switches%3===1) enemy.jumpV=7.8;
        }
        if(brain.phase==='peek') {
            if(brain.feint && (visible || Math.hypot(cover.peek.x-enemy.x,cover.peek.z-enemy.z)<.75)) {
                botPhase(enemy,'tuck',2.0);
                return botRoute(enemy,cover.anchor,1.34);
            }
            if(visible && Math.hypot(cover.peek.x-enemy.x,cover.peek.z-enemy.z)<1.0) {
                botPhase(enemy,'expose',profile.exposure);
                if(brain.aim===0) brain.aim=enemy.age+profile.aim*.65;
            } else if(enemy.age>=brain.until) {
                brain.cover=null;
                botPhase(enemy,'open');
            } else {
                return botRoute(enemy,cover.peek,profile.dash>=2?1.47:1.23);
            }
        }
        if(brain.phase==='expose') {
            if(enemy.age>=brain.until || brain.peekShot>=profile.burst || brain.magazine===0 ||
                (enemy.hitFlash>0 && brain.peekShot>0 && profile.dash>=2)) {
                brain.lastCover=cover.box;
                brain.lastSide=cover.side;
                botPhase(enemy,'tuck',2);
                if(profile.dash>=2 && brain.grounded) enemy.slide=.38;
                return botRoute(enemy,cover.anchor,1.46);
            }
            if(!visible) return botRoute(enemy,cover.peek,.87);
            const edge=horizontalDirection(enemy.x,enemy.z,cover.peek.x,cover.peek.z);
            if(edge.distance>.13) return {x:edge.x,z:edge.z,pace:.35};
            return {x:0,z:0,pace:0};
        }
    }

    if(brain.flank && enemy.age<brain.flankUntil && Math.hypot(brain.flank.x-enemy.x,brain.flank.z-enemy.z)>1.1) {
        if(!visible || distance>13 || enemy.hp<45) return botRoute(enemy,brain.flank,1.29);
    }
    brain.flank=null;
    if(brain.phase==='flank') botPhase(enemy,'open');
    if(tactical && enemy.age>=brain.planAt && sinceFight>.25) {
        brain.planAt=enemy.age+.65+Math.random()*.38;
        const threat=visible || (brain.memory?.age+3.4>enemy.age?brain.memory:null);
        if(threat && (visible || enemy.hitFlash>0 || (brain.memory && brain.seen && brain.seen.age+2.1>enemy.age))) {
            const cover=botCover(enemy,threat,profile);
            if(cover && (Math.hypot(cover.anchor.x-enemy.x,cover.anchor.z-enemy.z)<16 || enemy.hp<47 || brain.magazine===0)) {
                brain.cover=cover;
                brain.coverUntil=enemy.age+4.9;
                botPhase(enemy,'cover',2);
                return botRoute(enemy,cover.anchor,1.21);
            }
        }
        if(profile.dash>=2 && brain.memory && brain.seen && (!visible || distance>27) &&
            enemy.age-brain.seen.age>.36 && enemy.age>=brain.nextFlank) {
            brain.nextFlank=enemy.age+4.3;
            brain.flank=botFlank(enemy,brain.memory,profile);
            if(brain.flank) {
                brain.flankUntil=enemy.age+4.0;
                botPhase(enemy,'flank',4);
                return botRoute(enemy,brain.flank,1.29);
            }
        }
    }
    if(visible) {
        if(brain.magazine===0 && !brain.reloadAt) brain.reloadAt=enemy.age+1.26;
        if(brain.reloadAt) return {x:-toward.x,z:-toward.z,pace:.83};
        if(enemy.age>brain.strafeAt) {
            brain.strafeAt=enemy.age+.55+Math.random()*.53;
            brain.side*=-1;
        }
        const aimed=enemy.hitFlash>0 || (contact.distance<25 && brain.seenFor>.24 &&
            Math.abs(Math.atan2(Math.sin(player.yaw-Math.atan2(enemy.x-player.x,player.z-enemy.z)),
                Math.cos(player.yaw-Math.atan2(enemy.x-player.x,player.z-enemy.z))))<.21);
        if(aimed && botDodge(enemy,toward,profile)) return {x:brain.dodge.x,z:brain.dodge.z,pace:1.73};
        if(distance>profile.sight*.76) return botRoute(enemy,visible,1.15);
        const gunHeight=enemyPose(enemy).base+2.06*enemyPose(enemy).scale;
        const clear=botTrace({x:enemy.x,y:gunHeight,z:enemy.z},visible);
        if(!clear && distance<23) return botRoute(enemy,visible,1.11);
        // Hold the current angle long enough to fire on a brief sighting.
        // Otherwise a faster strafe can step behind the same wall over and over.
        if(clear && brain.seenFor<profile.aim+.13 && distance<29) return {x:0,z:0,pace:0};
        const preferred=distance<11 && !aimed ? 8 : 17+state.difficulty*1.3;
        const push=clamp((distance-preferred)/10,-.62,.91);
        const speed=brain.aim>0?.85:1.04;
        for(const side of [brain.side,-brain.side]) {
            const delta={x:toward.x*push-toward.z*side*level.strafe,z:toward.z*push+toward.x*side*level.strafe};
            const probe={x:enemy.x+delta.x*1.68,y:gunHeight,z:enemy.z+delta.z*1.68};
            if(!botDirect(enemy,probe,brain.nav.rectangles,true) || !botTrace(probe,visible)) continue;
            if(side!==brain.side) {
                brain.side=side;
                brain.strafeAt=enemy.age+.38;
            }
            return {...delta,pace:speed};
        }
        return clear?{x:0,z:0,pace:0}:botRoute(enemy,visible,1.03);
    }
    if(brain.magazine===0 && !brain.reloadAt) brain.reloadAt=enemy.age+1.10;
    if(brain.memory && enemy.age<brain.searchUntil && Math.hypot(enemy.x-brain.memory.x,enemy.z-brain.memory.z)>3.3) {
        const path=botRoute(enemy,brain.memory,1.18);
        if(path.pace>0 && brain.stuck<.46) return path;
    }
    return botRoam(enemy,brain.memory || {x:0,y:2,z:0});
}

function botShoot(enemy,target,level,profile) {
    const brain=enemy.bot, pose=enemyPose(enemy);
    const root={x:enemy.x,y:pose.base+2.06*pose.scale,z:enemy.z};
    if(!botTrace(root,target)) return false;
    const x=target.x+brain.velocity.x*.026*profile.dash;
    const z=target.z+brain.velocity.z*.026*profile.dash;
    const dx=x-root.x,dz=z-root.z,dy=target.y-root.y;
    const distance=Math.hypot(dx,dz);
    const sway=(level.accuracy*(1+distance*.030))*(player.dashLeft>0?1.55:1);
    const radians=(Math.random()-.5)*sway/Math.max(3,distance);
    const direction=getCameraForward(Math.atan2(dx,-dz)+radians,
        Math.atan2(dy,distance)+(Math.random()-.5)*sway*.66/Math.max(3,distance));
    const cap=coverDistance(root.x,root.y,root.z,direction,profile.sight+5);
    const ground=direction.y<-.001 ? -root.y/direction.y : Infinity;
    const maximum=Math.min(cap,ground);
    const playerBox={x:player.x,y:player.y-EYE_HEIGHT,z:player.z,w:1.45,d:1.45,h:2.65};
    const hit=rayIntersectsBox(root.x,root.y,root.z,direction.x,direction.y,direction.z,playerBox,maximum);
    const end=hit===null?maximum:hit;
    const barrel=Math.min(end,1.15);
    tracers.push({from:{x:root.x+direction.x*barrel,y:root.y+direction.y*barrel,z:root.z+direction.z*barrel},
        x:root.x+direction.x*end,y:root.y+direction.y*end,z:root.z+direction.z*end,color:'#ffc785',life:.13});
    enemy.shotFlash=.104;
    brain.magazine--;
    if(distance<53) playSound('enemy');
    if(hit!==null && hit<maximum-.012) hurtPlayer(level.damage);
    return true;
}

function updateDuelBot(enemy,dt) {
    const level=difficulty[state.difficulty], profile=botProfiles[state.difficulty];
    if(!enemy.bot) {
        const spawn=spawnInArena(activeMap,'h',state.round);
        enemy.bot={nav:botNav(activeMap),phase:'open',started:enemy.age,side:enemy.sidestep,dt,
            path:[],repath:0,aim:0,seenFor:0,velocity:{x:0,z:0},lastPlayerShot:state.shots,listenAt:0,
            memory:{...spawn,y:2.15},searchUntil:enemy.age+30,magazine:profile.burst*3,
            reloadAt:0,planAt:enemy.age+.24,strafeAt:enemy.age+.65,nextFlank:enemy.age+1.8,nextDodge:0,
            cover:null,coverUntil:0,switches:0,stuck:0};
    }
    const brain=enemy.bot;
    brain.dt=dt;
    enemy.age+=dt;
    enemy.hitFlash=Math.max(0,enemy.hitFlash-dt);
    enemy.shotFlash=Math.max(0,enemy.shotFlash-dt);
    enemy.slide=Math.max(0,enemy.slide-dt);
    enemy.attack=Math.max(0,enemy.attack-dt);
    botAir(enemy,dt);
    if(enemy.stun>0) {
        enemy.stun=Math.max(0,enemy.stun-dt);
        brain.aim=0;
        return;
    }
    if(brain.reloadAt>0 && enemy.age>=brain.reloadAt) {
        brain.magazine=profile.burst*3;
        brain.reloadAt=0;
    }
    const contact=botObserve(enemy,profile);
    const move=botMovement(enemy,level,profile,contact);
    const norm=Math.max(1,Math.hypot(move.x,move.z));
    const stride=move.pace*enemy.speed*dt;
    const previousX=enemy.x,previousZ=enemy.z;
    const touched=botSweep(enemy,move.x/norm*stride,move.z/norm*stride);
    const actual=Math.hypot(enemy.x-previousX,enemy.z-previousZ);
    enemy.stride+=actual*2.7;
    if(stride>.02 && actual<stride*.23) {
        brain.stuck+=dt;
        if(brain.stuck>.32) {
            brain.repath=0;
            brain.planAt=0;
            brain.side*=-1;
            brain.dodge=null;
            brain.flank=null;
            if(brain.stuck>.58) {
                brain.cover=null;
                brain.roam=null;
                botPhase(enemy,'open');
            }
        }
    } else brain.stuck=Math.max(0,brain.stuck-dt*1.8);
    if(touched && brain.dodge && actual<stride*.64) brain.dodge=null;
    const face=contact.visible?horizontalDirection(enemy.x,enemy.z,contact.visible.x,contact.visible.z):
        Math.hypot(move.x,move.z)>.06?move:brain.memory?horizontalDirection(enemy.x,enemy.z,brain.memory.x,brain.memory.z):move;
    if(Math.hypot(face.x,face.z)>.03) {
        const wanted=Math.atan2(face.x,-face.z);
        const delta=Math.atan2(Math.sin(wanted-enemy.yaw),Math.cos(wanted-enemy.yaw));
        enemy.yaw=(enemy.yaw+clamp(delta,-profile.turn*dt,profile.turn*dt))%(Math.PI*2);
    }

    const canFire=contact.visible && (brain.phase==='open' || brain.phase==='expose') &&
        !brain.reloadAt && brain.magazine>0 && state.spawnGrace<=0;
    if(!canFire) {
        brain.aim=0;
        return;
    }
    const aimAngle=Math.atan2(contact.visible.x-enemy.x,enemy.z-contact.visible.z);
    const delta=Math.atan2(Math.sin(aimAngle-enemy.yaw),Math.cos(aimAngle-enemy.yaw));
    if(Math.abs(delta)>.29) {
        brain.aim=0;
        return;
    }
    if(!brain.aim) brain.aim=enemy.age+profile.aim;
    if(enemy.age<brain.aim || enemy.attack>0) return;
    if(botShoot(enemy,contact.visible,level,profile)) {
        if(brain.phase==='expose') brain.peekShot++;
        enemy.attack=level.fireGap*(brain.phase==='expose'?.72:.90)+Math.random()*.10;
        if(brain.magazine===0) brain.planAt=0;
    } else brain.aim=enemy.age+profile.aim*.5;
}


function updateCombatant(enemy,dt) {
    if(state.mode==='duel' && enemy.role==='duelist') return updateDuelBot(enemy,dt);
    enemy.age+=dt;
    enemy.hitFlash=Math.max(0,enemy.hitFlash-dt);
    enemy.shotFlash=Math.max(0,enemy.shotFlash-dt);
    enemy.slash=Math.max(0,enemy.slash-dt);
    enemy.slide=Math.max(0,enemy.slide-dt);
    enemy.attack=Math.max(0,enemy.attack-dt);
    if(enemy.jumpV || enemy.lift) {
        enemy.jumpV-=25*dt;
        enemy.lift+=enemy.jumpV*dt;
        if(enemy.lift<=0) {
            enemy.lift=0;
            enemy.jumpV=0;
        }
    }
    if(enemy.stun>0) {
        enemy.stun=Math.max(0,enemy.stun-dt);
        return;
    }
    const spec=enemyClasses[enemy.role];
    const toward=horizontalDirection(enemy.x,enemy.z,player.x,player.z);
    const distance=toward.distance;
    const melee=enemy.role==='runner';
    const visible=lineOfFire(enemy,melee ? 3.5 : spec.range);

    if(melee) {
        if(enemy.windup>0) {
            enemy.windup-=dt;
            if(enemy.windup<=0) {
                enemy.windup=0;
                enemy.slash=.24;
                enemy.attack=.82;
                playSound('swing');
                if(distance<2.85 && visible && player.y<4.35) hurtPlayer(14);
            }
        } else if(enemy.attack===0 && distance<2.5 && visible) {
            enemy.windup=.35;
        }
    } else if(visible) {
        const aimDuration=spec.aim;
        if(enemy.windup>0) {
            enemy.windup-=dt;
            if(enemy.role!=='sniper' || enemy.windup>.41) aimPoint(enemy,false);
            if(enemy.windup<=0) {
                enemy.windup=0;
                shootRanged(enemy,spec);
                enemy.attack=spec.gap+Math.random()*.22;
            }
        } else if(enemy.attack===0) {
            enemy.windup=aimDuration;
            aimPoint(enemy,true);
        }
    } else {
        enemy.windup=0;
    }
    if(!fighting()) return;

    let move;
    let speed=enemy.speed;
    if(melee && ((distance<1.7 && visible) || enemy.windup>0)) {
        move={x:0,z:0};
    } else if(!melee && visible && distance<(enemy.role==='sniper' ? 66 : 30)) {
        const desired=enemy.role==='sniper' ? 38 : 21;
        const push=clamp((distance-desired)/10,-.75,.82);
        const side=Math.sin(enemy.age*.96)*.42;
        move={x:toward.x*push-toward.z*side,z:toward.z*push+toward.x*side};
        if(enemy.windup>0) speed*=enemy.role==='sniper' ? .10 : .55;
    } else {
        move=routeDirection(enemy,player,dt);
    }
    let mx=move.x, mz=move.z;
    for(const other of enemies) {
        if(other===enemy) continue;
        const gap=horizontalDirection(other.x,other.z,enemy.x,enemy.z);
        if(gap.distance>0 && gap.distance<1.7) {
            mx+=gap.x*(1.7-gap.distance)*.47;
            mz+=gap.z*(1.7-gap.distance)*.47;
        }
    }
    const norm=Math.max(1,Math.hypot(mx,mz));
    const oldX=enemy.x, oldZ=enemy.z;
    moveEntity(enemy,mx/norm*speed*dt,mz/norm*speed*dt,.76,enemy.lift);
    enemy.stride+=Math.hypot(enemy.x-oldX,enemy.z-oldZ)*2.7;
    const facing=visible || enemy.windup>0 || enemy.slash>0 ? toward : move;
    if(Math.hypot(facing.x,facing.z)>.03) enemy.yaw=Math.atan2(facing.x,-facing.z);
}

const NEAR = .14;
let camera = null;
let muzzlePosition=null;
const landscapeCache=new Map();
const colorCache = new Map();

function shade(hex, scale) {
    const key = hex + scale;
    if (!colorCache.has(key)) {
        const word = parseInt(hex.slice(1), 16);
        const red = Math.min(255, Math.round((word >> 16) * scale));
        const green = Math.min(255, Math.round((word >> 8 & 255) * scale));
        const blue = Math.min(255, Math.round((word & 255) * scale));
        colorCache.set(key, `rgb(${red},${green},${blue})`);
    }
    return colorCache.get(key);
}

function cameraPoint(x, y, z) {
    const dx = x - player.x, dy = y - player.y, dz = z - player.z;
    const straight = dx * camera.sy - dz * camera.cy;
    return {x: dx * camera.cy + dz * camera.sy, y: dy * camera.cp - straight * camera.sp, z: dy * camera.sp + straight * camera.cp};
}

function projected(point) {
    return {x: canvas.width / 2 + point.x / point.z * camera.scale, y: canvas.height / 2 - point.y / point.z * camera.scale, z: point.z};
}

function projectPoint(x, y, z) {
    const point = cameraPoint(x, y, z);
    return point.z >= NEAR ? projected(point) : null;
}

function nearIntersection(a, b) {
    const t = (NEAR - a.z) / (b.z - a.z);
    return {x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: NEAR};
}

function clipPolygon(points) {
    const clipped = [];
    let previous = points[points.length - 1];
    for (const point of points) {
        if ((previous.z >= NEAR) !== (point.z >= NEAR)) clipped.push(nearIntersection(previous, point));
        if (point.z >= NEAR) clipped.push(point);
        previous = point;
    }
    return clipped.map(projected);
}

function pathPoints(points, fill, stroke = null) {
    if (points.length < 3) return;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
    }
    if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.stroke();
    }
}

function worldPolygon(points, color, edge = null) {
    pathPoints(clipPolygon(points.map(([x, y, z]) => cameraPoint(x, y, z))), color, edge);
}

function lineWorld(from, to, color, width) {
    let a = cameraPoint(from.x, from.y, from.z);
    let b = cameraPoint(to.x, to.y, to.z);
    if (a.z < NEAR && b.z < NEAR) return;
    if (a.z < NEAR) a = nearIntersection(a, b);
    if (b.z < NEAR) b = nearIntersection(b, a);
    const p = projected(a), q = projected(b);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
}

function boxFace(vertex, indices, color) {
    pathPoints(clipPolygon(indices.map(index => vertex[index])), color, '#09202640');
}

function drawBox(box) {
    const {x, y, z, w, h, d, color, top, style} = box;
    const x0 = x - w / 2, x1 = x + w / 2;
    const z0 = z - d / 2, z1 = z + d / 2;
    const y1 = y + h;
    const world = [
        [x0,y,z0], [x1,y,z0], [x1,y,z1], [x0,y,z1],
        [x0,y1,z0], [x1,y1,z0], [x1,y1,z1], [x0,y1,z1]
    ];
    const v = world.map(([vx, vy, vz]) => cameraPoint(vx, vy, vz));
    if(v.every(point=>point.z<NEAR)) return;
    const aspect=canvas.width/(2*camera.scale)+.04;
    if(v.every(point=>point.z>=NEAR && point.x< -aspect*point.z) || v.every(point=>point.z>=NEAR && point.x>aspect*point.z)) return;
    ctx.lineWidth = 1;
    if (player.y > y1) boxFace(v, [4, 5, 6, 7], top);
    if (player.y < y) boxFace(v, [0, 1, 2, 3], shade(color, .58));
    const faces = [
        [player.z < z0, [0, 1, 5, 4], .88],
        [player.x > x1, [1, 2, 6, 5], .76],
        [player.z > z1, [2, 3, 7, 6], 1.08],
        [player.x < x0, [3, 0, 4, 7], .94]
    ];
    for (const [visible, indices, light] of faces) {
        if (!visible) continue;
        boxFace(v, indices, shade(color, light));
        if(!style) continue;
        const left = world[indices[0]], right = world[indices[1]];
        function panel(xStart, xEnd, yStart, yEnd, tint) {
            const position = (u, height) => [left[0] + (right[0] - left[0]) * u, y + h * height, left[2] + (right[2] - left[2]) * u];
            worldPolygon([position(xStart,yStart),position(xEnd,yStart),position(xEnd,yEnd),position(xStart,yEnd)], tint);
        }
        if (style === 'cargo') {
            panel(.045,.955,.12,.89,shade(color, light * .90));
            for (let i = 0; i < 7; i++) {
                const u = .09 + i * .121;
                panel(u, u + .024, .15, .85, shade(color, light * 1.10));
            }
            panel(.05,.95,.08,.125,shade(top, light));
            panel(.05,.95,.875,.92,shade(top, light));
            panel(.13,.35,.635,.685,'#e6f3cfb8');
            panel(.13,.28,.557,.598,'#e6f3cf91');
        } else if (style === 'stone') {
            panel(.03,.97,.145,.194,shade(color, light * .73));
            panel(.04,.96,.815,.862,shade(top, light * .92));
            panel(.16,.21,.22,.77,shade(color, light * .83));
            panel(.78,.83,.22,.77,shade(color, light * .83));
            panel(.39,.61,.76,.805,'#c8dbc6b7');
        } else if(style==='ice') {
            panel(0,1,.70,.99,'#d1eff178');
            panel(.07,.11,.12,.78,'#d3fcf594');
            panel(.35,.38,.29,.84,'#4e789b83');
            panel(.62,.66,.15,.65,'#b7efffb2');
            panel(.87,.90,.35,.83,'#bde9eeaf');
        } else if(style==='rail' || style==='tower' || style==='wall') {
            panel(.013,.987,.055,.115,shade(top,light*.75));
            panel(.012,.988,.86,.94,shade(top,light*.83));
            if(style==='tower') {
                panel(.08,.20,.21,.78,shade(color,light*.72));
                panel(.79,.92,.21,.78,shade(color,light*.72));
                for(let i=0;i<5;i++) panel(.25+i*.11,.30+i*.11,.55,.72,'#acf4db9b');
            }
            if(style==='rail') {
                for(let i=0;i<5;i++) {
                    panel(.07+i*.19,.15+i*.19,.36,.54,'#f1d38699');
                }
            }
        } else if (style === 'cliff') {
            panel(0,1,0,.24,shade(color, light * .76));
            panel(0,1,.24,.29,shade(color, light * .88));
            panel(0,1,.44,.47,shade(color, light * 1.09));
            panel(0,1,.51,.63,shade(color, light * .92));
            panel(0,1,.76,.81,shade(top, light * .91));
            panel(0,1,.94,1,shade(top, light * .97));
        } else if(['blast','beam','glass','furnace','ruin','leaves','vent'].includes(style)) {
            if(style==='blast') {
                panel(.04,.96,.14,.22,shade(top,light*.80));
                panel(.03,.97,.83,.90,shade(top,light*.96));
                for(let i=0;i<5;i++) panel(.09+i*.185,.14+i*.185,.29,.70,shade(color,light*.75));
            } else if(style==='glass') {
                panel(.04,.96,.21,.83,'#a0edfa63');
                panel(.03,.97,.17,.23,shade(top,light));
                for(let i=0;i<6;i++) panel(.09+i*.16,.105+i*.16,.20,.85,shade(color,light*.68));
            } else if(style==='furnace') {
                panel(.18,.82,.15,.71,'#251d31');
                for(let i=0;i<4;i++) panel(.26+i*.13,.30+i*.13,.28,.53,'#ff9d62');
                panel(.12,.88,.74,.80,shade(top,light*1.02));
            } else if(style==='ruin' || style==='leaves') {
                panel(.05,.97,.68,.94,shade(top,light*.82));
                panel(.09,.40,.56,.75,'#78916a');
                panel(.57,.73,.37,.70,'#618060');
                panel(.14,.87,.11,.15,shade(color,light*.73));
            } else if(style==='vent') {
                panel(.11,.89,.15,.82,'#202c4a');
                for(let i=0;i<5;i++) panel(.15,.85,.22+i*.12,.25+i*.12,shade(top,light*.83));
            } else {
                panel(.025,.985,.17,.39,shade(top,light*.97));
                panel(.025,.985,.71,.80,shade(color,light*.70));
            }
        } else if (style === 'visor') {
            panel(.12,.88,.35,.75,'#17262b');
            panel(.20,.42,.48,.60,'#ffedb4');
            panel(.58,.80,.48,.60,'#ffedb4');
        }
    }
}

function terrainScenery(map) {
    if(landscapeCache.has(map)) return landscapeCache.get(map);
    const items=[], b=map.bound;
    const add=(x,y,z,w,h,d,color,top,style)=>items.push(worldBox(x,y,z,w,h,d,color,top,style));
    for(const side of [-1,1]) {
        if(map.landscape==='docks') {
            for(const z of [-b*.64,b*.52]) {
                const x=side*(b+8);
                add(x,0,z,5,22,6,'#405263','#71999f','tower');
                add(x,20,z-side*5,8,4,24,'#487373','#9ec0ad','cargo');
                add(x-side*4,22,z-side*13,11,.8,2,'#496263','#8ab4a8','cargo');
                add(x-side*8,12,z-side*13,.24,10,.24,'#b0b4a0','#eee6bb');
                add(x-side*8,11.4,z-side*13,2.4,.8,.7,'#ae8a5e','#e2bd79','rail');
            }
        } else if(map.landscape==='frost') {
            for(const z of [-b*.67,-b*.2,b*.7]) {
                const x=side*(b+10);
                add(x,0,z,16,15,24,'#617a97','#c3dddd','ice');
                add(x-side*2,13,z,10,8,17,'#82a2b5','#e4f2f1','ice');
                add(x-side*4,19,z,5,5,9,'#adc9d0','#f5fbef','ice');
            }
            const z=side*(b+11);
            add(0,0,z,13,22,10,'#3b5681','#72adba','tower');
            add(0,20,z,24,3,4,'#516b95','#bdd2d6','tower');
            add(-10,23,z,3,8,2,'#698f9f','#d2e6eb');
            add(10,23,z,3,8,2,'#698f9f','#d2e6eb');
        } else if(map.landscape==='skyline') {
            for(let i=0;i<10;i++) {
                const x=side*(b+10+i%3*4),z=-b+i*14;
                const height=11+(i*13+31)%28;
                add(x,0,z,6+i%3*3,height,7+i%4*2,'#263550','#6866a2','glass');
                add(z,0,x,7+i%4*2,height*.77,7,'#2f3c5e','#8b7fb7','glass');
                add(x,height,z,2,.26,2,'#86d1ed','#e0faff');
            }
        } else if(map.landscape==='canopy') {
            for(let i=0;i<8;i++) {
                const x=side*(b+5+i%3*4),z=-b+i*14;
                add(x,0,z,2.2,10,2.3,'#5d5744','#a68b65','ruin');
                add(x,8,z,11,3.3,9.4,'#385f4b','#81a86b','leaves');
                add(x,11,z,8,2.8,7,'#5f8353','#b7d496','leaves');
                add(z,0,x,6,7+(i%3)*4,9,'#3e6654','#679164','leaves');
            }
        } else {
            for(let i=0;i<5;i++) {
                const height=11+((i*11+side*4+12)%13);
                const x=side*(b+5+(i%3)*4), z=-b+i*b*.48;
                const rock=map.landscape==='mine' ? '#845444' : '#8c6d58';
                const rim=map.landscape==='mine' ? '#c98060' : '#bc936e';
                add(x,0,z,12+(i%2)*4,height,14+i%3*6,rock,rim,'cliff');
                add(x+side*1.8,height-2,z,7,height*.26,8,rock,rim,'cliff');
                add(z,0,x,16,height-2,12,rock,rim,'cliff');
            }
        }
    }
    landscapeCache.set(map,items);
    return items;
}

function paintArenaSky(map,horizon,w,h) {
    if(map.landscape==='frost' && map.groundMarks) {
        const shift=Math.sin(player.yaw)*w*.24;
        const level=clamp(horizon-h*.40,-h*.42,h*.50);
        for(let i=0;i<4;i++) {
            const y=level+i*h*.028;
            const ribbon=ctx.createLinearGradient(0,y-h*.10,0,y+h*.23);
            ribbon.addColorStop(0,'#bd9cff00');
            ribbon.addColorStop(.34,'#80fcd35d');
            ribbon.addColorStop(.56,'#7deed232');
            ribbon.addColorStop(1,'#8eeaee00');
            ctx.fillStyle=ribbon;
            ctx.beginPath();
            ctx.moveTo(-w*.36+shift,y+h*.15);
            ctx.bezierCurveTo(w*.16+shift,y-h*.17,w*.37+shift,y+h*.27,w*.73+shift,y);
            ctx.bezierCurveTo(w*.91+shift,y-h*.12,w*1.12+shift,y-h*.02,w*1.36+shift,y+h*.17);
            ctx.lineTo(w*1.36+shift,y+h*.24);
            ctx.bezierCurveTo(w*.91+shift,y-h*.02,w*.82+shift,y+h*.04,w*.73+shift,y+h*.08);
            ctx.bezierCurveTo(w*.37+shift,y+h*.34,w*.16+shift,y-h*.08,-w*.36+shift,y+h*.22);
            ctx.closePath();
            ctx.fill();
        }
    } else if(map.landscape==='skyline') {
        const moonX=w*.70+Math.sin(player.yaw)*w*.22, moonY=horizon-h*.40;
        const radius=Math.max(10,Math.min(w,h)*.047);
        ctx.fillStyle='#deebff';
        ctx.beginPath();
        ctx.arc(moonX,moonY,radius,0,Math.PI*2);
        ctx.fill();
        ctx.fillStyle='#e2eafdba';
        for(let i=0;i<28;i++) {
            const x=((i*91+Math.sin(player.yaw)*175)%w+w)%w;
            const y=(i*67)%Math.max(1,h*.44);
            if(Math.hypot(x-moonX,y-moonY)>radius+6) ctx.fillRect(x,y,i%4===0?2:1,i%4===0?2:1);
        }
    }
}

function drawGround(horizon) {
    const w=canvas.width,h=canvas.height,map=activeMap;
    const sky=ctx.createLinearGradient(0,0,0,h);
    map.sky.forEach((color,i)=>sky.addColorStop([0,.64,1][i],color));
    ctx.fillStyle=sky;
    ctx.fillRect(0,0,w,h);
    const light={x:w*.79+Math.sin(player.yaw*.8)*w*.22,y:horizon-camera.scale*.34};
    const radius=Math.max(2,Math.min(w,h)*.22);
    const glow=ctx.createRadialGradient(light.x,light.y,1,light.x,light.y,radius);
    glow.addColorStop(0,map.landscape==='frost' ? '#e8fffba9' : '#ffd9aeb9');
    glow.addColorStop(.32,'#f2d6a752');
    glow.addColorStop(1,'#f5dcb400');
    ctx.fillStyle=glow;
    ctx.fillRect(0,0,w,h);
    paintArenaSky(map,horizon,w,h);
    if(map.landscape==='frost') {
        ctx.fillStyle='#ebffff86';
        for(let i=0;i<14;i++) {
            const x=((i*67-player.yaw*121)%w+w)%w;
            const y=((i*i*21+player.z*7)%h+h)%h;
            ctx.fillRect(x,y,1.5+(i%3)*.6,1.5+(i%2));
        }
    }
    const ground=ctx.createLinearGradient(0,clamp(horizon-1,-h,h),0,h+1);
    map.ground.forEach((color,i)=>ground.addColorStop([0,.38,1][i],color));
    ctx.fillStyle=ground;
    const line=clamp(horizon,0,h);
    ctx.fillRect(0,line,w,h-line);

    const structures=terrainScenery(map).slice().sort((a,b)=>cameraPoint(b.x,b.h/2+b.y,b.z).z-cameraPoint(a.x,a.h/2+a.y,a.z).z);
    structures.forEach(drawBox);
    const span=map.bound;
    const step=span>45 ? 8 : 5;
    for(let value=-span;value<=span;value+=step) {
        lineWorld({x:value,y:.013,z:-span},{x:value,y:.013,z:span},'#e7f4e31f',1);
        lineWorld({x:-span,y:.013,z:value},{x:span,y:.013,z:value},'#e7f4e31f',1);
    }

    function stripe(x,z,width,depth,color=map.mark) {
        worldPolygon([[x,.026,z],[x+width,.026,z],[x+width,.026,z+depth],[x,.026,z+depth]],color);
    }
    for(const [x,z,w,d] of map.groundMarks || []) stripe(x,z,w,d);
    for(const side of [-1,1]) {
        const end=side*span*.73;
        const edge=side*span*.83;
        stripe(-span*.82,end,span*1.64,.20);
        stripe(edge,-span*.74,.21,span*1.48);
        for(let n=-3;n<=3;n++) {
            stripe(n*span*.23,end+side*.7,.8,side*2.5);
            if(map.landscape==='docks') stripe(edge-side*3,n*span*.16,side*2.3,.24);
        }
    }
    if(map.landscape==='mine') {
        for(let i=-4;i<=4;i++) {
            stripe(span*.64,i*span*.17,2.8,6,'#b5614894');
            stripe(-span*.64,i*span*.17+.8,-3.6,5,'#dd8d5588');
        }
    } else if(map.landscape==='frost') {
        for(let i=-2;i<=2;i++) {
            stripe(-9,i*span*.22,18,.37,'#e5faf58b');
            stripe(-9,i*span*.22,.38,3.3,'#e5faf58b');
            stripe(9,i*span*.22,-.38,3.3,'#e5faf58b');
        }
    }
}

function groundShadow(x, z, rx, rz) {
    const polygon = [];
    for (let i = 0; i < 10; i++) {
        const angle = Math.PI * 2 * i / 10;
        polygon.push([x + Math.cos(angle) * rx, .028, z + Math.sin(angle) * rz]);
    }
    worldPolygon(polygon,'#132f3060');
}

function canSeeFighter(enemy) {
    const pose=enemyPose(enemy);
    const samples=[[0,2.95,0],[-.52,2.7,0],[.52,2.7,0],[0,.8,0],[-.74,1.88,0],[.74,1.88,0],[0,2,.42],[0,2,-.42]];
    return samples.some(([x,y,z])=>{
        const dx=enemy.x+x-player.x,dy=pose.base+y*pose.scale-player.y,dz=enemy.z+z-player.z;
        const distance=Math.hypot(dx,dy,dz);
        return distance<.1 || coverDistance(player.x,player.y,player.z,{x:dx/distance,y:dy/distance,z:dz/distance},distance)>=distance-.04;
    });
}
function showEnemy(enemy) {
    renderEnemy(enemy);
    if(!inGame()) return;
    const pose=enemyPose(enemy);
    const marker=projectPoint(enemy.x,pose.base+3.65*pose.scale,enemy.z);
    if(!marker || marker.z>80) return;
    const dx=enemy.x-player.x,dy=pose.base+3.33*pose.scale-player.y,dz=enemy.z-player.z;
    const range=Math.hypot(dx,dy,dz);
    if(range<=.1 || coverDistance(player.x,player.y,player.z,{x:dx/range,y:dy/range,z:dz/range},range)<range-.1) return;

    if(enemy.role==='sniper' && enemy.windup>0) {
        const muzzle=enemyOrigin(enemy);
        lineWorld(muzzle,{x:enemy.aimX,y:enemy.aimY,z:enemy.aimZ},'#f0a9ff7f',1.3);
    }
    if(enemy.hitFlash===0 && enemy.hp===enemy.maxHp && !isDuel() && enemy.stun===0) return;
    const width=clamp(950/marker.z,25,65);
    ctx.fillStyle='#111f27e0';
    ctx.fillRect(marker.x-width/2-2,marker.y-2,width+4,8);
    ctx.fillStyle=enemy.stun>0 ? '#cba5ff' : enemyClasses[enemy.role].accent;
    ctx.fillRect(marker.x-width/2,marker.y,width*enemy.hp/enemy.maxHp,4);
}

function drawScene() {
    const pitch = player.pitch + recoilPitch;
    camera = {sy: Math.sin(player.yaw), cy: Math.cos(player.yaw), sp: Math.sin(pitch), cp: Math.cos(pitch),
        scale: canvas.height / 2 / Math.tan(fov * Math.PI / 360)};
    const horizon = canvas.height / 2 + Math.tan(pitch) * camera.scale;
    drawGround(horizon);

    for (const box of obstacles) if (box.style === 'wall') drawBox(box);
    for (const box of obstacles) if (box.style !== 'wall') groundShadow(box.x, box.z, box.w * .64, box.d * .64);
    const visibleFighters=isDuel()?enemies.filter(canSeeFighter):enemies;
    for(const enemy of visibleFighters) groundShadow(enemy.x,enemy.z,.96,.75);
    for (const pickup of pickups) groundShadow(pickup.x, pickup.z, .68, .60);

    const drawables = [];
    function queue(x, z, height, draw) {
        const depth = cameraPoint(x, height, z).z;
        drawables.push({depth, draw});
    }
    for(const box of obstacles) if(box.style!=='wall') queue(box.x,box.z,box.y+box.h/2,()=>drawBox(box));
    for(const item of activeMap.decor || []) queue(item.x,item.z,item.y+item.h/2,()=>drawBox(item));
    for(const enemy of visibleFighters) queue(enemy.x,enemy.z,1.8+enemy.lift,()=>showEnemy(enemy));
    for (const pickup of pickups) {
        const heal = pickup.type === 'medkit';
        const y = .45 + Math.sin(pickup.phase) * .19;
        queue(pickup.x, pickup.z, y, () => drawBox({
            x: pickup.x, y, z: pickup.z, w:.86, h:.64, d:.86,
            color: heal ? '#4bb796' : '#ca8443', top: heal ? '#b5ffdf' : '#ffd188'
        }));
    }
    drawables.sort((a,b) => b.depth - a.depth);
    for (const item of drawables) item.draw();
}



function drawEffects() {
    if (!inGame()) return;
    for (const trace of tracers) {
        ctx.globalAlpha = Math.min(1, trace.life * 8);
        if (trace.from) {
            lineWorld(trace.from,trace,trace.color,2);
        } else {
            const point = projectPoint(trace.x,trace.y,trace.z);
            if (!point) continue;
            ctx.strokeStyle = trace.color;
            ctx.lineWidth = currentWeapon().model==='sniper' ? 2.5 : 1.45;
            ctx.beginPath();
            ctx.moveTo(muzzlePosition?.x ?? canvas.width*.53,muzzlePosition?.y ?? canvas.height*.67);
            ctx.lineTo(point.x,point.y);
            ctx.stroke();
        }
    }
    for (const spark of sparks) {
        const point = projectPoint(spark.x,spark.y,spark.z);
        if (!point) continue;
        ctx.globalAlpha = spark.life / spark.duration;
        ctx.fillStyle = spark.color;
        const size = clamp(37 / point.z, 1.5, 6);
        ctx.fillRect(point.x,point.y,size,size);
    }
    ctx.globalAlpha=1;
    ctx.textAlign='center';
    ctx.textBaseline='bottom';
    for(const label of hitLabels) {
        const pose=enemyPose(label.enemy);
        const point=projectPoint(label.enemy.x+label.offset,pose.base+3.85*pose.scale+(1.18-label.life)*.9,label.enemy.z);
        if(!point) continue;
        ctx.globalAlpha=clamp(label.life*2.8,0,1);
        ctx.lineWidth=3;
        ctx.strokeStyle='#0d212bba';
        ctx.fillStyle=label.head ? '#ffdc94' : '#f0fff3';
        ctx.font='800 15px system-ui,sans-serif';
        const text=`−${label.damage}`;
        ctx.strokeText(text,point.x,point.y);
        ctx.fillText(text,point.x,point.y);
    }
    ctx.globalAlpha=1;
}

function tickVisuals(dt) {
    targetTimer=Math.max(0,targetTimer-dt);
    if(!targetTimer) el('target-hud').hidden=true;
    for(let i=hitLabels.length-1;i>=0;i--) {
        hitLabels[i].life-=dt;
        if(hitLabels[i].life<=0) hitLabels.splice(i,1);
    }
    recoilPitch *= Math.exp(-dt * 12);
    recoilOffset *= Math.exp(-dt * 13);
    muzzleFlash = Math.max(0, muzzleFlash - dt);
    hitTimer = Math.max(0, hitTimer - dt);
    damageTimer = Math.max(0, damageTimer - dt);
    toastTimer = Math.max(0, toastTimer - dt);
    el('hit-marker').style.opacity = Math.min(1, hitTimer * 7);
    el('damage-flash').style.opacity = damageTimer * 3.1;
    if (!toastTimer) toastEl.style.opacity = '0';
    crosshair.style.setProperty('--spread', (isScoped ? .69 : 1) + recoilPitch * 6 + moving * .18);
    const targetFov = isScoped ? currentWeapon().zoomFov : 70 + (player.dashLeft > 0 ? 6 : 0);
    fov += (targetFov - fov) * (1 - Math.exp(-dt * 13));
    for (let i = tracers.length - 1; i >= 0; i--) {
        tracers[i].life -= dt;
        if (tracers[i].life <= 0) tracers.splice(i,1);
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
        const spark = sparks[i];
        spark.life -= dt;
        if (spark.life <= 0) {
            sparks.splice(i,1);
            continue;
        }
        spark.x += spark.vx * dt;
        spark.y += spark.vy * dt;
        spark.z += spark.vz * dt;
        spark.vy -= 10 * dt;
    }
}

const meshFaces=[
    {idx:[0,4,5,1],shade:.72}, {idx:[1,5,6,2],shade:.86},
    {idx:[2,6,7,3],shade:1.01}, {idx:[3,7,4,0],shade:.92},
    {idx:[4,7,6,5],shade:1.16}, {idx:[0,1,2,3],shade:.61}
];

function cuboid(x,y,z,w,h,d,color,pitch=0,roll=0,top=null) {
    return {x,y,z,w,h,d,color,pitch,roll,top};
}

function octagon(x,y,z,radius,length,color) {
    const part=cuboid(x,y,z,0,0,length,color);
    part.vertices=[];
    part.faces=[];
    const ring=8;
    for(const sign of [-1,1]) {
        for(let i=0;i<ring;i++) {
            const angle=(i+.5)*Math.PI*2/ring;
            part.vertices.push([Math.cos(angle)*radius,Math.sin(angle)*radius,sign*length/2]);
        }
    }
    for(let i=0;i<ring;i++) {
        const next=(i+1)%ring;
        part.faces.push({idx:[i,next,next+ring,i+ring],shade:.81+.29*(1+Math.sin((i+1)*Math.PI/4))/2});
    }
    part.faces.push({idx:[0,1,2,3,4,5,6,7],shade:.67},{idx:[8,9,10,11,12,13,14,15],shade:.82});
    return part;
}

function vertexList(part) {
    if(part.vertices) return part.vertices;
    const x=part.w/2, y=part.h/2, z=part.d/2;
    return [[-x,-y,-z],[x,-y,-z],[x,-y,z],[-x,-y,z],[-x,y,-z],[x,y,-z],[x,y,z],[-x,y,z]];
}

function meshPartToFaces(part,transform,faces) {
    const cp=Math.cos(part.pitch), sp=Math.sin(part.pitch), cr=Math.cos(part.roll), sr=Math.sin(part.roll);
    const points=vertexList(part).map(([x,y,z])=>{
        const yy=y*cp-z*sp, zz=y*sp+z*cp;
        return transform(part.x+x*cr-yy*sr,part.y+x*sr+yy*cr,part.z+zz);
    });
    if(points.every(p=>p.z<NEAR)) return;
    const center=transform(part.x,part.y,part.z);
    for(const face of part.faces || meshFaces) {
        const vertices=face.idx.map(index=>points[index]);
        const [a,b,c]=vertices;
        const ab={x:b.x-a.x,y:b.y-a.y,z:b.z-a.z};
        const ac={x:c.x-a.x,y:c.y-a.y,z:c.z-a.z};
        const n={x:ab.y*ac.z-ab.z*ac.y,y:ab.z*ac.x-ab.x*ac.z,z:ab.x*ac.y-ab.y*ac.x};
        const outward=n.x*(a.x-center.x)+n.y*(a.y-center.y)+n.z*(a.z-center.z);
        if((n.x*a.x+n.y*a.y+n.z*a.z)*outward>=0) continue;
        const polygon=clipPolygon(vertices);
        if(polygon.length<3) continue;
        const color=face===meshFaces[4] && part.top ? part.top : shade(part.color,face.shade);
        const depth=vertices.reduce((sum,p)=>sum+p.z,0)/vertices.length;
        faces.push({polygon,depth,color});
    }
}

function drawMesh(parts,transform,outline='#0718204f') {
    const faces=[];
    for(const part of parts) meshPartToFaces(part,transform,faces);
    faces.sort((a,b)=>b.depth-a.depth);
    ctx.lineWidth=1;
    for(const face of faces) pathPoints(face.polygon,face.color,outline);
}

const modelCache=new Map();
const modelProfiles={
    rifle:{side:.43,stock:1.34,front:1.41,receiver:.51,mag:.62},
    carbine:{side:.39,stock:1.17,front:1.16,receiver:.40,mag:.62},
    heavy:{side:.56,stock:1.42,front:1.69,receiver:.56,mag:.67},
    shotgun:{side:.53,stock:1.41,front:1.55,receiver:.45,mag:.10},
    sniper:{side:.45,stock:1.48,front:1.98,receiver:.48,mag:.49},
    smg:{side:.40,stock:.91,front:.98,receiver:.37,mag:.66},
    pistol:{side:.31,stock:.46,front:.85,receiver:.35,mag:.17},
    handcannon:{side:.39,stock:.49,front:1.03,receiver:.42,mag:.20}
};

function modelWeapon(name,accent,mod='stock') {
    const key=[name,accent,mod].join('/');
    if(modelCache.has(key)) return modelCache.get(key);
    const p=modelProfiles[name];
    const pistol=name==='pistol' || name==='handcannon';
    const shotgun=name==='shotgun';
    const body='#425468', steel='#70808b', dark='#243445', grip='#344452';
    const parts=[
        cuboid(0,0,0,p.side,p.receiver,.88,body,0,0,steel),
        cuboid(0,p.receiver*.21,-.16,p.side*.93,p.receiver*.46,.74,steel,0,0,'#9faeb6'),
        cuboid(0,-.42,.28,p.side*.69,.63,.30,grip,.19),
        cuboid(0,-.18,.10,p.side*.53,.09,.51,dark),
        cuboid(-p.side*.51,.021,.02,.045,.073,.63,accent),
        cuboid(p.side*.51,.021,.02,.045,.073,.63,accent),
        cuboid(0,p.receiver*.61,.26,.11,.16,.15,dark,0,0,accent)
    ];
    if(pistol) {
        parts.push(
            cuboid(0,.025,-.44,p.side*.92,p.receiver*.68,p.front*.82,steel),
            cuboid(0,.06,-p.front,.10,.114,.12,accent),
            octagon(0,.02,-p.front+.04,p.side*.23,.23,dark),
            octagon(0,.02,-p.front-.085,p.side*.151,.018,'#101b23')
        );
        for(let i=0;i<5;i++) {
            const z=.38-i*.084;
            parts.push(cuboid(-p.side*.51,.092,z,.042,.16,.026,dark,.12));
            parts.push(cuboid(p.side*.51,.092,z,.042,.16,.026,dark,.12));
        }
    } else {
        const handguard=p.front*.56;
        const wood=shotgun ? '#8c5143' : body;
        const barrel=name==='heavy' ? .12 : name==='sniper' ? .105 : .09;
        const magLength=p.mag*(mod==='extended' ? 1.35 : mod==='quick' ? .78 : 1);
        parts.push(
            cuboid(0,-.017,-p.front*.49,p.side*.87,.30,handguard,wood,0,0,steel),
            octagon(0,.025,-p.front*.70,barrel,p.front*.64,steel),
            octagon(0,.025,-p.front*1.04,barrel*1.37,.25,dark),
            octagon(0,.025,-p.front*1.04-.137,barrel*.66,.016,'#111a20'),
            cuboid(0,-.01,p.stock*.60,p.side*.70,.21,p.stock*.55,dark,-.09),
            cuboid(0,-.06,p.stock*.96,p.side*.73,.52,.17,grip,.10,0,accent),
            cuboid(0,-.19,p.stock*.98,p.side*.76,.10,.15,accent),
            cuboid(0,.21,-p.front*.75,.095,.22,.11,dark,0,0,accent)
        );
        if(!shotgun) parts.push(cuboid(0,-.18-magLength*.5,-.20,p.side*.74,magLength,.38,dark,.16),
            cuboid(0,-.19-magLength,-.19,p.side*.77,.08,.39,mod==='extended' ? accent : steel,.16));
        if(shotgun) parts.push(octagon(0,-.13,-p.front*.70,.105,p.front*.53,dark));
        if(mod==='steady') parts.push(cuboid(0,-.27,-p.front*.56,p.side*.37,.29,.20,accent,-.15));
        for(let i=0;i<5;i++) {
            const z=-p.front*.23-i*handguard/6;
            parts.push(cuboid(-p.side*.45,.012,z,.055,.085,.058,shotgun ? '#e39467' : accent),
                cuboid(p.side*.45,.012,z,.055,.085,.058,shotgun ? '#e39467' : accent));
        }
    }
    if(name==='sniper') {
        parts.push(cuboid(0,.34,-.19,.16,.24,.62,dark),octagon(0,.49,-.37,.17,.99,steel),
            octagon(0,.49,.16,.23,.25,dark),octagon(0,.49,.296,.15,.024,accent),
            octagon(0,.49,-.89,.22,.24,dark),octagon(0,.49,-1.02,.143,.024,'#8ad1e9'));
    }
    const mesh={parts,tip:[0,.025,pistol ? -p.front-.15 : -p.front*1.04-.17]};
    modelCache.set(key,mesh);
    return mesh;
}

function gadgetParts(weapon) {
    return [cuboid(0,0,0,.71,.59,.63,'#203948',0,0,'#657883'),
        cuboid(0,.06,-.11,.65,.38,.60,'#447183'),
        cuboid(0,.27,-.10,.52,.062,.48,weapon.color),
        cuboid(0,.31,.014,.18,.056,.39,'#193044'),
        cuboid(0,.33,.01,.39,.051,.17,weapon.color),
        cuboid(0,-.20,.22,.48,.17,.23,'#31465c')];
}

function bladeMesh() {
    return [
        cuboid(0,0,.13,.14,.13,.42,'#263844'),
        cuboid(0,0,-.07,.29,.13,.12,'#7da790'),
        cuboid(0,0,-.56,.255,.095,.94,'#bdcfcc',0,0,'#edf8e9'),
        cuboid(-.11,.015,-.55,.055,.055,.81,'#70b392'),
        cuboid(0,0,-1.07,.13,.075,.18,'#d6eddc')
    ];
}

function enemyMesh(enemy) {
    const spec=enemyClasses[enemy.role];
    const hit=enemy.hitFlash>0;
    const shirt=hit ? '#fff3df' : spec.shirt;
    const skin=hit ? '#fffbef' : spec.skin;
    const armor=enemy.stun>0 ? '#705fb2' : spec.armor;
    const accent=spec.accent;
    const sniper=enemy.role==='sniper';
    const runner=enemy.role==='runner';
    const gait=Math.sin(enemy.stride)*.32;
    const bladeUp=runner ? (enemy.windup>0 ? (1-enemy.windup/.35)*.86 : enemy.slash>0 ? enemy.slash/.24*.67 : 0) : 0;
    const parts=[
        cuboid(-.36,.59,gait,.52,1.03,.63,armor,gait*.49),
        cuboid(.36,.59,-gait,.52,1.03,.63,armor,-gait*.49),
        cuboid(-.36,.14,gait-.12,.57,.23,.81,'#243441'),
        cuboid(.36,.14,-gait-.12,.57,.23,.81,'#243441'),
        cuboid(0,1.22,0,1.33,.26,.75,armor),
        cuboid(0,1.80,0,1.34,1.15,.72,shirt,0,0,accent),
        cuboid(0,1.84,-.38,1.07,.76,.10,armor),
        cuboid(0,2.15,-.45,.93,.18,.13,accent),
        cuboid(0,1.58,.48,.93,1.06,.35,armor),
        cuboid(0,2.91,0,1.02,1.00,.91,skin,0,0,accent),
        cuboid(-.52,2.86,.02,.19,.30,.28,skin),
        cuboid(.52,2.86,.02,.19,.30,.28,skin),
        cuboid(0,2.63,-.463,.53,.092,.049,armor),
        cuboid(0,2.85,-.481,.15,.22,.13,skin)
    ];
    for(const side of [-1,1]) {
        parts.push(cuboid(side*.37,2.99,-.47,.28,.19,.049,'#162a2b'),
            cuboid(side*.25,2.99,-.504,.095,.10,.045,accent));
        if(!runner) parts.push(cuboid(side*.84,2.06,-.02,.42,.41,.54,shirt),
            cuboid(side*.72,1.91,-.37,.33,.34,.68,armor,-.12),
            cuboid(side*.47,1.98,-.65,.27,.25,.30,skin));
    }
    if(runner) {
        parts.push(cuboid(-.85,1.78,-.16,.36,1.04,.40,shirt,.22+gait*.8,.15),
            cuboid(-.86,1.26,-.28-gait,.28,.31,.30,skin),
            cuboid(.87,1.94+bladeUp*.09,-.26-bladeUp*.25,.39,.85,.42,shirt,.48+bladeUp,.10),
            cuboid(.84,1.68+bladeUp*.77,-.64-bladeUp*.20,.27,.27,.31,skin));
    } else if(sniper) {
        parts.push(cuboid(0,3.34,0,1.12,.23,1.01,armor),
            cuboid(0,3.06,-.49,.99,.31,.15,armor),
            cuboid(.26,3.04,-.59,.32,.17,.085,accent),
            cuboid(-.34,2.49,-.37,.41,.17,.18,armor));
    } else {
        parts.push(cuboid(0,3.27,.03,1.09,.21,.96,enemy.role==='gunner' ? '#b6862e' : armor),
            cuboid(0,3.18,-.46,1.04,.15,.23,accent));
    }
    const model=enemy.modelName || spec.weapon;
    const equipment=runner ? bladeMesh() : model==='gadget' ? gadgetParts({color:accent}) : modelWeapon(model,accent).parts;
    const offset=runner ? {x:.84,y:1.67+bladeUp*.77,z:-.71} : {x:.28,y:1.96,z:-.65};
    const scale=runner ? .80 : sniper ? .65 : .59;
    const slashAngle=runner ? .16+bladeUp*.97 : 0;
    for(const item of equipment) {
        const c=Math.cos(slashAngle), s=Math.sin(slashAngle);
        parts.push({...item,
            x:offset.x+item.x*scale,
            y:offset.y+(item.y*c-item.z*s)*scale,
            z:offset.z+(item.y*s+item.z*c)*scale,
            w:item.w*scale,h:item.h*scale,d:item.d*scale,
            pitch:item.pitch+slashAngle,
            vertices:item.vertices?.map(v=>v.map(n=>n*scale))
        });
    }
    return parts;
}

function renderEnemy(enemy) {
    const pose=enemyPose(enemy);
    const cos=Math.cos(enemy.yaw),sin=Math.sin(enemy.yaw);
    const origin=cameraPoint(enemy.x,pose.base+1.8,enemy.z);
    if(origin.z<-.5 || Math.abs(origin.x)>Math.max(3.5,origin.z*(canvas.width/(2*camera.scale)) + 3.5)) return;
    const transform=(x,y,z)=>cameraPoint(enemy.x+x*cos-z*sin,pose.base+y*pose.scale,enemy.z+x*sin+z*cos);
    drawMesh(enemyMesh(enemy),transform);
    if(enemy.shotFlash>0) {
        const barrel=enemyOrigin(enemy);
        paintMuzzle(projectPoint(barrel.x,barrel.y,barrel.z),enemyClasses[enemy.role].accent,enemy.shotFlash/.12,
            clamp(camera.scale/(origin.z+1)*.18,4,18));
    }
    if(enemy.windup>0 && inGame()) {
        const point=projectPoint(enemy.x,pose.base+3.77*pose.scale,enemy.z);
        if(point && enemy.role!=='runner') {
            paintMuzzle(point,enemyClasses[enemy.role].accent,.66,clamp(camera.scale/(point.z+1)*.13,2,10));
        }
    }
}

function paintMuzzle(point,color,alpha,size) {
    if(!point) return;
    ctx.save();
    ctx.globalAlpha=clamp(alpha,0,1);
    const grad=ctx.createRadialGradient(point.x,point.y,1,point.x,point.y,Math.max(2,size*2));
    grad.addColorStop(0,'#fff2d1');
    grad.addColorStop(.32,color);
    grad.addColorStop(1,'#ffffff00');
    ctx.fillStyle=grad;
    ctx.fillRect(point.x-size*2,point.y-size*2,size*4,size*4);
    ctx.restore();
}

function drawGun() {
    muzzlePosition=null;
    if(!inGame()) return;
    const weapon=currentWeapon();
    if(isScoped && weapon.model==='sniper') return;
    const reloadAngle=reloadLeft>0 ? Math.sin(reloadLeft/weapon.reloadTime*Math.PI) : 0;
    const widthBias=canvas.width/canvas.height;
    const aim=isScoped ? 1 : 0;
    const equipDrop=equipLeft>0 ? equipLeft/.19 : 0;
    const bob=moving*.017;
    const startX=(aim ? .04 : clamp(widthBias*.34,.24,.62))+Math.cos(bobTimer)*bob;
    const startY=(aim ? -.30 : mobile ? -.78 : -.88)+Math.sin(bobTimer)*bob-reloadAngle*.63-equipDrop*.53-recoilOffset*.0027;
    const startZ=1.56+recoilOffset*.0045;
    const heading=aim ? .023 : -.24;
    const roll=-reloadAngle*.35+recoilOffset*.0014;
    const pitch=.047+recoilOffset*.0025+reloadAngle*.10;
    const cr=Math.cos(roll), sr=Math.sin(roll), cs=Math.cos(heading), sn=Math.sin(heading);
    const cp=Math.cos(pitch), sp=Math.sin(pitch);
    const scale=aim ? .88 : .81;
    const point=(x,y,z)=>{
        x*=scale; y*=scale; z*=scale;
        const y1=y*cp-z*sp, z1=y*sp+z*cp;
        const x2=x*cr-y1*sr, y2=x*sr+y1*cr;
        return {x:startX+x2*cs-z1*sn,y:startY+y2,z:startZ-x2*sn-z1*cs};
    };
    const mesh=weapon.gadget ? {parts:gadgetParts(weapon),tip:[0,0,0]} : modelWeapon(weapon.model,weapon.color,weapon.modification);
    const hands=[
        cuboid(.20,-.46,.38,.38,.43,.57,'#607b74',-.23,.18),
        cuboid(.28,-.70,.76,.48,.42,.84,'#243d48',-.45,.16),
        cuboid(.29,-.70,.54,.49,.43,.14,'#407674',-.45,.16),
        cuboid(-.27,-.22,-.62,.35,.28,.55,'#6e8b7c',-.31,-.20),
        cuboid(-.37,-.49,-.19,.45,.37,.81,'#29424b',-.56,-.24),
        cuboid(-.36,-.43,-.34,.44,.36,.13,'#426f70',-.56,-.24)
    ];
    drawMesh([...mesh.parts,...hands],point,'#05182188');
    const tip=point(...mesh.tip);
    muzzlePosition=tip.z>NEAR ? projected(tip) : null;
    if(muzzleFlash>0 && !weapon.gadget) {
        paintMuzzle(muzzlePosition,weapon.color,muzzleFlash/.055,clamp(canvas.height*.025,10,26));
    }
}

updateMenuMode('survival');
let previousTime=performance.now();
function loop(now) {
    const dt=clamp((now-previousTime)/1000,0,.18);
    previousTime=now;
    tickBriefing(now);
    if(inGame()) {
        tickVisuals(dt);
        const steps=Math.max(1,Math.ceil(dt/.027));
        for(let i=0;i<steps && inGame();i++) tickMatch(dt/steps);
        repaint=true;
    }
    if(repaint) {
        drawScene();
        drawEffects();
        drawGun();
        repaint=false;
    }
    requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
