(() => {
const $ = id => document.getElementById(id);
const q = new URLSearchParams(location.search);
const b = q.get('b') || '', t = q.get('t') || '';
const WORDS = ['', 'Poor', 'Below average', 'Okay', 'Good', 'Excellent'];
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z"/></svg>';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function show(id) { ['loading', 'problem', 'form', 'thanks'].forEach(x => { $(x).hidden = x !== id; }); }
function problem(msg) { $('problemText').textContent = msg; show('problem'); }

// Build the three 1–5 star questions
document.querySelectorAll('.rate').forEach(fs => {
  const key = fs.dataset.key, box = fs.querySelector('.stars'), word = fs.querySelector('.rate-word');
  box.innerHTML = [1, 2, 3, 4, 5].map(n =>
    `<input type="radio" name="${key}" id="${key}${n}" value="${n}"><label for="${key}${n}" title="${n} star${n > 1 ? 's' : ''}">${STAR}<span class="sr">${n} out of 5</span></label>`).join('');
  box.querySelectorAll('.sr').forEach(s => { s.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)'; });
  const paint = n => box.querySelectorAll('label').forEach((l, i) => l.classList.toggle('on', i < n));
  const current = () => +(box.querySelector('input:checked') || {}).value || 0;
  box.addEventListener('change', () => { paint(current()); word.textContent = WORDS[current()]; fs.classList.remove('missing'); });
  box.querySelectorAll('label').forEach((l, i) => {
    l.addEventListener('mouseenter', () => paint(i + 1));
    l.addEventListener('mouseleave', () => paint(current()));
  });
});

async function load() {
  if (!b || !t) return problem('This feedback link is incomplete. Please open the full link we sent you on WhatsApp.');
  try {
    const r = await fetch(`/feedback.php?b=${encodeURIComponent(b)}&t=${encodeURIComponent(t)}`, { cache: 'no-store' });
    const j = await r.json();
    if (!r.ok) return problem(j.error || 'Something went wrong. Please try again later.');
    if (j.submitted) { $('thanksText').textContent = 'You have already shared feedback for this visit. Thank you!'; return show('thanks'); }
    $('hello').textContent = j.name ? `Hi ${j.name}, how did we do?` : 'How did we do?';
    $('tags').innerHTML = j.services.map(s => `<li>${esc(s)}</li>`).join('');
    $('jobMeta').textContent = [j.area, j.date].filter(Boolean).join(' · ');
    show('form');
  } catch (e) { problem('We could not load this page. Check your internet connection and try again.'); }
}

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  const f = new FormData($('form'));
  const missing = ['behaviour', 'work', 'cost'].filter(k => !f.get(k));
  document.querySelectorAll('.rate').forEach(fs => fs.classList.toggle('missing', missing.includes(fs.dataset.key)));
  if (missing.length) { $('error').textContent = 'Please give a star rating for all three questions.'; $('error').hidden = false; return; }
  $('error').hidden = true;
  const btn = $('send'); btn.disabled = true; btn.textContent = 'Sending…';
  try {
    const r = await fetch('/feedback.php', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ b, t, behaviour: +f.get('behaviour'), work: +f.get('work'), cost: +f.get('cost'),
        comment: f.get('comment') || '', consent: f.get('consent') === 'on' }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error);
    if (j.already) $('thanksText').textContent = 'You have already shared feedback for this visit. Thank you!';
    show('thanks'); $('thanks').focus();
  } catch (x) {
    $('error').textContent = x.message || 'Could not send your feedback. Please try again.'; $('error').hidden = false;
    btn.disabled = false; btn.textContent = 'Send feedback';
  }
});

load();
})();
