/* Manajemen Kartu: daftar berhalaman (dari server), tambah, ubah saldo, hapus. */
import { $, esc, api, toast, num, rupiah, bukaModal, tutupModal, konfirmasi, sibuk, callout, chipSumber, memuat } from '/shared/js/core.js';
import { pasangLayout } from '/shared/js/layout.js';
import { tabel, paginasi, aksiBaris } from '/shared/js/tabel.js';

let data = [];
let halaman = 1;
let kataKunci = '';

async function muat() {
  $('#tabel').innerHTML = memuat();
  try {
    const r = await api(`/api/admin/kartu?hal=${halaman}&q=${encodeURIComponent(kataKunci)}`);
    data = r.data;
    $('#sumber').innerHTML = chipSumber(r.sumber);
    $('#peringatan').innerHTML = r.sumber.peran === 'baca'
      ? callout('warning', '<p>Primary tidak dapat dihubungi. Data ditampilkan dari replica dan tidak dapat diubah.</p>') : '';
    $('#tabel').innerHTML = tabel(
      ['ID Kartu', { label: 'Saldo', kelas: 'num' }, { label: 'Jumlah Tap', kelas: 'num' }, 'Aksi'],
      data.map(k => [
        `<strong>${esc(k.id_kartu)}</strong>`,
        { html: esc(rupiah(k.saldo)), kelas: 'num' },
        { html: num(k.jumlah_tap), kelas: 'num' },
        aksiBaris(k.id_kartu, { bisaHapus: k.jumlah_tap === 0 })
      ]),
      { pesanKosong: 'Tidak ada kartu yang cocok.' }
    );
    $('#paginasi').innerHTML = paginasi(r);
  } catch (err) {
    $('#tabel').innerHTML = `<div class="panel-body">${callout('error', `<p>${esc(err.message)}</p>`)}</div>`;
    $('#paginasi').innerHTML = '';
  }
}

function bukaForm(item = null) {
  const m = bukaModal(item ? `Ubah Kartu ${item.id_kartu}` : 'Tambah Kartu', `
    <form id="form-kartu" class="form-grid" novalidate>
      <div class="field full"><label for="id">ID kartu</label>
        <input id="id" value="${esc(item ? item.id_kartu : 'Otomatis (KTxxxx)')}" readonly></div>
      <div class="field full"><label for="saldo">Saldo (Rp)</label>
        <input id="saldo" name="saldo" type="number" min="0" max="9999999999.99" step="0.01" value="${esc(item?.saldo ?? 0)}">
        <span class="hint">Opsional. Saldo tidak dipotong saat tap.</span></div>
      <div class="form-footer full">
        <button type="button" class="btn" data-tutup-modal>Batal</button>
        <button type="submit" class="btn primary">Simpan</button>
      </div>
    </form>`);
  const form = $('#form-kartu', m);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const saldo = form.saldo.value === '' ? 0 : Number(form.saldo.value);
    if (!Number.isFinite(saldo) || saldo < 0) return toast('Saldo harus angka 0 atau lebih.', 'error');
    const tombol = form.querySelector('[type=submit]');
    sibuk(tombol, true, 'Menyimpan…');
    try {
      const r = item
        ? await api(`/api/admin/kartu/${item.id_kartu}`, { method: 'PUT', body: { saldo } })
        : await api('/api/admin/kartu', { method: 'POST', body: { saldo } });
      tutupModal();
      toast(item ? 'Saldo kartu diperbarui.' : `Kartu ${r.data.id_kartu} ditambahkan.`);
      muat();
    } catch (err) {
      toast(err.message, 'error');
      sibuk(tombol, false);
    }
  });
}

async function hapus(item) {
  const ok = await konfirmasi({
    judul: 'Hapus kartu',
    pesan: `Hapus kartu <strong>${esc(item.id_kartu)}</strong>? Kartu yang sudah memiliki riwayat tap tidak dapat dihapus.`,
    label: 'Hapus'
  });
  if (!ok) return;
  try {
    await api(`/api/admin/kartu/${item.id_kartu}`, { method: 'DELETE' });
    toast('Kartu dihapus.');
    muat();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function mulai() {
  await pasangLayout();
  $('#tambah').addEventListener('click', () => bukaForm());
  $('#form-cari').addEventListener('submit', e => {
    e.preventDefault();
    kataKunci = $('#cari').value.trim();
    halaman = 1;
    muat();
  });
  $('#paginasi').addEventListener('click', e => {
    const b = e.target.closest('[data-hal]');
    if (!b || b.disabled) return;
    halaman = Number(b.dataset.hal);
    muat();
  });
  $('#tabel').addEventListener('click', e => {
    const b = e.target.closest('[data-aksi]');
    if (!b || b.disabled) return;
    const item = data.find(k => k.id_kartu === b.dataset.id);
    if (b.dataset.aksi === 'ubah') bukaForm(item);
    if (b.dataset.aksi === 'hapus') hapus(item);
  });
  muat();
}

mulai().catch(err => console.error(err));
