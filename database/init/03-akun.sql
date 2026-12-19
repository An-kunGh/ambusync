-- =============================================================
-- 03. Akun database: replikasi dan aplikasi
-- =============================================================
-- Password diambil dari variabel lingkungan container (lihat docker-compose.yml
-- dan file .env), jadi tidak ditulis langsung di file ini.

\getenv pw_replikasi REPLICATION_PASSWORD
\getenv pw_aplikasi DB_PASSWORD

-- 1) User khusus replikasi. Dipakai pg-replica untuk menyalin data.
CREATE ROLE replicator WITH REPLICATION LOGIN PASSWORD :'pw_replikasi';

-- Replication slot: primary menyimpan WAL sampai replica sempat menerimanya,
-- sehingga replica yang sempat mati tetap bisa menyusul.
SELECT pg_create_physical_replication_slot('slot_replica');

-- 2) User yang dipakai aplikasi Node.js (bukan superuser).
CREATE ROLE ambusync_app WITH LOGIN PASSWORD :'pw_aplikasi';

GRANT USAGE ON SCHEMA public TO ambusync_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ambusync_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ambusync_app;

-- Untuk halaman Monitoring Database: membaca pg_stat_replication dan sejenisnya.
GRANT pg_monitor TO ambusync_app;

-- Untuk halaman Failover dan demo replication lag.
-- Secara bawaan fungsi ini hanya untuk superuser.
GRANT EXECUTE ON FUNCTION pg_promote(boolean, integer) TO ambusync_app;
GRANT EXECUTE ON FUNCTION pg_wal_replay_pause() TO ambusync_app;
GRANT EXECUTE ON FUNCTION pg_wal_replay_resume() TO ambusync_app;
