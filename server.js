// ASINAT sync server V10 — zero dependencies (Node 18+)
// Run:  node server.js     (PORT and DATA_DIR env vars optional)
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const PORT = Number(process.env.PORT || 3000);
const MATCH_DURATION_MS = Math.max(60000, Math.min(1800000, Number(process.env.MATCH_DURATION_MS) || 300000));
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(DATA, { recursive: true });

const KEY_RE = /^[a-zA-Z0-9]{16,64}$/;
const hash = k => crypto.createHash('sha256').update(k).digest('hex');
const fileFor = k => path.join(DATA, hash(k) + '.json');

// Multiplayer clients send frequent movement updates; allow up to 6000 requests/minute/IP.
const rooms = new Map();
const hits = new Map();
// Persist multiplayer rooms across server restarts (tokens remain local to the server).
const ROOM_DATA = path.join(DATA, 'rooms');
fs.mkdirSync(ROOM_DATA, { recursive: true });
const roomFile = code => path.join(ROOM_DATA, String(code).replace(/[^A-Z0-9]/gi, '') + '.json');
function saveRoom(room) {
  // V7: unique temporary file + fsync + atomic rename avoids collisions and
  // makes a completed snapshot durable before the room is acknowledged.
  let temp;
  try {
    const snapshot = { ...room, clients: undefined, schemaVersion: 8 };
    const target = roomFile(room.code);
    temp = target + '.' + process.pid + '.' + crypto.randomBytes(5).toString('hex') + '.tmp';
    const fd = fs.openSync(temp, 'wx', 0o600);
    try {
      fs.writeFileSync(fd, JSON.stringify(snapshot));
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    fs.renameSync(temp, target);
  } catch (e) {
    if (temp) { try { fs.unlinkSync(temp); } catch {} }
    console.error('Room save failed:', e.message);
  }
}
function deleteRoomFile(code) { try { fs.unlinkSync(roomFile(code)); } catch {} }
try {
  for (const name of fs.readdirSync(ROOM_DATA)) {
    if (!/^[A-Z0-9]{6}\.json$/i.test(name)) continue;
    try {
      const room = JSON.parse(fs.readFileSync(path.join(ROOM_DATA, name), 'utf8'));
      if (!room || !/^[A-Z0-9]{6}$/i.test(room.code) || !Array.isArray(room.players) || room.players.length > 8) continue;
      if (Date.now() - Number(room.created || 0) > 2 * 60 * 60 * 1000) { deleteRoomFile(room.code); continue; }
      room.clients = new Set();
      if (room.status === 'active' && Date.now() >= Number(room.endsAt || 0)) finishRoom(room);
      rooms.set(room.code, room);
    } catch (e) { console.error('Skipping invalid room file:', name); }
  }
} catch (e) { console.error('Room restore failed:', e.message); }

function roomSnapshot(room, me) {
  finishRoom(room);
  return {status:room.status,winner:room.winner,remainingMs:Math.max(0,room.endsAt-Date.now()),players:room.players.map(({name,score,x,y,kit,pid,team})=>({name,score,x,y,kit,pid,team})),me:{name:me.name,score:me.score,x:me.x,y:me.y,team:me.team},vehicle:room.vehicle,teamScores:{blue:room.players.filter(p=>p.team==='blue').reduce((n,p)=>n+p.score,0),red:room.players.filter(p=>p.team==='red').reduce((n,p)=>n+p.score,0)}};
}
function broadcast(room) {
  if (!room.clients) return;
  for (const client of room.clients) {
    const me = room.players.find(p => p.token === client.token);
    if (!me) { client.res.end(); room.clients.delete(client); continue; }
    try { client.res.write('event: state\ndata: ' + JSON.stringify(roomSnapshot(room, me)) + '\n\n'); } catch {}
  }
}
setInterval(() => hits.clear(), 60000).unref();
setInterval(() => { const now=Date.now(); for (const [code,room] of rooms) { finishRoom(room); if (room.status==='finished' && now-room.endsAt>120000 && (!room.clients || room.clients.size===0)) { rooms.delete(code); deleteRoomFile(code); } } }, 30000).unref();
const limited = ip => { const n = (hits.get(ip) || 0) + 1; hits.set(ip, n); return n > 6000; };

function finishRoom(room) {
  if (room.status !== 'active' || Date.now() < room.endsAt) return;
  const blue=room.players.filter(p=>p.team==='blue').reduce((n,p)=>n+p.score,0);
  const red=room.players.filter(p=>p.team==='red').reduce((n,p)=>n+p.score,0);
  room.status='finished'; room.winner=blue===red?'draw':(blue>red?'blue':'red'); room.finishedAt=room.endsAt;
  saveRoom(room); broadcast(room);
}
function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, X-Family-Key',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS'
  });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

const num = (v, max) => Math.max(0, Math.min(max, Number(v) || 0));
const strArr = v => (Array.isArray(v) ? v : []).map(x => String(x).slice(0, 40)).slice(0, 200);
function sanitizeSg(x) {
  x = x || {};
  const best = {};
  Object.entries(x.best || {}).slice(0, 50).forEach(([k, v]) => { best[String(k).slice(0, 4)] = num(v, 3); });
  const inv = {};
  ['heart', 'magnet', 'slow', 'shield'].forEach(k => { inv[k] = num((x.inv || {})[k], 99); });
  return { best, inv, skins: strArr(x.skins), skin: String(x.skin || 'basket').slice(0, 20) };
}
function sanitize(b) {
  const completed = {};
  Object.entries(b.completed || {}).slice(0, 500).forEach(([k, v]) => { completed[String(k).slice(0, 40)] = num(v, 3); });
  return {
    stars: num(b.stars, 100000), coins: num(b.coins, 10000000),
    lang: b.lang === 'en' ? 'en' : 'ar', soundOn: !!b.soundOn,
    childName: String(b.childName || '').slice(0, 30),
    completed, badges: strArr(b.badges), claimedMilestones: (b.claimedMilestones || []).map(Number).filter(Number.isFinite).slice(0, 50),
    companions: strArr(b.companions), activeCompanion: String(b.activeCompanion || 'aseenat').slice(0, 40),
    gamesPlayed: num(b.gamesPlayed, 10000000), totalMinutes: num(b.totalMinutes, 10000000),
    sg: sanitizeSg(b.sg), updatedAt: num(b.updatedAt, 4102444800000), serverTime: Date.now()
  };
}

const server = http.createServer((req, res) => {
  const ip = req.socket.remoteAddress;
  if (req.method === 'OPTIONS') return send(res, 204, '');
  if (limited(ip)) return send(res, 429, { error: 'slow down' });
  const url = req.url.split('?')[0];


  if (url.startsWith('/api/rooms/')) {
    const route=url.split('?')[0].slice('/api/rooms'.length);
    const query=new URL(req.url,'http://localhost').searchParams;
    const readBody=cb=>{let raw='';req.on('data',c=>{raw+=c;if(raw.length>4096)req.destroy();});req.on('end',()=>{try{cb(JSON.parse(raw||'{}'));}catch{send(res,400,{error:'bad json'});}});};
    const cleanName=x=>String(x||'Player').replace(/[<>\"'&]/g,'').trim().slice(0,18)||'Player';
    const roomCode=()=>crypto.randomBytes(3).toString('hex').toUpperCase();
    if(req.method==='POST' && route==='/create') return readBody(b=>{let code;do{code=roomCode()}while(rooms.has(code));const token=crypto.randomBytes(18).toString('hex');const first={token,pid:crypto.randomBytes(6).toString('hex'),name:cleanName(b.name),score:0,team:'blue',x:450+Math.random()*55,y:260+Math.random()*45,kit:String(b.kit||'scout').slice(0,16)};const startedAt=Date.now();const room={code,players:[first],vehicle:{x:507,y:345},created:startedAt,startedAt,endsAt:startedAt+MATCH_DURATION_MS,status:'active',winner:null,clients:new Set()};rooms.set(code,room);saveRoom(room);send(res,200,{code,token,pid:first.pid,team:first.team,players:room.players.map(({name,score,team})=>({name,score,team}))});broadcast(room);});
    if(req.method==='POST' && route==='/join') return readBody(b=>{const code=String(b.code||'').toUpperCase();const room=rooms.get(code);if(!room)return send(res,404,{error:'الغرفة غير موجودة'});if(room.players.length>=8)return send(res,409,{error:'الغرفة ممتلئة'});const token=crypto.randomBytes(18).toString('hex');const blue=room.players.filter(p=>p.team==='blue').length,red=room.players.filter(p=>p.team==='red').length;const team=blue<=red?'blue':'red';const player={token,pid:crypto.randomBytes(6).toString('hex'),name:cleanName(b.name),score:0,team,x:(team==='blue'?390:510)+Math.random()*35,y:(team==='blue'?225:300)+Math.random()*35,kit:String(b.kit||'scout').slice(0,16)};room.players.push(player);saveRoom(room);send(res,200,{code,token,pid:player.pid,team,players:room.players.map(({name,score,team})=>({name,score,team}))});broadcast(room);});
    if(route==='/events' && req.method==='GET'){
      const room=rooms.get(String(query.get('code')||'').toUpperCase());
      if(!room)return send(res,404,{error:'انتهت الغرفة'});
      const me=room.players.find(p=>p.token===query.get('token'));
      if(!me)return send(res,403,{error:'انتهت جلسة اللاعب'});
      res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no','Access-Control-Allow-Origin':'*'});
      res.write('retry: 2500\n\n');
      const client={res,token:me.token}; room.clients.add(client);
      res.write('event: state\ndata: '+JSON.stringify(roomSnapshot(room,me))+'\n\n');
      const keep=setInterval(()=>{try{res.write(': keepalive\n\n')}catch{}},20000);
      req.on('close',()=>{clearInterval(keep);room.clients.delete(client)});
      return;
    }
    if(route==='/state' && req.method==='GET'){const room=rooms.get(String(query.get('code')||'').toUpperCase());if(!room)return send(res,404,{error:'انتهت الغرفة'});const me=room.players.find(p=>p.token===query.get('token'));if(!me)return send(res,403,{error:'انتهت جلسة اللاعب'});return send(res,200,roomSnapshot(room,me));}
    if(req.method==='POST' && route==='/move') return readBody(b=>{const room=rooms.get(String(b.code||'').toUpperCase());if(!room)return send(res,404,{error:'انتهت الغرفة'});const me=room.players.find(p=>p.token===b.token);if(!me)return send(res,403,{error:'جلسة غير صالحة'});finishRoom(room);if(room.status!=='active')return send(res,409,{error:'انتهت المباراة'});const now=Date.now(),elapsed=Math.max(80,Math.min(1000,now-(me.lastMoveAt||now-160)));const nx=num(b.x,872),ny=num(b.y,492);const maxStep=(b.riding?0.42:0.30)*elapsed+18;if(me.lastMoveAt && Math.hypot(nx-me.x,ny-me.y)>maxStep)return send(res,409,{error:'الحركة أسرع من الحد المسموح'});me.x=nx;me.y=ny;me.lastMoveAt=now;if(b.riding&&b.vehicle&&typeof b.vehicle==='object'){room.vehicle={x:num(b.vehicle.x,872),y:num(b.vehicle.y,492),updatedAt:Date.now(),driver:me.pid};}saveRoom(room);broadcast(room);return send(res,200,{ok:true});});
    if(req.method==='POST' && route==='/tag') return readBody(b=>{const room=rooms.get(String(b.code||'').toUpperCase());if(!room)return send(res,404,{error:'انتهت الغرفة'});finishRoom(room);if(room.status!=='active')return send(res,409,{error:'انتهت المباراة'});const me=room.players.find(p=>p.token===b.token);if(!me)return send(res,403,{error:'جلسة غير صالحة'});const target=room.players.find(p=>p.pid===b.target);if(!target||target===me)return send(res,404,{error:'اللاعب غير موجود'});if(target.team===me.team)return send(res,409,{error:'لا يمكن وسم لاعب من فريقك'});if(Math.hypot(me.x-target.x,me.y-target.y)>145)return send(res,409,{error:'اقترب أكثر من اللاعب'});if(Date.now()-(me.lastTag||0)<1400)return send(res,429,{error:'انتظر قليلاً'});me.lastTag=Date.now();me.score=Math.min(9999,me.score+2);saveRoom(room);broadcast(room);return send(res,200,{ok:true});});
    if(req.method==='POST' && (route==='/collect'||route==='/leave')) return readBody(b=>{const room=rooms.get(String(b.code||'').toUpperCase());if(!room)return send(res,404,{error:'انتهت الغرفة'});const i=room.players.findIndex(p=>p.token===b.token);if(i<0)return send(res,403,{error:'جلسة غير صالحة'});if(route==='/collect'){finishRoom(room);if(room.status!=='active')return send(res,409,{error:'انتهت المباراة'});room.players[i].score=Math.min(9999,room.players[i].score+1);}else room.players.splice(i,1);if(!room.players.length){rooms.delete(room.code);deleteRoomFile(room.code);}else {saveRoom(room);broadcast(room);}return send(res,200,{ok:true});});
  }

  if (url === '/api/health') return send(res, 200, {
    ok: true, multiplayer: true, version: '10.0.0',
    transport: 'SSE+HTTP', persistentRooms: true,
    activeRooms: rooms.size,
    connectedStreams: [...rooms.values()].reduce((n, room) => n + (room.clients?.size || 0), 0),
    uptimeSeconds: Math.floor(process.uptime()),
    node: process.version
  });

  if (url === '/battle3d')
    return send(res, 200, fs.readFileSync(path.join(__dirname, 'battle3d.html')), 'text/html; charset=utf-8');

  if (url === '/parent' || url === '/parent.html')
    return send(res, 200, fs.readFileSync(path.join(__dirname, 'parent.html')), 'text/html; charset=utf-8');

  // Main learning app and its local photo assets
  if (url === '/' || url === '/index.html' || url === '/aseenat_app.html')
    return send(res, 200, fs.readFileSync(path.join(__dirname, 'aseenat_app.html')), 'text/html; charset=utf-8');
  if (url.startsWith('/aseenat_photos/')) {
    const name = path.basename(decodeURIComponent(url.slice('/aseenat_photos/'.length)));
    if (!/^aseenat-[0-9]{2}\.(jpeg|jpg|png)$/.test(name) && name !== 'aseenat-main.jpeg') return send(res, 404, 'not found', 'text/plain; charset=utf-8');
    const photoPath = path.join(__dirname, 'aseenat_photos', name);
    if (!fs.existsSync(photoPath)) return send(res, 404, 'not found', 'text/plain; charset=utf-8');
    return send(res, 200, fs.readFileSync(photoPath), 'image/jpeg');
  }

  if (url === '/api/content') {
    try { return send(res, 200, fs.readFileSync(path.join(__dirname, 'content.json'))); }
    catch (e) { return send(res, 200, { version: 0, worlds: [], audio: {} }); }
  }

  if (url === '/api/progress') {
    const key = req.headers['x-family-key'] || '';
    if (!KEY_RE.test(key)) return send(res, 400, { error: 'bad key' });
    const f = fileFor(key);
    if (req.method === 'GET') {
      if (!fs.existsSync(f)) return send(res, 404, { error: 'no data' });
      return send(res, 200, fs.readFileSync(f));
    }
    if (req.method === 'PUT') {
      let size = 0, chunks = [];
      req.on('data', c => { size += c.length; if (size > 100000) req.destroy(); else chunks.push(c); });
      req.on('end', () => {
        try {
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          fs.writeFileSync(f, JSON.stringify(sanitize(body)));
          send(res, 200, { ok: true });
        } catch (e) { send(res, 400, { error: 'bad json' }); }
      });
      return;
    }
  }
  send(res, 404, { error: 'not found' });
});
server.listen(PORT, () => console.log('ASINAT V10 server on :' + PORT));

// Persist snapshots and close live event streams cleanly on process shutdown.
let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('ASINAT shutting down:', signal);
  for (const room of rooms.values()) {
    saveRoom(room);
    for (const client of room.clients || []) {
      try { client.res.end(); } catch {}
    }
    if (room.clients) room.clients.clear();
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

