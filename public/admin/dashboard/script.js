/* Dashboard admin. Data dibaca dari node BACA (replica). */
import { $, esc, icon, api, num, badge, badgeJenis, formatWaktu, formatTanggalPendek, hariIni, callout, chipSumber, bukaModal, memuat } from '/shared/js/core.js';
import { pasangLayout } from '/shared/js/layout.js';
import { tabel } from '/shared/js/tabel.js';
import { grafikGaris, daftarRanking, hero } from '/shared/js/grafik.js';

let dataDashboard = null;

const metrik = (label, nilai, ic, warna = '', href = '') => {
  const isi = `<div class="metric-icon ${warna}">${icon(ic)}</div>
    <div><div class="metric-label">${esc(label)}</div><div class="metric-value">${typeof nilai === 'number' ? num(nilai) : esc(nilai)}</div></div>`;
  return href
    ? `<a class="metric" href="${esc(href)}" title="Lihat ${esc(label)}">${isi}</a>`
    : `<div class="metric">${isi}</div>`;
};

async function bukaDetailHarian(idx) {
  const h = dataDashboard?.harian?.[idx];
  if (!h) return;
  const judul = `Detail Tap · ${formatWaktu(h.tanggal).replace(' WIB', '')}`;
  const m = bukaModal(judul, memuat('Memuat detail tanggal…'));
  try {
    const lap = await api(`/api/admin/laporan?dari=${h.tanggal}&sampai=${h.tanggal}`);
    const r = lap.ringkasan;
    const topHalte = lap.perHalte.filter(x => x.jumlah > 0).slice(0, 5);
    $('.modal-body', m).innerHTML = `
      <div class="detail-kpi">
        <div><span>Total tap</span><strong>${num(r.total)}</strong></div>
        <div><span>Kartu unik</span><strong>${num(r.kartu_unik)}</strong></div>
        <div class="green"><span>Tap MASUK</span><strong>${num(r.masuk)}</strong></div>
        <div class="red"><span>Tap KELUAR</span><strong>${num(r.keluar)}</strong></div>
      </div>
      <p class="muted text-small" style="margin:0 0 8px;"><strong>Halte teramai hari ini</strong></p>
      ${topHalte.length
        ? `<dl class="detail-list">${topHalte.map(x => `<div><dt>${esc(x.nama)}</dt><dd>${num(x.jumlah)} tap</dd></div>`).join('')}</dl>`
        : '<p class="muted text-small">Tidak ada aktivitas tap pada tanggal ini.</p>'}
      <div class="form-footer">
        <button type="button" class="btn" data-tutup-modal>Tutup</button>
        <a class="btn primary" href="/admin/riwayat-tap/?tanggal=${encodeURIComponent(h.tanggal)}">Lihat di Riwayat Tap</a>
      </div>`;
  } catch (err) {
    $('.modal-body', m).innerHTML = callout('error', `<p>${esc(err.message)}</p>`);
  }
}

async function bukaDetailKoridor(idx) {
  const k = dataDashboard?.perKoridor?.[idx];
  if (!k) return;
  const totalSemua = dataDashboard.perKoridor.reduce((a, b) => a + Number(b.jumlah || 0), 0) || 1;
  const persen = ((Number(k.jumlah || 0) / totalSemua) * 100).toFixed(1);
  const m = bukaModal(`Detail Koridor · ${k.nama_koridor}`, memuat('Memuat detail koridor…'));
  try {
    const tglAkhir = hariIni();
    const tglAwal = new Date(Date.parse(tglAkhir + 'T00:00:00Z') - 364 * 86400000).toISOString().slice(0, 10);
    const lap = await api(`/api/admin/laporan?dari=${tglAwal}&sampai=${tglAkhir}&koridor=${encodeURIComponent(k.id_koridor)}`);
    const r = lap.ringkasan;
    const topHalte = lap.perHalte.slice(0, 5);
    $('.modal-body', m).innerHTML = `
      <div class="detail-kpi">
        <div><span>Total tap (semua waktu)</span><strong>${num(k.jumlah)}</strong></div>
        <div><span>Porsi dari total</span><strong>${persen}%</strong></div>
        <div class="green"><span>Tap MASUK</span><strong>${num(r.masuk)}</strong></div>
        <div class="red"><span>Tap KELUAR</span><strong>${num(r.keluar)}</strong></div>
      </div>
      <p class="muted text-small" style="margin:0 0 8px;"><strong>Halte teramai (1 tahun terakhir)</strong></p>
      ${topHalte.length
        ? `<dl class="detail-list">${topHalte.map(x => `<div><dt>${esc(x.nama)}</dt><dd>${num(x.jumlah)} tap</dd></div>`).join('')}</dl>`
        : '<p class="muted text-small">Belum ada data halte untuk koridor ini.</p>'}
      <div class="form-footer">
        <a class="btn" href="/admin/manajemen-koridor/">Kelola Koridor</a>
        <a class="btn primary" href="/admin/riwayat-tap/?koridor=${encodeURIComponent(k.id_koridor)}">Lihat di Riwayat Tap</a>
      </div>`;
  } catch (err) {
    $('.modal-body', m).innerHTML = callout('error', `<p>${esc(err.message)}</p>`);
  }
}

async function muatDashboard() {
  const hari = $('#periode').value;
  const hariIniStr = hariIni();
  try {
    const d = await api('/api/admin/dashboard?hari=' + hari);
    dataDashboard = d;
    const r = d.ringkasan;
    $('#peringatan').innerHTML = '';
    $('#sumber').innerHTML = chipSumber(d.sumber);
    $('#metrik').innerHTML = [
      metrik('Total transaksi tap', r.total_tap, 'tap', '', '/admin/riwayat-tap/'),
      metrik('Tap hari ini', r.tap_hari_ini, 'calendar', 'purple', `/admin/riwayat-tap/?tanggal=${hariIniStr}`),
      metrik('Tap MASUK', r.masuk, 'in', 'green', '/admin/riwayat-tap/?jenis=MASUK'),
      metrik('Tap KELUAR', r.keluar, 'out', 'red', '/admin/riwayat-tap/?jenis=KELUAR'),
      metrik('Kartu terdaftar', r.kartu, 'card', 'gold', '/admin/manajemen-kartu/'),
      metrik('Halte · Koridor', `${num(r.halte)} · ${num(r.koridor)}`, 'stop', 'green', '/admin/manajemen-halte/')
    ].join('');
    $('#grafik-harian').innerHTML =
      grafikGaris(d.harian.map(h => ({ label: formatTanggalPendek(h.tanggal), nilai: h.jumlah })), { interaktif: true }) +
      '<p class="grafik-petunjuk">Klik titik pada grafik untuk melihat detail harian.</p>';
    $('#grafik-koridor').innerHTML =
      daftarRanking(d.perKoridor.map(k => ({ label: k.nama_koridor, nilai: k.jumlah })), { batas: 4, interaktif: true }) +
      '<p class="grafik-petunjuk">Klik koridor untuk melihat detail.</p>';
    $('#tabel-terbaru').innerHTML = tabel(
      ['ID Tap', 'ID Kartu', 'Halte', 'Waktu Tap', 'Jenis'],
      d.terbaru.map(t => [`<strong>${esc(t.id_tap)}</strong>`, esc(t.id_kartu), esc(t.nama_halte), esc(formatWaktu(t.waktu_tap)), badgeJenis(t.jenis_tap)]),
      { pesanKosong: 'Belum ada transaksi tap.' }
    );
    // Klik baris aktivitas terbaru menuju riwayat tap kartu tersebut.
    $('#tabel-terbaru').querySelectorAll('tbody tr').forEach((tr, i) => {
      const t = d.terbaru[i];
      if (!t) return;
      tr.title = `Lihat riwayat kartu ${t.id_kartu}`;
      tr.addEventListener('click', () => { location.href = `/admin/riwayat-tap/?kartu=${encodeURIComponent(t.id_kartu)}`; });
    });
  } catch (err) {
    $('#peringatan').innerHTML = callout('error',
      `<p><strong>${esc(err.message)}</strong></p><p>Dashboard dibaca dari replica. Periksa halaman <a href="/admin/monitoring-database/">Status Node</a> atau <a href="/admin/failover/">Failover</a>.</p>`);
    for (const id of ['#metrik', '#grafik-harian', '#grafik-koridor', '#tabel-terbaru']) $(id).innerHTML = '';
  }
}

async function muatStatus() {
  try {
    const s = await api('/api/admin/status');
    const baris = s.nodes.map(n => `<a class="status-row" href="/admin/monitoring-database/" title="Lihat detail ${esc(n.label)}">
      <div class="metric-icon ${n.online ? 'green' : 'red'}">${icon('db')}</div>
      <div class="status-info"><strong>${esc(n.label)} · ${esc(n.container)}</strong>
        <small>${n.online ? `${esc(n.peran)} · ${num(n.jumlah.tap)} baris tap` : 'Tidak dapat dihubungi'}</small></div>
      ${badge(n.online ? 'Online' : 'Offline', n.online ? 'green' : 'red', true)}</a>`).join('');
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

  // Interaksi klik / keyboard pada grafik harian & grafik koridor
  const aktifkan = (wadah, handler) => {
    const el = $(wadah);
    el.addEventListener('click', e => {
      const target = e.target.closest('[data-idx]');
      if (target) handler(Number(target.dataset.idx));
    });
    el.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const target = e.target.closest('[data-idx]');
      if (target) { e.preventDefault(); handler(Number(target.dataset.idx)); }
    });
  };
  aktifkan('#grafik-harian', bukaDetailHarian);
  aktifkan('#grafik-koridor', bukaDetailKoridor);

  await Promise.all([muatDashboard(), muatStatus()]);
}

mulai().catch(err => console.error(err));
