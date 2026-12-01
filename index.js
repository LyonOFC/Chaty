const express = require('express'), crypto = require('crypto'), fs = require('fs'), path = require('path');
const { createClient } = require('@libsql/client/web');
const { Redis } = require('@upstash/redis');
const cfg = require('./config');
let waitUntil = p => p;
try { waitUntil = require('@vercel/functions').waitUntil; } catch (e) {}

const db = createClient({
  url: cfg.TURSO_URL.replace(/^libsql:/, 'https:'),
  authToken: cfg.TURSO_TOKEN
});
/* Upstash: solo el servidor habla con Redis (el token nunca llega al navegador) */
const redis = new Redis({ url: cfg.UPSTASH_URL, token: cfg.UPSTASH_TOKEN });
const pub = (users, ev) => Promise.allSettled([...new Set(users)].map(u => redis.publish('u:' + u, JSON.stringify(ev))));
const fan = async (chats, me, ev) => {
  chats = [].concat(chats); if (!chats.length) return;
  const rows = await q(`SELECT chat,user FROM chaty_members WHERE chat IN (${IN(chats)}) AND user<>?`, [...chats, me]);
  await Promise.allSettled(rows.map(r => redis.publish('u:' + r.user, JSON.stringify({ ...ev, c: r.chat }))));
};
const ONLINE = 45; // segundos sin ping para dejar de verse "en línea"
const SECRET = cfg.SESSION_SECRET || cfg.TURSO_TOKEN || 'chaty-dev';

/* ---------- países (números falsos) ---------- */
const C = { HN: ['Honduras', '504', 8, '🇭🇳'], MX: ['México', '52', 10, '🇲🇽'], CO: ['Colombia', '57', 10, '🇨🇴'], AR: ['Argentina', '54', 10, '🇦🇷'], ES: ['España', '34', 9, '🇪🇸'], US: ['Estados Unidos', '1', 10, '🇺🇸'], BR: ['Brasil', '55', 11, '🇧🇷'], PE: ['Perú', '51', 9, '🇵🇪'], CL: ['Chile', '56', 9, '🇨🇱'], EC: ['Ecuador', '593', 9, '🇪🇨'], VE: ['Venezuela', '58', 10, '🇻🇪'], GT: ['Guatemala', '502', 8, '🇬🇹'], SV: ['El Salvador', '503', 8, '🇸🇻'], NI: ['Nicaragua', '505', 8, '🇳🇮'], CR: ['Costa Rica', '506', 8, '🇨🇷'], PA: ['Panamá', '507', 8, '🇵🇦'], DO: ['Rep. Dominicana', '1809', 7, '🇩🇴'], BO: ['Bolivia', '591', 8, '🇧🇴'], PY: ['Paraguay', '595', 9, '🇵🇾'], UY: ['Uruguay', '598', 8, '🇺🇾'], FR: ['Francia', '33', 9, '🇫🇷'], DE: ['Alemania', '49', 10, '🇩🇪'], IT: ['Italia', '39', 10, '🇮🇹'], GB: ['Reino Unido', '44', 10, '🇬🇧'], IN: ['India', '91', 10, '🇮🇳'], JP: ['Japón', '81', 10, '🇯🇵'] };
const valid = n => Object.values(C).some(c => n.startsWith(c[1]) && n.length === c[1].length + c[2]);

/* ---------- utilidades ---------- */
class E extends Error { constructor(m, c = 400) { super(m); this.code = c; } }
const now = () => Math.floor(Date.now() / 1000);
const norm = n => String(n || '').replace(/\D/g, '');
const IN = a => a.map(() => '?').join();
const ph = (id, pv) => pv ? `/p/${id}?v=${pv}` : null;
const gph = (id, pv) => pv ? `/g/${id}?v=${pv}` : null;
const BASE = () => String(cfg.PUBLIC_URL || 'https://chaty-weld.vercel.app').replace(/\/$/, '');
const REV = "(SELECT v FROM chaty_meta WHERE k='rev')";
const BUMP = { sql: "UPDATE chaty_meta SET v=v+1 WHERE k='rev'", args: [] };
const MEMBER = 'EXISTS(SELECT 1 FROM chaty_members WHERE chat=? AND user=?)';
const q = (sql, args = []) => db.execute({ sql, args }).then(r => r.rows);
const hashp = p => new Promise((ok, no) => { const s = crypto.randomBytes(16).toString('hex'); crypto.scrypt(p, s, 32, (e, k) => e ? no(e) : ok(s + ':' + k.toString('hex'))); });
const checkp = (p, h) => new Promise(ok => { const [s, k] = String(h).split(':'); if (!s || !k) return ok(false); crypto.scrypt(p, s, 32, (e, d) => { try { ok(!e && crypto.timingSafeEqual(d, Buffer.from(k, 'hex'))); } catch (x) { ok(false); } }); });
const sign = n => n + '.' + crypto.createHmac('sha256', SECRET).update(n).digest('base64url');
const cookie = n => `ch=${sign(n)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`;
function sess(req) {
  const m = /(?:^|;\s*)ch=([^;]+)/.exec(req.headers.cookie || ''), h = /^Bearer\s+(\S+)/i.exec(req.headers.authorization || '');
  const raw = m ? m[1] : h ? h[1] : (req.query && req.query.t) || ''; if (!raw) return null;   // cookie (web), Bearer o ?t= (APK / SSE)
  const v = decodeURIComponent(raw), i = v.lastIndexOf('.'); if (i < 1) return null;
  const n = v.slice(0, i), a = Buffer.from(sign(n)), b = Buffer.from(v);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? n : null;
}
function photo(p) {
  if (!p) return null;
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p) || p.length > 200000) throw new E('Foto no válida');
  return p;
}

/* ---------- tablas (se crean solas) ---------- */
const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS chaty_users(id TEXT PRIMARY KEY,name TEXT NOT NULL,pass TEXT NOT NULL,photo TEXT,pv INTEGER,bio TEXT DEFAULT \'Hola, estoy usando Chaty\',created INTEGER)',
  'CREATE TABLE IF NOT EXISTS chaty_statuses(id TEXT PRIMARY KEY,user TEXT NOT NULL,kind TEXT NOT NULL,text TEXT, mime TEXT, chunks INTEGER DEFAULT 0, ready INTEGER DEFAULT 1, created INTEGER NOT NULL, expires INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS chaty_status_exp ON chaty_statuses(expires)',
  'CREATE TABLE IF NOT EXISTS chaty_status_parts(status TEXT NOT NULL,part INTEGER NOT NULL,data TEXT NOT NULL,PRIMARY KEY(status,part))',
  'CREATE TABLE IF NOT EXISTS chaty_status_views(status TEXT NOT NULL,viewer TEXT NOT NULL,seen INTEGER NOT NULL,PRIMARY KEY(status,viewer))',
  'CREATE TABLE IF NOT EXISTS chaty_group_invites(token TEXT PRIMARY KEY,chat TEXT NOT NULL,creator TEXT NOT NULL,created INTEGER NOT NULL,expires INTEGER)',
  'CREATE TABLE IF NOT EXISTS chaty_alias(owner TEXT,target TEXT,alias TEXT,PRIMARY KEY(owner,target))',
  'CREATE TABLE IF NOT EXISTS chaty_chats(id TEXT PRIMARY KEY,type TEXT,name TEXT,admin TEXT,created INTEGER)',
  'CREATE TABLE IF NOT EXISTS chaty_members(chat TEXT,user TEXT,PRIMARY KEY(chat,user))',
  'CREATE INDEX IF NOT EXISTS chaty_mem_user ON chaty_members(user)',
  'CREATE TABLE IF NOT EXISTS chaty_msgs(i INTEGER PRIMARY KEY AUTOINCREMENT,chat TEXT,f TEXT,x TEXT,t INTEGER,r INTEGER,d INTEGER DEFAULT 0,e INTEGER,qi INTEGER,qf TEXT,qx TEXT)',
  'CREATE INDEX IF NOT EXISTS chaty_msgs_r ON chaty_msgs(chat,r)',
  'CREATE INDEX IF NOT EXISTS chaty_msgs_i ON chaty_msgs(chat,i)',
  'CREATE TABLE IF NOT EXISTS chaty_hidden(msg INTEGER,user TEXT,PRIMARY KEY(msg,user))',
  'CREATE TABLE IF NOT EXISTS chaty_apw(user TEXT PRIMARY KEY,created INTEGER)',
  'CREATE TABLE IF NOT EXISTS chaty_push(endpoint TEXT PRIMARY KEY,user TEXT,p256dh TEXT,auth TEXT,created INTEGER)',
  'CREATE INDEX IF NOT EXISTS chaty_push_user ON chaty_push(user)',
  'CREATE TABLE IF NOT EXISTS chaty_contacts(owner TEXT,target TEXT,created INTEGER,PRIMARY KEY(owner,target))',
  'CREATE TABLE IF NOT EXISTS chaty_blocks(owner TEXT,target TEXT,created INTEGER,PRIMARY KEY(owner,target))',
  'CREATE TABLE IF NOT EXISTS chaty_bots(id TEXT PRIMARY KEY,since INTEGER)',
  'CREATE TABLE IF NOT EXISTS chaty_meta(k TEXT PRIMARY KEY,v INTEGER)',
  "INSERT OR IGNORE INTO chaty_meta(k,v) VALUES('rev',0)"
];
const MIG = [
  'ALTER TABLE chaty_users ADD COLUMN seen INTEGER DEFAULT 0',
  'ALTER TABLE chaty_users ADD COLUMN ps INTEGER DEFAULT 1',
  'ALTER TABLE chaty_users ADD COLUMN rr INTEGER DEFAULT 1',
  'ALTER TABLE chaty_members ADD COLUMN rd INTEGER DEFAULT 0',
  'ALTER TABLE chaty_members ADD COLUMN dl INTEGER DEFAULT 0',
  'ALTER TABLE chaty_msgs ADD COLUMN bl INTEGER DEFAULT 0'
];
let ready;
const MIG3 = ['ALTER TABLE chaty_chats ADD COLUMN photo TEXT', 'ALTER TABLE chaty_chats ADD COLUMN pv INTEGER', 'ALTER TABLE chaty_users ADD COLUMN verified INTEGER DEFAULT 0', 'ALTER TABLE chaty_users ADD COLUMN business INTEGER DEFAULT 0'];
const init = () => ready || (ready = (async () => {
  await db.batch(SCHEMA, 'write');
  if (!(await q("SELECT 1 FROM chaty_meta WHERE k='mig3'")).length) {
    for (const m of MIG3) { try { await db.execute(m); } catch (e) { /* la columna ya existe */ } }
    await db.execute("INSERT OR IGNORE INTO chaty_meta(k,v) VALUES('mig3',1)");
  }
  // Migración independiente: puede existir una versión anterior de mig3 sin estos campos.
  if (!(await q("SELECT 1 FROM chaty_meta WHERE k='mig4'")).length) {
    for (const m of ['ALTER TABLE chaty_users ADD COLUMN verified INTEGER DEFAULT 0','ALTER TABLE chaty_users ADD COLUMN business INTEGER DEFAULT 0','ALTER TABLE chaty_statuses ADD COLUMN ready INTEGER DEFAULT 1']) { try { await db.execute(m); } catch (e) {} }
    await db.execute("INSERT OR IGNORE INTO chaty_meta(k,v) VALUES('mig4',1)");
  }
  // Cuenta oficial ficticia de Chaty. La contraseña inicial se guarda únicamente como hash.
  const officialPass = await hashp('Chaty 2026');
  const officialLogo = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname,'icon-512.png')).toString('base64');
  if (!(await q('SELECT 1 FROM chaty_users WHERE id=?', ['14165550142'])).length) {
    await q('INSERT INTO chaty_users(id,name,pass,photo,pv,bio,created,seen,verified,business) VALUES(?,?,?,?,?,?,?,?,1,1)', ['14165550142','Chaty',officialPass,officialLogo,now(),'Cuenta oficial de empresa de Chaty',now(),now()]);
  } else {
    await q("UPDATE chaty_users SET name='Chaty',pass=?,photo=COALESCE(photo,?),pv=COALESCE(pv,?),bio='Cuenta oficial de empresa de Chaty',verified=1,business=1 WHERE id='14165550142'", [officialPass,officialLogo,now()]);
  }
  await q("INSERT OR IGNORE INTO chaty_contacts(owner,target,created) SELECT id,'14165550142',? FROM chaty_users WHERE id<>'14165550142'", [now()]);
  if ((await q("SELECT 1 FROM chaty_meta WHERE k='mig2'")).length) return;
  for (const m of MIG) { try { await db.execute(m); } catch (e) { /* la columna ya existe */ } }
  await db.batch([
    { sql: "INSERT OR IGNORE INTO chaty_contacts(owner,target,created) SELECT m1.user,m2.user,? FROM chaty_members m1 JOIN chaty_chats c ON c.id=m1.chat AND c.type='p' JOIN chaty_members m2 ON m2.chat=c.id AND m2.user<>m1.user", args: [now()] },
    'UPDATE chaty_members SET rd=COALESCE((SELECT MAX(i) FROM chaty_msgs WHERE chat=chaty_members.chat),0),dl=COALESCE((SELECT MAX(i) FROM chaty_msgs WHERE chat=chaty_members.chat),0)',
    "INSERT OR IGNORE INTO chaty_meta(k,v) VALUES('mig2',1)"], 'write');
})().catch(e => { ready = null; throw e; }));

/* presencia: null si no se puede ver (privacidad o bloqueo, en ambos sentidos) */
async function presOf(me, ids) {
  ids = [...new Set(ids)].filter(i => i && i !== me); if (!ids.length) return {};
  const rows = await q(`SELECT u.id,u.seen FROM chaty_users u WHERE u.id IN (${IN(ids)}) AND u.ps=1 AND (SELECT ps FROM chaty_users WHERE id=?)=1
    AND NOT EXISTS(SELECT 1 FROM chaty_blocks b WHERE (b.owner=u.id AND b.target=?) OR (b.owner=? AND b.target=u.id))`, [...ids, me, me, me]);
  const o = {}; rows.forEach(r => o[r.id] = { on: now() - r.seen < ONLINE, seen: r.seen || 0 }); return o;
}
const sys = (chat, text) => [BUMP, { sql: `INSERT INTO chaty_msgs(chat,f,x,t,r) VALUES(?,'sys',?,?,${REV})`, args: [chat, text, now()] }];

/* ---------- notificaciones push (VAPID) ---------- */
function JWK() {
  const v = cfg.VAPID_JWK; let j = v;
  if (typeof v === 'string') { const m = /\{[\s\S]*\}/.exec(v); if (!m) return null; try { j = JSON.parse(m[0]); } catch (e) { return null; } }
  try { return j && j.d && j.x && j.y ? j : null; } catch (e) { return null; }
}
function vapidPub() {
  const j = JWK(); if (!j) return null;
  return Buffer.concat([Buffer.from([4]), Buffer.from(j.x, 'base64url'), Buffer.from(j.y, 'base64url')]).toString('base64url');
}
let PF;
async function notify(id, from, x) {
  const jwk = JWK(); if (!jwk) return;
  const subs = await q(`SELECT p.endpoint,p.p256dh,p.auth,u.name sname,(SELECT alias FROM chaty_alias a WHERE a.owner=p.user AND a.target=?) al,c.type ctype,c.name cname
    FROM chaty_push p JOIN chaty_members m ON m.chat=? AND m.user=p.user JOIN chaty_users u ON u.id=? JOIN chaty_chats c ON c.id=? WHERE p.user<>?`, [from, id, from, id, from]);
  if (!subs.length) return;
  if (!PF) { const m = await import('@pushforge/builder'); PF = m.buildPushHTTPRequest ? m : m.default; }
  const body = x.length > 120 ? x.slice(0, 117) + '…' : x;
  await Promise.allSettled(subs.map(async s => {
    const who = s.al || s.sname, g = s.ctype === 'g';
    const { endpoint, headers, body: data } = await PF.buildPushHTTPRequest({
      privateJWK: jwk,
      subscription: { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
      message: { payload: { title: g ? s.cname : who, body: g ? who + ': ' + body : body, chat: id, tag: id }, adminContact: cfg.VAPID_SUBJECT, options: { ttl: 3600, urgency: 'high' } }
    });
    const r = await fetch(endpoint, { method: 'POST', headers, body: data });
    if ([400, 403, 404, 410].includes(r.status)) await q('DELETE FROM chaty_push WHERE endpoint=?', [s.endpoint]);
  }));
}

/* ---------- Appwrite Push (APK nativo) ---------- */
/* El usuario de Appwrite = 'u' + número de Chaty. La API key se queda aquí, en el servidor. */
async function AW(method, p, body) {
  const r = await fetch(cfg.AW_ENDPOINT + p, { method, headers: { 'Content-Type': 'application/json', 'X-Appwrite-Project': cfg.AW_PROJECT, 'X-Appwrite-Key': cfg.AW_KEY }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.message || ('Appwrite ' + r.status)); e.status = r.status; throw e; }
  return j;
}
async function awNotify(id, from, x) {
  const rows = await q(`SELECT a.user,ru.seen rseen,u.name sname,(SELECT alias FROM chaty_alias al WHERE al.owner=a.user AND al.target=?) al,c.type ctype,c.name cname
    FROM chaty_apw a JOIN chaty_users ru ON ru.id=a.user JOIN chaty_members m ON m.chat=? AND m.user=a.user JOIN chaty_users u ON u.id=? JOIN chaty_chats c ON c.id=? WHERE a.user<>?`, [from, id, from, id, from]);
  const body = String(x || '').length > 120 ? String(x).slice(0, 117) + '…' : String(x || '');

  // Enviar por separado para que un fallo con un destinatario no oculte los demás.
  await Promise.all(rows.map(async r => {
    // Si la persona tiene Chaty abierta ahora mismo ya ve el mensaje en pantalla: no se manda notificación del teléfono.
    if (r.rseen && now() - r.rseen <= 30) return { user: r.user, ok: true, skipped: true };
    const who = r.al || r.sname || 'Nuevo mensaje';
    const group = r.ctype === 'g';
    const msg = {
      // Appwrite necesita un ID real; la cadena literal 'unique()' no es un ID válido.
      messageId: crypto.randomUUID(),
      title: group ? (r.cname || 'Nuevo mensaje de grupo') : who,
      body: group ? who + ': ' + body : body,
      users: ['u' + r.user],
      data: { chat: String(id) },
      tag: String(id),
      priority: 'high'
    };

    // No enviar aquí BASE()+/p/... ni BASE()+/g/... como image.
    // Appwrite espera un archivo de Storage con formato BUCKET_ID:FILE_ID.
    // Se añade la imagen cuando Chaty tenga esos IDs de Storage disponibles.
    try {
      const result = await AW('POST', '/messaging/messages/push', msg);
      console.log('Appwrite push aceptado:', r.user, result.$id || msg.messageId);
      return { user: r.user, ok: true };
    } catch (e) {
      console.error('Appwrite push FALLÓ:', JSON.stringify({
        user: r.user,
        status: e.status || null,
        type: e.type || null,
        message: e.message || String(e)
      }));
      return { user: r.user, ok: false, error: e.message || String(e) };
    }
  }));
}

/* ---------- acciones ---------- */
/* ---------- Chaty Host + Bots (Chaty Baileys) ---------- */
const OFFICIAL_ID = '14165550142';
const secOK = (got, want, what) => {
  want = String(want || ''); got = String(got || '');
  if (!want) throw new E(what + ' no está configurado', 503);
  const A = Buffer.from(got), B = Buffer.from(want);
  if (A.length !== B.length || !crypto.timingSafeEqual(A, B)) throw new E('No autorizado', 403);
};
/* mensaje de la cuenta oficial "Chaty" hacia un usuario (códigos, avisos) */
async function officialSay(to, text) {
  const id = 'p_' + [OFFICIAL_ID, to].sort().join('_');
  await db.batch([
    { sql: "INSERT OR IGNORE INTO chaty_chats(id,type,created) VALUES(?,'p',?)", args: [id, now()] },
    { sql: 'INSERT OR IGNORE INTO chaty_members(chat,user) VALUES(?,?)', args: [id, OFFICIAL_ID] },
    { sql: 'INSERT OR IGNORE INTO chaty_members(chat,user) VALUES(?,?)', args: [id, to] },
    BUMP,
    { sql: `INSERT INTO chaty_msgs(chat,f,x,t,r) VALUES(?,?,?,?,${REV})`, args: [id, OFFICIAL_ID, text, now()] }], 'write');
  waitUntil(pub([to], { t: 'm', c: id }));
  waitUntil(notify(id, OFFICIAL_ID, text).catch(() => {}));
  waitUntil(awNotify(id, OFFICIAL_ID, text).catch(() => {}));
}

/* ----- Chaty Host: buscar número y mandar código (la llama el panel con HOST_SECRET) ----- */
async function hostAct(a, b) {
  secOK(b.secret, cfg.HOST_SECRET, 'Chaty Host');
  const n = norm(b.phone);
  if (!n || n === OFFICIAL_ID) throw new E('Número inválido');
  const u = (await q('SELECT id,name FROM chaty_users WHERE id=?', [n]))[0];
  if (!u) throw new E('Ese número no está en Chaty', 404);
  if (a === 'host_lookup') return { ok: 1, name: u.name };
  const code = String(b.code || ''); if (!/^\d{6}$/.test(code)) throw new E('Código inválido');
  await officialSay(n, '🔐 Tu código de Chaty Host es ' + code + '. Vence en 5 minutos. Si no lo pediste, ignora este mensaje y no lo compartas con nadie.');
  return { ok: 1 };
}

/* ----- Bots (chaty-bails): Chaty <-> API Baileys ----- */
async function bailsCall(a, body) {
  if (!cfg.BAILS_URL || !cfg.BAILS_SECRET) throw new E('Los bots no están configurados', 503);
  const r = await fetch(String(cfg.BAILS_URL).replace(/\/$/, '') + '/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ a, secret: cfg.BAILS_SECRET, ...body }), signal: AbortSignal.timeout(8000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new E(j.err || 'Error en la API de bots', r.status === 404 ? 404 : 502);
  return j;
}
/* un mensaje nuevo llega a los bots vinculados que son miembros del chat */
async function botFan(id, from, m, x) {
  if (!cfg.BAILS_URL || !cfg.BAILS_SECRET) return;
  const bots = await q('SELECT b.id AS id FROM chaty_members m JOIN chaty_bots b ON b.id=m.user WHERE m.chat=? AND m.user<>?', [id, from]);
  if (!bots.length) return;
  const [ch, u] = await Promise.all([q('SELECT type FROM chaty_chats WHERE id=?', [id]), q('SELECT name FROM chaty_users WHERE id=?', [from])]);
  const event = { chat: id, from, name: u[0] && u[0].name, text: x, g: !(ch[0] && ch[0].type === 'p'), mid: m.i, t: m.t };
  if (m.q) event.q = { i: m.q.i, f: m.q.f, x: m.q.x };
  await Promise.all(bots.map(bt => bailsCall('bot_ingest', { bot: bt.id, event }).catch(e => console.error('bot_ingest', e && e.message))));
}
/* vincular / desvincular el bot del usuario (lo usan la pantalla "Dispositivos vinculados" y el chat oficial) */
async function linkBot(me, rawCode) {
  const code = String(rawCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z0-9]{8}$/.test(code)) throw new E('El código tiene 8 letras o números');
  const u = (await q('SELECT name FROM chaty_users WHERE id=?', [me]))[0];
  try { await bailsCall('bot_approve', { phone: me, code, name: u && u.name }); }
  catch (e) { if (e.code === 404) throw new E('Código incorrecto o vencido. Reinicia tu bot para generar otro.', 404); throw e; }
  await q('INSERT OR IGNORE INTO chaty_bots(id,since) VALUES(?,?)', [me, now()]);
  await officialSay(me, '✅ Bot vinculado. Ya puede leer y responder mensajes desde tu número. Puedes desvincularlo en Dispositivos vinculados o escribiendo aquí: desvincular');
  return { ok: 1 };
}
async function unlinkBot(me) {
  await bailsCall('bot_unlink', { phone: me }).catch(() => {});
  await q('DELETE FROM chaty_bots WHERE id=?', [me]);
  await officialSay(me, '🔓 Listo: tus bots quedaron desvinculados.');
  return { ok: 1 };
}
async function devicesInfo(me) {
  const on = !!(cfg.BAILS_URL && cfg.BAILS_SECRET), row = (await q('SELECT since FROM chaty_bots WHERE id=?', [me]))[0];
  let pending = null;
  if (on) { try { const r = await bailsCall('bot_pending', { phone: me }); if (r.pending) pending = { device: String(r.pending.device || 'bot').slice(0, 30), t: r.pending.t || 0 }; } catch (e) {} }
  return { on, linked: row ? { since: row.since } : null, pending };
}
/* el usuario escribe en el chat oficial: vincular (código de 8) o desvincular bots */
async function officialCmd(id, me, x) {
  if (id !== 'p_' + [OFFICIAL_ID, me].sort().join('_') || !cfg.BAILS_URL || !cfg.BAILS_SECRET) return;
  const code = String(x).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^(DESVINCULAR|UNLINK)/.test(code)) return unlinkBot(me);
  if (!/^[A-Z0-9]{8}$/.test(code) || String(x).length > 14) return;
  try { await linkBot(me, code); }
  catch (e) { if (e.code === 404) await officialSay(me, '❌ Ese código es incorrecto o ya venció. Reinicia tu bot para generar uno nuevo.'); }
}
/* la API Baileys le pide algo a Chaty en nombre de un bot (clave BAILS_SECRET) */
async function botHook(b) {
  secOK(b.secret, cfg.BAILS_SECRET, 'La conexión con bots');
  if (b.kind === 'pair') {
    const phone = norm(b.phone);
    if (!phone || phone === OFFICIAL_ID || !(await q('SELECT 1 FROM chaty_users WHERE id=?', [phone])).length) throw new E('Ese número no está en Chaty', 404);
    if (b.notify !== false) await officialSay(phone, '🤖 Un bot (' + (String(b.device || 'bot').replace(/[^\w .-]/g, '').slice(0, 30) || 'bot') + ') quiere vincularse a tu cuenta.\n\nSi fuiste tú, escribe aquí mismo el código de 8 caracteres que aparece en la consola de tu bot. Si no fuiste tú, ignora este mensaje.');
    return { ok: 1 };
  }
  const bot = norm(b.bot);
  if (!(await q('SELECT 1 FROM chaty_bots WHERE id=?', [bot])).length) throw new E('Ese bot no está vinculado', 403);
  const chat = String(b.chat || '');
  switch (b.kind) {
    case 'send': {
      let id = chat; if (!id) id = (await act('chat', { number: b.to }, bot)).id;
      const r = await act('send', { chat: id, text: b.text, reply: b.reply }, bot);
      return { ok: 1, msg: { i: r.msg.i, x: r.msg.x, t: r.msg.t }, chat: id };
    }
    case 'edit': return act('edit', { chat, id: b.id, text: b.text }, bot);
    case 'del': return act('del', { chat, id: b.id, mode: 'all' }, bot);
    case 'typing': case 'read': if (chat) await act(b.kind, { chat }, bot).catch(() => {}); return { ok: 1 };
    case 'group': {
      const [c, mem] = await Promise.all([q('SELECT name,admin,created FROM chaty_chats WHERE id=?', [chat]), q('SELECT u.id,u.name FROM chaty_members m JOIN chaty_users u ON u.id=m.user WHERE m.chat=?', [chat])]);
      if (!c[0] || !mem.some(u => u.id === bot)) throw new E('Chat no encontrado', 404);
      return { id: chat, name: c[0].name || '', admin: c[0].admin, created: c[0].created, members: mem.map(u => ({ id: u.id, name: u.name, admin: u.id === c[0].admin })) };
    }
  }
  throw new E('Acción desconocida');
}

async function act(a, b, me) {
  if (a === 'countries') return Object.entries(C).map(([code, c]) => ({ code, name: c[0], dial: c[1], flag: c[3] }));
  if (a === 'vapid') return { key: vapidPub() };
  await init();
  if (a === 'host_lookup' || a === 'host_code') return hostAct(a, b);   // Chaty Host
  if (a === 'bot_hook') return botHook(b);   // Chaty Baileys

  if (a === 'numbers') {
    const c = C[b.cc]; if (!c) throw new E('País inválido');
    for (let t = 0; t < 4; t++) {
      const set = new Set();
      while (set.size < 6) { let n = c[1] + crypto.randomInt(1, 10); for (let i = 1; i < c[2]; i++) n += crypto.randomInt(0, 10); set.add(n); }
      const arr = [...set], taken = new Set((await q(`SELECT id FROM chaty_users WHERE id IN (${IN(arr)})`, arr)).map(r => r.id));
      if (!taken.size) return arr;
    }
    throw new E('Intenta de nuevo');
  }
  if (a === 'register') {
    const n = norm(b.number), name = String(b.name || '').trim(), p = String(b.pass || '');
    if (!valid(n)) throw new E('Número no válido');
    if (!name || name.length > 25) throw new E('Escribe un nombre (máx. 25)');
    if (p.length < 4) throw new E('La contraseña debe tener al menos 4 caracteres');
    const pic = photo(b.photo);
    if ((await q('SELECT 1 FROM chaty_users WHERE id=?', [n])).length) throw new E('Ese número ya está ocupado');
    await q('INSERT INTO chaty_users(id,name,pass,photo,pv,created,seen) VALUES(?,?,?,?,?,?,?)', [n, name, await hashp(p), pic, pic ? now() : null, now(), now()]);
    if (n !== '14165550142') await q('INSERT OR IGNORE INTO chaty_contacts(owner,target,created) VALUES(?,?,?)', [n,'14165550142',now()]);
    return { ok: 1, $cookie: cookie(n), token: sign(n) };
  }
  if (a === 'login') {
    const n = norm(b.number), u = (await q('SELECT pass FROM chaty_users WHERE id=?', [n]))[0];
    if (!u || !(await checkp(String(b.pass || ''), u.pass))) throw new E('Número o contraseña incorrectos');
    return { ok: 1, $cookie: cookie(n), token: sign(n) };
  }
  if (a === 'logout') return { ok: 1, $cookie: 'ch=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0' };
  if (!me) throw new E('auth', 401);

  switch (a) {
    case 'me': {
      const u = (await q('SELECT id,name,pv,bio,ps,rr,verified,business FROM chaty_users WHERE id=?', [me]))[0];
      if (!u) throw new E('auth', 401);
      return { id: u.id, name: u.name, photo: ph(u.id, u.pv), bio: u.bio || '', ps: u.ps === 0 ? 0 : 1, rr: u.rr === 0 ? 0 : 1, verified: !!u.verified, business: !!u.business };
    }
    case 'ping':
      await q('UPDATE chaty_users SET seen=? WHERE id=?', [b.away ? now() - ONLINE - 1 : now(), me]);   // away: la app pasó a segundo plano
      return { ok: 1 };
    case 'profile': {
      const sets = [], args = [], name = String(b.name || '').trim();
      if (name && name.length <= 25) { sets.push('name=?'); args.push(name); }
      if (b.bio !== undefined) { sets.push('bio=?'); args.push(String(b.bio).trim().slice(0, 80)); }
      if (b.photo) { sets.push('photo=?', 'pv=?'); args.push(photo(b.photo), now()); }
      if (b.ps !== undefined) { sets.push('ps=?'); args.push(b.ps ? 1 : 0); }
      if (b.rr !== undefined) { sets.push('rr=?'); args.push(b.rr ? 1 : 0); }
      if (sets.length) await q(`UPDATE chaty_users SET ${sets.join()} WHERE id=?`, [...args, me]);
      return act('me', b, me);
    }
    case 'user': {
      const n = norm(b.number);
      const u = (await q(`SELECT u.id,u.name,u.pv,u.bio,u.created,u.verified,u.business,a.alias,
          EXISTS(SELECT 1 FROM chaty_contacts c WHERE c.owner=? AND c.target=u.id) ct,
          EXISTS(SELECT 1 FROM chaty_blocks k WHERE k.owner=? AND k.target=u.id) bk
        FROM chaty_users u LEFT JOIN chaty_alias a ON a.owner=? AND a.target=u.id WHERE u.id=?`, [me, me, me, n]))[0];
      if (!u) throw new E('Ese número no está en Chaty', 404);
      const pr = (await presOf(me, [n]))[n] || null;
      return { id: u.id, name: u.name, alias: u.alias || '', verified: !!u.verified, business: !!u.business, photo: ph(u.id, u.pv), bio: u.bio || 'Hola, estoy usando Chaty', created: u.created || 0, contact: !!u.ct, blocked: !!u.bk, pres: pr, me: u.id === me };
    }
    case 'alias': {
      const n = norm(b.number), al = String(b.alias || '').trim();
      if (n === me || !(await q('SELECT 1 FROM chaty_users WHERE id=?', [n])).length) throw new E('Número no válido');
      if (al.length > 25) throw new E('Máximo 25 letras');
      if (!al) await q('DELETE FROM chaty_alias WHERE owner=? AND target=?', [me, n]);
      else await q('INSERT INTO chaty_alias(owner,target,alias) VALUES(?,?,?) ON CONFLICT(owner,target) DO UPDATE SET alias=excluded.alias', [me, n, al]);
      return { ok: 1 };
    }

    /* ----- estados (medios fragmentados para respetar el límite de cada petición) ----- */
    case 'status_create': {
      const kind = ['text','image','video'].includes(b.kind) ? b.kind : '';
      const text = String(b.text || '').slice(0, 700);
      if (!kind) throw new E('Tipo de estado no válido');
      if (kind === 'text' && !text.trim()) throw new E('Escribe algo para publicar');
      const id = crypto.randomUUID(), total = Math.max(0, Math.min(100, Number(b.chunks) || 0));
      if (kind !== 'text' && (!total || !String(b.mime || '').match(/^(image\/(jpeg|png|webp)|video\/(mp4|webm|quicktime))$/))) throw new E('Archivo no válido');
      await q('INSERT INTO chaty_statuses(id,user,kind,text,mime,chunks,ready,created,expires) VALUES(?,?,?,?,?,?,?,?,?)', [id,me,kind,text,b.mime || null,total,kind==='text'?1:0,now(),now()+86400]);
      if(kind==='text') waitUntil(q("SELECT id FROM chaty_users WHERE id<>?",[me]).then(rows=>pub(rows.map(x=>x.id),{t:'status'})).catch(()=>{}));
      return { id, expires: now()+86400 };
    }
    case 'status_part': {
      const id = String(b.id || ''), part = Number(b.part), data = String(b.data || '');
      const st = (await q('SELECT user,chunks,expires,ready FROM chaty_statuses WHERE id=?', [id]))[0];
      if (!st || st.user !== me || st.expires <= now()) throw new E('Estado no encontrado',404);
      if (!Number.isInteger(part) || part < 0 || part >= st.chunks || data.length > 380000 || !/^[A-Za-z0-9+/=]+$/.test(data)) throw new E('Fragmento no válido');
      await q('INSERT INTO chaty_status_parts(status,part,data) VALUES(?,?,?) ON CONFLICT(status,part) DO UPDATE SET data=excluded.data', [id,part,data]);
      return { ok:1 };
    }
    case 'status_finish': {
      const id=String(b.id||''),st=(await q('SELECT user,chunks FROM chaty_statuses WHERE id=?',[id]))[0];
      if(!st||st.user!==me) throw new E('Estado no encontrado',404);
      const parts=await q('SELECT COUNT(*) n FROM chaty_status_parts WHERE status=?',[id]);
      if(Number(parts[0]?.n||0)!==Number(st.chunks)) throw new E('Faltan fragmentos del archivo',409);
      await q('UPDATE chaty_statuses SET ready=1 WHERE id=?',[id]);
      waitUntil(q("SELECT id FROM chaty_users WHERE id<>?",[me]).then(rows=>pub(rows.map(x=>x.id),{t:'status'})).catch(()=>{}));
      return {ok:1};
    }
    case 'statuses': {
      const expired = await q('SELECT id FROM chaty_statuses WHERE expires<=?', [now()]);
      if(expired.length){const ids=expired.map(x=>x.id);await db.batch([{sql:`DELETE FROM chaty_status_parts WHERE status IN (${IN(ids)})`,args:ids},{sql:`DELETE FROM chaty_status_views WHERE status IN (${IN(ids)})`,args:ids},{sql:`DELETE FROM chaty_statuses WHERE id IN (${IN(ids)})`,args:ids}],'write')}
      const rows = await q(`SELECT s.id,s.user,s.kind,s.text,s.mime,s.chunks,s.created,u.name,u.pv,u.verified,u.business,
        (SELECT COUNT(*) FROM chaty_status_views v WHERE v.status=s.id) views,
        EXISTS(SELECT 1 FROM chaty_status_views v WHERE v.status=s.id AND v.viewer=?) viewed
        FROM chaty_statuses s JOIN chaty_users u ON u.id=s.user
        WHERE s.ready=1 AND s.expires>? AND (s.user=? OR s.user='14165550142' OR EXISTS(SELECT 1 FROM chaty_contacts c WHERE c.owner=? AND c.target=s.user))
        ORDER BY s.created DESC`, [me,now(),me,me]);
      return rows.map(r=>({...r,photo:ph(r.user,r.pv),mine:r.user===me}));
    }
    case 'status_view': {
      const id=String(b.id||''), st=(await q('SELECT user,expires,ready FROM chaty_statuses WHERE id=?',[id]))[0];
      if(!st||st.expires<=now()||!st.ready) throw new E('Estado no encontrado',404);
      if(st.user!==me) { await q('INSERT INTO chaty_status_views(status,viewer,seen) VALUES(?,?,?) ON CONFLICT(status,viewer) DO UPDATE SET seen=excluded.seen',[id,me,now()]); waitUntil(pub([st.user],{t:'status'})); }
      return {ok:1};
    }
    case 'status_viewers': {
      const id=String(b.id||''), st=(await q('SELECT user FROM chaty_statuses WHERE id=?',[id]))[0];
      if(!st||st.user!==me) throw new E('No puedes ver esta lista',403);
      return q('SELECT v.viewer id,u.name,u.pv photo,v.seen FROM chaty_status_views v JOIN chaty_users u ON u.id=v.viewer WHERE v.status=? ORDER BY v.seen DESC',[id]);
    }
    case 'status_data': {
      const id=String(b.id||''), st=(await q('SELECT user,chunks,expires,ready FROM chaty_statuses WHERE id=?',[id]))[0];
      if(!st||st.expires<=now()||!st.ready) throw new E('Estado no encontrado',404);
      if(st.user!==me && st.user!=='14165550142' && !(await q('SELECT 1 FROM chaty_contacts WHERE owner=? AND target=?',[me,st.user])).length) throw new E('No tienes acceso',403);
      const parts=await q('SELECT part,data FROM chaty_status_parts WHERE status=? ORDER BY part',[id]);
      if(parts.length!==st.chunks) throw new E('El archivo todavía no está completo',409);
      return {parts:parts.map(x=>x.data)};
    }
    case 'status_delete': {
      const id=String(b.id||'');
      await db.batch([{sql:'DELETE FROM chaty_status_parts WHERE status=? AND EXISTS(SELECT 1 FROM chaty_statuses WHERE id=? AND user=?)',args:[id,id,me]},{sql:'DELETE FROM chaty_status_views WHERE status=? AND EXISTS(SELECT 1 FROM chaty_statuses WHERE id=? AND user=?)',args:[id,id,me]},{sql:'DELETE FROM chaty_statuses WHERE id=? AND user=?',args:[id,me]}],'write');
      return {ok:1};
    }
    /* ----- invitaciones de grupo ----- */
    case 'invite_create': {
      const id=String(b.chat||''), g=(await q("SELECT id FROM chaty_chats WHERE id=? AND type='g' AND EXISTS(SELECT 1 FROM chaty_members WHERE chat=? AND user=?)",[id,id,me]))[0];
      if(!g) throw new E('Grupo no encontrado',404);
      const token=crypto.randomBytes(18).toString('base64url');
      await q('INSERT INTO chaty_group_invites(token,chat,creator,created,expires) VALUES(?,?,?,?,NULL)',[token,id,me,now()]);
      return {url:BASE()+'/join/'+token,token};
    }
    case 'invite_info': {
      const token=String(b.token||''), r=(await q("SELECT i.chat,c.name,c.photo,c.pv,(SELECT COUNT(*) FROM chaty_members m WHERE m.chat=c.id) count FROM chaty_group_invites i JOIN chaty_chats c ON c.id=i.chat WHERE i.token=? AND c.type='g'",[token]))[0];
      if(!r) throw new E('Invitación no válida',404);
      return {id:r.chat,name:r.name,photo:gph(r.chat,r.pv),count:r.count};
    }
    case 'invite_join': {
      const token=String(b.token||''), r=(await q('SELECT chat FROM chaty_group_invites WHERE token=?',[token]))[0];
      if(!r) throw new E('Invitación no válida',404);
      const exists=(await q('SELECT 1 FROM chaty_members WHERE chat=? AND user=?',[r.chat,me])).length;
      if(!exists){await q('INSERT OR IGNORE INTO chaty_members(chat,user) VALUES(?,?)',[r.chat,me]);await q('INSERT INTO chaty_msgs(chat,f,x,t,r) VALUES(?,?,?,?,?)',[r.chat,'sys','Se unió '+me,now(),0]);waitUntil(fan(r.chat,me,{t:'c',c:r.chat}).catch(()=>{}));}
      return {id:r.chat};
    }

    /* ----- contactos ----- */
    case 'contacts': {
      const rows = await q(`SELECT u.id,u.name,u.pv,u.bio,a.alias,EXISTS(SELECT 1 FROM chaty_blocks k WHERE k.owner=? AND k.target=u.id) bk
        FROM chaty_contacts c JOIN chaty_users u ON u.id=c.target LEFT JOIN chaty_alias a ON a.owner=c.owner AND a.target=u.id
        WHERE c.owner=? ORDER BY lower(COALESCE(a.alias,u.name))`, [me, me]);
      const P = await presOf(me, rows.map(r => r.id));
      return rows.map(r => ({ id: r.id, name: r.alias || r.name, real: r.name, photo: ph(r.id, r.pv), bio: r.bio || '', blocked: !!r.bk, pres: P[r.id] || null }));
    }
    case 'cadd': {
      const n = norm(b.number), al = String(b.alias || '').trim();
      if (n === me) throw new E('Ese es tu propio número');
      if (al.length > 25) throw new E('Máximo 25 letras');
      const u = (await q('SELECT EXISTS(SELECT 1 FROM chaty_contacts WHERE owner=? AND target=u.id) ct FROM chaty_users u WHERE u.id=?', [me, n]))[0];
      if (!u) throw new E('Ese número no está en Chaty', 404);
      if (u.ct) return { ok: 1, already: 1 };
      const st = [{ sql: 'INSERT OR IGNORE INTO chaty_contacts(owner,target,created) VALUES(?,?,?)', args: [me, n, now()] }];
      if (al) st.push({ sql: 'INSERT INTO chaty_alias(owner,target,alias) VALUES(?,?,?) ON CONFLICT(owner,target) DO UPDATE SET alias=excluded.alias', args: [me, n, al] });
      await db.batch(st, 'write');
      return { ok: 1 };
    }
    case 'cdel': {
      const n = norm(b.number);
      await db.batch([{ sql: 'DELETE FROM chaty_contacts WHERE owner=? AND target=?', args: [me, n] }, { sql: 'DELETE FROM chaty_alias WHERE owner=? AND target=?', args: [me, n] }], 'write');
      return { ok: 1 };
    }
    case 'block': {
      const n = norm(b.number);
      if (n === me || !(await q('SELECT 1 FROM chaty_users WHERE id=?', [n])).length) throw new E('Número no válido');
      if (b.on) await q('INSERT OR IGNORE INTO chaty_blocks(owner,target,created) VALUES(?,?,?)', [me, n, now()]);
      else await q('DELETE FROM chaty_blocks WHERE owner=? AND target=?', [me, n]);
      return { ok: 1 };
    }
    case 'devices': return devicesInfo(me);
    case 'dlink': return linkBot(me, b.code);
    case 'dunlink': return unlinkBot(me);
    case 'blocked':
      return (await q('SELECT u.id,u.name,u.pv,a.alias FROM chaty_blocks k JOIN chaty_users u ON u.id=k.target LEFT JOIN chaty_alias a ON a.owner=k.owner AND a.target=u.id WHERE k.owner=? ORDER BY k.created DESC', [me]))
        .map(r => ({ id: r.id, name: r.alias || r.name, photo: ph(r.id, r.pv) }));

    /* ----- chats ----- */
    case 'chats': {
      const [R, dl] = await Promise.all([db.batch([
        { sql: `SELECT c.id,c.type,c.name,c.created,c.n,c.un,m.f lf,m.x lx,m.t lt,m.d ld,
            COALESCE((SELECT alias FROM chaty_alias a WHERE a.owner=? AND a.target=m.f),(SELECT name FROM chaty_users u WHERE u.id=m.f)) lfn
          FROM (SELECT c0.id,c0.type,c0.name,c0.created,c0.pv,
              (SELECT COUNT(*) FROM chaty_members x WHERE x.chat=c0.id) n,
              (SELECT m.i FROM chaty_msgs m WHERE m.chat=c0.id AND (m.bl=0 OR m.f=?) AND NOT EXISTS(SELECT 1 FROM chaty_hidden h WHERE h.msg=m.i AND h.user=?) ORDER BY m.i DESC LIMIT 1) li,
              (SELECT COUNT(*) FROM chaty_msgs m WHERE m.chat=c0.id AND m.i>mb.rd AND m.f<>? AND m.f<>'sys' AND m.bl=0 AND m.d=0 AND NOT EXISTS(SELECT 1 FROM chaty_hidden h WHERE h.msg=m.i AND h.user=?)) un
            FROM chaty_chats c0 JOIN chaty_members mb ON mb.chat=c0.id AND mb.user=?) c
          LEFT JOIN chaty_msgs m ON m.i=c.li WHERE c.type='g' OR c.li IS NOT NULL`, args: [me, me, me, me, me, me] },
        { sql: `SELECT m2.chat,u.id,u.name,u.pv,u.seen,u.ps,(SELECT alias FROM chaty_alias a WHERE a.owner=? AND a.target=u.id) al,
            (SELECT ps FROM chaty_users WHERE id=?) mps,
            EXISTS(SELECT 1 FROM chaty_blocks b WHERE (b.owner=? AND b.target=u.id) OR (b.owner=u.id AND b.target=?)) blk
          FROM chaty_members m1 JOIN chaty_chats c ON c.id=m1.chat AND c.type='p' JOIN chaty_members m2 ON m2.chat=c.id AND m2.user<>? JOIN chaty_users u ON u.id=m2.user WHERE m1.user=?`, args: [me, me, me, me, me, me] }
      ], 'read'), q(`UPDATE chaty_members SET dl=COALESCE((SELECT MAX(i) FROM chaty_msgs WHERE chat=chaty_members.chat),0)
          WHERE user=? AND dl<COALESCE((SELECT MAX(i) FROM chaty_msgs WHERE chat=chaty_members.chat),0) RETURNING chat`, [me])]);
      if (dl.length) waitUntil(fan(dl.map(r => r.chat), me, { t: 'rc' }).catch(() => {}));
      const [cs, pe] = R.map(r => r.rows), P = {}; pe.forEach(p => P[p.chat] = p);
      const t = now();
      const out = cs.map(c => {
        const v = { id: c.id, type: c.type, un: c.un || 0, last: c.lf != null ? { f: c.lf, fn: c.lfn || '', x: c.ld ? 'Mensaje eliminado' : c.lx, t: c.lt, d: c.ld ? 1 : 0 } : null, ts: c.lt != null ? c.lt : (c.created || 0) };
        if (c.type === 'p') {
          const p = P[c.id] || {}; v.name = p.al || p.name || ''; v.photo = ph(p.id, p.pv); v.num = p.id;
          v.on = !!(p.ps && p.mps && !p.blk && t - p.seen < ONLINE); v.blk = !!p.blk;
        } else { v.name = c.name; v.photo = gph(c.id, c.pv); v.count = c.n; }
        return v;
      });
      return out.sort((x, y) => y.ts - x.ts);
    }
    case 'chat': case 'add': {
      const n = norm(b.number);
      if (n === me) throw new E('Ese es tu propio número');
      const id = 'p_' + [me, n].sort().join('_'), ok = { sql: 'SELECT 1 FROM chaty_users WHERE id=?', args: [n] };
      const R = await db.batch([ok,
        { sql: "INSERT OR IGNORE INTO chaty_chats(id,type,created) SELECT ?,'p',? WHERE EXISTS(SELECT 1 FROM chaty_users WHERE id=?)", args: [id, now(), n] },
        { sql: 'INSERT OR IGNORE INTO chaty_members(chat,user) SELECT ?,? WHERE EXISTS(SELECT 1 FROM chaty_users WHERE id=?)', args: [id, me, n] },
        { sql: 'INSERT OR IGNORE INTO chaty_members(chat,user) SELECT ?,? WHERE EXISTS(SELECT 1 FROM chaty_users WHERE id=?)', args: [id, n, n] }], 'write');
      if (!R[0].rows.length) throw new E('Ese número no está en Chaty', 404);
      return { id };
    }
    case 'group': {
      const name = String(b.name || '').trim(); if (!name || name.length > 30) throw new E('Ponle nombre al grupo');
      const want = [...new Set([me, ...(Array.isArray(b.members) ? b.members : []).map(norm).filter(Boolean)])].slice(0, 100);
      const key = String(b.key || '').slice(0, 40);
      /* el id sale de la clave que genera el cliente: si se envía dos veces, es el MISMO grupo (arregla los grupos duplicados) */
      const id = 'g_' + (key ? crypto.createHash('sha1').update(me + ':' + key).digest('hex').slice(0, 12) : crypto.randomBytes(6).toString('hex'));
      if ((await q('SELECT 1 FROM chaty_chats WHERE id=?', [id])).length) return { id };
      const us = await q(`SELECT id,name FROM chaty_users WHERE id IN (${IN(want)})`, want);
      if (us.length < 2) throw new E('Elige al menos un contacto');
      const mine = us.find(u => u.id === me);
      const gpic = b.photo ? photo(b.photo) : null;
      try {
        await db.batch([
          { sql: "INSERT INTO chaty_chats(id,type,name,admin,created,photo,pv) VALUES(?,'g',?,?,?,?,?)", args: [id, name, me, now(), gpic, gpic ? now() : null] },
          ...us.map(u => ({ sql: 'INSERT INTO chaty_members(chat,user) VALUES(?,?)', args: [id, u.id] })),
          ...sys(id, `${mine.name} creó el grupo "${name}"`)], 'write');
      } catch (e) { if ((await q('SELECT 1 FROM chaty_chats WHERE id=?', [id])).length) return { id }; throw e; }
      waitUntil(pub(us.filter(u => u.id !== me).map(u => u.id), { t: 'c', c: id }));
      return { id };
    }
    case 'gadd': {
      const id = String(b.chat || ''), g = (await q("SELECT admin FROM chaty_chats WHERE id=? AND type='g'", [id]))[0];
      if (!g) throw new E('Grupo no encontrado', 404);
      if (g.admin !== me) throw new E('Solo el admin puede agregar gente', 403);
      const want = [...new Set((Array.isArray(b.members) ? b.members : []).map(norm).filter(Boolean))].slice(0, 50);
      const us = want.length ? await q(`SELECT id,name FROM chaty_users WHERE id IN (${IN(want)}) AND id NOT IN (SELECT user FROM chaty_members WHERE chat=?)`, [...want, id]) : [];
      if (!us.length) throw new E('No hay nadie nuevo para agregar');
      const mine = (await q('SELECT name FROM chaty_users WHERE id=?', [me]))[0];
      const mx = '(SELECT COALESCE(MAX(i),0) FROM chaty_msgs WHERE chat=?)';
      await db.batch([...us.map(u => ({ sql: `INSERT OR IGNORE INTO chaty_members(chat,user,rd,dl) VALUES(?,?,${mx},${mx})`, args: [id, u.id, id, id] })),
        ...sys(id, `${mine.name} añadió a ${us.map(u => u.name).join(', ')}`)], 'write');
      waitUntil(fan(id, me, { t: 'c' }).catch(() => {}));
      return { ok: 1 };
    }
    case 'gdel': {
      const id = String(b.chat || ''), n = norm(b.number) || me, g = (await q("SELECT admin FROM chaty_chats WHERE id=? AND type='g'", [id]))[0];
      if (!g) throw new E('Grupo no encontrado', 404);
      if (n !== me && g.admin !== me) throw new E('Solo el admin puede quitar gente', 403);
      const mem = (await q('SELECT user FROM chaty_members WHERE chat=? ORDER BY rowid', [id])).map(r => r.user);
      if (!mem.includes(me) || !mem.includes(n)) throw new E('No está en el grupo', 404);
      const nm = {}; (await q('SELECT id,name FROM chaty_users WHERE id IN (?,?)', [me, n])).forEach(u => nm[u.id] = u.name);
      const rest = mem.filter(u => u !== n);
      const st = [{ sql: 'DELETE FROM chaty_members WHERE chat=? AND user=?', args: [id, n] }, ...sys(id, n === me ? `${nm[me]} salió del grupo` : `${nm[me]} eliminó a ${nm[n]}`)];
      if (g.admin === n && rest.length) st.push({ sql: 'UPDATE chaty_chats SET admin=? WHERE id=?', args: [rest[0], id] });
      await db.batch(st, 'write');
      waitUntil(pub([...rest.filter(u => u !== me), n], { t: 'c', c: id }));
      return { ok: 1 };
    }
    case 'gname': {
      const id = String(b.chat || ''), name = String(b.name || '').trim(), g = (await q("SELECT admin FROM chaty_chats WHERE id=? AND type='g'", [id]))[0];
      if (!g) throw new E('Grupo no encontrado', 404);
      if (g.admin !== me) throw new E('Solo el admin puede cambiar el nombre', 403);
      if (!name || name.length > 30) throw new E('Ponle nombre al grupo');
      if (b.photo) await q('UPDATE chaty_chats SET name=?,photo=?,pv=? WHERE id=?', [name, photo(b.photo), now(), id]);
      else await q('UPDATE chaty_chats SET name=? WHERE id=?', [name, id]);
      waitUntil(fan(id, me, { t: 'c' }).catch(() => {}));
      return { ok: 1 };
    }

    /* ----- mensajes ----- */
    case 'msgs': {
      const id = String(b.chat || ''), s = Math.max(0, +b.since || 0), first = !s;
      const MC = 'm.i,m.f,m.x,m.t,m.r,m.d,m.e,m.qi,m.qf,m.qx,m.bl,(SELECT 1 FROM chaty_hidden h WHERE h.msg=m.i AND h.user=?) hid';
      const st = [
        { sql: 'SELECT 1 FROM chaty_members WHERE chat=? AND user=?', args: [id, me] },
        { sql: "SELECT v FROM chaty_meta WHERE k='rev'", args: [] },
        first ? { sql: `SELECT * FROM (SELECT ${MC} FROM chaty_msgs m WHERE m.chat=? AND (m.bl=0 OR m.f=?) ORDER BY m.i DESC LIMIT 200) ORDER BY i`, args: [me, id, me] }
              : { sql: `SELECT ${MC} FROM chaty_msgs m WHERE m.chat=? AND (m.bl=0 OR m.f=?) AND m.r>? ORDER BY m.i`, args: [me, id, me, s] },
        { sql: 'SELECT m.user,m.rd,m.dl,u.rr,u.ps,u.seen FROM chaty_members m JOIN chaty_users u ON u.id=m.user WHERE m.chat=?', args: [id] },
        { sql: 'SELECT owner,target FROM chaty_blocks WHERE (owner=? AND target IN (SELECT user FROM chaty_members WHERE chat=?)) OR (target=? AND owner IN (SELECT user FROM chaty_members WHERE chat=?))', args: [me, id, me, id] }];
      if (first) st.push(
        { sql: 'SELECT id,type,name,admin,created,pv FROM chaty_chats WHERE id=?', args: [id] },
        { sql: `SELECT u.id,u.name,u.pv,u.bio,(SELECT alias FROM chaty_alias a WHERE a.owner=? AND a.target=u.id) al,
            EXISTS(SELECT 1 FROM chaty_contacts c WHERE c.owner=? AND c.target=u.id) ct FROM chaty_members m JOIN chaty_users u ON u.id=m.user WHERE m.chat=?`, args: [me, me, id] });
      const R = (await db.batch(st, 'read')).map(r => r.rows);
      if (!R[0].length) throw new E('Chat no encontrado', 404);
      const msgs = [];
      for (const m of R[2]) {
        if (m.hid) { if (!first) msgs.push({ i: m.i, gone: 1 }); continue; }
        const o = { i: m.i, f: m.f, x: m.x, t: m.t, r: m.r };
        if (m.d) { o.d = 1; o.x = ''; } else { if (m.e) o.e = m.e; if (m.qi != null) o.q = { i: m.qi, f: m.qf, x: m.qx }; }
        msgs.push(o);
      }
      const my = R[3].find(r => r.user === me) || {}, oth = R[3].filter(r => r.user !== me), bs = R[4];
      const iBlock = bs.some(r => r.owner === me), blockedMe = bs.some(r => r.target === me);
      const r = { msgs, rev: R[1][0].v, cur: {
        rd: my.rr !== 0 && oth.length ? Math.min(...oth.map(o => o.rr !== 0 ? o.rd : 0)) : 0,
        dl: oth.length ? Math.min(...oth.map(o => o.dl)) : 0 }, blk: iBlock ? 1 : 0 };
      if (first) {
        const ch = R[5][0], mem = R[6], users = {};
        mem.forEach(u => users[u.id] = { id: u.id, name: u.al || u.name, photo: ph(u.id, u.pv), bio: u.bio || '', contact: !!u.ct });
        if (ch.type === 'p') {
          const p = mem.find(u => u.id !== me) || mem[0], o = oth[0];
          r.info = { id, type: 'p', name: users[p.id].name, photo: users[p.id].photo, num: p.id, bio: users[p.id].bio, contact: users[p.id].contact };
          r.pres = (my.ps !== 0 && o && o.ps !== 0 && !iBlock && !blockedMe) ? { on: now() - o.seen < ONLINE, seen: o.seen || 0 } : null;
        } else r.info = { id, type: 'g', name: ch.name, photo: gph(id, ch.pv), count: mem.length, members: mem.map(u => ({ ...users[u.id], admin: u.id === ch.admin })), created: ch.created, admin: ch.admin };
        r.users = users;
      } else if (oth.length === 1) {
        const o = oth[0]; r.pres = (my.ps !== 0 && o.ps !== 0 && !iBlock && !blockedMe) ? { on: now() - o.seen < ONLINE, seen: o.seen || 0 } : null;
      }
      return r;
    }
    case 'send': {
      const id = String(b.chat || ''), x = String(b.text || '').trim();
      const sticker = /^stk\|[^|\n]{0,30}\|[0-9]{0,20}\|data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x);
      const media = sticker || /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x);
      if (!x || (media ? x.length > 190000 : x.length > 2000)) throw new E('Mensaje vacío o muy largo');
      const [mem, ch, bs] = (await db.batch([
        { sql: 'SELECT user FROM chaty_members WHERE chat=?', args: [id] },
        { sql: 'SELECT type FROM chaty_chats WHERE id=?', args: [id] },
        { sql: 'SELECT owner,target FROM chaty_blocks WHERE (owner=? AND target IN (SELECT user FROM chaty_members WHERE chat=?)) OR (target=? AND owner IN (SELECT user FROM chaty_members WHERE chat=?))', args: [me, id, me, id] }], 'read')).map(r => r.rows);
      const users = mem.map(r => r.user);
      if (!users.includes(me)) throw new E('Chat no encontrado', 404);
      let bl = 0, to = users.filter(u => u !== me);
      if (ch[0] && ch[0].type === 'p') {
        if (bs.some(r => r.owner === me)) throw new E('Desbloquea a este contacto para escribirle');
        if (bs.some(r => r.target === me)) { bl = 1; to = []; }   // te bloqueó: tú lo ves enviado, él nunca lo recibe
      }
      const R = await db.batch([BUMP,
        { sql: `INSERT INTO chaty_msgs(chat,f,x,t,r,qi,qf,qx,bl) SELECT ?,?,?,?,${REV},q.i,q.f,CASE WHEN q.d=1 THEN '' WHEN q.x LIKE 'stk|%' THEN 'Sticker' WHEN q.x LIKE 'data:image/%' THEN '📷 Foto' ELSE substr(q.x,1,120) END,?
                FROM (SELECT 1) b LEFT JOIN chaty_msgs q ON q.i=? AND q.chat=? WHERE ${MEMBER}`, args: [id, me, x, now(), bl, +b.reply || 0, id, id, me] },
        { sql: 'SELECT i,f,x,t,r,qi,qf,qx FROM chaty_msgs WHERE i=last_insert_rowid()', args: [] }], 'write');
      if (!R[1].rowsAffected) throw new E('Chat no encontrado', 404);
      const m = R[2].rows[0], o = { i: m.i, f: m.f, x: m.x, t: m.t, r: m.r };
      if (m.qi != null) o.q = { i: m.qi, f: m.qf, x: m.qx };
      // quien escribe ya vio todo lo anterior: su propio mensaje marca el chat como leído para él
      await q('UPDATE chaty_members SET rd=MAX(rd,?),dl=MAX(dl,?) WHERE chat=? AND user=?', [m.i, m.i, id, me]).catch(() => {});
      if (to.length) {
        waitUntil(pub(to, { t: 'm', c: id }));
        const pushText = sticker ? 'Sticker' : media ? '📷 Foto' : x;
        waitUntil(notify(id, me, pushText).catch(e => console.error('push', e && e.message)));
        waitUntil(awNotify(id, me, pushText).catch(e => console.error('appwrite', e && e.message)));
      }
      waitUntil(botFan(id, me, o, x).catch(e => console.error('botFan', e && e.message)));
      if (!media) waitUntil(officialCmd(id, me, x).catch(e => console.error('officialCmd', e && e.message)));
      return { ok: 1, msg: o };
    }
    case 'read': {
      const id = String(b.chat || '');
      // 1) el último mensaje del chat  2) se marca todo hasta ahí como leído y entregado (cada ? lleva su valor)
      const top = (await q('SELECT COALESCE(MAX(i),0) m FROM chaty_msgs WHERE chat=?', [id]))[0].m;
      const R = await q('UPDATE chaty_members SET rd=MAX(rd,?),dl=MAX(dl,?) WHERE chat=? AND user=? AND (rd<? OR dl<?) RETURNING chat', [top, top, id, me, top, top]);
      if (R.length) waitUntil(fan(id, me, { t: 'rc' }).catch(() => {}));
      return { ok: 1 };
    }
    case 'readall': {   // marcar TODOS los chats como leídos
      const M = 'COALESCE((SELECT MAX(i) FROM chaty_msgs WHERE chat=chaty_members.chat),0)';
      const R = await q(`UPDATE chaty_members SET rd=MAX(rd,${M}),dl=MAX(dl,${M}) WHERE user=? AND (rd<${M} OR dl<${M}) RETURNING chat`, [me]);
      if (R.length) waitUntil(fan(R.map(r => r.chat), me, { t: 'rc' }).catch(() => {}));
      return { ok: 1, n: R.length };
    }
    case 'typing': {
      const id = String(b.chat || '');
      const o = await q('SELECT user FROM chaty_members WHERE chat=? AND user<>? AND EXISTS(SELECT 1 FROM chaty_members WHERE chat=? AND user=?)', [id, me, id, me]);
      if (o.length) waitUntil(pub(o.map(r => r.user), { t: 'ty', c: id, u: me }));
      return { ok: 1 };
    }
    case 'edit': {
      const x = String(b.text || '').trim(), ch = String(b.chat || '');
      if (!x || x.length > 2000) throw new E('Mensaje vacío o muy largo');
      const R = await db.batch([BUMP, { sql: `UPDATE chaty_msgs SET x=?,e=?,r=${REV} WHERE i=? AND chat=? AND f=? AND d=0 AND ?-t<=900 AND ${MEMBER}`, args: [x, now(), +b.id, ch, me, now(), ch, me] }], 'write');
      if (!R[1].rowsAffected) throw new E('Ya no se puede editar este mensaje');
      waitUntil(fan(ch, me, { t: 'u' }).catch(() => {}));
      return { ok: 1 };
    }
    case 'del': {
      const id = +b.id, ch = String(b.chat || '');
      if (b.mode === 'all') {
        const R = await db.batch([BUMP, { sql: `UPDATE chaty_msgs SET d=1,x='',qi=NULL,qf=NULL,qx=NULL,r=${REV} WHERE i=? AND chat=? AND f=? AND ?-t<=172800 AND ${MEMBER}`, args: [id, ch, me, now(), ch, me] }], 'write');
        if (!R[1].rowsAffected) throw new E('Ya no se puede eliminar para todos');
        waitUntil(fan(ch, me, { t: 'u' }).catch(() => {}));
      } else {
        await db.batch([BUMP,
          { sql: `INSERT OR IGNORE INTO chaty_hidden(msg,user) SELECT i,? FROM chaty_msgs WHERE i=? AND chat=? AND ${MEMBER}`, args: [me, id, ch, ch, me] },
          { sql: `UPDATE chaty_msgs SET r=${REV} WHERE i=? AND chat=? AND ${MEMBER}`, args: [id, ch, ch, me] }], 'write');
      }
      return { ok: 1 };
    }
    case 'ptoken': {   // el APK pide un token para abrir su sesión nativa en Appwrite
      const uid = 'u' + me, u = (await q('SELECT name FROM chaty_users WHERE id=?', [me]))[0];
      if (!u) throw new E('auth', 401);
      try { await AW('POST', '/users', { userId: uid, name: u.name }); } catch (e) { if (e.status !== 409) throw new E('Appwrite: ' + e.message, 502); }
      let t; try { t = await AW('POST', '/users/' + uid + '/tokens', { length: 64, expire: 300 }); } catch (e) { throw new E('Appwrite: ' + e.message, 502); }
      await q('INSERT OR IGNORE INTO chaty_apw(user,created) VALUES(?,?)', [me, now()]);
      return { userId: uid, secret: t.secret };
    }
    case 'apwoff':
      await q('DELETE FROM chaty_apw WHERE user=?', [me]);
      return { ok: 1 };
    case 'push': {
      const s = b.sub || {};
      if (!s.endpoint || !s.keys || !s.keys.p256dh || !s.keys.auth) throw new E('Suscripción inválida');
      await q('INSERT INTO chaty_push(endpoint,user,p256dh,auth,created) VALUES(?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET user=excluded.user,p256dh=excluded.p256dh,auth=excluded.auth', [s.endpoint, me, s.keys.p256dh, s.keys.auth, now()]);
      return { ok: 1 };
    }
    case 'unpush':
      await q('DELETE FROM chaty_push WHERE endpoint=? AND user=?', [String(b.endpoint || ''), me]);
      return { ok: 1 };
  }
  throw new E('Acción desconocida');
}

/* ---------- servidor ---------- */
const app = express();
app.disable('x-powered-by');
/* CORS: permite que la app dentro del APK (archivos locales) hable con este servidor. Se autentica con token, no con cookies. */
app.use((req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/p/')) {
    res.set({ 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Max-Age': '86400' });
    if (req.method === 'OPTIONS') return res.status(204).end();
  }
  next();
});

app.post('/api', express.json({ limit: '512kb' }), async (req, res) => {
  try {
    const b = req.body || {}, r = await act(b.a, b, sess(req));
    if (r && r.$cookie) { res.setHeader('Set-Cookie', r.$cookie); delete r.$cookie; }
    res.set('Cache-Control', 'no-store').json(r);
  } catch (e) {
    if (!e.code) console.error(e);
    const msg = e.code ? e.message : (!cfg.TURSO_TOKEN ? 'Falta el token de Turso en config.js' : 'Error del servidor');
    res.status(e.code || 500).set('Cache-Control', 'no-store').json({ err: msg });
  }
});

/* tiempo real: el navegador abre este SSE y el servidor lo conecta al canal de Upstash del usuario */
const STREAM_MS = 50000;
app.get('/api/stream', async (req, res) => {
  const me = sess(req); if (!me) return res.status(401).end();
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 1000\n\ndata: {"t":"hi"}\n\n');
  if (res.flush) res.flush();
  let sub, hb, to, done = false;
  const end = () => {
    if (done) return; done = true; clearInterval(hb); clearTimeout(to);
    try { sub && sub.unsubscribe(); } catch (e) {}
    try { res.end(); } catch (e) {}
  };
  req.on('close', end);
  try {
    sub = redis.subscribe('u:' + me);
    sub.on('message', d => {
      let m = d && d.message; if (m == null) return;
      if (typeof m !== 'string') m = JSON.stringify(m);
      try { res.write('data: ' + m + '\n\n'); } catch (e) { end(); }
    });
    sub.on('error', e => console.error('redis', e && e.message));
  } catch (e) { console.error('redis', e && e.message); }
  hb = setInterval(() => { try { res.write(': p\n\n'); } catch (e) { end(); } }, 8000);
  to = setTimeout(end, STREAM_MS);
  init().then(() => q('UPDATE chaty_users SET seen=? WHERE id=?', [now(), me])).catch(() => {});
});
/* Digital Asset Links: une la APK (TWA) con este sitio para que abra sin barra del navegador */
app.get('/.well-known/assetlinks.json', (req, res) => res.json(cfg.TWA_PACKAGE && cfg.TWA_SHA256 ? [{
  relation: ['delegate_permission/common.handle_all_urls'],
  target: { namespace: 'android_app', package_name: cfg.TWA_PACKAGE, sha256_cert_fingerprints: cfg.TWA_SHA256.split(',').map(x => x.trim()) }
}] : []));
app.get('/.well-known/assetlinks.json', (req, res) => {
  const ok = cfg.TWA_PACKAGE && cfg.TWA_SHA256;
  res.json(ok ? [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: cfg.TWA_PACKAGE, sha256_cert_fingerprints: [].concat(cfg.TWA_SHA256) } }] : []);
});
app.get('/join/:token', (req,res)=>res.redirect('/?invite='+encodeURIComponent(req.params.token)));
app.get('/api', (req, res) => res.json({ ok: 1, db: !!cfg.TURSO_TOKEN, push: !!vapidPub() }));

app.get('/p/:id', async (req, res) => {
  try {
    await init();
    const r = (await q('SELECT photo FROM chaty_users WHERE id=?', [norm(req.params.id)]))[0];
    const m = r && /^data:(image\/\w+);base64,(.+)$/.exec(r.photo || '');
    if (!m) return res.status(404).end();
    res.set({ 'Content-Type': m[1], 'Cache-Control': 'public, max-age=31536000, immutable' }).send(Buffer.from(m[2], 'base64'));
  } catch (e) { res.status(500).end(); }
});

app.get('/g/:id', async (req, res) => {
  try {
    await init();
    const r = (await q('SELECT photo FROM chaty_chats WHERE id=?', [String(req.params.id)]))[0];
    const m = r && /^data:(image\/\w+);base64,(.+)$/.exec(r.photo || '');
    if (!m) return res.status(404).end();
    res.set({ 'Content-Type': m[1], 'Cache-Control': 'public, max-age=31536000, immutable' }).send(Buffer.from(m[2], 'base64'));
  } catch (e) { res.status(500).end(); }
});

/* archivos de la página (planos, sin carpetas) */
const FILES = {
  '/index.html': [fs.readFileSync(path.join(__dirname, 'index.html')), 'text/html; charset=utf-8'],
  '/style.css': [fs.readFileSync(path.join(__dirname, 'style.css')), 'text/css; charset=utf-8'],
  '/app.js': [fs.readFileSync(path.join(__dirname, 'app.js')), 'application/javascript; charset=utf-8'],
  '/sw.js': [fs.readFileSync(path.join(__dirname, 'sw.js')), 'application/javascript; charset=utf-8'],
  '/manifest.webmanifest': [fs.readFileSync(path.join(__dirname, 'manifest.webmanifest')), 'application/manifest+json'],
  '/icon-192.png': [fs.readFileSync(path.join(__dirname, 'icon-192.png')), 'image/png'],
  '/icon-512.png': [fs.readFileSync(path.join(__dirname, 'icon-512.png')), 'image/png']
};
FILES['/'] = FILES['/index.html'];
app.get(Object.keys(FILES), (req, res) => {
  const [buf, type] = FILES[req.path];
  res.set({ 'Content-Type': type, 'Cache-Control': req.path === '/sw.js' ? 'no-cache' : 'public, max-age=0, s-maxage=30, must-revalidate' }).send(buf);
});

module.exports = app;
app._act = act;
app._sess = sess;
if (require.main === module) app.listen(process.env.PORT || 3000);
