from pathlib import Path
p=Path('aseenat_app.html')
s=p.read_text(encoding='utf-8')
s=s.replace("  if(S.screen==='arcade') return renderArcade();", "  if(S.screen==='arcade') return renderArcade();\n  if(S.screen==='multiplayer') return renderMultiplayer();")
s=s.replace('<button class="btn pink small" id="shopBtn" style="margin-bottom:4px;">🛍️ ${t.shop}</button>', '<button class="btn pink small" id="shopBtn" style="margin-bottom:4px;">🛍️ ${t.shop}</button>\n        <button class="btn blue" id="multiBtn" style="margin-bottom:12px;">🌐 ${progress.lang===\'ar\'?\'العب مع الأصدقاء أونلاين\':\'Play Online with Friends\'}</button>')
s=s.replace("  $('#shopBtn').onclick = ()=>{ S.screen='shop'; render(); };", "  $('#shopBtn').onclick = ()=>{ S.screen='shop'; render(); };\n  $('#multiBtn').onclick = ()=>{ S.screen='multiplayer'; render(); };")
insert=r'''
/* ================= ASINAT ONLINE ISLAND ================= */
let onlineRoom=null, onlineToken=null, onlinePoll=null, onlineBusy=false;
async function mpRequest(path, body){
  const r=await fetch('/api/rooms'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  const j=await r.json(); if(!r.ok) throw new Error(j.error||'تعذر الاتصال'); return j;
}
function stopOnlinePoll(){ if(onlinePoll){clearInterval(onlinePoll);onlinePoll=null;} }
async function renderMultiplayer(){
  stopOnlinePoll(); onlineRoom=null; onlineToken=null;
  const ar=progress.lang==='ar';
  app.innerHTML=`<div class="screen"><div class="topbar"><button class="icon-btn" id="mpBack">${ar?'➡️':'⬅️'}</button><div class="pill">🌐 ASINAT ONLINE</div><div class="pill">👥 2–8</div></div>
  <div class="top-col"><div class="parent-card" style="text-align:center"><div style="font-size:54px">🏝️⭐</div><h2>${ar?'جزيرة أسينات الجماعية':'Asinat Friends Island'}</h2><p>${ar?'أنشئي غرفة وشاركي الرمز مع أصدقائك. اجمعوا النجوم وتنافسوا بلطف!':'Create a room and share its code. Collect stars and have friendly fun!'}</p>
  <input id="mpName" maxlength="18" placeholder="${ar?'اسم اللاعب':'Player name'}" value="${(progress.childName||'أسينات').replace(/[&<>"']/g,'')}" style="width:100%;padding:14px;border-radius:14px;border:0;margin:8px 0;text-align:center;font-size:18px">
  <button class="btn pink" id="mpCreate">✨ ${ar?'إنشاء غرفة جديدة':'Create room'}</button><div style="margin:12px">${ar?'— أو أدخلي رمز صديقك —':'— or enter a friend code —'}</div>
  <input id="mpCode" maxlength="6" placeholder="ABC123" style="width:100%;padding:14px;border-radius:14px;border:0;text-align:center;text-transform:uppercase;font-size:22px;letter-spacing:5px">
  <button class="btn blue" id="mpJoin" style="margin-top:10px">🚪 ${ar?'انضمام إلى الغرفة':'Join room'}</button><p style="font-size:12px;opacity:.8;margin-top:14px">${ar?'اللعب يتطلب اتصال إنترنت وخادمًا منشورًا. استخدمي أسماء مستعارة فقط.':'Internet and a hosted game server are required. Use nicknames only.'}</p></div></div></div>`;
  $('#mpBack').onclick=()=>{S.screen='arcade';render();};
  async function enter(kind){if(onlineBusy)return;onlineBusy=true;try{const name=$('#mpName').value.trim()|| (ar?'لاعب':'Player');const data=kind==='create'?await mpRequest('/create',{name}):await mpRequest('/join',{name,code:$('#mpCode').value.trim().toUpperCase()});onlineRoom=data.code;onlineToken=data.token;drawOnlineArena(data);onlinePoll=setInterval(refreshOnline,1200);}catch(e){toast(e.message);}finally{onlineBusy=false;}}
  $('#mpCreate').onclick=()=>enter('create'); $('#mpJoin').onclick=()=>enter('join');
}
function drawOnlineArena(data){
 const ar=progress.lang==='ar';
 app.innerHTML=`<div class="screen"><div class="topbar"><button class="icon-btn" id="mpExit">✖️</button><div class="pill">🏝️ ${ar?'غرفة':'Room'} ${data.code}</div><button class="icon-btn" id="mpCopy">📋</button></div>
 <div class="parent-card" style="text-align:center"><div style="font-size:12px">${ar?'أرسلي الرمز لأصدقائك':'Share this code with friends'}</div><div style="font-size:32px;font-weight:1000;letter-spacing:6px">${data.code}</div><div id="mpPlayers" style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin:14px 0"></div>
 <div style="background:linear-gradient(135deg,#63c9ec,#6bd6a5);border-radius:20px;padding:18px;color:#17334a"><div style="font-size:42px">🌴 🏝️ 🌳</div><h3>${ar?'ساحة جمع النجوم':'Star island arena'}</h3><div id="mpScore" style="font-size:18px;font-weight:900"></div><div style="font-size:44px;margin:10px">⭐</div><button class="btn pink" id="mpCollect">⭐ ${ar?'اجمع نجمة':'Collect a star'}</button></div>
 <p style="font-size:12px;text-align:center">${ar?'كل لاعب يجمع النجوم ليرتفع ترتيبه.':'Collect stars to climb the leaderboard.'}</p></div></div>`;
 $('#mpExit').onclick=async()=>{stopOnlinePoll();try{await mpRequest('/leave',{code:onlineRoom,token:onlineToken});}catch{} onlineRoom=null;renderMultiplayer();};
 $('#mpCopy').onclick=()=>{navigator.clipboard?.writeText(data.code);toast(ar?'تم نسخ الرمز':'Code copied');};
 $('#mpCollect').onclick=async()=>{try{await mpRequest('/collect',{code:onlineRoom,token:onlineToken});await refreshOnline();}catch(e){toast(e.message);}};
 refreshOnline();
}
async function refreshOnline(){if(!onlineRoom||!onlineToken)return;try{const d=await mpRequest('/state?code='+encodeURIComponent(onlineRoom)+'&token='+encodeURIComponent(onlineToken));const el=$('#mpPlayers');if(!el)return;el.innerHTML=d.players.map((x,i)=>`<div style="background:rgba(255,255,255,.13);padding:9px;border-radius:12px">${i===0?'👑':'🧒'} ${x.name}<br><b>⭐ ${x.score}</b></div>`).join('');$('#mpScore').textContent=(progress.lang==='ar'?'نقاطك: ':'Your stars: ')+(d.me?.score||0)+' · '+(progress.lang==='ar'?'اللاعبون: ':'Players: ')+d.players.length;}catch(e){toast(e.message);stopOnlinePoll();}}

'''
s=s.replace('/* ---------- Init ---------- */',insert+'\n/* ---------- Init ---------- */')
p.write_text(s,encoding='utf-8')

p=Path('server.js'); s=p.read_text(encoding='utf-8')
s=s.replace("const hits = new Map();", "const rooms = new Map();\nconst hits = new Map();")
needle="  if (url === '/api/health') return send(res, 200, { ok: true });"
block=r'''
  if (url.startsWith('/api/rooms/')) {
    const route=url.split('?')[0].slice('/api/rooms'.length);
    const query=new URL(req.url,'http://localhost').searchParams;
    const readBody=cb=>{let raw='';req.on('data',c=>{raw+=c;if(raw.length>4096)req.destroy();});req.on('end',()=>{try{cb(JSON.parse(raw||'{}'));}catch{send(res,400,{error:'bad json'});}});};
    const cleanName=x=>String(x||'Player').replace(/[<>\"'&]/g,'').trim().slice(0,18)||'Player';
    const roomCode=()=>crypto.randomBytes(3).toString('hex').toUpperCase();
    if(req.method==='POST' && route==='/create') return readBody(b=>{let code;do{code=roomCode()}while(rooms.has(code));const token=crypto.randomBytes(18).toString('hex');const room={code,players:[{token,name:cleanName(b.name),score:0}],created:Date.now()};rooms.set(code,room);send(res,200,{code,token,players:room.players.map(({name,score})=>({name,score}))});});
    if(req.method==='POST' && route==='/join') return readBody(b=>{const code=String(b.code||'').toUpperCase();const room=rooms.get(code);if(!room)return send(res,404,{error:'الغرفة غير موجودة'});if(room.players.length>=8)return send(res,409,{error:'الغرفة ممتلئة'});const token=crypto.randomBytes(18).toString('hex');room.players.push({token,name:cleanName(b.name),score:0});send(res,200,{code,token,players:room.players.map(({name,score})=>({name,score}))});});
    if(route==='/state' && req.method==='GET'){const room=rooms.get(String(query.get('code')||'').toUpperCase());if(!room)return send(res,404,{error:'انتهت الغرفة'});const me=room.players.find(p=>p.token===query.get('token'));if(!me)return send(res,403,{error:'انتهت جلسة اللاعب'});return send(res,200,{players:room.players.map(({name,score})=>({name,score})),me:{name:me.name,score:me.score}});}
    if(req.method==='POST' && (route==='/collect'||route==='/leave')) return readBody(b=>{const room=rooms.get(String(b.code||'').toUpperCase());if(!room)return send(res,404,{error:'انتهت الغرفة'});const i=room.players.findIndex(p=>p.token===b.token);if(i<0)return send(res,403,{error:'جلسة غير صالحة'});if(route==='/collect')room.players[i].score=Math.min(9999,room.players[i].score+1);else room.players.splice(i,1);if(!room.players.length)rooms.delete(room.code);return send(res,200,{ok:true});});
  }
'''
s=s.replace(needle,block+'\n'+needle)
s=s.replace("  if (url === '/api/health') return send(res, 200, { ok: true });", "  if (url === '/api/health') return send(res, 200, { ok: true, multiplayer: true });")
p.write_text(s,encoding='utf-8')
