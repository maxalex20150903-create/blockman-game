'use strict';
const cacheName='blockman-netplay-11-support';
const files=[
    './','./index.html','./online.css','./mobile.css?v=9','./command.css?v=10','./command-hero.webp','./mobile.js?v=10','./game.js?v=11','./duel-rules.js?v=6','./battle.js?v=9','./lobby.js','./pwa.js','./firebase-client.js','./firebase-config.js',
    './firebase-sdk.js','./manifest.webmanifest','./icon-192.png','./icon-512.png','./icon-maskable.png'
];
self.addEventListener('install',event=>{
    event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(files)));
});
self.addEventListener('activate',event=>{
    event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('blockman-netplay-')&&key!==cacheName).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
    if(event.request.method!=='GET') return;
    const url=new URL(event.request.url);
    const own=new URL(self.registration.scope);
    if(url.origin!==own.origin || !url.pathname.startsWith(own.pathname) || url.pathname.startsWith('/__/firebase/')) return;
    if(event.request.mode==='navigate' || url.pathname.endsWith('/firebase-config.js')) {
        const cached=event.request.mode==='navigate'?'./index.html':'./firebase-config.js';
        event.respondWith(fetch(event.request).catch(()=>caches.match(cached)));
        return;
    }
    event.respondWith(caches.match(event.request).then(reply=>reply||fetch(event.request)));
});
