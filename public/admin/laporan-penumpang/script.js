/* Laporan Penumpang: per halte, per koridor, harian, dan per jam. Dibaca dari replica. */
import { $, esc, icon, api, num, formatTanggalPendek, hariIni, geserHari, callout, chipSumber, opsi } from '/shared/js/core.js';
import { pasangLayout } from '/shared/js/layout.js';
import { tabel } from '/shared/js/tabel.js';
import { grafikGaris, grafikBatang } from '/shared/js/grafik.js';

const metrik = (label, nilai, ic, warna = '') => `<div class="metric">
  <div class="metric-icon ${warna}">${icon(ic)}</div>
  <div><div class="metric-label">${esc(label)}</div><div class="metric-value">${num(nilai)}</div></div></div>`;

/* Lebih dari 31 hari: titik grafik digabung per minggu agar tetap terbaca. */
function seriHarian(harian) {
  if (harian.length <= 31) return harian.map(h => ({ label: formatTanggalPendek(h.tanggal), nilai: h.jumlah }));
  const hasil = [];
  for (let i = 0; i < harian.length; i += 7) {
    const potong = harian.slice(i, i + 7);
    hasil.push({ label: formatTanggalPendek(potong[0].tanggal), nilai: potong.reduce((a, b) => a + b.jumlah, 0) });
  }
  return hasil;
}

const rekap = baris => tabel(
  ['ID', 'Nama', { label: 'MASUK', kelas: 'num' }, { label: 'KELUAR', kelas: 'num' }, { label: 'Total', kelas: 'num' }],
  baris.map(r => [
    esc(r.id), esc(r.nama),
    { html: num(r.masuk), kelas: 'num' },
    { html: num(r.keluar), kelas: 'num' },
    { html: `<strong>${num(r.jumlah)}</strong>`, kelas: 'num' }
  ]),
  { kelasWrap: 'tinggi' }
);

async function muat() {
  const qs = new URLSearchParams(Object.fromEntries(new FormData($('#filter'))));
  if (!qs.get('koridor')) qs.delete('koridor');
  try {
    const d = await api('/api/admin/laporan?' + qs);
    const r = d.ringkasan;
    $('#peringatan').innerHTML = '';
    $('#isi-laporan').hidden = false;
    $('#sumber').innerHTML = chipSumber(d.sumber);
    $('#metrik').innerHTML = [
      metrik('Total tap', r.total, 'tap'),
      metrik('Tap MASUK (naik)', r.masuk, 'in', 'green'),
      metrik('Tap KELUAR (turun)', r.keluar, 'out', 'red'),
      metrik('Kartu unik', r.kartu_unik, 'card', 'purple')
    ].join('');
    $('#grafik-harian').innerHTML = grafikGaris(seriHarian(d.harian));
    $('#grafik-koridor').innerHTML = grafikBatang(d.perKoridor.map(k => ({ label: k.nama, nilai: k.jumlah })));
    const jamAktif = d.perJam.filter(j => j.jumlah > 0);
    $('#grafik-jam').innerHTML = grafikBatang(
      (jamAktif.length ? jamAktif : d.perJam).map(j => ({ label: `${String(j.jam).padStart(2, '0')}.00–${String(j.jam).padStart(2, '0')}.59`, nilai: j.jumlah })),
      { batas: 24 }
    );
    $('#grafik-halte').innerHTML = grafikBatang(d.perHalte.map(h => ({ label: h.nama, nilai: h.jumlah })));
    $('#rekap-koridor').innerHTML = rekap(d.perKoridor);
    $('#rekap-halte').innerHTML = rekap(d.perHalte);
  } catch (err) {
    $('#isi-laporan').hidden = true;
    $('#peringatan').innerHTML = callout('error', `<p><strong>${esc(err.message)}</strong></p>
      <p>Laporan sengaja hanya dibaca dari replica. Periksa <a href="/admin/monitoring-database/">Status Node</a> atau lakukan <a href="/admin/failover/">failover</a>.</p>`);
  }
}

function aturPreset(hari) {
  const akhir = hariIni();
  $('#sampai').value = akhir;
  $('#dari').value = geserHari(akhir, -(hari - 1));
}

async function mulai() {
  await pasangLayout();
  aturPreset(14);
  try {
    const rk = await api('/api/admin/koridor');
    $('#koridor').innerHTML = opsi(rk.data.map(k => [k.id_koridor, k.nama_koridor]), '', 'Semua koridor');
  } catch {
    // Daftar koridor gagal dimuat; laporan tetap bisa tanpa filter koridor.
  }
  $('#filter').addEventListener('submit', e => {
    e.preventDefault();
    if ($('#dari').value > $('#sampai').value) {
      $('#peringatan').innerHTML = callout('error', '<p>Tanggal awal harus sebelum tanggal akhir.</p>');
      return;
    }
    muat();
  });
  document.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => {
    aturPreset(Number(b.dataset.preset));
    muat();
  }));
  muat();
}

mulai().catch(err => console.error(err));
