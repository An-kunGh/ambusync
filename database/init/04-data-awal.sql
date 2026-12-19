-- =============================================================
-- 04. Data awal (sintetik)
-- =============================================================
-- 4 koridor, 40 halte, 500 kartu, 3 akun, 30.000 tap.
-- Nama koridor dan halte memakai nama tempat di Kota Semarang, tetapi
-- susunan rutenya dibuat sendiri (bukan data resmi Trans Semarang).
-- Semua email memakai domain .test (fiktif). Tidak ada data pribadi nyata.

-- pgcrypto dipakai untuk membuat hash bcrypt password akun awal.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------- Koridor (KR0001 - KR0004) ----------
INSERT INTO koridor (nama_koridor) VALUES
  ('Koridor 1 Mangkang - Penggaron'),
  ('Koridor 2 Terboyo - Sisemut'),
  ('Koridor 3 Tanjung Emas - Akpol'),
  ('Koridor 4 Cangkiran - Tawang');

-- ---------- Halte (HL0001 - HL0040), satu halte = satu koridor ----------
INSERT INTO halte (id_koridor, nama_halte)
SELECT 'KR' || lpad(k::text, 4, '0'), nama
FROM (VALUES
  (1, 'Halte Terminal Mangkang'), (1, 'Halte Tugu'), (1, 'Halte Jrakah'),
  (1, 'Halte Kalibanteng'), (1, 'Halte Tugu Muda'), (1, 'Halte Pandanaran'),
  (1, 'Halte Simpang Lima'), (1, 'Halte Pemuda'), (1, 'Halte Majapahit'),
  (1, 'Halte Penggaron'),
  (2, 'Halte Terminal Terboyo'), (2, 'Halte Kaligawe'), (2, 'Halte Pasar Johar'),
  (2, 'Halte Bubakan'), (2, 'Halte Mataram'), (2, 'Halte Peterongan'),
  (2, 'Halte Jatingaleh'), (2, 'Halte Banyumanik'), (2, 'Halte Pudakpayung'),
  (2, 'Halte Sisemut'),
  (3, 'Halte Pelabuhan Tanjung Emas'), (3, 'Halte Imam Bonjol'), (3, 'Halte Balai Kota'),
  (3, 'Halte Pahlawan'), (3, 'Halte Diponegoro'), (3, 'Halte Kaligarang'),
  (3, 'Halte Sampangan'), (3, 'Halte Bendan'), (3, 'Halte Kelud'),
  (3, 'Halte Akpol'),
  (4, 'Halte Cangkiran'), (4, 'Halte Mijen'), (4, 'Halte Ngaliyan'),
  (4, 'Halte Krapyak'), (4, 'Halte Siliwangi'), (4, 'Halte Indraprasta'),
  (4, 'Halte Gajahmada'), (4, 'Halte Kota Lama'), (4, 'Halte Berok'),
  (4, 'Halte Stasiun Tawang')
) AS v(k, nama);

-- Angka acak dibuat tetap (setseed) agar data awal selalu sama setiap reset.
SELECT setseed(0.33);

-- ---------- Kartu (KT0001 - KT0500), saldo kelipatan Rp500 ----------
INSERT INTO kartu (saldo)
SELECT (floor(random() * 400) * 500)::numeric(12,2)
FROM generate_series(1, 500);

-- ---------- Akun aplikasi (U0001 - U0003) ----------
-- Password disimpan sebagai hash bcrypt, bukan teks asli.
INSERT INTO users (email, password, role) VALUES
  ('admin@brt-semarang.test',     crypt('admin123',    gen_salt('bf', 10)), 'admin'),
  ('operator1@brt-semarang.test', crypt('operator123', gen_salt('bf', 10)), 'operator'),
  ('operator2@brt-semarang.test', crypt('operator123', gen_salt('bf', 10)), 'operator');

-- ---------- Tap (TP000001 - TP030000) ----------
-- 30 hari terakhir (tidak termasuk hari ini), jam 05.00 - 21.59.
-- Diurutkan menurut waktu agar kode TP mengikuti urutan waktu.
INSERT INTO tap (id_halte, id_kartu, waktu_tap, jenis_tap)
SELECT id_halte, id_kartu, waktu_tap, jenis_tap
FROM (
  SELECT
    'HL' || lpad((1 + floor(random() * 40))::int::text, 4, '0')  AS id_halte,
    'KT' || lpad((1 + floor(random() * 500))::int::text, 4, '0') AS id_kartu,
    date_trunc('second',
      (current_date - (1 + floor(random() * 30))::int)
      + time '05:00'
      + random() * interval '17 hours')                          AS waktu_tap,
    CASE WHEN random() < 0.5 THEN 'MASUK' ELSE 'KELUAR' END      AS jenis_tap
  FROM generate_series(1, 30000)
) AS acak
ORDER BY waktu_tap;

-- Ringkasan di log container.
SELECT (SELECT count(*) FROM koridor) AS koridor,
       (SELECT count(*) FROM halte)   AS halte,
       (SELECT count(*) FROM kartu)   AS kartu,
       (SELECT count(*) FROM users)   AS users,
       (SELECT count(*) FROM tap)     AS tap;
