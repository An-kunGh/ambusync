/* Failover: matikan primary -> pg_promote() di replica -> alihkan koneksi -> verifikasi. */
import { $, esc, icon, api, toast, badge, badgeOnline, badgePeran, num, formatWaktu, konfirmasi, salin, kosong } from '/shared/js/core.js';
import { pasangLayout } from '/shared/js/layout.js';

let status = null;

const cmd = teks => `<div class="cmd"><code>${esc(teks)}</code><button type="button" data-salin="${esc(teks)}">Salin</button></div>`;

function langkah(nomor, selesai, judul, deskripsi, isi, label) {
  return `<li class="${selesai ? 'selesai' : ''}">
    <span class="nomor">${selesai ? icon('check', 'sm') : nomor}</span>
    <div class="isi"><h3>${esc(judul)}</h3><p>${deskripsi}</p>${isi}</div>
    ${badge(label, selesai ? 'green' : 'orange')}
  </li>`;
}

function tampilkan(s) {
  status = s;
  const nodes = s.nodes;
  const k = s.koneksi;
  const nodeTulis = nodes.find(n => n.id === k.tulis);
  const primaryOnline = nodes.filter(n => n.online && n.peran === 'primary');
  const replicaOnline = nodes.filter(n => n.online && n.peran === 'replica');

  // Ringkasan node
  $('#ringkas-node').innerHTML = nodes.map(n => `<section class="panel"><div class="db-card">
      <div class="metric-icon ${n.online ? 'green' : 'red'}">${icon('db', 'lg')}</div>
      <div><h2>${esc(n.label)} · ${esc(n.container)}</h2><small>${n.online ? `${num(n.jumlah.tap)} baris tap · terakhir ${esc(n.tapTerakhir || '—')}` : 'Tidak dapat dihubungi'}</small></div>
      <div class="badges">${badgeOnline(n.online)}${n.online ? badgePeran(n.peran) : ''}</div>
    </div></section>`).join('');

  // Node yang pernah dipromosikan berada di timeline 2 atau lebih.
  const primaryBaru = primaryOnline.find(n => n.timeline > 1);
  // Primary lama: node lain dari primary baru, atau node tulis bila belum ada promosi.
  const primaryLama = primaryBaru ? nodes.find(n => n.id !== primaryBaru.id) : nodeTulis;
  const kandidat = replicaOnline.find(n => n.id !== primaryLama.id);

  const lamaMasihPrimary = primaryLama.online && primaryLama.peran === 'primary';
  const splitBrain = Boolean(primaryBaru) && lamaMasihPrimary;
  const l1 = !lamaMasihPrimary;
  const l2 = Boolean(primaryBaru);
  const l3 = l2 && k.tulis === primaryBaru.id && s.layanan.tulis;
  const l4 = l3 && s.layanan.baca;

  const tombolPromote = kandidat
    ? `<div class="actions"><button type="button" class="btn primary" data-promote="${esc(kandidat.id)}" ${l1 ? '' : 'disabled'}>${icon('zap', 'sm')}Jalankan pg_promote() di ${esc(kandidat.label)}</button></div>
       ${l1 ? '' : '<p class="text-small">Tombol aktif setelah primary dimatikan (langkah 1), agar tidak ada dua primary sekaligus.</p>'}
       <p class="text-small">Atau lewat terminal:</p>${cmd(`docker exec ${kandidat.container} psql -U postgres -c "SELECT pg_promote();"`)}`
    : primaryBaru ? `<p class="text-small">${esc(primaryBaru.label)} sudah menjadi primary.</p>` : '<p class="text-small">Tidak ada replica yang online untuk dipromosikan.</p>';

  const tombolAlihkan = primaryBaru && !l3
    ? `<div class="actions"><button type="button" class="btn primary" data-alihkan="${esc(primaryBaru.id)}">${icon('swap', 'sm')}Alihkan koneksi aplikasi ke ${esc(primaryBaru.label)}</button></div>
       <p class="text-small">Disimpan di <code>data/koneksi.json</code>. Cara manual: ubah <code>WRITE_NODE=${esc(primaryBaru.id)}</code> dan <code>READ_NODE=${esc(primaryBaru.id)}</code> di <code>.env</code>, hapus <code>data/koneksi.json</code>, lalu jalankan ulang server.</p>`
    : l3 ? `<p class="text-small">Aplikasi sudah menulis ke ${esc(k.labelTulis)} dan membaca laporan dari ${esc(k.labelBaca)}.</p>`
      : '<p class="text-small">Tunggu sampai ada primary baru (langkah 2).</p>';

  $('#langkah').innerHTML = (splitBrain ? `<li><span class="nomor">!</span><div class="isi"><h3>Peringatan: ada dua primary</h3>
      <p>${esc(primaryLama.label)} hidup lagi sebagai primary, padahal ${esc(primaryBaru.label)} sudah dipromosikan. Data keduanya sudah berbeda (split-brain).
      Matikan lagi ${esc(primaryLama.container)} atau bangun ulang database dengan langkah di bawah.</p>${cmd(`docker stop ${primaryLama.container}`)}</div>${badge('Split-brain', 'red')}</li>` : '') + [
    langkah(1, l1, 'Matikan primary',
      `Simulasikan server ${esc(primaryLama.label)} (${esc(primaryLama.container)}) mati. Jalankan di terminal:`,
      cmd(`docker stop ${primaryLama.container}`),
      l1 ? 'Primary mati' : 'Primary masih hidup'),
    langkah(2, l2, 'Promosikan replica menjadi primary',
      'Replica berhenti mengikuti primary lama dan mulai menerima tulis.', tombolPromote,
      l2 ? 'Sudah dipromosikan' : 'Belum'),
    langkah(3, l3, 'Ubah alamat koneksi aplikasi',
      'Aplikasi diarahkan menulis (dan membaca laporan) ke primary baru.', tombolAlihkan,
      l3 ? 'Sudah dialihkan' : 'Belum'),
    langkah(4, l4, 'Verifikasi aplikasi tetap bisa membaca data',
      'Buka laporan dan riwayat, lalu coba tap baru dari akun operator.',
      `<div class="actions"><a class="btn small" href="/admin/laporan-penumpang/">Laporan Penumpang</a><a class="btn small" href="/admin/riwayat-tap/">Riwayat Tap</a><a class="btn small" href="/admin/monitoring-database/">Status Node</a></div>`,
      l4 ? 'Aplikasi berjalan' : 'Belum')
  ].join('');

  const tahap = [l1, l2, l3, l4].filter(Boolean).length;
  $('#badge-tahap').innerHTML = badge(`${tahap}/4 langkah selesai`, tahap === 4 ? 'green' : tahap ? 'orange' : '');

  $('#koneksi').innerHTML = `<dl class="detail-list">
      <div><dt>Tulis (tap, CRUD)</dt><dd>${esc(k.labelTulis)} ${s.layanan.tulis ? badge('Tersedia', 'green', true) : badge('Tidak tersedia', 'red', true)}</dd></div>
      <div><dt>Baca (laporan, riwayat)</dt><dd>${esc(k.labelBaca)} ${s.layanan.baca ? badge('Tersedia', 'green', true) : badge('Tidak tersedia', 'red', true)}</dd></div>
      <div><dt>Sumber pengaturan</dt><dd><code>${esc(k.sumber)}</code></dd></div>
      <div><dt>Terakhir diubah</dt><dd>${esc(k.diubah ? formatWaktu(k.diubah) : '—')}</dd></div>
    </dl>`;
}

async function muatRiwayat() {
  try {
    const { riwayat } = await api('/api/admin/failover/riwayat');
    $('#riwayat').innerHTML = riwayat.length ? `<div class="timeline">${riwayat.map(r => `<div class="timeline-item">
      <div class="timeline-icon ${esc(r.tipe)}">${icon(r.tipe === 'success' ? 'check' : r.tipe === 'warning' || r.tipe === 'error' ? 'warn' : 'info', 'sm')}</div>
      <div><strong>${esc(r.judul)}</strong><div class="text-small">${esc(r.detail)}</div><small>${esc(formatWaktu(r.waktu))}</small></div>
    </div>`).join('')}</div>` : kosong('Belum ada kejadian.');
  } catch (err) {
    $('#riwayat').innerHTML = kosong(err.message);
  }
}

async function perbarui() {
  try {
    tampilkan(await api('/api/admin/status'));
  } catch (err) {
    toast(err.message, 'error');
  }
  muatRiwayat();
}

async function promosikan(nodeId, tombol) {
  const n = status.nodes.find(x => x.id === nodeId);
  const ok = await konfirmasi({
    judul: 'Promosikan replica',
    pesan: `Jalankan <code>SELECT pg_promote()</code> di <strong>${esc(n.label)}</strong>? Node ini akan menjadi primary dan tidak lagi mengikuti primary lama. Langkah ini tidak bisa dibatalkan tanpa membangun ulang database.`,
    label: 'Promosikan'
  });
  if (!ok) return;
  tombol.disabled = true;
  tombol.textContent = 'Menjalankan pg_promote()…';
  try {
    const r = await api('/api/admin/failover/promote', { method: 'POST', body: { node: nodeId } });
    toast(r.message);
  } catch (err) {
    toast(err.message, 'error');
  }
  perbarui();
}

async function alihkan(nodeId) {
  try {
    const r = await api('/api/admin/failover/alihkan', { method: 'POST', body: { node: nodeId } });
    toast(`Koneksi dialihkan: tulis ke ${r.koneksi.labelTulis}, baca dari ${r.koneksi.labelBaca}.`);
  } catch (err) {
    toast(err.message, 'error');
  }
  perbarui();
}

async function resetKoneksi() {
  const ok = await konfirmasi({
    judul: 'Kembalikan koneksi',
    pesan: 'Koneksi aplikasi dikembalikan ke <code>WRITE_NODE</code> dan <code>READ_NODE</code> di file .env. Lakukan ini setelah database dibangun ulang.',
    label: 'Kembalikan',
    bahaya: false
  });
  if (!ok) return;
  try {
    const r = await api('/api/admin/failover/reset', { method: 'POST' });
    toast(`Koneksi: tulis ke ${r.koneksi.labelTulis}, baca dari ${r.koneksi.labelBaca}.`);
  } catch (err) {
    toast(err.message, 'error');
  }
  perbarui();
}

async function mulai() {
  await pasangLayout();
  $('#perintah-reset').innerHTML = cmd('docker compose down -v') + cmd('docker compose up -d');
  $('#perbarui').addEventListener('click', perbarui);
  $('#reset-koneksi').addEventListener('click', resetKoneksi);
  document.addEventListener('click', e => {
    const s = e.target.closest('[data-salin]');
    if (s) salin(s.dataset.salin);
    const p = e.target.closest('[data-promote]');
    if (p && !p.disabled) promosikan(p.dataset.promote, p);
    const a = e.target.closest('[data-alihkan]');
    if (a && !a.disabled) alihkan(a.dataset.alihkan);
  });
  await perbarui();
  setInterval(() => { if (!document.hidden && $('#modal')?.hidden !== false) perbarui(); }, 5000);
}

mulai().catch(err => console.error(err));
