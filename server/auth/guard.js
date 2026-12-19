'use strict';

/*
 * Pembatasan akses di sisi server.
 * Menyembunyikan menu di browser saja tidak cukup: setiap halaman dan API
 * diperiksa di sini sebelum dikirim.
 */
const path = require('path');
const config = require('../config');
const { penggunaDariRequest } = require('./session');

const BERANDA = {
  admin: '/admin/dashboard/',
  operator: '/operator/tap-kartu/'
};

function berandaUntuk(role) {
  return BERANDA[role] || '/auth/login/';
}

/* Mengisi req.user jika cookie sesi valid. */
function pasangPengguna(req, _res, next) {
  req.user = penggunaDariRequest(req);
  next();
}

/* Untuk API: 401 jika belum login, 403 jika role tidak sesuai. */
function wajibRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Sesi berakhir. Silakan masuk kembali.' });
    if (roles.length && !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Akses ditolak untuk role Anda.' });
    }
    next();
  };
}

/* Untuk halaman HTML dan aset di /admin dan /operator. */
function jagaHalaman(role) {
  return (req, res, next) => {
    if (!req.user) {
      if (req.accepts('html') && !/\.(css|js)$/.test(req.path)) {
        return res.redirect(`/auth/login/?next=${encodeURIComponent(req.originalUrl)}`);
      }
      return res.status(401).end();
    }
    if (req.user.role !== role) {
      res.status(403);
      if (/\.(css|js)$/.test(req.path)) return res.end();
      return res.sendFile(path.join(config.PUBLIC_DIR, 'auth', 'akses-ditolak', 'index.html'));
    }
    next();
  };
}

module.exports = { pasangPengguna, wajibRole, jagaHalaman, berandaUntuk };
