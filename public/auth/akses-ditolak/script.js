/* Menampilkan akun yang sedang login dan alamat yang ditolak. */
import { $, api } from '/shared/js/core.js';

$('#alamat').textContent = location.pathname;

api('/api/auth/me').then(({ user, beranda }) => {
  $('#akun').textContent = `${user.email} (${user.role})`;
  $('#ke-beranda').href = beranda;
  $('#penjelasan').textContent = user.role === 'operator'
    ? 'Role operator hanya boleh membuka halaman tap kartu dan profil. Laporan dan status node khusus admin.'
    : 'Role admin hanya memantau. Pencatatan tap kartu khusus untuk role operator.';
}).catch(() => {});

$('#keluar').addEventListener('click', async () => {
  try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
  location.assign('/auth/login/');
});
