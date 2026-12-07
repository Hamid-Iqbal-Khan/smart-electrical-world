(() => {
const $ = id => document.getElementById(id);
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const HERE = 'sew_passkey_here';   // this device has phone-lock login
const LATER = 'sew_setup_later';
const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
                set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} },
                del: k => { try { localStorage.removeItem(k); } catch (e) {} } };

async function api(action, body = {}) {
  const r = await fetch(`api.php?action=${action}`, {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-SEW': '1' },
    body: JSON.stringify(body)
  });
  let j = {};
  try { j = await r.json(); } catch (e) {}
  if (!r.ok) { const err = new Error(j.error || 'Something went wrong. Please try again.'); err.status = r.status; throw err; }
  return j;
}

// ------------------------------------------------------------ app mode (Android app opens /admin/?app=1)
const params = new URLSearchParams(location.search);
try { if (params.get('app') === '1') sessionStorage.setItem('sew_app', '1'); } catch (e) {}
const appMode = (() => { try { return sessionStorage.getItem('sew_app') === '1'; } catch (e) { return false; } })()
  || matchMedia('(display-mode: standalone)').matches || document.referrer.startsWith('android-app://');
const SITE = 'https://smartew.in/' + (appMode ? '?app=1' : '');
const SKIP = 'sew_skip';
function goToSite() { store.set(SKIP, '1'); location.href = SITE; }

const webauthnOK = !!(window.PublicKeyCredential && navigator.credentials);
async function platformOK() {
  try { return webauthnOK && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch (e) { return false; }
}

// ------------------------------------------------------------ lock screen
const lockErr = msg => { $('lockError').textContent = msg || ''; $('lockError').hidden = !msg; };
let state = {};

async function start() {
  try { state = await api('state'); } catch (e) { state = {}; }
  if (state.loggedIn) return openApp();
  showLock();
}

async function showLock(auto = true) {
  if (appMode && auto && store.get(SKIP) === '1' && store.get(HERE) !== '1' && params.get('login') !== '1') { location.replace(SITE); return; }
  $('app').hidden = true; $('lock').hidden = false; lockErr('');
  $('skipBox').hidden = !appMode;
  document.querySelector('.back').hidden = appMode;
  const canUnlock = state.hasPasskeys && await platformOK();
  $('unlockBox').hidden = !canUnlock;
  $('loginForm').hidden = canUnlock;
  $('usePhoneLock').hidden = !canUnlock;
  if (canUnlock && auto) unlock(true);
  else setTimeout(() => $('username').focus(), 50);
}

async function unlock(auto = false) {
  lockErr('');
  const btn = $('unlockBtn'); btn.disabled = true;
  try {
    const o = await api('auth_options');
    const cred = await navigator.credentials.get({ publicKey: {
      challenge: unb64u(o.challenge), rpId: o.rpId, timeout: o.timeout, userVerification: o.userVerification,
      allowCredentials: o.allowCredentials.map(c => ({ type: 'public-key', id: unb64u(c.id) }))
    }});
    const r = cred.response;
    await api('auth_finish', { id: cred.id, clientDataJSON: b64u(r.clientDataJSON),
      authenticatorData: b64u(r.authenticatorData), signature: b64u(r.signature) });
    store.set(HERE, '1');
    openApp();
  } catch (e) {
    // Auto-start can be blocked until the user taps; stay quiet in that case
    if (!(auto && e.name === 'NotAllowedError')) {
      lockErr(e.name === 'NotAllowedError' ? 'Unlock was cancelled. Tap the button to try again.' : e.message);
    }
  } finally { btn.disabled = false; }
}

$('unlockBtn').onclick = () => unlock(false);
$('skipBtn').onclick = goToSite;
$('usePassword').onclick = () => { $('unlockBox').hidden = true; $('loginForm').hidden = false; lockErr(''); $('username').focus(); };
$('usePhoneLock').onclick = () => { $('loginForm').hidden = true; $('unlockBox').hidden = false; lockErr(''); };

$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  lockErr('');
  const btn = $('loginBtn'); btn.disabled = true; btn.textContent = 'Signing in…';
  try {
    await api('login', { username: $('username').value, password: $('password').value });
    // Let the browser offer to save the password
    if (window.PasswordCredential) {
      try { await navigator.credentials.store(new PasswordCredential({ id: $('username').value, password: $('password').value })); } catch (x) {}
    }
    $('password').value = '';
    openApp();
  } catch (x) { lockErr(x.message); }
  finally { btn.disabled = false; btn.textContent = 'Sign in'; }
});

// ------------------------------------------------------------ phone-lock setup
async function setupPasskey() {
  const o = await api('reg_options');
  const cred = await navigator.credentials.create({ publicKey: {
    challenge: unb64u(o.challenge), rp: o.rp,
    user: { id: unb64u(o.user.id), name: o.user.name, displayName: o.user.displayName },
    pubKeyCredParams: o.pubKeyCredParams, authenticatorSelection: o.authenticatorSelection,
    excludeCredentials: o.excludeCredentials.map(c => ({ type: 'public-key', id: unb64u(c.id) })),
    timeout: o.timeout, attestation: o.attestation
  }});
  const r = cred.response;
  if (typeof r.getPublicKey !== 'function' || !r.getPublicKey()) throw new Error('This browser can’t set up phone lock login. Try Chrome or Safari.');
  const ua = navigator.userAgent;
  const device = /Android/i.test(ua) ? 'Android phone' : /iPhone|iPad/i.test(ua) ? 'iPhone' : /Mac/i.test(ua) ? 'Mac' : /Windows/i.test(ua) ? 'Windows PC' : 'Device';
  const res = await api('reg_finish', { id: cred.id, clientDataJSON: b64u(r.clientDataJSON),
    authenticatorData: b64u(r.getAuthenticatorData()), publicKey: b64u(r.getPublicKey()),
    alg: r.getPublicKeyAlgorithm(), device });
  store.set(HERE, '1'); store.del(LATER);
  return res;
}
async function runSetup(btn) {
  btn.disabled = true;
  try {
    const res = await setupPasskey();
    $('setupBanner').hidden = true;
    state.passkeyCount = res.passkeyCount;
    toast('Done. Next time, unlock with your phone lock.');
  } catch (e) {
    toast(e.name === 'InvalidStateError' ? 'Phone lock is already on for this device.' :
          e.name === 'NotAllowedError' ? 'Setup was cancelled.' : e.message);
    if (e.name === 'InvalidStateError') { store.set(HERE, '1'); $('setupBanner').hidden = true; }
  } finally { btn.disabled = false; }
}
$('setupBtn').onclick = () => runSetup($('setupBtn'));
$('setupLater').onclick = () => { store.set(LATER, String(Date.now())); $('setupBanner').hidden = true; };

// ------------------------------------------------------------ booking notifications
const pushOK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const NLATER = 'sew_notify_later';
let swReg = null;
async function swReady() {
  if (!pushOK) return null;
  if (!swReg) swReg = await navigator.serviceWorker.register('sw.js', { scope: './' });
  await navigator.serviceWorker.ready;
  return swReg;
}
function deviceName() {
  const ua = navigator.userAgent;
  return /Android/i.test(ua) ? 'Android phone' : /iPhone|iPad/i.test(ua) ? 'iPhone' : /Mac/i.test(ua) ? 'Mac' : /Windows/i.test(ua) ? 'Windows PC' : 'Device';
}
async function subscribePush() {
  const reg = await swReady();
  if (!reg) throw new Error('This browser can’t show notifications.');
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notifications are blocked. Allow them for this app in your phone settings.');
  const { key } = await api('push_key');
  let sub = await reg.pushManager.getSubscription();
  if (sub) {
    // Re-subscribe if the server key changed
    const cur = sub.options && sub.options.applicationServerKey ? b64u(sub.options.applicationServerKey) : key;
    if (cur !== key) { await sub.unsubscribe(); sub = null; }
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64u(key) });
  const j = sub.toJSON();
  await api('push_subscribe', { endpoint: j.endpoint, keys: j.keys, device: deviceName() });
  return sub;
}
async function initNotifications() {
  if (!pushOK) return;
  try {
    await swReady();
    if (Notification.permission === 'granted') { await subscribePush(); $('notifyBanner').hidden = true; return; }
  } catch (e) {}
  const later = +store.get(NLATER) || 0;
  $('notifyBanner').hidden = Notification.permission === 'denied' || Date.now() - later < 3 * 864e5;
}
async function turnOnNotifications(btn) {
  btn.disabled = true;
  try {
    await subscribePush();
    $('notifyBanner').hidden = true;
    const t = await api('push_test');
    toast(t.ok ? 'Notifications are on. A test alert is on its way.' : 'Notifications are on.');
  } catch (e) { toast(e.message); }
  finally { btn.disabled = false; }
}
$('notifyBtn').onclick = () => turnOnNotifications($('notifyBtn'));
$('notifyLater').onclick = () => { store.set(NLATER, String(Date.now())); $('notifyBanner').hidden = true; };
$('notifyOn').onclick = () => { $('sheet').hidden = true; turnOnNotifications($('notifyOn')); };
$('notifyTest').onclick = async () => {
  try { const t = await api('push_test'); toast(t.sent ? `Test sent to ${t.sent} device${t.sent > 1 ? 's' : ''}.` : 'No devices have notifications on yet.'); }
  catch (e) { toast(e.message); }
};
if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => { if (e.data === 'refresh' && !$('app').hidden) load(true); });

// Offer the Android app only in a normal Android browser (not inside the app itself)
const inApp = appMode;
if (/Android/i.test(navigator.userAgent) && !inApp) document.querySelectorAll('.app-dl').forEach(a => { a.hidden = false; });

// ------------------------------------------------------------ dashboard
let bookings = [], filter = 'new', timer = null;

async function openApp() {
  store.del(SKIP);
  $('siteBtn').href = SITE;
  $('lock').hidden = true; $('app').hidden = false;
  const later = +store.get(LATER) || 0;
  $('setupBanner').hidden = !(await platformOK()) || store.get(HERE) === '1' || Date.now() - later < 7 * 864e5;
  initNotifications();
  await load();
  clearInterval(timer);
  timer = setInterval(() => { if (!document.hidden) load(true); }, 30000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('app').hidden) load(true); });

async function load(quiet = false) {
  const rb = $('refreshBtn'); if (!quiet) rb.classList.add('spin');
  try {
    const prevNew = bookings.filter(b => b.status === 'new').length;
    const j = await api('bookings');
    bookings = j.bookings || [];
    const nowNew = bookings.filter(b => b.status === 'new').length;
    if (quiet && nowNew > prevNew) toast(`${nowNew - prevNew} new booking${nowNew - prevNew > 1 ? 's' : ''}`);
    render();
  } catch (e) {
    if (e.status === 401) { clearInterval(timer); state.loggedIn = false; return showLock(); }
    if (!quiet) toast(e.message);
  } finally { rb.classList.remove('spin'); }
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function ago(iso) {
  const d = new Date(iso), s = (Date.now() - d) / 1000;
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}
function waNumber(p) { const d = String(p).replace(/\D/g, ''); return d.length === 10 ? '91' + d : d.replace(/^0/, '91'); }

const firstName = n => { const f = String(n || '').trim().split(/\s+/)[0] || ''; return f ? f[0].toUpperCase() + f.slice(1).toLowerCase() : ''; };
const svcList = b => (b.services && b.services.length ? b.services : String(b.service || '').split(',').map(x => x.trim()).filter(Boolean));
// Messages to the customer in their chosen language (Hindi is written in English letters)
const langOf = b => b.lang === 'hi' ? 'hi' : 'en';
function replyLink(b) {
  const name = firstName(b.name), svc = svcList(b).join(', ');
  const text = langOf(b) === 'hi'
    ? `Namaste${name ? ' ' + name + ' ji' : ''}, Smart Electrical World se baat kar rahe hain. Aapki ${svc} ki booking hamein mil gayi hai. Technician kab aaye, aapke liye kaunsa time theek rahega?`
    : `Hi${name ? ' ' + name : ''}, this is Smart Electrical World about your ${svc} booking. What time would suit you for our technician to visit?`;
  return `https://wa.me/${waNumber(b.phone)}?text=${encodeURIComponent(text)}`;
}
function feedbackLink(b) {
  const name = firstName(b.name), svc = svcList(b).join(', ');
  const text = langOf(b) === 'hi'
    ? `Namaste${name ? ' ' + name + ' ji' : ''}, ${svc} ke kaam ke liye Smart Electrical World ko chunne ke liye dhanyavaad.\n\n`
      + `Hamara kaam kaisa laga? Technician, kaam aur cost ko rating dijiye (sirf 30 second lagenge):\n${b.feedbackUrl}\n\n`
      + `Shukriya!\nSmart Electrical World\n072751 35887`
    : `Hi${name ? ' ' + name : ''}, thank you for choosing Smart Electrical World for your ${svc} work.\n\n`
      + `We'd love to hear how it went. Please rate your technician, the work and the cost (takes 30 seconds):\n${b.feedbackUrl}\n\n`
      + `Thank you!\nSmart Electrical World\n072751 35887`;
  return `https://wa.me/${waNumber(b.phone)}?text=${encodeURIComponent(text)}`;
}
const starStr = n => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n));
function feedbackBlock(b) {
  if (b.status !== 'done') return '';
  const f = b.feedback;
  if (!f) return `<div class="fb fb-wait"><span>Waiting for the customer's feedback.</span>
      <a class="btn btn-ghost fb-ask" href="${esc(feedbackLink(b))}" target="_blank" rel="noopener">Ask again on WhatsApp</a></div>`;
  return `<div class="fb">
      <div class="fb-head"><b>Customer feedback</b><span class="fb-overall">${starStr(f.overall)} ${f.overall}/5</span></div>
      <div class="fb-rows">
        <span>Technician</span><span class="st">${starStr(f.behaviour)}</span>
        <span>Work</span><span class="st">${starStr(f.work)}</span>
        <span>Cost</span><span class="st">${starStr(f.cost)}</span>
      </div>
      ${f.comment ? `<p class="fb-comment">“${esc(f.comment)}”</p>` : ''}
      ${f.consent && f.comment ? `<label class="fb-pub"><input type="checkbox" class="pub" ${f.published ? 'checked' : ''}> Show on website reviews</label>`
        : `<span class="fb-note">${f.consent ? 'No comment to show on the website.' : 'Customer asked not to show this on the website.'}</span>`}
    </div>`;
}

function render() {
  const count = s => bookings.filter(b => b.status === s).length;
  $('cNew').textContent = count('new'); $('cContacted').textContent = count('contacted');
  $('cDone').textContent = count('done'); $('cAll').textContent = bookings.length;
  const list = filter === 'all' ? bookings : bookings.filter(b => b.status === filter);
  $('empty').hidden = list.length > 0;
  $('empty').textContent = bookings.length === 0
    ? 'No bookings yet. When a customer books a visit on the website, it shows up here.'
    : 'Nothing here right now.';
  $('list').innerHTML = list.map(b => {
    return `<article class="card" data-id="${esc(b.id)}">
      <div class="card-head"><h2>${esc(b.service)}${b.status === 'new' ? '<span class="badge">New</span>' : ''}</h2><span class="when">${esc(ago(b.created))}</span></div>
      <div class="meta">
        <div><b>${esc(b.name)}</b></div>
        <div><a href="tel:${esc(b.phone.replace(/[^\d+]/g, ''))}">${esc(b.phone)}</a></div>
        <div>${esc(b.area)}</div>
      </div>
      ${b.details ? `<p class="details">${esc(b.details)}</p>` : ''}
      ${b.photos && b.photos.length ? `<div class="pics">${b.photos.map((p, i) => `<button data-src="${esc(p)}" aria-label="Open photo ${i + 1}"><img src="${esc(p)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
      <div class="actions">
        <a class="btn btn-dark" href="tel:${esc(b.phone.replace(/[^\d+]/g, ''))}">Call</a>
        <a class="btn btn-wa" href="${esc(replyLink(b))}" target="_blank" rel="noopener">WhatsApp</a>
      </div>
      <div class="lang-row"><span>Message language</span>
        <button class="lang ${langOf(b) === 'en' ? 'on' : ''}" data-l="en">English</button>
        <button class="lang ${langOf(b) === 'hi' ? 'on' : ''}" data-l="hi">Hindi</button>
      </div>
      ${feedbackBlock(b)}
      <div class="status-row"><span>Status</span>
        ${['new', 'contacted', 'done'].map(s => `<button class="chip ${b.status === s ? 'on' : ''}" data-s="${s}">${s[0].toUpperCase() + s.slice(1)}</button>`).join('')}
        <button class="del">Delete</button>
      </div>
    </article>`;
  }).join('');
}

$('list').addEventListener('click', async e => {
  const card = e.target.closest('.card'); if (!card) return;
  const id = card.dataset.id;
  const pic = e.target.closest('.pics button');
  if (pic) { $('viewerImg').src = pic.dataset.src; $('viewer').hidden = false; return; }
  const chip = e.target.closest('.chip');
  if (chip) {
    const b = bookings.find(x => x.id === id);
    const toDone = chip.dataset.s === 'done' && b.status !== 'done';
    // Open WhatsApp immediately (inside the tap) with the feedback request for this customer
    if (toDone && !b.feedback && b.feedbackUrl) window.open(feedbackLink(b), '_blank', 'noopener');
    try {
      await api('update', { id, status: chip.dataset.s }); b.status = chip.dataset.s; render();
      if (toDone) toast(b.feedback ? 'Marked as done' : 'Marked as done. Send the feedback message in WhatsApp.');
    } catch (x) { toast(x.message); }
    return;
  }
  const lng = e.target.closest('.lang');
  if (lng) {
    const b = bookings.find(x => x.id === id);
    if (langOf(b) === lng.dataset.l) return;
    try { await api('update', { id, lang: lng.dataset.l }); b.lang = lng.dataset.l; render(); toast(lng.dataset.l === 'hi' ? 'Messages will be in Hindi' : 'Messages will be in English'); }
    catch (x) { toast(x.message); }
    return;
  }
  const pub = e.target.closest('.pub');
  if (pub) {
    const b = bookings.find(x => x.id === id);
    try { const r = await api('update', { id, publish: pub.checked }); b.feedback = r.booking.feedback; toast(pub.checked ? 'Now showing on the website' : 'Removed from the website'); }
    catch (x) { pub.checked = !pub.checked; toast(x.message); }
    return;
  }
  if (e.target.closest('.del')) {
    if (!confirm('Delete this booking? This can’t be undone.')) return;
    try { await api('update', { id, delete: true }); bookings = bookings.filter(x => x.id !== id); render(); toast('Booking deleted'); }
    catch (x) { toast(x.message); }
    return;
  }
  // Tapping WhatsApp or Call on a new booking marks it as contacted
  const act = e.target.closest('.actions a');  // Call / WhatsApp buttons only
  if (act) {
    const b = bookings.find(x => x.id === id);
    if (b && b.status === 'new') { api('update', { id, status: 'contacted' }).then(() => { b.status = 'contacted'; render(); }).catch(() => {}); }
  }
});
$('viewer').onclick = () => { $('viewer').hidden = true; $('viewerImg').removeAttribute('src'); };

$('filters').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  filter = b.dataset.f;
  [...$('filters').children].forEach(x => x.classList.toggle('on', x === b));
  render();
});
$('refreshBtn').onclick = () => load();

// ------------------------------------------------------------ settings
$('menuBtn').onclick = async () => {
  let n = state.passkeyCount;
  try { const s = await api('state'); n = s.passkeyCount; state.passkeyCount = n; } catch (e) {}
  $('passkeyInfo').textContent = n ? `Phone lock login is on for ${n} device${n > 1 ? 's' : ''}.` : 'Phone lock login is off.';
  $('addDevice').hidden = !(await platformOK());
  $('removeDevices').hidden = !n;
  const perm = pushOK ? Notification.permission : 'unsupported';
  let subbed = false;
  try { const reg = pushOK && await swReady(); subbed = !!(reg && await reg.pushManager.getSubscription()); } catch (e) {}
  $('notifyInfo').textContent = perm === 'unsupported' ? 'This browser can’t show notifications.'
    : perm === 'denied' ? 'Notifications are blocked on this device. Allow them in your phone settings.'
    : subbed ? 'Booking notifications are on for this device.' : 'Booking notifications are off on this device.';
  $('notifyOn').hidden = !pushOK || perm === 'denied' || subbed;
  $('notifyTest').hidden = !subbed;
  $('sheet').hidden = false;
};
$('closeSheet').onclick = () => { $('sheet').hidden = true; };
$('sheet').onclick = e => { if (e.target === $('sheet')) $('sheet').hidden = true; };
$('addDevice').onclick = async () => { $('sheet').hidden = true; await runSetup($('addDevice')); };
$('removeDevices').onclick = async () => {
  if (!confirm('Turn off phone lock login on all devices? You’ll sign in with your password until you turn it on again.')) return;
  try { await api('remove_passkeys'); store.del(HERE); state.passkeyCount = 0; $('sheet').hidden = true; toast('Phone lock login turned off'); }
  catch (e) { toast(e.message); }
};
$('logoutBtn').onclick = async () => {
  try { await api('logout'); } catch (e) {}
  clearInterval(timer); $('sheet').hidden = true;
  state = await api('state').catch(() => ({}));
  showLock(false);
};

let toastT;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200); }

start();
})();
