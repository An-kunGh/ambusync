'use strict';

/*
 * Koneksi ke dua node PostgreSQL.
 *
 *   tulis(sql)      -> hanya ke node tulis (primary). Dipakai untuk INSERT/UPDATE/DELETE.
 *   baca(sql)       -> hanya ke node baca (replica). Dipakai untuk laporan, riwayat, dashboard.
 *                      Jika replica mati, laporan TIDAK dialihkan ke primary.
 *   bacaUtama(sql)  -> ke node tulis, dan jika mati ke node baca. Dipakai untuk login dan
 *                      daftar master data, supaya data yang baru disimpan langsung terlihat.
 *
 * Node mana yang menjadi "tulis" dan "baca" bisa diubah saat failover (halaman Failover).
 * Pilihan itu disimpan di data/koneksi.json agar tetap berlaku setelah server dimulai ulang.
 */
const fs = require('fs');
const path = require('path');
const { Pool, types } = require('pg');
const config = require('../config');
const { ApiError, errorKoneksi, terjemahkanErrorPg } = require('./errors');

// timestamp (tanpa zona waktu) dikembalikan apa adanya sebagai teks "YYYY-MM-DD HH:MM:SS".
types.setTypeParser(1114, v => v);
// numeric dan bigint (count) dikembalikan sebagai angka JavaScript.
types.setTypeParser(1700, v => (v === null ? null : Number(v)));
types.setTypeParser(20, v => (v === null ? null : Number(v)));

const pools = {};
for (const node of Object.values(config.NODES)) {
  const pool = new Pool({
    host: node.host,
    port: node.port,
    database: config.db.name,
    user: config.db.user,
    password: config.db.password,
    max: 8,
    connectionTimeoutMillis: 2500,
    idleTimeoutMillis: 10000,
    statement_timeout: 15000,
    application_name: 'ambusync'
  });
  // Wajib ada: tanpa ini server Node.js berhenti saat container database dimatikan.
  pool.on('error', err => {
    console.warn(`[db] Koneksi idle ke ${node.label} terputus: ${err.message}`);
  });
  pools[node.id] = pool;
}

/* ---------- Koneksi aplikasi (node tulis / node baca) ---------- */
const FILE_KONEKSI = path.join(config.DATA_DIR, 'koneksi.json');
const FILE_RIWAYAT = path.join(config.DATA_DIR, 'riwayat-koneksi.json');

function bacaJson(file, cadangan) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return cadangan;
  }
}

function tulisJson(file, isi) {
  fs.mkdirSync(config.DATA_DIR, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(isi, null, 2));
}

let koneksi = (() => {
  const tersimpan = bacaJson(FILE_KONEKSI, null);
  if (tersimpan && config.NODES[tersimpan.tulis] && config.NODES[tersimpan.baca]) {
    return { tulis: tersimpan.tulis, baca: tersimpan.baca, sumber: 'data/koneksi.json', diubah: tersimpan.diubah || null };
  }
  return { ...config.koneksiAwal, sumber: '.env', diubah: null };
})();

let riwayat = bacaJson(FILE_RIWAYAT, []);
if (!Array.isArray(riwayat)) riwayat = [];

function waktuSekarang() {
  // Format lokal WIB, sama dengan format timestamp dari database.
  return new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Jakarta' });
}

function catatKejadian(judul, detail, tipe = 'info') {
  riwayat.unshift({ waktu: waktuSekarang(), judul, detail, tipe });
  riwayat = riwayat.slice(0, 50);
  try { tulisJson(FILE_RIWAYAT, riwayat); } catch (err) { console.warn('[db] Gagal menyimpan riwayat:', err.message); }
}

function aturKoneksi(tulis, baca) {
  koneksi = { tulis, baca, sumber: 'data/koneksi.json', diubah: waktuSekarang() };
  tulisJson(FILE_KONEKSI, { tulis, baca, diubah: koneksi.diubah });
}

function resetKoneksi() {
  try { fs.unlinkSync(FILE_KONEKSI); } catch {}
  koneksi = { ...config.koneksiAwal, sumber: '.env', diubah: waktuSekarang() };
}

function infoKoneksi() {
  return {
    tulis: koneksi.tulis,
    baca: koneksi.baca,
    sumber: koneksi.sumber,
    diubah: koneksi.diubah,
    labelTulis: config.NODES[koneksi.tulis].label,
    labelBaca: config.NODES[koneksi.baca].label
  };
}

/* ---------- Menjalankan query ---------- */
function sumber(nodeId, peran) {
  const n = config.NODES[nodeId];
  return { node: nodeId, label: n.label, peran };
}

async function queryNode(nodeId, sql, params = []) {
  return pools[nodeId].query(sql, params);
}

function gagal(err, pesanKoneksi, kode) {
  if (errorKoneksi(err)) return new ApiError(503, pesanKoneksi, kode);
  const terjemahan = terjemahkanErrorPg(err);
  if (terjemahan) return terjemahan;
  console.error('[db] Query gagal:', err);
  return new ApiError(500, 'Terjadi kesalahan pada database.');
}

async function tulis(sql, params) {
  const id = koneksi.tulis;
  try {
    const hasil = await queryNode(id, sql, params);
    return { rows: hasil.rows, rowCount: hasil.rowCount, sumber: sumber(id, 'tulis') };
  } catch (err) {
    throw gagal(err, `Node tulis (${config.NODES[id].label}, primary) tidak dapat dihubungi. Data tidak disimpan.`, 'NODE_TULIS_MATI');
  }
}

async function transaksi(fn) {
  const id = koneksi.tulis;
  let client;
  try {
    client = await pools[id].connect();
  } catch (err) {
    throw gagal(err, `Node tulis (${config.NODES[id].label}, primary) tidak dapat dihubungi. Data tidak disimpan.`, 'NODE_TULIS_MATI');
  }
  try {
    await client.query('BEGIN');
    const hasil = await fn(client);
    await client.query('COMMIT');
    return { data: hasil, sumber: sumber(id, 'tulis') };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err instanceof ApiError) throw err;
    throw gagal(err, `Node tulis (${config.NODES[id].label}, primary) tidak dapat dihubungi. Data tidak disimpan.`, 'NODE_TULIS_MATI');
  } finally {
    client.release();
  }
}

async function baca(sql, params) {
  const id = koneksi.baca;
  try {
    const hasil = await queryNode(id, sql, params);
    return { rows: hasil.rows, sumber: sumber(id, 'baca') };
  } catch (err) {
    throw gagal(err, `Node baca (${config.NODES[id].label}, replica) tidak dapat dihubungi. Laporan tidak dialihkan ke primary.`, 'NODE_BACA_MATI');
  }
}

async function bacaUtama(sql, params) {
  try {
    const hasil = await queryNode(koneksi.tulis, sql, params);
    return { rows: hasil.rows, sumber: sumber(koneksi.tulis, 'tulis') };
  } catch (err) {
    if (!errorKoneksi(err) || koneksi.baca === koneksi.tulis) {
      throw gagal(err, 'Tidak ada node database yang dapat dihubungi.', 'SEMUA_NODE_MATI');
    }
  }
  try {
    const hasil = await queryNode(koneksi.baca, sql, params);
    return { rows: hasil.rows, sumber: sumber(koneksi.baca, 'baca') };
  } catch (err) {
    throw gagal(err, 'Tidak ada node database yang dapat dihubungi.', 'SEMUA_NODE_MATI');
  }
}

/* ---------- Pemeriksaan status node ---------- */
const SQL_STATUS = `
  SELECT pg_is_in_recovery() AS replica,
         current_setting('server_version') AS versi,
         (SELECT count(*) FROM tap)     AS tap,
         (SELECT count(*) FROM kartu)   AS kartu,
         (SELECT count(*) FROM halte)   AS halte,
         (SELECT count(*) FROM koridor) AS koridor,
         (SELECT count(*) FROM users)   AS users,
         (SELECT max(id_tap) FROM tap)  AS tap_terakhir,
         CASE WHEN pg_is_in_recovery() THEN pg_get_wal_replay_pause_state() END AS status_replay,
         CASE WHEN pg_is_in_recovery()
              THEN to_char(pg_last_xact_replay_timestamp(), 'YYYY-MM-DD HH24:MI:SS') END AS replay_terakhir,
         -- Timeline naik dari 1 ke 2 setelah node dipromosikan dengan pg_promote().
         CASE WHEN pg_is_in_recovery() THEN NULL
              ELSE ('x' || substr(pg_walfile_name(pg_current_wal_lsn()), 1, 8))::bit(32)::int END AS timeline`;

const SQL_REPLIKASI = `
  SELECT application_name, host(client_addr) AS alamat, state, sync_state,
         pg_wal_lsn_diff(sent_lsn, replay_lsn) AS selisih_byte,
         round(extract(epoch FROM replay_lag)::numeric, 3) AS replay_lag_detik
    FROM pg_stat_replication`;

async function cekNode(nodeId) {
  const n = config.NODES[nodeId];
  const dasar = { id: nodeId, label: n.label, container: n.container, host: n.host, port: n.port };
  try {
    const { rows } = await queryNode(nodeId, SQL_STATUS);
    const s = rows[0];
    const hasil = {
      ...dasar,
      online: true,
      peran: s.replica ? 'replica' : 'primary',
      versi: s.versi,
      jumlah: { tap: s.tap, kartu: s.kartu, halte: s.halte, koridor: s.koridor, users: s.users },
      tapTerakhir: s.tap_terakhir,
      statusReplay: s.status_replay,
      replayTerakhir: s.replay_terakhir,
      timeline: s.timeline,
      replikasi: []
    };
    if (!s.replica) {
      const rep = await queryNode(nodeId, SQL_REPLIKASI);
      hasil.replikasi = rep.rows;
    }
    return hasil;
  } catch (err) {
    return { ...dasar, online: false, peran: null, pesan: errorKoneksi(err) ? 'Tidak dapat dihubungi (container mati atau port salah).' : err.message };
  }
}

async function cekSemuaNode() {
  return Promise.all(Object.keys(config.NODES).map(cekNode));
}

module.exports = {
  NODES: config.NODES,
  tulis,
  transaksi,
  baca,
  bacaUtama,
  queryNode,
  cekNode,
  cekSemuaNode,
  infoKoneksi,
  aturKoneksi,
  resetKoneksi,
  catatKejadian,
  riwayatKejadian: () => riwayat,
  koneksiSaatIni: () => ({ ...koneksi }),
  tutupSemua: () => Promise.all(Object.values(pools).map(p => p.end()))
};
