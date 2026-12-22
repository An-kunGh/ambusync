/* Riwayat Tap: daftar berhalaman + filter + ekspor CSV. Dibaca dari replica. */
import { $, esc, api, num, badge, badgeJenis, formatWaktu, callout, chipSumber, memuat, opsi } from '/shared/js/core.js';
import { pasangLayout } from '/shared/js/layout.js';
import { tabel, paginasi } from '/shared/js/tabel.js';

let halte = [];
let halaman = 1;

function filterSaatIni() {
  const v = Object.fromEntries(new FormData($('#filter')));
  return Object.fromEntries(Object.entries(v).filter(([, x]) => String(x).trim() !== ''));
}

function isiPilihanHalte() {
  const k = $('#koridor').value;
  const pilihan = $('#halte').value;
  const daftar = halte.filter(h => !k || h.id_koridor === k);
  $('#halte').innerHTML = opsi(daftar.map(h => [h.id_halte, `${h.id_halte} · ${h.nama_halte}`]), daftar.some(h => h.id_halte === pilihan) ? pilihan : '', 'Semua halte');
}

async function muat() {
  $('#tabel').innerHTML = memuat();
  const qs = new URLSearchParams({ ...filterSaatIni(), hal: halaman });
  try {
    const r = await api('/api/admin/tap?' + qs);
    $('#peringatan').innerHTML = '';
    $('#sumber').innerHTML = chipSumber(r.sumber);
    $('#jumlah').innerHTML = badge(`${num(r.total)} transaksi`, '');
    $('#tabel').innerHTML = tabel(
      ['ID Tap', 'ID Kartu', 'Halte', 'Koridor', 'Waktu Tap', 'Jenis'],
      r.data.map(t => [
        `<strong>${esc(t.id_tap)}</strong>`,
        esc(t.id_kartu),
        `${esc(t.id_halte)} · ${esc(t.nama_halte)}`,
        esc(t.nama_koridor),
        esc(formatWaktu(t.waktu_tap)),
        badgeJenis(t.jenis_tap)
      ]),
      { pesanKosong: 'Tidak ada transaksi yang sesuai filter.' }
    );
    $('#paginasi').innerHTML = paginasi(r);
  } catch (err) {
    $('#peringatan').innerHTML = callout('error', `<p><strong>${esc(err.message)}</strong></p>
      <p>Riwayat dibaca dari replica. Periksa <a href="/admin/monitoring-database/">Status Node</a>.</p>`);
    $('#tabel').innerHTML = '';
    $('#paginasi').innerHTML = '';
  }
}

function terapkanQueryUrl() {
  const p = new URLSearchParams(location.search);
  for (const k of ['kartu', 'tanggal', 'koridor', 'jenis']) {
    if (p.has(k)) {
      const el = $('#' + k);
      if (el) el.value = p.get(k);
    }
  }
  isiPilihanHalte();
  if (p.has('halte')) $('#halte').value = p.get('halte');
}

function sinkronQueryUrl() {
  const qs = new URLSearchParams(filterSaatIni()).toString();
  history.replaceState(null, '', qs ? `${location.pathname}?${qs}` : location.pathname);
}

async function mulai() {
  await pasangLayout();
  try {
    const [rk, rh] = await Promise.all([api('/api/admin/koridor'), api('/api/admin/halte')]);
    halte = rh.data;
    $('#koridor').innerHTML = opsi(rk.data.map(k => [k.id_koridor, k.nama_koridor]), '', 'Semua koridor');
    isiPilihanHalte();
  } catch {
    // Pilihan filter gagal dimuat; tabel tetap dicoba.
  }

  terapkanQueryUrl();

  $('#koridor').addEventListener('change', isiPilihanHalte);
  $('#filter').addEventListener('submit', e => { e.preventDefault(); halaman = 1; sinkronQueryUrl(); muat(); });
  $('#reset').addEventListener('click', () => { $('#filter').reset(); isiPilihanHalte(); halaman = 1; sinkronQueryUrl(); muat(); });
  $('#paginasi').addEventListener('click', e => {
    const b = e.target.closest('[data-hal]');
    if (!b || b.disabled) return;
    halaman = Number(b.dataset.hal);
    muat();
  });
  // Unduhan CSV memakai filter yang sama dengan tabel.
  $('#ekspor').addEventListener('click', () => {
    location.href = '/api/admin/tap/ekspor.csv?' + new URLSearchParams(filterSaatIni());
  });
  muat();
}

mulai().catch(err => console.error(err));
