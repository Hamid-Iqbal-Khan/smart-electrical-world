// Mobile menu
const menuBtn = document.getElementById('menuBtn');
const nav = document.getElementById('nav');
menuBtn.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  menuBtn.setAttribute('aria-expanded', open);
});
nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
  nav.classList.remove('open');
  menuBtn.setAttribute('aria-expanded', false);
}));

document.getElementById('year').textContent = new Date().getFullYear();

// Switchboard
const copy = {
  fan:   ['Fan running slow or making noise?', 'We fit new fans, replace capacitors and regulators, and fix wobble and hum.'],
  board: ['Burning smell from a switchboard?', 'Switch it off and call us. We repair sparking boards, loose sockets and dead switches.'],
  light: ['Planning new lights?', 'LED panels, profile and strip lights, chandeliers and outdoor lighting, fitted neatly.'],
  tv:    ['New TV to mount?', 'Wall mounting for any size, with cables hidden for the set-top box and soundbar.'],
  cctv:  ['Want to see your home from your phone?', 'CCTV cameras, DVR and NVR setup, and live viewing on your mobile.'],
  wifi:  ['Wi-Fi not reaching every room?', 'Router and mesh setup, network cabling, smart switches, doorbells and locks.']
};
const switches = [...document.querySelectorAll('.sw')];
const q = document.getElementById('readoutQ');
const a = document.getElementById('readoutA');

function show(btn) {
  switches.forEach(s => s.classList.remove('active'));
  btn.classList.add('active');
  const [question, answer] = copy[btn.dataset.key];
  q.textContent = question;
  a.textContent = answer;
}
switches.forEach(btn => btn.addEventListener('click', () => {
  const on = btn.getAttribute('aria-pressed') !== 'true';
  btn.setAttribute('aria-pressed', on);
  show(btn);
}));

// One load sequence: switches turn on in turn, ending on Fan
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const order = ['light', 'tv', 'wifi', 'fan'];
if (reduce) {
  order.forEach(k => document.querySelector(`[data-key="${k}"]`).setAttribute('aria-pressed', true));
} else {
  order.forEach((k, i) => setTimeout(() => {
    const b = document.querySelector(`[data-key="${k}"]`);
    b.setAttribute('aria-pressed', true);
    if (k === 'fan') show(b);
  }, 500 + i * 260));
}
show(document.querySelector('[data-key="fan"]'));

// Booking form opens WhatsApp with the details filled in
document.getElementById('bookForm').addEventListener('submit', e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const lines = [
    'Hi Smart Electrical World, I would like to book a visit.',
    `Name: ${f.get('name')}`,
    `Area: ${f.get('area')}`,
    `Service: ${f.get('service')}`
  ];
  if (f.get('details')) lines.push(`Problem: ${f.get('details')}`);
  window.open(`https://wa.me/917275135887?text=${encodeURIComponent(lines.join('\n'))}`, '_blank');
});
