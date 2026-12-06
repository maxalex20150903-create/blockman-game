'use strict';
window.createBlockmanBackend = async function () {
    const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    const emulator = local && new URL(location.href).searchParams.get('emulator') === '1';
    let config = window.BLOCKMAN_FIREBASE_CONFIG;
    if (emulator) {
        config = {
            apiKey: 'demo-blockman-key', authDomain: 'demo-blockman.firebaseapp.com',
            projectId: 'demo-blockman', databaseURL: 'http://127.0.0.1:9000?ns=demo-blockman-default-rtdb'
        };
    } else if (!config && !['file:', 'data:'].includes(location.protocol)) {
        try {
            const reply = await fetch('/__/firebase/init.json', {cache:'no-store'});
            if (reply.ok) config = await reply.json();
        } catch {}
    }
    if (!config?.apiKey || !config?.projectId || !config?.databaseURL) {
        const error = new Error('請先設定 Firebase 網頁專案及 Realtime Database 網址。');
        error.code = 'blockman/not-configured';
        throw error;
    }

    const {appSDK,authSDK,rtdb}=await import('./firebase-sdk.js');
    const app = appSDK.initializeApp(config);
    const auth = authSDK.getAuth(app);
    const db = rtdb.getDatabase(app);
    if (emulator) {
        authSDK.connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
        rtdb.connectDatabaseEmulator(db,'127.0.0.1',9000);
    }
    await auth.authStateReady();
    const prefix = 'blockmanV1';
    const address = path => rtdb.ref(db,path ? prefix+'/'+path : prefix);
    let offset = 0;
    rtdb.onValue(rtdb.ref(db,'.info/serverTimeOffset'),snapshot=>{offset=snapshot.val() || 0;});
    return {
        get uid(){return auth.currentUser?.uid || null;},
        get guestUser(){return auth.currentUser?.isAnonymous === true;},
        guest:()=>authSDK.signInAnonymously(auth),
        register:(email,password)=>authSDK.createUserWithEmailAndPassword(auth,email,password),
        login:(email,password)=>authSDK.signInWithEmailAndPassword(auth,email,password),
        upgrade:(email,password)=>authSDK.linkWithCredential(auth.currentUser,authSDK.EmailAuthProvider.credential(email,password)),
        logout:()=>authSDK.signOut(auth),
        now:()=>Date.now()+offset,
        stamp:()=>rtdb.serverTimestamp(),
        key:path=>rtdb.push(address(path)).key,
        read:path=>rtdb.get(address(path)).then(snapshot=>snapshot.val()),
        watch:(path,callback,onError)=>rtdb.onValue(address(path),snapshot=>callback(snapshot.val()),onError),
        set:(path,value)=>rtdb.set(address(path),value),
        patch:values=>rtdb.update(address(''),values),
        tx:(path,action)=>rtdb.runTransaction(address(path),action,{applyLocally:false}),
        disconnect:path=>rtdb.onDisconnect(address(path)),
        connected:(callback,onError)=>rtdb.onValue(rtdb.ref(db,'.info/connected'),snapshot=>callback(snapshot.val()===true),onError)
    };
};
