'use strict';

/*
 * Sesi login berbasis cookie yang ditandatangani (HMAC-SHA256).
 * Isi cookie: id_user, email, role, waktu dibuat, waktu kedaluwarsa.
 * Cookie bersifat HttpOnly sehingga tidak bisa dibaca JavaScript di browser.
 */
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const config = require('../config');

const NAMA_COOKIE = 'ambusync_sesi';

// Sesi yang dibuat sebelum waktu ini dianggap tidak berlaku (setelah role diubah,
// akun dihapus, atau password diganti). Disimpan di memori server.
const dicabutSejak = new Map();

function tandaTangan(data) {
  return crypto.createHmac('sha256', config.sessionSecret).update(data).digest('base64url');
}

function buatToken(user) {
  const sekarang = Date.now();
  const payload = {
    id: user.id_user.trim(),
    email: user.email,
    role: user.role.trim(),
    iat: sekarang,
    exp: sekarang + config.sessionJam * 3600 * 1000
  };
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${data}.${tandaTangan(data)}`;
}

function bacaToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [data, tanda] = token.split('.');
  const harapan = tandaTangan(data);
  const a = Buffer.from(tanda || '');
  const b = Buffer.from(harapan);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let payload;
  try {
    payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!payload || !payload.exp || payload.exp < Date.now()) return null;
  const cabut = dicabutSejak.get(payload.id);
  if (cabut && payload.iat <= cabut) return null;
  return { id: payload.id, email: payload.email, role: payload.role };
}

function cabutSesi(idUser) {
  dicabutSejak.set(String(idUser).trim(), Date.now());
}

function ambilCookie(req, nama) {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const bagian of header.split(';')) {
    const i = bagian.indexOf('=');
    if (i < 0) continue;
    if (bagian.slice(0, i).trim() === nama) return decodeURIComponent(bagian.slice(i + 1).trim());
  }
  return null;
}

function pasangCookie(res, token) {
  res.cookie(NAMA_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: config.sessionJam * 3600 * 1000
  });
}

function hapusCookie(res) {
  res.clearCookie(NAMA_COOKIE, { path: '/' });
}

function penggunaDariRequest(req) {
  return bacaToken(ambilCookie(req, NAMA_COOKIE));
}

/* Password disimpan sebagai hash bcrypt (sama dengan crypt(..., gen_salt('bf')) di SQL). */
function hashPassword(password) {
  return bcrypt.hashSync(String(password), 10);
}

function cocokPassword(password, hash) {
  if (!hash) return Promise.resolve(false);
  return bcrypt.compare(String(password), String(hash).trim());
}

module.exports = {
  buatToken,
  pasangCookie,
  hapusCookie,
  penggunaDariRequest,
  cabutSesi,
  hashPassword,
  cocokPassword
};
