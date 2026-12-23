'use strict';

/*
 * Manajemen data master untuk admin: koridor, halte, kartu, users.
 * Tulis -> node primary. Daftar dibaca dari node tulis (agar perubahan langsung
 * terlihat), dan otomatis dari replica bila primary mati (hanya bisa dilihat).
 */
const express = require('express');
const db = require('../db/nodes');
const { ApiError } = require('../db/errors');
const { wajibRole } = require('../auth/guard');
const sesi = require('../auth/session');
const v = require('../utils/validasi');

const router = express.Router();
router.use(wajibRole('admin'));

function pastikanAda(rowCount, label) {
  if (!rowCount) throw new ApiError(404, `${label} tidak ditemukan.`);
}

function pesanRelasi(err, pesan) {
  if (err.kode === 'RELASI') throw new ApiError(409, pesan);
  throw err;
}

/* ===================== KORIDOR ===================== */
router.get('/koridor', v.aman(async (_req, res) => {
  const { rows, sumber } = await db.bacaUtama(
    `SELECT k.id_koridor, k.nama_koridor, count(h.id_halte)::int AS jumlah_halte
       FROM koridor k LEFT JOIN halte h ON h.id_koridor = k.id_koridor
      GROUP BY k.id_koridor, k.nama_koridor
      ORDER BY k.id_koridor`
  );
  res.json({ data: rows, sumber });
}));

router.post('/koridor', v.aman(async (req, res) => {
  const nama = v.teks(req.body?.nama_koridor, 'Nama koridor', { maks: 50 });
  const { rows } = await db.tulis('INSERT INTO koridor (nama_koridor) VALUES ($1) RETURNING *', [nama]);
  res.status(201).json({ data: rows[0] });
}));

router.put('/koridor/:id', v.aman(async (req, res) => {
  const id = v.kode(req.params.id, 'koridor', 'ID koridor');
  const nama = v.teks(req.body?.nama_koridor, 'Nama koridor', { maks: 50 });
  const r = await db.tulis('UPDATE koridor SET nama_koridor = $1 WHERE id_koridor = $2 RETURNING *', [nama, id]);
  pastikanAda(r.rowCount, 'Koridor');
  res.json({ data: r.rows[0] });
}));

router.delete('/koridor/:id', v.aman(async (req, res) => {
  const id = v.kode(req.params.id, 'koridor', 'ID koridor');
  try {
    const r = await db.tulis('DELETE FROM koridor WHERE id_koridor = $1', [id]);
    pastikanAda(r.rowCount, 'Koridor');
  } catch (err) {
    pesanRelasi(err, 'Koridor masih memiliki halte. Hapus atau pindahkan halte terlebih dahulu.');
  }
  res.json({ ok: true });
}));

/* ===================== HALTE ===================== */
router.get('/halte', v.aman(async (req, res) => {
  const koridor = v.kodeOpsional(req.query.koridor, 'koridor', 'Koridor');
  const { rows, sumber } = await db.bacaUtama(
    `SELECT h.id_halte, h.nama_halte, h.id_koridor, k.nama_koridor
       FROM halte h JOIN koridor k ON k.id_koridor = h.id_koridor
      WHERE ($1::text IS NULL OR h.id_koridor = $1)
      ORDER BY h.id_koridor, h.id_halte`,
    [koridor]
  );
  res.json({ data: rows, sumber });
}));

router.post('/halte', v.aman(async (req, res) => {
  const nama = v.teks(req.body?.nama_halte, 'Nama halte', { maks: 100 });
  const koridor = v.kode(req.body?.id_koridor, 'koridor', 'Koridor');
  try {
    const { rows } = await db.tulis('INSERT INTO halte (id_koridor, nama_halte) VALUES ($1, $2) RETURNING *', [koridor, nama]);
    res.status(201).json({ data: rows[0] });
  } catch (err) {
    pesanRelasi(err, 'Koridor yang dipilih tidak ada.');
  }
}));

// Tambah banyak halte sekaligus dalam satu koridor (atomik via transaksi).
router.post('/halte/bulk', v.aman(async (req, res) => {
  const koridor = v.kode(req.body?.id_koridor, 'koridor', 'Koridor');
  const daftarRaw = Array.isArray(req.body?.nama_halte) ? req.body.nama_halte : [];
  const daftar = daftarRaw.map(x => String(x ?? '').trim()).filter(Boolean);

  if (!daftar.length) throw new ApiError(400, 'Masukkan minimal satu nama halte.');
  if (daftar.length > 50) throw new ApiError(400, 'Maksimal 50 halte sekaligus dalam satu kali tambah.');

  const namaValid = daftar.map((n, i) => v.teks(n, `Nama halte baris ${i + 1}`, { maks: 100 }));

  const hasil = await db.transaksi(async client => {
    const cek = await client.query('SELECT id_koridor, nama_koridor FROM koridor WHERE id_koridor = $1', [koridor]);
    if (!cek.rows[0]) throw new ApiError(404, 'Koridor yang dipilih tidak ada.');
    const r = await client.query(
      'INSERT INTO halte (id_koridor, nama_halte) SELECT $1, unnest($2::text[]) RETURNING *',
      [koridor, namaValid]
    );
    return { rows: r.rows, koridor: cek.rows[0] };
  });

  res.status(201).json({
    data: hasil.data.rows,
    jumlah: hasil.data.rows.length,
    koridor: hasil.data.koridor,
    sumber: hasil.sumber
  });
}));

router.put('/halte/:id', v.aman(async (req, res) => {
  const id = v.kode(req.params.id, 'halte', 'ID halte');
  const nama = v.teks(req.body?.nama_halte, 'Nama halte', { maks: 100 });
  const koridor = v.kode(req.body?.id_koridor, 'koridor', 'Koridor');
  try {
    const r = await db.tulis('UPDATE halte SET nama_halte = $1, id_koridor = $2 WHERE id_halte = $3 RETURNING *', [nama, koridor, id]);
    pastikanAda(r.rowCount, 'Halte');
    res.json({ data: r.rows[0] });
  } catch (err) {
    pesanRelasi(err, 'Koridor yang dipilih tidak ada.');
  }
}));

router.delete('/halte/:id', v.aman(async (req, res) => {
  const id = v.kode(req.params.id, 'halte', 'ID halte');
  try {
    const r = await db.tulis('DELETE FROM halte WHERE id_halte = $1', [id]);
    pastikanAda(r.rowCount, 'Halte');
  } catch (err) {
    pesanRelasi(err, 'Halte sudah memiliki riwayat tap sehingga tidak dapat dihapus.');
  }
  res.json({ ok: true });
}));

/* ===================== KARTU ===================== */
const UKURAN_HALAMAN_KARTU = 15;

router.get('/kartu', v.aman(async (req, res) => {
  const q = String(req.query.q ?? '').trim().toUpperCase();
  const hal = v.halaman(req.query.hal);
  const pola = q ? `%${q.replace(/[%_\\]/g, '')}%` : null;
  const { rows, sumber } = await db.bacaUtama(
    `SELECT c.id_kartu, c.saldo, count(*) OVER()::int AS total,
            (SELECT count(*) FROM tap t WHERE t.id_kartu = c.id_kartu)::int AS jumlah_tap
       FROM kartu c
      WHERE ($1::text IS NULL OR c.id_kartu LIKE $1)
      ORDER BY c.id_kartu
      LIMIT $2 OFFSET $3`,
    [pola, UKURAN_HALAMAN_KARTU, (hal - 1) * UKURAN_HALAMAN_KARTU]
  );
  const total = rows[0]?.total ?? 0;
  res.json({
    data: rows.map(({ total: _t, ...r }) => r),
    total,
    halaman: hal,
    ukuran: UKURAN_HALAMAN_KARTU,
    sumber
  });
}));

router.post('/kartu', v.aman(async (req, res) => {
  const s = v.saldo(req.body?.saldo);
  const { rows } = await db.tulis('INSERT INTO kartu (saldo) VALUES ($1) RETURNING *', [s]);
  res.status(201).json({ data: rows[0] });
}));

router.put('/kartu/:id', v.aman(async (req, res) => {
  const id = v.kode(req.params.id, 'kartu', 'ID kartu');
  const s = v.saldo(req.body?.saldo);
  const r = await db.tulis('UPDATE kartu SET saldo = $1 WHERE id_kartu = $2 RETURNING *', [s, id]);
  pastikanAda(r.rowCount, 'Kartu');
  res.json({ data: r.rows[0] });
}));

router.delete('/kartu/:id', v.aman(async (req, res) => {
  const id = v.kode(req.params.id, 'kartu', 'ID kartu');
  try {
    const r = await db.tulis('DELETE FROM kartu WHERE id_kartu = $1', [id]);
    pastikanAda(r.rowCount, 'Kartu');
  } catch (err) {
    pesanRelasi(err, 'Kartu sudah memiliki riwayat tap sehingga tidak dapat dihapus.');
  }
  res.json({ ok: true });
}));

/* ===================== USERS ===================== */
router.get('/users', v.aman(async (_req, res) => {
  const { rows, sumber } = await db.bacaUtama('SELECT id_user, email, role FROM users ORDER BY id_user');
  res.json({ data: rows.map(r => ({ ...r, id_user: r.id_user.trim(), role: r.role.trim() })), sumber });
}));

async function jumlahAdminSelain(idUser) {
  const { rows } = await db.tulis("SELECT count(*)::int AS n FROM users WHERE role = 'admin' AND id_user <> $1", [idUser]);
  return rows[0].n;
}

router.post('/users', v.aman(async (req, res) => {
  const email = v.email(req.body?.email);
  const role = v.role(req.body?.role);
  const pw = v.password(req.body?.password);
  try {
    const { rows } = await db.tulis(
      'INSERT INTO users (email, password, role) VALUES ($1, $2, $3) RETURNING id_user, email, role',
      [email, sesi.hashPassword(pw), role]
    );
    res.status(201).json({ data: rows[0] });
  } catch (err) {
    if (err.kode === 'DUPLIKAT') throw new ApiError(409, 'Email sudah dipakai akun lain.');
    throw err;
  }
}));

router.put('/users/:id', v.aman(async (req, res) => {
  const id = v.kode(req.params.id, 'user', 'ID user');
  const email = v.email(req.body?.email);
  const role = v.role(req.body?.role);
  const pwBaru = req.body?.password ? v.password(req.body.password, 'Password baru') : null;

  if (id === req.user.id && role !== req.user.role) {
    throw new ApiError(400, 'Anda tidak dapat mengubah role akun yang sedang dipakai.');
  }
  if (role !== 'admin' && (await jumlahAdminSelain(id)) === 0) {
    throw new ApiError(400, 'Harus ada minimal satu akun admin.');
  }
  try {
    const r = pwBaru
      ? await db.tulis('UPDATE users SET email = $1, role = $2, password = $3 WHERE id_user = $4 RETURNING id_user, email, role', [email, role, sesi.hashPassword(pwBaru), id])
      : await db.tulis('UPDATE users SET email = $1, role = $2 WHERE id_user = $3 RETURNING id_user, email, role', [email, role, id]);
    pastikanAda(r.rowCount, 'User');
    // Sesi lama akun yang diubah tidak berlaku lagi (kecuali admin mengubah dirinya sendiri).
    if (id !== req.user.id) sesi.cabutSesi(id);
    res.json({ data: r.rows[0] });
  } catch (err) {
    if (err.kode === 'DUPLIKAT') throw new ApiError(409, 'Email sudah dipakai akun lain.');
    throw err;
  }
}));

router.delete('/users/:id', v.aman(async (req, res) => {
  const id = v.kode(req.params.id, 'user', 'ID user');
  if (id === req.user.id) throw new ApiError(400, 'Anda tidak dapat menghapus akun yang sedang dipakai.');
  const r = await db.tulis('DELETE FROM users WHERE id_user = $1', [id]);
  pastikanAda(r.rowCount, 'User');
  sesi.cabutSesi(id);
  res.json({ ok: true });
}));

module.exports = router;
