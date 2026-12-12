'use strict';
const el = id => document.getElementById(id);
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const canvas = el('game');
const ctx = canvas.getContext('2d');
const mobile = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && matchMedia('(hover: none)').matches);
// Inline artwork stays available offline and never captures pointer events.
const controlArt={
    fire:'<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M15 1c.4 5-6 8.3-5.4 14.5-1.8-.8-3-2.4-3.3-4.1C-.2 21 6.4 30 16 30c9 0 15.4-9.2 9.6-18.9-.4 1.9-1.5 3.6-2.8 4.4C24.1 10.6 20.6 4.9 15 1Zm1.3 14.4c-.6 3.9-4.3 5.4-4.3 8.4a4.2 4.2 0 0 0 8.4 0c0-2.6-1.5-6.4-4.1-8.4Z"/>',
    scope:'<circle cx="16" cy="16" r="10.8"/><path d="M16 1v8m0 14v8M1 16h8m14 0h8"/><circle cx="16" cy="16" r="1.8" fill="currentColor" stroke="none"/>',
    reload:'<path stroke-width="3" d="M27 14A11.2 11.2 0 0 0 7 9l-2 3m0 0V5m0 7h7M5 18a11.2 11.2 0 0 0 20 5l2-3m0 0v7m0-7h-7"/>',
    jump:'<circle cx="14" cy="6" r="3" fill="currentColor" stroke="none"/><path stroke-width="3.1" d="m5 16 5-5 8 .2 5-7m-8 8-1 7-4 5-6-1m10-4 7-2 4 6"/><path d="M17 29h12"/>',
    dash:'<circle cx="22" cy="5" r="3" fill="currentColor" stroke="none"/><path stroke-width="3" d="m11 12 4-3 5 1 3 5 6-1m-9-4-6 9 6 3 1 7m-7-10-4 6-7 1"/><path d="M3 8h5m-7 8h8m-5 4h2"/>',
    climb:'<path stroke-width="2.7" d="M8 3v26M24 3v26M8 7h16M8 14h16M8 21h16M8 28h16"/>',
    drop:'<path stroke-width="3" d="M16 4v18m-7-7 7 7 7-7M5 28h22"/>',
    mount:'<path d="M4 7v6h24V7M16 4v9m0 0L6 28m10-15 10 15m-10-15v12"/>',
    unmount:'<path d="M6 6 26 26M6 26 26 6" stroke-width="3.5"/>',
    auto:'<path d="M4 13a12 12 0 0 1 20-6l3 3V4m0 6h-6M28 19a12 12 0 0 1-20 6l-3-3v6m0-6h6"/><path fill="currentColor" stroke="none" d="m18 7-9 11h6l-1 7 9-11h-6Z"/>',
    pause:'<path stroke-width="5" d="M11 7v18M21 7v18"/>',
    sound:'<path d="M4 12h6l7-6v20l-7-6H4z" fill="currentColor"/><path d="M21 11a7 7 0 0 1 0 10m4-14a13 13 0 0 1 0 18"/>',
    muted:'<path d="M3 12h6l7-6v20l-7-6H3z" fill="currentColor"/><path d="m21 12 8 8m-8 0 8-8"/>',
    aid:'<rect x="4" y="8" width="24" height="20" rx="4"/><path d="M11 8V4h10v4M16 13v10m-5-5h10" stroke-width="3"/>',
    guard:'<path d="M16 3 5 7v8c0 6 6 12 11 14 5-2 11-8 11-14V7L16 3Zm0 6v14"/>',
    pulse:'<path d="M1 16h8l4-11 5 22 5-11h8M6 8a13 13 0 0 1 21 1M5 23a13 13 0 0 0 22 0"/>',
    primary:'<path fill="currentColor" stroke="none" d="M1 13h7l3-3h9l3 3h8v3H19l3 6-5 1-3-6h-3l-2 6H5l2-7-6 3z"/><path d="M13 8h5"/>',
    secondary:'<path fill="currentColor" stroke="none" d="M1 12h7l3-2h9v3h11v2H19l-2 3h-5l-3 5H5l2-7-6 3z"/><path d="M11 7h9m-5 0v5m5 4 4 6"/>',
    sidearm:'<path fill="currentColor" stroke="none" d="m6 8 22 1v6h-9l-3 4h-4l-2 6H4l4-11-3-1z"/><path d="M14 14h5v4h-6"/>'
};
function showControl(button,icon,label,desktopText=label) {
    button.setAttribute('aria-label',label);
    if(!mobile && !button.dataset.control) {
        if(button.textContent!==desktopText) button.textContent=desktopText;
        return;
    }
    if(button.dataset.icon===icon) return;
    button.dataset.icon=icon;
    button.innerHTML=`<svg aria-hidden="true" focusable="false" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${controlArt[icon]}</svg>`;
}
showControl(el('pause-btn'),'pause','暫停','暫停 · Esc');
showControl(el('sound-btn'),'sound','音效開');
showControl(el('auto-fire-btn'),'auto','自動開火關');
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
    if (state.horde!=='endless' || player.score <= bestScore) return;
    bestScore = player.score;
    try { localStorage.setItem(BEST_KEY, String(bestScore)); } catch {}
}

const sounds = {
    radio: ['triangle', 720, 320, .22, .13],
    rotor: ['triangle', 74, 36, .115, .13],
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
    launch: ['sine', 116, 690, .21, .12],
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
const DASH_TIME = 2.6;
const player = {x: 0, y: EYE_HEIGHT, z: 23, yaw: 0, pitch: 0, velY: 0, canJump: true, hp: 100, maxHp: 100, score: 0, wave: 1, dash: 0, dashLeft: 0, dashX: 0, dashZ: 0};
const weapons=[];
function cover(x, z, w, d, h, color, top, style) {
    return {x, y: 0, z, w, d, h, color, top, style};
}
const enemies = [];
const pickups = [];
const tracers = [];
const sparks = [];
const state = {
    mode: 'survival', mapID:'docks', pkMap:'harbor', spawnGrace:0, difficulty:1, screen: 'menu', phase: 'ready', paused: false, round: 1, wins: 0, losses: 0,
    time: 0, drill:'fixed', horde:'endless', heads:0, streak:0, bestStreak:0, phaseTime: 0, countdown: null, elapsed: 0, shots: 0, hits: 0, kills: 0, summary: null, shield:0
};
let activeMap = null;
let mapRefresh=0;
let obstacles = [];
let arenaBound = 24.2;
let navPoints = [], navEdges = [];
let currentWeaponIdx = 0;
let shotDelay = 0, reloadLeft = 0, equipLeft = 0;
let isScoped = false, autoFire = false, triggerHeld = false;
let recoilOffset = 0, recoilPitch = 0, recoilYaw=0, muzzleFlash = 0, bobTimer = 0, moving = 0;
let aimBlend=0, shotClock=1, boltTravel=0;
const casings=[];
let hitTimer = 0, damageTimer = 0, toastTimer = 0, fov = 70;
let fallbackAim = false, requestedLock = false;

const keys = new Set();
let joyX = 0, joyY = 0;
const blocker = el('blocker');
const hud = el('hud');
const startBtn = el('start-btn');
const crosshair = el('crosshair');
const roundMessage = el('round-message');
const ammoEl = el('ammo');
const toastEl = el('toast');

function isDuel() { return state.mode === 'duel' || state.mode === 'online'; }
function currentWeapon() { return weapons[currentWeaponIdx]; }
function inGame() { return state.screen === 'match' && !state.paused; }
function fighting() { return inGame() && state.phase === 'fight'; }

function updateAmmoHud() {
    const weapon = currentWeapon();
    el('weapon-name').textContent = weapon.name;
    ammoEl.textContent = weapon.gadget ? `${gadgetCharges} 次` : reloadLeft > 0 ? '換彈中' : `${weapon.mag} / ${weapon.reserve}`;
    for(const id of ['btn-shoot','btn-left-fire']) {
        const label=weapon.gadget ? '使用'+weapon.name : id==='btn-left-fire'?'左手開火':'開火';
        showControl(el(id),weapon.gadget?weapon.id:'fire',label);
    }
    el('reload-track').hidden = reloadLeft === 0;
}

function updateVitals() {
    el('hp').textContent = player.hp;
    el('hp-bar').style.transform = `scaleX(${player.hp / player.maxHp})`;
    el('hp-bar').style.background = player.hp <= 30 ? '#ff795d' : 'var(--teal)';
}

function updateMatchHud() {
    const duel = isDuel();
    const teamMatch=isFrontline();
    showFrontHud(teamMatch);
    updateSupportHud();
    updateTrainingHud();
    updateDecisiveHud();
    for (const id of ['duel-balance', 'duel-rival']) el(id).hidden = !duel;
    for (const id of ['survival-balance', 'survival-wave', 'auto-fire-btn']) el(id).hidden = duel || teamMatch;
    el('player-wins').textContent = state.wins;
    el('bot-wins').textContent = state.losses;
    el('duel-opponent-name').textContent=state.mode==='online'?(window.BlockmanBattle?.rivalName || '對手'):'電腦';
    el('survival-balance').hidden=state.mode!=='survival';
    el('score').textContent = player.score;
    el('survival-wave').firstChild.nodeValue = state.mode==='training' ? '目標 ' : '波次 ';
    el('wave').textContent = state.mode==='training' ? state.kills+'/12' : player.wave;
    el('auto-fire-btn').hidden = state.mode!=='survival';
    el('round-label').textContent = teamMatch ? '兵力票' : decisive && state.mode==='duel' && state.phase==='fight' ? '決勝區' : duel ? `第 ${state.round} 回合` : state.mode==='training' ? '射擊靶場' : `剩餘 ${enemies.length} 隻`;
    el('map-label').textContent=activeMap.name;
    updateBossHud();
    refreshClock();
}

function updateBossHud() {
    const titan=state.mode==='survival' && enemies.find(enemy=>bossZombies.includes(enemy.role));
    el('boss-hud').hidden=!titan;
    if (!titan) return;
    el('boss-name').textContent=enemyClasses[titan.role].name;
    el('boss-hp').textContent=`${Math.ceil(titan.hp)} / ${titan.maxHp}`;
    el('boss-bar').style.transform=`scaleX(${titan.hp/titan.maxHp})`;
}

function refreshClock() {
    const timed = isDuel() || isFrontline() || state.mode==='training' || state.mode==='survival' && state.horde==='rush';
    const sec = Math.max(0, timed ? Math.ceil(state.time) : Math.floor(state.elapsed));
    const label = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    if (el('clock').textContent !== label) el('clock').textContent = label;
    el('clock').style.color = timed && sec <= 10 ? 'var(--amber)' : '';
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
    player.rest=null;
    reloadLeft = 0;
    recoilPitch = 0;
    recoilYaw = 0;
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
    showControl(button,'auto',value?'自動開火開':'自動開火關');
    if(mobile && inGame()) showToast(value?'已開啟自動開火':'已關閉自動開火');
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
    player.dashLeft=0;
    triggerHeld = false;
    releaseTouches();
}

function resetEffects() {
    shotDelay = 0;
    reloadLeft = 0;
    equipLeft = 0;
    recoilOffset = 0;
    recoilPitch = 0;
    recoilYaw = 0;
    muzzleFlash = 0;
    aimBlend=0;
    shotClock=1;
    boltTravel=0;
    casings.length=0;
    bobTimer = 0;
    moving = 0;
    hitTimer = 0;
    damageTimer = 0;
    clearCombatCues();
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
    Object.assign(player, {x, y: EYE_HEIGHT, z, yaw, pitch: 0, velY: 0, canJump: true, hp: 100, dash: 0, dashLeft: 0, padLock:0, padFlight:null, climb:null, rest:null});
    fov = hipFieldOfView();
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
    const menu=state.screen==='menu';
    document.body.classList.toggle('in-match',active);
    updateAirdropHud();
    if (!active) {el('btn-interact').hidden=true;el('interaction-hint').hidden=true;}
    blocker.hidden=active || briefing;
    blocker.dataset.view=menu?'lobby':'intermission';
    hud.hidden=!active;
    el('briefing').hidden=!briefing;
    if (active) tickArenaMap(1);
    el('mobile-controls').hidden=!active || !mobile;
    setScope(active && isScoped);
    updateMenuOptions();
    if(active || briefing) return;

    el('command-brand').hidden=!menu;
    el('command-selection').hidden=!menu;
    el('command-footer').hidden=!menu;
    el('mode-buttons').hidden=!menu;
    el('menu-btn').hidden=menu;
    el('menu-actions').hidden=!menu && !state.paused;
    el('command-mast').hidden=!menu && !state.paused;
    for(const id of ['net-open','install-open']) {
        const button=el(id);
        if(button) button.hidden=!menu;
    }
    el('release-notes').hidden=!menu;
    el('personal-record').textContent=`殭屍圍城最高分 ${bestScore.toLocaleString('zh-TW')}`;
    el('control-guide').textContent=mobile ? '左手移動 · 右手瞄準 · 可在操作設定編輯手機按鍵' : 'WASD 移動 · 左鍵射擊 · 右鍵瞄準 · 空白鍵跳躍 · Shift 衝刺 · R 換彈 · E 攀梯／架槍 · 1–4 切換 · Esc 暫停';
    el('control-guide').hidden=!menu;
    const title=el('menu-title');
    const description=el('menu-description');
    const survival=state.mode==='survival';
    const training=state.mode==='training';
    const frontline=isFrontline();
    if(menu) {
        title.textContent=el('mode-'+state.mode).querySelector('strong').textContent;
        el('menu-kicker').textContent='指揮大廳';
        startBtn.textContent='準備出擊';
    } else if(state.paused) {
        title.textContent='遊戲暫停';
        el('menu-kicker').textContent=activeMap.name;
        description.textContent=state.mode==='online'?'連線對局仍在進行。':'繼續後從暫停處接著玩。';
        startBtn.textContent=state.mode==='online'?'繼續對戰':'繼續遊戲';
        el('menu-btn').textContent=state.mode==='online'?'離開對局':'回主選單';
    } else {
        const accuracy=state.shots ? Math.round(state.hits*100/state.shots) : 0;
        title.textContent=state.summary;
        el('menu-kicker').textContent=survival || training || frontline ? activeMap.name : '決鬥結果';
        description.textContent=survival
            ? `得分 ${player.score.toLocaleString('zh-TW')}　·　第 ${player.wave} 波　·　命中率 ${accuracy}%`
            : frontline ? `藍隊 ${Math.ceil(front.tickets.blue)} · 紅隊 ${Math.ceil(front.tickets.red)}　｜　擊倒 ${state.kills} 人`
            : training ? `${drills[state.drill].name} · ${state.kills}/12 靶 · 命中 ${accuracy}% · 爆頭 ${state.heads} · 最長連中 ${state.bestStreak}`
            : `你 ${state.wins}：${state.losses} ${state.mode==='online'?(window.BlockmanBattle?.rivalName || '對手'):'電腦'}　·　命中率 ${accuracy}%`;
        startBtn.textContent=state.mode==='online'?'回連線大廳':survival || training?'重新配裝':'再玩一場';
        el('menu-btn').hidden=state.mode==='online';
    }
}

const gunLibrary = {
    kestrel:{name:'紅隼連發卡賓',short:'紅隼',model:'carbine',summary:'低後座力，適合持續追瞄',sound:'rifle',damage:21,cooldown:.077,pellets:1,spread:.018,zoomFov:52,magSize:28,reloadTime:1.45,recoilPitch:.008,recoilKick:10,color:'#ff8791',range:110,automatic:true,localOnly:true},
    glacier:{name:'冰河精準步槍',short:'冰河',model:'heavy',summary:'半自動中遠程武器',sound:'sniper',damage:56,cooldown:.35,pellets:1,spread:.009,zoomFov:35,magSize:9,reloadTime:1.28,recoilPitch:.032,recoilKick:24,color:'#83caff',range:170,automatic:false,localOnly:true},
    storm:{name:'雷雨輕機槍',short:'雷雨',model:'lmg',summary:'大彈匣，換彈耗時',sound:'rifle',damage:22,cooldown:.104,pellets:1,spread:.029,zoomFov:54,magSize:56,reloadTime:2.35,recoilPitch:.014,recoilKick:16,color:'#f3d28a',range:124,automatic:true,localOnly:true},
    cobalt:{name:'鈷藍雙發散彈',short:'鈷藍',model:'shotgun',summary:'短距離兩發快射，換彈頻繁',sound:'shotgun',damage:19,cooldown:.22,pellets:8,spread:.105,zoomFov:59,magSize:2,reloadTime:1.13,recoilPitch:.049,recoilKick:32,color:'#87e8eb',range:57,automatic:false,localOnly:true},
    comet:{name:'彗星連發手槍',short:'彗星',model:'pistol',summary:'輕快的連續射擊副武器',sound:'pistol',damage:16,cooldown:.102,pellets:1,spread:.033,zoomFov:61,magSize:16,reloadTime:.94,recoilPitch:.009,recoilKick:8,color:'#efaaff',range:77,automatic:true,localOnly:true},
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
    {name:'第一把步槍', options:['rook','vector','anchor','sentry','kestrel','glacier','storm']},
    {name:'第二把長槍', options:['rook','vector','anchor','sentry','scatter','longshot','needle','ember','kestrel','glacier','storm','cobalt']},
    {name:'手槍', options:['swift','hammer','sparrow','comet']},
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
    blueUnit:{name:'藍隊幹員',skin:'#a2b9bb',shirt:'#326c9f',armor:'#294350',accent:'#69dbff',weapon:'carbine'},
    redUnit:{name:'紅隊幹員',skin:'#beaca6',shirt:'#a45045',armor:'#4f383f',accent:'#ff8a7a',weapon:'rifle'},
    gti:{name:'GTI 特勤幹員',skin:'#a3c5be',shirt:'#23645e',armor:'#112f36',accent:'#ffd17a',weapon:'carbine'},
    fbi:{name:'FBI 支援幹員',skin:'#96a9b4',shirt:'#244a71',armor:'#1b2c40',accent:'#9fe0ff',weapon:'heavy'},
    sprinter:{name:'疾行殭屍',skin:'#b8edd1',shirt:'#236d83',armor:'#143849',accent:'#7cffff',weapon:'knife',hp:43,speed:10.4,damage:11,gap:.64,aim:.24,scale:.90,bonus:25},
    brute:{name:'重甲殭屍',skin:'#ce9c60',shirt:'#6e5243',armor:'#423232',accent:'#ffbc73',weapon:'knife',hp:162,speed:4.4,damage:23,gap:1.2,aim:.55,scale:1.19,bonus:75},
    titan:{name:'巨型殭屍',skin:'#e2a1b1',shirt:'#853c53',armor:'#452339',accent:'#ff6481',weapon:'knife',hp:320,speed:5.1,damage:32,gap:1.4,aim:.77,scale:1.48,bonus:275},
    target:{name:'練習靶',skin:'#bddae5',shirt:'#34526d',armor:'#203040',accent:'#6ddcfd',weapon:'knife',hp:40,speed:0},
    runner:{name:'刀兵殭屍', skin:'#8dc49a', shirt:'#41745c', armor:'#243e35', accent:'#b3ffc6', weapon:'knife', hp:65, speed:6.8},
    gunner:{name:'黃衣槍手', skin:'#dfc88a', shirt:'#e5ad32', armor:'#756030', accent:'#ffdf64', weapon:'rifle', hp:82, speed:5.5, range:42, aim:.67, gap:1.30, damage:12},
    sniper:{name:'狙擊殭屍', skin:'#bca0db', shirt:'#7664ba', armor:'#413c70', accent:'#e6c6ff', weapon:'sniper', hp:59, speed:4.2, range:75, aim:1.25, gap:2.65, damage:24},
    duelist:{name:'競技對手', skin:'#fed3a3', shirt:'#db744e', armor:'#744735', accent:'#ffc785', weapon:'carbine', hp:100, speed:6.3, range:46, aim:.46, gap:.65, damage:16}
};

const extraZombies={
    crawler:['伏地殭屍','runner','#a3cf87',53,7.4,{scale:.64,reach:1.9,damage:12}],
    leaper:['躍襲殭屍','sprinter','#76eea0',72,8.4,{hop:9.1,damage:15}],
    charger:['衝撞殭屍','brute','#ff984c',105,6.3,{rush:1.95,reach:2.8}],
    stalker:['游擊殭屍','runner','#9ba3ff',76,8.8,{weave:.63,aim:.18,damage:16}],
    guard:['護甲殭屍','brute','#87c5fa',113,4.9,{guard:.46}],
    bloater:['爆裂殭屍','brute','#e4d94d',96,5.5,{blast:4.8,damage:12}],
    nurse:['治癒殭屍','runner','#6cf6be',82,4.6,{heal:13,damage:8}],
    regenerant:['再生殭屍','brute','#86cf62',118,5.4,{regen:7}],
    splitter:['分裂殭屍','runner','#ff86d5',124,6.1,{split:true,reach:2.7}],
    spitter:['酸液殭屍','gunner','#d5f36d',79,5.8,{range:29,aim:.70,gap:1.05,damage:13}],
    hunter:['獵手殭屍','gunner','#f3a0ae',87,8.2,{range:36,aim:.40,gap:.66,damage:9,weave:.48}],
    ravager:['狂暴殭屍','brute','#ff7e66',143,6.5,{rage:true,damage:27}],
    warden:['鐵衛首領','titan','#99b8e8',270,5.3,{guard:.53,reach:4.1,damage:28}],
    juggernaut:['裂地首領','titan','#ff926b',295,5.7,{reach:5.4,rush:1.6,damage:35}]
};
for(const [id,[name,base,accent,hp,speed,traits]] of Object.entries(extraZombies)) {
    enemyClasses[id]={...enemyClasses[base],name,accent,hp,speed,skin:accent,shirt:accent,armor:'#28303a',...traits};
}

const supportInterval=5;
const supportBrief='第 5 波開場派 8 名 FBI，第 10 波換 8 名 GTI，之後每 5 波升級。';
const hordes={
    endless:{name:'無盡圍城',note:supportBrief,brief:supportBrief},
    rush:{name:'三分鐘急襲',note:supportBrief,brief:'撐滿 3 分鐘。第 5 波起每 5 波增援 8 人，第 10 波換 GTI。'},
    bosses:{name:'首領連戰',note:'連闖五波首領。第 5 波開場有 8 名 FBI 支援。',brief:'第 5 波與 8 名 FBI 幹員一起迎戰鐵衛和裂地首領。'}
};
const regularZombies=['runner','sprinter','crawler','gunner','leaper','brute','charger','stalker','guard','sniper','bloater','nurse','regenerant','splitter','spitter','hunter','ravager'];
const bossZombies=['titan','warden','juggernaut'];

function waveRoles(wave,variant) {
    if(variant==='bosses') {
        const guards=regularZombies.slice(0,Math.min(regularZombies.length,5+wave*3));
        return [...(wave===5?['warden','juggernaut']:[bossZombies[(wave-1)%3]]),...Array.from({length:2+wave},(_,i)=>guards[(wave*2+i*3)%guards.length])];
    }
    const level=variant==='rush'?wave+3:wave;
    const pool=regularZombies.slice(0,Math.min(regularZombies.length,2+level*2));
    const count=Math.min((variant==='rush'?8:5)+wave,23);
    return Array.from({length:count},(_,i)=> level%5===0 && i===0 ?
        bossZombies[(Math.floor(level/5)-1)%3] : wave===1 && variant==='endless' && i<4 ?
        'runner' : pool[(wave*3+i)%pool.length]);
}

function zombieDeath(enemy) {
    const spec=enemyClasses[enemy.role];
    if(spec.blast) {
        addSparks(enemy.x,1,enemy.z,spec.accent,12);
        for(const victim of [player,...allies]) {
            if(Math.hypot(victim.x-enemy.x,victim.z-enemy.z)<spec.blast && squadSight(enemy,victim,spec.blast+1)) {
                squadDamage(victim,16,enemy);
            }
        }
    }
    if(spec.split) {
        let children=0;
        for(const [dx,dz] of [[-1.4,.7],[1.4,-.7],[.7,1.4],[-.7,-1.4]]) {
            if(obstructed(enemy.x+dx,0,enemy.z+dz,.72)) continue;
            if(enemies.length>=25) break;
            enemies.push(newEnemy(enemy.x+dx,enemy.z+dz,30,8.1,'crawler'));
            if(++children===2) break;
        }
    }
}

function tickZombieTrait(enemy,spec,distance,visible,dt) {
    if(spec.regen && enemy.hitFlash<=0) enemy.hp=Math.min(enemy.maxHp,enemy.hp+spec.regen*dt);
    if(spec.hop && !enemy.lift && !enemy.jumpV && visible && distance>2.5 && distance<9 && !enemy.attack) {
        enemy.jumpV=spec.hop;
        enemy.attack=.38;
    }
    if(!spec.heal) return;
    enemy.aura=Math.max(0,(enemy.aura??.6)-dt);
    if(enemy.aura) return;
    enemy.aura=1.35;
    for(const other of enemies) {
        if(other!==enemy && other.hp<other.maxHp && Math.hypot(other.x-enemy.x,other.z-enemy.z)<7) {
            other.hp=Math.min(other.maxHp,other.hp+spec.heal);
            addSparks(other.x,2,other.z,spec.accent,2);
        }
    }
}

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

const airfieldMap=field({
    name:'風沙機場',info:'寬闊跑道、兩座機棚與補給區。可沿燈光跑道拉開距離。',bound:112,spawn:[0,33,0],
    wall:'#445157',trim:'#8c9d91',crate:'#446e66',crateTop:'#8da982',rail:'#9b7960',highlight:'#f2b36e',
    sky:['#283e59','#7f9daf','#e8b387'],ground:['#887d64','#655b53','#3a4147'],mark:'#ffc58b90',landscape:'docks',
    layout:[[-38,-27,28,13,9,'t'],[39,29,29,14,9,'t'],[-24,-55,12,7,4,'c'],[22,61,14,9,4.8,'c'],
        [-63,-31,7,24,5,'c'],[63,33,7,24,5,'c'],[-66,37,17,7,4.2,'r'],[66,-37,17,7,4.2,'r'],
        [-28,40,12,6,4,'r'],[28,-40,12,6,4,'c'],[23,15,8,4,2.3,'l'],[-23,-15,8,4,2.3,'l'],
        [38,-66,13,8,5,'r'],[-38,72,13,8,5,'r'],[62,-78,12,9,6,'t'],[-62,78,12,9,6,'t'],
        [-79,-4,7,9,4,'l'],[79,4,7,9,4,'l']],
    groundMarks:[[-10,-94,.48,188],[9.6,-94,.48,188],...Array.from({length:15},(_,i)=>[-.32,-84+i*12,.64,4])]
});

const battlefrontMap=field({
    name:'斷潮河谷',info:'三處據點、兩座水閘和一條中央河道。',bound:150,spawn:[0,114,0],
    wall:'#435359',trim:'#84999b',crate:'#3d7776',crateTop:'#80b4aa',rail:'#9c724d',highlight:'#ffc67f',
    sky:['#243c5a','#7cb2bd','#ecbc93'],ground:['#758e85','#5c736b','#334952'],mark:'#d5f2d694',landscape:'docks',
    layout:[
        [-100,68,20,11,6,'c'],[100,-68,20,11,6,'c'],[-73,55,11,16,5,'r'],[73,-55,11,16,5,'r'],
        [-112,20,12,25,8,'t'],[112,-20,12,25,8,'t'],[-87,-26,10,8,4.5,'c'],[87,26,10,8,4.5,'c'],
        [-69,-26,13,7,4,'r'],[69,26,13,7,4,'r'],[-48,13,6,28,5,'r'],[48,-13,6,28,5,'r'],
        [-52,-65,16,7,5,'c'],[52,65,16,7,5,'c'],[-23,65,25,10,7,'t'],[23,-65,25,10,7,'t'],
        [21,29,16,9,5,'c'],[-21,-29,16,9,5,'c'],[-13,19,4,8,2.6,'l'],[13,-19,4,8,2.6,'l'],
        [-20,2,8,4,2.4,'l'],[20,-2,8,4,2.4,'l'],[-34,44,8,11,4,'c'],[34,-44,8,11,4,'c'],
        [-92,-70,20,11,7,'t'],[92,70,20,11,7,'t'],[-35,-99,14,11,6,'r'],[35,99,14,11,6,'r'],
        [-77,96,11,16,4.8,'c'],[77,-96,11,16,4.8,'c'],[-61,11,10,3,2.3,'l'],[61,-11,10,3,2.3,'l'],
        [-133,-58,11,16,6,'r'],[133,58,11,16,6,'r'],[-125,92,10,18,5.8,'c'],[125,-92,10,18,5.8,'c'],
        [8.8,102,8,3,4.8,'r'],[-8.8,102,8,3,4.8,'r'],[8.8,-102,8,3,4.8,'r'],[-8.8,-102,8,3,4.8,'r'],[-14,91,6,5,2.3,'l'],[14,-91,6,5,2.3,'l']
    ],
    groundMarks:[[-142,-16,284,.33],[-142,16,284,.33],[-79,-120,.39,240],[79,-120,.39,240]],
    zones:[
        {id:'A',name:'西水閘',x:-77,z:0,radius:12},
        {id:'B',name:'中央渡口',x:0,z:0,radius:11},
        {id:'C',name:'東轉運站',x:77,z:0,radius:12}
    ]
});
for(const side of [-1,1]) {
    battlefrontMap.boxes.push(
        worldBox(side*36,0,0,3.2,7.2,4,'#475559','#a4b7ab','tower'),
        worldBox(side*36,6.8,side*8,3.6,.65,19.7,'#516267','#94cad0','beam'),
        worldBox(side*117,0,0,3.1,8,3.1,'#50646a','#b7c8bf','tower'));
}

const maps = {
    airfield:airfieldMap,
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

const PK_RULES=Object.freeze({prep:10000,grace:2200,round:65000});
const modes=['frontline','duel','survival','training'];

function buildArena(spec) {
    const map=field(spec);
    const decor=[], ladders=[], pads=[], rests=[];
    const solid=(x,y,z,w,h,d,style,color=spec.wall,top=spec.trim)=>{
        const box=worldBox(x,y,z,w,h,d,color,top,style);
        map.boxes.push(box);
        return box;
    };
    const prop=(x,y,z,w,h,d,color,top)=>
        decor.push(worldBox(x,y,z,w,h,d,color,top));
    const deck=(x,z,w,d,top)=>solid(x,top-.36,z,w,.36,d,'beam',spec.rail,spec.highlight);
    function ladder(x,z,top,dx,dz) {
        ladders.push({x,z,top,dx,dz,endX:x+dx*2.35,endZ:z+dz*2.35});
        const faceX=x+dx*.69, faceZ=z+dz*.69;
        const rail='#353c46', rung='#ffce7d';
        for(const side of [-1,1]) {
            prop(faceX-dz*side*.62,0,faceZ+dx*side*.62,.14,top+.52,.14,rail,rung);
        }
        for(let y=.32;y<top+.48;y+=.37) {
            prop(faceX,y,faceZ,dx ? .16 : 1.25,.095,dz ? .16 : 1.25,rung,'#fff0b1');
        }
        prop(x,.012,z,1.8,.036,1.8,'#84532c',rung);
    }
    function pad(x,z,dx,dz,carry=12) {
        pads.push({x,z,dx,dz,carry});
        solid(x,0,z,3.4,.14,3.4,'beam','#193644','#83fff0');
        prop(x,.143,z,2.43,.036,2.43,'#287e7f','#46e2bf');
        for(let i=0;i<3;i++) {
            const ox=x+dx*(i-1)*.55, oz=z+dz*(i-1)*.55;
            prop(ox,.183,oz,dx?.24:1.55,.035,dz?.24:1.55,'#d6fff3','#e9fffa');
        }
        const edge=dx||dz;
        prop(x+dx*.7,.22,z+dz*.7,dx?.19:.44,.044,dz?.19:.44,edge?'#153238':'#9ffff2','#153238');
    }
    function rest(x,z,top,yaw) {
        const alongX=Math.abs(Math.cos(yaw))>.5;
        solid(x,top,z,alongX?3.25:.48,1.32,alongX?.48:3.25,'beam',spec.rail,spec.trim);
        prop(x,top+1.32,z,alongX?3.30:.52,.08,alongX?.52:3.30,spec.highlight,'#ffe4a8');
        rests.push({x:x-Math.sin(yaw)*1.18,z:z+Math.cos(yaw)*1.18,top,yaw});
    }
    function stairs(x,z,dx,dz,w,n,rise=.42) {
        for(let i=1;i<=n;i++) {
            const height=i*rise;
            solid(x+dx*(i-1)*1.3,0,z+dz*(i-1)*1.3,dx?1.3:w,height,dz?1.3:w,'stone',spec.wall,spec.crateTop).step=true;
        }
    }
    spec.landmark({solid,prop,deck,ladder,pad,rest,stairs});
    return {...map,decor,ladders,pads,rests,groundMarks:spec.marks,accent:spec.highlight};
}

const pkMaps={
    harbor:buildArena({
        name:'貨港吊臂',info:'三條貨櫃通道。從兩側梯子爬上裝卸台，可以瞄住中路出口。',bound:45,home:35,lane:8,spawn:[8,35,0],
        wall:'#344954',trim:'#8db8b1',crate:'#216b6d',crateTop:'#78bcb2',rail:'#8c6642',highlight:'#ffb566',
        sky:['#182f4e','#6598ad','#efbb7d'],ground:['#7e9890','#4c6264','#2d434c'],mark:'#d9f2c48e',landscape:'docks',
        layout:[[-11,-15,5,22,4.4,'c'],[11,15,5,22,4.4,'c'],[-11,12,5,12,4.8,'c'],[11,-12,5,12,4.8,'c'],
            [-27,-11,6,16,3.7,'c'],[27,11,6,16,3.7,'c'],[0,11,5,3,2,'l'],[0,-11,5,3,2,'l'],
            [8,28,9,2.5,4,'c'],[-8,-28,9,2.5,4,'c'],[-36,25,5,8,4,'r'],[36,-25,5,8,4,'r']],
        marks:[[-30,-29,.32,58],[30,-29,.32,58],[-4,-29,.2,58],[4,-29,.2,58]],
        landmark({solid,prop,deck,ladder,rest}) {
            for(const s of [-1,1]) {
                deck(s*22,s*17,9,10,4.05);
                solid(s*25.6,0,s*17,1.1,3.72,6,'rail','#af6c36','#ffc27c');
                solid(s*18.6,0,s*17,1.1,3.72,6,'rail','#af6c36','#ffc27c');
                ladder(s*22,s*22.95,4.05,0,-s);
                rest(s*22,s*12.6,4.05,s===1?0:Math.PI);
                prop(s*26,4.05,s*18,.9,6.8,1.2,'#a65c32','#f7b76d');
                prop(s*21,10.6,s*18,11,.65,1.4,'#b8753e','#ffce89');
                prop(s*17,6.7,s*18,.13,3.9,.13,'#b5a889','#f9e2a7');
            }
        }
    }),
    aurora:buildArena({
        name:'極光雪橋',info:'上層是可架槍的觀測橋，下層可從橋底穿過。兩端都有梯子。',bound:43,home:34,lane:7,spawn:[7,34,0],
        wall:'#446983',trim:'#a6cadf',crate:'#537e9e',crateTop:'#adf0ef',rail:'#638ca7',ice:'#d5f4ff',highlight:'#9cfff4',
        sky:['#182b5b','#6588b7','#cde4f0'],ground:['#becdda','#829daf','#526c8a'],mark:'#efffffaa',landscape:'frost',
        layout:[[-25,-15,5,16,4.7,'i'],[25,15,5,16,4.7,'i'],[7,27,9,3,3.4,'i'],[-7,-27,9,3,3.4,'i'],
            [-12,17,4,8,2.3,'i'],[12,-17,4,8,2.3,'i'],[31,-8,4,12,4.2,'i'],[-31,8,4,12,4.2,'i']],
        marks:[[-22,-28,.28,56],[22,-28,.28,56],[-23,0,46,.26]],
        landmark({solid,prop,deck,ladder,rest}) {
            deck(0,0,27,7.4,3.9);
            for(const s of [-1,1]) {
                solid(s*10.4,0,0,1.35,3.58,2.4,'tower');
                solid(0,3.9,s*3.52,7.2,1.48,.34,'glass','#587f96','#b7eff2');
                ladder(s*14.45,0,3.9,-s,0);
                rest(s*7.9,s*3.43,3.9,s===1?Math.PI:0);
                prop(s*17,0,s*7,1.5,6.5,1.5,'#4d7184','#9cfff4');
                prop(s*17,6.5,s*7,.65,.55,.65,'#78bad0','#dcffff');
            }
        }
    }),
    forge:buildArena({
        name:'熔爐迴廊',info:'中央是 S 形短巷。踩側門的彈跳板，可以切到熔爐上方的短棧道。',bound:35,home:26,lane:7,spawn:[7,26,0],
        wall:'#533d43',trim:'#cc8b63',crate:'#88503e',crateTop:'#dca571',rail:'#684942',highlight:'#ff8c52',
        sky:['#252134','#805158','#ffc088'],ground:['#926d62','#66474b','#3c2938'],mark:'#ffb575a4',landscape:'mine',
        layout:[[7,20,9,2.6,4,'r'],[-7,-20,9,2.6,4,'r'],[-6,11,18,3.2,4.3,'r'],[6,-11,18,3.2,4.3,'r'],
            [3,2,12,3.3,4.3,'r'],[-24,7,3,13,5,'r'],[24,-7,3,13,5,'r'],[-20,25,8,3,3.4,'c'],[20,-25,8,3,3.4,'c'],
            [-15,-2,3,3,2.1,'l'],[15,2,3,3,2.1,'l']],
        marks:[[-20,-24,.5,48],[19.5,-24,.5,48],[-13,-.7,26,.3]],
        landmark({solid,prop,deck,pad,rest}) {
            for(const s of [-1,1]) {
                deck(s*21,s*8,6.3,10,3.35);
                solid(s*22.8,0,s*7.5,1.3,3.03,4.1,'furnace');
                pad(s*21,s*18,0,-s,12);
                rest(s*21,s*3.55,3.35,s===1?0:Math.PI);
                prop(s*27,0,s*17,3,8.8,3,'#864c3c','#ffa965');
                prop(s*27,8.8,s*17,3.3,.42,3.3,'#ac6943','#ffdc91');
            }
        }
    }),
    canopy:buildArena({
        name:'翡翠階壇',info:'沿寬石階上到雙平台，迴廊繞過中央斷牆。下層側巷能避開高台射線。',bound:39,home:30,lane:7,spawn:[7,30,0],
        wall:'#46584f',trim:'#a5a986',crate:'#6b7760',crateTop:'#b8c694',rail:'#6b7755',highlight:'#c9e79c',
        sky:['#224440','#7caf8e','#f4d6a2'],ground:['#a0ac81','#657952','#3a5847'],mark:'#eff2ba73',landscape:'canopy',
        layout:[[7,24.5,10,2.6,3.8,'r'],[-7,-24.5,10,2.6,3.8,'r'],[-15,0,17,2.4,4.1,'r'],[15,0,17,2.4,4.1,'r'],
            [-23,16,3.2,12,4.1,'r'],[23,-16,3.2,12,4.1,'r'],[-31,-11,4,14,3.5,'r'],[31,11,4,14,3.5,'r'],
            [22,15,7,5,2.4,'l'],[-22,-15,7,5,2.4,'l']],
        marks:[[-27,-24,.24,48],[27,-24,.24,48],[-26,-20,52,.24],[-26,20,52,.24]],
        landmark({solid,prop,rest,stairs}) {
            for(const s of [-1,1]) {
                stairs(s*9,s*17,0,-s,6,7);
                solid(s*9,0,s*4.8,9,3.08,7.6,'ruin').stairLanding=true;
                rest(s*9,s*2.3,3.08,s===1?0:Math.PI);
                solid(s*28,0,s*2,1.6,5.8,1.6,'ruin');
                solid(s*34,0,s*2,1.6,5.8,1.6,'ruin');
                solid(s*31,5.35,s*2,8.3,1.35,2.2,'ruin');
                prop(s*31,6.8,s*2,2.6,.46,1.7,'#668449','#ccf2a1');
            }
        }
    }),
    skyline:buildArena({
        name:'霓虹越頂',info:'掩體之上架著十字天橋。從兩端彈上橋，或由外側梯子換邊攻上平台。',bound:46,home:35,lane:9,spawn:[9,35,0],
        wall:'#303856',trim:'#777aaf',crate:'#594c88',crateTop:'#bb9ee9',rail:'#3b5276',highlight:'#cb9aff',
        sky:['#0e173a','#3e4b84','#a479bd'],ground:['#8292aa','#4e5c80','#2c3657'],mark:'#c4acff9e',landscape:'skyline',
        layout:[[9,28,9,2.4,4,'r'],[-9,-28,9,2.4,4,'r'],[-16,-17,5,11,4.5,'t'],[16,17,5,11,4.5,'t'],
            [30,-11,6,14,3.7,'c'],[-30,11,6,14,3.7,'c'],[34,20,9,5,4.3,'r'],[-34,-20,9,5,4.3,'r'],
            [13,-5,3,7,2.2,'l'],[-13,5,3,7,2.2,'l']],
        marks:[[-37,-27,.3,54],[37,-27,.3,54],[-5,-26,.2,52],[5,-26,.2,52]],
        landmark({solid,prop,deck,ladder,pad,rest}) {
            deck(0,0,29,7.2,4.2);
            deck(0,0,7.2,22,4.2);
            for(const s of [-1,1]) {
                solid(s*10,0,0,1.35,3.86,2,'tower');
                pad(0,s*17,0,-s,13.2);
                ladder(s*15.45,0,4.2,-s,0);
                rest(s*2,s*9,4.2,s===1?Math.PI:0);
                prop(s*14.1,4.2,s*2.8,.65,4.1,.65,'#61508b','#d99fff');
                prop(s*14.1,8.3,s*2.8,1,.24,1,'#a997fa','#e0d2ff');
            }
            solid(0,4.18,0,1.7,1.85,1.7,'vent','#635788','#a595cf');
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
    const guns=['a','b','c','d'].map((key,index)=>{
        const id=kit?.[key];
        return slots[index].options.includes(id) && !gunLibrary[id]?.localOnly ? id : fallback.guns[index];
    });
    const mods=['m0','m1','m2'].map((key,i)=>Object.hasOwn(modifications,kit?.[key])?kit[key]:fallback.mods[i]);
    return {guns,mods};
}

function onlineKit(kit) {
    return {guns:kit.guns.map((id,index)=>gunLibrary[id]?.localOnly ? kits.balanced.guns[index] : id),mods:[...kit.mods]};
}

function weaponsFromKit(kit) {
    return kit.guns.slice(0,3).map((id,i)=>({
        ...modifications[kit.mods[i]].apply(gunLibrary[id]),modification:kit.mods[i]
    }));
}

const trainingMap = {...maps.docks, name:'射擊靶場', info:'四條靶線可配置遠、近與橫移目標。', boxes:maps.docks.boxes.filter(box=>box.style==='wall'),
    spawn:[0,19,0], groundMarks:[[-11,14,22,.22],[-11,4,22,.18],[-11,-3,22,.18],[-11,-12,22,.18],
        [-6.12,-21,.24,35],[5.88,-21,.24,35],[-.08,-21,.16,35]]};

function pickMap(mode) {
    if (mode==='survival') return maps[state.mapID];
    if (mode==='frontline') return battlefrontMap;
    if (mode==='training') return trainingMap;
    return chosenArena(state.pkMap);
}

let savedKit = {guns:[...kits.balanced.guns],mods:[...kits.balanced.mods]};
try {
    const read = JSON.parse(localStorage.getItem('blockman_arsenal_loadout') || 'null');
    if (read && slots.every((slot,i)=>slot.options.includes(read.guns?.[i])) &&
        [0,1,2].every(i=>Object.hasOwn(modifications,read.mods?.[i]))) savedKit = read;
} catch {}
let savedOnlineKit = null;
try {
    const read = JSON.parse(localStorage.getItem('blockman_online_loadout_v1') || 'null');
    if (read) savedOnlineKit=unpackKit(read);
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

let previewedMap = null;

function drawCommandMap() {
    const preview=el('command-map-preview');
    const ratio=Math.min(window.devicePixelRatio || 1,2);
    const width=preview.clientWidth, height=preview.clientHeight;
    const pixelsWide=Math.round(width*ratio), pixelsHigh=Math.round(height*ratio);
    if(!width || !height || (previewedMap===activeMap && preview.width===pixelsWide && preview.height===pixelsHigh)) return;
    preview.width=pixelsWide;
    preview.height=pixelsHigh;
    previewedMap=activeMap;
    const ctx=preview.getContext('2d');
    ctx.scale(ratio,ratio);
    const bound=activeMap.bound;
    const depth=height-20, across=Math.min(width-32,depth*1.75);
    const sx=across/(bound*2), sz=depth/(bound*2);
    const x=position=>width/2+position*sx;
    const z=position=>height/2+position*sz;

    ctx.fillStyle='#101e26';
    ctx.fillRect(0,0,width,height);
    ctx.fillStyle='#193039';
    ctx.fillRect(x(-bound),z(-bound),across,depth);
    ctx.strokeStyle='#b8d2d329';
    ctx.strokeRect(x(-bound),z(-bound),across,depth);
    ctx.strokeStyle='#9cced31c';
    ctx.beginPath();
    for(let i=-3;i<=3;i++) {
        const step=i*bound/4;
        ctx.moveTo(x(-bound),z(step));
        ctx.lineTo(x(bound),z(step));
        ctx.moveTo(x(step),z(-bound));
        ctx.lineTo(x(step),z(bound));
    }
    ctx.stroke();
    if(activeMap===battlefrontMap) {
        ctx.fillStyle='#39627b80';
        ctx.fillRect(x(-bound),z(-16),across,32*sz);
    }
    ctx.fillStyle='#9dcacb55';
    for(const [left,top,w,d] of activeMap.groundMarks || []) {
        ctx.fillRect(x(left),z(top),Math.max(.7,w*sx),Math.max(.7,d*sz));
    }
    for(const box of activeMap.boxes) {
        if(box.style==='wall') continue;
        ctx.fillStyle=box.y>1?'#8eaeb7':box.style==='cargo'?'#4f858b':'#576e7c';
        ctx.fillRect(x(box.x-box.w/2),z(box.z-box.d/2),Math.max(1,box.w*sx),Math.max(1,box.d*sz));
    }
    for(const [markers,color] of [[activeMap.ladders,'#ffd381'],[activeMap.pads,'#6fffe6'],[activeMap.rests,'#f5bbee']]) {
        ctx.fillStyle=color;
        for(const marker of markers || []) ctx.fillRect(x(marker.x)-2,z(marker.z)-2,4,4);
    }
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.font='700 11px system-ui';
    for(const zone of activeMap.zones || []) {
        ctx.beginPath();
        ctx.arc(x(zone.x),z(zone.z),9,0,Math.PI*2);
        ctx.fillStyle='#193c3c';
        ctx.fill();
        ctx.strokeStyle='#98e8d8';
        ctx.stroke();
        ctx.fillStyle='#e3fff5';
        ctx.fillText(zone.id,x(zone.x),z(zone.z));
    }
    const [spawnX,spawnZ]=activeMap.spawn;
    ctx.fillStyle='#9aebe3';
    ctx.beginPath();
    ctx.arc(x(spawnX),z(spawnZ),3.5,0,Math.PI*2);
    ctx.fill();
}

function updateCommandSelection() {
    const variant={
        survival:hordes[state.horde].name,
        frontline:'全面戰場',
        training:drills[state.drill].name,
        duel:'五境對決・'+difficulty[state.difficulty].name
    };
    const briefs={
        survival:hordes[state.horde].brief,
        frontline:'和隊友奪下 A、B、C 據點，耗盡紅隊兵力。',
        training:'60 秒擊倒 12 靶，練習甩槍、跟瞄和控制後座。',
        duel:'先拿下五回合。時間到仍同血量，就在決勝區一較高下。'
    };
    el('menu-description').textContent=briefs[state.mode];
    el('command-variant').textContent=variant[state.mode];
    el('command-deploy-map').textContent=activeMap.name;
    el('command-map-name').textContent=activeMap.name;
    el('command-map-detail').textContent=activeMap.info;
    const size=activeMap.bound*2;
    el('command-map-size').textContent=size+' × '+size;
    el('command-map-preview').setAttribute('aria-label',activeMap.name+'俯視圖');
    const key=el('command-map-key');
    for(const item of key.children) item.hidden=!activeMap[item.dataset.feature]?.length;
    key.hidden=[...key.children].every(item=>item.hidden);
    el('configure-btn').title='目前主武器　'+gunLibrary[savedKit.guns[0]].name;
    drawCommandMap();
}

window.addEventListener('resize',()=>{
    if(state.screen==='menu') drawCommandMap();
});

function updateMenuOptions() {
    const isMenu = state.screen === 'menu';
    el('command-config').hidden=!isMenu;
    el('options').hidden = !isMenu || state.mode==='frontline';
    el('drill-controls').hidden=state.mode!=='training';
    el('drill-help').textContent=drills[state.drill].note;
    for(const button of el('drill-options').children) {
        button.setAttribute('aria-pressed',String(button.dataset.drill===state.drill));
    }
    el('difficulty-controls').hidden = state.mode !== 'duel';
    el('pk-map-controls').hidden=state.mode!=='duel';
    [...el('pk-map-options').children].forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.map===state.pkMap)));
    el('map-controls').hidden = state.mode !== 'survival';
    el('horde-controls').hidden=state.mode!=='survival';
    el('horde-help').textContent=hordes[state.horde].note;
    for(const button of el('horde-options').children) button.setAttribute('aria-pressed',String(button.dataset.horde===state.horde));
    el('configure-btn').hidden = !isMenu;
    el('difficulty-help').textContent = botProfiles[state.difficulty].text;
    [...el('difficulty-options').children].forEach((button,i)=>button.setAttribute('aria-pressed',String(i===state.difficulty)));
    [...el('map-options').children].forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.map===state.mapID)));
    if(isMenu) updateCommandSelection();
}

for(const [id,mode] of Object.entries(hordes)) {
    const button=buttonOption(mode.name,()=>{state.horde=id;updateMenuOptions();});
    button.dataset.horde=id;
    el('horde-options').append(button);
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
    draft=remote ? onlineKit(savedOnlineKit || savedKit) : {guns:[...savedKit.guns],mods:[...savedKit.mods]};
    for(let index=0;index<3;index++) {
        for(const option of el(`slot-${index}`).options) {
            option.hidden=option.disabled=Boolean(remote && gunLibrary[option.value].localOnly);
        }
    }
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
    const selected={guns:[...draft.guns],mods:[...draft.mods]};
    try {
        if (onlineBrief) {
            savedOnlineKit=selected;
            localStorage.setItem('blockman_online_loadout_v1',JSON.stringify(packKit(selected)));
        } else {
            savedKit=selected;
            localStorage.setItem('blockman_arsenal_loadout',JSON.stringify(selected));
        }
    } catch {}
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
    const kit=assigned || savedKit;
    const options=weaponsFromKit(kit);
    selectedGadget={...gadgets[kit.guns[3]],id:kit.guns[3],gadget:true,model:'gadget',automatic:false,zoomFov:70};
    options.push(selectedGadget);
    weapons.splice(0,weapons.length,...options);
    gadgetCharges=1;
    for(let i=0;i<4;i++) {
        const button=el(`w-${i}`);
        button.hidden=i>=options.length;
        if(!options[i]) continue;
        const icon=options[i].gadget ? options[i].id : ['primary','secondary','sidearm'][i];
        showControl(button,icon,`${i+1} ${options[i].name}`,`${i+1} ${options[i].short}`);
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

function spawnPracticeTargets() {
    for(let index=0;index<4;index++) {
        const side=index%2===0?-1:1;
        const lane=index<2?6:9;
        const x=side*lane;
        const moving=state.drill==='strafe'||state.drill==='mixed' && index<2;
        const z=state.drill==='mixed' && index>1 ? -40 : -6-Math.floor(index/2)*9;
        const target=newEnemy(x,z,40,0,'target');
        if(moving) target.track={x,z,range:index<2?4.2:5.1,speed:1.28+index*.26,time:index*.59};
        enemies.push(target);
    }
    updateMatchHud();
}

function spawnWave() {
    const roles=waveRoles(player.wave,state.horde);
    const count=roles.length;
    for(let i=0;i<count;i++) {
        const role=roles[i];
        const spec=enemyClasses[role];
        const phase=2*Math.PI*i/count+Math.random()*.24;
        const base=spec.weapon==='sniper'?48:spec.weapon!=='knife'?33:25;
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
        const enemy=newEnemy(spawn.x,spawn.z,spec.hp+Math.min((player.wave-1)*7,80),spec.speed+Math.min((player.wave-1)*.21,2.4)+(state.horde==='rush'?.8:0),role);
        enemy.attack=.8+Math.random()*.7;
        enemies.push(enemy);
    }
    updateMatchHud();
}

function startRound() {
    state.phase = 'ready';
    state.phaseTime = 2.15;
    state.countdown = null;
    state.time = PK_RULES.round/1000;
    decisive=null;
    state.spawnGrace=0;
    el('spawn-protection').hidden=true;
    enemies.length = 0;
    pickups.length = 0;
    const side = state.round % 2 === 1 ? 1 : -1;
    const level=difficulty[state.difficulty];
    const home=spawnInArena(activeMap,'h',state.round);
    const away=spawnInArena(activeMap,'g',state.round);
    resetPlayer(home.x,home.z,home.a);
    gadgetCharges=1;
    updateAmmoHud();
    const rival=newEnemy(away.x,away.z,100,level.speed,'duelist');
    rival.attack=botProfiles[state.difficulty].aim;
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
        time: 0, elapsed: 0, shots: 0, hits: 0, heads:0, streak:0, bestStreak:0, kills: 0, summary: null, shield:0
    });
    resetInput();
    setMap(state.mode);
    pendingCapture=false;
    equipMatchKit();
    player.score = 0;
    player.wave = 1;
    enemies.length = 0;
    allies.length=0;
    front=arrival=decisive=null;
    pickups.length = 0;
    selectWeapon(0, true);
    if (isDuel()) {
        toggleAutoFire(false);
        startRound();
    } else if(isFrontline()) {
        startFrontline();
    } else {
        resetPlayer(...activeMap.spawn);
        if(state.mode==='training') {
            state.time=60;
            toggleAutoFire(false);
            spawnPracticeTargets();
        } else {
            if(state.horde==='rush') state.time=180;
            spawnWave();
        }
        state.phase='ready';
        state.phaseTime=2.1;
        state.countdown=null;
        showRound('3',state.mode==='training'?'靶場即將開始':'第 1 波即將開始');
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

function hurtPlayer(damage,attacker=null) {
    if((state.mode==='duel' || isFrontline()) && state.spawnGrace>0) return;
    if (!fighting() || player.hp<=0) return;
    if(state.shield>0) damage=Math.max(1,Math.round(damage*.35));
    player.hp = Math.max(0, player.hp - damage);
    damageCue(attacker);
    updateVitals();
    if (player.hp > 0) return;
    if(isFrontline()) frontPlayerDown();
    else if (isDuel()) finishRound('lose', '電腦對手拿下一分');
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
    if(player.climb || player.hp<=0) return;
    if(window.BlockmanBattle?.active) return window.BlockmanBattle.fire();
    if((state.mode==='duel' || isFrontline()) && state.spawnGrace>0) return;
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
    const spread = weapon.spread * (player.rest ? .54 : 1) * (isScoped ? .36 : 1) * (1 + moving * .35 + (player.canJump ? 0 : .25));
    let totalDamage = 0, headHit = false, defeated = false;
    const shotHits=new Map();

    for (let pellet = 0; pellet < weapon.pellets; pellet++) {
        const jitter=pellet===0 && !weapon.automatic ? 0 : spread;
        const direction = getCameraForward(
            player.yaw + recoilYaw + (Math.random() - .5) * jitter,
            player.pitch + recoilPitch + (Math.random() - .5) * jitter
        );
        let distance = coverDistance(player.x, player.y, player.z, direction, weapon.range);
        const floor = direction.y < -.0001 ? -player.y / direction.y : Infinity;
        distance = Math.min(distance, floor);
        let target = null, headshot = false;

        for (const enemy of enemies) {
            const pose=enemyPose(enemy);
            const boxes=[
                {x:enemy.x,y:pose.base+2.37*pose.scale,z:enemy.z,w:1.15*pose.width,h:1.1*pose.scale,d:1.15*pose.width},
                {x:enemy.x,y:pose.base+.12,z:enemy.z,w:1.85*pose.width,h:2.25*pose.scale,d:1.45*pose.width}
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
        if(!headshot && enemyClasses[target.role].guard) damage=Math.max(1,Math.round(damage*enemyClasses[target.role].guard));
        const actual=Math.min(damage,Math.ceil(target.hp));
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
            if(isFrontline()) frontDown(target);
            else removeUnit(target,enemies);
            addSparks(target.x, 1.7, target.z, '#ffa36f', 12);
            if (state.mode === 'survival') {
                spawnPickup(target.x, target.z);
                player.score += (headshot ? 150 : 100) + (enemyClasses[target.role].bonus || 0);
                recordScore();
                zombieDeath(target);
                if(!inGame()) return;
                updateMatchHud();
            } else if (state.mode==='training') updateMatchHud();
        }
    }

    shotFeedback(weapon);
    if (totalDamage) {
        for(const [enemy, impact] of shotHits) showHitHealth(enemy,impact.damage,impact.head);
        state.hits++;
        if(headHit) state.heads++;
        state.streak++;
        state.bestStreak=Math.max(state.bestStreak,state.streak);
        hitCue(totalDamage,headHit,defeated);
    } else state.streak=0;
    if(state.mode==='training') updateTrainingHud();
    if (isDuel() && defeated) {
        finishRound('win', headHit ? '爆頭擊倒對手' : '擊倒對手');
    } else if (weapon.mag === 0 && weapon.reserve > 0) {
        reloadWeapon();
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

function nearbyContext() {
    if (!fighting()) return null;
    if (player.climb) return {kind:'drop'};
    if (player.rest) return {kind:'unmount'};
    const feet=player.y-EYE_HEIGHT;
    if (currentWeapon().model==='sniper' && player.canJump) {
        const station=activeMap.rests?.find(rest=>Math.abs(rest.top-feet)<.16 &&
            Math.hypot(player.x-rest.x,player.z-rest.z)<1.65);
        if (station) return {kind:'mount',station};
    }
    if (feet<.35 && player.canJump) {
        const ladder=activeMap.ladders?.find(ladder=>Math.hypot(player.x-ladder.x,player.z-ladder.z)<1.55);
        if (ladder) return {kind:'climb',ladder};
    }
    return null;
}

const contextLabel={mount:'架槍',unmount:'收起',climb:'攀梯',drop:'跳下'};
function refreshInteraction() {
    const action=nearbyContext();
    const button=el('btn-interact');
    if (!action) {
        button.hidden=true;
        el('interaction-hint').hidden=true;
        return;
    }
    const label=contextLabel[action.kind];
    button.hidden=!mobile;
    if(button.dataset.icon!==action.kind && mobile) showControl(button,action.kind,label);
    const hint=el('interaction-hint');
    hint.hidden=false;
    const text=mobile ? (action.kind==='unmount'?'狙擊槍已架穩':'') : `E · ${label}`;
    if (hint.textContent!==text) hint.textContent=text;
    hint.hidden=!text;
}

function interact() {
    const action=nearbyContext();
    if (!action) return;
    if (action.kind==='drop') player.climb=null;
    if (action.kind==='unmount') player.rest=null;
    if (action.kind==='climb') {
        const {ladder}=action;
        player.climb={...ladder};
        player.dashLeft=0;
        player.velY=0;
        player.canJump=false;
        player.x=ladder.x;
        player.z=ladder.z;
        setScope(false);
    }
    if (action.kind==='mount') {
        player.rest=action.station;
        player.x=action.station.x;
        player.z=action.station.z;
        player.yaw=action.station.yaw;
        player.pitch=0;
        player.dashLeft=0;
        setScope(true);
        showToast('已架槍 · 移動或再按一次收起');
    }
    refreshInteraction();
}

function climbPlayer(dt) {
    const ladder=player.climb;
    const target=ladder.top+EYE_HEIGHT+.035;
    if (player.y<target) {
        player.y=Math.min(target,player.y+dt*5.2);
        return;
    }
    const distance=Math.hypot(ladder.endX-player.x,ladder.endZ-player.z);
    if (distance<.045) {
        player.y=ladder.top+EYE_HEIGHT;
        player.climb=null;
        player.canJump=true;
        playSound('pickup');
        return;
    }
    const step=Math.min(distance,dt*6);
    moveEntity(player,ladder.dx*step,ladder.dz*step,PLAYER_RADIUS,ladder.top+.035);
}

function movePlayerHorizontal(dx,dz) {
    if (dx===0 && dz===0) return;
    const feet=player.y-EYE_HEIGHT;
    if (player.canJump) {
        let step=feet;
        for(const box of activeMap.boxes) {
            if (!(box.step || box.stairLanding) || Math.abs(box.x-player.x-dx)>box.w/2+PLAYER_RADIUS+.03 ||
                Math.abs(box.z-player.z-dz)>box.d/2+PLAYER_RADIUS+.03) continue;
            if (box.h>step && box.h<=feet+.50) step=box.h;
        }
        if (step>feet) player.y=EYE_HEIGHT+step;
    }
    moveEntity(player,dx,dz,PLAYER_RADIUS,player.y-EYE_HEIGHT);
}

function tickArenaMap(dt) {
    const node=el('pk-minimap');
    const show=(isDuel() && Boolean(activeMap.ladders) || isFrontline() && front!==null) && (typeof aimOptions==='undefined' || aimOptions.minimap);
    if (node.hidden===show) node.hidden=!show;
    if (!show) return;
    mapRefresh-=dt;
    if (mapRefresh>0) return;
    mapRefresh=.1;
    const g=node.getContext('2d'), w=node.width, h=node.height;
    const scale=(w-12)/(activeMap.bound*2);
    const screen=(x,z)=>[w/2+x*scale,h/2+z*scale];
    g.clearRect(0,0,w,h);
    for (const box of obstacles) {
        if (box.style==='wall') continue;
        const [x,z]=screen(box.x-box.w/2,box.z-box.d/2);
        g.fillStyle=box.y>2?'#a9cbd479':'#8299aa46';
        g.fillRect(x,z,Math.max(1,box.w*scale),Math.max(1,box.d*scale));
    }
    for (const [items,color] of [[activeMap.ladders,'#ffd381'],[activeMap.pads,'#6fffe6'],[activeMap.rests,'#f5bbee']]) {
        g.fillStyle=color;
        for (const marker of items || []) {
            const [x,z]=screen(marker.x,marker.z);
            g.fillRect(x-2,z-2,4,4);
        }
    }
    if(isFrontline() && front) {
        for(const zone of front.zones) {
            const [x,z]=screen(zone.x,zone.z);
            const color=zone.contested?'#ffe19b':zone.owner?teams[zone.owner].accent:'#e9fffc';
            g.fillStyle=color;
            g.font='bold 9px system-ui';
            g.textAlign='center';
            g.fillText(zone.id,x,z+3);
        }
        g.fillStyle='#6fd4f0';
        for(const unit of allies) {
            const [x,z]=screen(unit.x,unit.z);
            g.fillRect(x-1,z-1,2,2);
        }
    }
    if(decisive && state.mode==='duel' && state.phase==='fight') {
        const [x,z]=screen(decisive.x,decisive.z);
        g.strokeStyle='#ffe49a';
        g.lineWidth=1.4;
        g.beginPath();
        g.arc(x,z,4,0,2*Math.PI);
        g.stroke();
    }
    const [x,z]=screen(player.x,player.z);
    g.save();
    g.translate(x,z);
    g.rotate(player.yaw);
    g.fillStyle='#effffa';
    g.beginPath();g.moveTo(0,-5.5);g.lineTo(3.6,4);g.lineTo(0,2);g.lineTo(-3.6,4);g.closePath();g.fill();
    g.restore();
}

function jump() {
    if (!fighting() || player.hp<=0) return;
    if (player.climb) {player.climb=null;return;}
    if (!player.canJump) return;
    player.rest=null;
    player.velY = 10.5;
    player.canJump = false;
}

function dash() {
    if (!fighting() || player.hp<=0 || player.dash > 0 || player.climb || player.padFlight) return;
    player.rest=null;
    const input = movementInput();
    player.dash = DASH_TIME;
    player.dashLeft = .21;
    player.dashX = input.magnitude > .07 ? input.x / input.magnitude : Math.sin(player.yaw);
    player.dashZ = input.magnitude > .07 ? input.z / input.magnitude : -Math.cos(player.yaw);
    setScope(false);
    playSound('dash');
}

function updatePlayer(dt) {
    let move=movementInput();
    if (player.rest && (move.magnitude>.17 || !isScoped)) player.rest=null;
    if (player.rest) move={x:0,z:0,magnitude:0};
    moving=move.magnitude;
    const sprint=player.dashLeft>0;
    player.padLock=Math.max(0,player.padLock-dt);
    if (player.climb) {
        climbPlayer(dt);
    } else {
        const pad=player.canJump && !player.padLock && activeMap.pads?.find(pad=>
            Math.abs(player.x-pad.x)<1.45 && Math.abs(player.z-pad.z)<1.45 && player.y<EYE_HEIGHT+.24);
        if (pad) {
            player.rest=null;
            player.dashLeft=0;
            player.padFlight=pad;
            player.padLock=1.25;
            player.velY=15.8;
            player.canJump=false;
            playSound('launch');
            showToast('彈跳板');
        }
        const flight=player.padFlight;
        const speed=isScoped?6.7:11.2;
        const vx=flight?flight.dx*flight.carry+move.x*2.7:sprint?player.dashX*27:move.x*speed;
        const vz=flight?flight.dz*flight.carry+move.z*2.7:sprint?player.dashZ*27:move.z*speed;
        movePlayerHorizontal(vx*dt,vz*dt);

        const oldFeet=player.y-EYE_HEIGHT;
        player.velY-=23*dt;
        const nextFeet=oldFeet+player.velY*dt;
        let floor=0, ceiling=Infinity;
        for (const box of obstacles) {
            const margin=box.step || box.stairLanding?PLAYER_RADIUS+.03:.45;
            if (Math.abs(player.x-box.x)>box.w/2+margin || Math.abs(player.z-box.z)>box.d/2+margin) continue;
            const top=box.y+box.h;
            if (oldFeet>=top-.04) floor=Math.max(floor,top);
            if (box.y>0 && oldFeet+2.63<=box.y+.035) ceiling=Math.min(ceiling,box.y-2.63);
        }
        player.canJump=player.velY<=0 && nextFeet<=floor;
        if (player.canJump) {
            player.y=floor+EYE_HEIGHT;
            player.velY=0;
            player.padFlight=null;
        } else if (player.velY>0 && nextFeet>=ceiling) {
            player.y=ceiling+EYE_HEIGHT;
            player.velY=0;
        } else {
            player.y=nextFeet+EYE_HEIGHT;
        }
    }
    refreshInteraction();

    bobTimer += dt * (sprint ? 19 : moving * 12);
    player.dash = Math.max(0, player.dash - dt);
    player.dashLeft = Math.max(0, player.dashLeft - dt);
    el('dash-bar').style.transform = `scaleX(${1 - player.dash / DASH_TIME})`;
    el('dash-state').textContent = player.dash > 0 ? `${player.dash.toFixed(1)} 秒` : '就緒';
}

function tickMatch(dt) {
    if(window.BlockmanBattle?.active) return window.BlockmanBattle.tick(dt);
    if(state.phase==='airdrop') return tickSupportIntro(dt);
    if (state.phase === 'ready') {
        const count = Math.max(1, Math.ceil(state.phaseTime / .72));
        if (state.countdown !== count) {
            state.countdown = count;
            showRound(String(count), isFrontline() ? '全面戰場 · 12 對 12' : isDuel() ? '準備決鬥' : state.mode==='training'?'準備進入靶場':'準備迎戰第 1 波');
            playSound('ready');
        }
        state.phaseTime -= dt;
        if (state.phaseTime <= 0) {
            state.phase = 'fight';
            state.spawnGrace=state.mode==='duel'||isFrontline()?PK_RULES.grace/1000:0;
            showRound();
            showToast(isFrontline()?'開戰 · 奪取 A、B、C 據點':isDuel() ? '開戰 · 先贏五回合' : pendingCapture ? '點一下戰場啟用滑鼠瞄準' : state.mode==='training'?'擊倒 12 個練習靶':'第 1 波 · 殭屍來襲');
            playSound('go');
        }
        return;
    }
    if (state.phase === 'resupply') {
        state.elapsed += dt;
        if(state.mode==='survival' && state.horde==='rush') {
            state.time=Math.max(0,state.time-dt);
            if(!state.time) return finishMatch('急襲存活成功');
        }
        refreshClock();
        state.phaseTime -= dt;
        if(state.phaseTime<=0) {
            state.phase='fight';
            spawnWave();
            showRound();
            const boss=enemies.find(enemy=>bossZombies.includes(enemy.role));
            showToast(`第 ${player.wave} 波 · ${boss?enemyClasses[boss.role].name+'現身':'殭屍來襲'}`);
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

    if(player.hp>0) updatePlayer(dt);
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
    if(isFrontline()) {
        tickFrontline(dt);
        return;
    }
    if(state.mode==='survival') {
        for(const ally of allies) {
            updateSupportAgent(ally,dt);
            if(!fighting()) return;
        }
    }

    for (const enemy of enemies) {
        if(state.mode==='training') tickPracticeTarget(enemy,dt);
        else updateCombatant(enemy,dt);
        if (!fighting()) return;
    }

    if (state.mode==='duel') {
        tickDuelTimer(dt);
    } else if(state.mode==='training') {
        state.time=Math.max(0,state.time-dt);
        if(state.kills>=12) finishMatch('靶場挑戰完成');
        else if(!state.time) finishMatch('靶場時間到');
        else if(!enemies.length) {
            for(const weapon of weapons) if(!weapon.gadget) weapon.reserve=Math.max(weapon.reserve,weapon.magSize*2);
            spawnPracticeTargets();
            updateAmmoHud();
        }
    } else {
        state.elapsed += dt;
        updateSupportHud();
        el('threat-status').hidden=!enemies.some(enemy=>enemy.role==='sniper' && enemy.windup>0 && enemy.victim===player);
        updatePickups(dt);
        if(state.horde==='rush') {
            state.time=Math.max(0,state.time-dt);
            if(!state.time) return finishMatch('急襲存活成功');
        }
        if (!enemies.length) {
            if(state.horde==='bosses' && player.wave>=5) return finishMatch('首領連戰通關');
            player.wave++;
            const healed = Math.min(20, player.maxHp - player.hp);
            player.hp += healed;
            for (const weapon of weapons) if(!weapon.gadget) weapon.reserve=Math.max(weapon.reserve,weapon.magSize*2);
            gadgetCharges=1;
            updateVitals();
            updateAmmoHud();
            if(player.wave%supportInterval===0) {
                beginSupport(player.wave);
                updateMatchHud();
                return;
            }
            state.phase='resupply';
            state.phaseTime=state.horde==='rush'?1.2:2.5;
            updateMatchHud();
            showRound('補給時間',`生命 +${healed} · 彈藥已補充 · 第 ${player.wave} 波將至`);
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
    el('command-scroll').scrollTop=0;
    startBtn.focus({preventScroll: true});
}

function updateMenuMode(mode) {
    state.mode=mode;
    allies.length=0;
    front=arrival=decisive=null;
    for(const choice of modes) el(`mode-${choice}`).setAttribute('aria-pressed',String(mode===choice));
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
    else {
        openBriefing(true);
        return;
    }
    updateScreen();
    lockMouse();
    startBtn.blur();
});
el('menu-btn').addEventListener('click',goToMenu);
for(const mode of modes) el(`mode-${mode}`).addEventListener('click',()=>updateMenuMode(mode));

el('pause-btn').addEventListener('click', pauseGame);
el('sound-btn').addEventListener('click', () => {
    muted = !muted;
    if (!muted) unlockAudio();
    showControl(el('sound-btn'),muted?'muted':'sound',muted?'音效關':'音效開');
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
    if (event.code === 'KeyE') interact();
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') dash();
    if(event.code==='KeyG') useGadget();
    if(event.code==='Enter' && state.phase==='airdrop') finishSupport();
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

const hitLabels=[];
let targetTimer=0;

function enemyPose(enemy) {
    const size=enemyClasses[enemy.role].scale || 1;
    return {base:enemy.lift, scale:size*(enemy.slide>0?.70:1), width:size};
}

function showHitHealth(enemy, damage, head) {
    if(bossZombies.includes(enemy.role)) updateBossHud();
    const name = enemyClasses[enemy.role].name;
    const hp=Math.ceil(clamp(enemy.hp,0,enemy.maxHp));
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
    if(!fighting() || player.hp<=0 || !selectedGadget) return;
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

function aimPoint(enemy, initialize, victim=player) {
    if(initialize) {
        enemy.aimX=victim.x;
        enemy.aimY=heightOf(victim)-.26;
        enemy.aimZ=victim.z;
        return;
    }
    const tracking = enemy.role==='sniper' ? .085 : .20;
    enemy.aimX+=(victim.x-enemy.aimX)*tracking;
    enemy.aimY+=(heightOf(victim)-.26-enemy.aimY)*tracking;
    enemy.aimZ+=(victim.z-enemy.aimZ)*tracking;
}

function shootRanged(enemy,spec,victim=player) {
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
    const feet=victim===player?player.y-EYE_HEIGHT:victim.lift;
    const hitbox={x:victim.x,y:feet,z:victim.z,w:1.45,d:1.45,h:2.64};
    const hit=rayIntersectsBox(origin.x,origin.y,origin.z,direction.x,direction.y,direction.z,hitbox,max);
    const end=hit ?? max;
    tracers.push({from:origin,x:origin.x+end*direction.x,y:origin.y+end*direction.y,z:origin.z+end*direction.z,
        color:spec.accent,life:enemy.role==='sniper' ? .22 : .13});
    enemy.shotFlash=.12;
    playSound(enemy.role==='sniper' ? 'sniper' : 'enemy');
    if(hit!==null && hit<max-.01) squadDamage(victim,spec.damage,enemy);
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
    if(hit!==null && hit<maximum-.012) hurtPlayer(level.damage,enemy);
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
    const outside=decisive && Math.hypot(enemy.x-decisive.x,enemy.z-decisive.z)>decisive.radius*.72;
    const move=outside ? botRoute(enemy,decisive,1.30) : decisive && !contact.visible ?
        {x:0,z:0,pace:0} : botMovement(enemy,level,profile,contact);
    if(decisive && brain.phase!=='open') botPhase(enemy,'open');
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
    const victim=enemy.windup>0 && enemy.victim?.hp>0 ? enemy.victim : zombieVictim(enemy);
    enemy.victim=victim;
    const toward=horizontalDirection(enemy.x,enemy.z,victim.x,victim.z);
    const distance=toward.distance;
    const melee=spec.weapon==='knife';
    const reach=spec.reach ?? (enemy.role==='titan'?4.05:enemy.role==='brute'?3.15:2.5);
    const range=melee?reach+.9:spec.range;
    const visible=victim===player?lineOfFire(enemy,range):squadSight(enemy,victim,range);
    tickZombieTrait(enemy,spec,distance,visible,dt);

    if(melee) {
        if(enemy.windup>0) {
            enemy.windup-=dt;
            if(enemy.windup<=0) {
                enemy.windup=0;
                enemy.slash=.24;
                enemy.attack=spec.gap || .82;
                playSound('swing');
                if(distance<reach+.35 && visible && (victim!==player || player.y<(enemy.role==='titan'?5:4.35))) squadDamage(victim,spec.damage || 14,enemy);
            }
        } else if(enemy.attack===0 && distance<reach && visible) {
            enemy.windup=spec.aim || .35;
        }
    } else if(visible) {
        const aimDuration=spec.aim;
        if(enemy.windup>0) {
            enemy.windup-=dt;
            if(enemy.role!=='sniper' || enemy.windup>.41) aimPoint(enemy,false,victim);
            if(enemy.windup<=0) {
                enemy.windup=0;
                shootRanged(enemy,spec,victim);
                enemy.attack=spec.gap+Math.random()*.22;
            }
        } else if(enemy.attack===0) {
            enemy.windup=aimDuration;
            aimPoint(enemy,true,victim);
        }
    } else {
        enemy.windup=0;
    }
    if(!fighting()) return;

    let move;
    let speed=enemy.speed;
    if(spec.rage && enemy.hp<enemy.maxHp*.5) speed*=1.48;
    if(spec.rush && distance>3 && distance<13 && squadSight(enemy,victim,14)) speed*=spec.rush;
    if(melee && ((distance<1.7 && visible) || enemy.windup>0)) {
        move={x:0,z:0};
    } else if(!melee && visible && distance<(enemy.role==='sniper' ? 66 : 30)) {
        const desired=enemy.role==='sniper' ? 38 : 21;
        const push=clamp((distance-desired)/10,-.75,.82);
        const side=Math.sin(enemy.age*.96)*.42;
        move={x:toward.x*push-toward.z*side,z:toward.z*push+toward.x*side};
        if(enemy.windup>0) speed*=enemy.role==='sniper' ? .10 : .55;
    } else {
        move=routeDirection(enemy,victim,dt);
    }
    const weave=spec.weave && distance>3 ? Math.sin(enemy.age*4)*spec.weave : 0;
    let mx=move.x-toward.z*weave, mz=move.z+toward.x*weave;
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
    // Keep the reticle clear when a helper crosses the player's view.
    if(enemy.support) {
        const center=cameraPoint(enemy.x,1.8,enemy.z);
        if(center.z<1.4) return;
        const crossing=Math.abs(center.x)<1.05+center.z*.045 && Math.abs(center.y)<2.1+center.z*.045;
        if(crossing || center.z<3.4) {
            ctx.save();
            ctx.globalAlpha=crossing ? .036 : .12;
            renderEnemy(enemy);
            ctx.restore();
            return;
        }
    }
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
    if(enemy.hitFlash===0 && enemy.hp===enemy.maxHp && !isDuel() && !enemy.team && !enemy.support && enemy.stun===0) return;
    const width=clamp(950/marker.z,25,65);
    ctx.fillStyle='#111f27e0';
    ctx.fillRect(marker.x-width/2-2,marker.y-2,width+4,8);
    ctx.fillStyle=enemy.stun>0 ? '#cba5ff' : enemyClasses[enemy.role].accent;
    ctx.fillRect(marker.x-width/2,marker.y,width*enemy.hp/enemy.maxHp,4);
}

function drawScene(cinematic=false) {
    const pitch = player.pitch + recoilPitch;
    const frame = Math.min(canvas.height,canvas.width*1.28);
    const yaw=player.yaw+(cinematic?0:recoilYaw);
    camera = {sy: Math.sin(yaw), cy: Math.cos(yaw), sp: Math.sin(pitch), cp: Math.cos(pitch),
        scale: frame / 2 / Math.tan(fov * Math.PI / 360)};
    const horizon = canvas.height / 2 + Math.tan(pitch) * camera.scale;
    drawGround(horizon);
    if(isFrontline() && front) renderFrontZones();
    else if(state.mode==='duel') renderDecisivePoint();

    for (const box of obstacles) if (box.style === 'wall') drawBox(box);
    for (const box of obstacles) if (box.style !== 'wall') groundShadow(box.x, box.z, box.w * .64, box.d * .64);
    const units=cinematic ? [] : allies.length ? [...enemies,...allies.filter(unit=>unit.hp>0)] : enemies;
    const visibleFighters=isDuel()?units.filter(canSeeFighter):isFrontline()?
        units.filter(unit=>Math.hypot(unit.x-player.x,unit.z-player.z)<125):units;
    for(const enemy of visibleFighters) {
        const size=enemyClasses[enemy.role].scale || 1;
        groundShadow(enemy.x,enemy.z,.96*size,.75*size);
    }
    for (const pickup of pickups) groundShadow(pickup.x, pickup.z, .68, .60);

    const drawables = [];
    function queue(x, z, height, draw) {
        const depth = cameraPoint(x, height, z).z;
        drawables.push({depth, draw});
    }
    for(const box of obstacles) if(box.style!=='wall' && (!isFrontline() ||
        Math.hypot(box.x-player.x,box.z-player.z)<195)) queue(box.x,box.z,box.y+box.h/2,()=>drawBox(box));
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
            if(trace.helper) ctx.globalAlpha*=.58;
            lineWorld(trace.from,trace,trace.color,trace.helper?1.25:2);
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
    tickCombatCues(dt);
    targetTimer=Math.max(0,targetTimer-dt);
    if(!targetTimer) el('target-hud').hidden=true;
    for(let i=hitLabels.length-1;i>=0;i--) {
        hitLabels[i].life-=dt;
        if(hitLabels[i].life<=0) hitLabels.splice(i,1);
    }
    const animation=gunMotion[currentWeapon().model];
    recoilPitch *= Math.exp(-dt * (animation?.returnRate || 12)*.80);
    recoilYaw *= Math.exp(-dt * (animation?.returnRate || 12)*.85);
    recoilOffset *= Math.exp(-dt * (animation?.returnRate || 13));
    shotClock+=dt;
    boltTravel *= Math.exp(-dt * (animation?.returnRate || 13)*.9);
    aimBlend+=(Number(isScoped)-aimBlend)*(1-Math.exp(-dt*18));
    for(let index=casings.length-1;index>=0;index--) {
        const casing=casings[index];
        casing.time+=dt;
        if(casing.time>.44) casings.splice(index,1);
    }
    muzzleFlash = Math.max(0, muzzleFlash - dt);
    hitTimer = Math.max(0, hitTimer - dt);
    damageTimer = Math.max(0, damageTimer - dt);
    toastTimer = Math.max(0, toastTimer - dt);
    el('hit-marker').style.opacity = Math.min(1, hitTimer * 7);
    el('damage-flash').style.opacity = damageTimer * 3.1;
    if (!toastTimer) toastEl.style.opacity = '0';
    crosshair.style.setProperty('--spread', (isScoped ? .69 : 1) + recoilPitch * 6 + moving * .18);
    const targetFov = isScoped ? currentWeapon().zoomFov : hipFieldOfView() + (player.dashLeft > 0 ? 6 : 0);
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
const gunSilhouettes={
    rifle:{body:[.46,.37,.93],finish:'#455d65',receiver:'#6b8b90',reach:1.56,optics:'reflex',feed:'curve',stock:'frame'},
    carbine:{body:[.38,.31,.83],finish:'#395466',receiver:'#5b778a',reach:1.17,optics:'iron',feed:'straight',stock:'slim'},
    heavy:{body:[.55,.40,1.12],finish:'#524956',receiver:'#847480',reach:1.84,optics:'reflex',feed:'straight',stock:'full'},
    shotgun:{body:[.50,.34,.79],finish:'#744c48',receiver:'#96716a',reach:1.51,optics:'bead',feed:'tube',stock:'full'},
    sniper:{body:[.48,.36,1.16],finish:'#4c4a6b',receiver:'#8381a0',reach:2.03,optics:'scope',feed:'straight',stock:'frame'},
    smg:{body:[.38,.46,.69],finish:'#355152',receiver:'#6a9b87',reach:.91,optics:'iron',feed:'through',stock:'slim'},
    pistol:{body:[.28,.25,.64],finish:'#426274',receiver:'#7395ad',reach:.65,optics:'iron',feed:'through'},
    handcannon:{body:[.38,.29,.69],finish:'#745451',receiver:'#b68c76',reach:.89,optics:'bead',feed:'cylinder'},
    lmg:{body:[.62,.52,1.15],finish:'#4e574e',receiver:'#849273',reach:1.85,optics:'reflex',feed:'box',stock:'full'}
};
const gunMotion={
    rifle:{flash:.052,returnRate:15,bolt:.18,shake:1,flashSize:1,shell:'#ffd48b'},
    carbine:{flash:.041,returnRate:17,bolt:.15,shake:.8,flashSize:.78,shell:'#ffe1a9'},
    heavy:{flash:.070,returnRate:12,bolt:.26,shake:1.12,flashSize:1.14,shell:'#ffc568'},
    shotgun:{flash:.082,returnRate:9,bolt:.47,shake:1.30,flashSize:1.40,shell:'#ed835b'},
    sniper:{flash:.087,returnRate:8,bolt:.33,shake:1.35,flashSize:1.24,shell:'#ffd896'},
    smg:{flash:.035,returnRate:19,bolt:.12,shake:.62,flashSize:.65,shell:'#ffe49b'},
    pistol:{flash:.046,returnRate:16,bolt:.20,shake:.74,flashSize:.77,shell:'#ffe2ae'},
    handcannon:{flash:.072,returnRate:11,bolt:.08,shake:1.08,flashSize:1.14,shell:'#ffbd70'},
    lmg:{flash:.063,returnRate:11,bolt:.19,shake:1.11,flashSize:1.08,shell:'#ffdb80'}
};

function modelWeapon(name,accent,mod='stock') {
    const key=[name,accent,mod].join('/');
    if(modelCache.has(key)) return modelCache.get(key);
    const shape=gunSilhouettes[name];
    const [width,height,length]=shape.body;
    const {reach,finish,receiver,feed,stock,optics}=shape;
    const dark='#263441', steel='#91a0a7', black='#131f29';
    const parts=[];
    const block=(x,y,z,w,h,d,color,pitch=0,top,slide)=>
        parts.push({...cuboid(x,y,z,w,h,d,color,pitch,0,top),slide});
    const tube=(x,y,z,r,d,color,slide)=>parts.push({...octagon(x,y,z,r,d,color),slide});
    const hand=name==='pistol' || name==='handcannon';

    block(0,0,0,width,height,length,finish,0,receiver);
    block(0,height*.44,-.05,width*.86,height*.33,length*.87,receiver,-.04,steel,hand?'bolt':undefined);
    block(0,-height*.49,.09,width*.9,.095,length*.82,dark);
    block(.085,-.37,.29,width*.62,.56,.29,dark,.23,receiver);
    block(0,-.34,.045,width*.59,.06,.34,dark);
    block(0,-.26,-.11,width*.56,.19,.049,dark);
    block(width*.5,.001,.11,.026,.086,.33,accent,0,steel);
    block(-width*.5,.001,.11,.026,.086,.33,accent);
    block(width*.49,.104,-.12,.024,.15,.25,black,0,undefined,'bolt');
    block(width*.56,.129,-.05,.116,.065,.105,steel,0,undefined,'bolt');

    if(stock==='frame') {
        block(0,.055,.65,width*.70,.13,.45,dark);
        block(0,-.17,.78,width*.68,.10,.36,finish,-.27);
        block(0,-.066,1.00,width*.85,.40,.12,receiver,.11);
        block(0,-.072,1.073,width*.89,.42,.06,black,.11);
    } else if(stock==='full') {
        block(0,-.069,.72,width*.89,.28,.51,finish,-.15,receiver);
        block(0,-.12,1.01,width,.47,.19,receiver,.11,dark);
        block(0,-.13,1.12,width,.48,.065,black,.11);
    } else if(stock==='slim') {
        for(const side of [-1,1]) block(side*width*.33,.008,.69,.075,.105,.48,steel);
        block(0,-.058,.955,width*.81,.31,.092,dark,.11);
    }
    const barrelY=hand?.075:.038;
    if(feed==='tube') {
        tube(0,barrelY,-.95,.127,1.02,steel);
        tube(0,-.115,-.98,.102,.79,dark);
        block(0,-.12,-1.04,.41,.19,.54,finish,0,receiver,'pump');
        for(let i=0;i<4;i++) block(0,-.128,-.88-i*.09,.434,.19,.048,receiver,0,undefined,'pump');
    } else if(feed==='cylinder') {
        tube(0,barrelY,-.19,.24,.39,receiver);
        for(const side of [-1,1]) block(side*.202,.096,-.2,.046,.146,.29,steel);
        block(0,barrelY,-.62,.29,.22,.54,finish,0,receiver);
        tube(0,barrelY,-.71,.105,.43,steel);
    } else {
        tube(0,barrelY,-reach*.72,name==='sniper'?.088:.084,reach*.74,steel);
        if(hand) block(0,.081,-reach*.55,width,.177,reach*.72,receiver,0,steel,'bolt');
        else {
            const handguard=reach*.53;
            block(0,.003,-reach*.49,width*.82,height*.74,handguard,finish,0,receiver);
            for (const side of [-1,1]) for(let i=0;i<4;i++) {
                block(side*width*.418,.035,-reach*.31-i*reach*.08,.034,.054,reach*.052,i*.023,i===3?accent:black);
            }
        }
    }
    const collar=name==='sniper'?.16:name==='shotgun'?.15:name==='handcannon'?.125:.114;
    tube(0,barrelY,-reach,collar,name==='smg'?.24:.155,dark);
    tube(0,barrelY,-reach-.083,collar*.66,.018,black);
    if (feed==='box') {
        block(.055,-.41,-.25,width*1.27,.42,.67,receiver,0,accent,'mag');
        block(.055,-.65,-.25,width*1.34,.065,.71,dark,0,undefined,'mag');
        for(let i=0;i<4;i++) block(.055-width*.645,-.38,-.46+i*.134,.035,.25,.04,finish,0,undefined,'mag');
    } else if(feed!=='tube' && feed!=='cylinder') {
        const magHeight=(hand?.24:feed==='through'?.65:.47)*(mod==='extended'?1.32:mod==='quick'?.83:1);
        const center=hand || feed==='through'?.24:-.23;
        const curve=feed==='curve'?.25:.04;
        block(0,-.17-magHeight/2,center,width*.72,magHeight,.28,black,curve,undefined,'mag');
        block(0,-.19-magHeight,center-.05,width*.81,.078,.31,mod==='extended'?accent:receiver,curve,undefined,'mag');
    }

    if(optics==='scope') {
        block(0,.29,-.30,.22,.14,.09,dark);
        block(0,.29,.23,.22,.14,.09,dark);
        tube(0,.46,-.23,.125,1.01,receiver);
        tube(0,.46,-.77,.222,.24,dark);
        tube(0,.46,-.90,.173,.025,'#51a7bb');
        tube(0,.46,.32,.169,.27,dark);
        tube(0,.46,.469,.119,.027,'#419b9d');
        block(0,.613,-.19,.17,.09,.16,steel);
        block(.168,.46,-.21,.108,.142,.13,receiver);
    } else if(optics==='reflex') {
        block(0,.24,-.08,.28,.10,.37,dark);
        block(0,.411,-.12,.255,.052,.084,steel);
        for(const side of [-1,1]) block(side*.109,.34,-.12,.043,.18,.085,receiver);
        block(0,.331,-.126,.034,.039,.057,accent);
    } else {
        block(0,height*.58,hand?.19:.29,width*.63,.068,.09,dark);
        block(0,barrelY+.13,-reach*.78,.076,.13,.092,receiver,0,accent);
    }
    if (mod==='steady' || name==='lmg') {
        block(0,-.23,-reach*.50,.17,.28,.25,dark,-.24,receiver);
        if(name==='lmg') for(const side of [-1,1]) block(side*.32,-.235,-1.28,.09,.44,.13,steel,-.29);
    }
    const mesh={parts,tip:[0,barrelY,-reach-.108]};
    modelCache.set(key,mesh);
    return mesh;
}

let reportNoise=null;
function shotFeedback(weapon) {
    const motion=gunMotion[weapon.model];
    const brace=player.rest?.38:1;
    recoilOffset=Math.min(45,recoilOffset+weapon.recoilKick*motion.shake*brace);
    const stability=(isScoped?.72:1)*brace;
    const buildup=weapon.automatic ? 1+Math.min(.44,recoilPitch*5) : 1;
    const kick=weapon.recoilPitch*1.16*stability*buildup;
    recoilPitch=Math.min(.148,recoilPitch+kick);
    recoilYaw=clamp(recoilYaw+kick*.27*Math.sin(state.shots*1.9),-.052,.052);
    boltTravel=motion.bolt;
    muzzleFlash=motion.flash;
    shotClock=0;
    if(casings.length<9) casings.push({time:0,side:.12+Math.random()*.12,color:motion.shell});
    playSound(weapon.sound);
    playReport(weapon.model);
}

function playReport(model) {
    if(muted || !audioContext || audioContext.state!=='running') return;
    if(!reportNoise) {
        const length=Math.ceil(audioContext.sampleRate*.18);
        reportNoise=audioContext.createBuffer(1,length,audioContext.sampleRate);
        const samples=reportNoise.getChannelData(0);
        for(let n=0;n<samples.length;n++) samples[n]=Math.random()*2-1;
    }
    const heavy=['shotgun','sniper','handcannon','lmg'].includes(model);
    const now=audioContext.currentTime;
    const sound=audioContext.createBufferSource(), filter=audioContext.createBiquadFilter(), gain=audioContext.createGain();
    sound.buffer=reportNoise;
    filter.type='lowpass';
    filter.frequency.setValueAtTime(heavy?2400:3800,now);
    filter.frequency.exponentialRampToValueAtTime(heavy?190:560,now+.085);
    gain.gain.setValueAtTime(heavy?.23:.13,now);
    gain.gain.exponentialRampToValueAtTime(.002,now+(heavy?.13:.073));
    sound.connect(filter);
    filter.connect(gain);
    gain.connect(audioContext.destination);
    sound.start();
    sound.stop(now+.15);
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
    const runner=spec.weapon==='knife';
    const gait=Math.sin(enemy.stride)*.32;
    const bladeUp=runner ? (enemy.windup>0 ? (1-enemy.windup/(spec.aim || .35))*.86 : enemy.slash>0 ? enemy.slash/.24*.67 : 0) : 0;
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
        if(enemy.onRope) {
            parts.push(cuboid(side*.71,2.45,.02,.31,.69,.34,shirt),
                cuboid(side*.54,2.8,-.13,.26,.58,.26,armor,.28),
                cuboid(side*.50,3.06,-.31,.25,.24,.26,skin));
        } else if(!runner) parts.push(cuboid(side*.84,2.06,-.02,.42,.41,.54,shirt),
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
    if(enemy.role==='target') {
        parts.push(cuboid(0,1.83,-.47,1.23,1.07,.12,'#122432'),
            cuboid(0,1.83,-.56,.67,.67,.10,accent),
            cuboid(0,1.83,-.62,.31,.31,.07,'#173249'));
        return parts;
    }
    if(enemy.role==='brute' || bossZombies.includes(enemy.role) || spec.guard) {
        for(const side of [-1,1]) parts.push(cuboid(side*.83,2.14,0,.60,.53,.73,armor,0,0,accent));
        parts.push(cuboid(0,3.34,0,1.18,.24,.99,armor,0,0,accent));
    }
    if(spec.heal || spec.blast || spec.split) {
        parts.push(cuboid(0,1.81,-.464,.64,.43,.13,spec.accent,0,0,'#fff2cf'),
            cuboid(0,1.81,-.56,.16,.25,.09,armor));
    }
    if(enemy.role==='fbi') {
        parts.push(cuboid(0,3.31,0,1.14,.26,1.03,armor,0,0,'#5882a1'),
            cuboid(0,2.98,-.51,.86,.16,.12,'#7ab9d4',0,0,'#b3e4f0'),
            cuboid(0,1.84,-.462,.72,.29,.094,'#14263a'));
        for(const [x,y,w,h] of [[-.24,1.84,.029,.168],[-.185,1.915,.12,.028],[-.198,1.85,.093,.026],
            [-.045,1.84,.028,.168],[.008,1.907,.112,.027],[.008,1.84,.112,.027],[.008,1.768,.112,.027],[.060,1.84,.027,.145],
            [.201,1.84,.029,.168],[.201,1.914,.113,.027],[.201,1.768,.113,.027]]) {
            parts.push(cuboid(x,y,-.52,w,h,.035,'#dff5ff'));
        }
    }
    if(enemy.role==='gti') {
        parts.push(cuboid(0,3.34,.02,1.16,.26,1.05,armor,0,0,'#55ad97'),
            cuboid(0,3.02,-.526,1.06,.31,.13,'#10232c',0,0,'#83f6de'),
            cuboid(0,3.04,-.61,.87,.105,.055,accent),
            cuboid(0,2.69,-.46,.74,.36,.22,armor),
            cuboid(0,1.82,.69,.63,.18,.08,accent));
        for(const side of [-1,1]) {
            parts.push(cuboid(side*.84,2.22,0,.51,.32,.73,armor,0,0,accent),
                cuboid(side*.145,1.86,-.46,.31,.091,.055,accent,0,side*.45));
        }
    }
    if(enemy.onRope) {
        parts.push(cuboid(.05,1.74,.66,.22,.27,.81,'#293e4e',.47,0,accent));
        return parts;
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
    const transform=(x,y,z)=>cameraPoint(enemy.x+(x*cos-z*sin)*pose.width,pose.base+y*pose.scale,enemy.z+(x*sin+z*cos)*pose.width);
    drawMesh(enemyMesh(enemy),transform);
    if(enemy.shotFlash>0) {
        const barrel=enemyOrigin(enemy);
        paintMuzzle(projectPoint(barrel.x,barrel.y,barrel.z),enemyClasses[enemy.role].accent,enemy.shotFlash/.12,
            clamp(camera.scale/(origin.z+1)*.18,4,18));
    }
    if(enemy.windup>0 && inGame()) {
        const point=projectPoint(enemy.x,pose.base+3.77*pose.scale,enemy.z);
        if(point) {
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
    if(!inGame() || player.hp<=0) return;
    const weapon=currentWeapon();
    if(isScoped && weapon.model==='sniper') return;
    const reloadAngle=reloadLeft>0 ? Math.sin(reloadLeft/weapon.reloadTime*Math.PI) : 0;
    const widthBias=canvas.width/canvas.height;
    const aim=aimBlend;
    const motion=gunMotion[weapon.model];
    const blend=(from,to)=>from+(to-from)*aim;
    const animationPhase=reloadLeft>0 && !weapon.gadget ? 1-reloadLeft/weapon.reloadTime : 0;
    const magDrop=reloadLeft>0?Math.max(0,1-Math.abs(animationPhase-.53)/.34)*.51:0;
    const equipDrop=equipLeft>0 ? equipLeft/.19 : 0;
    const bob=moving*.017;
    const startX=blend(clamp(widthBias*.34,.24,.62),.038)+Math.cos(bobTimer)*bob;
    const startY=blend(mobile?-.83:-.88,widthBias<.85?-.61:-.34)+Math.sin(bobTimer)*bob-reloadAngle*.63-equipDrop*.53-recoilOffset*.0027;
    const startZ=(widthBias<.85 ? 1.94 : 1.68)+recoilOffset*.0045;
    const heading=blend(-.24,.023);
    const roll=-reloadAngle*.35+recoilOffset*.0014;
    const pitch=.047+recoilOffset*.0025+reloadAngle*.10;
    const cr=Math.cos(roll), sr=Math.sin(roll), cs=Math.cos(heading), sn=Math.sin(heading);
    const cp=Math.cos(pitch), sp=Math.sin(pitch);
    const scale=widthBias<.85 ? .73 : blend(.81,.84);
    const sceneScale=camera.scale;
    camera.scale=Math.min(sceneScale,canvas.height*.91,canvas.width*.98);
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
    const pump=weapon.model==='shotgun' ? Math.sin(Math.PI*clamp((shotClock-.025)/.31,0,1))*.39 : 0;
    const animated=mesh.parts.map(part=>{
        if(part.slide==='bolt') return {...part,z:part.z+boltTravel};
        if(part.slide==='mag' && magDrop>0) return {...part,y:part.y-magDrop,z:part.z+magDrop*.24};
        if(part.slide==='pump' && pump>0) return {...part,z:part.z+pump};
        return part;
    });
    drawMesh([...animated,...hands],point,'#07141f9c');
    const tip=point(...mesh.tip);
    muzzlePosition=tip.z>NEAR ? projected(tip) : null;
    camera.scale=sceneScale;
    if(muzzleFlash>0 && motion) {
        const size=clamp(canvas.height*.028,8,23)*motion.flashSize;
        paintMuzzle(muzzlePosition,'#ffae60',muzzleFlash/motion.flash,size);
        if(muzzlePosition) {
            ctx.save();
            ctx.translate(muzzlePosition.x,muzzlePosition.y);
            ctx.rotate(shotClock*24+.34);
            ctx.globalAlpha=clamp(muzzleFlash/motion.flash,0,1);
            ctx.fillStyle='#fff6c5';
            ctx.beginPath();
            for(let arm=0;arm<12;arm++) {
                const angle=arm*Math.PI/6;
                const length=arm%2===0 ? size*.74 : size*.20;
                ctx.lineTo(Math.cos(angle)*length,Math.sin(angle)*length);
            }
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }
    }
    if(casings.length) {
        const ref=point(.19,.075,-.01);
        if(ref.z>NEAR) {
            const ejection=projected(ref);
            for(const casing of casings) {
                const time=casing.time;
                ctx.save();
                ctx.translate(ejection.x+time*canvas.width*casing.side,ejection.y+canvas.height*(time*time*.82-time*.15));
                ctx.rotate(time*14);
                ctx.globalAlpha=clamp(1-time/.44,0,1);
                ctx.fillStyle=casing.color;
                ctx.fillRect(-2,-.9,4,1.8);
                ctx.restore();
            }
        }
    }
}

const allies=[];
const teams={
    blue:{name:'藍隊',accent:'#69dbff',role:'blueUnit'},
    red:{name:'紅隊',accent:'#ff8a7a',role:'redUnit'}
};
const frontlineStartTickets=180;
let front=null;
const isFrontline=()=>state.mode==='frontline';

function heightOf(target) {
    return target===player?player.y-.58:target.lift+1.8;
}

function squadSight(actor,target,range) {
    const origin={x:actor.x,y:actor.lift+1.94,z:actor.z};
    const dx=target.x-origin.x,dy=heightOf(target)-origin.y,dz=target.z-origin.z;
    const size=Math.hypot(dx,dy,dz);
    if(size>range) return false;
    if(size<.02) return true;
    return coverDistance(origin.x,origin.y,origin.z,{x:dx/size,y:dy/size,z:dz/size},size)>=size-.08;
}

function nearestVisible(actor,targets,range) {
    let nearest=null, limit=range;
    for(const target of targets) {
        if(target.hp<=0) continue;
        const distance=Math.hypot(target.x-actor.x,target.z-actor.z);
        if(distance>=limit || !squadSight(actor,target,range)) continue;
        nearest=target;
        limit=distance;
    }
    return nearest;
}

function removeUnit(target,list) {
    const index=list.indexOf(target);
    if(index>=0) list.splice(index,1);
}

function newFrontUnit(team,index,x,z) {
    const actor=newEnemy(x,z,100,8.15+(index%4)*.52,teams[team].role);
    actor.team=team;
    actor.index=index;
    actor.attack=.4+index*.07;
    actor.recheck=.35+index*.036;
    actor.yaw=team==='blue'?0:Math.PI;
    return actor;
}

function frontSpawn(team,index,forward=true) {
    const sign=team==='blue'?1:-1;
    const zone=front.zones[index%front.zones.length];
    if(forward && zone.owner===team) {
        const p={x:zone.x+(index%3-1)*3,z:zone.z+sign*27};
        const rivals=team==='blue'?enemies:allies;
        const nearbyPlayer=team==='red' && player.hp>0 && Math.hypot(player.x-p.x,player.z-p.z)<24;
        if(!nearbyPlayer && !rivals.some(unit=>Math.hypot(unit.x-p.x,unit.z-p.z)<24) &&
            !obstructed(p.x,0,p.z,PLAYER_RADIUS+.1)) return p;
    }
    return {x:((index%6)-2.5)*8,z:sign*(114+Math.floor(index/6)*7)};
}

function startFrontline() {
    front={zones:activeMap.zones.map(zone=>({...zone,owner:null,capture:0,contested:false})),
        tickets:{blue:frontlineStartTickets,red:frontlineStartTickets},
        queue:[],hudIn:0,redeploy:0,playerDowns:0};
    state.time=300;
    for(const team of Object.keys(teams)) {
        const roster=team==='blue'?allies:enemies;
        for(let index=team==='blue'?1:0;index<12;index++) {
            const spawn=frontSpawn(team,index,false);
            roster.push(newFrontUnit(team,index,spawn.x,spawn.z));
        }
    }
    resetPlayer(...activeMap.spawn);
    toggleAutoFire(false);
    state.phase='ready';
    state.phaseTime=2.1;
    state.countdown=null;
    showRound('3','全面戰場 · 12 對 12');
    showFrontHud(true);
}

function frontDown(unit) {
    front.tickets[unit.team]=Math.max(0,front.tickets[unit.team]-2);
    removeUnit(unit,unit.team==='blue'?allies:enemies);
    front.queue.push({team:unit.team,index:unit.index,left:5.5+(unit.index%3)*.65});
}

function frontPlayerDown() {
    if(front.redeploy) return;
    front.tickets.blue=Math.max(0,front.tickets.blue-2);
    front.playerDowns++;
    front.redeploy=4;
    setScope(false);
    resetInput();
    showRound('重新部署','隊友仍在爭奪據點','#91d9ff');
}

function squadDamage(target,damage,attacker=null) {
    if(!target || target.hp<=0) return;
    if(target===player) return hurtPlayer(damage,attacker);
    target.hp=Math.max(0,target.hp-damage);
    target.hitFlash=.15;
    if(bossZombies.includes(target.role) && target.hp>0) updateBossHud();
    if(target.hp>0) return;
    addSparks(target.x,1.5,target.z,enemyClasses[target.role].accent,4);
    if(isFrontline()) frontDown(target);
    else if(!target.support) {
        removeUnit(target,enemies);
        if(state.mode==='survival') {
            zombieDeath(target);
            el('round-label').textContent=`剩餘 ${enemies.length} 隻`;
            if(bossZombies.includes(target.role)) updateBossHud();
        }
    }
}

function simpleReport(actor,target,accent,damage) {
    const from={x:actor.x,y:actor.lift+1.94,z:actor.z};
    const hit=target.hp>0 && Math.random()<(actor.support?.accuracy ?? .82);
    const dx=target.x-actor.x,dz=target.z-actor.z;
    const offset=hit?0:.5+Math.random()*1.1;
    actor.shotFlash=.095;
    if(tracers.length<55) tracers.push({from,x:target.x+offset,y:heightOf(target)+offset*.4,z:target.z+offset*.7,color:accent,life:.115,helper:Boolean(actor.support)});
    if(hit) squadDamage(target,damage,actor);
}

function squadMove(actor,goal,speed,dt,neighbors) {
    const motion=routeDirection(actor,goal,dt);
    let x=motion.x,z=motion.z;
    for(const other of neighbors) {
        if(other===actor || other.hp<=0) continue;
        const dx=actor.x-other.x,dz=actor.z-other.z;
        const distance=Math.hypot(dx,dz);
        if(distance>0 && distance<2.3) {
            const force=(2.3-distance)*.55/distance;
            x+=dx*force;
            z+=dz*force;
        }
    }
    const norm=Math.max(1,Math.hypot(x,z)), ox=actor.x, oz=actor.z;
    moveEntity(actor,x/norm*speed*dt,z/norm*speed*dt,.72);
    actor.stride+=Math.hypot(actor.x-ox,actor.z-oz)*2.7;
    if(Math.hypot(x,z)>.05) actor.yaw=Math.atan2(x,-z);
}

function updateFrontUnit(actor,dt) {
    if(actor.hp<=0) return;
    actor.age+=dt;
    actor.hitFlash=Math.max(0,actor.hitFlash-dt);
    actor.shotFlash=Math.max(0,actor.shotFlash-dt);
    actor.attack=Math.max(0,actor.attack-dt);
    actor.stun=Math.max(0,actor.stun-dt);
    if(actor.stun>0) return;
    actor.recheck-=dt;
    if(actor.recheck<=0) {
        actor.recheck=.29+(actor.index%4)*.039;
        const targets=actor.team==='blue'?enemies:[...allies,player];
        actor.target=nearestVisible(actor,targets,47);
    }
    const target=actor.target;
    const zone=front.zones[actor.index%front.zones.length];
    const around=(actor.index%4)*Math.PI/2+(actor.team==='red'?.55:0);
    const goal={x:zone.x+Math.sin(around)*6.8,z:zone.z+Math.cos(around)*6.8};
    if(Math.hypot(goal.x-actor.x,goal.z-actor.z)>1.45) {
        squadMove(actor,goal,target?.hp>0?actor.speed*.63:actor.speed,dt,actor.team==='blue'?allies:enemies);
    }
    if(target?.hp>0 && squadSight(actor,target,48)) {
        actor.yaw=Math.atan2(target.x-actor.x,actor.z-target.z);
        if(!actor.attack) {
            actor.attack=.74+Math.random()*.50;
            simpleReport(actor,target,teams[actor.team].accent,10+actor.index%6);
        }
    }
}

function updateCapture(zone,dt) {
    const inside=actor=>actor.hp>0 && Math.hypot(actor.x-zone.x,actor.z-zone.z)<zone.radius;
    const blue=allies.filter(inside).length+Number(inside(player));
    const red=enemies.filter(inside).length;
    zone.contested=blue>0 && red>0;
    if(!blue&&!red || zone.contested) return;
    const team=blue?'blue':'red', direction=blue?1:-1;
    zone.capture=clamp(zone.capture+direction*dt*(.23+Math.min(4,Math.abs(blue-red))*.10),-1,1);
    if(zone.capture*direction>=.999 && zone.owner!==team) {
        zone.owner=team;
        showToast(`${teams[team].name}控制 ${zone.id} · ${zone.name}`,teams[team].accent);
        if(team==='blue') playSound('pickup');
    } else if(zone.owner && (zone.owner==='blue' && zone.capture<=0 || zone.owner==='red' && zone.capture>=0)) {
        zone.owner=null;
    }
}

function tickFrontline(dt) {
    state.time=Math.max(0,state.time-dt);
    if(front.redeploy>0) {
        front.redeploy=Math.max(0,front.redeploy-dt);
        if(front.redeploy===0) {
            const spawn=frontSpawn('blue',front.playerDowns);
            resetPlayer(spawn.x,spawn.z,0);
            gadgetCharges=1;
            updateAmmoHud();
            updateSpawnGrace(2.2);
            showRound();
            showToast('已重新部署');
        }
    }
    for(const actor of [...allies,...enemies]) updateFrontUnit(actor,dt);
    for(let index=front.queue.length-1;index>=0;index--) {
        const queued=front.queue[index];
        queued.left-=dt;
        if(queued.left>0) continue;
        const {team,index:unitIndex}=queued;
        const spawn=frontSpawn(team,unitIndex);
        (team==='blue'?allies:enemies).push(newFrontUnit(team,unitIndex,spawn.x,spawn.z));
        front.queue.splice(index,1);
    }
    for(const zone of front.zones) updateCapture(zone,dt);
    const advantage=front.zones.reduce((sum,zone)=>sum+(zone.owner==='blue'?1:zone.owner==='red'?-1:0),0);
    if(advantage) {
        const loser=advantage>0?'red':'blue';
        front.tickets[loser]=Math.max(0,front.tickets[loser]-Math.abs(advantage)*.62*dt);
    }
    front.hudIn-=dt;
    if(front.hudIn<=0) {
        front.hudIn=.12;
        showFrontHud(true);
        refreshClock();
    }
    if(!state.time || !front.tickets.blue || !front.tickets.red) {
        const score=front.tickets.blue-front.tickets.red;
        finishMatch(score>0?'藍隊獲勝':score<0?'紅隊獲勝':'全面戰場平手');
    }
}

function showFrontHud(show) {
    for(const id of ['battle-blue','battle-red','battle-zones']) el(id).hidden=!show;
    if(!show || !front) return;
    el('blue-tickets').textContent=Math.ceil(front.tickets.blue);
    el('red-tickets').textContent=Math.ceil(front.tickets.red);
    for(const zone of front.zones) {
        const item=el('zone-'+zone.id);
        item.dataset.owner=zone.owner || 'none';
        item.dataset.contested=String(zone.contested);
        item.lastElementChild.style.inlineSize=(Math.abs(zone.capture)*100)+'%';
        item.setAttribute('aria-label',`${zone.name} ${zone.contested?'爭奪中':zone.owner?teams[zone.owner].name:'未佔領'}`);
    }
    if(front.redeploy>0) roundMessage.lastElementChild.textContent=`${Math.ceil(front.redeploy)} 秒後返回戰場`;
}

function renderFrontZones() {
    worldPolygon([[-146,.018,-13],[146,.018,-13],[146,.018,13],[-146,.018,13]],'#56848b7d');
    for(const zone of front.zones) {
        const color=zone.contested?'#ffde86':zone.owner?teams[zone.owner].accent:'#d7f3ec';
        drawZoneRing(zone.x,zone.z,zone.radius,color,.050);
        const point=projectPoint(zone.x,3.1,zone.z);
        if(!point || point.z>175) continue;
        const sight=squadSight({x:zone.x,z:zone.z,lift:1.25},player,177);
        const size=clamp(19-point.z*.038,12,18);
        ctx.save();
        ctx.globalAlpha=sight?1:.48;
        ctx.fillStyle='#132831eb';
        ctx.beginPath();
        ctx.arc(point.x,point.y,size*.75,0,Math.PI*2);
        ctx.fill();
        ctx.strokeStyle=color;
        ctx.lineWidth=1.4;
        ctx.stroke();
        ctx.fillStyle=color;
        ctx.textAlign='center';
        ctx.textBaseline='middle';
        ctx.font=`bold ${size}px system-ui`;
        ctx.fillText(zone.id,point.x,point.y);
        ctx.restore();
    }
}

function drawZoneRing(x,z,radius,color,y=.05) {
    for(let section=0;section<20;section++) {
        const angle=section*Math.PI/10,next=angle+Math.PI/10*.75;
        lineWorld({x:x+Math.cos(angle)*radius,y,z:z+Math.sin(angle)*radius},
            {x:x+Math.cos(next)*radius,y,z:z+Math.sin(next)*radius},color,2);
    }
}

const supportNames=['隼','鐵杉','燈塔','北星','雷鳴','青松','晨霧','夜鷹'];
// Two staggered rows, shared by the cinematic and the actual landing.
const supportOffsets=[[-6,-1.6],[-2.55,-1.6],[2.55,-1.6],[6,-1.6],
                      [-3.85,1.6],[-.86,1.6],[.86,1.6],[3.85,1.6]];
const supportIntroLength=6.7;
let arrival=null;

function supportProfile(wave) {
    const level=wave/supportInterval;
    if(level===1) return {level,role:'fbi',title:'FBI 先遣隊',hp:240,speed:9.6,damage:30,range:44,gap:.68,accuracy:.86};
    const boost=level-2;
    return {level,role:'gti',title:'GTI 特勤隊',hp:380+boost*50,speed:10.6,
        damage:44+boost*4,range:50,gap:.55,accuracy:.91};
}

function supportLanding() {
    const facing=player.yaw;
    const candidates=[];
    for(const radius of [9,14,20,27,36,49]) {
        for(let i=0;i<16;i++) {
            const angle=facing+(i%2?1:-1)*Math.ceil(i/2)*Math.PI/8;
            const x=player.x+Math.sin(angle)*radius,z=player.z-Math.cos(angle)*radius;
            if(Math.abs(x)>arenaBound-7.5 || Math.abs(z)>arenaBound-4) continue;
            if(supportOffsets.every(([dx,dz])=>!obstructed(x+dx,0,z+dz,1))) {
                const point={x,z};
                if(walkable(point,player) && !obstructed(x,0,z,1)) return point;
                candidates.push(point);
            }
        }
        if(candidates.length && radius>=20) return candidates[0];
    }
    return candidates[0] || {x:player.x,z:player.z};
}

function beginSupport(wave) {
    const {x,z}=supportLanding();
    const squad=supportProfile(wave);
    const landings=[];
    for(const [dx,dz] of supportOffsets) {
        let spot={x:x+dx,z:z+dz};
        if(obstructed(spot.x,0,spot.z,.82) || Math.abs(spot.x)>arenaBound || Math.abs(spot.z)>arenaBound) {
            spot=navPoints.filter(p=>landings.every(other=>Math.hypot(p.x-other.x,p.z-other.z)>1.65))
                .sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0] || player;
        }
        landings.push({x:spot.x,z:spot.z});
    }
    allies.length=0;
    arrival={x,z,time:0,lastBeat:Infinity,caption:null,wave,squad,landings};
    state.phase='airdrop';
    setScope(false);
    resetInput();
    showRound();
    el('threat-status').hidden=true;
    el('airdrop-hud').dataset.role=squad.role;
    el('airdrop-title').textContent=squad.title;
    el('airdrop-wave').textContent=`第 ${wave} 波開場 ‧ 增援 Lv.${squad.level}`;
    updateAirdropHud();
    playSound('radio');
}

function finishSupport() {
    if(!arrival || state.phase!=='airdrop' || !inGame()) return;
    const {squad,landings}=arrival;
    landings.forEach(({x,z},index)=>{
        const member=newEnemy(x,z,squad.hp,squad.speed,squad.role);
        member.support=squad;
        member.index=index;
        member.yaw=player.yaw;
        member.attack=.12+index*.045;
        member.recheck=index*.024;
        allies.push(member);
    });
    arrival=null;
    state.phase='fight';
    el('support-hud').dataset.role=squad.role;
    el('support-title').textContent=`${squad.role.toUpperCase()} ‧ Lv.${squad.level}`;
    spawnWave();
    updateAirdropHud();
    showToast(`第 ${player.wave} 波 · ${squad.role.toUpperCase()} ${allies.length} 人到位`,enemyClasses[squad.role].accent);
    playSound('go');
}

function updateAirdropHud() {
    const visible=inGame() && state.phase==='airdrop' && arrival!==null;
    document.body.classList.toggle('airdrop-active',visible);
    el('airdrop-hud').hidden=!visible;
    if(!visible) return;
    const {time,squad}=arrival;
    const line=time<1.86?'空中支援抵達':time<2.8?'第一組 ‧ 4 名幹員下降中':
        time<4.6?'第二組 ‧ 4 名幹員下降中':`8 名幹員就位 ‧ 每人 ${squad.hp} HP`;
    if(line!==arrival.caption) {
        arrival.caption=line;
        el('airdrop-stage').textContent=line;
    }
    el('airdrop-progress').style.transform=`scaleX(${Math.min(1,time/supportIntroLength)})`;
}

function tickSupportIntro(dt) {
    if(!arrival) return;
    arrival.time+=dt;
    const beat=Math.floor(arrival.time*4.4);
    if(beat!==arrival.lastBeat && arrival.time<6.05) {
        arrival.lastBeat=beat;
        playSound('rotor');
    }
    if(arrival.time>=supportIntroLength) finishSupport();
    else updateAirdropHud();
}

const supportCells=supportNames.map(name=>{
    const slot=document.createElement('span');
    slot.dataset.name=name;
    slot.append(document.createElement('i'));
    el('support-roster').append(slot);
    return slot;
});

function updateSupportHud() {
    const show=state.mode==='survival' && allies.length>0;
    el('support-hud').hidden=!show;
    if(!show) return;
    let living=0;
    for(const ally of allies) {
        if(ally.hp>0) living++;
        const item=supportCells[ally.index];
        const hp=ally.hp>0?String(ally.hp):'陣亡';
        if(item.dataset.hp===hp && item.dataset.max===String(ally.maxHp)) continue;
        const text=`${item.dataset.name} ${ally.hp>0?hp+' HP':'陣亡'}`;
        item.setAttribute('aria-label',text);
        item.title=text;
        item.dataset.dead=String(ally.hp<=0);
        item.dataset.hp=hp;
        item.dataset.max=ally.maxHp;
        item.lastElementChild.style.inlineSize=100*ally.hp/ally.maxHp+'%';
    }
    const count=`${living}/${allies.length}`;
    if(el('support-count').textContent!==count) el('support-count').textContent=count;
}

function supportTarget(ally) {
    let chosen=null,best=Infinity;
    for(const enemy of enemies) {
        if(enemy.hp<=0) continue;
        const distance=Math.hypot(ally.x-enemy.x,ally.z-enemy.z);
        if(distance>ally.support.range) continue;
        const nearPlayer=Math.hypot(player.x-enemy.x,player.z-enemy.z);
        const emergency=nearPlayer<7 || (enemy.victim===player && enemy.windup>0);
        const priority=emergency?32:enemyClasses[enemy.role].heal?9:bossZombies.includes(enemy.role)?6:0;
        // Help a threatened player first. Spread the others across separate targets.
        let score=distance*.56+nearPlayer*.44-priority;
        for(const other of allies) {
            if(other===ally || other.hp<=0 || other.target!==enemy) continue;
            score+=emergency || bossZombies.includes(enemy.role)?3:12;
        }
        if(score<best && squadSight(ally,enemy,ally.support.range)) {
            chosen=enemy;
            best=score;
        }
    }
    return chosen;
}

function supportPosition(ally) {
    const angle=(ally.index+.5)*Math.PI/4;
    for(const radius of [5.6,3.4]) {
        const x=player.x+Math.sin(angle)*radius,z=player.z+Math.cos(angle)*radius;
        if(Math.abs(x)<arenaBound && Math.abs(z)<arenaBound && !obstructed(x,0,z,.9)) return {x,z};
    }
    return {x:player.x,z:player.z};
}

function updateSupportAgent(ally,dt) {
    if(ally.hp<=0) return;
    ally.age+=dt;
    ally.shotFlash=Math.max(0,ally.shotFlash-dt);
    ally.hitFlash=Math.max(0,ally.hitFlash-dt);
    ally.attack=Math.max(0,ally.attack-dt);
    ally.recheck-=dt;
    if(ally.recheck<=0 || ally.target?.hp<=0) {
        ally.recheck=.21+(ally.index%4)*.026;
        ally.target=supportTarget(ally);
        ally.goal=supportPosition(ally);
    }
    const {support,target,goal}=ally;
    if(goal && Math.hypot(ally.x-goal.x,ally.z-goal.z)>1.15) {
        const catchingUp=Math.hypot(ally.x-player.x,ally.z-player.z)>10;
        const pace=catchingUp ? 1.3 : target?.hp>0 ? .76 : 1;
        squadMove(ally,goal,ally.speed*pace,dt,allies);
    }
    if(target?.hp>0) {
        ally.yaw=Math.atan2(target.x-ally.x,ally.z-target.z);
        if(!ally.attack && squadSight(ally,target,support.range)) {
            ally.attack=support.gap+Math.random()*.12;
            simpleReport(ally,target,enemyClasses[ally.role].accent,support.damage);
        }
    }
}

function zombieVictim(enemy) {
    if(state.mode!=='survival' || !allies.length) return player;
    let victim=player;
    let nearest=Math.hypot(player.x-enemy.x,player.z-enemy.z)+1.7;
    for(const ally of allies) {
        if(ally.hp<=0) continue;
        const distance=Math.hypot(ally.x-enemy.x,ally.z-enemy.z);
        if(distance<nearest && distance<38 && (distance<4 || squadSight(enemy,ally,39))) {
            victim=ally;
            nearest=distance;
        }
    }
    return victim;
}

function easeScene(fraction) {
    const t=clamp(fraction,0,1);
    return t*t*(3-2*t);
}

function airshipPose(drop) {
    const t=drop.time;
    const exit=easeScene((t-4.78)/2.1), enter=1-easeScene(t/2.15);
    return {x:drop.x-42*enter+40*exit,y:11.2+5.3*enter+10.5*exit,z:drop.z-24*enter-30*exit,
        yaw:.82-1.04*easeScene(t/2.25)-.39*exit};
}

let transportMesh;
function drawSupportTransport(ship,t) {
    if(!transportMesh) {
        const main='#233c4d', dark='#132939', steel='#536779', light='#a0bac6';
        transportMesh=[
            cuboid(0,0,.35,4.5,2.05,6.9,main,0,0,steel),
            cuboid(0,-.30,-.65,3.75,.91,7.2,dark),
            cuboid(0,.19,-3.45,3.65,1.45,2.2,steel,.25,0,light),
            cuboid(0,.35,-4.12,3.12,.92,.65,'#75bad3',.18,0,'#bddfeb'),
            cuboid(0,.18,4.98,1.65,1.03,4.8,steel,.12),
            cuboid(0,.87,7.32,.42,2.0,.93,dark,-.37,0,steel),
            cuboid(0,.14,6.10,3.25,.20,1.51,main),
            cuboid(0,1.32,.05,1.42,.73,2.5,steel),
            cuboid(0,1.95,.05,.28,.95,.30,dark),
            cuboid(0,2.41,.05,.83,.25,.67,steel)
        ];
        for(const side of [-1,1]) {
            transportMesh.push(cuboid(side*2.40,.17,.15,.19,1.53,3.35,dark,0,0,steel),
                cuboid(side*2.52,0,-2.31,.16,.25,1.05,'#7bdfff',0,0,light),
                cuboid(side*1.65,-1.45,-.5,.22,.31,5.06,steel),
                cuboid(side*1.65,-1.02,-1.62,.16,.73,.17,dark),
                cuboid(side*1.65,-1.02,1.52,.16,.73,.17,dark));
        }
    }
    const cos=Math.cos(ship.yaw),sin=Math.sin(ship.yaw);
    const pose=(x,y,z)=>cameraPoint(ship.x+x*cos-z*sin,ship.y+y,ship.z+x*sin+z*cos);
    drawMesh(transportMesh,pose,'#0a2637a0');
    const angle=t*31, ca=Math.cos(angle),sa=Math.sin(angle);
    const blades=[cuboid(0,0,0,14.2,.075,.44,'#617783'),cuboid(0,0,0,.46,.075,14.2,'#778c96')];
    drawMesh(blades,(x,y,z)=>pose(x*ca-z*sa,y+2.52,x*sa+z*ca),'#26374482');
    const lamp=projectPoint(ship.x,ship.y-.55,ship.z-2);
    if(lamp) paintMuzzle(lamp,'#9eeeff',.34+.25*Math.sin(t*8)**2,8);
}

function drawSupportScene() {
    const drop=arrival, t=drop.time, ship=airshipPose(drop);
    const travel=easeScene(t/5.85);
    const snapshot={x:player.x,y:player.y,z:player.z,yaw:player.yaw,pitch:player.pitch};
    const pass=easeScene((t-.3)/2.15);
    const cameraX=drop.x+17*(1-pass), cameraZ=drop.z+28-10*pass;
    const cameraY=5.4+1.4*Math.sin(Math.PI*travel);
    const viewX=drop.x-17*(1-easeScene(t/2)), viewZ=drop.z-8*(1-easeScene(t/2));
    const viewY=10.0-5.6*easeScene((t-2.6)/3.8);
    player.x=cameraX; player.z=cameraZ; player.y=cameraY;
    player.yaw=Math.atan2(viewX-cameraX,cameraZ-viewZ);
    player.pitch=Math.atan2(viewY-cameraY,Math.hypot(viewX-cameraX,viewZ-cameraZ));
    try {
        drawScene(true);
        drawZoneRing(drop.x,drop.z,6.8,enemyClasses[drop.squad.role].accent,.08);
        if(t>1.15 && t<5.9) {
            const haze=Math.min(1,(t-1.15)*2,(5.9-t)*2);
            for(let index=0;index<28;index++) {
                const angle=index*2.3999+t*(index%3+1)*.31;
                const radius=3+(index%8)*.69+((t*1.7+index*.17)%1)*3;
                const y=.15+(index%4)*.21;
                const from={x:drop.x+Math.cos(angle)*radius,y,z:drop.z+Math.sin(angle)*radius};
                const to={x:from.x+Math.cos(angle)*.45,y:y+.10,z:from.z+Math.sin(angle)*.45};
                ctx.globalAlpha=haze*.38;
                lineWorld(from,to,'#d7e7dc',1.1);
            }
            ctx.globalAlpha=1;
        }
        for(let i=0;i<drop.landings.length;i++) {
            const [x,z]=supportOffsets[i];
            const start=(i<4?1.86:2.8)+(i%4)*.095;
            if(t<start) continue;
            const phase=easeScene((t-start)/1.48);
            const landing=drop.landings[i];
            const startX=ship.x+x*.37, startZ=ship.z+z*.69;
            const unit=newEnemy(startX+(landing.x-startX)*phase,startZ+(landing.z-startZ)*phase,
                drop.squad.hp,0,drop.squad.role);
            unit.onRope=phase<.995;
            unit.lift=Math.max(0,(ship.y-1.36)*(1-phase));
            unit.yaw=Math.atan2(cameraX-unit.x,unit.z-cameraZ)+Math.sign(x)*.12;
            unit.stride=phase*Math.PI*3;
            if(t<4.82) {
                const top={x:startX,z:startZ,y:ship.y-.86};
                lineWorld(top,{x:landing.x,y:0,z:landing.z},'#e4ddbbdc',1.5);
            }
            renderEnemy(unit);
        }
        const lamp=projectPoint(drop.x,.15,drop.z);
        if(lamp && t>1.5 && t<5.5) {
            const glow=ctx.createRadialGradient(lamp.x,lamp.y,2,lamp.x,lamp.y,clamp(camera.scale/lamp.z*7,12,125));
            glow.addColorStop(0,'#ade4f22b');
            glow.addColorStop(1,'#c0faff00');
            ctx.fillStyle=glow;
            ctx.fillRect(0,0,canvas.width,canvas.height);
        }
        drawSupportTransport(ship,t);
    } finally {Object.assign(player,snapshot);}
}

const drills={
    fixed:{name:'固定靶',note:'四條固定靶線，適合校準瞄準。'},
    strafe:{name:'移動靶',note:'四個目標會橫向移動，練習跟槍。'},
    mixed:{name:'遠近混合',note:'近距離移動靶與遠距離固定靶。'}
};
const duelCaptureTime=2.65;
let decisive=null;

function updateTrainingHud() {
    const panel=el('drill-stats');
    panel.hidden=state.mode!=='training';
    if(panel.hidden) return;
    const accuracy=state.shots?Math.round(state.hits*100/state.shots):0;
    const stats=`命中 ${accuracy}% · 爆頭 ${state.heads} · 連中 ${state.streak}`;
    if(panel.textContent!==stats) panel.textContent=stats;
}

function tickPracticeTarget(target,dt) {
    target.hitFlash=Math.max(0,target.hitFlash-dt);
    if(!target.track) return;
    const {x,z,range,speed}=target.track;
    target.track.time+=dt;
    const offset=Math.sin(target.track.time*speed)*range;
    const step=x+offset-target.x;
    target.x=x+offset;
    target.z=z;
    target.stride+=Math.abs(step)*2.7;
    target.yaw=Math.atan2(player.x-target.x,target.z-player.z);
}

function findDecisivePoint() {
    for(const [x,z] of [[0,0],[0,-5],[0,5],[-5,0],[5,0],[-7,-7],[7,7],[-7,7],[7,-7],[0,10],[0,-10],[-10,0],[10,0]]) {
        if(!obstructed(x,0,z,3.65)) return {x,z,radius:3.5,blue:0,amber:0,contested:false};
    }
    const point=navPoints.find(point=>!obstructed(point.x,0,point.z,2.5));
    return point?{x:point.x,z:point.z,radius:2.35,blue:0,amber:0,contested:false}:null;
}

function updateDecisiveHud() {
    const panel=el('duel-decisive');
    panel.hidden=!decisive || state.mode!=='duel' || state.phase!=='fight';
    if(panel.hidden) return;
    const label=decisive.contested?'爭奪中':decisive.blue>0?'你正在佔領':decisive.amber>0?'對手正在佔領':'進入決勝區';
    if(panel.firstElementChild.textContent!==label) panel.firstElementChild.textContent=label;
    panel.dataset.owner=decisive.contested?'contested':decisive.amber>0?'amber':'blue';
    panel.lastElementChild.style.inlineSize=`${Math.min(1,Math.max(decisive.amber,decisive.blue)/duelCaptureTime)*100}%`;
}

function tickDuelTimer(dt) {
    state.time=Math.max(0,state.time-dt);
    const enemy=enemies[0];
    if(!enemy) return;
    if(decisive) {
        const close=unit=>Math.hypot(unit.x-decisive.x,unit.z-decisive.z)<decisive.radius;
        const blue=close(player) && player.y<EYE_HEIGHT+1.05;
        const amber=close(enemy) && enemy.lift<1.05;
        decisive.contested=blue && amber;
        if(!decisive.contested) {
            decisive.blue=Math.max(0,decisive.blue+(blue?dt:-dt*1.5));
            decisive.amber=Math.max(0,decisive.amber+(amber?dt:-dt*1.5));
        }
        if(decisive.blue>=duelCaptureTime) finishRound('win','你佔領了決勝區');
        else if(decisive.amber>=duelCaptureTime) finishRound('lose','對手佔領了決勝區');
        updateDecisiveHud();
        if(!fighting() || state.time>0) return;
    } else {
        if(state.time>0) return;
        if(player.hp===enemy.hp) {
            decisive=findDecisivePoint();
            if(decisive) {
                state.time=14;
                mapRefresh=0;
                updateDecisiveHud();
                updateMatchHud();
                showToast('決勝區開啟 · 單獨佔領約 3 秒獲勝','#ffe194');
                playSound('go');
                return;
            }
        }
    }
    if(player.hp===enemy.hp) finishRound('draw','時間到，雙方生命相同');
    else finishRound(player.hp>enemy.hp?'win':'lose','時間到，剩餘生命較多的一方獲勝');
}

function renderDecisivePoint() {
    if(!decisive || state.phase!=='fight') return;
    const {x,z,radius}=decisive;
    const color=decisive.contested?'#ffdc8a':'#a3ecff';
    drawZoneRing(x,z,radius,color,.07);
    const point=projectPoint(x,3.3,z);
    if(!point || point.z>105) return;
    const size=clamp(20-point.z*.13,10,17);
    ctx.save();
    ctx.font=`bold ${size}px system-ui`;
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.fillStyle='#162c40ea';
    ctx.fillRect(point.x-size*2.36,point.y-size*.75,size*4.72,size*1.5);
    ctx.fillStyle=color;
    ctx.fillText('決勝區',point.x,point.y);
    ctx.restore();
}

let damageDirection=null;
let hitCaptionTime=0;

function damageCue(attacker) {
    damageTimer=.28;
    if(!attacker || !Number.isFinite(attacker.x+attacker.z)) return;
    const yaw=Math.atan2(attacker.x-player.x,player.z-attacker.z);
    damageDirection={yaw,time:.82};
}

function hitCue(amount,head,down) {
    const tag=el('hit-caption');
    tag.textContent=down?`擊倒 · ${amount}`:head?`爆頭 · ${amount}`:`${amount}`;
    tag.dataset.kind=down?'down':head?'head':'hit';
    hitCaptionTime=down?.76:head?.65:.42;
    hitTimer=down?.27:head?.24:.17;
    el('hit-marker').style.color=down?'#ff9077':head?'#ffd080':'#eefff8';
    playSound(down?'kill':head?'head':'hit');
}

function clearCombatCues() {
    hitCaptionTime=0;
    damageDirection=null;
    el('hit-caption').style.opacity='0';
    el('directional-damage').style.opacity='0';
}

function tickCombatCues(dt) {
    const caption=el('hit-caption');
    if(hitCaptionTime>0) {
        hitCaptionTime=Math.max(0,hitCaptionTime-dt);
        caption.style.opacity=String(Math.min(1,hitCaptionTime*5));
    }
    if(!damageDirection) return;
    damageDirection.time-=dt;
    const marker=el('directional-damage');
    marker.style.opacity=String(clamp(damageDirection.time*1.8,0,1));
    marker.style.transform=`rotate(${damageDirection.yaw-player.yaw}rad)`;
    if(damageDirection.time<=0) damageDirection=null;
}

function hipFieldOfView() {
    return typeof aimOptions==='undefined'?70:aimOptions.fov;
}

for(const [id,drill] of Object.entries(drills)) {
    const button=buttonOption(drill.name,()=>{
        state.drill=id;
        updateMenuOptions();
    });
    button.dataset.drill=id;
    el('drill-options').append(button);
}
el('airdrop-skip').addEventListener('click',finishSupport);
updateMenuMode('survival');
let previousTime=performance.now();
function loop(now) {
    const elapsed=Math.max(0,(now-previousTime)/1000);
    const dt=Math.min(.18,elapsed);
    previousTime=now;
    tickBriefing(now);
    if(inGame()) {
        tickVisuals(dt);
        tickArenaMap(dt);
        if(state.mode!=='online' && state.phase!=='fight') tickMatch(Math.min(elapsed,1.0));
        else {
            const steps=Math.max(1,Math.ceil(dt/.027));
            for(let i=0;i<steps && inGame();i++) tickMatch(dt/steps);
        }
        repaint=true;
    }
    if(repaint) {
        if(inGame() && state.phase==='airdrop' && arrival) drawSupportScene();
        else {
            drawScene();
            drawEffects();
            drawGun();
        }
        repaint=false;
    }
    requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
