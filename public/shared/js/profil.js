/* =============================================================
   Logika halaman profil (dipakai admin/profil dan operator/profil).
   ============================================================= */
import { $, api, toast, sibuk, inisial, badge } from './core.js';

export function pasangProfil(user) {
  $('#profil-inisial').textContent = inisial(user.email);
  $('#profil-email').textContent = user.email;
  $('#profil-id').textContent = `ID ${user.id}`;
  $('#profil-role').innerHTML = badge(user.role === 'admin' ? 'Admin' : 'Operator', user.role === 'admin' ? 'blue' : 'green');
  $('#detail-id').textContent = user.id;
  $('#detail-email').textContent = user.email;
  $('#detail-role').textContent = user.role;

  const form = $('#form-password');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    if (v.passwordBaru.length < 8) return toast('Password baru minimal 8 karakter.', 'error');
    if (v.passwordBaru !== v.konfirmasi) return toast('Konfirmasi password tidak sama.', 'error');
    const tombol = form.querySelector('button[type=submit]');
    sibuk(tombol, true, 'Menyimpan…');
    try {
      const hasil = await api('/api/auth/ubah-password', { method: 'POST', body: v });
      form.reset();
      toast(hasil.message || 'Password berhasil diperbarui.');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      sibuk(tombol, false);
    }
  });

  $('#tombol-keluar').addEventListener('click', async () => {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
    location.assign('/auth/login/');
  });
}
