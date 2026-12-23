'use strict';

/* API untuk role operator: simulasi tap kartu. Semua tap ditulis ke node primary. */
const express = require('express');
const db = require('../db/nodes');
const { ApiError } = require('../db/errors');
const { wajibRole } = require('../auth/guard');
const v = require('../utils/validasi');

const router = express.Router();
router.use(wajibRole('operator'));

const TARIF_KORIDOR = 5000;

// Data pilihan formulir: koridor, halte, dan daftar ID kartu.
// Mendukung filter ?koridor=KR0001 atau ?kartu=KT0001&jenis=KELUAR
// agar dropdown halte keluar hanya menampilkan halte di koridor masuk kartu tersebut.
router.get('/referensi', v.aman(async (req, res) => {
  const koridorParam = v.kodeOpsional(req.query.koridor, 'koridor', 'Koridor');
  const kartuParam = req.query.kartu ? v.kode(req.query.kartu, 'kartu', 'ID kartu') : null;
  const jenisParam = req.query.jenis ? v.jenisTap(req.query.jenis) : null;

  const koridor = await db.bacaUtama('SELECT id_koridor, nama_koridor FROM koridor ORDER BY id_koridor');

  let filterKoridor = koridorParam;
  if (!filterKoridor && kartuParam && jenisParam === 'KELUAR') {
    const rAkhir = await db.bacaUtama(
      `SELECT t.jenis_tap, h.id_koridor
         FROM tap t
         JOIN halte h ON h.id_halte = t.id_halte
        WHERE t.id_kartu = $1
        ORDER BY t.waktu_tap DESC, t.id_tap DESC
        LIMIT 1`,
      [kartuParam]
    );
    if (rAkhir.rows[0]?.jenis_tap === 'MASUK') {
      filterKoridor = rAkhir.rows[0].id_koridor;
    }
  }

  const halte = filterKoridor
    ? await db.bacaUtama(
      'SELECT id_halte, id_koridor, nama_halte FROM halte WHERE id_koridor = $1 ORDER BY id_koridor, id_halte',
      [filterKoridor]
    )
    : await db.bacaUtama('SELECT id_halte, id_koridor, nama_halte FROM halte ORDER BY id_koridor, id_halte');

  const kartu = await db.bacaUtama('SELECT id_kartu FROM kartu ORDER BY id_kartu');
  res.json({
    koridor: filterKoridor ? koridor.rows.filter(k => k.id_koridor === filterKoridor) : koridor.rows,
    halte: halte.rows,
    kartu: kartu.rows.map(r => r.id_kartu),
    filterKoridor: filterKoridor || null,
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
            t.id_tap, t.jenis_tap, to_char(t.waktu_tap, 'YYYY-MM-DD HH24:MI:SS') AS waktu_tap,
            h.id_halte, h.nama_halte, k.id_koridor, k.nama_koridor
       FROM kartu c
       LEFT JOIN LATERAL (
         SELECT * FROM tap WHERE tap.id_kartu = c.id_kartu ORDER BY waktu_tap DESC, id_tap DESC LIMIT 1
       ) t ON true
       LEFT JOIN halte h ON h.id_halte = t.id_halte
       LEFT JOIN koridor k ON k.id_koridor = h.id_koridor
      WHERE c.id_kartu = $1`,
    [id]
  );
  if (!rows[0]) throw new ApiError(404, `Kartu ${id} tidak terdaftar.`);
  res.json({ kartu: rows[0] });
}));

// Mencatat satu tap.
// Aturan tarif: MASUK gratis (saldo tidak berkurang), KELUAR bayar Rp 5.000
// dan harus keluar dari halte di koridor yang sama dengan saat MASUK.
router.post('/tap', v.aman(async (req, res) => {
  const idKartu = v.kode(req.body?.id_kartu, 'kartu', 'ID kartu');
  const idHalte = v.kode(req.body?.id_halte, 'halte', 'Halte');
  const jenis = v.jenisTap(req.body?.jenis_tap);

  const hasil = await db.transaksi(async client => {
    // Pastikan halte terdaftar & ambil koridornya.
    const rHalte = await client.query(
      `SELECT h.id_halte, h.nama_halte, k.id_koridor, k.nama_koridor
         FROM halte h JOIN koridor k ON k.id_koridor = h.id_koridor
        WHERE h.id_halte = $1`,
      [idHalte]
    );
    const halteTujuan = rHalte.rows[0];
    if (!halteTujuan) throw new ApiError(400, 'Halte tidak terdaftar.');

    // Kunci baris kartu agar pemotongan saldo aman dari transaksi bersamaan.
    const rKartu = await client.query(
      'SELECT id_kartu, COALESCE(saldo, 0)::numeric AS saldo FROM kartu WHERE id_kartu = $1 FOR UPDATE',
      [idKartu]
    );
    const kartu = rKartu.rows[0];
    if (!kartu) throw new ApiError(400, 'Kartu tidak terdaftar.');

    let saldoAkhir = Number(kartu.saldo);
    let tarif = 0;

    // Wajib selang-seling: MASUK -> KELUAR -> MASUK -> KELUAR.
    const rAkhir = await client.query(
      `SELECT t.jenis_tap, h.id_koridor, h.nama_halte, k.nama_koridor
         FROM tap t
         JOIN halte h ON h.id_halte = t.id_halte
         JOIN koridor k ON k.id_koridor = h.id_koridor
        WHERE t.id_kartu = $1
        ORDER BY t.waktu_tap DESC, t.id_tap DESC
        LIMIT 1`,
      [idKartu]
    );
    const tapAkhir = rAkhir.rows[0];

    if (jenis === 'MASUK' && tapAkhir?.jenis_tap === 'MASUK') {
      throw new ApiError(
        400,
        `Kartu masih berstatus MASUK di ${tapAkhir.nama_halte} (${tapAkhir.nama_koridor}). Lakukan tap KELUAR terlebih dahulu.`
      );
    }

    if (jenis === 'KELUAR') {
      if (!tapAkhir) {
        throw new ApiError(400, 'Kartu belum tercatat MASUK. Lakukan tap MASUK terlebih dahulu.');
      }
      if (tapAkhir.jenis_tap === 'KELUAR') {
        throw new ApiError(400, 'Kartu sudah tercatat KELUAR. Lakukan tap MASUK terlebih dahulu.');
      }
      if (tapAkhir.id_koridor !== halteTujuan.id_koridor) {
        throw new ApiError(
          400,
          `Koridor tidak sesuai. Kartu masuk di ${tapAkhir.nama_koridor}, jadi harus keluar di halte ${tapAkhir.nama_koridor}.`
        );
      }

      if (saldoAkhir < TARIF_KORIDOR) {
        throw new ApiError(
          400,
          `Saldo tidak mencukupi (tersedia Rp ${saldoAkhir.toLocaleString('id-ID')}, tarif keluar Rp ${TARIF_KORIDOR.toLocaleString('id-ID')}).`
        );
      }

      tarif = TARIF_KORIDOR;
      const rUpdate = await client.query(
        'UPDATE kartu SET saldo = COALESCE(saldo, 0) - $1 WHERE id_kartu = $2 RETURNING saldo',
        [tarif, idKartu]
      );
      saldoAkhir = Number(rUpdate.rows[0].saldo);
    }

    const rTap = await client.query(
      `INSERT INTO tap (id_halte, id_kartu, jenis_tap)
       VALUES ($1, $2, $3)
       RETURNING id_tap, id_halte, id_kartu, to_char(waktu_tap, 'YYYY-MM-DD HH24:MI:SS') AS waktu_tap, jenis_tap`,
      [idHalte, idKartu, jenis]
    );
    const t = rTap.rows[0];
    return {
      ...t,
      nama_halte: halteTujuan.nama_halte,
      id_koridor: halteTujuan.id_koridor,
      nama_koridor: halteTujuan.nama_koridor,
      saldo: saldoAkhir,
      tarif
    };
  });

  res.status(201).json({ tap: hasil.data, sumber: hasil.sumber });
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
