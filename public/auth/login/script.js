/* Halaman login: kirim email + password ke /api/auth/login. */
import { $, esc, icon, api } from '/shared/js/core.js';

const form = $('#form-login');
const tombol = $('#tombol-masuk');
const pesan = $('#pesan-login');

function tampilkanPesan(teks) {
  pesan.hidden = !teks;
  pesan.innerHTML = teks ? `${icon('warn', 'sm')}<span>${esc(teks)}</span>` : '';
}

/* Hanya mengizinkan alamat ?next= milik aplikasi ini dan sesuai role. */
function tujuanSetelahLogin(bawaan, role) {
  const next = new URLSearchParams(location.search).get('next');
  if (!next || !next.startsWith('/') || next.startsWith('//')) return bawaan;
  if (!next.startsWith(`/${role}/`)) return bawaan;
  return next;
}

async function masuk(email, password) {
  tampilkanPesan('');
  if (!email || !password) {
    tampilkanPesan('Email dan password wajib diisi.');
    return;
  }
  const isiAwal = tombol.innerHTML;
  tombol.disabled = true;
  tombol.textContent = 'Memeriksa akun…';
  try {
    const data = await api('/api/auth/login', { method: 'POST', body: { email, password } });
    location.assign(tujuanSetelahLogin(data.redirectTo, data.user.role));
  } catch (err) {
    tampilkanPesan(err.message);
    tombol.disabled = false;
    tombol.innerHTML = isiAwal;
  }
}

form.addEventListener('submit', e => {
  e.preventDefault();
  masuk(form.email.value.trim(), form.password.value);
});

document.addEventListener('click', e => {
  const demo = e.target.closest('[data-email]');
  if (!demo) return;
  form.email.value = demo.dataset.email;
  form.password.value = demo.dataset.password;
  masuk(demo.dataset.email, demo.dataset.password);
});

$('#lihat-password').addEventListener('click', e => {
  const b = e.currentTarget;
  const tampil = form.password.type === 'password';
  form.password.type = tampil ? 'text' : 'password';
  b.innerHTML = icon(tampil ? 'eyeOff' : 'eye', 'sm');
  b.setAttribute('aria-pressed', String(tampil));
  b.setAttribute('aria-label', tampil ? 'Sembunyikan password' : 'Tampilkan password');
});

// Jika sudah login, tawarkan untuk langsung lanjut.
api('/api/auth/sesi').then(data => {
  if (!data?.user) return;
  const banner = $('#banner-sesi');
  banner.innerHTML = `${icon('info', 'sm')}<div>Anda sudah masuk sebagai <strong>${esc(data.user.email)}</strong>.
    <a href="${esc(data.beranda)}" style="font-weight:700;text-decoration:underline">Lanjut ke aplikasi</a></div>`;
  banner.hidden = false;
}).catch(() => {});
