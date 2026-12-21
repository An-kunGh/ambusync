'use strict';

/*
 * amBUSync - server Express.
 *   /auth/...      halaman login (publik)
 *   /operator/...  halaman operator (hanya role operator)
 *   /admin/...     halaman admin (hanya role admin)
 *   /shared/...    CSS & JS bersama
 *   /api/...       API JSON
 */
const path = require('path');
const express = require('express');
const config = require('./config');
const db = require('./db/nodes');
const { ApiError, terjemahkanErrorPg } = require('./db/errors');
const { pasangPengguna, jagaHalaman, berandaUntuk } = require('./auth/guard');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use(pasangPengguna);

/* ---------- API ---------- */
app.get('/api/health', (_req, res) => res.json({ ok: true, app: 'amBUSync' }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/operator', require('./routes/operator'));
app.use('/api/admin', require('./routes/admin-master'));
app.use('/api/admin', require('./routes/admin-data'));
app.use('/api/admin', require('./routes/admin-database'));
app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint tidak ditemukan.' }));

/* ---------- Halaman ---------- */
const statis = dir => express.static(path.join(config.PUBLIC_DIR, dir), { index: 'index.html', dotfiles: 'ignore' });

app.get('/', (req, res) => res.redirect(req.user ? berandaUntuk(req.user.role) : '/auth/login/'));
app.get(['/login', '/auth', '/auth/'], (_req, res) => res.redirect('/auth/login/'));
app.get(['/admin', '/admin/'], (_req, res) => res.redirect('/admin/dashboard/'));
app.get(['/operator', '/operator/'], (_req, res) => res.redirect('/operator/tap-kartu/'));

app.use('/shared', statis('shared'));
app.use('/auth', statis('auth'));
app.use('/admin', jagaHalaman('admin'), statis('admin'));
app.use('/operator', jagaHalaman('operator'), statis('operator'));

/* ---------- 404 ---------- */
app.use((_req, res) => {
  res.status(404).send(`<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Halaman Tidak Ditemukan — amBUSync</title><link rel="icon" href="/shared/img/favicon.png" type="image/png"><link rel="stylesheet" href="/shared/css/common.css"></head>
<body><main class="center-shell"><section class="panel center-panel">
<h1>404 · Halaman tidak ditemukan</h1>
<p class="muted">Alamat yang Anda buka tidak tersedia di amBUSync.</p>
<a class="btn primary" href="/">Kembali ke beranda</a>
</section></main></body></html>`);
});

/* ---------- Penanganan error ---------- */
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Format JSON tidak valid.' });
  const e = err instanceof ApiError ? err : terjemahkanErrorPg(err);
  if (e) return res.status(e.status).json({ error: e.message, kode: e.kode });
  console.error('[server] Error tidak terduga:', err);
  res.status(500).json({ error: 'Terjadi kesalahan pada server.' });
});

/* ---------- Mulai ---------- */
const server = app.listen(config.port, async () => {
  const k = db.infoKoneksi();
  console.log(`\namBUSync berjalan di http://localhost:${config.port}`);
  console.log(`Koneksi: tulis -> ${k.labelTulis}, baca laporan -> ${k.labelBaca} (sumber: ${k.sumber})`);
  const nodes = await db.cekSemuaNode();
  for (const n of nodes) {
    const status = n.online ? `online, ${n.peran}, ${n.jumlah.tap} baris tap` : 'TIDAK DAPAT DIHUBUNGI';
    console.log(`  ${n.label} (${n.container}) ${n.host}:${n.port} -> ${status}`);
  }
  if (nodes.some(n => !n.online)) {
    console.log('  Jalankan "docker compose up -d" lalu cek "docker compose ps" bila ada node yang mati.');
  }
  console.log('');
});

function berhenti() {
  server.close(() => db.tutupSemua().finally(() => process.exit(0)));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGINT', berhenti);
process.on('SIGTERM', berhenti);
