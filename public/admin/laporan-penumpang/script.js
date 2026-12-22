/* Laporan Penumpang: per halte, per koridor, harian, dan per jam. Dibaca dari replica. */
import { $, esc, icon, api, num, formatTanggalPendek, hariIni, geserHari, callout, chipSumber, opsi } from '/shared/js/core.js';
import { pasangLayout } from '/shared/js/layout.js';
import { tabel } from '/shared/js/tabel.js';
import { grafikGaris, grafikGarisPuncak, grafikBatang, grafikBatangTumpuk, grafikBatangGrup } from '/shared/js/grafik.js';

let dataHalte = [];
let arahUrutHalte = 'desc';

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

/* Sumbu X jam sibuk: 05.00–21.00 (diperlebar jika ada tap di luar rentang itu). */
function seriJam(perJam) {
  const map = new Map(perJam.map(j => [Number(j.jam), Number(j.jumlah)]));
  const jamAktif = perJam.filter(j => j.jumlah > 0).map(j => Number(j.jam));
  const awal = Math.min(5, ...jamAktif);
  const akhir = Math.max(21, ...jamAktif);
  const seri = [];
  for (let h = awal; h <= akhir; h++) {
    seri.push({ label: `${String(h).padStart(2, '0')}.00`, nilai: map.get(h) || 0 });
  }
  return seri;
}

function renderRekapHalte() {
  const q = $('#cari-halte').value.trim().toLowerCase();
  const saring = dataHalte
    .filter(h => !q || h.id.toLowerCase().includes(q) || h.nama.toLowerCase().includes(q))
    .sort((a, b) => arahUrutHalte === 'desc' ? b.jumlah - a.jumlah : a.jumlah - b.jumlah);
  const maks = Math.max(1, ...dataHalte.map(h => h.jumlah));
  $('#rekap-halte').innerHTML = tabel(
    ['ID', 'Nama Halte', { label: 'MASUK', kelas: 'num' }, { label: 'KELUAR', kelas: 'num' }, { label: 'TOTAL', kelas: 'num' }],
    saring.map(r => [
      esc(r.id),
      esc(r.nama),
      { html: num(r.masuk), kelas: 'num' },
      { html: num(r.keluar), kelas: 'num' },
      {
        html: `<span class="total-bar-cell">
          <span class="total-bar-track"><span class="total-bar-fill" style="display:block;width:${r.jumlah / maks * 100}%"></span></span>
          <strong>${num(r.jumlah)}</strong>
        </span>`,
        kelas: 'num'
      }
    ]),
    { kelasWrap: 'tinggi', pesanKosong: 'Tidak ada halte yang cocok dengan pencarian.' }
  );
}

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

    // 1. Penumpang per Koridor — Stacked Horizontal Bar
    $('#grafik-koridor').innerHTML = grafikBatangTumpuk(
      d.perKoridor.map(k => ({ label: k.nama, masuk: k.masuk, keluar: k.keluar, jumlah: k.jumlah }))
    );

    // 2. Jam Sibuk — Line Chart (05.00–21.00) dengan highlight puncak
    const jamData = seriJam(d.perJam);
    const maxJam = Math.max(...jamData.map(j => j.nilai), 0);
    const puncak = maxJam > 0 ? jamData.find(j => j.nilai === maxJam) : null;
    $('#info-puncak').innerHTML = puncak
      ? `<span class="peak-note">Puncak ${esc(puncak.label)} · ${num(puncak.nilai)} tap</span>`
      : '05.00–21.00 WIB';
    $('#info-puncak').className = '';
    $('#grafik-jam').innerHTML = grafikGarisPuncak(jamData);

    // 3. Halte Teramai — Horizontal Bar Chart dengan sorot Top 3
    const halteUrut = [...d.perHalte].sort((a, b) => b.jumlah - a.jumlah);
    $('#grafik-halte').innerHTML = grafikBatang(
      halteUrut.map(h => ({ label: h.nama, nilai: h.jumlah })),
      { batas: 8, sorotTop: 3 }
    );

    // 4. Rekap per Koridor — Grouped Horizontal Bar
    $('#rekap-koridor').innerHTML = grafikBatangGrup(
      d.perKoridor.map(k => ({ label: k.nama, masuk: k.masuk, keluar: k.keluar, jumlah: k.jumlah }))
    );

    // 5. Rekap per Halte — Data Table + Data Bars + search/sort
    dataHalte = halteUrut;
    renderRekapHalte();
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
  $('#cari-halte').addEventListener('input', renderRekapHalte);
  $('#urut-halte').addEventListener('click', e => {
    arahUrutHalte = arahUrutHalte === 'desc' ? 'asc' : 'desc';
    e.currentTarget.dataset.arah = arahUrutHalte;
    e.currentTarget.textContent = arahUrutHalte === 'desc' ? 'Total: Tertinggi ↓' : 'Total: Terendah ↑';
    renderRekapHalte();
  });
  muat();
}

mulai().catch(err => console.error(err));
