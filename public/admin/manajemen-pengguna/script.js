/* Manajemen Pengguna: akun login (email, password, role). */
import { $, esc, api, toast, badge, bukaModal, tutupModal, konfirmasi, sibuk, callout, chipSumber, memuat, opsi } from '/shared/js/core.js';
import { pasangLayout } from '/shared/js/layout.js';
import { tabel, aksiBaris } from '/shared/js/tabel.js';

let data = [];
let saya = null;

function tampilkan() {
  const q = $('#cari').value.trim().toLowerCase();
  const role = $('#filter-role').value;
  const hasil = data.filter(u => (!role || u.role === role) && `${u.id_user} ${u.email}`.toLowerCase().includes(q));
  $('#tabel').innerHTML = tabel(
    ['ID User', 'Email', 'Role', 'Aksi'],
    hasil.map(u => [
      `<strong>${esc(u.id_user)}</strong>`,
      `${esc(u.email)}${u.id_user === saya.id ? ' ' + badge('Anda', '') : ''}`,
      badge(u.role, u.role === 'admin' ? 'blue' : 'green'),
      aksiBaris(u.id_user, { bisaHapus: u.id_user !== saya.id })
    ]),
    { pesanKosong: 'Tidak ada pengguna yang cocok.' }
  );
}

async function muat() {
  $('#tabel').innerHTML = memuat();
  try {
    const r = await api('/api/admin/users');
    data = r.data;
    $('#sumber').innerHTML = chipSumber(r.sumber);
    $('#peringatan').innerHTML = r.sumber.peran === 'baca'
      ? callout('warning', '<p>Primary tidak dapat dihubungi. Data ditampilkan dari replica dan tidak dapat diubah.</p>') : '';
    tampilkan();
  } catch (err) {
    $('#tabel').innerHTML = `<div class="panel-body">${callout('error', `<p>${esc(err.message)}</p>`)}</div>`;
  }
}

function bukaForm(item = null) {
  const diriSendiri = item && item.id_user === saya.id;
  const m = bukaModal(item ? `Ubah Pengguna ${item.id_user}` : 'Tambah Pengguna', `
    <form id="form-user" class="form-grid" novalidate>
      <div class="field full"><label for="id">ID user</label>
        <input id="id" value="${esc(item ? item.id_user : 'Otomatis (Uxxxx)')}" readonly></div>
      <div class="field full"><label for="email">Email *</label>
        <input id="email" name="email" type="email" maxlength="100" required value="${esc(item?.email || '')}" placeholder="nama@brt-semarang.test"></div>
      <div class="field"><label for="role">Role *</label>
        <select id="role" name="role" ${diriSendiri ? 'disabled' : ''}>${opsi([['operator', 'operator'], ['admin', 'admin']], item?.role || 'operator')}</select>
        ${diriSendiri ? '<span class="hint">Role akun sendiri tidak dapat diubah.</span>' : ''}</div>
      <div class="field"><label for="password">${item ? 'Password baru' : 'Password *'}</label>
        <input id="password" name="password" type="password" minlength="8" maxlength="72" autocomplete="new-password" ${item ? '' : 'required'}>
        <span class="hint">${item ? 'Kosongkan bila tidak diganti.' : 'Minimal 8 karakter.'}</span></div>
      <p class="muted text-small full">Gunakan email fiktif (misalnya domain .test). Password disimpan sebagai hash bcrypt.</p>
      <div class="form-footer full">
        <button type="button" class="btn" data-tutup-modal>Batal</button>
        <button type="submit" class="btn primary">Simpan</button>
      </div>
    </form>`);
  const form = $('#form-user', m);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const body = {
      email: form.email.value.trim(),
      role: diriSendiri ? item.role : form.role.value,
      password: form.password.value
    };
    if (!body.email) return toast('Email wajib diisi.', 'error');
    if (!item && body.password.length < 8) return toast('Password minimal 8 karakter.', 'error');
    if (item && body.password && body.password.length < 8) return toast('Password baru minimal 8 karakter.', 'error');
    const tombol = form.querySelector('[type=submit]');
    sibuk(tombol, true, 'Menyimpan…');
    try {
      const r = item
        ? await api(`/api/admin/users/${item.id_user}`, { method: 'PUT', body })
        : await api('/api/admin/users', { method: 'POST', body });
      tutupModal();
      toast(item ? 'Pengguna diperbarui.' : `Pengguna ${r.data.id_user} ditambahkan.`);
      muat();
    } catch (err) {
      toast(err.message, 'error');
      sibuk(tombol, false);
    }
  });
}

async function hapus(item) {
  const ok = await konfirmasi({
    judul: 'Hapus pengguna',
    pesan: `Hapus akun <strong>${esc(item.email)}</strong> (${esc(item.role)})? Akun tersebut langsung tidak bisa login.`,
    label: 'Hapus'
  });
  if (!ok) return;
  try {
    await api(`/api/admin/users/${item.id_user}`, { method: 'DELETE' });
    toast('Pengguna dihapus.');
    muat();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function mulai() {
  saya = await pasangLayout();
  $('#tambah').addEventListener('click', () => bukaForm());
  $('#cari').addEventListener('input', tampilkan);
  $('#filter-role').addEventListener('change', tampilkan);
  $('#tabel').addEventListener('click', e => {
    const b = e.target.closest('[data-aksi]');
    if (!b || b.disabled) return;
    const item = data.find(u => u.id_user === b.dataset.id);
    if (b.dataset.aksi === 'ubah') bukaForm(item);
    if (b.dataset.aksi === 'hapus') hapus(item);
  });
  muat();
}

mulai().catch(err => console.error(err));
