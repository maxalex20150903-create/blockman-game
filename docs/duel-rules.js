'use strict';
(() => {
    const WIN_TARGET=5;
    const opposite={h:'g',g:'h'};
    const slots=['m0','m1','m2'];
    const reserves=['s0','s1','s2'];
    const limit=(value,lo,hi)=>Math.max(lo,Math.min(hi,value));
    function spawn(side,round,mapSpawn) {
        const {x,y,z,a}=mapSpawn(side,round);
        return {x,y,z,a,p:0,w:0,hp:100,ack:0,act:0,hit:0,flash:0,m0:0,m1:0,m2:0,s0:0,s1:0,s2:0,
            gadget:1,shield:0,stun:0,loadEnd:0,loadSlot:-1};
    }
    function create(now,options) {
        const board={world:{phase:'draft',r:1,hs:0,gs:0,until:now+options.prep,safeUntil:0,winner:'-',
            h:spawn('h',1,options.spawn),g:spawn('g',1,options.spawn)},
            kits:{h:options.defaultKit,g:options.defaultKit},tracking:{},options};
        board.world.h.k=board.kits.h;
        board.world.g.k=board.kits.g;
        return board;
    }
    function choose(board,side,kit,now) {
        if(!kit || board.world.phase!=='draft' || now>board.world.until+150) return;
        board.kits[side]=kit;
    }
    function resetRound(board,now) {
        const w=board.world;
        w.phase='ready';
        w.until=now+2600;
        w.safeUntil=0;
        w.winner='-';
        for(const side of ['h','g']) {
            const actor=spawn(side,w.r,board.options.spawn);
            const kit=board.kits[side];
            const guns=board.options.weapons(kit);
            actor.k=kit;
            for(let i=0;i<3;i++) {
                actor[slots[i]]=guns[i].magSize;
                actor[reserves[i]]=guns[i].magSize*4;
            }
            w[side]=actor;
            board.tracking[side]={last:now,fireAt:now,budget:2.2,guns};
        }
    }
    function endRound(board,winner,now) {
        const w=board.world;
        if(w.phase!=='fight') return;
        if(winner==='h') w.hs++;
        if(winner==='g') w.gs++;
        w.phase='round';
        w.winner=winner;
        w.until=now+2150;
        w.safeUntil=0;
    }
    function finishReload(actor,gun,now) {
        if(actor.loadSlot<0 || actor.loadEnd>now) return;
        const i=actor.loadSlot;
        const count=Math.min(gun[i].magSize-actor[slots[i]],actor[reserves[i]]);
        actor[slots[i]]+=count;
        actor[reserves[i]]-=count;
        actor.loadSlot=-1;
        actor.loadEnd=0;
    }
    function advance(board,now) {
        const w=board.world;
        if(w.phase==='fight') {
            for(const side of ['h','g']) finishReload(w[side],board.tracking[side].guns,now);
        }
        if(now<w.until) return w;
        if(w.phase==='draft') resetRound(board,now);
        else if(w.phase==='ready') {
            w.phase='fight';
            w.until=now+board.options.round;
            w.safeUntil=now+board.options.grace;
            for(const side of ['h','g']) board.tracking[side].last=now;
        } else if(w.phase==='fight') {
            endRound(board,w.h.hp===w.g.hp?'draw':w.h.hp>w.g.hp?'h':'g',now);
        } else if(w.phase==='round') {
            if(w.hs===WIN_TARGET || w.gs===WIN_TARGET || w.r>=150) {
                w.phase='finished';
                w.until=now;
                w.winner=w.hs===w.gs?'draw':w.hs>w.gs?'h':'g';
            } else {
                w.r++;
                resetRound(board,now);
            }
        }
        return w;
    }
    function frame(board,side,input,now,move) {
        const w=board.world, actor=w[side];
        if(!input || input.r!==w.r || input.n<=actor.ack || !Number.isFinite(input.x+input.y+input.z+input.a+input.p)) return;
        actor.ack=input.n;
        if(w.phase!=='fight') return;
        actor.a=limit(input.a,-6.4,6.4);
        actor.p=limit(input.p,-1.3,1.3);
        actor.w=limit(Math.round(input.w),0,3);
        if(actor.loadSlot>=0 && actor.loadSlot!==actor.w) {
            actor.loadEnd=0;actor.loadSlot=-1;
        }
        const track=board.tracking[side];
        const gap=Math.min(.25,Math.max(0,(now-track.last)/1000));
        track.last=now;
        if(actor.stun>now) {
            track.budget=0;
            return;
        }
        track.budget=Math.min(6.4,track.budget+gap*29);
        const dx=input.x-actor.x,dz=input.z-actor.z;
        const length=Math.hypot(dx,dz);
        const scale=Math.min(1,track.budget/Math.max(length,.001));
        const actual=move(actor,dx*scale,dz*scale,limit(input.y,2.5,9.19));
        track.budget=Math.max(0,track.budget-actual);
    }
    function action(board,side,event,now,geometry) {
        const w=board.world, actor=w[side], enemy=w[opposite[side]];
        if(!event || event.r!==w.r || event.n<=actor.act || w.phase!=='fight') return;
        actor.act=event.n;
        if(actor.stun>now) return;
        const track=board.tracking[side];
        if(event.kind==='gadget') {
            if(now<w.safeUntil || !actor.gadget) return;
            if(actor.k.d==='aid') {
                if(actor.hp>=100) return;
                actor.hp=Math.min(100,actor.hp+45);
            } else if(actor.k.d==='guard') actor.shield=now+6000;
            else {
                if(Math.hypot(actor.x-enemy.x,actor.z-enemy.z)>13 || !geometry.visible(actor,enemy)) return;
                enemy.stun=now+2000;
            }
            actor.gadget=0;
            return;
        }
        const gun=track.guns[event.w];
        if(!gun) return;
        finishReload(actor,track.guns,now);
        if(event.kind==='reload') {
            if(actor.loadSlot>=0 || actor[slots[event.w]]>=gun.magSize || !actor[reserves[event.w]]) return;
            actor.loadSlot=event.w;
            actor.loadEnd=now+Math.round(gun.reloadTime*1000);
            return;
        }
        if(event.kind!=='fire' || now<w.safeUntil || now<track.fireAt || actor.loadSlot>=0 ||
            !actor[slots[event.w]] || !Number.isFinite(event.a+event.p)) return;
        actor.w=event.w;
        actor[slots[event.w]]--;
        track.fireAt=now+gun.cooldown*780;
        actor.flash=event.n;
        const raw=geometry.cast(actor,enemy,gun,event);
        const damage=enemy.shield>now && raw>0 ? Math.max(1,Math.round(raw*.35)) : raw;
        actor.hit=Math.min(enemy.hp,damage);
        enemy.hp=Math.max(0,enemy.hp-damage);
        if(!enemy.hp) endRound(board,side,now);
    }
    globalThis.BlockmanDuelRules={create,choose,advance,frame,action};
})();
