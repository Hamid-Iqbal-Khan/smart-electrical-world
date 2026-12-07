(() => {
const WA = '917275135887';
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = id => document.getElementById(id);

// ---------- Mobile menu ----------
const menuBtn = $('menuBtn'), nav = $('nav');
menuBtn.addEventListener('click', () => menuBtn.setAttribute('aria-expanded', nav.classList.toggle('open')));
nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
  nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', false);
}));
$('year').textContent = new Date().getFullYear();

// Inside the Android app: show an Admin link in the menu
try {
  if (new URLSearchParams(location.search).get('app') === '1') sessionStorage.setItem('sew_app', '1');
  if (sessionStorage.getItem('sew_app') === '1' || document.referrer.startsWith('android-app://')) $('navAdmin').hidden = false;
} catch (e) {}

// ---------- Hero slideshow ----------
(() => {
  const hero = document.querySelector('.hero');
  const slides = [...document.querySelectorAll('.slide')];
  const tabs = [...document.querySelectorAll('.tab')];
  const caption = $('tabCaption');
  const captions = [
    'New wiring, rewiring, extra points, distribution boards and earthing.',
    'Burning smell, sparking or MCB tripping? We repair and upgrade boards safely.',
    'Fans that run slow or hum, plus LED panels, profile lights and chandeliers.',
    'Wall mounting for any TV size, with cables hidden for the set-top box and soundbar.',
    'HD and IP cameras with live viewing on your phone, for homes and shops.',
    'Router and mesh Wi-Fi, network cabling, smart switches, doorbells and locks.'
  ];
  const DUR = 6000;
  let i = 0, timer = null, paused = false;

  const load = s => { if (s.dataset.src) { s.src = s.dataset.src; delete s.dataset.src; } };
  // Preload the rest once the first photo is in
  window.addEventListener('load', () => slides.forEach(load));

  function go(n) {
    i = (n + slides.length) % slides.length;
    load(slides[i]); load(slides[(i + 1) % slides.length]);
    slides.forEach((s, k) => s.classList.toggle('is-on', k === i));
    tabs.forEach((t, k) => {
      t.setAttribute('aria-selected', k === i);
      const bar = t.querySelector('.bar'); bar.style.animation = 'none'; bar.offsetWidth; bar.style.animation = '';
    });
    caption.textContent = captions[i];
    schedule();
  }
  function schedule() {
    clearTimeout(timer);
    if (!reduce && !paused) timer = setTimeout(() => go(i + 1), DUR);
  }
  hero.style.setProperty('--dur', DUR / 1000 + 's');
  tabs.forEach((t, k) => t.addEventListener('click', () => go(k)));
  const pause = v => { paused = v; hero.classList.toggle('paused', v); if (v) clearTimeout(timer); else schedule(); };
  document.querySelector('.hero-bar').addEventListener('mouseenter', () => pause(true));
  document.querySelector('.hero-bar').addEventListener('mouseleave', () => pause(false));
  document.addEventListener('visibilitychange', () => pause(document.hidden));
  if (reduce) hero.classList.add('paused');
  go(0);
})();

// ---------- Gallery (photos listed by gallery.php from the /gallery folder) ----------
(async () => {
  let items = [];
  try {
    const r = await fetch('gallery.php', { cache: 'no-store' });
    if (r.ok) items = await r.json();
  } catch (e) {}
  if (!Array.isArray(items) || !items.length) return;

  const grid = $('galleryGrid');
  // Blocks of five: one large tile + four small. Leftovers stretch to fill the last row.
  const n = items.length, full = n - (n % 5), rest = n % 5;
  const cls = k => {
    if (k < full) return k % 5 === 0 ? 'big' : '';
    const r = k - full;
    if (rest === 1) return 'full';
    if (rest === 2) return 'wide';
    if (rest === 3) return r === 0 ? 'wide' : '';
    return '';
  };
  grid.innerHTML = items.map((it, k) =>
    `<figure class="g-item ${cls(k)}" tabindex="0" role="button" data-k="${k}" aria-label="Open photo: ${it.caption}">
       <img src="${it.src}" alt="${it.caption}" loading="lazy">
       <figcaption>${it.caption}</figcaption>
     </figure>`).join('');
  $('gallery').hidden = false;
  $('navGallery').hidden = false;

  const lb = $('lightbox'), img = $('lbImg'), cap = $('lbCap');
  let cur = 0;
  const show = k => { cur = (k + items.length) % items.length; img.src = items[cur].src; img.alt = items[cur].caption; cap.textContent = items[cur].caption; };
  const open = k => { show(k); lb.hidden = false; $('lbClose').focus(); };
  const close = () => { lb.hidden = true; };
  grid.addEventListener('click', e => { const f = e.target.closest('.g-item'); if (f) open(+f.dataset.k); });
  grid.addEventListener('keydown', e => { const f = e.target.closest('.g-item'); if (f && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(+f.dataset.k); } });
  $('lbClose').onclick = close; $('lbPrev').onclick = () => show(cur - 1); $('lbNext').onclick = () => show(cur + 1);
  lb.addEventListener('click', e => { if (e.target === lb) close(); });
  document.addEventListener('keydown', e => {
    if (lb.hidden) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') show(cur - 1);
    if (e.key === 'ArrowRight') show(cur + 1);
  });
})();

// ---------- Reviews slider (from reviews.json) ----------
(async () => {
  let reviews = [];
  try {
    const r = await fetch('reviews.php', { cache: 'no-store' });
    if (r.ok) reviews = await r.json();
  } catch (e) {}
  if (!Array.isArray(reviews) || !reviews.length) return;

  const esc = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const track = $('track'), slider = $('slider');
  track.innerHTML = reviews.map(r => {
    const stars = Math.max(1, Math.min(5, +r.rating || 5));
    return `<article class="review">
      <div class="rating" aria-label="${stars} out of 5 stars">${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}</div>
      <blockquote>${esc(r.text)}</blockquote>
      ${r.work ? `<p class="job">${esc(r.work)}</p>` : ''}
      <div class="who"><span class="avatar">${esc((r.name || '?').trim()[0].toUpperCase())}</span>
        <div><b>${esc(r.name)}</b><span>${esc(r.area)}</span></div></div>
    </article>`;
  }).join('');
  slider.hidden = false;
  if (reviews.length > 1) $('sliderNav').hidden = false;

  let idx = 0, timer = null;
  const perView = () => window.innerWidth <= 760 ? 1 : window.innerWidth <= 980 ? 2 : 3;
  const maxIdx = () => Math.max(0, reviews.length - perView());
  const step = () => { const c = track.children[0]; return c.getBoundingClientRect().width + parseFloat(getComputedStyle(track).gap); };
  const render = () => { track.style.transform = `translateX(${-idx * step()}px)`; };
  const go = n => { const m = maxIdx(); idx = n > m ? 0 : n < 0 ? m : n; render(); auto(); };
  const auto = () => { clearInterval(timer); if (!reduce && maxIdx() > 0) timer = setInterval(() => go(idx + 1), 5000); };

  $('nextBtn').onclick = () => go(idx + 1);
  $('prevBtn').onclick = () => go(idx - 1);
  slider.addEventListener('mouseenter', () => clearInterval(timer));
  slider.addEventListener('mouseleave', auto);
  window.addEventListener('resize', () => { idx = Math.min(idx, maxIdx()); render(); });

  // Swipe / drag
  let x0 = null, dx = 0;
  slider.addEventListener('pointerdown', e => { x0 = e.clientX; dx = 0; slider.classList.add('dragging'); clearInterval(timer); });
  window.addEventListener('pointermove', e => { if (x0 === null) return; dx = e.clientX - x0; track.style.transform = `translateX(${-idx * step() + dx}px)`; });
  window.addEventListener('pointerup', () => {
    if (x0 === null) return;
    slider.classList.remove('dragging'); x0 = null;
    if (Math.abs(dx) > 50) go(idx + (dx < 0 ? 1 : -1)); else { render(); auto(); }
  });
  auto();
})();

// ---------- Forms open WhatsApp with the message ready ----------
const sendWA = lines => window.open(`https://wa.me/${WA}?text=${encodeURIComponent(lines.filter(Boolean).join('\n'))}`, '_blank');

// ---------- Booking with photo upload ----------
(() => {
  const form = $('bookForm'), input = $('photos'), thumbs = $('thumbs'), zone = $('dropzone');
  const err = $('bookError'), btn = $('bookBtn'), done = $('bookDone');
  const MAX = 5;
  let files = [];

  const showError = msg => { err.textContent = msg; err.hidden = !msg; };

  function addFiles(list) {
    showError('');
    for (const f of list) {
      if (!f.type.startsWith('image/') && !/\.(heic|heif)$/i.test(f.name)) continue;
      if (files.length >= MAX) { showError(`You can add up to ${MAX} photos.`); break; }
      files.push(f);
    }
    renderThumbs();
  }
  function renderThumbs() {
    thumbs.innerHTML = '';
    files.forEach((f, k) => {
      const li = document.createElement('li');
      const img = document.createElement('img');
      img.alt = `Photo ${k + 1}`;
      img.src = URL.createObjectURL(f);
      img.onload = () => URL.revokeObjectURL(img.src);
      img.onerror = () => { img.replaceWith(Object.assign(document.createElement('span'), { textContent: 'Photo', style: 'display:grid;place-items:center;height:100%;color:#c9d5ee;font-size:.8rem' })); };
      const rm = document.createElement('button');
      rm.type = 'button'; rm.textContent = '×'; rm.setAttribute('aria-label', `Remove photo ${k + 1}`);
      rm.onclick = () => { files.splice(k, 1); renderThumbs(); };
      li.append(img, rm); thumbs.append(li);
    });
  }
  input.addEventListener('change', () => { addFiles(input.files); input.value = ''; });
  ['dragenter', 'dragover'].forEach(ev => zone.addEventListener(ev, e => { e.preventDefault(); zone.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => zone.addEventListener(ev, e => { e.preventDefault(); zone.classList.remove('over'); }));
  zone.addEventListener('drop', e => addFiles(e.dataTransfer.files));

  // Shrink big phone photos before upload (falls back to the original file)
  async function shrink(file) {
    try {
      if (file.size < 600 * 1024) return file;
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
      return blob ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
    } catch (e) { return file; }
  }

  // Texts shown to the customer, in English or Hindi written in English letters
  const T = {
    en: { intro: 'Hi Smart Electrical World, I would like to book a visit.', name: 'Name', phone: 'Phone', area: 'Area',
          services: 'Services', problem: 'Problem', photos: 'Photos', title: 'Booking received',
          got: n => n ? `We've got your details and ${n} photo${n > 1 ? 's' : ''}. We'll call you shortly to confirm a time.` : "We've got your details. We'll call you shortly to confirm a time.",
          hint: 'For a faster reply, send it to us on WhatsApp too.', wa: 'Send on WhatsApp', again: 'Book another visit' },
    hi: { intro: 'Namaste Smart Electrical World, mujhe ek visit book karna hai.', name: 'Naam', phone: 'Phone', area: 'Area',
          services: 'Services', problem: 'Problem', photos: 'Photos', title: 'Booking mil gayi',
          got: n => n ? `Aapki details aur ${n} photo mil gayi hai. Hum jaldi call karke time confirm karenge.` : 'Aapki details mil gayi hai. Hum jaldi call karke time confirm karenge.',
          hint: 'Jaldi jawab ke liye ise WhatsApp par bhi bhej dijiye.', wa: 'WhatsApp par bhejein', again: 'Ek aur booking karein' }
  };
  const tr = d => T[d.get('lang') === 'hi' ? 'hi' : 'en'];

  function waText(d, photos) {
    const t = tr(d);
    return [t.intro,
      `${t.name}: ${d.get('name')}`, `${t.phone}: ${d.get('phone')}`, `${t.area}: ${d.get('area')}`, `${t.services}: ${d.getAll('services[]').join(', ')}`,
      d.get('details') && `${t.problem}: ${d.get('details')}`,
      photos.length && `${t.photos}:\n${photos.join('\n')}`].filter(Boolean).join('\n');
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    showError('');
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const picked = form.querySelectorAll('input[name="services[]"]:checked').length;
    $('servicePick').classList.toggle('invalid', !picked);
    if (!picked) { showError('Please choose at least one service.'); $('servicePick').scrollIntoView({ block: 'center', behavior: 'smooth' }); ddBtn.focus(); return; }
    const phone = form.phone.value.replace(/\D/g, '');
    if (phone.length < 10) { showError('Please enter a valid mobile number.'); form.phone.focus(); return; }

    btn.disabled = true;
    btn.textContent = files.length ? 'Uploading photos…' : 'Sending…';
    const data = new FormData(form);
    for (const f of files) data.append('photos[]', await shrink(f));

    let photos = [], ok = false;
    try {
      const r = await fetch('book.php', { method: 'POST', body: data });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || 'Something went wrong.');
      photos = j.photos || []; ok = true;
    } catch (ex) {
      btn.disabled = false; btn.textContent = 'Book a visit';
      showError((ex.message && !/fetch|JSON/i.test(ex.message) ? ex.message : 'We couldn\'t send your booking.') + ' You can also send it on WhatsApp.');
      const link = document.createElement('a');
      link.href = `https://wa.me/${WA}?text=${encodeURIComponent(waText(data, []))}`;
      link.target = '_blank'; link.rel = 'noopener'; link.textContent = ' Send on WhatsApp';
      link.style.color = '#ffcc1f';
      err.append(link);
      return;
    }
    if (ok) {
      $('bookWa').href = `https://wa.me/${WA}?text=${encodeURIComponent(waText(data, photos))}`;
      const t = tr(data);
      $('bookDoneTitle').textContent = t.title;
      $('bookDoneText').textContent = t.got(photos.length);
      $('bookDoneHint').textContent = t.hint;
      $('bookWa').textContent = t.wa;
      $('bookAgain').textContent = t.again;
      form.hidden = true; done.hidden = false; done.focus();
      btn.disabled = false; btn.textContent = 'Book a visit';
    }
  });

  // Services dropdown with checkboxes
  const ddBtn = $('ddBtn'), ddPanel = $('ddPanel'), ddText = $('ddText');
  const ddOpen = open => { ddPanel.hidden = !open; ddBtn.setAttribute('aria-expanded', open); };
  const ddUpdate = () => {
    const sel = [...ddPanel.querySelectorAll('input:checked')].map(i => i.value);
    ddText.classList.toggle('placeholder', !sel.length);
    ddText.textContent = !sel.length ? 'Choose services' : sel.length === 1 ? sel[0] : `${sel[0]} +${sel.length - 1} more`;
    if (sel.length) $('servicePick').classList.remove('invalid');
  };
  ddBtn.addEventListener('click', () => ddOpen(ddPanel.hidden));
  $('ddDone').addEventListener('click', () => { ddOpen(false); ddBtn.focus(); });
  ddPanel.addEventListener('change', ddUpdate);
  document.addEventListener('click', e => { if (!ddPanel.hidden && !$('serviceDD').contains(e.target)) ddOpen(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !ddPanel.hidden) { ddOpen(false); ddBtn.focus(); } });
  form.addEventListener('reset', () => setTimeout(ddUpdate));
  $('bookAgain').onclick = () => { form.reset(); files = []; renderThumbs(); done.hidden = true; form.hidden = false; };
})();

$('feedbackForm').addEventListener('submit', e => {
  e.preventDefault();
  const f = new FormData(e.target);
  sendWA(['Feedback for Smart Electrical World',
    `Name: ${f.get('name')}`, `Area: ${f.get('area')}`,
    `Rating: ${'★'.repeat(+f.get('rating'))} (${f.get('rating')}/5)`,
    `Feedback: ${f.get('message')}`]);
});

})();
