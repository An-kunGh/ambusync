'use strict';

const { ApiError } = require('../db/errors');

/* Express 4 tidak menangkap error dari fungsi async, jadi dibungkus di sini. */
const aman = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const POLA = {
  koridor: /^KR\d{4}$/,
  halte: /^HL\d{4}$/,
  kartu: /^KT\d{4}$/,
  user: /^U\d{4}$/,
  tap: /^TP\d{6}$/,
  tanggal: /^\d{4}-\d{2}-\d{2}$/,
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/
};

function teks(nilai, label, { wajib = true, maks = 100 } = {}) {
  const t = String(nilai ?? '').trim();
  if (wajib && !t) throw new ApiError(400, `${label} wajib diisi.`);
  if (t.length > maks) throw new ApiError(400, `${label} maksimal ${maks} karakter.`);
  return t;
}

function kode(nilai, jenis, label) {
  const t = String(nilai ?? '').trim().toUpperCase();
  if (!POLA[jenis].test(t)) throw new ApiError(400, `${label} tidak valid.`);
  return t;
}

function kodeOpsional(nilai, jenis, label) {
  return nilai ? kode(nilai, jenis, label) : null;
}

function tanggal(nilai, label) {
  const t = String(nilai ?? '').trim();
  if (!POLA.tanggal.test(t) || Number.isNaN(Date.parse(t + 'T00:00:00Z'))) {
    throw new ApiError(400, `${label} tidak valid.`);
  }
  return t;
}

function jenisTap(nilai) {
  const t = String(nilai ?? '').trim().toUpperCase();
  if (t !== 'MASUK' && t !== 'KELUAR') throw new ApiError(400, 'Jenis tap harus MASUK atau KELUAR.');
  return t;
}

function saldo(nilai) {
  if (nilai === '' || nilai === null || nilai === undefined) return 0;
  const n = Number(nilai);
  if (!Number.isFinite(n) || n < 0 || n > 9999999999.99) {
    throw new ApiError(400, 'Saldo harus angka 0 sampai 9.999.999.999,99.');
  }
  return Math.round(n * 100) / 100;
}

function email(nilai) {
  const t = teks(nilai, 'Email', { maks: 100 }).toLowerCase();
  if (!POLA.email.test(t)) throw new ApiError(400, 'Format email tidak valid.');
  return t;
}

function password(nilai, label = 'Password') {
  const t = String(nilai ?? '');
  if (t.length < 8) throw new ApiError(400, `${label} minimal 8 karakter.`);
  if (t.length > 72) throw new ApiError(400, `${label} maksimal 72 karakter.`);
  return t;
}

function role(nilai) {
  const t = String(nilai ?? '').trim().toLowerCase();
  if (t !== 'admin' && t !== 'operator') throw new ApiError(400, 'Role harus operator atau admin.');
  return t;
}

function halaman(nilai) {
  const n = Number.parseInt(nilai, 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

module.exports = { aman, POLA, teks, kode, kodeOpsional, tanggal, jenisTap, saldo, email, password, role, halaman };
