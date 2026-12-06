// Mobile menu
const menuBtn = document.getElementById('menuBtn');
const nav = document.getElementById('nav');
menuBtn.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  menuBtn.setAttribute('aria-expanded', open);
});
nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => nav.classList.remove('open')));

// Year
document.getElementById('year').textContent = new Date().getFullYear();

// Booking form -> WhatsApp
document.getElementById('bookForm').addEventListener('submit', e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const msg =
    `Hi Smart Electrical World, I want to book a service.\n` +
    `Name: ${f.get('name')}\n` +
    `Area: ${f.get('area')}\n` +
    `Service: ${f.get('service')}\n` +
    (f.get('details') ? `Details: ${f.get('details')}` : '');
  window.open(`https://wa.me/917275135887?text=${encodeURIComponent(msg)}`, '_blank');
});
