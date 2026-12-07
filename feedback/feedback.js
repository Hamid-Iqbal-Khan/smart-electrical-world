(() => {
const $ = id => document.getElementById(id);
const q = new URLSearchParams(location.search);
const b = q.get('b') || '', t = q.get('t') || '';
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z"/></svg>';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// English, and Hindi written in English letters
const S = {
  en: { badTitle: 'Link not working', msgUs: 'Message us on WhatsApp', intro: 'Your feedback on this visit helps us improve and helps your neighbours choose.',
        workDone: 'Work done', q1: "How would you rate the technician's behaviour?", q2: 'How would you rate the quality of the work?', q3: 'How would you rate the cost?',
        cLabel: "Anything else you'd like to tell us?", optional: '(optional)', placeholder: 'One line is plenty',
        consent: 'You can show my comment on your website with my first name and area.', send: 'Send feedback', sending: 'Sending…',
        thanks: 'Thank you!', thanksText: 'Your feedback has reached us. It really helps.', already: 'You have already shared feedback for this visit. Thank you!',
        visit: 'Visit our website', hello: n => n ? `Hi ${n}, how did we do?` : 'How did we do?', need3: 'Please give a star rating for all three questions.',
        words: ['', 'Poor', 'Below average', 'Okay', 'Good', 'Excellent'], sendFail: 'Could not send your feedback. Please try again.',
        incomplete: 'This feedback link is incomplete. Please open the full link we sent you on WhatsApp.',
        invalid: 'This feedback link is not valid. Please use the link we sent you on WhatsApp.',
        offline: 'We could not load this page. Check your internet connection and try again.', title: 'Rate your visit' },
  hi: { badTitle: 'Link kaam nahi kar raha', msgUs: 'WhatsApp par message karein', intro: 'Aapka feedback humein behtar kaam karne mein madad karta hai, aur aapke padosiyon ko sahi electrician chunne mein bhi.',
        workDone: 'Kiya gaya kaam', q1: 'Technician ka vyavhaar kaisa tha?', q2: 'Kaam ki quality kaisi thi?', q3: 'Kaam ka kharcha (cost) kaisa laga?',
        cLabel: 'Kuch aur batana chahenge?', optional: '(zaroori nahi)', placeholder: 'Ek line kaafi hai',
        consent: 'Aap mera comment mere pehle naam aur area ke saath website par dikha sakte hain.', send: 'Feedback bhejein', sending: 'Bhej rahe hain…',
        thanks: 'Dhanyavaad!', thanksText: 'Aapka feedback hamein mil gaya hai. Isse sach mein bahut madad milti hai.', already: 'Aap is visit ka feedback pehle hi de chuke hain. Dhanyavaad!',
        visit: 'Hamari website dekhein', hello: n => n ? `Namaste ${n} ji, hamara kaam kaisa raha?` : 'Hamara kaam kaisa raha?', need3: 'Kripya teeno sawaalon ke liye star rating dijiye.',
        words: ['', 'Kharab', 'Theek nahi', 'Theek-thaak', 'Accha', 'Bahut badhiya'], sendFail: 'Feedback nahi bhej paaye. Kripya dobara koshish karein.',
        incomplete: 'Yeh feedback link adhoora hai. Kripya WhatsApp par bheja gaya poora link kholiye.',
        invalid: 'Yeh feedback link sahi nahi hai. Kripya WhatsApp par bheja gaya link use karein.',
        offline: 'Page load nahi ho paaya. Internet connection check karke dobara koshish karein.', title: 'Apni visit ko rating dein' }
};
let L = (() => { try { return localStorage.getItem('sew_lang') || 'en'; } catch (e) { return 'en'; } })();
let info = null, problemKey = null;
function applyLang(l, save = false) {
  L = S[l] ? l : 'en';
  if (save) { try { localStorage.setItem('sew_lang', L); } catch (e) {} }
  const s = S[L];
  document.documentElement.lang = L === 'hi' ? 'hi-Latn' : 'en';
  document.title = `${s.title} | Smart Electrical World`;
  document.querySelectorAll('[data-k]').forEach(el => { el.textContent = s[el.dataset.k]; });
  document.querySelector('[name=comment]').placeholder = s.placeholder;
  document.querySelectorAll('.langs button').forEach(b => b.classList.toggle('on', b.dataset.l === L));
  document.querySelectorAll('.rate').forEach(fs => { const v = +(fs.querySelector('input:checked') || {}).value || 0; fs.querySelector('.rate-word').textContent = s.words[v]; });
  if (info) $('hello').textContent = s.hello(info.name);
  if (problemKey) $('problemText').textContent = s[problemKey] || problemKey;
  if (!$('send').disabled) $('send').textContent = s.send;
  if (info && !$('form').hidden) $('hello').textContent = s.hello(info.name);
}
document.querySelectorAll('.langs button').forEach(b => b.addEventListener('click', () => applyLang(b.dataset.l, true)));

function show(id) { ['loading', 'problem', 'form', 'thanks'].forEach(x => { $(x).hidden = x !== id; }); }
function problem(key, raw) { problemKey = S.en[key] ? key : null; $('problemText').textContent = S[L][key] || raw || S[L].invalid; show('problem'); }

// Build the three 1–5 star questions
document.querySelectorAll('.rate').forEach(fs => {
  const key = fs.dataset.key, box = fs.querySelector('.stars'), word = fs.querySelector('.rate-word');
  box.innerHTML = [1, 2, 3, 4, 5].map(n =>
    `<input type="radio" name="${key}" id="${key}${n}" value="${n}"><label for="${key}${n}" title="${n} star${n > 1 ? 's' : ''}">${STAR}<span class="sr">${n} out of 5</span></label>`).join('');
  box.querySelectorAll('.sr').forEach(s => { s.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)'; });
  const paint = n => box.querySelectorAll('label').forEach((l, i) => l.classList.toggle('on', i < n));
  const current = () => +(box.querySelector('input:checked') || {}).value || 0;
  box.addEventListener('change', () => { paint(current()); word.textContent = S[L].words[current()]; fs.classList.remove('missing'); });
  box.querySelectorAll('label').forEach((l, i) => {
    l.addEventListener('mouseenter', () => paint(i + 1));
    l.addEventListener('mouseleave', () => paint(current()));
  });
});

async function load() {
  if (!b || !t) return problem('incomplete');
  try {
    const r = await fetch(`/feedback.php?b=${encodeURIComponent(b)}&t=${encodeURIComponent(t)}`, { cache: 'no-store' });
    const j = await r.json();
    if (!r.ok) return problem(r.status === 404 && /not valid/.test(j.error || '') ? 'invalid' : null, j.error);
    info = j;
    // Use the language the customer chose when booking, unless they switched here before
    try { if (!localStorage.getItem('sew_lang') && j.lang) applyLang(j.lang); } catch (e) { if (j.lang) applyLang(j.lang); }
    if (j.submitted) { $('thanksText').textContent = S[L].already; applyLang(L); return show('thanks'); }
    $('hello').textContent = S[L].hello(j.name);
    $('tags').innerHTML = j.services.map(s => `<li>${esc(s)}</li>`).join('');
    $('jobMeta').textContent = [j.area, j.date].filter(Boolean).join(' · ');
    show('form');
  } catch (e) { problem('offline'); }
}

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  const f = new FormData($('form'));
  const missing = ['behaviour', 'work', 'cost'].filter(k => !f.get(k));
  document.querySelectorAll('.rate').forEach(fs => fs.classList.toggle('missing', missing.includes(fs.dataset.key)));
  if (missing.length) { $('error').textContent = S[L].need3; $('error').hidden = false; return; }
  $('error').hidden = true;
  const btn = $('send'); btn.disabled = true; btn.textContent = S[L].sending;
  try {
    const r = await fetch('/feedback.php', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ b, t, behaviour: +f.get('behaviour'), work: +f.get('work'), cost: +f.get('cost'),
        comment: f.get('comment') || '', consent: f.get('consent') === 'on' }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error);
    $('thanksText').textContent = j.already ? S[L].already : S[L].thanksText;
    show('thanks'); $('thanks').focus();
  } catch (x) {
    $('error').textContent = (L === 'en' && x.message) || S[L].sendFail; $('error').hidden = false;
    btn.disabled = false; btn.textContent = S[L].send;
  }
});

applyLang(L);
load();
})();
