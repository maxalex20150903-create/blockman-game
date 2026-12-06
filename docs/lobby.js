'use strict';
(() => {
    const get=id=>document.getElementById(id);
    const cover=get('online-lobby');
    const stage=get('net-content');
    const maxWait=85000;
    const fresh=80000;
    const statuses={lobby:'大廳中',queue:'尋找對手',playing:'對戰中',offline:'離線'};
    const cache=new Map();
    let api=null, profile=null, online={}, queue={}, friends={}, requests={}, invites={};
    let hold=null, wire=[], social=[], disconnectWire=null, presencePath='', activity='lobby';
    let connected=false, started=false, busy=false, readyPending=false, tab='players', listeningPresence=false;
    let expiryTimer=null, matchmakingTimer=null;
    const pending=new Set();
    let accountAction=null;
    const mapSelect=get('net-map');
    for(const [id,map] of Object.entries(pkMaps)) {
        const option=document.createElement('option');
        option.value=id;
        option.textContent=map.name;
        mapSelect.append(option);
    }
    try { mapSelect.value=localStorage.getItem('blockman_pk_room_map') || 'random'; } catch {}
    if(!mapSelect.value) mapSelect.value='random';
    mapSelect.addEventListener('change',()=>{
        try {localStorage.setItem('blockman_pk_room_map',mapSelect.value);} catch {}
        render();
    });

    function message(text, error=false) {
        get('net-status').textContent=text;
        get('net-status').dataset.error=String(error);
    }
    function reason(error) {
        if (error?.code==='blockman/not-configured') return error.message;
        if (error?.code==='auth/operation-not-allowed') return '請在 Firebase Authentication 啟用所選的登入方式。';
        if (error?.code==='auth/invalid-credential' || error?.code==='auth/wrong-password' || error?.code==='auth/user-not-found') return '電子郵件或密碼有誤。';
        if (error?.code==='auth/email-already-in-use' || error?.code==='auth/credential-already-in-use') return '這個電子郵件已用來建立帳號，請登入。';
        if (error?.code==='auth/weak-password') return '密碼未達要求，請輸入至少 6 個字元。';
        if (error?.code==='auth/too-many-requests') return '登入嘗試過多，請隔一段時間再試。';
        if (error?.code==='auth/unauthorized-domain') return '此網站網域尚未加入 Firebase 授權網域。';
        if (error?.code==='PERMISSION_DENIED' || error?.code==='permission-denied') return '操作未完成，房間可能已滿或過期。';
        return error?.message && !/Firebase:/.test(error.message) ? error.message : '連線未完成，請確認網路後再試。';
    }
    function label(uid) {
        return online[uid]?.name || cache.get(uid)?.name || '玩家';
    }
    function pullProfile(uid) {
        if (cache.has(uid) || pending.has(uid)) return;
        pending.add(uid);
        api.read('profiles/'+uid).then(value=>{if(value) cache.set(uid,value);}).catch(()=>{}).finally(()=>{
            pending.delete(uid);
            if (cache.has(uid)) render();
        });
    }
    function press(text,action,primary=false) {
        const button=document.createElement('button');
        button.type='button';
        button.className=primary?'net-action':'net-quiet';
        button.textContent=text;
        button.addEventListener('click',()=>run(action));
        return button;
    }
    function row(name,sub,...actions) {
        const node=document.createElement('div');
        node.className='net-item';
        const text=document.createElement('div');
        text.className='net-label';
        const b=document.createElement('strong'), small=document.createElement('small');
        b.textContent=name; small.textContent=sub;
        text.append(b,small); node.append(text);
        if(actions.length) {
            const group=document.createElement('div');
            group.className='net-actions';
            group.append(...actions);
            node.append(group);
        }
        return node;
    }
    function fill(id,nodes,empty) {
        const list=get(id);
        list.replaceChildren(...nodes);
        if(nodes.length) return;
        const entry=document.createElement('p');
        entry.className='net-empty'; entry.textContent=empty;
        list.append(entry);
    }
    function render() {
        if(!profile || cover.hidden) return;
        const users=Object.entries(online).filter(([uid])=>uid!==api.uid).sort((a,b)=>a[1].name.localeCompare(b[1].name,'zh-Hant'));
        get('net-online-count').textContent=`在線玩家 ${users.length+Number(connected)} 人`;
        get('net-me').textContent=profile.name;
        get('net-account-kind').textContent=api.guestUser?'遊客':'已登入帳號';
        get('net-upgrade').hidden=!api.guestUser;
        get('net-upgrade').disabled=!!hold;
        get('net-logout').disabled=!!hold;
        get('net-map-detail').textContent=mapSelect.value==='random'?'開房時從五張地圖抽一張。加入現有房間時採用房主的地圖。':chosenArena(mapSelect.value).info;
        mapSelect.disabled=!!hold;
        get('net-copy').textContent=`好友代碼 ${profile.code} · 複製`;
        const activeInvites=Object.entries(invites).filter(([,value])=>api.now()-value.at<fresh);
        get('net-badge').textContent=Object.keys(requests).length+activeInvites.length;
        get('net-badge').hidden=Number(get('net-badge').textContent)===0;
        get('net-match').disabled=!!hold || !connected;
        const wait=get('net-room');
        wait.hidden=!hold;
        if(hold) {
            const other=opponent(hold);
            get('net-room-title').textContent=other?`與 ${label(other)} 對戰`:hold.type==='invite'?`已邀請 ${label(hold.to)}`:'正在尋找對手';
            const myReady=!!hold.members?.[api.uid]?.ready;
            const theirReady=!!other && !!hold.members?.[other]?.ready;
            get('net-room-detail').textContent=chosenArena(hold.map).name+(other?` · 你${myReady?'已':'尚未'}準備 · 對手${theirReady?'已':'尚未'}準備`:' · 等待對手加入');
            get('net-ready').hidden=!other;
            get('net-ready').disabled=readyPending || myReady || !connected;
        }
        const people=users.map(([uid,data])=>{
            let button;
            if(friends[uid]) button=inviteButton(uid);
            else if(requests[uid]) button=press('接受好友',()=>acceptFriend(uid),true);
            else button=press('加好友',()=>requestFriend(uid));
            return row(data.name,statuses[data.activity],button);
        });
        fill('net-players',people,'目前沒有其他玩家在線。可把網站網址傳給同學。');
        const friendRows=Object.keys(friends).sort((a,b)=>Number(!!online[b])-Number(!!online[a]) || label(a).localeCompare(label(b),'zh-Hant')).map(uid=>{
            pullProfile(uid);
            return row(label(uid),statuses[online[uid]?.activity || 'offline'],inviteButton(uid));
        });
        fill('net-friends',friendRows,'有同學在線時，可從在線名單加好友，也可以用好友代碼。');
        const bulletin=[];
        for(const peer of Object.keys(requests)) {
            pullProfile(peer);
            bulletin.push(row(label(peer),'想加你為好友',press('接受',()=>acceptFriend(peer),true),press('略過',()=>api.set(`requests/${api.uid}/${peer}`,null))));
        }
        for(const [peer,entry] of activeInvites) {
            pullProfile(peer);
            const join=press('加入 PK',()=>joinRoom(entry.room,peer,'invite'),true);
            join.disabled=!!hold || !connected;
            bulletin.push(row(label(peer),`邀請你 PK · ${chosenArena(entry.map).name}`,join,press('婉拒',()=>api.set(`invites/${api.uid}/${peer}`,null))));
        }
        fill('net-notices',bulletin,'目前沒有新通知。');
    }
    function inviteButton(uid) {
        const button=press('邀請 PK',()=>invite(uid),true);
        button.disabled=!!hold || !connected || online[uid]?.activity!=='lobby';
        return button;
    }
    function selectTab(next) {
        tab=next;
        for(const button of get('net-tabs').querySelectorAll('button')) {
            const show=button.dataset.netTab===tab;
            button.setAttribute('aria-pressed',String(show));
            get('net-page-'+button.dataset.netTab).hidden=!show;
        }
    }
    async function run(action) {
        if(busy) return;
        busy=true;
        try { await action(); } catch(error) { message(reason(error),true); }
        finally { busy=false; render(); }
    }

    function randomCode() {
        const letters='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        return [...crypto.getRandomValues(new Uint8Array(8))].map(i=>letters[i%letters.length]).join('');
    }
    async function ensureName(name) {
        if(!api || !connected) throw Error('正在連線，請稍候。');
        for(let attempt=0;attempt<4;attempt++) {
            const code=randomCode();
            const result=await api.tx('codes/'+code,old=>old===null?api.uid:undefined);
            if(!result.committed) continue;
            profile={name,code};
            try { await api.set('profiles/'+api.uid,profile); }
            catch(error) {profile=null;throw error;}
            await showRegistered();
            return;
        }
        throw Error('好友代碼建立失敗，請再試一次。');
    }
    async function attachPresence() {
        if(!connected || !profile || listeningPresence || cover.hidden && !hold) return;
        listeningPresence=true;
        const path=`online/${api.uid}/${api.key('online/'+api.uid)}`;
        try{
            const unlink=api.disconnect(path);
            await unlink.remove();
            if(!connected || cover.hidden && !hold) return;
            await api.set(path,{...profile,activity});
            presencePath=path;
            disconnectWire=unlink;
        }finally{listeningPresence=false;}
    }
    async function changeActivity(next) {
        activity=next;
        if(!connected || !profile) return;
        if(presencePath) await api.set(presencePath,{...profile,activity});
        else await attachPresence();
    }
    async function unlinkPresence() {
        const path=presencePath, link=disconnectWire;
        presencePath='';disconnectWire=null;
        if(path && connected) await api.set(path,null).then(()=>link?.cancel()).catch(()=>{});
    }
    async function showRegistered() {
        get('net-auth').hidden=true;
        get('net-signup').hidden=true;
        stage.hidden=false;
        if(!social.length) {
            social=[
                api.watch('online',value=>{
                    online={};
                    for(const [uid,connections] of Object.entries(value||{})) {
                        const entries=Object.values(connections);
                        const current=entries.find(e=>e.activity==='playing') || entries.find(e=>e.activity==='queue') || entries[0];
                        if(current) {online[uid]=current;cache.set(uid,current);}
                    }
                    render();
                },onCloudError),
                api.watch('queue',value=>{queue=value||{};scheduleMatch();},onCloudError),
                api.watch(`friends/${api.uid}`,value=>{friends=value||{};render();},onCloudError),
                api.watch(`requests/${api.uid}`,value=>{requests=value||{};render();},onCloudError),
                api.watch(`invites/${api.uid}`,value=>{invites=value||{};render();},onCloudError)
            ];
        }
        await attachPresence();
        message(connected?'已進入大廳。':'正在連線…');
        render();
    }
    function onCloudError(error) { message(reason(error),true); }
    async function open() {
        cover.hidden=false;
        stage.hidden=true;
        message('連線中…');
        if(!api) {
            try { api=await window.createBlockmanBackend(); }
            catch(error) {onCloudError(error);return;}
        }
        if(!started) {
            started=true;
            api.connected(value=>{
                connected=value;
                if(value) {
                    if(profile) attachPresence().then(render).catch(onCloudError);
                    if(!cover.hidden) message(profile?'已連線。':'連線成功，請輸入暱稱。');
                } else {
                    presencePath=''; disconnectWire=null;
                    if(!cover.hidden) message('正在重新連線…');
                }
                render();
            },onCloudError);
        }
        await enterIdentity();
    }
    async function enterIdentity() {
        get('net-account-form').hidden=true;
        profile=api.uid ? await api.read('profiles/'+api.uid) : null;
        get('net-auth').hidden=!!api.uid;
        get('net-auth-choice').hidden=false;
        if(profile) await showRegistered();
        else if(api.uid) {
            message('設定一個同學看得見的暱稱。');
            get('net-signup').hidden=false;
            get('net-name').focus();
        } else {
            stage.hidden=true;
            get('net-signup').hidden=true;
            message('可建立帳號保存好友，或直接用遊客身分遊玩。');
        }
    }
    function openAccount(action) {
        accountAction=action;
        const title=action==='login'?'登入帳號':action==='upgrade'?'將遊客綁定成帳號':'建立帳號';
        get('net-account-title').textContent=title;
        get('net-account-submit').textContent=title;
        get('net-auth').hidden=false;
        get('net-auth-choice').hidden=true;
        get('net-account-form').hidden=false;
        stage.hidden=true;
        const confirmation=action!=='login';
        const field=get('net-password-confirm');
        get('net-password-confirm-label').hidden=!confirmation;
        field.hidden=!confirmation;
        field.required=confirmation;
        get('net-password').autocomplete=confirmation?'new-password':'current-password';
        get('net-password').value='';
        field.value='';
        get('net-email').focus();
    }
    async function submitAccount() {
        const email=get('net-email').value.trim(), password=get('net-password').value;
        if(accountAction!=='login' && password!==get('net-password-confirm').value) throw Error('兩次輸入的密碼不相同。');
        await api[accountAction](email,password);
        get('net-password').value='';
        get('net-password-confirm').value='';
        get('net-email').value='';
        await enterIdentity();
    }
    async function logout() {
        if(hold) return;
        social.forEach(stop=>stop());
        social=[];
        await unlinkPresence();
        profile=null;
        online={};queue={};friends={};requests={};invites={};
        cache.clear();
        pending.clear();
        await api.logout();
        await enterIdentity();
    }

    async function requestFriend(peer) {
        if(peer===api.uid) throw Error('這是你自己的好友代碼。');
        if(friends[peer]) { message('你們已經是好友。'); return; }
        if(requests[peer]) return acceptFriend(peer);
        await api.set(`requests/${peer}/${api.uid}`,true);
        message(`已送出好友邀請給 ${label(peer)}。`);
    }
    async function acceptFriend(peer) {
        await api.patch({
            [`friends/${api.uid}/${peer}`]:true,
            [`friends/${peer}/${api.uid}`]:true,
            [`requests/${api.uid}/${peer}`]:null
        });
        message(`已加 ${label(peer)} 為好友。`);
    }
    function opponent(room) {
        if(!room) return null;
        return room.host===api.uid ? room.seat : room.host;
    }
    function scheduleMatch() {
        if(matchmakingTimer!==null || !hold || hold.type!=='open' || hold.host!==api.uid || hold.seat) return;
        matchmakingTimer=setTimeout(()=>{
            matchmakingTimer=null;
            if(busy) {scheduleMatch();return;}
            const valid=waiting();
            if(valid.length>=2 && valid[1][0]===api.uid) run(async()=>{
                const current=hold;
                const candidate=valid[0];
                try { await joinRoom(candidate[1].room,candidate[0],'open',current); }
                catch(error) { if(!hold || hold!==current) throw error; }
            });
        },230);
    }
    function waiting() {
        return Object.entries(queue).filter(([,entry])=>api.now()-entry.at<fresh)
            .sort((a,b)=>a[1].at-b[1].at || a[0].localeCompare(b[0]));
    }
    function resetWire() {
        for(const stop of wire) stop();
        wire=[];
        clearTimeout(expiryTimer);expiryTimer=null;
        clearTimeout(matchmakingTimer);matchmakingTimer=null;
        readyPending=false;
    }
    async function discard(room,markClosed) {
        if(!room) return;
        const changes={[`rooms/${room.id}/members/${api.uid}`]:null};
        if(room.host===api.uid && room.type==='open') changes['queue/'+api.uid]=null;
        if(room.host===api.uid && room.type==='invite') changes[`invites/${room.to}/${api.uid}`]=null;
        const jobs=[api.patch(changes)];
        if(markClosed && !room.closedBy) jobs.push(api.tx(`rooms/${room.id}/closed`,old=>old===null?api.uid:undefined));
        await Promise.allSettled(jobs);
        if(room.deferred) await Promise.allSettled(room.deferred.map(disconnect=>disconnect.cancel()));
    }
    async function makeRoom(type,to) {
        const id=api.key('rooms'), path='rooms/'+id;
        const ids=Object.keys(pkMaps);
        const map=mapSelect.value==='random'?ids[Math.floor(Math.random()*ids.length)]:mapSelect.value;
        const meta={host:api.uid,kind:type,at:api.stamp(),map};
        if(to) meta.to=to;
        await api.set(path+'/meta',meta);
        const listing=type==='open' ? 'queue/'+api.uid : `invites/${to}/${api.uid}`;
        const cleanup=api.disconnect(listing);
        await cleanup.remove();
        const room={id,host:api.uid,type,to,map,seat:null,members:{},deferred:[cleanup]};
        await api.set(listing,{room:id,at:api.stamp(),map});
        bindRoom(room);
        await changeActivity('queue');
        scheduleMatch();
    }
    async function quickMatch() {
        if(hold) return;
        if(!connected) throw Error('尚未連線。');
        for(const [peer,value] of waiting()) {
            if(peer===api.uid) continue;
            try {await joinRoom(value.room,peer,'open');return;} catch {}
        }
        await makeRoom('open');
        message('已加入配對，正在等待其他玩家。');
    }
    async function invite(peer) {
        if(hold || online[peer]?.activity!=='lobby') return;
        await makeRoom('invite',peer);
        message(`已送出 PK 邀請給 ${label(peer)}。`);
    }
    async function joinRoom(id,peer,type,previous=null) {
        if((hold && hold!==previous) || !connected) throw Error('請先結束目前的配對。');
        const metadata=await api.read(`rooms/${id}/meta`);
        if(!metadata || metadata.host!==peer || !Object.hasOwn(pkMaps,metadata.map)) throw Error('這間房已過期，請重新配對。');
        const seat=await api.tx(`rooms/${id}/seat`,old=>old===null?api.uid:undefined);
        if(!seat.committed) throw Error('這間房已有人加入或已過期。');
        if(previous) {
            resetWire();
            await discard(previous,true);
        }
        const room={id,host:peer,type,to:type==='invite'?api.uid:null,map:metadata.map,seat:api.uid,members:{},deferred:[]};
        bindRoom(room);
        if(type==='invite') await api.set(`invites/${api.uid}/${peer}`,null);
        await changeActivity('queue');
        message(`已和 ${label(peer)} 配對。兩人都準備後就開打。`);
    }
    function bindRoom(room) {
        resetWire();
        hold=room;
        const prefix=`rooms/${room.id}`;
        if(room.seat) watchMembers(room);
        else wire.push(api.watch(prefix+'/seat',seat=>{
            if(hold!==room || !seat || room.seat) return;
            room.seat=seat;
            const listing=room.type==='open'?'queue/'+api.uid:`invites/${room.to}/${api.uid}`;
            api.set(listing,null).catch(onCloudError);
            watchMembers(room);
            message(`${label(seat)} 加入了對戰。`);
            render();
        },onCloudError));
        wire.push(api.watch(prefix+'/closed',by=>{
            if(hold!==room || !by) return;
            room.closedBy=by;
            if(room.playing && window.BlockmanBattle.active) {
                if(by!==api.uid) window.BlockmanBattle.abandoned('對手已離開對局。');
                return;
            }
            if(by!==api.uid) run(()=>cancel(false,'對手取消了配對。'));
        },onCloudError));
        expiryTimer=setTimeout(()=>{if(hold===room&&!room.playing) run(()=>cancel(true,'配對時間已到。'));},maxWait);
        render();
    }
    function watchMembers(room) {
        wire.push(api.watch(`rooms/${room.id}/members`,value=>{
            if(hold!==room) return;
            room.members=value||{};
            const other=opponent(room);
            if(room.members[api.uid]?.ready && room.members[other]?.ready && !room.playing) {
                room.playing=true;
                clearTimeout(expiryTimer);
                changeActivity('playing').catch(onCloudError);
                cover.hidden=true;
                window.BlockmanBattle.start(api,room,profile.name,label(other),returnFromBattle);
            }
            render();
        },onCloudError));
    }
    async function ready() {
        const room=hold;
        if(!room || !opponent(room) || !connected) return;
        unlockAudio();
      readyPending=true;render();
        const path=`rooms/${room.id}/members/${api.uid}`;
        try {
            const unlink=api.disconnect(path);
            await unlink.remove();
            room.deferred.push(unlink);
            await api.set(path,{ready:true});
        } finally {readyPending=false;}
    }
    async function cancel(close,notice) {
        const room=hold;
        hold=null;
        resetWire();
        await discard(room,close);
        await changeActivity('lobby');
        message(notice);
    }
    async function returnFromBattle(notice) {
        cover.hidden=false;
        selectTab('players');
        await cancel(true,notice || '已回到連線大廳。');
        render();
    }

    get('net-open').addEventListener('click',()=>run(open));
    get('net-guest').addEventListener('click',()=>run(async()=>{await api.guest();await enterIdentity();}));
    get('net-register').addEventListener('click',()=>openAccount('register'));
    get('net-login').addEventListener('click',()=>openAccount('login'));
    get('net-upgrade').addEventListener('click',()=>openAccount('upgrade'));
    get('net-signup-back').addEventListener('click',()=>run(logout));
    get('net-logout').addEventListener('click',()=>run(logout));
    get('net-auth-back').addEventListener('click',()=>run(enterIdentity));
    get('net-account-form').addEventListener('submit',event=>{
        event.preventDefault();
        run(submitAccount);
    });
    get('net-home').addEventListener('click',()=>run(async()=>{
        cover.hidden=true;
        if(hold) await cancel(true,'已離開大廳。');
        unlinkPresence();
        social.forEach(stop=>stop());
        social=[];
    }));
    for(const button of get('net-tabs').querySelectorAll('button')) button.addEventListener('click',()=>selectTab(button.dataset.netTab));
    get('net-match').addEventListener('click',()=>run(quickMatch));
    get('net-ready').addEventListener('click',()=>run(ready));
    get('net-cancel').addEventListener('click',()=>run(()=>cancel(true,'已取消配對。')));
    get('net-signup').addEventListener('submit',event=>{
        event.preventDefault();
        run(async()=>{
            const name=get('net-name').value.trim().replace(/[\u0000-\u001F\u007F]/g,'').slice(0,18);
            if(!name) throw Error('請輸入有效的暱稱。');
            await ensureName(name);
        });
    });
    get('net-add').addEventListener('submit',event=>{
        event.preventDefault();
        run(async()=>{
            const code=get('net-friend-code').value.trim().toUpperCase();
            if(!/^[A-Z2-9]{8}$/.test(code)) throw Error('請輸入 8 碼好友代碼。');
            const peer=await api.read('codes/'+code);
            if(!peer) throw Error('找不到這個好友代碼。');
            const other=await api.read('profiles/'+peer);
            if(!other) throw Error('找不到這位玩家。');
            cache.set(peer,other);
            await requestFriend(peer);
            get('net-friend-code').value='';
        });
    });
    get('net-copy').addEventListener('click',()=>run(async()=>{
        try {await navigator.clipboard.writeText(profile.code);message(`已複製好友代碼 ${profile.code}。`);}
        catch {message(`你的好友代碼是 ${profile.code}。`);}
    }));
})();
