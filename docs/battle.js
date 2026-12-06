'use strict';
(() => {
    const {create,choose,advance,frame,action}=window.BlockmanDuelRules;
    const peerOf={h:'g',g:'h'};
    let match=null;

    function start(api,room,myName,otherName,onExit) {
        if(match) return;
        const side=room.host===api.uid?'h':'g';
        const map=chosenArena(room.map);
        const baseKit=packKit(kits.balanced);
        const options={...PK_RULES,defaultKit:baseKit,spawn:(role,round)=>spawnInArena(map,role,round),
            weapons:kit=>weaponsFromKit(unpackKit(kit))};
        const session={
            api,room,side,otherName,onExit,localMode:state.mode,localMap:state.pkMap,root:'rooms/'+room.id,
            other:side==='h'?room.seat:room.host, options,
            board:side==='h'?create(api.now(),options):null,view:null,listeners:[],
            frameNumber:0, sequence:0, round:0, phase:'draft', sentKit:null, pending:[0,0,0],
            deadline:api.now()+PK_RULES.prep, lastPacket:Date.now(), remote:null, finished:false
        };
        match=session;
        state.mode='online';
        state.pkMap=room.map;
        Object.assign(state,{phase:'ready',paused:false,wins:0,losses:0,round:1,time:PK_RULES.round/1000,
            elapsed:0,shots:0,hits:0,kills:0,summary:null,spawnGrace:0});
        setMap('online');
        resetInput();
        equipMatchKit();
        toggleAutoFire(false);
        selectWeapon(0,true);
        enemies.length=0;
        pickups.length=0;
        const home=options.spawn(side,1);
        resetPlayer(home.x,home.z,home.a);
        pendingCapture=false;
        openBriefing(true,{deadline:()=>session.deadline, now:api.now,change:kit=>sendKit(session,kit),cancel:leave});
        if(session.board) {
            session.deadline=session.board.world.until;
            session.listeners.push(api.watch(session.root+'/frames/'+session.other,input=>{
                if(match!==session || !input) return;
                session.lastPacket=Date.now();
                frame(session.board,'g',input,api.now(),acceptMovement);
            }));
            session.listeners.push(api.watch(session.root+'/shots/'+session.other,event=>{
                if(match===session && event) action(session.board,'g',event,api.now(),geometry);
            }));
            session.listeners.push(api.watch(session.root+'/kits/'+session.other,kit=>{
                if(match===session && kit) choose(session.board,'g',packKit(unpackKit(kit)),api.now());
            }));
        } else {
            session.listeners.push(api.watch(session.root+'/state',packet=>{
                if(match!==session || !packet) return;
                session.lastPacket=Date.now();
                apply(session,packet);
            }));
        }
        session.token=setInterval(()=>networkTick(session),80);
        networkTick(session);
    }
    function sendKit(session,kit) {
        if(match!==session || session.phase!=='draft' || session.api.now()>session.deadline+100) return;
        const fingerprint=JSON.stringify(kit);
        if(fingerprint===session.sentKit) return;
        session.sentKit=fingerprint;
        if(session.board) choose(session.board,'h',kit,session.api.now());
        session.api.set(session.root+'/kits/'+session.api.uid,kit).catch(()=>{
            if(session.sentKit===fingerprint) session.sentKit=null;
        });
    }
    function acceptMovement(actor,dx,dz,y) {
        const startX=actor.x,startZ=actor.z;
        const distance=Math.hypot(dx,dz);
        const stepCount=Math.max(1,Math.ceil(distance/.54));
        for(let i=0;i<stepCount;i++) moveEntity(actor,dx/stepCount,dz/stepCount,PLAYER_RADIUS,Math.min(actor.y,y)-EYE_HEIGHT);
        actor.y=y;
        return Math.hypot(actor.x-startX,actor.z-startZ);
    }
    function visible(actor,enemy) {
        const dx=enemy.x-actor.x,dy=enemy.y-actor.y,dz=enemy.z-actor.z;
        const n=Math.hypot(dx,dy,dz);
        return n<.01 || coverDistance(actor.x,actor.y,actor.z,{x:dx/n,y:dy/n,z:dz/n},n)>=n-.035;
    }
    function cast(actor,enemy,weapon,event) {
        let damage=0;
        const body={x:enemy.x,y:enemy.y-EYE_HEIGHT+.16,z:enemy.z,w:1.54,h:2.13,d:1.28};
        const head={x:enemy.x,y:enemy.y-EYE_HEIGHT+2.31,z:enemy.z,w:1.09,h:1.05,d:1.08};
        for(let pellet=0;pellet<weapon.pellets;pellet++) {
            const spread=pellet===0?0:weapon.spread;
            const direction=getCameraForward(event.a+(Math.random()-.5)*spread,event.p+(Math.random()-.5)*spread);
            let cap=coverDistance(actor.x,actor.y,actor.z,direction,weapon.range);
            if(direction.y<-.001) cap=Math.min(cap,-actor.y/direction.y);
            const h=rayIntersectsBox(actor.x,actor.y,actor.z,direction.x,direction.y,direction.z,head,cap);
            const b=rayIntersectsBox(actor.x,actor.y,actor.z,direction.x,direction.y,direction.z,body,cap);
            const critical=h!==null && (b===null || h<b);
            const hit=critical?h:b;
            if(hit===null || hit>=cap) continue;
            const falloff=weapon.model==='shotgun'?clamp(1.13-hit*.026,.34,1):1;
            damage+=Math.round(weapon.damage*falloff*(critical?1.55:1));
        }
        return damage;
    }
    const geometry={cast,visible};

    function apply(session,packet) {
        if(match!==session || session.finished || !packet || packet.r<session.round) return;
        const local=packet[session.side], other=packet[peerOf[session.side]];
        if(!local || !other) return;
        if(packet.phase==='draft') {
            session.deadline=packet.until;
            session.view=structuredClone(packet);
            return;
        }
        const entering=session.phase==='draft';
        if(entering) {
            finishOnlineBrief();
            state.screen='match';
            pendingCapture=!mobile;
        }
        if(entering || session.round!==packet.r) {
            session.round=packet.r;
            const home=session.options.spawn(session.side,packet.r);
            equipMatchKit(unpackKit(local.k));
            session.opponentGuns=weaponsFromKit(unpackKit(other.k));
            resetPlayer(home.x,home.z,home.a);
            selectWeapon(0,true);
            enemies.length=0;
            session.remote=newEnemy(other.x,other.z,100,0,'duelist');
            session.remote.yaw=other.a;
            enemies.push(session.remote);
            session.pending=[0,0,0];
            if(entering) updateScreen();
        }
        const sameRound=!entering && session.view?.r===packet.r;
        const remote=session.remote, previous=session.view;
        if(sameRound && previous[peerOf[session.side]].flash!==other.flash && other.flash>0) {
            const weapon=session.opponentGuns[other.w] || session.opponentGuns[0];
            remote.shotFlash=.11;
            const from={x:other.x,y:other.y-.35,z:other.z}, direction=getCameraForward(other.a,other.p);
            const length=coverDistance(from.x,from.y,from.z,direction,48);
            tracers.push({from,x:from.x+direction.x*length,y:from.y+direction.y*length,z:from.z+direction.z*length,color:weapon.color,life:.14});
            if(Math.hypot(other.x-player.x,other.z-player.z)<55) playSound('enemy');
        }
        if(local.hp<player.hp) damageTimer=.30;
        if(player.hp!==local.hp) {player.hp=local.hp;updateVitals();}
        if(sameRound && local.flash!==previous[session.side].flash && local.hit>0) {
            state.hits++;
            remote.hitFlash=.15;
            remote.hp=other.hp;
            showHitHealth(remote,local.hit,false);
            el('target-name').textContent=session.otherName;
            hitTimer=other.hp===0?.27:.18;
            el('hit-marker').style.color=other.hp===0?'#ff9077':'#eefff8';
            playSound(other.hp===0?'kill':'hit');
        }
        if(sameRound && local.gadget===0 && previous[session.side].gadget===1) {
            showToast(`${selectedGadget.name}已使用`,selectedGadget.color);
            playSound('shield');
        }
        if(sameRound && local.stun>session.api.now() && previous[session.side].stun!==local.stun) showToast('你被震暈了','#eba7fb');
        remote.hp=other.hp;
        remote.modelName=session.opponentGuns[other.w]?.model || (other.w===3?'gadget':'rifle');
        remote.stun=Math.max(0,(other.stun-session.api.now())/1000);
        if(session.board===null && packet.phase==='fight' && local.ack>0 &&
            (Math.hypot(player.x-local.x,player.z-local.z)>5.4 || local.stun>session.api.now())) {
            player.x=local.x;player.z=local.z;player.y=local.y;
        }
        for(let i=0;i<3;i++) {
            if(local.act<session.pending[i]) continue;
            weapons[i].mag=local['m'+i];
            weapons[i].reserve=local['s'+i];
        }
        gadgetCharges=local.gadget;
        refreshActionHud(session,packet);
        session.view=structuredClone(packet);
        state.wins=session.side==='h'?packet.hs:packet.gs;
        state.losses=session.side==='h'?packet.gs:packet.hs;
        state.round=packet.r;
        state.phase=packet.phase==='round'?'between':packet.phase;
        const seconds=Math.max(0,(packet.until-session.api.now())/1000);
        state.time=packet.phase==='ready'?PK_RULES.round/1000:packet.phase==='fight'?seconds:0;
        updateMatchHud();
        if(packet.phase==='ready') showRound(String(Math.max(1,Math.ceil(seconds))),'連線 PK · 準備');
        if(session.phase!==packet.phase) {
            session.phase=packet.phase;
            if(packet.phase==='fight') {
                showRound();
                if(pendingCapture) showToast('點一下戰場啟用滑鼠瞄準');
                playSound('go');
            } else if(packet.phase==='round') {
                showRound(packet.winner==='draw'?'回合平手':packet.winner===session.side?'回合勝利':'回合失利','先贏五回合獲勝');
                triggerHeld=false;
            } else if(packet.phase==='finished') {
                session.finished=true;
                clearInterval(session.token);
                finishMatch(packet.winner==='draw'?'對戰平手':packet.winner===session.side?'連線 PK 勝利':'連線 PK 結束');
            }
        }
    }
    function refreshActionHud(session,packet) {
        const now=session.api.now(), local=packet[session.side];
        const reload=local.loadSlot===currentWeaponIdx ? Math.max(0,(local.loadEnd-now)/1000) : 0;
        if(local.act>=session.pending[currentWeaponIdx] || reload>0) reloadLeft=reload;
        if(reload>0) el('reload-bar').style.transform=`scaleX(${clamp(1-reload/currentWeapon().reloadTime,0,1)})`;
        updateAmmoHud();
        const shielding=Math.max(0,local.shield-now);
        el('shield-status').hidden=shielding===0;
        if(shielding>0) el('shield-status').textContent=`護盾 ${Math.ceil(shielding/1000)} 秒`;
        updateSpawnGrace(packet.phase==='fight'?Math.max(0,(packet.safeUntil-now)/1000):0);
    }

    function pushFrame(session,now) {
        if(!session.view || session.finished) return;
        const data={x:player.x,y:player.y,z:player.z,a:player.yaw,p:player.pitch,w:currentWeaponIdx,
            r:session.view.r,n:++session.frameNumber};
        if(session.board) {
            frame(session.board,'h',data,now,acceptMovement);
            return;
        }
        if(session.sendingFrame) return;
        session.sendingFrame=true;
        session.api.set(session.root+'/frames/'+session.api.uid,data).catch(()=>{}).finally(()=>{session.sendingFrame=false;});
    }
    function networkTick(session) {
        if(match!==session || session.finished) return;
        const now=session.api.now();
        if(Date.now()-session.lastPacket>17500) {
            abandoned('對手沒有回應，請回大廳重新配對。');
            return;
        }
        if(session.board) {
            pushFrame(session,now);
            const packet=advance(session.board,now);
            if(!session.sendingState || packet.phase==='finished') {
                session.sendingState=true;
                session.api.set(session.root+'/state',structuredClone(packet)).catch(()=>{}).finally(()=>{session.sendingState=false;});
            }
            apply(session,packet);
        } else {
            pushFrame(session,now);
            if(session.view && session.view.phase!=='draft') {
                const seconds=Math.max(0,(session.view.until-now)/1000);
                refreshActionHud(session,session.view);
                if(session.view.phase==='fight') {state.time=seconds;refreshClock();}
                if(session.view.phase==='ready') showRound(String(Math.max(1,Math.ceil(seconds))),'連線 PK · 準備');
            }
        }
    }

    function tick(dt) {
        const session=match;
        if(!session?.view || session.finished) return;
        const remote=session.remote, packet=session.view;
        if(remote) {
            const sample=packet[peerOf[session.side]], rate=1-Math.exp(-dt*14);
            remote.stride+=Math.hypot(remote.x-sample.x,remote.z-sample.z)*rate*2.7;
            remote.x+=(sample.x-remote.x)*rate;
            remote.z+=(sample.z-remote.z)*rate;
            remote.lift+=(sample.y-EYE_HEIGHT-remote.lift)*rate;
            remote.yaw+=Math.atan2(Math.sin(sample.a-remote.yaw),Math.cos(sample.a-remote.yaw))*rate;
            remote.hitFlash=Math.max(0,remote.hitFlash-dt);
            remote.shotFlash=Math.max(0,remote.shotFlash-dt);
        }
        if(packet.phase!=='fight' || state.paused || packet[session.side].stun>session.api.now()) return;
        updatePlayer(dt);
        shotDelay=Math.max(0,shotDelay-dt);
        equipLeft=Math.max(0,equipLeft-dt);
        if(triggerHeld && currentWeapon().automatic) fire();
    }
    function sendAction(session,kind,slot) {
        const event={kind,n:++session.sequence,r:session.view.r,w:slot,a:player.yaw,p:clamp(player.pitch+recoilPitch,-1.4,1.4)};
        if(slot<3) session.pending[slot]=event.n;
        const now=session.api.now();
        if(session.board) {
            pushFrame(session,now);
            action(session.board,'h',event,now,geometry);
        } else {
            pushFrame(session,now);
            session.api.set(session.root+'/shots/'+session.api.uid,event).catch(()=>{});
        }
        return event;
    }
    function canAct(session) {
        return session && !session.finished && fighting() && session.view?.phase==='fight' &&
            session.view[session.side].stun<=session.api.now();
    }
    function fire() {
        const session=match;
        if(!canAct(session) || shotDelay>0 || equipLeft>0 || reloadLeft>0) return;
        if(currentWeapon().gadget) return gadget();
        if(session.view.safeUntil>session.api.now()) return;
        const weapon=currentWeapon();
        if(!weapon.mag) {reload();return;}
        weapon.mag--;
        shotDelay=weapon.cooldown;
        state.shots++;
        updateAmmoHud();
        const event=sendAction(session,'fire',currentWeaponIdx);
        const direction=getCameraForward(event.a,event.p);
        const distance=Math.min(95,coverDistance(player.x,player.y,player.z,direction,weapon.range));
        tracers.push({x:player.x+direction.x*distance,y:player.y+direction.y*distance,z:player.z+direction.z*distance,color:weapon.color,life:.10});
        recoilOffset=Math.min(45,recoilOffset+weapon.recoilKick);
        recoilPitch=Math.min(.105,recoilPitch+weapon.recoilPitch);
        muzzleFlash=.055;
        playSound(weapon.sound);
    }
    function reload() {
        const session=match,weapon=currentWeapon();
        if(!canAct(session) || weapon.gadget || equipLeft>0 || reloadLeft>0 || weapon.mag>=weapon.magSize || !weapon.reserve) return;
        // 等房主收到前一發，避免同一連線上的換彈覆蓋前一筆動作。
        if(session.view[session.side].act<session.pending[currentWeaponIdx]) return;
        reloadLeft=weapon.reloadTime;
        el('reload-bar').style.transform='scaleX(0)';
        updateAmmoHud();
        playSound('reload');
        sendAction(session,'reload',currentWeaponIdx);
    }
    function gadget() {
        const session=match;
        if(!canAct(session) || session.view.safeUntil>session.api.now() || !gadgetCharges) return;
        if(selectedGadget.id==='aid' && player.hp>=100) {showToast('生命已滿');return;}
        if(selectedGadget.id==='pulse' && (Math.hypot(player.x-session.remote.x,player.z-session.remote.z)>13 || !canSeeFighter(session.remote))) {
            showToast('需要靠近看得到的對手','#dfaff8');
            return;
        }
        if(session.gadgetAt && Date.now()-session.gadgetAt<400) return;
        session.gadgetAt=Date.now();
        sendAction(session,'gadget',3);
    }
    function abandoned(notice) {
        if(!match || match.finished) return;
        match.finished=true;
        clearInterval(match.token);
        finishOnlineBrief();
        updateSpawnGrace(0);
        match.explanation=notice;
        finishMatch('連線 PK 已結束');
        el('menu-description').textContent=notice;
    }
    function leave() {
        const session=match;
        if(!session) return;
        match=null;
        clearInterval(session.token);
        session.listeners.forEach(stop=>stop());
        finishOnlineBrief();
        updateSpawnGrace(0);
        pendingCapture=false;
        const prefix=session.root, uid=session.api.uid;
        session.api.patch({[prefix+'/frames/'+uid]:null,[prefix+'/shots/'+uid]:null,[prefix+'/kits/'+uid]:null}).catch(()=>{});
        state.mode=session.localMode;
        state.pkMap=session.localMap;
        goToMenu();
        session.onExit(session.explanation);
    }
    window.BlockmanBattle={get active(){return !!match;},get rivalName(){return match?.otherName;},start,tick,fire,reload,gadget,leave,abandoned};
})();
