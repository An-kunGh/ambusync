'use strict';

/*
 * Monitoring database dan failover (khusus admin).
 * Semua perintah di sini sungguhan: status diambil langsung dari kedua node,
 * jeda/lanjut replay memakai pg_wal_replay_pause/resume, dan promosi memakai pg_promote().
 */
const express = require('express');
const db = require('../db/nodes');
const { ApiError, errorKoneksi } = require('../db/errors');
const { wajibRole } = require('../auth/guard');
const v = require('../utils/validasi');

const router = express.Router();
router.use(wajibRole('admin'));

function nodeDariBody(req) {
  const id = String(req.body?.node ?? '');
  if (!db.NODES[id]) throw new ApiError(400, 'Node tidak dikenal.');
  return id;
}

/* ---------- Status kedua node ---------- */
router.get('/status', v.aman(async (_req, res) => {
  const nodes = await db.cekSemuaNode();
  const koneksi = db.infoKoneksi();
  const nodeTulis = nodes.find(n => n.id === koneksi.tulis);
  const nodeBaca = nodes.find(n => n.id === koneksi.baca);
  const primary = nodes.find(n => n.online && n.peran === 'primary');
  const replica = nodes.find(n => n.online && n.peran === 'replica');
  res.json({
    nodes,
    koneksi,
    perbandingan: primary && replica
      ? { selisihTap: primary.jumlah.tap - replica.jumlah.tap, primary: primary.id, replica: replica.id }
      : null,
    layanan: {
      tulis: Boolean(nodeTulis && nodeTulis.online && nodeTulis.peran === 'primary'),
      baca: Boolean(nodeBaca && nodeBaca.online)
    }
  });
}));

/* ---------- Mencari satu ID tap di kedua node (Demo 1) ---------- */
router.get('/cari-tap/:id', v.aman(async (req, res) => {
  const id = v.kode(req.params.id, 'tap', 'ID tap');
  const hasil = await Promise.all(Object.values(db.NODES).map(async n => {
    try {
      const { rows } = await db.queryNode(
        n.id,
        `SELECT t.id_tap, t.id_kartu, t.jenis_tap, to_char(t.waktu_tap, 'YYYY-MM-DD HH24:MI:SS') AS waktu_tap, h.nama_halte
           FROM tap t JOIN halte h ON h.id_halte = t.id_halte WHERE t.id_tap = $1`,
        [id]
      );
      return { node: n.id, label: n.label, online: true, ada: rows.length > 0, tap: rows[0] || null };
    } catch (err) {
      return { node: n.id, label: n.label, online: false, ada: false, pesan: errorKoneksi(err) ? 'Node tidak dapat dihubungi.' : err.message };
    }
  }));
  res.json({ id, hasil });
}));

/* ---------- Jeda / lanjutkan replay di replica (demo replication lag) ---------- */
async function nodeReplica() {
  const nodes = await db.cekSemuaNode();
  const replica = nodes.find(n => n.online && n.peran === 'replica');
  if (!replica) throw new ApiError(409, 'Tidak ada node replica yang online.');
  return replica;
}

router.post('/replikasi/jeda', v.aman(async (_req, res) => {
  const replica = await nodeReplica();
  await db.queryNode(replica.id, 'SELECT pg_wal_replay_pause()');
  db.catatKejadian('Replay replica dijeda', `${replica.label}: pg_wal_replay_pause(). Data baru di primary belum muncul di replica.`, 'warning');
  res.json({ ok: true, message: `Replay di ${replica.label} dijeda.` });
}));

router.post('/replikasi/lanjut', v.aman(async (_req, res) => {
  const replica = await nodeReplica();
  await db.queryNode(replica.id, 'SELECT pg_wal_replay_resume()');
  db.catatKejadian('Replay replica dilanjutkan', `${replica.label}: pg_wal_replay_resume(). Replica menyusul data primary.`, 'success');
  res.json({ ok: true, message: `Replay di ${replica.label} dilanjutkan.` });
}));

/* ---------- Failover ---------- */
router.get('/failover/riwayat', (_req, res) => {
  res.json({ riwayat: db.riwayatKejadian() });
});

// Langkah 2: promosikan replica menjadi primary dengan pg_promote().
router.post('/failover/promote', v.aman(async (req, res) => {
  const target = nodeDariBody(req);
  const nodes = await db.cekSemuaNode();
  const t = nodes.find(n => n.id === target);
  if (!t.online) throw new ApiError(409, `${t.label} tidak dapat dihubungi.`);
  if (t.peran !== 'replica') throw new ApiError(409, `${t.label} sudah berperan sebagai primary.`);
  const primaryLain = nodes.find(n => n.id !== target && n.online && n.peran === 'primary');
  if (primaryLain) {
    throw new ApiError(409, `${primaryLain.label} (primary) masih hidup. Matikan dulu dengan "docker stop ${primaryLain.container}" agar tidak ada dua primary (split-brain).`);
  }
  const { rows } = await db.queryNode(target, 'SELECT pg_promote(true, 60) AS berhasil');
  if (!rows[0].berhasil) throw new ApiError(500, 'pg_promote() tidak selesai dalam 60 detik.');
  db.catatKejadian(
    'Replica dipromosikan',
    `${t.label} menjalankan pg_promote() dan kini menjadi primary dengan ${t.jumlah.tap} baris tap (tap terakhir ${t.tapTerakhir || '—'}). Tap yang belum sempat tersalin dari primary lama, jika ada, tidak ikut.`,
    'success'
  );
  res.json({ ok: true, message: `${t.label} sekarang primary. Lanjutkan dengan mengalihkan koneksi aplikasi.` });
}));

// Langkah 3: ubah alamat koneksi aplikasi ke primary baru.
router.post('/failover/alihkan', v.aman(async (req, res) => {
  const target = nodeDariBody(req);
  const nodes = await db.cekSemuaNode();
  const t = nodes.find(n => n.id === target);
  if (!t.online) throw new ApiError(409, `${t.label} tidak dapat dihubungi.`);
  if (t.peran !== 'primary') throw new ApiError(409, `${t.label} masih replica. Promosikan dulu dengan pg_promote().`);
  // Laporan dibaca dari replica lain bila ada; jika tidak ada, dari node yang sama.
  const replicaLain = nodes.find(n => n.id !== target && n.online && n.peran === 'replica');
  const baca = replicaLain ? replicaLain.id : target;
  db.aturKoneksi(target, baca);
  db.catatKejadian(
    'Koneksi aplikasi dialihkan',
    `Tulis ke ${t.label}; baca laporan dari ${db.NODES[baca].label}. Disimpan di data/koneksi.json.`,
    'success'
  );
  res.json({ ok: true, koneksi: db.infoKoneksi() });
}));

// Kembali ke konfigurasi awal dari .env (dipakai setelah database dibangun ulang).
router.post('/failover/reset', v.aman(async (_req, res) => {
  db.resetKoneksi();
  const k = db.infoKoneksi();
  db.catatKejadian('Koneksi dikembalikan ke .env', `Tulis ke ${k.labelTulis}; baca dari ${k.labelBaca}.`, 'info');
  res.json({ ok: true, koneksi: k });
}));

module.exports = router;
