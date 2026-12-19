'use strict';

/* API untuk role operator: simulasi tap kartu. Semua tap ditulis ke node primary. */
const express = require('express');
const db = require('../db/nodes');
const { ApiError } = require('../db/errors');
const { wajibRole } = require('../auth/guard');
const v = require('../utils/validasi');

const router = express.Router();
router.use(wajibRole('operator'));

// Data pilihan formulir: koridor, halte, dan daftar ID kartu.
router.get('/referensi', v.aman(async (_req, res) => {
  const koridor = await db.bacaUtama('SELECT id_koridor, nama_koridor FROM koridor ORDER BY id_koridor');
  const halte = await db.bacaUtama('SELECT id_halte, id_koridor, nama_halte FROM halte ORDER BY id_koridor, id_halte');
  const kartu = await db.bacaUtama('SELECT id_kartu FROM kartu ORDER BY id_kartu');
  res.json({
    koridor: koridor.rows,
    halte: halte.rows,
    kartu: kartu.rows.map(r => r.id_kartu),
    sumber: koridor.sumber
  });
}));

// Apakah pencatatan tap bisa dilakukan sekarang?
router.get('/layanan', v.aman(async (_req, res) => {
  const k = db.infoKoneksi();
  try {
    const { rows } = await db.tulis('SELECT pg_is_in_recovery() AS replica');
    const siap = !rows[0].replica;
    res.json({
      tersedia: siap,
      node: k.labelTulis,
      pesan: siap ? 'Pencatatan tap tersedia.' : 'Node tulis masih berperan sebagai replica (read-only).'
    });
  } catch (err) {
    res.json({ tersedia: false, node: k.labelTulis, pesan: err.message });
  }
}));

// Info kartu untuk layar pembaca kartu: saldo dan tap terakhir.
router.get('/kartu/:id', v.aman(async (req, res) => {
  const id = v.kode(req.params.id, 'kartu', 'ID kartu');
  const { rows } = await db.bacaUtama(
    `SELECT c.id_kartu, c.saldo,
            t.id_tap, t.jenis_tap, to_char(t.waktu_tap, 'YYYY-MM-DD HH24:MI:SS') AS waktu_tap, h.nama_halte
       FROM kartu c
       LEFT JOIN LATERAL (
         SELECT * FROM tap WHERE tap.id_kartu = c.id_kartu ORDER BY waktu_tap DESC, id_tap DESC LIMIT 1
       ) t ON true
       LEFT JOIN halte h ON h.id_halte = t.id_halte
      WHERE c.id_kartu = $1`,
    [id]
  );
  if (!rows[0]) throw new ApiError(404, `Kartu ${id} tidak terdaftar.`);
  res.json({ kartu: rows[0] });
}));

// Mencatat satu tap. ID tap dan waktu tap diisi oleh database (DEFAULT).
router.post('/tap', v.aman(async (req, res) => {
  const idKartu = v.kode(req.body?.id_kartu, 'kartu', 'ID kartu');
  const idHalte = v.kode(req.body?.id_halte, 'halte', 'Halte');
  const jenis = v.jenisTap(req.body?.jenis_tap);

  let hasil;
  try {
    hasil = await db.tulis(
      `WITH baru AS (
         INSERT INTO tap (id_halte, id_kartu, jenis_tap)
         VALUES ($1, $2, $3)
         RETURNING id_tap, id_halte, id_kartu, waktu_tap, jenis_tap
       )
       SELECT b.id_tap, b.id_kartu, b.id_halte, b.jenis_tap,
              to_char(b.waktu_tap, 'YYYY-MM-DD HH24:MI:SS') AS waktu_tap,
              h.nama_halte, k.id_koridor, k.nama_koridor, c.saldo
         FROM baru b
         JOIN halte h   ON h.id_halte = b.id_halte
         JOIN koridor k ON k.id_koridor = h.id_koridor
         JOIN kartu c   ON c.id_kartu = b.id_kartu`,
      [idHalte, idKartu, jenis]
    );
  } catch (err) {
    if (err.kode === 'RELASI') throw new ApiError(400, 'Kartu atau halte tidak terdaftar.');
    throw err;
  }
  res.status(201).json({ tap: hasil.rows[0], sumber: hasil.sumber });
}));

// Simulasi beruntun: membuat banyak tap acak sekaligus (untuk demo replication lag).
router.post('/tap-acak', v.aman(async (req, res) => {
  const jumlah = Number.parseInt(req.body?.jumlah, 10);
  if (!Number.isFinite(jumlah) || jumlah < 1 || jumlah > 200) {
    throw new ApiError(400, 'Jumlah tap acak harus 1 sampai 200.');
  }
  const hasil = await db.tulis(
    `WITH h AS (SELECT array_agg(id_halte) AS daftar FROM halte),
          k AS (SELECT array_agg(id_kartu) AS daftar FROM kartu)
     INSERT INTO tap (id_halte, id_kartu, jenis_tap)
     SELECT h.daftar[1 + floor(random() * cardinality(h.daftar))::int],
            k.daftar[1 + floor(random() * cardinality(k.daftar))::int],
            CASE WHEN random() < 0.5 THEN 'MASUK' ELSE 'KELUAR' END
       FROM h, k, generate_series(1, $1)
     RETURNING id_tap`,
    [jumlah]
  );
  const ids = hasil.rows.map(r => r.id_tap).sort();
  res.status(201).json({ jumlah: ids.length, pertama: ids[0], terakhir: ids[ids.length - 1], sumber: hasil.sumber });
}));

// Tap terbaru di node tulis, untuk konfirmasi operator.
router.get('/tap-terbaru', v.aman(async (_req, res) => {
  const { rows, sumber } = await db.bacaUtama(
    `SELECT t.id_tap, t.id_kartu, t.jenis_tap, to_char(t.waktu_tap, 'YYYY-MM-DD HH24:MI:SS') AS waktu_tap,
            h.nama_halte, k.nama_koridor
       FROM tap t
       JOIN halte h   ON h.id_halte = t.id_halte
       JOIN koridor k ON k.id_koridor = h.id_koridor
      ORDER BY t.id_tap DESC
      LIMIT 8`
  );
  res.json({ tap: rows, sumber });
}));

module.exports = router;
