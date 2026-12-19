'use strict';

/*
 * Dashboard, riwayat tap, ekspor CSV, dan laporan penumpang.
 * Semua query di file ini dibaca dari node BACA (replica), sesuai skenario:
 * laporan yang berat tidak membebani primary yang mencatat tap.
 */
const express = require('express');
const db = require('../db/nodes');
const { ApiError } = require('../db/errors');
const { wajibRole } = require('../auth/guard');
const v = require('../utils/validasi');

const router = express.Router();
router.use(wajibRole('admin'));

/* ===================== DASHBOARD ===================== */
router.get('/dashboard', v.aman(async (req, res) => {
  const hari = req.query.hari === '14' ? 14 : 7;

  const ringkasan = await db.baca(
    `SELECT (SELECT count(*) FROM tap) AS total_tap,
            (SELECT count(*) FROM tap WHERE waktu_tap >= current_date) AS tap_hari_ini,
            (SELECT count(*) FROM tap WHERE jenis_tap = 'MASUK')  AS masuk,
            (SELECT count(*) FROM tap WHERE jenis_tap = 'KELUAR') AS keluar,
            (SELECT count(*) FROM kartu)   AS kartu,
            (SELECT count(*) FROM halte)   AS halte,
            (SELECT count(*) FROM koridor) AS koridor`
  );
  const harian = await db.baca(
    `SELECT to_char(d, 'YYYY-MM-DD') AS tanggal, count(t.id_tap)::int AS jumlah
       FROM generate_series((current_date - ($1::int - 1))::timestamp, current_date::timestamp, interval '1 day') AS d
       LEFT JOIN tap t ON t.waktu_tap >= d AND t.waktu_tap < d + interval '1 day'
      GROUP BY d ORDER BY d`,
    [hari]
  );
  const perKoridor = await db.baca(
    `SELECT k.id_koridor, k.nama_koridor, count(t.id_tap)::int AS jumlah
       FROM koridor k
       LEFT JOIN halte h ON h.id_koridor = k.id_koridor
       LEFT JOIN tap t   ON t.id_halte = h.id_halte
      GROUP BY k.id_koridor, k.nama_koridor
      ORDER BY jumlah DESC, k.id_koridor`
  );
  const terbaru = await db.baca(
    `SELECT t.id_tap, t.id_kartu, t.jenis_tap, to_char(t.waktu_tap, 'YYYY-MM-DD HH24:MI:SS') AS waktu_tap,
            h.nama_halte, k.nama_koridor
       FROM tap t JOIN halte h ON h.id_halte = t.id_halte JOIN koridor k ON k.id_koridor = h.id_koridor
      ORDER BY t.id_tap DESC LIMIT 5`
  );
  res.json({
    ringkasan: ringkasan.rows[0],
    harian: harian.rows,
    perKoridor: perKoridor.rows,
    terbaru: terbaru.rows,
    sumber: ringkasan.sumber
  });
}));

/* ===================== RIWAYAT TAP ===================== */
function filterTap(query) {
  const kondisi = [];
  const params = [];
  const tambah = (nilai, sql) => {
    params.push(nilai);
    kondisi.push(sql.replaceAll('$?', `$${params.length}`));
  };
  const kartu = String(query.kartu ?? '').trim().toUpperCase().replace(/[%_\\]/g, '');
  if (kartu) tambah(`%${kartu}%`, 't.id_kartu LIKE $?');
  if (query.tanggal) tambah(v.tanggal(query.tanggal, 'Tanggal'), 't.waktu_tap >= $?::date AND t.waktu_tap < $?::date + 1');
  if (query.koridor) tambah(v.kode(query.koridor, 'koridor', 'Koridor'), 'h.id_koridor = $?');
  if (query.halte) tambah(v.kode(query.halte, 'halte', 'Halte'), 't.id_halte = $?');
  if (query.jenis) tambah(v.jenisTap(query.jenis), 't.jenis_tap = $?');
  return { where: kondisi.length ? 'WHERE ' + kondisi.join(' AND ') : '', params };
}

const UKURAN_HALAMAN_TAP = 15;

router.get('/tap', v.aman(async (req, res) => {
  const { where, params } = filterTap(req.query);
  const hal = v.halaman(req.query.hal);
  const dari = 'FROM tap t JOIN halte h ON h.id_halte = t.id_halte JOIN koridor k ON k.id_koridor = h.id_koridor';
  const total = await db.baca(`SELECT count(*)::int AS n ${dari} ${where}`, params);
  const data = await db.baca(
    `SELECT t.id_tap, t.id_kartu, t.jenis_tap, to_char(t.waktu_tap, 'YYYY-MM-DD HH24:MI:SS') AS waktu_tap,
            t.id_halte, h.nama_halte, k.id_koridor, k.nama_koridor
       ${dari} ${where}
      ORDER BY t.waktu_tap DESC, t.id_tap DESC
      LIMIT ${UKURAN_HALAMAN_TAP} OFFSET ${(hal - 1) * UKURAN_HALAMAN_TAP}`,
    params
  );
  res.json({ data: data.rows, total: total.rows[0].n, halaman: hal, ukuran: UKURAN_HALAMAN_TAP, sumber: data.sumber });
}));

function selCsv(nilai) {
  let s = String(nilai ?? '');
  // Mencegah formula Excel tereksekusi saat CSV dibuka.
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

router.get('/tap/ekspor.csv', v.aman(async (req, res) => {
  const { where, params } = filterTap(req.query);
  const { rows } = await db.baca(
    `SELECT t.id_tap, t.id_kartu, h.nama_halte, k.nama_koridor,
            to_char(t.waktu_tap, 'YYYY-MM-DD HH24:MI:SS') AS waktu_tap, t.jenis_tap
       FROM tap t JOIN halte h ON h.id_halte = t.id_halte JOIN koridor k ON k.id_koridor = h.id_koridor
       ${where}
      ORDER BY t.waktu_tap DESC, t.id_tap DESC
      LIMIT 100000`,
    params
  );
  const baris = [['ID Tap', 'ID Kartu', 'Halte', 'Koridor', 'Waktu Tap', 'Jenis Tap']]
    .concat(rows.map(r => [r.id_tap, r.id_kartu, r.nama_halte, r.nama_koridor, r.waktu_tap, r.jenis_tap]));
  const csv = '\ufeff' + baris.map(b => b.map(selCsv).join(',')).join('\r\n');
  const nama = `ambusync-riwayat-tap-${new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' })}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${nama}"`);
  res.send(csv);
}));

/* ===================== LAPORAN PENUMPANG ===================== */
router.get('/laporan', v.aman(async (req, res) => {
  const hariIni = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
  const sampai = req.query.sampai ? v.tanggal(req.query.sampai, 'Tanggal akhir') : hariIni;
  const dari = req.query.dari
    ? v.tanggal(req.query.dari, 'Tanggal awal')
    : new Date(Date.parse(sampai + 'T00:00:00Z') - 13 * 86400000).toISOString().slice(0, 10);
  const selisihHari = (Date.parse(sampai) - Date.parse(dari)) / 86400000;
  if (selisihHari < 0) throw new ApiError(400, 'Tanggal awal harus sebelum tanggal akhir.');
  if (selisihHari > 365) throw new ApiError(400, 'Periode laporan maksimal 366 hari.');
  const koridor = v.kodeOpsional(req.query.koridor, 'koridor', 'Koridor');

  const params = [dari, sampai, koridor];
  const basis = `
    WITH t AS (
      SELECT t.id_tap, t.id_kartu, t.jenis_tap, t.waktu_tap, t.id_halte, h.nama_halte, h.id_koridor
        FROM tap t JOIN halte h ON h.id_halte = t.id_halte
       WHERE t.waktu_tap >= $1::date AND t.waktu_tap < $2::date + 1
         AND ($3::text IS NULL OR h.id_koridor = $3)
    )`;

  const ringkasan = await db.baca(
    `${basis}
     SELECT count(*)::int AS total,
            count(*) FILTER (WHERE jenis_tap = 'MASUK')::int  AS masuk,
            count(*) FILTER (WHERE jenis_tap = 'KELUAR')::int AS keluar,
            count(DISTINCT id_kartu)::int AS kartu_unik
       FROM t`,
    params
  );
  const harian = await db.baca(
    `${basis}
     SELECT to_char(d, 'YYYY-MM-DD') AS tanggal, count(t.id_tap)::int AS jumlah
       FROM generate_series($1::date::timestamp, $2::date::timestamp, interval '1 day') AS d
       LEFT JOIN t ON t.waktu_tap >= d AND t.waktu_tap < d + interval '1 day'
      GROUP BY d ORDER BY d`,
    params
  );
  const perKoridor = await db.baca(
    `${basis}
     SELECT k.id_koridor AS id, k.nama_koridor AS nama,
            count(t.id_tap)::int AS jumlah,
            count(t.id_tap) FILTER (WHERE t.jenis_tap = 'MASUK')::int  AS masuk,
            count(t.id_tap) FILTER (WHERE t.jenis_tap = 'KELUAR')::int AS keluar
       FROM koridor k LEFT JOIN t ON t.id_koridor = k.id_koridor
      WHERE $3::text IS NULL OR k.id_koridor = $3
      GROUP BY k.id_koridor, k.nama_koridor
      ORDER BY jumlah DESC, k.id_koridor`,
    params
  );
  const perHalte = await db.baca(
    `${basis}
     SELECT h.id_halte AS id, h.nama_halte AS nama,
            count(t.id_tap)::int AS jumlah,
            count(t.id_tap) FILTER (WHERE t.jenis_tap = 'MASUK')::int  AS masuk,
            count(t.id_tap) FILTER (WHERE t.jenis_tap = 'KELUAR')::int AS keluar
       FROM halte h LEFT JOIN t ON t.id_halte = h.id_halte
      WHERE $3::text IS NULL OR h.id_koridor = $3
      GROUP BY h.id_halte, h.nama_halte
      ORDER BY jumlah DESC, h.id_halte`,
    params
  );
  const perJam = await db.baca(
    `${basis}
     SELECT j AS jam, count(t.id_tap)::int AS jumlah
       FROM generate_series(0, 23) AS j
       LEFT JOIN t ON extract(hour FROM t.waktu_tap) = j
      GROUP BY j ORDER BY j`,
    params
  );

  res.json({
    periode: { dari, sampai, koridor },
    ringkasan: ringkasan.rows[0],
    harian: harian.rows,
    perKoridor: perKoridor.rows,
    perHalte: perHalte.rows,
    perJam: perJam.rows,
    sumber: ringkasan.sumber
  });
}));

module.exports = router;
