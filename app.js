/* ============ utilidades ============ */
/* En la web (Vercel) API='' y se usa la misma dirección. Dentro del APK, api.js define window.CHATY_API con la dirección del servidor. */
const API=(window.CHATY_API||'').replace(/\/$/,'');
const TK=()=>{try{return localStorage.getItem('ctk')||''}catch(e){return''}};
const setTK=t=>{try{t?localStorage.setItem('ctk',t):localStorage.removeItem('ctk')}catch(e){}};
const U=p=>p&&p[0]=='/'?API+p:p;
const $=s=>document.querySelector(s);
const mk=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const ic=(n,c='')=>`<svg class="i ${c}"><use href="#i-${n}"/></svg>`;
const now=()=>Date.now()/1e3|0, fmt=n=>'+'+n;
const hm=t=>new Date(t*1e3).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
const same=(t,off=0)=>new Date(t*1e3).toDateString()==new Date(Date.now()-off*864e5).toDateString();
const dkey=t=>new Date(t*1e3).toDateString();
const dayLabel=t=>same(t)?'Hoy':same(t,1)?'Ayer':new Date(t*1e3).toLocaleDateString([],{weekday:'long',day:'numeric',month:'long'});
const listTime=t=>same(t)?hm(t):same(t,1)?'Ayer':new Date(t*1e3).toLocaleDateString([],{day:'numeric',month:'short'});
const seenTxt=t=>!t?'':same(t)?'últ. vez hoy a las '+hm(t):same(t,1)?'últ. vez ayer a las '+hm(t):'últ. vez el '+new Date(t*1e3).toLocaleDateString([],{day:'numeric',month:'short'});
const presTxt=p=>p?(p.on?'en línea':seenTxt(p.seen)):'';
const dt=t=>new Date(t*1e3).toLocaleDateString([],{day:'numeric',month:'long',year:'numeric'});
const pref=k=>{try{return localStorage.getItem(k)!=='0'}catch(e){return true}};
const accountKey=()=>TK()||'guest';
const savedKey=()=> 'chaty_saved_'+accountKey(), hiddenKey=()=> 'chaty_hidden_chats_'+accountKey(), stickersKey=()=> 'chaty_stickers_'+accountKey();
function localSaved(){try{return JSON.parse(localStorage.getItem(savedKey())||'[]')}catch(e){return []}}
function hiddenChats(){try{return JSON.parse(localStorage.getItem(hiddenKey())||'[]')}catch(e){return []}}
function localStickers(){try{return JSON.parse(localStorage.getItem(stickersKey())||'[]')}catch(e){return []}}
/* ---- stickers estilo WhatsApp: pequeños, creador solo en la información ---- */
const STKRE=/^stk\|([^|\n]{0,30})\|([0-9]{0,20})\|(data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$/;
const isStk=x=>typeof x==='string'&&x.startsWith('stk|'), isImg=x=>typeof x==='string'&&x.startsWith('data:image/');
function stkParse(x){const m=isStk(x)&&STKRE.exec(x);return m?{creator:m[1]||'Desconocido',creatorId:m[2],data:m[3]}:null}
const stkPack=(data,name,id)=>'stk|'+String(name||'').replace(/[|\r\n]/g,' ').trim().slice(0,30)+'|'+String(id||'').replace(/\D/g,'').slice(0,20)+'|'+data;
const prevText=x=>isStk(x)?'Sticker':isImg(x)?'📷 Foto':String(x||'');
function rememberSticker(data,creator,creatorId){const L=localStickers();if(L.some(x=>x.data===data))return 1;L.unshift({data,creator:creator||'Desconocido',creatorId:creatorId||'',created:now()});try{localStorage.setItem(stickersKey(),JSON.stringify(L.slice(0,40)))}catch(e){snack('No hay espacio para guardar más stickers');return 0}return 1}
function forgetSticker(data){try{localStorage.setItem(stickersKey(),JSON.stringify(localStickers().filter(x=>x.data!==data)))}catch(e){}}
function stickerInfo(st,after){sheet('Información del sticker',b=>{const im=mk('img','sticker-preview');im.src=st.data;im.alt='Sticker';
 b.append(im,mk('div','sticker-meta','Creado por '+(st.creatorId&&me&&st.creatorId==me.id?'ti':(st.creator||'Desconocido'))));
 const saved=localStickers().some(x=>x.data===st.data);
 b.append(saved?actBtn('trash','Quitar de mis stickers',()=>{forgetSticker(st.data);closeSheet();snack('Sticker quitado');after&&after()},1):actBtn('smile','Agregar a mis stickers',()=>{if(rememberSticker(st.data,st.creator,st.creatorId)){closeSheet();snack('Sticker agregado a Mis stickers');after&&after()}}),
  actBtn('send','Reenviar',()=>forwardMessage({x:stkPack(st.data,st.creator,st.creatorId),i:0,f:me.id,t:now()})))})}

const setPref=(k,v)=>{try{localStorage.setItem(k,v?'1':'0')}catch(e){}};
function bars(){try{const P=NP();if(!P)return;const d=document.documentElement.dataset.theme!='light';const r=P.setBars({color:d?'#0c0922':'#ffffff',dark:d});r&&r.catch&&r.catch(()=>{})}catch(e){}}
function theme(t){const mode=t||'system',actual=mode==='system'?(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):mode;document.documentElement.dataset.theme=actual;bars();try{localStorage.setItem('ct',mode)}catch(e){}const th=$('#th1');if(th)th.innerHTML=ic(actual==='dark'?'sun':'moon');const tc=document.querySelector('meta[name=theme-color]');tc&&tc.setAttribute('content',actual==='dark'?'#05030f':'#f3f1fb')}
function wall(w){try{localStorage.setItem('cw',w)}catch(e){}document.documentElement.dataset.wall=w}
let me,chats=[],cur=null,CT=[],pickN=null,ST={},ctx=null,tn=0,lastL='',pbusy=0,live=0,es,firstLoad=1,filt='all',qry='',CON=null,lastTy=0,pushOn=false;
function shrink(file,S=256){return new Promise(ok=>{const im=new Image();im.onload=()=>{const c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d'),m=Math.min(im.width,im.height);x.drawImage(im,(im.width-m)/2,(im.height-m)/2,m,m,0,0,S,S);ok(c.toDataURL('image/jpeg',.82))};im.onerror=()=>ok('');im.src=URL.createObjectURL(file)})}
async function api(a,d={}){try{const o={a};for(const k in d)o[k]=d[k] instanceof File?await shrink(d[k]):d[k];
 const H={'Content-Type':'application/json'},t=TK();if(t)H.Authorization='Bearer '+t;
 const r=await fetch(API+'/api',{method:'POST',headers:H,body:JSON.stringify(o)});const j=await r.json();
 if(j&&j.token)setTK(j.token);if(a=='logout')setTK('');if(r.status==401){setTK('');if(me)location.reload()}return j}catch(e){return{err:'Sin conexión'}}}
const cols=['#ff7a59','#7c4dff','#ec4899','#3b82f6','#f59e0b','#06b6d4','#a855f7','#ef4444'];
const hue=id=>[...String(id)].reduce((a,c)=>a+c.charCodeAt(0),0);
function av(u,cls=''){if(u.photo){const i=document.createElement('img');i.src=U(u.photo);i.className='av '+cls;return i}
 const d=mk('div','av '+cls);d.style.background=cols[hue(u.id)%cols.length];d.style.backgroundImage='linear-gradient(160deg,#ffffff40,#00000030)';d.textContent=([...(u.name||'?')][0]||'?').toUpperCase();return d}
function avd(u,cls,on){const w=mk('span','avw');w.append(av(u,cls));if(on)w.append(mk('i','dot'));return w}
/* ---- emojis estilo iPhone: nativos en Apple, imágenes Apple en el resto ---- */
const APPLE=/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
const ER=/\p{Extended_Pictographic}(?:\uFE0F|[\u{1F3FB}-\u{1F3FF}]|\u200D\p{Extended_Pictographic}\uFE0F?)*|\p{Regional_Indicator}{2}/gu;
const EH=['https://cdnjs.cloudflare.com/ajax/libs/emoji-datasource-apple/15.0.1/img/apple/64/','https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.0.1/img/apple/64/'];
function emUrls(ch){const cp=[...ch].map(c=>c.codePointAt(0).toString(16).padStart(4,'0')),a=cp.join('-'),b=cp.filter(x=>x!='fe0f').join('-'),N=[...new Set([a,b+'-fe0f',b])];return EH.flatMap(h=>N.map(n=>h+n+'.png'))}
function emImg(ch){const L=emUrls(ch);let k=0;const i=document.createElement('img');i.className='em';i.alt=ch;i.draggable=false;i.decoding='async';i.onerror=()=>{if(++k<L.length)i.src=L[k];else i.replaceWith(ch)};i.src=L[0];return i}
function rich(e,t){e.textContent='';if(APPLE){e.textContent=t;return}let p=0;for(const m of t.matchAll(ER)){if(m.index>p)e.append(t.slice(p,m.index));e.append(emImg(m[0]));p=m.index+m[0].length}if(p<t.length)e.append(t.slice(p))}
const EC=['😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 🤥 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🥵 🥶 🥴 😵 🤯 🤠 🥳 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿 💀 💩 🤡 👻 👽 🤖',
'👍 👎 👌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 🤝 🙏 👏 🙌 👐 🤲 💪 ✍️ 🤳 💅 👀 👅 👄 🧠 👶 👦 👧 👨 👩 🧑 👴 👵',
'❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💯 ✨ 🔥 ⭐ 🌟 💫 💥 💢 💤 🎉 🎊 ✅ ❌ ❓ ❗ ⚡ 🌈',
'🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🐦 🦆 🦉 🐺 🐴 🦄 🐝 🦋 🐢 🐍 🐙 🐬 🐳 🦈 🌸 🌹 🌻 🌴 🍀',
'🍎 🍌 🍉 🍇 🍓 🍒 🍑 🥭 🍍 🥑 🍅 🌽 🥕 🍞 🧀 🍗 🍔 🍟 🍕 🌭 🌮 🍿 🍩 🍪 🎂 🍰 🍫 🍬 🍭 ☕ 🍺 🍷 🥤 🍹',
'⚽ 🏀 🏈 ⚾ 🎾 🏐 🎮 🎯 🎵 🎶 🎤 🎧 📱 💻 📷 🎬 📚 ✏️ 💡 🔑 🎁 💰 💎 🚗 ✈️ 🚀 🏠 ⌚ 📞 🔔'];
const ET=['😀','👍','❤️','🐶','🍎','⚽'];
const sendState=()=>$('#bar').classList.toggle('has',!!$('#mi').value.trim());
function ePick(k){const g=$('#egrid');g.innerHTML='';g.scrollTop=0;EC[k].split(' ').forEach(ch=>{const b=mk('button');b.type='button';b.dataset.e=ch;rich(b,ch);g.append(b)});[...$('#etabs').children].forEach((x,i)=>x.classList.toggle('on',i==k))}
let EM='e';
function sPick(){const g=$('#egrid');g.innerHTML='';g.scrollTop=0;g.classList.add('stk');$('#etabs').classList.add('hidden');const add=mk('button','sti add');add.type='button';add.dataset.plus=1;add.title='Crear sticker';add.innerHTML=ic('plus');g.append(add);localStickers().forEach((st,i)=>{const b=mk('button','sti'),im=mk('img');b.type='button';b.dataset.s=i;im.src=st.data;im.alt='Sticker';im.loading='lazy';b.append(im);g.append(b)})}
function eMode(m){EM=m;[...$('#emode').children].forEach(x=>x.classList.toggle('on',x.dataset.m==m));if(m=='s')sPick();else{$('#egrid').classList.remove('stk');$('#etabs').classList.remove('hidden');ePick(0)}}
function eInit(){const t=$('#etabs');ET.forEach((ch,k)=>{const b=mk('button');b.type='button';rich(b,ch);b.onclick=()=>ePick(k);t.append(b)});
 $('#egrid').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.plus){$('#stickerFile').click();return}if(b.dataset.s!==undefined){const st=localStickers()[+b.dataset.s];if(st&&cur){$('#emo').classList.add('hidden');sendRaw(stkPack(st.data,st.creator,st.creatorId))}return}const i=$('#mi'),s=i.selectionStart??i.value.length;i.setRangeText(b.dataset.e,s,i.selectionEnd??s,'end');sendState()};
 $('#mi').oninput=()=>{sendState();if(cur&&$('#mi').value&&Date.now()-lastTy>2500){lastTy=Date.now();api('typing',{chat:cur})}};
 $('#eb').onclick=()=>{const p=$('#emo');p.classList.toggle('hidden');if(!p.classList.contains('hidden')){if(EM=='s')sPick();else if(!$('#egrid').children.length)ePick(0)}};
 [...$('#emode').children].forEach(x=>x.onclick=()=>eMode(x.dataset.m))}

/* ============ avisos dentro de la página (sin depender de push) ============ */
let AC;document.addEventListener('pointerdown',()=>{try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();AC.state=='suspended'&&AC.resume()}catch(e){}},{passive:true});
function blip(){if(!pref('cs')||!AC)return;try{const t=AC.currentTime,o=AC.createOscillator(),g=AC.createGain();o.type='sine';o.frequency.setValueAtTime(740,t);o.frequency.exponentialRampToValueAtTime(1180,t+.09);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.16,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.26);o.connect(g);g.connect(AC.destination);o.start(t);o.stop(t+.27)}catch(e){}}
function dropToast(el,ms){setTimeout(()=>{el.classList.add('out');setTimeout(()=>el.remove(),260)},ms)}
function snack(t){const el=mk('div','toast snk',t);$('#toasts').append(el);dropToast(el,2600)}
function toast(c){if(!pref('cb'))return;const T=$('#toasts');T.querySelectorAll(`[data-c="${c.id}"]`).forEach(x=>x.remove());[...T.querySelectorAll('.toast:not(.snk)')].slice(0,-2).forEach(x=>x.remove());
 const el=mk('div','toast'),i=mk('div','i2'),l=c.last||{},pre=c.type=='g'&&l.fn?l.fn+': ':'';el.dataset.c=c.id;
 const t=mk('span');rich(t,pre+prevText(l.x));i.append(mk('b','',c.name),t);el.append(av(c),i);el.onclick=()=>{el.remove();closeSheet();openChat(c.id)};T.append(el);dropToast(el,5000);
 blip();try{navigator.vibrate&&navigator.vibrate(40)}catch(e){}}
/* Quita de la barra del teléfono las notificaciones de chats que ya no tienen mensajes sin leer */
const VER='1.3.0';
/* mensajes sin leer reales: si lo último del chat lo escribí yo, ya lo vi todo */
const unr=c=>c.last&&me&&c.last.f==me.id?0:(c.un||0);
function navSync(){document.querySelectorAll('#bnav button').forEach(b=>b.classList.toggle('on',b.dataset.t=='g'?filt=='g':b.dataset.t=='all'?filt!='g':false))}
async function readAll(){closeSheet();const r=await api('readall');if(r&&r.err){await Promise.all(chats.filter(c=>c.un).map(c=>api('read',{chat:c.id})))}await loadChats(1);snack('Todo marcado como leído')}
let rdT=0;function ensureRead(){if(!cur||document.hidden||!me)return;const c=chats.find(x=>x.id==cur);if(!c||!c.un||Date.now()-rdT<3000)return;rdT=Date.now();api('read',{chat:cur}).then(()=>loadChats(1))}
function notifSync(){if(document.hidden||!me)return;const keep=chats.filter(c=>unr(c)>0).map(c=>String(c.id));
 try{const P=NP();P&&P.syncNotifs&&P.syncNotifs({keep}).catch(()=>{})}catch(e){}
 try{navigator.serviceWorker&&navigator.serviceWorker.getRegistration().then(r=>r&&r.getNotifications().then(ns=>ns.forEach(n=>{if(!keep.includes(String(n.tag)))n.close()}))).catch(()=>{})}catch(e){}}
function badge(){notifSync();const n=chats.reduce((a,c)=>a+unr(c),0);document.title=(n?`(${n}) `:'')+'Chaty';try{n?navigator.setAppBadge&&navigator.setAppBadge(n):navigator.clearAppBadge&&navigator.clearAppBadge()}catch(e){}
 $('#hsub').textContent=!live?'Conectando…':n?n+(n==1?' mensaje sin leer':' mensajes sin leer'):'Todo al día'}

/* ============ login / registro ============ */
function showAuth(r){$('#splash').classList.add('hidden');$('#app').classList.add('hidden');$('#auth').classList.remove('hidden');$('#fl').classList.toggle('hidden',r);$('#fr').classList.toggle('hidden',!r)}
$('#go-r').onclick=()=>showAuth(1);$('#go-l').onclick=()=>showAuth(0);$('#go-b').onclick=()=>showAuth(0);
$('#fl').onsubmit=async e=>{e.preventDefault();const r=await api('login',{number:$('#ln').value,pass:$('#lp').value});r.err?$('#le').textContent=r.err:start()};
$('#rp').onchange=e=>{const f=e.target.files[0];if(f){const i=mk('img','av');i.src=URL.createObjectURL(f);$('#pvw').replaceWith(i);i.id='pvw'}};
async function genNums(){pickN=null;const n=await api('numbers',{cc:$('#rc').value});const c=$('#chips');c.innerHTML='';if(!Array.isArray(n))return;n.forEach(x=>{const b=mk('button','chip',fmt(x));b.type='button';b.onclick=()=>{pickN=x;[...c.children].forEach(y=>y.classList.remove('on'));b.classList.add('on')};c.append(b)})}
$('#rn').onclick=genNums;$('#rc').onchange=genNums;
$('#fr').onsubmit=async e=>{e.preventDefault();if(!pickN)return $('#re').textContent='Elige un número de la lista';
 const d={number:pickN,name:$('#rname').value,pass:$('#rpass').value};const f=$('#rp').files[0];if(f)d.photo=f;
 const r=await api('register',d);r.err?$('#re').textContent=r.err:start()};
async function loadCountries(){if(CT.length)return;const r=await api('countries');if(!Array.isArray(r))return;CT=r;$('#rc').innerHTML=CT.map(c=>`<option value="${c.code}">${c.name} (+${c.dial})</option>`).join('');await genNums()}
async function start(){loadCountries();const m=await api('me');if(m.err)return showAuth(0);me=m;
 $('#auth').classList.add('hidden');$('#app').classList.remove('hidden');$('#splash').classList.add('hidden');head();await loadChats(1);await refreshStatuses();firstLoad=0;rt();pushInit();api('ping');setTimeout(askPush,2500);nativePush();setTimeout(askPush,2500);
 const inv=new URLSearchParams(location.search).get('invite');if(inv){const inf=await api('invite_info',{token:inv});if(!inf.err){sheet('Invitación a grupo',b=>{b.append(mk('div','sub',inf.name+' · '+inf.count+' participantes'));const j=mk('button','btn','Unirme');j.onclick=async()=>{const z=await api('invite_join',{token:inv});if(z.err)return snack(z.err);closeSheet();history.replaceState(null,'','/');await loadChats(1);openChat(z.id)};b.append(j)})}}const c=new URLSearchParams(location.search).get('chat');if(c){try{history.replaceState(null,'','/')}catch(e){}openChat(c)}}
function head(){$('#prof').replaceChildren(av(me))}

/* ============ notificaciones del sistema (opcional) ============ */
const u8=k=>Uint8Array.from(atob(k.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-k.length%4)%4)),c=>c.charCodeAt(0));
const info=t=>sheet('Aviso',b=>{b.append(mk('div','sub',t));const x=mk('button','btn','Entendido');x.onclick=closeSheet;b.append(x)});
async function subscribe(key){const reg=await navigator.serviceWorker.ready;let s=await reg.pushManager.getSubscription();
 if(s){const cur=s.options&&s.options.applicationServerKey,want=u8(key);if(cur&&(cur.byteLength!=want.length||new Uint8Array(cur).some((v,i)=>v!=want[i]))){await s.unsubscribe();s=null}}
 if(!s)s=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:u8(key)});await api('push',{sub:s.toJSON()})}
const pushOK=()=>!API&&'Notification' in window&&'serviceWorker' in navigator&&'PushManager' in window;
function pushInit(){if(!pushOK())return;pushOn=Notification.permission==='granted';if(pushOn)api('vapid').then(k=>k.key&&subscribe(k.key)).catch(()=>{})}
function askPush(){if(!me||!pushOK()||Notification.permission!=='default'||!$('#modal').classList.contains('hidden'))return;try{if(localStorage.getItem('cpa'))return;localStorage.setItem('cpa','1')}catch(e){}
 sheet('Activar notificaciones',b=>{b.append(mk('div','sub','Para enterarte de tus mensajes aunque tengas Chaty cerrado.'));const y=mk('button','btn','Activar'),n=mk('button','btn ghost','Ahora no');y.onclick=async()=>{closeSheet();await enablePush()};n.onclick=closeSheet;b.append(y,n)})}
async function enablePush(){try{
 if(!pushOK())return info(/iPhone|iPad|iPod/.test(navigator.userAgent)?'En iPhone: toca Compartir > Añadir a pantalla de inicio y abre Chaty desde ahí.':'Tu navegador no admite notificaciones del sistema. Los avisos dentro de la app sí funcionan.');
 const k=await api('vapid');if(!k.key)return info('El servidor no tiene las llaves de notificaciones del sistema. Los avisos dentro de la app funcionan igual.');
 const p=await Notification.requestPermission();if(p!=='granted')return info('Permiso denegado. Actívalo desde los ajustes del navegador para este sitio.');
 await subscribe(k.key);pushOn=true;return true}catch(e){info('No se pudo activar: '+e.message)}}
function askPush(){let seen;try{seen=localStorage.getItem('cpa')}catch(e){}if(seen||!pushOK()||Notification.permission!=='default')return;const mark=()=>{try{localStorage.setItem('cpa','1')}catch(e){}};
 sheet('Activar notificaciones',b=>{b.append(mk('div','sub','Así te avisamos de cada mensaje aunque tengas Chaty cerrado.'));const y=mk('button','btn','Activar'),n=mk('button','btn ghost','Ahora no');
  y.onclick=async()=>{mark();closeSheet();if(await enablePush())snack('Notificaciones activadas')};n.onclick=()=>{mark();closeSheet()};b.append(y,n)})}
/* ============ APK nativo: Appwrite Push (plugin Capacitor "AppwritePush") ============ */
const NP=()=>{try{const C=window.Capacitor;if(!C||!C.isNativePlatform||!C.isNativePlatform())return null;return(C.Plugins&&C.Plugins.AppwritePush)||C.registerPlugin('AppwritePush')}catch(e){return null}};
let npBound=0,npOK=false;
/* Pide el permiso de notificaciones del teléfono. manual=1 → siempre intenta y, si está bloqueado, lleva a los ajustes. */
async function ensureNotif(manual){const P=NP();if(!P)return true;
 try{let s=await P.notifStatus();if(s.enabled){npOK=true;return true}
  let asked='';try{asked=localStorage.getItem('cna')}catch(e){}
  if(!manual&&asked)return false;
  try{localStorage.setItem('cna','1')}catch(e){}
  s=await P.requestNotif();npOK=!!s.enabled;if(npOK)return true;
  if(manual)notifBlocked();else snack('Notificaciones desactivadas. Actívalas en Mi perfil.');
  return false}catch(e){return false}}
function notifBlocked(){sheet('Notificaciones desactivadas',b=>{b.append(mk('div','sub','Para que Chaty te avise de los mensajes aunque esté cerrada, activa las notificaciones en los ajustes del teléfono.'));
 const y=mk('button','btn','Abrir ajustes'),n=mk('button','btn ghost','Ahora no');y.onclick=()=>{closeSheet();try{NP().openNotifSettings().catch(()=>{})}catch(e){}};n.onclick=closeSheet;b.append(y,n)})}
/* Pantallita al iniciar sesión: si las notificaciones están apagadas, manda a los ajustes del teléfono. */
let npWait=0;
async function notifScreen(){const P=NP();if(!P)return;
 try{const s=await P.notifStatus();if(s.enabled){npOK=true;return}
  sheet('Activar notificaciones',b=>{b.append(mk('div','big','🔔'),mk('div','sub','Activa las notificaciones de Chaty para enterarte de tus mensajes aunque tengas la app cerrada.'));
   const y=mk('button','btn','Activar'),n=mk('button','btn ghost','Ahora no');
   y.onclick=()=>{npWait=1;closeSheet();P.openNotifSettings().catch(()=>{})};n.onclick=closeSheet;b.append(y,n)})}catch(e){}}
document.addEventListener('visibilitychange',async()=>{if(document.hidden||!npWait||!NP())return;
 try{const s=await NP().notifStatus();if(s.enabled){npWait=0;npOK=true;snack('Notificaciones activadas');nativePush()}}catch(e){}});
async function nativePush(){const P=NP();if(!P||!me)return;bars();notifScreen();
 try{
  if(!npBound){npBound=1;
   P.addListener('notificationOpened',e=>{const d=(e&&e.data)||{};if(d.chat)openChat(d.chat)});   // tap en la notificación → abre ese chat
   P.addListener('notificationReceived',()=>loadChats());
   P.addListener('pushError',e=>console.warn('push',e&&e.message))}
  const st=await P.isSignedIn();
  if(!st.signedIn||st.userId!=='u'+me.id){const t=await api('ptoken');if(t.err)throw new Error(t.err);await P.signInToken({userId:t.userId,secret:t.secret})}
  await P.subscribe();
  await P.setForeground({enabled:pref('cf')});
 }catch(e){snack('Notificaciones: '+(e&&e.message||e))}}
if(!API&&'serviceWorker' in navigator&&/^https?:/.test(location.protocol)){navigator.serviceWorker.register('/sw.js').catch(()=>{});navigator.serviceWorker.addEventListener('message',e=>{if(e.data&&e.data.chat&&me)openChat(e.data.chat)})}

/* ============ tiempo real (Upstash → SSE) ============ */
function rt(){try{es&&es.close()}catch(e){}es=new EventSource(API+'/api/stream'+(TK()?'?t='+encodeURIComponent(TK()):''));
 es.onopen=()=>{live=1;badge();sync()};es.onerror=()=>{live=0;badge()};
 es.onmessage=e=>{let d;try{d=JSON.parse(e.data)}catch(x){return}onEv(d)}}
function sync(){loadChats();poll()}
function onEv(d){
 if(d.t=='m'){loadChats();if(d.c==cur)poll()}
 else if(d.t=='u'){loadChats();if(d.c==cur)poll()}
 else if(d.t=='rc'){if(d.c==cur)poll()}
 else if(d.t=='status'){refreshStatuses()}
 else if(d.t=='c'){loadChats(1);if(d.c==cur){const S=ST[d.c];if(S){S.rev=0;S.ready=0;poll()}}}
 else if(d.t=='ty'&&d.c==cur){const S=ST[cur];if(S){S.ty={u:d.u,t:Date.now()};hdr(S);setTimeout(()=>ST[cur]===S&&hdr(S),4600)}}}
(function tick(){if(me){loadChats();poll()}setTimeout(tick,live?20000:3000)})();
setInterval(()=>{if(me&&!document.hidden){api('ping');if(cur)poll()}},20000);
document.addEventListener('visibilitychange',()=>{if(!me)return;if(document.hidden)api('ping',{away:1});else{api('ping');poll();loadChats()}});

/* ============ estados estilo WhatsApp ============ */
let STATUS=[],statusGroups=[],statusViewerItems=[],statusViewerIndex=0,statusTimer=null,statusStarted=0,statusDuration=5000,statusPaused=false,statusPausedAt=0,statusObjectUrl=null,statusVideo=null;
function groupStatuses(rows){const groups=[];rows.forEach(x=>{let g=groups.find(y=>y.user===x.user);if(!g){g={user:x.user,name:x.name,photo:x.photo,verified:x.verified,items:[]};groups.push(g)}g.items.push(x)});groups.forEach(g=>g.items.sort((a,b)=>a.created-b.created));return groups}
async function refreshStatuses(){const r=await api('statuses');if(!Array.isArray(r))return;STATUS=r;statusGroups=groupStatuses(r);if(!$('#statusPage').classList.contains('hidden'))renderStatusList()}
function statusUpload(file){return new Promise(resolve=>{const v=document.createElement('video');v.preload='metadata';v.onloadedmetadata=()=>{URL.revokeObjectURL(v.src);resolve(v.duration)};v.onerror=()=>resolve(0);v.src=URL.createObjectURL(file)})}
function uploadProgress(percent,label){$('#statusUploadPct').textContent=Math.round(percent)+'%';$('#statusUploadBar').style.width=Math.max(0,Math.min(100,percent))+'%';$('#statusUploadLabel').textContent=label||'Subiendo…'}
async function publishStatus(kind,text,file){let mime='',chunks=[];if(file){if(file.size>18*1024*1024)return snack('El archivo supera el límite de 18 MB');mime=file.type;if(kind==='video'){const duration=await statusUpload(file);if(!duration||duration>60.05)return snack('El vídeo debe durar como máximo 1 minuto')}}
 const overlay=$('#statusUpload');overlay.classList.remove('hidden');uploadProgress(0,'Preparando publicación…');
 try{
  if(file){const buf=await file.arrayBuffer(),bytes=new Uint8Array(buf);for(let i=0;i<bytes.length;i+=180000){let bin='';for(let j=i;j<Math.min(i+180000,bytes.length);j++)bin+=String.fromCharCode(bytes[j]);chunks.push(btoa(bin))}}
  const r=await api('status_create',{kind,text,mime,chunks:chunks.length});if(r.err)throw new Error(r.err);
  if(chunks.length){for(let i=0;i<chunks.length;i++){const u=await api('status_part',{id:r.id,part:i,data:chunks[i]});if(u.err){await api('status_delete',{id:r.id});throw new Error('No se pudo subir el archivo: '+u.err)}uploadProgress((i+1)/chunks.length*95,'Subiendo archivo · '+(i+1)+' de '+chunks.length)}}
  uploadProgress(98,'Finalizando publicación…');const done=await api('status_finish',{id:r.id});if(done.err)throw new Error(done.err);uploadProgress(100,'Estado publicado');await new Promise(ok=>setTimeout(ok,350));overlay.classList.add('hidden');snack('Estado publicado');await refreshStatuses();openStatusPage();
 }catch(e){overlay.classList.add('hidden');snack(e.message||'No se pudo publicar el estado')}
}
function createStatus(){sheet('Crear estado',b=>{const t=mk('textarea','status-text');t.placeholder='¿Qué estás pensando?';t.maxLength=700;const photo=mk('button','btn ghost','Publicar foto o vídeo');photo.type='button';const send=mk('button','btn','Publicar texto');send.onclick=async()=>{if(!t.value.trim())return snack('Escribe algo primero');const value=t.value.trim();closeSheet();await publishStatus('text',value)};photo.onclick=()=>{const f=mk('input');f.type='file';f.accept='image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime';f.onchange=async()=>{const file=f.files[0];if(!file)return;const kind=file.type.startsWith('video/')?'video':'image';closeSheet();await publishStatus(kind,'',file)};f.click()};b.append(t,send,photo)})}
function statusDataUrl(st){return api('status_data',{id:st.id}).then(r=>{if(r.err)throw new Error(r.err);const bin=atob(r.parts.join('')),bytes=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);return URL.createObjectURL(new Blob([bytes],{type:st.mime||'application/octet-stream'}))})}
function renderStatusList(){const list=$('#statusList');list.innerHTML='';const mine=statusGroups.find(g=>g.user===me.id);const own=mk('button','status-row own');const ownAv=av({id:me.id,name:me.name,photo:me.photo},'status-row-avatar');own.append(ownAv);const ownInfo=mk('span','status-row-info');ownInfo.append(mk('b','', 'Mi estado'),mk('small','',mine?mine.items.length+' actualización'+(mine.items.length===1?'':'es'):'Toca para añadir una actualización'));own.append(ownInfo);const plus=mk('span','status-row-plus','+');own.append(plus);own.onclick=()=>mine?openStatusViewer(mine.items,0):createStatus();list.append(own);
 const others=statusGroups.filter(g=>g.user!==me.id);if(others.length){list.append(mk('div','status-section-title','ACTUALIZACIONES RECIENTES'));others.forEach(g=>{const row=mk('button','status-row'),a=av({id:g.user,name:g.name,photo:g.photo},'status-row-avatar');a.classList.add(g.items.some(x=>!x.viewed)?'unseen':'seen');const info=mk('span','status-row-info');info.append(mk('b','',g.name+(g.verified?' ✓':'')),mk('small','',listTime(g.items[g.items.length-1].created)));const preview=mk('span','status-row-preview');const last=g.items[g.items.length-1];if(last.kind==='text'){preview.textContent=last.text||'Estado de texto'}else{preview.textContent=last.kind==='video'?'Vídeo':'Foto';preview.classList.add('media-preview')}
 row.append(a,info,preview);row.onclick=()=>openStatusViewer(g.items,0);list.append(row);if(last.kind!=='text')loadStatusThumb(last,preview)})}else list.append(mk('div','status-empty','Todavía no hay actualizaciones recientes.'))}
async function loadStatusThumb(st,el){try{const url=await statusDataUrl(st);if(!el.isConnected){URL.revokeObjectURL(url);return}if(st.kind==='video'){const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='metadata';v.src=url;v.onloadeddata=()=>{try{const c=document.createElement('canvas');c.width=120;c.height=120;const ctx=c.getContext('2d'),scale=Math.max(120/v.videoWidth,120/v.videoHeight),w=v.videoWidth*scale,h=v.videoHeight*scale;ctx.drawImage(v,(120-w)/2,(120-h)/2,w,h);el.textContent='';const im=mk('img');im.src=c.toDataURL('image/jpeg',.7);el.append(im,mk('i','thumb-play','▶'))}catch(e){el.textContent='Vídeo'}URL.revokeObjectURL(url)};v.onerror=()=>{el.textContent='Vídeo';URL.revokeObjectURL(url)}}else{el.textContent='';const im=mk('img');im.src=url;el.append(im)}}catch(e){}}
function openStatusPage(){if(cur)leaveView();$('#statusPage').classList.remove('hidden');$('#bnav button').forEach(b=>b.classList.toggle('on',b.dataset.t==='status'));renderStatusList()}
function closeStatusPage(){if(!$('#statusViewer').classList.contains('hidden'))closeStatusViewer();$('#statusPage').classList.add('hidden');$('#bnav button').forEach(b=>b.classList.toggle('on',b.dataset.t==='all'))}
function stopStatusTimer(){if(statusTimer){clearInterval(statusTimer);statusTimer=null}if(statusVideo){statusVideo.pause();statusVideo=null}if(statusObjectUrl){URL.revokeObjectURL(statusObjectUrl);statusObjectUrl=null}}
function closeStatusViewer(){stopStatusTimer();$('#statusViewer').classList.add('hidden');statusPaused=false}
function statusProgress(p){const bars=$$('#svProgress .sv-seg i');bars.forEach((x,i)=>x.style.width=(i<statusViewerIndex?100:i===statusViewerIndex?p:0)+'%')}
function $$(s){return [...document.querySelectorAll(s)]}
async function openStatusViewer(items,index=0){statusViewerItems=items;statusViewerIndex=index;$('#statusViewer').classList.remove('hidden');await renderStatusViewer()}
async function renderStatusViewer(){stopStatusTimer();statusPaused=false;const st=statusViewerItems[statusViewerIndex];if(!st)return closeStatusViewer();$('#svProgress').innerHTML='';statusViewerItems.forEach(()=>{const seg=mk('span','sv-seg');seg.append(mk('i'));$('#svProgress').append(seg)});$('#svName').textContent=st.name+(st.verified?' ✓':'');$('#svTime').textContent=new Date(st.created*1000).toLocaleString();$('#svAvatar').innerHTML='';$('#svAvatar').append(av({id:st.user,name:st.name,photo:st.photo},'sv-avatar-img'));$('#svMore').classList.toggle('hidden',!st.mine);$('#svMore').onclick=()=>{const actions=mk('div');const viewers=actBtn('eye','Visto por '+st.views,async()=>{const r=await api('status_viewers',{id:st.id});sheet('Visto por',box=>{(r||[]).forEach(u=>{const row=mk('div','status-viewer-row');row.append(av({id:u.id,name:u.name,photo:u.photo}),mk('span','',u.name||u.id),mk('small','',hm(u.seen)));box.append(row)})})});const del=actBtn('trash','Eliminar estado',async()=>{await api('status_delete',{id:st.id});closeSheet();const left=statusViewerItems.filter(x=>x.id!==st.id);if(left.length){statusViewerItems=left;statusViewerIndex=Math.min(statusViewerIndex,left.length-1);renderStatusViewer()}else{closeStatusViewer();refreshStatuses();renderStatusList()}},1);sheet('Opciones del estado',b=>b.append(viewers,del))};
 const stage=$('#svStage');stage.innerHTML='';if(st.kind==='text'){const text=mk('div','sv-text',st.text||'');stage.append(text);statusDuration=6000;startStatusTimer()}else{try{statusObjectUrl=await statusDataUrl(st);const el=st.kind==='video'?document.createElement('video'):document.createElement('img');el.className='sv-media';el.src=statusObjectUrl;if(st.kind==='video'){el.playsInline=true;el.autoplay=true;el.preload='auto';el.controls=false;el.addEventListener('loadedmetadata',()=>{statusDuration=Math.max(1000,el.duration*1000);startStatusTimer();el.play().catch(()=>{})},{once:true});el.addEventListener('timeupdate',()=>{if(!statusPaused&&el.duration)statusProgress(el.currentTime/el.duration*100) });el.addEventListener('ended',nextStatus);statusVideo=el}else{statusDuration=6000;el.onload=()=>startStatusTimer();}stage.append(el);if(st.kind==='image'&&el.complete)startStatusTimer()}catch(e){stage.append(mk('div','sv-error',e.message||'No se pudo cargar el estado'));statusDuration=3000;startStatusTimer()}}
 await api('status_view',{id:st.id});$('#svBottom').innerHTML='';if(st.mine){const b=mk('button','sv-viewers');b.innerHTML=ic('eye')+'<b>'+st.views+'</b><span>Visto por</span>';b.onclick=async()=>{const r=await api('status_viewers',{id:st.id});sheet('Visto por',box=>{(r||[]).forEach(u=>{const row=mk('div','status-viewer-row');row.append(av({id:u.id,name:u.name,photo:u.photo}),mk('span','',u.name||u.id),mk('small','',hm(u.seen)));box.append(row)})})};$('#svBottom').append(b)}
}
function startStatusTimer(){if(statusTimer)clearInterval(statusTimer);statusStarted=Date.now();statusTimer=setInterval(()=>{if(statusPaused)return;const v=statusVideo;if(v&&v.duration){statusProgress(v.currentTime/v.duration*100);return}const p=Math.min(100,(Date.now()-statusStarted)/statusDuration*100);statusProgress(p);if(p>=100)nextStatus()},50)}
function nextStatus(){if(statusViewerIndex+1<statusViewerItems.length){statusViewerIndex++;renderStatusViewer()}else closeStatusViewer()}
function prevStatus(){if(statusViewerIndex>0){statusViewerIndex--;renderStatusViewer()}else{closeStatusViewer()}}
$('#statusBack').onclick=closeStatusPage;$('#statusCreate').onclick=createStatus;$('#statusPage').addEventListener('click',e=>{if(e.target===$('#statusPage'))return});$('#svClose').onclick=closeStatusViewer;$('#svNext').onclick=nextStatus;$('#svPrev').onclick=prevStatus;$('#svStage').onclick=()=>{if(statusVideo){if(statusVideo.paused){statusVideo.play().catch(()=>{});statusPaused=false}else{statusVideo.pause();statusPaused=true}}else{if(!statusPaused){statusPaused=true;statusPausedAt=Date.now()}else{statusStarted+=Date.now()-statusPausedAt;statusPaused=false}}};
/* ============ lista de chats ============ */
async function loadChats(force){const r=await api('chats');if(!Array.isArray(r))return;const s=JSON.stringify(r);if(s===lastL&&!force)return;
 const prev={};chats.forEach(c=>prev[c.id]=c.un||0);lastL=s;chats=r;
 if(!firstLoad)r.forEach(c=>{if(c.un>(prev[c.id]||0)&&!(c.id==cur&&!document.hidden))toast(c)});drawList();badge();ensureRead();
 if(cur&&ST[cur]){const c=chats.find(x=>x.id==cur);if(!c&&ST[cur].ready&&ST[cur].info.type=='g')leaveView()}}
function drawList(){const L=$('#list');L.innerHTML='';const q=qry.toLowerCase();
 const hidden=new Set(hiddenChats());const rows=chats.filter(c=>!hidden.has(c.id)&&(filt=='all'||(filt=='un'&&unr(c))||(filt=='g'&&c.type=='g'))&&(!q||c.name.toLowerCase().includes(q)||(c.num||'').includes(q.replace(/\D/g,'')||'~')||(c.last&&c.last.x||'').toLowerCase().includes(q)));
 if(!rows.length){const d=mk('div','nil');d.innerHTML=chats.length?'<span>Nada por aquí.</span>':'<span>Aún no tienes chats.<br>Agrega un contacto para empezar a hablar.</span>';
  if(!chats.length){const b=mk('button','btn','Agregar contacto');b.onclick=addContact;d.append(b)}L.append(d)}
 rows.forEach(c=>{const row=mk('div','row'+(cur==c.id?' on':'')+(unr(c)?' un':'')),i=mk('div','i2'),r1=mk('div','r1'),nm=mk('div','n',c.name);if(c.type!='p')nm.insertAdjacentHTML('beforeend',ic('users','sm'));
  if(c.num==='14165550142'){const v=mk('span','verified-mark',' ✓');v.title='Cuenta oficial de empresa';nm.append(v)}r1.append(nm,mk('div','tm',c.last?listTime(c.last.t):''));const r2=mk('div','r2'),l=mk('div','l'),x=c.last;
  if(!x)l.textContent=c.type=='p'?fmt(c.num):'Grupo nuevo';else if(x.f=='sys')l.textContent=x.x;else if(x.d){l.innerHTML='<i>Mensaje eliminado</i>'}else{const p=x.f==me.id?'Tú: ':(c.type=='g'&&x.fn?x.fn+': ':'');rich(l,p+prevText(x.x))}
  r2.append(l);if(unr(c))r2.append(mk('div','bd',unr(c)>99?'99+':unr(c)));i.append(r1,r2);row.append(avd(c,'',c.on),i);row.onclick=()=>openChat(c.id);row.oncontextmenu=e=>{e.preventDefault();chatListMenu(c)};L.append(row)})}
$('#q').oninput=e=>{qry=e.target.value.trim();drawList()};$('#sbtn').onclick=()=>{const s=document.querySelector('.srch');s.classList.toggle('open');if(s.classList.contains('open'))$('#q').focus();else{$('#q').value='';qry='';drawList()}};
$('#fch').onclick=e=>{const b=e.target.closest('button');if(!b)return;filt=b.dataset.f;[...$('#fch').children].forEach(x=>x.classList.toggle('on',x==b));drawList();navSync()};
function bump(id,t){const c=chats.find(x=>x.id==id);if(!c)return;c.last={f:me.id,x:t,t:now()};c.ts=now();chats.sort((a,b)=>b.ts-a.ts);lastL='';drawList()}

/* ============ chat ============ */
const nameOf=(S,f)=>f==me.id?'Tú':(S.users[f]||{}).name||fmt(f);
function hdr(S){const c=S.info||{},ty=S.ty&&Date.now()-S.ty.t<4500;$('#cname').textContent=(c.name||'')+(c.num==='14165550142'?'  ✓':'');let sub='';
 if(c.type=='g')sub=ty?nameOf(S,S.ty.u)+' está escribiendo…':(c.members||[]).map(u=>u.id==me.id?'Tú':u.name).join(', ');
 else sub=ty?'escribiendo…':presTxt(S.pres);
 const sm=$('#csub');sm.textContent=sub;sm.className=ty||(c.type=='p'&&S.pres&&S.pres.on)?'on':'';
 $('#cav').replaceChildren(avd(c.id?c:{id:'x',name:'?'},'s',c.type=='p'&&S.pres&&S.pres.on))}
function chrome(S){const c=S.info||{},ask=c.type=='p'&&c.num&&c.contact===false&&!S.blk,nt=$('#notice');
 nt.classList.toggle('hidden',!ask);nt.innerHTML='';
 if(ask){const t=mk('span','','No tienes a '+fmt(c.num)+' en tus contactos');const a=mk('button','','Agregar'),b=mk('button','o','Bloquear');a.onclick=()=>userInfo(c.num);b.onclick=()=>blockAsk(c.num,c.name);nt.append(t,a,b)}
 const blk=!!S.blk;$('#bar').classList.toggle('hidden',blk);$('#blockbar').classList.toggle('hidden',!blk);
 if(blk){const bb=$('#blockbar');bb.innerHTML='';const t=mk('span','','Bloqueaste a este contacto'),u=mk('button','','Desbloquear');u.onclick=async()=>{await api('block',{number:c.num,on:0});S.blk=0;chrome(S);hdr(S);poll();snack('Contacto desbloqueado')};bb.append(t,u)}}
function openChat(id,pre){$('#statusPage').classList.add('hidden');cur=id;const c=chats.find(x=>x.id==id)||(pre&&{...pre,id})||{id,name:''};const S=ST[id]=ST[id]||{map:{},ids:[],rev:0,users:{},info:c,cur:{rd:0,dl:0},shown:new Set()};
 $('#empty').classList.add('hidden');$('#chat').classList.remove('hidden');$('#app').classList.add('open');$('#emo').classList.add('hidden');ctxSet(null);$('#mi').value='';sendState();
 hdr(S);chrome(S);render(S,1);drawList();api('read',{chat:id}).then(()=>loadChats(1));poll()}
function leaveView(){cur=null;$('#app').classList.remove('open');$('#chat').classList.add('hidden');$('#empty').classList.remove('hidden');drawList()}
function tickOf(S,m){if(m.pend)return ic('clock','tk');if(m.fail)return'<b>!</b>';const n=typeof m.i=='number'?m.i:0;return ic(n&&n<=S.cur.rd?'checks':n&&n<=S.cur.dl?'checks':'check',n&&n<=S.cur.rd?'tk rd':'tk')}
function bubble(S,m){
 if(m.f=='sys'){const s=mk('div','sys',m.x);s.dataset.i=m.i;return s}
 const mine=m.f==me.id,b=mk('div','m'+(mine?' me':'')+(m.d?' del':'')+(m.pend?' pend':'')+(S.shown.has(m.i)?'':' pop'));b.dataset.i=m.i;
 if(S.info.type=='g'&&!mine){const w=mk('div','w',nameOf(S,m.f));w.style.color=cols[hue(m.f)%cols.length];b.append(w)}
 if(m.q&&!m.d){const q=mk('div','q'),o=S.map[m.q.i],t=mk('span');q.append(mk('b','',nameOf(S,m.q.f)),t);rich(t,o&&o.d||!m.q.x?'Mensaje eliminado':m.q.x);
  q.onclick=e=>{e.stopPropagation();const el=$('#msgs').querySelector(`[data-i="${m.q.i}"]`);if(el){el.scrollIntoView({block:'center'});el.classList.add('hl');setTimeout(()=>el.classList.remove('hl'),1200)}};b.append(q)}
 const t=mk('div','bt'),sk=!m.d&&stkParse(m.x);if(sk)b.classList.add('stk');if(m.d)t.textContent='Se eliminó este mensaje';else if(sk){const im=mk('img','stkimg');im.src=sk.data;im.alt='Sticker';im.loading='lazy';t.append(im)}else if(typeof m.x==='string'&&/^data:image\/(png|jpeg|webp);base64,/.test(m.x)){const im=mk('img','msgimg');im.src=m.x;im.alt='Imagen enviada';im.loading='lazy';im.onclick=e=>{e.stopPropagation();imageViewer(m.x)};t.append(im)}else if(typeof m.x==='string'&&/\/join\/[A-Za-z0-9_-]{12,}/.test(m.x)){const token=m.x.match(/\/join\/([A-Za-z0-9_-]{12,})/)[1],card=mk('button','invite-card');card.type='button';card.append(mk('b','','Invitación a grupo de Chaty'),mk('small','','Cargando información del grupo…'),mk('strong','','Ver grupo'));card.onclick=async e=>{e.stopPropagation();const inf=await api('invite_info',{token});if(inf.err)return snack(inf.err);sheet('Invitación a grupo',box=>{if(inf.photo){const im=mk('img','invite-photo');im.src=U(inf.photo);box.append(im)}box.append(mk('div','sub',inf.name+' · '+inf.count+' participantes'));const j=mk('button','btn','Unirme');j.onclick=async()=>{const z=await api('invite_join',{token});if(z.err)return snack(z.err);closeSheet();await loadChats(1);openChat(z.id)};box.append(j)})};api('invite_info',{token}).then(inf=>{if(!inf.err){card.children[1].textContent=inf.name+' · '+inf.count+' participantes';if(inf.photo){const im=mk('img','invite-photo');im.src=U(inf.photo);card.prepend(im)}}});t.append(card)}else rich(t,m.x);
 const h=mk('div','h');h.append((m.fail?'No enviado · ':m.e?'editado · ':'')+hm(m.t));if(mine&&!m.d){const k=mk('span');k.innerHTML=tickOf(S,m);h.append(k)}
 b.append(t,h);b.onclick=()=>menu(S,m);return b}
function render(S,bottom){if(!S||S.info.id!=cur&&S!==ST[cur])return;const M=$('#msgs'),near=M.scrollHeight-M.scrollTop-M.clientHeight<140,top=M.scrollTop;M.innerHTML='';let ld='';
 S.ids.forEach(i=>{const m=S.map[i];if(!m)return;const k=dkey(m.t);if(k!=ld){ld=k;M.append(mk('div','day',dayLabel(m.t)))}M.append(bubble(S,m));S.shown.add(m.i)});
 M.scrollTop=bottom||near?M.scrollHeight:top}
function put(S,m){if(m.gone){delete S.map[m.i];S.ids=S.ids.filter(x=>x!=m.i);return}const isNew=!S.map[m.i];S.map[m.i]=m;if(isNew)S.ids.push(m.i)}
async function poll(){if(!cur||pbusy)return;pbusy=1;const id=cur,S=ST[id];let r;try{r=await api('msgs',{chat:id,since:S.rev})}finally{pbusy=0}
 if(id!=cur)return;if(r.err){if(r.err=='Chat no encontrado')leaveView();return}
 if(r.users){S.users=r.users;S.info=r.info}
 const ch=r.msgs.length||!S.ready||JSON.stringify(r.cur)!=JSON.stringify(S.cur)||(r.blk||0)!=(S.blk||0);
 S.cur=r.cur;S.blk=r.blk;if('pres' in r)S.pres=r.pres;r.msgs.forEach(m=>put(S,m));S.rev=r.rev;const first=!S.ready;S.ready=1;
 hdr(S);chrome(S);if(ch)render(S,first);
 if(!document.hidden){let mx=0;S.ids.forEach(i=>{const m=S.map[i];if(m&&typeof m.i=='number'&&m.f!=me.id&&m.f!='sys'&&m.i>mx)mx=m.i});
  if(mx>(S.rsent||0)&&!S.rbusy){S.rbusy=1;api('read',{chat:id}).then(r=>{S.rbusy=0;if(r&&!r.err)S.rsent=Math.max(S.rsent||0,mx);loadChats(1)}).catch(()=>{S.rbusy=0})}}}
/* ---- responder / editar / enviar ---- */
function ctxSet(t,m,keep){const was=ctx;ctx=t?{t,m}:null;const b=$('#rbar');b.classList.toggle('hidden',!t);
 if(t){const S=ST[cur];$('#rwho').textContent=t=='e'?'Editando mensaje':nameOf(S,m.f);rich($('#rtxt'),prevText(m.x).slice(0,120));if(t=='e'){$('#mi').value=m.x;sendState()}$('#mi').focus()}
 else if(was&&was.t=='e'&&!keep){$('#mi').value='';sendState()}}
$('#rx').onclick=()=>ctxSet(null);
function imageViewer(src){sheet('Foto',b=>{const im=mk('img','viewerimg');im.src=src;b.append(im,actBtn('download','Guardar foto',()=>savePhoto(src)),actBtn('send','Reenviar foto',()=>forwardMessage({x:src,i:0,f:me.id,t:now()})))},{full:true})}
async function savePhoto(src){try{const r=await fetch(src),blob=await r.blob(),file=new File([blob],'chaty-foto-'+Date.now()+'.jpg',{type:blob.type||'image/jpeg'});if(navigator.canShare&&navigator.canShare({files:[file]})&&navigator.share){await navigator.share({files:[file],title:'Foto de Chaty'});return}const u=URL.createObjectURL(blob),a=mk('a');a.href=u;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000);snack('Foto lista para guardar')}catch(e){snack('No se pudo guardar la foto')}}
function saveMessage(S,m){const L=localSaved();if(!L.some(x=>x.chat===S.info.id&&x.i===m.i)){L.unshift({chat:S.info.id,i:m.i,x:m.x,from:nameOf(S,m.f),time:m.t});try{localStorage.setItem(savedKey(),JSON.stringify(L.slice(0,100)))}catch(e){return snack('No hay espacio para guardar más mensajes')}}snack('Mensaje guardado en este dispositivo')}
function savedMessages(){const L=localSaved();sheet('Mensajes guardados',b=>{if(!L.length){b.append(mk('div','sub','Todavía no has guardado mensajes.'));return}L.forEach((m,i)=>{const c=mk('div','sec'),t=mk('div');if(String(m.x).startsWith('data:image/')){const im=mk('img','msgimg');im.src=m.x;t.append(im)}else t.textContent=m.x;c.append(mk('small','',m.from+' · '+dt(m.time)),t);const row=mk('div','savedactions');const f=mk('button','ib sm');f.innerHTML=ic('send');f.title='Reenviar';f.onclick=()=>forwardMessage(m);const d=mk('button','ib sm');d.innerHTML=ic('trash');d.onclick=()=>{const a=localSaved();a.splice(i,1);localStorage.setItem(savedKey(),JSON.stringify(a));closeSheet();savedMessages()};row.append(f,d);c.append(row);b.append(c)})},{full:true})}
async function forwardMessage(m){const all=await getContacts(1);await loadChats(1);sheet('Reenviar a…',b=>{const q=field('Buscar chat o contacto','',40),box=mk('div'),used=new Set();const sendTo=async id=>{const sent=await api('send',{chat:id,text:String(m.x||'')});if(sent.err)return snack(sent.err);closeSheet();snack('Mensaje reenviado');await loadChats(1)};const draw=()=>{box.innerHTML='';used.clear();chats.forEach(c=>{used.add(c.num||'');if(c.name.toLowerCase().includes(q.value.toLowerCase()))box.append(crow(c,()=>sendTo(c.id)))});all.filter(u=>!u.blocked&&!used.has(u.id)&&u.name.toLowerCase().includes(q.value.toLowerCase())).forEach(u=>box.append(crow(u,async()=>{const c=await api('chat',{number:u.id});if(c.err)return snack(c.err);await sendTo(c.id)})))};q.oninput=draw;b.append(q,box);draw()})}
function chatListMenu(c){sheet(c.name,b=>{b.append(actBtn('book','Ver mensajes guardados',savedMessages),actBtn('trash','Quitar de la lista',()=>{const h=new Set(hiddenChats());h.add(c.id);localStorage.setItem(hiddenKey(),JSON.stringify([...h]));closeSheet();drawList();snack('Chat ocultado de esta lista')}),actBtn('info','Abrir chat',()=>openChat(c.id)))})}
function hiddenChatsSheet(){const ids=new Set(hiddenChats()),items=chats.filter(c=>ids.has(c.id));sheet('Chats ocultos',b=>{if(!items.length){b.append(mk('div','sub','No tienes chats ocultos.'));return}items.forEach(c=>b.append(crow(c,()=>{const h=new Set(hiddenChats());h.delete(c.id);localStorage.setItem(hiddenKey(),JSON.stringify([...h]));closeSheet();drawList();snack('Chat restaurado')})))})}
function attachmentMenu(){sheet('Crear y compartir',b=>{b.append(actBtn('camera','Enviar foto',()=>{closeSheet();$('#photoFile').click()}),actBtn('smile','Crear sticker con una foto',()=>{closeSheet();$('#stickerFile').click()}))})}
async function compressImage(file,max=640){return new Promise(resolve=>{const im=new Image();im.onload=()=>{const scale=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*scale);c.height=Math.round(im.height*scale);c.getContext('2d').drawImage(im,0,0,c.width,c.height);let q=.82,out=c.toDataURL('image/jpeg',q);while(out.length>180000&&q>.35){q-=.1;out=c.toDataURL('image/jpeg',q)}resolve(out.length<=190000?out:'')};im.onerror=()=>resolve('');im.src=URL.createObjectURL(file)})}
async function sendRaw(text,ok){if(!cur)return snack('Abre un chat primero');const S=ST[cur],id=cur,tmp='t'+(++tn),m={i:tmp,f:me.id,x:text,t:now(),pend:1};put(S,m);render(S,1);const r=await api('send',{chat:id,text});S.ids=S.ids.filter(x=>x!==tmp);delete S.map[tmp];if(r.err){snack(r.err);render(S,1);return}put(S,r.msg);render(S,1);loadChats(1);ok&&snack(ok)}
async function sendMedia(file){if(!file||!cur)return;const data=await compressImage(file,960);if(!data)return snack('La imagen pesa demasiado; elige otra');sendRaw(data,'Foto enviada')}
const loadImg=file=>new Promise(r=>{const im=new Image();im.onload=()=>r(im);im.onerror=()=>r(null);im.src=URL.createObjectURL(file)});
function stkDraw(im,label,size){const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d'),k=size/512;g.beginPath();g.roundRect?g.roundRect(0,0,size,size,56*k):g.rect(0,0,size,size);g.clip();
 const s=Math.max(size/im.width,size/im.height),w=im.width*s,h=im.height*s;g.drawImage(im,(size-w)/2,(size-h)/2,w,h);
 if(label){g.textAlign='center';g.font='800 '+Math.round(40*k)+'px Inter,Arial,sans-serif';g.lineJoin='round';g.lineWidth=8*k;g.strokeStyle='#000';g.fillStyle='#fff';const y=size-46*k;g.strokeText(label,size/2,y,size-50*k);g.fillText(label,size/2,y,size-50*k)}
 return c}
function stkEncode(im,label){for(const size of [512,420,340,260]){const c=stkDraw(im,label,size);for(const q of [.85,.7,.55]){const out=c.toDataURL('image/webp',q);if(out.length<=150000)return out;if(!out.startsWith('data:image/webp'))break}const png=c.toDataURL('image/png');if(png.length<=150000)return png}return ''}
async function stickerMaker(file){if(!file)return;const im=await loadImg(file);if(!im)return snack('No se pudo leer la imagen');
 sheet('Crear sticker',b=>{const pv=mk('canvas','stk-pv');pv.width=pv.height=256;const t=field('Texto (opcional)','',30),draw=()=>{const g=pv.getContext('2d');g.clearRect(0,0,256,256);g.drawImage(stkDraw(im,t.value.trim(),256),0,0)};t.oninput=draw;draw();
  const done=send=>{const data=stkEncode(im,t.value.trim());if(!data)return snack('La imagen pesa demasiado; elige otra');if(!rememberSticker(data,me.name,me.id))return;closeSheet();if(!$('#emo').classList.contains('hidden')&&EM=='s')sPick();if(send&&cur)sendRaw(stkPack(data,me.name,me.id),'Sticker enviado');else snack('Sticker guardado en Mis stickers')};
  const go=mk('button','btn',cur?'Crear y enviar':'Guardar sticker');go.onclick=()=>done(!!cur);b.append(pv,t,go);if(cur)b.append(actBtn('smile','Solo guardar en mis stickers',()=>done(0)))})}
function stickerGallery(){const L=localStickers();sheet('Mis stickers',b=>{const grid=mk('div','stickergrid'),add=mk('button','stickeritem add');add.type='button';add.title='Crear sticker';add.innerHTML=ic('plus');add.onclick=()=>$('#stickerFile').click();grid.append(add);
 L.forEach(st=>{const w=mk('button','stickeritem'),im=mk('img');w.type='button';im.src=st.data;im.alt='Sticker';im.loading='lazy';w.append(im);w.onclick=()=>stickerInfo(st,stickerGallery);grid.append(w)});
 b.append(grid);if(!L.length)b.append(mk('div','sub','Todavía no tienes stickers. Toca + para crear uno o agrega los que te envíen.'))},{full:true})}
function menu(S,m){if(String(m.i)[0]=='t'||m.f=='sys')return;const mine=m.f==me.id,age=now()-m.t,L=[];
 if(!m.d){const sk=stkParse(m.x);L.push(['reply','Responder',()=>ctxSet('r',m)]);
  if(sk)L.push(['info','Información del sticker',()=>stickerInfo(sk)]);
  else if(isImg(m.x))L.push(['camera','Guardar foto',()=>savePhoto(m.x)]);
  else{L.push(['copy','Copiar',()=>{try{navigator.clipboard.writeText(m.x);snack('Copiado')}catch(e){}}]);L.push(['book','Guardar mensaje',()=>saveMessage(S,m)])}
  L.push(['send','Reenviar',()=>forwardMessage(m)])}
 if(mine&&!m.d&&age<900)L.push(['edit','Editar',()=>ctxSet('e',m)]);
 L.push(['trash','Eliminar para mí',()=>del(m,'me'),1]);
 if(mine&&!m.d&&age<172800)L.push(['trash','Eliminar para todos',()=>del(m,'all'),1]);
 sheet('Mensaje',b=>L.forEach(([i,t,f,red])=>b.append(actBtn(i,t,()=>{closeSheet();f()},red))))}
function del(m,mode){const S=ST[cur],id=cur;if(mode=='me')put(S,{i:m.i,gone:1});else{m.d=1;m.x='';delete m.q;put(S,m)}render(S);
 api('del',{chat:id,id:m.i,mode}).then(r=>{if(r.err)snack(r.err);loadChats(1)})}
$('#bar').onsubmit=e=>{e.preventDefault();const inp=$('#mi'),t=inp.value.trim();if(!t||!cur)return;const S=ST[cur],id=cur,c=ctx;inp.value='';sendState();ctxSet(null,null,1);
 if(c&&c.t=='e'){const m=c.m;m.x=t;m.e=now();render(S);api('edit',{chat:id,id:m.i,text:t}).then(r=>r.err&&snack(r.err));return}
 const tmp='t'+(++tn),m={i:tmp,f:me.id,x:t,t:now(),pend:1};if(c&&c.t=='r')m.q={i:c.m.i,f:c.m.f,x:c.m.d?'':c.m.x.slice(0,120)};
 put(S,m);render(S,1);bump(id,t);
 api('send',{chat:id,text:t,reply:c&&c.t=='r'?c.m.i:0}).then(r=>{delete S.map[tmp];S.ids=S.ids.filter(x=>x!=tmp);
  if(r.err){m.pend=0;m.fail=1;S.map[tmp]=m;S.ids.push(tmp);if(id==cur)render(S);snack(r.err);return}
  put(S,r.msg);if(id==cur)render(S,1);loadChats(1)});
 setTimeout(poll,400)};
$('.send').onpointerdown=e=>e.preventDefault();
$('#back').onclick=()=>{$('#app').classList.remove('open');cur=null;drawList()};
$('#chead').onclick=()=>{const S=ST[cur];if(!S)return;S.info.type=='g'?groupInfo(S):S.info.num&&userInfo(S.info.num)};

/* ============ hojas, menús y piezas de interfaz ============ */
function closeSheet(){$('#modal').classList.add('hidden')}
function sheet(title,build,o={}){const m=$('#modal');m.innerHTML='';const s=mk('div','sheet'+(o.full?' full':'')),h=mk('div','sh'),x=mk('button','ib sm');x.innerHTML=ic('x');x.onclick=closeSheet;h.append(mk('b','',title),x);
 const b=mk('div','sb');s.append(h,b);m.append(s);m.classList.remove('hidden');m.onclick=e=>{if(e.target==m)closeSheet()};build(b,s);return b}
const actBtn=(i,t,f,red)=>{const b=mk('button','act'+(red?' red':''));b.innerHTML=ic(i)+'<span></span>';b.querySelector('span').textContent=t;b.onclick=f;return b};
const sec=(l,v)=>{const d=mk('div','sec'),s=mk('small',null,l),t=mk('div');t.textContent=v;d.append(s,t);return d};
const field=(ph,v='',max=25,extra={})=>Object.assign(mk('input','t'),{placeholder:ph,value:v,maxLength:max},extra);
function swRow(t,sub,on,fn){const r=mk('label','srow'),d=mk('div');d.append(mk('b','',t));if(sub)d.append(mk('small','',sub));const i=Object.assign(mk('input'),{type:'checkbox',checked:!!on});i.onchange=()=>fn(i.checked);r.append(d,i,mk('span','sw'));return r}
function ask(t,x,ok,fn,red=1){sheet(t,b=>{b.append(mk('div','sub',x));const y=mk('button','btn'+(red?' dng':''),ok),n=mk('button','btn ghost','Cancelar');y.onclick=async()=>{closeSheet();await fn()};n.onclick=closeSheet;b.append(y,n)})}
async function openDirect(num,pre){const r=await api('chat',{number:num});if(r.err)return snack(r.err);closeSheet();await loadChats(1);openChat(r.id,pre)}
async function reopen(){const id=cur;if(!id)return;delete ST[id];await loadChats(1);openChat(id)}
function blockAsk(num,name){ask('¿Bloquear a '+name+'?','No recibirás sus mensajes ni verá cuándo estás en línea. Puedes desbloquearlo cuando quieras.','Bloquear',async()=>{await api('block',{number:num,on:1});CON=null;snack('Contacto bloqueado');if(cur&&ST[cur]){ST[cur].blk=1;chrome(ST[cur]);hdr(ST[cur]);poll()}loadChats(1)})}

/* ---- botón + ---- */
$('#newb').onclick=()=>{const m=$('#menu');m.innerHTML='';const p=mk('div','pop');m.append(p);m.classList.remove('hidden');m.onclick=e=>{if(e.target==m)m.classList.add('hidden')};
 [['userplus','c1','Agregar contacto','Busca a alguien por su número',addContact],['book','c2','Mis contactos','Ver, editar o eliminar',contactsSheet],['users','c3','Nuevo grupo','Elige contactos y ponle nombre',newGroup]].forEach(([i,c,t,s,f])=>{
  const b=mk('button','mi');b.innerHTML=`<span class="ico ${c}">${ic(i)}</span><span><b>${t}</b><small>${s}</small></span>`;b.onclick=()=>{m.classList.add('hidden');f()};p.append(b)})};

/* ---- contactos ---- */
async function getContacts(force){if(!CON||force){const r=await api('contacts');CON=Array.isArray(r)?r:[]}return CON}
const subOf=u=>u.pres?presTxt(u.pres):u.bio;
function crow(u,f){const r=mk('div','crow'),i=mk('div','i2'),n=mk('div','n',u.name);n.textContent=u.name;i.append(n,mk('div','l',u.blocked?'Bloqueado':subOf(u)));r.append(avd(u,'s',u.pres&&u.pres.on),i);r.onclick=f;return r}
function contactsSheet(){sheet('Contactos',async b=>{b.append(mk('div','sub','Cargando…'));const list=await getContacts(1);b.innerHTML='';
 const top=mk('button','act');top.innerHTML=ic('userplus')+'<span>Agregar contacto</span>'+ic('chev','sm');top.onclick=addContact;
 const q=field('Buscar contacto','',40);const box=mk('div');
 const draw=()=>{box.innerHTML='';const t=q.value.toLowerCase(),L=list.filter(u=>!t||u.name.toLowerCase().includes(t)||u.id.includes(t));
  if(!list.length)box.append(mk('div','sub','Todavía no tienes contactos guardados.'));else if(!L.length)box.append(mk('div','sub','Sin resultados.'));
  L.forEach(u=>{const r=crow(u,()=>openDirect(u.id,{id:'',name:u.name,photo:u.photo,type:'p',num:u.id,contact:true}));const ib=mk('button','ib sm');ib.innerHTML=ic('info');ib.onclick=e=>{e.stopPropagation();userInfo(u.id)};r.append(ib);box.append(r)})};
 q.oninput=draw;draw();b.append(top);if(list.length)b.append(q);b.append(box)})}
function addContact(){sheet('Agregar contacto',b=>{
 const n=field('Número con código (+504 9999 9999)','',20,{inputMode:'tel'}),go=mk('button','btn','Buscar'),er=mk('div','err'),res=mk('div');res.style.cssText='display:flex;flex-direction:column;gap:10px';
 const look=async()=>{er.textContent='';res.innerHTML='';const digits=n.value.replace(/\D/g,'');if(digits.length<7)return er.textContent='Escribe el número completo con código de país';
  go.disabled=true;const u=await api('user',{number:digits});go.disabled=false;if(u.err)return er.textContent=u.err;
  const card=mk('div','card');card.append(av({id:u.id,name:u.alias||u.name,photo:u.photo}),mk('b','',u.alias||u.name),mk('small','',fmt(u.id)),mk('small','',u.bio));res.append(card);
  if(u.me){res.append(mk('div','sub','Ese es tu propio número.'));return}
  if(u.contact){res.append(mk('div','sub','✓ Ya está en tus contactos'),actBtn('bubble','Enviar mensaje',()=>openDirect(u.id,{id:'',name:u.alias||u.name,photo:u.photo,type:'p',num:u.id,contact:true})),actBtn('edit','Editar o eliminar contacto',()=>userInfo(u.id)));return}
  const nm=field('Nombre para guardarlo',u.name,25);const sv=mk('button','btn','Guardar contacto'),sw=mk('button','btn ghost','Guardar y escribir');
  const save=async go2=>{const r=await api('cadd',{number:u.id,alias:nm.value.trim()===u.name?'':nm.value});if(r.err)return er.textContent=r.err;CON=null;snack(r.already?'Ya estaba en tus contactos':'Contacto guardado');
   go2?openDirect(u.id,{id:'',name:nm.value||u.name,photo:u.photo,type:'p',num:u.id,contact:true}):contactsSheet()};
  sv.onclick=()=>save(0);sw.onclick=()=>save(1);res.append(nm,sv,sw)};
 go.onclick=look;n.onkeydown=e=>{if(e.key=='Enter')look()};b.append(mk('div','sub','Escribe el número de Chaty de la persona.'),n,er,go,res);setTimeout(()=>n.focus(),50)})}
function userInfo(num){sheet('Contacto',async b=>{b.append(mk('div','sub','Cargando…'));const u=await api('user',{number:num});if(u.err){b.textContent=u.err;return}b.innerHTML='';
 const nm=u.alias||u.name,card=mk('div','card');card.append(av({id:u.id,name:nm,photo:u.photo}),mk('b','',nm+(u.verified?'  ✓':'')));if(u.business)card.append(mk('small','verified-label','Cuenta oficial de empresa'));if(u.alias)card.append(mk('small','','Nombre en Chaty: '+u.name));card.append(mk('small','',fmt(u.id)));if(u.pres)card.append(mk('small','',presTxt(u.pres)));b.append(card,sec('Info.',u.bio),sec('En Chaty desde',dt(u.created)));
 if(u.me)return;
 b.append(actBtn('bubble','Enviar mensaje',()=>openDirect(u.id,{id:'',name:nm,photo:u.photo,type:'p',num:u.id,contact:u.contact})));
 if(u.contact){const al=field('Nombre del contacto',u.alias||u.name,25),sv=actBtn('edit','Guardar nombre',async()=>{const r=await api('alias',{number:u.id,alias:al.value});if(r.err)return snack(r.err);CON=null;snack('Nombre actualizado');await loadChats(1);if(cur)reopen();userInfo(num)});b.append(al,sv);
  b.append(actBtn('trash','Eliminar contacto',()=>ask('¿Eliminar a '+nm+'?','Se quita de tus contactos. Los mensajes del chat se conservan.','Eliminar',async()=>{await api('cdel',{number:u.id});CON=null;snack('Contacto eliminado');await loadChats(1);if(cur&&ST[cur]&&ST[cur].info.num==u.id)reopen()}),1))}
 else{const al=field('Guardar como',u.name,25),sv=actBtn('userplus','Agregar a mis contactos',async()=>{const r=await api('cadd',{number:u.id,alias:al.value.trim()==u.name?'':al.value});if(r.err)return snack(r.err);CON=null;snack('Contacto guardado');if(cur)reopen();userInfo(num)});b.append(al,sv)}
 b.append(actBtn('ban',u.blocked?'Desbloquear':'Bloquear',()=>u.blocked?api('block',{number:u.id,on:0}).then(()=>{CON=null;snack('Contacto desbloqueado');if(cur)reopen();closeSheet()}):blockAsk(u.id,nm),1))})}

/* ---- grupos ---- */
async function pickContacts(title,btnLabel,exclude,onDone){sheet(title,async b=>{b.append(mk('div','sub','Cargando…'));const all=(await getContacts()).filter(u=>!u.blocked&&!exclude.includes(u.id));b.innerHTML='';
 if(!all.length){b.append(mk('div','sub',CON.length?'Todos tus contactos ya están aquí.':'Primero agrega contactos para poder armar un grupo.'));if(!CON.length){const a=mk('button','btn','Agregar contacto');a.onclick=addContact;b.append(a)}return}
 const sel=new Set(),tags=mk('div','tags'),q=field('Buscar contacto','',40),box=mk('div'),go=mk('button','btn',btnLabel);go.disabled=true;
 const upd=()=>{tags.innerHTML='';sel.forEach(id=>{const u=all.find(x=>x.id==id),t=mk('button','tag2');t.append(av(u),u.name.split(' ')[0]);t.onclick=()=>{sel.delete(id);upd();draw()};tags.append(t)});tags.classList.toggle('hidden',!sel.size);go.disabled=!sel.size;go.textContent=btnLabel+(sel.size?' · '+sel.size:'')};
 const draw=()=>{box.innerHTML='';const t=q.value.toLowerCase();all.filter(u=>!t||u.name.toLowerCase().includes(t)).forEach(u=>{const r=crow(u,()=>{sel.has(u.id)?sel.delete(u.id):sel.add(u.id);upd();r.classList.toggle('on',sel.has(u.id))});r.classList.toggle('on',sel.has(u.id));const ck=mk('span','ck');ck.innerHTML=ic('check','sm');r.append(ck);box.append(r)})};
 q.oninput=draw;go.onclick=async()=>{go.disabled=true;await onDone([...sel],b)};b.append(tags,q,box,go);upd();draw()})}
function newGroup(){const key=Math.random().toString(36).slice(2)+Date.now().toString(36);let busy=0;
 sheet('Nuevo grupo',async b=>{b.append(mk('div','sub','Cargando…'));const all=(await getContacts(1)).filter(u=>!u.blocked);b.innerHTML='';
  if(!all.length){b.append(mk('div','sub','Primero agrega contactos para poder armar un grupo.'));const a=mk('button','btn','Agregar contacto');a.onclick=addContact;b.append(a);return}
  let gfile=null;const gbox=mk('span'),gpv=mk('span','av ph'),gl=mk('label','pick'),gi=Object.assign(mk('input'),{type:'file',accept:'image/*',hidden:true});gpv.innerHTML=ic('camera');gbox.append(gpv);gl.append(gbox,mk('span','','Foto del grupo (opcional)'),gi);
  gi.onchange=()=>{if(gi.files[0]){gfile=gi.files[0];const im=mk('img','av');im.src=URL.createObjectURL(gfile);gbox.replaceChildren(im)}};
  const name=field('Nombre del grupo','',30),sel=new Set(),tags=mk('div','tags'),q=field('Buscar contacto','',40),box=mk('div'),go=mk('button','btn','Crear grupo'),er=mk('div','err');
  const upd=()=>{tags.innerHTML='';sel.forEach(id=>{const u=all.find(x=>x.id==id),t=mk('button','tag2');t.append(av(u),u.name.split(' ')[0]);t.onclick=()=>{sel.delete(id);upd();draw()};tags.append(t)});tags.classList.toggle('hidden',!sel.size);go.disabled=busy||!sel.size||!name.value.trim();go.textContent='Crear grupo'+(sel.size?' · '+sel.size:'')};
  const draw=()=>{box.innerHTML='';const t=q.value.toLowerCase();all.filter(u=>!t||u.name.toLowerCase().includes(t)).forEach(u=>{const r=crow(u,()=>{sel.has(u.id)?sel.delete(u.id):sel.add(u.id);upd();r.classList.toggle('on',sel.has(u.id))});r.classList.toggle('on',sel.has(u.id));const ck=mk('span','ck');ck.innerHTML=ic('check','sm');r.append(ck);box.append(r)})};
  name.oninput=upd;q.oninput=draw;
  go.onclick=async()=>{if(busy)return;busy=1;upd();const r=await api('group',{name:name.value,members:[...sel],key,photo:gfile});busy=0;if(r.err){er.textContent=r.err;return upd()}closeSheet();await loadChats(1);openChat(r.id)};
  b.append(gl,name,tags,q,box,er,go);upd();draw()})}
function groupInfo(S){const g=S.info,admin=g.admin==me.id;sheet('Grupo',b=>{
 const card=mk('div','card');card.append(av({id:g.id,name:g.name,photo:g.photo}),mk('b','',g.name),mk('small','',(g.members||[]).length+' miembros'));b.append(card);
 if(g.created)b.append(sec('Creado',dt(g.created)+' por '+nameOf(S,g.admin)));
 b.append(actBtn('link','Crear enlace de invitación',async()=>{const r=await api('invite_create',{chat:g.id});if(r.err)return snack(r.err);try{await navigator.clipboard.writeText(r.url);snack('Enlace copiado')}catch(e){sheet('Enlace de invitación',x=>{const f=field('Enlace',r.url,200);x.append(f,actBtn('copy','Copiar enlace',()=>navigator.clipboard.writeText(r.url)))})}}));
 if(admin){const n=field('Nombre del grupo',g.name,30),gf=Object.assign(mk('input'),{type:'file',accept:'image/*',hidden:true});
  gf.onchange=async()=>{if(!gf.files[0])return;const r=await api('gname',{chat:g.id,name:g.name,photo:gf.files[0]});if(r.err)return snack(r.err);snack('Foto del grupo actualizada');closeSheet();reopen()};
  b.append(gf,actBtn('camera','Cambiar foto del grupo',()=>gf.click()),n,actBtn('edit','Cambiar nombre',async()=>{const r=await api('gname',{chat:g.id,name:n.value});if(r.err)return snack(r.err);snack('Nombre actualizado');closeSheet();reopen()}),
  actBtn('userplus','Agregar participantes',()=>pickContacts('Agregar al grupo','Agregar',(g.members||[]).map(u=>u.id),async(ids,bb)=>{const r=await api('gadd',{chat:g.id,members:ids});if(r.err){snack(r.err);return closeSheet()}closeSheet();snack('Participantes agregados');reopen()})))}
 b.append(mk('div','grp','Participantes'));
 (g.members||[]).forEach(u=>{const r=crow({id:u.id,name:u.id==me.id?'Tú':u.name,photo:u.photo,bio:fmt(u.id)},()=>u.id!=me.id&&userInfo(u.id));if(u.admin)r.querySelector('.n').append(mk('span','pill','Admin'));
  if(admin&&u.id!=me.id){const x=mk('button','ib sm');x.innerHTML=ic('x');x.onclick=e=>{e.stopPropagation();ask('¿Quitar a '+u.name+'?','Ya no podrá ver los mensajes nuevos del grupo.','Quitar',async()=>{const r2=await api('gdel',{chat:g.id,number:u.id});if(r2.err)return snack(r2.err);snack('Participante eliminado');reopen()})};r.append(x)}b.append(r)});
 b.append(actBtn('logout','Salir del grupo',()=>ask('¿Salir del grupo?','Dejarás de recibir sus mensajes.','Salir',async()=>{const r=await api('gdel',{chat:g.id});if(r.err)return snack(r.err);delete ST[g.id];leaveView();loadChats(1)}),1))})}

/* ---- perfil y ajustes ---- */
function blockedSheet(){sheet('Bloqueados',async b=>{b.append(mk('div','sub','Cargando…'));const L=await api('blocked');b.innerHTML='';if(!Array.isArray(L)||!L.length){b.append(mk('div','sub','No tienes contactos bloqueados.'));return}
 L.forEach(u=>{const r=crow({...u,bio:fmt(u.id)},()=>{}),x=mk('button','ib sm');x.innerHTML=ic('ban');x.style.color='var(--red)';x.title='Desbloquear';x.onclick=async()=>{await api('block',{number:u.id,on:0});CON=null;snack('Desbloqueado');r.remove();if(cur)poll()};r.append(x);b.append(r)})})}
/* ---- dispositivos vinculados (bots de Chaty Baileys) ---- */
function devicesSheet(){sheet('Dispositivos vinculados',b=>{
 const intro=mk('div','sub','Vincula un bot a tu número para que lea y responda mensajes por ti. Enciende tu bot: te llegará un aviso y aquí podrás escribir el código que muestra su consola.');
 const pend=mk('div','dvnote hidden'),pt=mk('b'),ps=mk('small');pend.append(pt,ps);
 const code=field('Código del bot (8 caracteres)','',9,{autocapitalize:'characters',autocomplete:'off',spellcheck:false});code.classList.add('dvcode');
 code.oninput=()=>{code.value=code.value.toUpperCase().replace(/[^A-Z0-9-]/g,'')};
 const go=mk('button','btn','Vincular bot'),msg=mk('div','sub'),list=mk('div','dvlist'),off=mk('div','sub hidden','Los bots todavía no están disponibles.');
 b.append(intro,pend,code,go,msg,mk('div','grp','Bots vinculados'),list,off);
 let iv=0;const stop=()=>{clearInterval(iv)};
 const render=d=>{
  off.classList.toggle('hidden',d.on!==false);go.disabled=code.disabled=d.on===false;
  pend.classList.toggle('hidden',!d.pending);
  if(d.pending){pt.textContent='🤖 Un bot ('+d.pending.device+') quiere vincularse';ps.textContent='Escribe abajo el código que aparece en la consola de tu bot.'}
  list.innerHTML='';
  if(!d.linked){list.append(mk('div','sub','No tienes ningún bot vinculado.'));return}
  const r=mk('div','srow dvrow'),t=mk('div');t.append(mk('b','','Bot de tu número'),mk('small','','Vinculado el '+dt(d.linked.since)));
  const x=mk('button','btn dng','Desvincular');
  x.onclick=()=>ask('¿Desvincular tu bot?','Dejará de leer y responder mensajes desde tu número.','Desvincular',async()=>{const r2=await api('dunlink');if(r2.err)snack(r2.err);else snack('Bot desvinculado');devicesSheet()});
  r.append(t,x);list.append(r)};
 const load=async()=>{if(!document.body.contains(list)||$('#modal').classList.contains('hidden'))return stop();const d=await api('devices');if(!d.err&&document.body.contains(list))render(d)};
 go.onclick=async()=>{const v=code.value.replace(/[^A-Z0-9]/g,'');if(v.length!=8){msg.textContent='El código tiene 8 letras o números.';return}
  go.disabled=true;msg.textContent='Vinculando…';const r=await api('dlink',{code:v});go.disabled=false;
  if(r.err){msg.textContent=r.err;return}
  stop();snack('Bot vinculado ✓');devicesSheet()};
 load();iv=setInterval(load,3000)})}

function profile(){sheet('Mi perfil',b=>{
 const n=field('Nombre',me.name,25),bio=field('Info.',me.bio||'',80),f=Object.assign(mk('input'),{type:'file',accept:'image/*',hidden:true,id:'pf'});let pv=av(me);
 const pav=mk('div','pav'),lb=mk('label');lb.htmlFor='pf';lb.innerHTML=ic('camera','sm');pav.append(pv,lb,f);
 f.onchange=()=>{if(f.files[0]){const i=mk('img','av');i.src=URL.createObjectURL(f.files[0]);pv.replaceWith(i);pv=i}};
 const save=mk('button','btn','Guardar cambios');save.onclick=async()=>{const d={name:n.value,bio:bio.value};if(f.files[0])d.photo=f.files[0];const r=await api('profile',d);if(r.err)return snack(r.err);me=r;head();snack('Perfil actualizado');loadChats(1)};
 const num=mk('button','srow');num.innerHTML=`<div><b>${fmt(me.id)}</b><small>Tu número · toca para copiar</small></div>${ic('copy')}`;num.onclick=()=>{try{navigator.clipboard.writeText(fmt(me.id));snack('Número copiado')}catch(e){}};
 b.append(mk('div','cover'),pav,mk('div','big',me.name+(me.verified?'  ✓':'')),me.business?mk('small','verified-label','Cuenta oficial de empresa'):mk('span'),n,bio,save,num)},{full:true})}
function settings(){sheet('Ajustes',b=>{
 b.append(
  mk('div','grp','Privacidad'),swRow('Mostrar "en línea" y última vez','Si lo apagas, tampoco verás el de los demás',me.ps,async v=>{const r=await api('profile',{ps:v?1:0});if(!r.err)me=r}),
  swRow('Confirmación de lectura','El visto azul (✓✓). Si lo apagas, tampoco verás el de los demás',me.rr,async v=>{const r=await api('profile',{rr:v?1:0});if(!r.err)me=r}),
  mk('div','grp','Notificaciones'),swRow('Avisos dentro de la app','Tarjeta arriba cuando llega un mensaje',pref('cb'),v=>setPref('cb',v)),swRow('Sonido','Un sonidito al recibir mensajes',pref('cs'),v=>setPref('cs',v)));
 if(pushOK()){const pr=swRow('Notificaciones del sistema','Aunque tengas la app cerrada (opcional)',pushOn,async v=>{if(v){const ok=await enablePush();if(!ok)pr.querySelector('input').checked=false}else{try{const reg=await navigator.serviceWorker.getRegistration(),sb=reg&&await reg.pushManager.getSubscription();if(sb){await api('unpush',{endpoint:sb.endpoint});await sb.unsubscribe()}pushOn=false}catch(e){}}});b.append(pr)}
 if(NP()){const nb=actBtn('bell','Notificaciones del teléfono',async()=>{if(!(await ensureNotif(1)))return;snack('Notificaciones activadas');nativePush()});
  NP().notifStatus().then(s=>{nb.querySelector('span').textContent=s.enabled?'Notificaciones activadas ✓':'Activar notificaciones del teléfono';nb.onclick=()=>s.enabled?NP().openNotifSettings().catch(()=>{}):ensureNotif(1).then(ok=>ok&&(snack('Notificaciones activadas'),nativePush()))}).catch(()=>{});b.append(nb)}
 if(NP())b.append(swRow('Mensajes instantáneos','Deja una notificación fija para que los mensajes lleguen al momento con la app cerrada',pref('cf'),async v=>{setPref('cf',v);try{await NP().setForeground({enabled:v})}catch(e){}}));
 const seg=mk('div','seg'),cur0=(()=>{try{return localStorage.getItem('ct')||'dark'}catch(e){return 'dark'}})();[['system','globe','Predeterminado del teléfono'],['dark','moon','Oscuro'],['light','sun','Claro']].forEach(([t,i,l])=>{const x=mk('button',t==cur0?'on':'');x.innerHTML=ic(i,'sm')+l;x.onclick=()=>{theme(t);[...seg.children].forEach(y=>y.classList.toggle('on',y==x))};seg.append(x)});
 const out=actBtn('logout','Cerrar sesión',async()=>{const NPl=NP();if(NPl){try{await api('apwoff');await NPl.signOut()}catch(e){}}try{const reg=await navigator.serviceWorker.getRegistration(),sb=reg&&await reg.pushManager.getSubscription();if(sb){await api('unpush',{endpoint:sb.endpoint});await sb.unsubscribe()}}catch(e){}await api('logout');location.reload()},1);
 const wg=mk('div','wallgrid'),curW=(()=>{try{return localStorage.getItem('cw')||'auto'}catch(e){return 'auto'}})();
 [['auto','Automático'],['noche','Noche'],['aurora','Aurora'],['ondas','Ondas'],['neon','Neón'],['estrellas','Estrellas'],['liso','Liso']].forEach(([k,l])=>{const x=mk('button','wall'+(k==curW?' on':''));x.type='button';x.dataset.w=k;x.innerHTML='<i></i><span>'+l+'</span>';x.onclick=()=>{wall(k);[...wg.children].forEach(y=>y.classList.toggle('on',y==x))};wg.append(x)});
 b.append(mk('div','grp','Apariencia'),seg,mk('div','grp','Fondo del chat'),wg,mk('div','grp',''),out,mk('div','ver','Chaty · versión '+VER))},{full:true})}
$('#prof').onclick=profile;$('#th1').onclick=()=>theme(document.documentElement.dataset.theme=='dark'?'light':'dark');
$('#hamb').onclick=()=>sheet('Chaty',b=>{b.append(actBtn('user','Mi perfil',profile),actBtn('checks','Marcar todo como leído',readAll),actBtn('book','Mensajes guardados',savedMessages),actBtn('smile','Mis stickers',stickerGallery),actBtn('eye','Chats ocultos',hiddenChatsSheet),actBtn('ban','Contactos bloqueados',blockedSheet),actBtn('phone','Dispositivos vinculados',devicesSheet),actBtn('palette','Ajustes',settings),mk('div','ver','Chaty · versión '+VER))});
$('#attach').onclick=attachmentMenu;$('#ver').textContent='Versión '+VER;
$('#bnav').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.t==='set')settings();else if(b.dataset.t==='status')openStatusPage();else document.querySelector('#fch [data-f="'+b.dataset.t+'"]').click()};
document.addEventListener('click',e=>{const b=e.target.closest('.eye');if(!b)return;const i=document.getElementById(b.dataset.for);if(!i)return;const sh=i.type==='password';i.type=sh?'text':'password';b.classList.toggle('on',sh)});$('#photoFile').onchange=e=>{const f=e.target.files[0];e.target.value='';sendMedia(f)};$('#stickerFile').onchange=e=>{const f=e.target.files[0];e.target.value='';stickerMaker(f)};

const scheme=matchMedia('(prefers-color-scheme: dark)');scheme.addEventListener?.('change',()=>{try{if((localStorage.getItem('ct')||'system')==='system')theme('system')}catch(e){theme('system')}});
theme((()=>{try{if(localStorage.getItem('cv')!=='13'){localStorage.setItem('cv','13');localStorage.setItem('ct','dark')}return localStorage.getItem('ct')||'dark'}catch(e){return 'dark'}})());eInit();start();
