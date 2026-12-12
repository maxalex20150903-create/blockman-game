'use strict';

const joystick = el('joystick-zone');
const lookZone = el('look-zone');
const shootButton = el('btn-shoot');
const leftShootButton = el('btn-left-fire');
const stick = el('joystick-knob');
const stickPad = el('joystick-pad');
let moveTouch = null;
let aimTouch = null;
let shotTouch = null;
const quickTouches=new Map();

const aimDefaults = {mode:'off',touch:100,ads:100,gyro:85,gyroFire:100,invert:false,shootMode:'hip',leftFire:false,minimap:true,stickMode:'floating',scopeMode:'toggle',fov:70};
let aimOptions = {...aimDefaults};
try {
    const saved = JSON.parse(localStorage.getItem('blockman_mobile_aim_v1'));
    if (saved && ['off','ads','always'].includes(saved.mode)) {
        aimOptions = {
            mode:saved.mode,touch:clamp(Number(saved.touch)||100,35,175),ads:clamp(Number(saved.ads)||100,35,175),
            gyro:clamp(Number(saved.gyro)||85,20,200),gyroFire:clamp(Number(saved.gyroFire)||100,20,200),
            invert:saved.invert===true,shootMode:saved.shootMode==='ads'?'ads':'hip',leftFire:saved.leftFire===true,minimap:saved.minimap!==false,
            stickMode:saved.stickMode==='fixed'?'fixed':'floating',scopeMode:saved.scopeMode==='hold'?'hold':'toggle',
            fov:clamp(Number(saved.fov)||70,60,90)
        };
    }
} catch {}
let gyroAccess = false;
let gyroSample = null;
let gyroActive = false;
let lastSensorTime = -Infinity;
let gyroTimeout = 0;

function clearStick() {
    joyX = joyY = 0;
    stickPad.style.removeProperty('left');
    stickPad.style.removeProperty('top');
    stick.style.transform = '';
}

function releaseTouches() {
    const quick=[...quickTouches];
    quickTouches.clear();
    for(const [id,action] of quick) {
        if(action.button.hasPointerCapture(id)) action.button.releasePointerCapture(id);
        action.button.classList.remove('pressed-action');
    }
    if(quick.some(([,action])=>action.holdScope)) setScope(false);
    for (const [node, touch] of [[joystick,moveTouch],[lookZone,aimTouch],[shotTouch?.node,shotTouch]]) {
        if (touch && node.hasPointerCapture(touch.id)) node.releasePointerCapture(touch.id);
    }
    if (shotTouch?.temporaryScope) setScope(false);
    moveTouch = aimTouch = shotTouch = null;
    shootButton.classList.remove('firing');
    leftShootButton.classList.remove('firing');
    triggerHeld = false;
    clearStick();
    gyroSample = null;
    gyroActive = false;
}

function ownsTouch(node, event) {
    if (!inGame() || event.button !== 0) return false;
    event.preventDefault();
    try {
        node.setPointerCapture(event.pointerId);
        return true;
    } catch {
        return false;
    }
}

function updateStick(event) {
    if (!inGame() || moveTouch?.id !== event.pointerId) return;
    const {x,y,r}=moveTouch;
    const dx=event.clientX-x,dy=event.clientY-y;
    const length=Math.hypot(dx,dy), dead=r*.17;
    const strength=clamp((length-dead)/(r-dead),0,1);
    joyX=dx/(length||1)*strength;
    joyY=dy/(length||1)*strength;
    stick.style.transform=`translate(calc(-50% + ${joyX*r}px),calc(-50% + ${joyY*r}px))`;
}
joystick.addEventListener('pointerdown',event=>{
    if(moveTouch) return;
    const box=joystick.getBoundingClientRect();
    const anchored=aimOptions.stickMode==='fixed';
    const pad=stickPad.getBoundingClientRect();
    const x=anchored?pad.left+pad.width/2:event.clientX;
    const y=anchored?pad.top+pad.height/2:event.clientY;
    const radius=pad.width*.50;
    if(anchored && Math.hypot(event.clientX-x,event.clientY-y)>Math.max(40,radius*1.40)) return;
    if(!ownsTouch(joystick,event)) return;
    moveTouch={id:event.pointerId,x,y,r:radius};
    if(anchored) updateStick(event);
    else {
        stickPad.style.left=(x-box.left)+'px';
        stickPad.style.top=(y-box.top)+'px';
    }
});
joystick.addEventListener('pointermove',updateStick);

function dragAim(touch, event) {
    const dx = event.clientX-touch.x, dy = event.clientY-touch.y;
    if (!touch.moved && Math.hypot(dx,dy)<4) return;
    touch.moved = true;
    touch.x = event.clientX;
    touch.y = event.clientY;
    const sensitivity=isScoped?aimOptions.ads:aimOptions.touch;
    const shortSide=Math.min(innerWidth,innerHeight);
    const limit=shortSide*.34;
    const gain=.0044*clamp(390/shortSide,.70,1.2)*sensitivity/100;
    look(clamp(dx,-limit,limit),clamp(dy,-limit,limit)*(aimOptions.invert?-1:1),gain);
}

lookZone.addEventListener('pointerdown', event => {
    if (aimTouch || !ownsTouch(lookZone,event)) return;
    aimTouch = {id:event.pointerId,x:event.clientX,y:event.clientY,moved:false};
});
lookZone.addEventListener('pointermove', event => {
    if (inGame() && aimTouch?.id === event.pointerId) dragAim(aimTouch,event);
});
for (const button of [shootButton,leftShootButton]) {
    button.addEventListener('pointerdown', event=>{
        if (shotTouch || !ownsTouch(button,event)) return;
        const temporaryScope=button===shootButton && aimOptions.shootMode==='ads' && (!isScoped || aimOptions.scopeMode==='hold');
        if (temporaryScope) setScope(true);
        shotTouch={id:event.pointerId,x:event.clientX,y:event.clientY,moved:false,node:button,temporaryScope};
        triggerHeld=true;
        button.classList.add('firing');
        shoot();
    });
}
shootButton.addEventListener('pointermove', event=>{
    if (inGame() && !aimTouch && shotTouch?.id===event.pointerId) dragAim(shotTouch,event);
});

function scopeHeld() {
    return [...quickTouches.values()].some(action=>action.holdScope);
}
function endTouch(event) {
    const action=quickTouches.get(event.pointerId);
    if(action) {
        quickTouches.delete(event.pointerId);
        action.button.classList.remove('pressed-action');
        if(action.holdScope && !shotTouch?.temporaryScope && !player.rest) setScope(false);
    }
    if (moveTouch?.id === event.pointerId) {
        moveTouch = null;
        clearStick();
    }
    if (aimTouch?.id === event.pointerId) aimTouch = null;
    if (shotTouch?.id === event.pointerId) {
        if(shotTouch.temporaryScope && !player.rest && !scopeHeld()) setScope(false);
        shotTouch.node.classList.remove('firing');
        shotTouch = null;
        triggerHeld = false;
    }
}
for (const type of ['pointerup','pointercancel']) window.addEventListener(type,endTouch,true);
for (const node of [joystick,lookZone,shootButton,leftShootButton]) node.addEventListener('lostpointercapture',endTouch);
for (const [id,action] of [['btn-jump',jump],['btn-interact',interact],['btn-reload',reloadWeapon],['btn-dash',dash],['btn-scope',()=>setScope(!isScoped)]]) {
    const button=el(id);
    button.addEventListener('pointerdown',event=>{
        if(event.pointerType!=='touch' || button.classList.contains('pressed-action') || !ownsTouch(button,event)) return;
        const holdScope=id==='btn-scope' && aimOptions.scopeMode==='hold';
        quickTouches.set(event.pointerId,{button,holdScope});
        button.classList.add('pressed-action');
        if(holdScope) setScope(true);
        else action();
    });
    button.addEventListener('lostpointercapture',endTouch);
    button.addEventListener('click',event=>{
        if(inGame() && event.pointerType!=='touch' && !event.sourceCapabilities?.firesTouchEvents) action();
    });
}

for (const type of ['selectstart','contextmenu','dragstart']) {
    document.addEventListener(type,event=>{
        if (inGame() || event.target.closest?.('#blocker,#briefing,#aim-settings') &&
            !event.target.closest('input,textarea,select')) event.preventDefault();
    },true);
}

// A browser can consume the click that stops a scroll even when the tap
// lands on the separate lobby toolbar. A completed tap can activate it directly.
for (const button of [el('configure-btn'), startBtn]) {
    const tapSlop = 12;
    let start = null;
    const distance = touch => Math.hypot(touch.clientX-start.clientX,touch.clientY-start.clientY);

    button.addEventListener('touchstart', event => {
        start = state.screen==='menu' && event.touches.length===1 ? event.changedTouches[0] : null;
    }, {passive:true});
    button.addEventListener('touchmove', event => {
        const touch = event.changedTouches[0];
        if (start && touch.identifier===start.identifier && distance(touch)>tapSlop) start=null;
    }, {passive:true});
    button.addEventListener('touchcancel', () => { start=null; });
    button.addEventListener('touchend', event => {
        if (state.screen!=='menu' || !event.cancelable) return;
        const touch = event.changedTouches[0];
        const tapped = start && event.touches.length===0 && touch.identifier===start.identifier && distance(touch)<=tapSlop &&
            button.contains(document.elementFromPoint(touch.clientX,touch.clientY));
        start = null;
        event.preventDefault();
        if (tapped) button.click();
    }, {passive:false});
}

document.addEventListener('touchmove',event=>{
    if (inGame() && event.cancelable) event.preventDefault();
},{passive:false});
addEventListener('pagehide',resetInput);
addEventListener('orientationchange',resetInput);
screen.orientation?.addEventListener('change',resetInput);
let previousWidth = innerWidth;
let previousHeight = innerHeight;
addEventListener('resize',()=>{
    if ((previousWidth>previousHeight)!==(innerWidth>innerHeight) || Math.abs(previousWidth-innerWidth)>40) resetInput();
    previousWidth = innerWidth;
    previousHeight = innerHeight;
});

function quaternionProduct(a,b) {
    const [w,x,y,z] = a, [p,i,j,k] = b;
    return [w*p-x*i-y*j-z*k,w*i+x*p+y*k-z*j,w*j-x*k+y*p+z*i,w*k+x*j-y*i+z*p];
}

function screenAngle() {
    return (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI/180;
}

function applyGyro(event) {
    if (![event.alpha,event.beta,event.gamma].every(Number.isFinite)) return;
    const now = performance.now();
    if (!gyroAccess) return;
    if (now-lastSensorTime>600 && !el('aim-settings').hidden) {
        el('gyro-status').textContent = '已收到感應器訊號';
    }
    const gap = now-lastSensorTime;
    lastSensorTime = now;
    const active = inGame() && el('aim-settings').hidden &&
        (aimOptions.mode==='always' || (aimOptions.mode==='ads' && isScoped));
    const half = Math.PI/360;
    const a = event.alpha*half, b = event.beta*half, g = event.gamma*half;
    const next = quaternionProduct(quaternionProduct([Math.cos(a),0,0,Math.sin(a)],[Math.cos(b),Math.sin(b),0,0]),
        [Math.cos(g),0,Math.sin(g),0]);
    if (active && gyroActive && gyroSample && gap<220) {
        const [w,x,y,z] = gyroSample;
        const [dw,dx,dy] = quaternionProduct([w,-x,-y,-z],next);
        const angle = screenAngle();
        const direction = dw<0 ? -2 : 2;
        const turn = (dx*Math.sin(angle)-dy*Math.cos(angle))*direction;
        const tilt = (dx*Math.cos(angle)+dy*Math.sin(angle))*direction;
        const zoom = isScoped ? (currentWeapon().model==='sniper' ? .55 : .75) : 1;
        const gain = aimOptions.gyro/100*zoom*(triggerHeld ? aimOptions.gyroFire/100 : 1);
        const deadzone = .00025;
        if (Math.abs(turn)>deadzone) player.yaw = (player.yaw+clamp(turn,-.17,.17)*gain) % (Math.PI*2);
        if (Math.abs(tilt)>deadzone) player.pitch = clamp(player.pitch+clamp(tilt,-.17,.17)*gain*(aimOptions.invert?-1:1),-1.23,1.23);
    }
    gyroSample = next;
    gyroActive = active;
}
addEventListener('deviceorientation',applyGyro);

function persistAimOptions() {
    try { localStorage.setItem('blockman_mobile_aim_v1',JSON.stringify(aimOptions)); } catch {}
}

async function requestGyro() {
    if (gyroAccess) {
        calibrateGyro();
        return;
    }
    const status = el('gyro-status');
    if (!isSecureContext || typeof DeviceOrientationEvent==='undefined') {
        status.textContent='感應器需要支援的手機瀏覽器與 HTTPS 網址。仍可滑動瞄準。';
        return;
    }
    try {
        if (typeof DeviceOrientationEvent.requestPermission==='function' &&
            await DeviceOrientationEvent.requestPermission()!=='granted') {
            status.textContent='動作感應權限未開啟。仍可滑動瞄準。';
            return;
        }
        gyroAccess = true;
        if (aimOptions.mode==='off') aimOptions.mode='ads';
        el('gyro-mode').value = aimOptions.mode;
        persistAimOptions();
        calibrateGyro();
        status.textContent='等待感應器訊號…';
        clearTimeout(gyroTimeout);
        gyroTimeout = setTimeout(()=>{
            if (performance.now()-lastSensorTime>1900) status.textContent='尚未收到感應器資料，仍可滑動瞄準。';
        },2100);
    } catch {
        status.textContent='瀏覽器未提供感應器權限。仍可滑動瞄準。';
    }
}

function calibrateGyro() {
    gyroSample = null;
    gyroActive = false;
    el('gyro-status').textContent = gyroAccess ? '已重設感應基準' : '請先啟用感應器';
}

const aimDialog = el('aim-settings');
function openAimSettings() {
    resetInput();
    el('gyro-mode').value=aimOptions.mode;
    el('touch-sensitivity').value=aimOptions.touch;
    el('gyro-sensitivity').value=aimOptions.gyro;
    el('gyro-fire-sensitivity').value=aimOptions.gyroFire;
    el('gyro-fire-value').value=aimOptions.gyroFire+'%';
    el('ads-sensitivity').value=aimOptions.ads;
    el('ads-value').value=aimOptions.ads+'%';
    el('left-fire').checked=aimOptions.leftFire;
    el('show-minimap').checked=aimOptions.minimap;
    el('shoot-mode').value=aimOptions.shootMode;
    el('stick-mode').value=aimOptions.stickMode;
    el('scope-mode').value=aimOptions.scopeMode;
    el('fov-range').value=aimOptions.fov;
    el('fov-value').value=aimOptions.fov+'°';
    el('touch-value').value=aimOptions.touch+'%';
    el('gyro-value').value=aimOptions.gyro+'%';
    el('invert-aim').checked=aimOptions.invert;
    aimDialog.hidden=false;
    el('aim-close').focus({preventScroll:true});
}
el('aim-open').addEventListener('click',openAimSettings);
el('aim-close').addEventListener('click',()=>{
    aimDialog.hidden=true;
    el('aim-open').focus({preventScroll:true});
});
el('aim-enable').addEventListener('click',requestGyro);
el('aim-zero').addEventListener('click',calibrateGyro);
el('gyro-mode').addEventListener('change',event=>{
    aimOptions.mode=event.target.value;
    persistAimOptions();
    if (aimOptions.mode!=='off' && !gyroAccess) requestGyro();
    else calibrateGyro();
});
for (const [id,key,output] of [['touch-sensitivity','touch','touch-value'],['ads-sensitivity','ads','ads-value'],['gyro-sensitivity','gyro','gyro-value'],['gyro-fire-sensitivity','gyroFire','gyro-fire-value']]) {
    el(id).addEventListener('input',event=>{
        aimOptions[key]=Number(event.target.value);
        el(output).value=aimOptions[key]+'%';
        persistAimOptions();
    });
}
el('invert-aim').addEventListener('change',event=>{
    aimOptions.invert=event.target.checked;
    persistAimOptions();
});

for (const [id,key] of [['left-fire','leftFire'],['show-minimap','minimap'],['shoot-mode','shootMode']]) {
    el(id).addEventListener('change',event=>{
        aimOptions[key]=id==='shoot-mode'?event.target.value:event.target.checked;
        leftShootButton.hidden=!aimOptions.leftFire;
        persistAimOptions();
    });
}
leftShootButton.hidden=!aimOptions.leftFire;
for(const [id,key] of [['stick-mode','stickMode'],['scope-mode','scopeMode']]) {
    el(id).addEventListener('change',event=>{
        aimOptions[key]=event.target.value;
        persistAimOptions();
    });
}
el('fov-range').addEventListener('input',event=>{
    aimOptions.fov=Number(event.target.value);
    el('fov-value').value=aimOptions.fov+'°';
    persistAimOptions();
});

const controlOptions={
    'btn-shoot':['開火','fire'],
    'btn-scope':['瞄準','scope'],
    'btn-reload':['換彈','reload'],
    'btn-jump':['跳躍','jump'],
    'btn-dash':['衝刺','dash'],
    'btn-interact':['互動','climb'],
    'btn-left-fire':['左手開火','fire'],
    'auto-fire-btn':['自動開火','auto'],
    'joystick-pad':['移動搖桿',null]
};
const editableControls=Object.keys(controlOptions);
const hudEditor=el('hud-editor'), hudField=el('hud-edit-field'), hudKey=el('hud-key');
const hudLayouts={portrait:{},landscape:{}};
const previewControls=new Map();
let hudDrag=null;
let selectedControl='btn-shoot';
let resetSnapshot=null;
const layoutKey='blockman_hud_layout_v2';
const defaultStyle=()=>({scale:100,opacity:100,point:null});
const layoutName=()=>innerWidth>innerHeight?'landscape':'portrait';
const currentLayout=()=>hudLayouts[layoutName()];

function loadLayouts() {
    let saved=null,old=null;
    try {
        saved=JSON.parse(localStorage.getItem(layoutKey));
        old=JSON.parse(localStorage.getItem('blockman_hud_layout_v1'));
    } catch {}
    for(const [name,layout] of Object.entries(hudLayouts)) {
        for(const id of editableControls) {
            // Previous versions applied one scale to the seven action buttons.
            const prior=['auto-fire-btn','joystick-pad'].includes(id)?null:old?.[name];
            const entry=saved?.[name]?.[id] || {scale:prior?.scale,opacity:prior?.opacity,point:prior?.buttons?.[id]};
            const point=entry.point;
            layout[id]={
                scale:clamp(Number(entry.scale)||100,80,160),
                opacity:clamp(Number(entry.opacity)||100,35,100),
                point:Array.isArray(point) && point.length===2 && point.every(Number.isFinite)?
                    point.map(n=>clamp(n,0,1)):null
            };
        }
    }
}
function saveLayout() {
    try {localStorage.setItem(layoutKey,JSON.stringify(hudLayouts));}
    catch {el('hud-help').textContent='瀏覽器無法儲存，本次遊戲仍可使用。';}
}
function applyControlLayout(node,settings) {
    const {scale,opacity,point}=settings;
    node.style.setProperty('--key-size',scale/100);
    node.style.setProperty('--key-opacity',opacity/100);
    if(point) {
        node.style.setProperty('--pos-x',point[0]*100+'%');
        node.style.setProperty('--pos-y',point[1]*100+'%');
    } else {
        node.style.removeProperty('--pos-x');
        node.style.removeProperty('--pos-y');
    }
}
function paintControl(id) {
    const settings=currentLayout()[id];
    const live=id==='joystick-pad'?joystick:el(id);
    applyControlLayout(live,settings);
    applyControlLayout(previewControls.get(id),settings);
}
function refreshEditorInfo() {
    if(hudEditor.hidden) return;
    const selected=previewControls.get(selectedControl);
    const rect=selected.getBoundingClientRect();
    const overlap=[...previewControls.values()].some(other=>{
        if(other===selected || other.hidden) return false;
        const box=other.getBoundingClientRect();
        const distance=Math.hypot(rect.x+rect.width/2-box.x-box.width/2,rect.y+rect.height/2-box.y-box.height/2);
        return distance<(rect.width+box.width)/2-1;
    });
    const help=el('hud-help');
    help.classList.toggle('warning',overlap);
    help.textContent=overlap?'按鍵重疊，請拖開或縮小':'點選圖示調整大小，拖曳可移動';
}
function reflectSliders() {
    const entry=currentLayout()[selectedControl];
    for(const key of ['scale','opacity']) {
        const input=el('hud-'+key);
        input.value=entry[key];
        input.style.setProperty('--fill',(input.value-input.min)/(input.max-input.min)*100+'%');
        el('hud-'+key+'-value').value=entry[key]+'%';
    }
}
function selectControl(id) {
    selectedControl=id;
    hudKey.value=id;
    for(const [key,node] of previewControls) node.setAttribute('aria-pressed',String(key===id));
    reflectSliders();
    refreshEditorInfo();
}
function refreshTouchLayout() {
    for(const id of editableControls) paintControl(id);
    if(hudEditor.hidden) return;
    el('hud-orientation').textContent=layoutName()==='landscape'?'橫式':'直式';
    selectControl(selectedControl);
}
function clearUndo() {
    resetSnapshot=null;
    el('hud-reset').textContent='重設全部';
}
function endHudDrag(event) {
    if(hudDrag?.pointer!==event.pointerId) return;
    hudDrag=null;
    saveLayout();
}

loadLayouts();
if(mobile) {
    const auto=el('auto-fire-btn');
    auto.className='action-btn';
    auto.style.removeProperty('margin-top');
    el('mobile-controls').append(auto);
}
joystick.classList.add('stick-area');
for(const id of editableControls) {
    const [label,icon]=controlOptions[id];
    if(mobile && icon && id!=='auto-fire-btn') showControl(el(id),icon,label);
    const button=document.createElement('button');
    button.type='button';
    button.className='action-btn';
    button.dataset.control=id;
    if(icon) showControl(button,icon,label);
    else button.setAttribute('aria-label',label);
    const option=new Option(label,id);
    hudKey.add(option);
    hudField.append(button);
    previewControls.set(id,button);
    button.addEventListener('click',()=>selectControl(id));
    button.addEventListener('pointerdown',event=>{
        if(event.button!==0 || hudDrag) return;
        event.preventDefault();
        selectControl(id);
        const rect=button.getBoundingClientRect();
        button.setPointerCapture(event.pointerId);
        hudDrag={pointer:event.pointerId,id,x:event.clientX,y:event.clientY,cx:rect.x+rect.width/2,cy:rect.y+rect.height/2};
    });
    button.addEventListener('pointermove',event=>{
        if(hudDrag?.pointer!==event.pointerId || hudDrag.id!==id) return;
        const dx=event.clientX-hudDrag.x,dy=event.clientY-hudDrag.y;
        if(!hudDrag.moved && Math.hypot(dx,dy)<4) return;
        hudDrag.moved=true;
        const field=hudField.getBoundingClientRect();
        currentLayout()[id].point=[clamp((hudDrag.cx+dx-field.x)/field.width,0,1),clamp((hudDrag.cy+dy-field.y)/field.height,0,1)];
        clearUndo();
        paintControl(id);
        refreshEditorInfo();
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(type,endHudDrag);
}
hudKey.addEventListener('change',()=>selectControl(hudKey.value));
el('hud-open').addEventListener('click',()=>{
    hudEditor.hidden=false;
    aimDialog.inert=true;
    previewControls.get('btn-left-fire').hidden=!aimOptions.leftFire;
    hudKey.querySelector('option[value="btn-left-fire"]').disabled=!aimOptions.leftFire;
    if(!aimOptions.leftFire && selectedControl==='btn-left-fire') selectedControl='btn-shoot';
    clearUndo();
    refreshTouchLayout();
    el('hud-close').focus({preventScroll:true});
});
el('hud-close').addEventListener('click',()=>{
    saveLayout();
    hudEditor.hidden=true;
    hudDrag=null;
    aimDialog.inert=false;
    el('hud-open').focus({preventScroll:true});
});
for(const key of ['scale','opacity']) {
    el('hud-'+key).addEventListener('input',event=>{
        currentLayout()[selectedControl][key]=Number(event.target.value);
        clearUndo();
        paintControl(selectedControl);
        reflectSliders();
        refreshEditorInfo();
        saveLayout();
    });
}
el('hud-reset-one').addEventListener('click',()=>{
    currentLayout()[selectedControl]=defaultStyle();
    clearUndo();
    refreshTouchLayout();
    saveLayout();
});
el('hud-reset').addEventListener('click',()=>{
    if(resetSnapshot) {
        hudLayouts[layoutName()]=resetSnapshot;
        clearUndo();
    } else {
        resetSnapshot=currentLayout();
        hudLayouts[layoutName()]=Object.fromEntries(editableControls.map(id=>[id,defaultStyle()]));
        el('hud-reset').textContent='復原重設';
    }
    refreshTouchLayout();
    saveLayout();
});
addEventListener('resize',()=>{
    hudDrag=null;
    clearUndo();
    refreshTouchLayout();
});
refreshTouchLayout();
