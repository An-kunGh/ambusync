'use strict';

/* Error yang aman ditampilkan ke pengguna, beserta status HTTP-nya. */
class ApiError extends Error {
  constructor(status, message, kode) {
    super(message);
    this.status = status;
    this.kode = kode || undefined;
  }
}

const KODE_KONEKSI = new Set(['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EHOSTUNREACH', 'EPIPE']);

/* Apakah error ini berarti node database tidak dapat dihubungi? */
function errorKoneksi(err) {
  if (!err) return false;
  if (KODE_KONEKSI.has(err.code)) return true;
  // 57P01 admin_shutdown, 57P02 crash_shutdown, 57P03 cannot_connect_now, 08xxx connection_exception
  if (err.code && (/^57P0[123]$/.test(err.code) || /^08/.test(err.code))) return true;
  const pesan = String(err.message || '');
  return /Connection terminated|connection timeout|timeout exceeded when trying to connect|Client has encountered a connection error/i.test(pesan);
}

/* Mengubah error PostgreSQL menjadi ApiError dengan pesan berbahasa Indonesia. */
function terjemahkanErrorPg(err) {
  if (err instanceof ApiError) return err;
  switch (err && err.code) {
    case '23503':
      return new ApiError(409, 'Data masih dipakai oleh data lain atau data rujukannya tidak ada.', 'RELASI');
    case '23505':
      return new ApiError(409, 'Data dengan nilai yang sama sudah ada.', 'DUPLIKAT');
    case '23514':
      return new ApiError(400, 'Nilai tidak diizinkan oleh aturan database (CHECK).', 'CHECK');
    case '23502':
      return new ApiError(400, 'Ada kolom wajib yang belum diisi.', 'WAJIB');
    case '22001':
      return new ApiError(400, 'Teks terlalu panjang untuk kolom database.', 'PANJANG');
    case '22003':
      return new ApiError(400, 'Angka di luar batas yang diizinkan.', 'ANGKA');
    case '2200H':
      return new ApiError(507, 'Kode ID sudah mencapai batas maksimum sequence.', 'SEQUENCE');
    case '25006':
      return new ApiError(503, 'Node tujuan tulis sedang read-only (masih replica). Alihkan koneksi tulis ke primary di halaman Failover.', 'READ_ONLY');
    case '42501':
      return new ApiError(500, 'User database aplikasi tidak punya izin untuk perintah ini.', 'IZIN_DB');
    default:
      return null;
  }
}

module.exports = { ApiError, errorKoneksi, terjemahkanErrorPg };
