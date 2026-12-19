'use strict';

/* Membaca konfigurasi dari file .env di folder ambusync/. */
const path = require('path');
const crypto = require('crypto');

const ROOT_DIR = path.join(__dirname, '..');
require('dotenv').config({ path: path.join(ROOT_DIR, '.env') });

const env = process.env;

function angka(nilai, cadangan) {
  const n = Number(nilai);
  return Number.isFinite(n) && n > 0 ? n : cadangan;
}

let sessionSecret = env.SESSION_SECRET;
if (!sessionSecret || sessionSecret.length < 16) {
  sessionSecret = crypto.randomBytes(32).toString('hex');
  console.warn('[config] SESSION_SECRET belum diisi di .env. Memakai kunci acak; semua sesi login hilang saat server dimulai ulang.');
}

const NODES = {
  node1: {
    id: 'node1',
    label: 'Node 1',
    container: 'pg-primary',
    host: env.NODE1_HOST || 'localhost',
    port: angka(env.NODE1_PORT, 5433)
  },
  node2: {
    id: 'node2',
    label: 'Node 2',
    container: 'pg-replica',
    host: env.NODE2_HOST || 'localhost',
    port: angka(env.NODE2_PORT, 5434)
  }
};

function nodeValid(id, cadangan) {
  return Object.prototype.hasOwnProperty.call(NODES, id) ? id : cadangan;
}

module.exports = {
  ROOT_DIR,
  PUBLIC_DIR: path.join(ROOT_DIR, 'public'),
  DATA_DIR: path.join(ROOT_DIR, 'data'),
  port: angka(env.PORT, 3000),
  sessionSecret,
  sessionJam: 8,
  db: {
    name: env.DB_NAME || 'brt',
    user: env.DB_USER || 'ambusync_app',
    password: env.DB_PASSWORD || 'ambusync123'
  },
  NODES,
  // Node tujuan tulis (primary) dan baca laporan (replica) saat aplikasi pertama kali jalan.
  koneksiAwal: {
    tulis: nodeValid(env.WRITE_NODE, 'node1'),
    baca: nodeValid(env.READ_NODE, 'node2')
  }
};
