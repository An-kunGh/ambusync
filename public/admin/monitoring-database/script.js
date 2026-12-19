/* Status Node: memantau kedua node PostgreSQL secara langsung. */
import { $, esc, icon, api, toast, num, badge, badgeOnline, badgePeran, badgeJenis, formatWaktu, callout } from '/shared/js/core.js';
import { pasangLayout } from '/shared/js/layout.js';

let statusTerakhir = null;
let timer = null;

function kartuNode(n, koneksi) {
  const tugas = [n.id === koneksi.tulis ? badge('Tujuan tulis aplikasi', 'blue') : '', n.id === koneksi.baca ? badge('Sumber laporan', '') : ''].join('');
  const kepala = `<div class="db-card">
      <div class="metric-icon ${n.online ? 'green' : 'red'}">${icon('db', 'lg')}</div>
      <div><h2>${esc(n.label)} · ${esc(n.container)}</h2><small>${esc(n.host)}:${esc(n.port)}${n.versi ? ' · PostgreSQL ' + esc(n.versi.split(' ')[0]) : ''}</small></div>
      <div class="badges">${badgeOnline(n.online)}${n.online ? badgePeran(n.peran) : ''}</div>
    </div>`;
  if (!n.online) {
    return `<section class="panel">${kepala}<div class="node-offline">${icon('warn', 'sm')} ${esc(n.pesan || 'Tidak dapat dihubungi.')}
      <p class="muted text-small">Nyalakan dengan <code>docker start ${esc(n.container)}</code>.</p>${tugas ? `<div class="actions">${tugas}</div>` : ''}</div></section>`;
  }
  const j = n.jumlah;
  const replay = n.peran === 'replica'
    ? `<div><dt>Status replay</dt><dd>${n.statusReplay === 'not paused' ? badge('Berjalan', 'green') : badge(n.statusReplay === 'paused' ? 'Dijeda' : 'Menjeda…', 'orange')}</dd></div>
       <div><dt>Transaksi terakhir diterapkan</dt><dd>${esc(formatWaktu(n.replayTerakhir))}</dd></div>`
    : `<div><dt>Replica terhubung</dt><dd>${n.replikasi.length ? n.replikasi.map(r => `${esc(r.alamat || 'lokal')} · ${esc(r.state)}`).join('<br>') : badge('Tidak ada', 'orange')}</dd></div>
       <div><dt>Timeline</dt><dd>${esc(n.timeline)}${n.timeline > 1 ? ' ' + badge('pernah dipromosikan', 'blue') : ''}</dd></div>`;
  return `<section class="panel">${kepala}<div class="panel-body">
    <div class="jumlah-tabel">
      <div><span>tap</span><strong>${num(j.tap)}</strong></div>
      <div><span>kartu</span><strong>${num(j.kartu)}</strong></div>
      <div><span>halte</span><strong>${num(j.halte)}</strong></div>
      <div><span>koridor</span><strong>${num(j.koridor)}</strong></div>
      <div><span>users</span><strong>${num(j.users)}</strong></div>
    </div>
    <dl class="detail-list">
      <div><dt>ID tap terakhir</dt><dd>${esc(n.tapTerakhir || '—')}</dd></div>
      ${replay}
      <div><dt>Waktu server</dt><dd>${esc(formatWaktu(n.waktuServer))}</dd></div>
    </dl>
    ${tugas ? `<div class="actions mt16">${tugas}</div>` : ''}
  </div></section>`;
}

function tampilkan(s) {
  statusTerakhir = s;
  $('#kartu-node').innerHTML = s.nodes.map(n => kartuNode(n, s.koneksi)).join('');
  $('#waktu-periksa').textContent = `Diperiksa ${formatWaktu(s.nodes[0].diperiksa)}`;

  const primary = s.nodes.find(n => n.online && n.peran === 'primary');
  const replica = s.nodes.find(n => n.online && n.peran === 'replica');
  const rep = primary?.replikasi?.[0];
  if (primary && replica) {
    const selisih = s.perbandingan.selisihTap;
    $('#badge-sinkron').innerHTML = selisih === 0 && replica.statusReplay === 'not paused'
      ? badge('Tersinkron', 'green', true)
      : badge(replica.statusReplay !== 'not paused' ? 'Replay dijeda' : 'Replica tertinggal', 'orange', true);
    $('#perbandingan').innerHTML = `<div class="replication-stats">
        <div><span>Baris tap · ${esc(primary.label)} (primary)</span><strong>${num(primary.jumlah.tap)}</strong></div>
        <div><span>Baris tap · ${esc(replica.label)} (replica)</span><strong>${num(replica.jumlah.tap)}</strong></div>
        <div><span>Selisih baris tap</span><strong>${num(selisih)}</strong></div>
        <div><span>WAL belum diterapkan</span><strong>${rep ? num(rep.selisih_byte) + ' B' : '—'}</strong></div>
        <div><span>Replay lag</span><strong>${rep && rep.replay_lag_detik !== null ? rep.replay_lag_detik + ' dtk' : '0 dtk'}</strong></div>
        <div><span>Mode replikasi</span><strong>${rep ? esc(rep.sync_state) : '—'}</strong></div>
      </div>
      <p class="muted text-small">Selisih sesaat setelah tap baru itu normal (replication lag, biasanya kurang dari satu detik).
      Jika primary mati pada saat itu, tap yang belum tersalin akan hilang setelah replica dipromosikan.</p>`;
  } else {
    $('#badge-sinkron').innerHTML = badge('Tidak dapat dibandingkan', 'red', true);
    $('#perbandingan').innerHTML = callout(primary ? 'warning' : 'error',
      `<p>${primary ? 'Tidak ada replica yang online.' : 'Tidak ada primary yang online.'} Perbandingan butuh satu primary dan satu replica yang hidup.</p>
       ${!primary ? '<p>Lanjutkan langkah failover di halaman <a href="/admin/failover/">Failover</a>.</p>' : ''}`);
  }

  const baris = (judul, sub, ok, ic, label) => `<div class="status-row">
    <div class="metric-icon ${ok ? 'green' : 'red'}">${icon(ic)}</div>
    <div class="status-info"><strong>${esc(judul)}</strong><small>${esc(sub)}</small></div>${badge(label, ok ? 'green' : 'red', true)}</div>`;
  $('#koneksi').innerHTML =
    baris('Pencatatan tap (tulis)', `Menuju ${s.koneksi.labelTulis}`, s.layanan.tulis, 'server', s.layanan.tulis ? 'Tersedia' : 'Tidak tersedia') +
    baris('Laporan & riwayat (baca)', `Menuju ${s.koneksi.labelBaca}`, s.layanan.baca, 'chart', s.layanan.baca ? 'Tersedia' : 'Tidak tersedia') +
    `<p class="muted text-small">Pengaturan dari <code>${esc(s.koneksi.sumber)}</code>.</p>`;

  const dijeda = replica && replica.statusReplay !== 'not paused';
  $('#jeda').disabled = !replica || dijeda;
  $('#lanjut').disabled = !replica || !dijeda;
  $('#peringatan').innerHTML = dijeda
    ? callout('warning', '<p><strong>Replay di replica sedang dijeda.</strong> Laporan menampilkan data lama sampai replay dilanjutkan.</p>') : '';
}

async function perbarui() {
  try {
    tampilkan(await api('/api/admin/status'));
  } catch (err) {
    $('#peringatan').innerHTML = callout('error', `<p>${esc(err.message)}</p>`);
  }
}

function aturOtomatis() {
  clearInterval(timer);
  if ($('#otomatis').checked) timer = setInterval(perbarui, 3000);
}

async function aksiReplay(jalur, tombol) {
  tombol.disabled = true;
  try {
    const r = await api(jalur, { method: 'POST' });
    toast(r.message);
  } catch (err) {
    toast(err.message, 'error');
  }
  perbarui();
}

async function cariTap(e) {
  e?.preventDefault();
  const id = $('#id-tap').value.trim().toUpperCase();
  if (!/^TP\d{6}$/.test(id)) {
    $('#hasil-cari').innerHTML = callout('error', '<p>Format ID tap: TP diikuti 6 angka, contoh TP030031.</p>');
    return;
  }
  $('#id-tap').value = id;
  try {
    const r = await api('/api/admin/cari-tap/' + id);
    $('#hasil-cari').innerHTML = `<div class="hasil-node">${r.hasil.map(h => `<div>
      <strong>${esc(h.label)}</strong>
      ${!h.online ? badge('Offline', 'red', true) + `<p class="muted text-small">${esc(h.pesan)}</p>`
        : h.ada ? `${badge('Ada', 'green', true)}<p class="text-small">${esc(h.tap.id_kartu)} · ${badgeJenis(h.tap.jenis_tap)} · ${esc(h.tap.nama_halte)}<br>${esc(formatWaktu(h.tap.waktu_tap))}</p>`
        : badge('Tidak ada', 'orange', true) + '<p class="muted text-small">Baris belum ada di node ini.</p>'}
      </div>`).join('')}</div>`;
  } catch (err) {
    $('#hasil-cari').innerHTML = callout('error', `<p>${esc(err.message)}</p>`);
  }
}

async function mulai() {
  await pasangLayout();
  $('#perbarui').addEventListener('click', perbarui);
  $('#otomatis').addEventListener('change', aturOtomatis);
  $('#jeda').addEventListener('click', e => aksiReplay('/api/admin/replikasi/jeda', e.currentTarget));
  $('#lanjut').addEventListener('click', e => aksiReplay('/api/admin/replikasi/lanjut', e.currentTarget));
  $('#form-cari').addEventListener('submit', cariTap);
  $('#pakai-terakhir').addEventListener('click', () => {
    const primary = statusTerakhir?.nodes.find(n => n.online && n.peran === 'primary');
    const id = primary?.tapTerakhir || statusTerakhir?.nodes.find(n => n.online)?.tapTerakhir;
    if (!id) return toast('Belum ada data tap terakhir.', 'error');
    $('#id-tap').value = id;
    cariTap();
  });
  // Berhenti memperbarui saat tab tidak terlihat.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearInterval(timer); else { perbarui(); aturOtomatis(); }
  });
  await perbarui();
  aturOtomatis();
}

mulai().catch(err => console.error(err));
