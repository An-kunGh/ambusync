'use strict';

/* Login, logout, data pengguna yang sedang login, dan ubah password. */
const express = require('express');
const db = require('../db/nodes');
const { ApiError } = require('../db/errors');
const sesi = require('../auth/session');
const { wajibRole, berandaUntuk } = require('../auth/guard');
const v = require('../utils/validasi');

const router = express.Router();

function publik(user) {
  return { id: user.id_user.trim(), email: user.email, role: user.role.trim() };
}

// Login dibaca dari node tulis; jika primary mati, dari replica.
// Karena tabel users ikut direplikasi, login tetap bisa dilakukan saat failover.
router.post('/login', v.aman(async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  if (!email || !password) throw new ApiError(400, 'Email dan password wajib diisi.');

  const { rows } = await db.bacaUtama(
    'SELECT id_user, email, password, role FROM users WHERE lower(email) = $1',
    [email]
  );
  const user = rows[0];
  const cocok = user ? await sesi.cocokPassword(password, user.password) : false;
  if (!cocok) throw new ApiError(401, 'Email atau password salah.');

  sesi.pasangCookie(res, sesi.buatToken(user));
  const data = publik(user);
  res.json({ user: data, redirectTo: berandaUntuk(data.role) });
}));

router.post('/logout', (_req, res) => {
  sesi.hapusCookie(res);
  res.json({ ok: true });
});

// Untuk halaman login: selalu 200, berisi user atau null.
router.get('/sesi', (req, res) => {
  res.json({ user: req.user || null, beranda: req.user ? berandaUntuk(req.user.role) : null });
});

router.get('/me', wajibRole(), (req, res) => {
  res.json({ user: req.user, beranda: berandaUntuk(req.user.role) });
});

router.post('/ubah-password', wajibRole(), v.aman(async (req, res) => {
  const lama = String(req.body?.passwordLama ?? '');
  const baru = v.password(req.body?.passwordBaru, 'Password baru');
  if (baru !== String(req.body?.konfirmasi ?? '')) throw new ApiError(400, 'Konfirmasi password tidak sama.');

  const { rows } = await db.tulis('SELECT id_user, email, password, role FROM users WHERE id_user = $1', [req.user.id]);
  const user = rows[0];
  if (!user) throw new ApiError(404, 'Akun tidak ditemukan.');
  if (!(await sesi.cocokPassword(lama, user.password))) throw new ApiError(400, 'Password saat ini salah.');

  await db.tulis('UPDATE users SET password = $1 WHERE id_user = $2', [sesi.hashPassword(baru), req.user.id]);
  // Sesi lain milik akun ini dicabut; sesi saat ini diganti yang baru.
  sesi.cabutSesi(req.user.id);
  await new Promise(r => setTimeout(r, 5));
  sesi.pasangCookie(res, sesi.buatToken(user));
  res.json({ ok: true, message: 'Password berhasil diperbarui.' });
}));

module.exports = router;
