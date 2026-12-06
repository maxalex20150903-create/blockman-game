'use strict';
(() => {
    let promptEvent=null;
    const open=document.getElementById('install-open');
    const panel=document.getElementById('install-panel');
    const installed=()=>matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if(installed()) open.textContent='已安裝 App';
    window.addEventListener('beforeinstallprompt',event=>{
        event.preventDefault();
        promptEvent=event;
    });
    window.addEventListener('appinstalled',()=>{
        open.textContent='已安裝 App';
        panel.hidden=true;
    });
    open.addEventListener('click',async()=>{
        if(promptEvent) {
            const event=promptEvent;
            promptEvent=null;
            await event.prompt();
            return;
        }
        const apple=/iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform==='MacIntel' && navigator.maxTouchPoints>1;
        const copy=installed() ? '目前已從主畫面開啟遊戲。'
            : apple ? '在 Safari 開啟遊戲網址，點「分享」→「加入主畫面」→「加入」。'
            : '在 Chrome 或 Edge 打開遊戲網址，在瀏覽器選單選「安裝應用程式」或「加到主畫面」。';
        document.getElementById('install-help').textContent=copy;
        panel.hidden=false;
    });
    document.getElementById('install-close').addEventListener('click',()=>{panel.hidden=true;});
    if('serviceWorker' in navigator && ['https:','http:'].includes(location.protocol)) {
        navigator.serviceWorker.register('./sw.js').catch(()=>{});
    }
})();
