// ─────────────────────────────────────────────
//  STATE
// ─────────────────────────────────────────────
let curUser = null;
let authMode = 'login';
let pickedFile = null;
let userText = '';
let loadInterval = null;
let loadBarTimer = null;
let loadPct = 0;

const NO_NAV = new Set(['screen-splash','screen-auth','screen-loading','screen-results']);

// ─────────────────────────────────────────────
//  STORAGE
// ─────────────────────────────────────────────
const S = {
  users:   () => JSON.parse(localStorage.getItem('ssk_users') || '[]'),
  setUsers: v => localStorage.setItem('ssk_users', JSON.stringify(v)),
  me:      () => JSON.parse(localStorage.getItem('ssk_me') || 'null'),
  setMe:   v  => { localStorage.setItem('ssk_me', JSON.stringify(v)); curUser = v; },
  lb:      () => JSON.parse(localStorage.getItem('ssk_lb') || '{}'),
  setLb:   v  => localStorage.setItem('ssk_lb', JSON.stringify(v)),
  cmts:    id => JSON.parse(localStorage.getItem('ssk_c_' + id) || '[]'),
  setCmts: (id, v) => localStorage.setItem('ssk_c_' + id, JSON.stringify(v))
};

function initLb() {
  const lb = S.lb();
  if (Object.keys(lb).length > 0) return;
  S.setLb({
    angbo: { username:'angbo', displayName:'Angbo', emoji:'😭', score:87, tier:'EXTRA CRISPY 💀', timestamp: Date.now() - 3600000 },
    jane:  { username:'jane',  displayName:'Jane',  emoji:'😂', score:72, tier:'Well Done 🔥',   timestamp: Date.now() - 7200000 },
    kosei: { username:'kosei', displayName:'Kosei', emoji:'🌹', score:61, tier:'Well Done 🔥',   timestamp: Date.now() - 10800000 }
  });
}

// ─────────────────────────────────────────────
//  SCREEN ROUTING
// ─────────────────────────────────────────────
function showScreen(id) {
  const fid = id.startsWith('screen-') ? id : 'screen-' + id;
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const el = document.getElementById(fid);
  if (el) el.classList.add('active');

  const nav = document.getElementById('bottom-nav');
  if (NO_NAV.has(fid)) {
    nav.classList.add('hidden');
  } else {
    nav.classList.remove('hidden');
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    if (fid === 'screen-home' || fid === 'screen-paste') document.getElementById('nav-home').classList.add('active');
    else if (fid === 'screen-friends')  document.getElementById('nav-friends').classList.add('active');
    else if (fid === 'screen-settings') document.getElementById('nav-settings').classList.add('active');
  }

  if (fid === 'screen-home')     refreshHome();
  if (fid === 'screen-friends')  renderLb();
  if (fid === 'screen-settings') renderSettings();
}

function navHome()     { showScreen('home'); }
function navFriends()  { showScreen('friends'); }
function navSettings() { showScreen('settings'); }

// ─────────────────────────────────────────────
//  AUTH
// ─────────────────────────────────────────────
function switchTab(mode) {
  authMode = mode;
  document.getElementById('tab-login').classList.toggle('active', mode === 'login');
  document.getElementById('tab-signup').classList.toggle('active', mode === 'signup');
  document.getElementById('signup-extra').style.display = mode === 'signup' ? 'block' : 'none';
  document.getElementById('auth-cta').textContent = mode === 'login' ? "Let's Go" : 'Sign Up';
  hideAuthErr();
}

function showAuthErr(msg) {
  const el = document.getElementById('auth-err');
  el.textContent = msg;
  el.classList.add('show');
  const wrap = document.getElementById('auth-form-wrap');
  wrap.classList.remove('do-shake');
  void wrap.offsetWidth;
  wrap.classList.add('do-shake');
  setTimeout(() => wrap.classList.remove('do-shake'), 500);
}

function hideAuthErr() { document.getElementById('auth-err').classList.remove('show'); }

function handleAuth() {
  const uname = document.getElementById('inp-user').value.trim();
  const pass  = document.getElementById('inp-pass').value;
  if (!uname || !pass) { showAuthErr('fill everything in bestie 💀'); return; }
  const users = S.users();
  if (authMode === 'login') {
    const u = users.find(x => x.username === uname && x.password === pass);
    if (!u) { showAuthErr('wrong credentials bestie 💀'); return; }
    S.setMe(u); showScreen('home');
  } else {
    if (users.find(x => x.username === uname)) { showAuthErr('username taken lol 💀'); return; }
    const dname = document.getElementById('inp-name').value.trim() || uname;
    const emoji = document.getElementById('inp-emoji').value.trim() || '😊';
    const nu = { username: uname, password: pass, displayName: dname, emoji, cookedCount: 0, lastLaid: null };
    users.push(nu); S.setUsers(users); S.setMe(nu); showScreen('home');
  }
}

// ─────────────────────────────────────────────
//  HOME
// ─────────────────────────────────────────────
function refreshHome() {
  if (!curUser) return;
  document.getElementById('home-greet').textContent = `hey ${curUser.displayName} 👋`;
  document.getElementById('stat-cooked').textContent = curUser.cookedCount || 0;
  if (curUser.lastLaid) {
    const days = Math.floor((Date.now() - curUser.lastLaid) / 86400000);
    document.getElementById('stat-w').textContent = days === 0 ? 'today!' : days + 'd';
  } else {
    document.getElementById('stat-w').textContent = 'never lol';
  }
}

function goPaste(mode) {
  showScreen('paste');
  if (mode === 'text') document.getElementById('text-area').focus();
}

// ─────────────────────────────────────────────
//  PASTE / UPLOAD
// ─────────────────────────────────────────────
function handleTextChange() {
  const raw = document.getElementById('text-area').value;
  const words = raw.trim() === '' ? 0 : raw.trim().split(/\s+/).length;
  document.getElementById('word-count').textContent = Math.max(0, 100 - words) + ' words left';
  if (words > 100) document.getElementById('text-area').value = raw.trim().split(/\s+/).slice(0, 100).join(' ');
  userText = document.getElementById('text-area').value;
  syncCalcBtn();
}

function handleFile(e) { const f = e.target.files[0]; if (f) applyFile(f); }

function handleDrop(e) {
  e.preventDefault();
  document.getElementById('upload-zone').classList.remove('drag');
  const f = e.dataTransfer.files[0];
  if (f && f.type.startsWith('image/')) applyFile(f);
}

function applyFile(f) {
  pickedFile = f;
  document.getElementById('file-nm').textContent = f.name;
  const kb = f.size / 1024;
  document.getElementById('file-sz').textContent = kb < 1024 ? kb.toFixed(1) + ' KB' : (kb/1024).toFixed(1) + ' MB';
  document.getElementById('file-card').classList.add('show');
  syncCalcBtn();
}

function removeFile() {
  pickedFile = null;
  document.getElementById('file-card').classList.remove('show');
  document.getElementById('file-input').value = '';
  syncCalcBtn();
}

function syncCalcBtn() {
  document.getElementById('calc-btn').disabled = !(pickedFile || userText.trim().length >= 10);
}

// ─────────────────────────────────────────────
//  LOADING
// ─────────────────────────────────────────────
const LOAD_MSGS = [
  'reading the red flags... 🚩',
  "calculating your L's... 📊",
  'consulting the cookbook... 📖',
  'running the vibe check... ✨',
  'oh no... 😬',
  'this is not looking good... 💀',
  'almost there... 🍳',
  'the council is deliberating... 👨‍⚖️',
  'yeah you might be cooked... 💀',
  'final verdict incoming... ⚖️'
];

function startLoad() {
  if (loadInterval) clearInterval(loadInterval);
  if (loadBarTimer) clearInterval(loadBarTimer);

  const bar = document.getElementById('load-bar');
  bar.style.transition = 'none';
  bar.style.width = '0%';
  loadPct = 0;

  const txt = document.getElementById('load-txt');
  txt.textContent = LOAD_MSGS[0];
  let mi = 0;

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      loadBarTimer = setInterval(() => {
        const remaining = 93 - loadPct;
        loadPct = Math.min(93, loadPct + remaining * 0.05);
        bar.style.transition = 'width 0.4s linear';
        bar.style.width = loadPct + '%';
      }, 400);
    });
  });

  loadInterval = setInterval(() => {
    mi = (mi + 1) % LOAD_MSGS.length;
    txt.textContent = LOAD_MSGS[mi];
  }, 800);
}

function stopLoad() {
  clearInterval(loadInterval);
  clearInterval(loadBarTimer);
  const bar = document.getElementById('load-bar');
  bar.style.transition = 'width 0.3s ease';
  bar.style.width = '100%';
}

// ─────────────────────────────────────────────
//  CALCULATE + API
// ─────────────────────────────────────────────
function doCalculate() {
  showScreen('loading');
  startLoad();
  runResults();
}

function toBase64(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(new Error("file read failed"));
    r.readAsDataURL(file);
  });
}

const LEVEL_FOLDERS = {
  'Raw':          'raw',
  'Medium Rare':  'medium-rare',
  'Medium':       'medium',
  'Fried':    'well-done',
  'ASHES': 'extra-crispy'
};

async function gifFor(level) {
  let folder = 'extra-crispy';
  for (const [key, val] of Object.entries(LEVEL_FOLDERS)) {
    if (level.includes(key)) { folder = val; break; }
  }
  try {
    const res = await fetch(`/api/gifs/${folder}`);
    const files = await res.json();
    if (!files.length) return null;
    const pick = files[Math.floor(Math.random() * files.length)];
    return `/assets/${folder}/${pick}`;
  } catch(e) { return null; }
}

async function runResults() {
  let score = 50;
  let level = 'Medium 🍳';
  let reason = 'the app is cooked, not you. try again.';

  try {
    const body = {};
    if (pickedFile) {
      const base64 = await toBase64(pickedFile);
      body.image = base64.split(",")[1];
      body.imageType = pickedFile.type;
    }
    if (userText.trim().length >= 10) body.text = userText;

    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });

    const raw = await res.text();
    console.log("API response:", raw);

    const parsed = JSON.parse(raw.replace(/```json|```/g, "").trim());
    if (parsed.error) throw new Error(parsed.error);

    score  = Number(parsed.score)  || 50;
    level  = String(parsed.level   || 'Medium 🍳');
    reason = String(parsed.reason  || 'no verdict given');

  } catch(err) {
    console.error("runResults error:", err);
    reason = err.message;
  }

  stopLoad();

  setTimeout(async () => {
    const gif = await gifFor(level);
    if (gif) document.getElementById('res-gif').src = gif;
    document.getElementById('res-score').textContent = score + '% Cooked';
    document.getElementById('res-tier').textContent  = level;
    document.getElementById('res-quote').textContent = reason;

    if (curUser) {
      // update user stats
      const users = S.users();
      const idx = users.findIndex(u => u.username === curUser.username);
      if (idx !== -1) {
        users[idx].cookedCount = (users[idx].cookedCount || 0) + 1;
        if (score < 30) users[idx].lastLaid = Date.now();
        S.setUsers(users);
        S.setMe(users[idx]);
      }

      // update leaderboard — one entry per user, always overwrite
      const lb = S.lb();
      lb[curUser.username] = {
        username: curUser.username,
        displayName: curUser.displayName,
        emoji: curUser.emoji,
        score,
        tier: level,
        timestamp: Date.now()
      };
      S.setLb(lb);
    }

    showScreen('results');
    confetti();
    resetPaste();
  }, 400);
}

function resetPaste() {
  pickedFile = null; userText = '';
  document.getElementById('text-area').value = '';
  document.getElementById('word-count').textContent = '100 words left';
  document.getElementById('file-card').classList.remove('show');
  document.getElementById('file-input').value = '';
  document.getElementById('calc-btn').disabled = true;
}

// ─────────────────────────────────────────────
//  CONFETTI
// ─────────────────────────────────────────────
function confetti() {
  const cols = ['#FF3B3B','#FFD700','#FF69B4','#00CED1','#FF8C00','#7B68EE','#00FF7F'];
  const app = document.getElementById('app');
  for (let i = 0; i < 40; i++) {
    setTimeout(() => {
      const p = document.createElement('div');
      p.className = 'confetti';
      const sz = Math.random() * 8 + 6;
      const dur = (Math.random() * 1.5 + 2.5).toFixed(2);
      const del = (Math.random() * 0.7).toFixed(2);
      p.style.cssText = `left:${Math.random()*100}%;width:${sz}px;height:${(sz*0.55).toFixed(1)}px;background:${cols[Math.floor(Math.random()*cols.length)]};animation-duration:${dur}s;animation-delay:${del}s;transform:rotate(${Math.random()*360}deg)`;
      app.appendChild(p);
      setTimeout(() => p.remove(), (parseFloat(dur)+parseFloat(del)+0.5)*1000);
    }, i * 28);
  }
}

// ─────────────────────────────────────────────
//  LEADERBOARD — one entry per user
// ─────────────────────────────────────────────
function timeAgo(ts) {
  const d = Date.now() - ts, m = Math.floor(d/60000);
  if (m < 1) return 'just now';
  if (m < 60) return m + (m===1?' min ago':' mins ago');
  const h = Math.floor(m/60);
  if (h < 24) return h + (h===1?' hour ago':' hours ago');
  const day = Math.floor(h/24);
  return day + (day===1?' day ago':' days ago');
}

function badgeFor(tier) {
  if (tier.includes('ASHES')) return 'ASHES';
  if (tier.includes('Fried'))    return 'fried';
  if (tier.includes('Medium Rare'))  return 'medium rare';
  if (tier.includes('Medium'))       return 'cooked';
  return 'raw';
}

function esc(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }

function renderLb() {
  const lb = S.lb();
  const sorted = Object.values(lb).sort((a,b) => b.score - a.score);
  const podEl = document.getElementById('podium');
  podEl.innerHTML = '';

  if (sorted.length === 0) {
    document.getElementById('rank-list').innerHTML = '<div class="empty-lb">no victims yet... be the first 🍳</div>';
    return;
  }

  const slots  = [sorted[1]||null, sorted[0]||null, sorted[2]||null];
  const pclass = ['p2','p1','p3'];
  const pnum   = ['2','1','3'];
  slots.forEach((e,i) => {
    if (!e) return;
    const d = document.createElement('div');
    d.className = 'pod-item ' + pclass[i];
    d.innerHTML = `<div class="pod-crown">👑</div><div class="pod-av">${esc(e.emoji||'😊')}</div><div class="pod-nm">${esc(e.displayName)}</div><div class="pod-sc">${e.score}% cooked</div><div class="pod-pos">${pnum[i]}</div>`;
    podEl.appendChild(d);
  });

  const listEl = document.getElementById('rank-list');
  listEl.innerHTML = '';
  sorted.forEach((e,i) => {
    const cmts = S.cmts(e.username);
    const cmtsHtml = cmts.map(c=>`<div class="cmt-bubble"><strong>${esc(c.author)}</strong>: ${esc(c.text)}</div>`).join('');
    const item = document.createElement('div');
    item.className = 'rank-item';
    item.innerHTML = `
      <div class="rank-row">
        <div class="rank-num">${i+1}</div>
        <div class="rank-av">${esc(e.emoji||'😊')}</div>
        <div class="rank-info"><div class="rank-name">${esc(e.displayName)}</div><div class="rank-time">${timeAgo(e.timestamp)}</div></div>
        <div class="rank-right">
          <span class="badge">${badgeFor(e.tier)}</span>
          <button class="clown-btn" onclick="toggleCmts('${esc(e.username)}',this)">💬 Clown</button>
        </div>
      </div>
      <div class="cmt-section" id="cs-${esc(e.username)}">
        <div class="cmt-list" id="cl-${esc(e.username)}">${cmtsHtml}</div>
        <div class="cmt-form">
          <input class="cmt-input" id="ci-${esc(e.username)}" placeholder="add a clown comment..." maxlength="120" onkeydown="if(event.key==='Enter')sendCmt('${esc(e.username)}')">
          <button class="cmt-send" onclick="sendCmt('${esc(e.username)}')">Send</button>
        </div>
      </div>`;
    listEl.appendChild(item);
  });
}

function toggleCmts(uid, btn) {
  const sec = document.getElementById('cs-'+uid);
  const open = sec.classList.toggle('open');
  btn.textContent = open ? '✕ Close' : '💬 Clown';
}

function sendCmt(uid) {
  const inp = document.getElementById('ci-'+uid);
  const txt = inp.value.trim();
  if (!txt) return;
  const author = curUser ? curUser.displayName : 'Anonymous';
  const cmts = S.cmts(uid);
  cmts.push({ author, text: txt, ts: Date.now() });
  S.setCmts(uid, cmts);
  inp.value = '';
  document.getElementById('cl-'+uid).innerHTML = cmts.map(c=>`<div class="cmt-bubble"><strong>${esc(c.author)}</strong>: ${esc(c.text)}</div>`).join('');
}

// ─────────────────────────────────────────────
//  SETTINGS
// ─────────────────────────────────────────────
function renderSettings() {
  if (!curUser) return;
  document.getElementById('s-avatar-display').textContent = curUser.emoji || '😊';
  document.getElementById('s-dname-display').textContent  = curUser.displayName;
  document.getElementById('s-uname-display').textContent  = '@' + curUser.username;
  document.getElementById('s-inp-name').value  = curUser.displayName;
  document.getElementById('s-inp-emoji').value = curUser.emoji || '😊';
}

function saveProfile() {
  const name  = document.getElementById('s-inp-name').value.trim();
  const emoji = document.getElementById('s-inp-emoji').value.trim();
  if (!name) return;
  const users = S.users();
  const idx = users.findIndex(u => u.username === curUser.username);
  if (idx !== -1) {
    users[idx].displayName = name;
    if (emoji) users[idx].emoji = emoji;
    S.setUsers(users); S.setMe(users[idx]);
  }
  renderSettings();
  showToast('Profile saved ✓');
}

function logout() { localStorage.removeItem('ssk_me'); curUser = null; showScreen('auth'); }

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2200);
}

// ─────────────────────────────────────────────
//  EMOJI PICKER
// ─────────────────────────────────────────────
const EMOJI_GRID = [
  '😀','😃','😄','😁','😆','😅','🤣','😂','🙂','🙃','😉','😊','😇','🥰','😍','🤩','😘','😗','😚','😋',
  '😛','😜','🤪','😝','🤑','🤭','🤫','🤐','😐','😑','😶','😏','😒','🙄','😬','🤥','😌','😔','😪',
  '🤤','😴','😷','🤒','🤕','🤢','🤮','🤧','🥵','🥶','😵','🤯','🤠','🥳','😎','🤓','🧐','😕','😟',
  '🙁','😮','😯','😲','😳','🥺','😦','😧','😨','😰','😥','😢','😭','😱','😖','😣','😞','😓','😩',
  '🤬','😡','😠','🤡','💀','☠️','👻','👽','💩','🤖','😺','😸','😹','😻','😼','🙀','🤝','👍','👎',
  '✌️','🤞','🫶','🙏','💪','🫡','🔥','💯','❤️','🧡','💛','💚','💙','💜','🖤','💔','❣️','💕','🌹',
  '⭐','✨','🎉','👑','🍳','🧑‍🍳','🎂','🐶','🐱','🦁','🐸','🌙','⚡','🌈','☀️','🍕','🍜','🫠','🎭'
];

let emojiPickerEl = null, emojiPickerTarget = null;

function closeEmojiPicker() { if (!emojiPickerEl) return; emojiPickerEl.classList.remove('open'); emojiPickerTarget = null; }
function openEmojiPicker(inp) { if (!emojiPickerEl) return; emojiPickerTarget = inp; emojiPickerEl.classList.add('open'); }

function initEmojiPicker() {
  const app = document.getElementById('app');
  if (!app) return;
  const root = document.createElement('div');
  root.id = 'emoji-picker-root';
  root.className = 'emoji-picker-root';
  root.innerHTML =
    '<div class="emoji-picker-backdrop"></div>' +
    '<div class="emoji-picker-sheet">' +
    '<div class="emoji-picker-head">Tap an emoji</div>' +
    '<div class="emoji-picker-grid" id="emoji-picker-grid"></div>' +
    '<button type="button" class="emoji-picker-done btn-red">Done</button>' +
    '</div>';
  app.appendChild(root);
  emojiPickerEl = root;

  const grid = root.querySelector('#emoji-picker-grid');
  EMOJI_GRID.forEach(sym => {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'emoji-picker-btn'; btn.textContent = sym;
    btn.addEventListener('click', () => {
      if (!emojiPickerTarget) return;
      emojiPickerTarget.value = sym;
      emojiPickerTarget.dispatchEvent(new Event('input', { bubbles: true }));
      closeEmojiPicker();
    });
    grid.appendChild(btn);
  });

  root.querySelector('.emoji-picker-backdrop').addEventListener('click', closeEmojiPicker);
  root.querySelector('.emoji-picker-done').addEventListener('click', closeEmojiPicker);
  root.querySelector('.emoji-picker-sheet').addEventListener('click', e => e.stopPropagation());
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeEmojiPicker(); });

  document.querySelectorAll('input.emoji-input').forEach(inp => {
    inp.addEventListener('click',  e => { e.preventDefault(); openEmojiPicker(inp); });
    inp.addEventListener('focus',  e => { e.preventDefault(); inp.blur(); openEmojiPicker(inp); });
  });
}

// ─────────────────────────────────────────────
//  BOOT
// ─────────────────────────────────────────────
(function boot() {
  initLb();
  initEmojiPicker();
  showScreen('splash');
  const stored = S.me();
  if (stored) { curUser = stored; setTimeout(() => showScreen('home'), 1600); }
  else { setTimeout(() => showScreen('auth'), 2000); }
})();