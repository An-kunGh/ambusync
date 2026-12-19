/* Manajemen Koridor: tambah, ubah, hapus. Tulis ke primary. */
import { $, esc, api, toast, num, bukaModal, tutupModal, konfirmasi, sibuk, callout, chipSumber, memuat } from '/shared/js/core.js';
import { pasangLayout } from '/shared/js/layout.js';
import { tabel, aksiBaris } from '/shared/js/tabel.js';

let data = [];

function tampilkan() {
  const q = $('#cari').value.trim().toLowerCase();
  const hasil = data.filter(k => `${k.id_koridor} ${k.nama_koridor}`.toLowerCase().includes(q));
  $('#tabel').innerHTML = tabel(
    ['ID Koridor', 'Nama Koridor', { label: 'Jumlah Halte', kelas: 'num' }, 'Aksi'],
    hasil.map(k => [
      `<strong>${esc(k.id_koridor)}</strong>`,
      esc(k.nama_koridor),
      { html: num(k.jumlah_halte), kelas: 'num' },
      aksiBaris(k.id_koridor)
    ]),
    { pesanKosong: 'Tidak ada koridor yang cocok.' }
  );
}

async function muat() {
  $('#tabel').innerHTML = memuat();
  try {
    const r = await api('/api/admin/koridor');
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
  const m = bukaModal(item ? `Ubah Koridor ${item.id_koridor}` : 'Tambah Koridor', `
    <form id="form-koridor" class="form-grid" novalidate>
      <div class="field full"><label for="id">ID koridor</label>
        <input id="id" value="${esc(item ? item.id_koridor : 'Otomatis (KRxxxx)')}" readonly></div>
      <div class="field full"><label for="nama_koridor">Nama koridor *</label>
        <input id="nama_koridor" name="nama_koridor" maxlength="50" required value="${esc(item?.nama_koridor || '')}" placeholder="contoh: Koridor 5 Ngaliyan - Simpang Lima"></div>
      <div class="form-footer full">
        <button type="button" class="btn" data-tutup-modal>Batal</button>
        <button type="submit" class="btn primary">Simpan</button>
      </div>
    </form>`);
  const form = $('#form-koridor', m);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const nama = form.nama_koridor.value.trim();
    if (!nama) return toast('Nama koridor wajib diisi.', 'error');
    const tombol = form.querySelector('[type=submit]');
    sibuk(tombol, true, 'Menyimpan…');
    try {
      const body = { nama_koridor: nama };
      const r = item
        ? await api(`/api/admin/koridor/${item.id_koridor}`, { method: 'PUT', body })
        : await api('/api/admin/koridor', { method: 'POST', body });
      tutupModal();
      toast(item ? 'Koridor diperbarui.' : `Koridor ${r.data.id_koridor} ditambahkan.`);
      muat();
    } catch (err) {
      toast(err.message, 'error');
      sibuk(tombol, false);
    }
  });
}

async function hapus(item) {
  const ok = await konfirmasi({
    judul: 'Hapus koridor',
    pesan: `Hapus <strong>${esc(item.id_koridor)} · ${esc(item.nama_koridor)}</strong>? Koridor yang masih memiliki halte tidak dapat dihapus.`,
    label: 'Hapus'
  });
  if (!ok) return;
  try {
    await api(`/api/admin/koridor/${item.id_koridor}`, { method: 'DELETE' });
    toast('Koridor dihapus.');
    muat();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function mulai() {
  await pasangLayout();
  $('#tambah').addEventListener('click', () => bukaForm());
  $('#cari').addEventListener('input', tampilkan);
  $('#tabel').addEventListener('click', e => {
    const b = e.target.closest('[data-aksi]');
    if (!b) return;
    const item = data.find(k => k.id_koridor === b.dataset.id);
    if (b.dataset.aksi === 'ubah') bukaForm(item);
    if (b.dataset.aksi === 'hapus') hapus(item);
  });
  muat();
}

mulai().catch(err => console.error(err));
