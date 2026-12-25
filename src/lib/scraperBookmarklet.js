// The Game Scraper's bookmarklets: javascript: URLs run on duels.ink that wrap WebSocket
// message handlers and hand each spectator_update's game to this site at `origin`.

// Works for any game: armed on a non-spectate duels.ink page, it reads the uuid from the spectate
// URL. `newTab` opens the scraper in a new tab and posts every update to it (a lorcana_ready /
// lorcana_game_data handshake); without it the page itself navigates to the scraper (for mobile).
export function makeGenericBookmarkletCode(origin, newTab = true) {
  const sendData = newTab
    ? `if(!window.__lorcanaTab||window.__lorcanaTab.closed){ window.__lorcanaTab=window.open('${origin}/game-scraper?uuid='+uuid,'_blank'); window.addEventListener('message',function onReady(e){ if(e.source===window.__lorcanaTab&&e.data&&e.data.type==='lorcana_ready'){ window.removeEventListener('message',onReady); window.__lorcanaTab.postMessage({type:'lorcana_game_data',game:d.game},'${origin}'); } }); } else { window.__lorcanaTab.postMessage({type:'lorcana_game_data',game:d.game},'${origin}'); }`
    : `window.__lorcanaGameData=d.game; window.location.href='${origin}/game-scraper?uuid='+uuid;`
  return `javascript:(function(){ if(window.__lorcanaActive){ console.log('[Lorcana] Already active'); return; } window.__lorcanaActive=true; var origDesc=Object.getOwnPropertyDescriptor(WebSocket.prototype,'onmessage'); var origAEL=WebSocket.prototype.addEventListener; function intercept(ev){ try{ var d=JSON.parse(ev.data); if(d.type==='spectator_update'&&d.game){ var match=window.location.href.match(/spectate\\/([a-f0-9-]+)/i); var uuid=match?match[1]:'unknown'; ${sendData} } }catch(e){} } Object.defineProperty(WebSocket.prototype,'onmessage',{ set:function(h){ var self=this; origDesc.set.call(this,function(ev){ intercept.call(self,ev); if(h) h.call(self,ev); }); }, get:function(){ return origDesc.get.call(this); } }); WebSocket.prototype.addEventListener=function(type,listener){ if(type==='message'){ var self=this; return origAEL.call(this,type,function(ev){ intercept.call(self,ev); listener.call(self,ev); }); } return origAEL.call(this,type,listener); }; console.log('[Lorcana] Ready! Now navigate to a spectate page and the tool will open automatically.'); })();`
}

// For one game: run on its spectate page, it opens the scraper with the next update's game in
// the URL's `data` param.
export function makeBookmarkletCode(uuid, origin) {
  return `javascript:(function(){ var done=false; var origDesc=Object.getOwnPropertyDescriptor(WebSocket.prototype,'onmessage'); Object.defineProperty(WebSocket.prototype,'onmessage',{set:function(h){ var self=this; var wrapped=function(ev){ if(!done){ try{ var d=JSON.parse(ev.data); if(d.type==='spectator_update'&&d.game){ done=true; window.open('${origin}/game-scraper?uuid=${uuid}&data='+encodeURIComponent(JSON.stringify(d.game)),'_blank'); return; } }catch(e){} } if(h) h.call(self,ev); }; if(origDesc&&origDesc.set){ origDesc.set.call(this,wrapped); } else { this.addEventListener('message',wrapped); } }, get:function(){ return origDesc&&origDesc.get ? origDesc.get.call(this) : this._onmessage; }}); alert('Waiting for next game update...'); })();`
}
