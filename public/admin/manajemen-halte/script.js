/* Manajemen Halte: tambah, ubah, hapus. Tulis ke primary. */
import { $, esc, api, toast, bukaModal, tutupModal, konfirmasi, sibuk, callout, chipSumber, memuat, opsi } from '/shared/js/core.js';
import { pasangLayout } from '/shared/js/layout.js';
import { tabel, aksiBaris } from '/shared/js/tabel.js';

let data = [];
let koridor = [];

function tampilkan() {
  const q = $('#cari').value.trim().toLowerCase();
  const k = $('#filter-koridor').value;
  const hasil = data.filter(h => (!k || h.id_koridor === k) && `${h.id_halte} ${h.nama_halte}`.toLowerCase().includes(q));
  $('#tabel').innerHTML = tabel(
    ['ID Halte', 'Nama Halte', 'Koridor', 'Aksi'],
    hasil.map(h => [
      `<strong>${esc(h.id_halte)}</strong>`,
      esc(h.nama_halte),
      `${esc(h.id_koridor)} · ${esc(h.nama_koridor)}`,
      aksiBaris(h.id_halte)
    ]),
    { pesanKosong: 'Tidak ada halte yang cocok.' }
  );
}

async function muat() {
  $('#tabel').innerHTML = memuat();
  try {
    const [rk, rh] = await Promise.all([api('/api/admin/koridor'), api('/api/admin/halte')]);
    koridor = rk.data;
    data = rh.data;
    const pilihan = $('#filter-koridor').value;
    $('#filter-koridor').innerHTML = opsi(koridor.map(k => [k.id_koridor, k.nama_koridor]), pilihan, 'Semua koridor');
    $('#sumber').innerHTML = chipSumber(rh.sumber);
    $('#peringatan').innerHTML = rh.sumber.peran === 'baca'
      ? callout('warning', '<p>Primary tidak dapat dihubungi. Data ditampilkan dari replica dan tidak dapat diubah.</p>') : '';
    tampilkan();
  } catch (err) {
    $('#tabel').innerHTML = `<div class="panel-body">${callout('error', `<p>${esc(err.message)}</p>`)}</div>`;
  }
}

function bukaForm(item = null) {
  const m = bukaModal(item ? `Ubah Halte ${item.id_halte}` : 'Tambah Halte', `
    <form id="form-halte" class="form-grid" novalidate>
      <div class="field full"><label for="id">ID halte</label>
        <input id="id" value="${esc(item ? item.id_halte : 'Otomatis (HLxxxx)')}" readonly></div>
      <div class="field full"><label for="nama_halte">Nama halte *</label>
        <input id="nama_halte" name="nama_halte" maxlength="100" required value="${esc(item?.nama_halte || '')}" placeholder="contoh: Halte Tembalang"></div>
      <div class="field full"><label for="id_koridor">Koridor *</label>
        <select id="id_koridor" name="id_koridor" required>${opsi(koridor.map(k => [k.id_koridor, `${k.id_koridor} · ${k.nama_koridor}`]), item?.id_koridor || $('#filter-koridor').value, 'Pilih koridor')}</select></div>
      <div class="form-footer full">
        <button type="button" class="btn" data-tutup-modal>Batal</button>
        <button type="submit" class="btn primary">Simpan</button>
      </div>
    </form>`);
  const form = $('#form-halte', m);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const body = { nama_halte: form.nama_halte.value.trim(), id_koridor: form.id_koridor.value };
    if (!body.nama_halte || !body.id_koridor) return toast('Nama halte dan koridor wajib diisi.', 'error');
    const tombol = form.querySelector('[type=submit]');
    sibuk(tombol, true, 'Menyimpan…');
    try {
      const r = item
        ? await api(`/api/admin/halte/${item.id_halte}`, { method: 'PUT', body })
        : await api('/api/admin/halte', { method: 'POST', body });
      tutupModal();
      toast(item ? 'Halte diperbarui.' : `Halte ${r.data.id_halte} ditambahkan.`);
      muat();
    } catch (err) {
      toast(err.message, 'error');
      sibuk(tombol, false);
    }
  });
}

async function hapus(item) {
  const ok = await konfirmasi({
    judul: 'Hapus halte',
    pesan: `Hapus <strong>${esc(item.id_halte)} · ${esc(item.nama_halte)}</strong>? Halte yang sudah memiliki riwayat tap tidak dapat dihapus.`,
    label: 'Hapus'
  });
  if (!ok) return;
  try {
    await api(`/api/admin/halte/${item.id_halte}`, { method: 'DELETE' });
    toast('Halte dihapus.');
    muat();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function mulai() {
  await pasangLayout();
  $('#tambah').addEventListener('click', () => bukaForm());
  $('#cari').addEventListener('input', tampilkan);
  $('#filter-koridor').addEventListener('change', tampilkan);
  $('#tabel').addEventListener('click', e => {
    const b = e.target.closest('[data-aksi]');
    if (!b) return;
    const item = data.find(h => h.id_halte === b.dataset.id);
    if (b.dataset.aksi === 'ubah') bukaForm(item);
    if (b.dataset.aksi === 'hapus') hapus(item);
  });
  muat();
}

mulai().catch(err => console.error(err));
