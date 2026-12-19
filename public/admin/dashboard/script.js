/* Dashboard admin. Data dibaca dari node BACA (replica). */
import { $, esc, icon, api, num, badge, badgeJenis, formatWaktu, formatTanggalPendek, callout, chipSumber } from '/shared/js/core.js';
import { pasangLayout } from '/shared/js/layout.js';
import { tabel } from '/shared/js/tabel.js';
import { grafikGaris, grafikBatang, hero } from '/shared/js/grafik.js';

const metrik = (label, nilai, ic, warna = '') => `<div class="metric">
  <div class="metric-icon ${warna}">${icon(ic)}</div>
  <div><div class="metric-label">${esc(label)}</div><div class="metric-value">${typeof nilai === 'number' ? num(nilai) : esc(nilai)}</div></div></div>`;

async function muatDashboard() {
  const hari = $('#periode').value;
  try {
    const d = await api('/api/admin/dashboard?hari=' + hari);
    const r = d.ringkasan;
    $('#peringatan').innerHTML = '';
    $('#sumber').innerHTML = chipSumber(d.sumber);
    $('#metrik').innerHTML = [
      metrik('Total transaksi tap', r.total_tap, 'tap'),
      metrik('Tap hari ini', r.tap_hari_ini, 'calendar', 'purple'),
      metrik('Tap MASUK', r.masuk, 'in', 'green'),
      metrik('Tap KELUAR', r.keluar, 'out', 'red'),
      metrik('Kartu terdaftar', r.kartu, 'card', 'gold'),
      metrik('Halte · Koridor', `${num(r.halte)} · ${num(r.koridor)}`, 'stop', 'green')
    ].join('');
    $('#grafik-harian').innerHTML = grafikGaris(d.harian.map(h => ({ label: formatTanggalPendek(h.tanggal), nilai: h.jumlah })));
    $('#grafik-koridor').innerHTML = grafikBatang(d.perKoridor.map(k => ({ label: k.nama_koridor, nilai: k.jumlah })));
    $('#tabel-terbaru').innerHTML = tabel(
      ['ID Tap', 'ID Kartu', 'Halte', 'Waktu Tap', 'Jenis'],
      d.terbaru.map(t => [`<strong>${esc(t.id_tap)}</strong>`, esc(t.id_kartu), esc(t.nama_halte), esc(formatWaktu(t.waktu_tap)), badgeJenis(t.jenis_tap)]),
      { pesanKosong: 'Belum ada transaksi tap.' }
    );
  } catch (err) {
    $('#peringatan').innerHTML = callout('error',
      `<p><strong>${esc(err.message)}</strong></p><p>Dashboard dibaca dari replica. Periksa halaman <a href="/admin/monitoring-database/">Status Node</a> atau <a href="/admin/failover/">Failover</a>.</p>`);
    for (const id of ['#metrik', '#grafik-harian', '#grafik-koridor', '#tabel-terbaru']) $(id).innerHTML = '';
  }
}

async function muatStatus() {
  try {
    const s = await api('/api/admin/status');
    const baris = s.nodes.map(n => `<div class="status-row">
      <div class="metric-icon ${n.online ? 'green' : 'red'}">${icon('db')}</div>
      <div class="status-info"><strong>${esc(n.label)} · ${esc(n.container)}</strong>
        <small>${n.online ? `${esc(n.peran)} · ${num(n.jumlah.tap)} baris tap` : 'Tidak dapat dihubungi'}</small></div>
      ${badge(n.online ? 'Online' : 'Offline', n.online ? 'green' : 'red', true)}</div>`).join('');
    const sinkron = s.perbandingan
      ? (s.perbandingan.selisihTap === 0 ? badge('Jumlah baris sama', 'green') : badge(`Selisih ${num(s.perbandingan.selisihTap)} baris`, 'orange'))
      : badge('Tidak dapat dibandingkan', 'red');
    $('#status-node').innerHTML = baris + `<div class="ringkas-sinkron"><span class="muted text-small">
      Tulis → ${esc(s.koneksi.labelTulis)} · Baca → ${esc(s.koneksi.labelBaca)}</span>${sinkron}</div>`;
  } catch (err) {
    $('#status-node').innerHTML = callout('error', `<p>${esc(err.message)}</p>`);
  }
}

async function mulai() {
  const user = await pasangLayout();
  $('#hero').innerHTML = hero(
    `Selamat datang, ${user.email.split('@')[0]}!`,
    'Pantau tap kartu, laporan penumpang, dan kesehatan replikasi database primary–replica dalam satu tempat.',
    `<a class="btn" href="/admin/monitoring-database/">${icon('db', 'sm')}Lihat status node</a>`
  );
  $('#periode').addEventListener('change', muatDashboard);
  await Promise.all([muatDashboard(), muatStatus()]);
}

mulai().catch(err => console.error(err));
