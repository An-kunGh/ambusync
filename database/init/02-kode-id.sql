-- =============================================================
-- 02. Kode ID otomatis dan nilai bawaan
-- =============================================================
-- Format kode:
--   koridor KR0001, halte HL0001, kartu KT0001, users U0001, tap TP000001
-- Kode dibuat oleh database (sequence + DEFAULT), bukan oleh aplikasi,
-- supaya dua tap yang masuk bersamaan tidak mendapat kode yang sama.
-- MAXVALUE membuat database menolak dengan pesan jelas saat digit habis,
-- daripada menghasilkan kode kembar.

CREATE SEQUENCE seq_koridor MAXVALUE 9999   OWNED BY koridor.id_koridor;
CREATE SEQUENCE seq_halte   MAXVALUE 9999   OWNED BY halte.id_halte;
CREATE SEQUENCE seq_kartu   MAXVALUE 9999   OWNED BY kartu.id_kartu;
CREATE SEQUENCE seq_users   MAXVALUE 9999   OWNED BY users.id_user;
CREATE SEQUENCE seq_tap     MAXVALUE 999999 OWNED BY tap.id_tap;

ALTER TABLE koridor ALTER COLUMN id_koridor SET DEFAULT 'KR' || lpad(nextval('seq_koridor')::text, 4, '0');
ALTER TABLE halte   ALTER COLUMN id_halte   SET DEFAULT 'HL' || lpad(nextval('seq_halte')::text, 4, '0');
ALTER TABLE kartu   ALTER COLUMN id_kartu   SET DEFAULT 'KT' || lpad(nextval('seq_kartu')::text, 4, '0');
ALTER TABLE users   ALTER COLUMN id_user    SET DEFAULT 'U'  || lpad(nextval('seq_users')::text, 4, '0');
ALTER TABLE tap     ALTER COLUMN id_tap     SET DEFAULT 'TP' || lpad(nextval('seq_tap')::text, 6, '0');

-- Waktu tap diisi oleh server database (zona waktu container: Asia/Jakarta).
ALTER TABLE tap   ALTER COLUMN waktu_tap SET DEFAULT LOCALTIMESTAMP(0);
-- Saldo kartu baru dimulai dari 0.
ALTER TABLE kartu ALTER COLUMN saldo SET DEFAULT 0;

-- Tambahan di luar PDM: index waktu_tap untuk laporan per tanggal/jam.
CREATE INDEX idx_tap_waktu ON tap (waktu_tap);
