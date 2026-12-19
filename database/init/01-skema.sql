-- =============================================================
-- 01. Membuat tabel dari skrip hasil PowerDesigner
-- =============================================================
-- File database/skema_brt.sql dipakai apa adanya.
-- Baris "drop index ..." dan "drop table ..." di awal skrip PASTI gagal
-- karena database masih kosong. Itu normal, jadi ON_ERROR_STOP dimatikan
-- sementara. Pesan ERROR "does not exist" di log container boleh diabaikan.
-- Tip: matikan opsi Drop Table dan Drop Index di PowerDesigner
-- (Generate Database > Options) agar pesan itu tidak muncul.

\set ON_ERROR_STOP off
\i /skema/skema_brt.sql
\set ON_ERROR_STOP on

-- Pastikan semua tabel benar-benar terbentuk. Jika ada yang hilang,
-- perintah di bawah gagal dan inisialisasi database berhenti.
SELECT 'koridor'::regclass, 'halte'::regclass, 'kartu'::regclass,
       'tap'::regclass, 'users'::regclass;
