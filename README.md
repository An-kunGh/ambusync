# amBUSync — Tap Kartu BRT Kota Semarang (Kelompok 3)

Aplikasi web untuk skenario **database terdistribusi dengan replikasi primary dan replica**.

- **Primary** (`pg-primary`, Node 1) menerima semua tulis: tap kartu baru dan perubahan data master.
- **Replica** (`pg-replica`, Node 2) adalah salinan read-only lewat *streaming replication*. Laporan penumpang, riwayat tap, dan dashboard dibaca dari sini, sehingga laporan yang berat tidak memperlambat pencatatan tap.
- Jika primary mati, replica dipromosikan dengan `pg_promote()`, lalu alamat koneksi aplikasi dialihkan.

Ada dua role. **operator** mencatat tap kartu (simulasi manual, karena tidak ada alat pembaca kartu). **admin** memantau laporan, status node, dan failover. Pembatasan akses dicek di server.

---

## 1. Struktur folder

```text
ambusync/
├── docker-compose.yml        dua container PostgreSQL 16 (primary + replica)
├── .env.example              contoh konfigurasi; salin menjadi .env
├── package.json              npm run dev / start / db:up / db:reset
├── database/
│   ├── skema_brt.sql         hasil Generate Database PowerDesigner (tidak diubah)
│   ├── pg_hba.conf           izin koneksi replikasi untuk pg-primary
│   └── init/                 dijalankan otomatis SEKALI saat database pertama dibuat
│       ├── 01-skema.sql      menjalankan skema_brt.sql
│       ├── 02-kode-id.sql    sequence kode ID (KR0001, HL0001, KT0001, U0001, TP000001)
│       ├── 03-akun.sql       user replicator + user aplikasi ambusync_app
│       └── 04-data-awal.sql  4 koridor, 40 halte, 500 kartu, 3 akun, 30.000 tap
├── server/                   backend Node.js (Express)
│   ├── index.js              titik masuk server
│   ├── config.js             membaca .env
│   ├── db/nodes.js           koneksi ke Node 1 & Node 2, aturan tulis/baca, status node
│   ├── db/errors.js          menerjemahkan error PostgreSQL
│   ├── auth/session.js       cookie sesi + hash password (bcrypt)
│   ├── auth/guard.js         pembatasan halaman & API per role
│   ├── routes/               API: auth, operator, admin-master, admin-data, admin-database
│   └── utils/validasi.js
└── public/                   frontend (satu folder = satu halaman: index.html, style.css, script.js)
    ├── shared/               CSS & JS bersama (layout, tabel, grafik, modal, dll.)
    ├── auth/
    │   ├── login/
    │   └── akses-ditolak/    halaman 403
    ├── operator/
    │   ├── tap-kartu/        simulasi pembaca kartu (halaman utama operator)
    │   └── profil/
    └── admin/
        ├── dashboard/
        ├── manajemen-koridor/   manajemen-halte/   manajemen-kartu/   manajemen-pengguna/
        ├── riwayat-tap/
        ├── laporan-penumpang/
        ├── monitoring-database/ halaman "Status Node"
        ├── failover/
        └── profil/
```

Popup (form tambah/ubah, konfirmasi hapus, konfirmasi promosi) ditulis di `script.js` halaman tempat popup itu muncul.

---

## 2. Yang perlu dipasang

1. **Docker Desktop** (Windows: aktifkan WSL 2 saat diminta). Pastikan statusnya *running*.
2. **Node.js LTS** versi 18 atau lebih baru. Cek dengan `node -v`.

PostgreSQL **tidak perlu** dipasang di komputer; keduanya berjalan di dalam container.

---

## 3. Setup database (sekali saja)

Semua perintah dijalankan di PowerShell, dari folder `ambusync`:

```powershell
cd D:\amBUSync\ambusync
```

**a. Buat file `.env`**

```powershell
Copy-Item .env.example .env
```

Buka `.env`, lalu ganti `SESSION_SECRET` dengan teks acak yang panjang. Nilai lain boleh dibiarkan.

**b. (Opsional) Hapus container uji coba lama**

```powershell
docker rm -f pg-test
```

**c. Jalankan kedua node PostgreSQL**

```powershell
docker compose up -d
```

Pertama kali, Docker mengunduh image `postgres:16` lalu:

1. `pg-primary` membuat database `brt`, menjalankan semua file di `database/init` (tabel, kode ID, akun, data awal).
2. `pg-replica` menunggu primary siap, menyalin seluruh data dengan `pg_basebackup`, lalu berjalan sebagai replica.

Proses ini memakan waktu sekitar 30–90 detik. Cek statusnya:

```powershell
docker compose ps
```

Kolom STATUS kedua container harus berisi `Up ... (healthy)`. Unduhan image pertama kali butuh internet. Untuk melihat prosesnya:

```powershell
docker logs pg-primary --tail 30
docker logs pg-replica --tail 30
```

Di log `pg-primary` akan ada beberapa pesan `ERROR: ... does not exist` dari baris `drop index`/`drop table` di awal skrip PowerDesigner. Itu normal karena database masih kosong. Pesan itu bisa dihilangkan dengan mematikan opsi *Drop Table* dan *Drop Index* di PowerDesigner (Generate Database > Options).

**d. Pastikan replikasi berjalan**

```powershell
docker exec pg-primary psql -U postgres -d brt -c "SELECT count(*) FROM tap;"
docker exec pg-replica psql -U postgres -d brt -c "SELECT count(*) FROM tap;"
docker exec pg-primary psql -U postgres -c "SELECT client_addr, state, sync_state FROM pg_stat_replication;"
docker exec pg-replica psql -U postgres -c "SELECT pg_is_in_recovery();"
```

Hasil yang benar: kedua node berisi `30000` baris tap, `pg_stat_replication` menampilkan satu baris dengan `state = streaming`, dan `pg_is_in_recovery()` di replica bernilai `t` (true).

---

## 4. Menjalankan aplikasi

```powershell
npm install
npm run dev
```

Buka **http://localhost:3000**. Terminal menampilkan status kedua node saat server mulai.

| Akun (data sintetik) | Password | Role |
|---|---|---|
| `operator1@brt-semarang.test` | `operator123` | operator |
| `operator2@brt-semarang.test` | `operator123` | operator |
| `admin@brt-semarang.test` | `admin123` | admin |

Tombol akun demo di halaman login hanya untuk mempermudah demo. Hapus bagian `demo-list` di `public/auth/login/index.html` bila tidak diperlukan.

---

## 5. Aturan koneksi aplikasi

| Kegiatan | Node | Alasan |
|---|---|---|
| Tap kartu, tambah/ubah/hapus data master, ubah password | **tulis** (primary) | Hanya primary yang boleh ditulis |
| Dashboard, riwayat tap, ekspor CSV, laporan penumpang | **baca** (replica) | Laporan tidak membebani primary. Jika replica mati, laporan **tidak** dialihkan ke primary |
| Daftar data master, login | tulis, atau baca bila primary mati | Agar perubahan langsung terlihat dan login tetap bisa saat failover |

Node tulis dan baca diatur oleh `WRITE_NODE` dan `READ_NODE` di `.env`. Setelah failover lewat halaman web, pilihan baru disimpan di `data/koneksi.json` (menimpa `.env` sampai di-reset).

Aplikasi masuk ke database sebagai `ambusync_app`, bukan superuser. User ini hanya boleh SELECT/INSERT/UPDATE/DELETE, membaca statistik replikasi (`pg_monitor`), dan menjalankan `pg_promote()`, `pg_wal_replay_pause()`, serta `pg_wal_replay_resume()`.

---

## 6. Panduan demo wajib

Gunakan dua jendela browser: satu login sebagai **operator** (biasa), satu sebagai **admin** (jendela *incognito*/private).

### Demo 1 — Tap lewat aplikasi, data muncul di replica

1. Operator: **Tap Kartu** → pilih halte → klik **Kartu acak** → **Tempelkan Kartu**. Catat ID tap di struk (misalnya `TP030001`).
2. Admin: **Status Node** → bagian *Cari ID tap di kedua node* → **Pakai tap terakhir**. Kedua node menunjukkan **Ada**.
3. Bukti langsung dari terminal:

   ```powershell
   docker exec pg-replica psql -U postgres -d brt -c "SELECT * FROM tap WHERE id_tap = 'TP030001';"
   ```

### Demo 2 — Perbandingan jumlah baris primary dan replica

1. Admin: **Status Node** menampilkan jumlah baris `tap` di Node 1 dan Node 2 beserta selisihnya.
2. Agar selisih terlihat jelas (replikasi biasanya selesai dalam milidetik):
   - Admin klik **Jeda replay** (`pg_wal_replay_pause()` di replica).
   - Operator: panel **Simulasi beruntun** → kirim 50 tap acak.
   - Admin: selisih baris = 50, status *Replay dijeda*. Laporan masih menampilkan data lama.
   - Admin klik **Lanjutkan replay**. Selisih kembali 0.
3. Jelaskan: selisih sesaat itu adalah *replication lag* dan bukan kesalahan.

### Demo 3 — Matikan primary, promosikan replica, aplikasi tetap membaca data

1. Admin: buka halaman **Failover**.
2. Terminal: `docker stop pg-primary`. Dalam beberapa detik halaman operator menampilkan *Pencatatan tap sedang tidak tersedia* (tap yang dicoba ditolak dengan pesan jelas), sedangkan laporan admin masih bisa dibuka karena dibaca dari replica.
3. Admin: klik **Jalankan pg_promote() di Node 2**. Node 2 menjadi primary (timeline naik dari 1 ke 2).
4. Admin: klik **Alihkan koneksi aplikasi ke Node 2**.
5. Verifikasi: laporan dan riwayat tetap terbuka, dan operator bisa tap lagi (data tersimpan di Node 2).

### Demo 4 (tambahan) — Pembatasan role

- Login sebagai operator, lalu buka `http://localhost:3000/admin/laporan-penumpang/` → **HTTP 403 Akses ditolak**.
- Login sebagai admin, lalu buka `http://localhost:3000/operator/tap-kartu/` → **HTTP 403**.
- API juga ditolak, misalnya operator memanggil `/api/admin/laporan` → 403.

---

## 7. Langkah failover lewat terminal (tanpa halaman web)

```powershell
# 1. Matikan primary
docker stop pg-primary

# 2. Promosikan replica menjadi primary
docker exec pg-replica psql -U postgres -c "SELECT pg_promote();"
docker exec pg-replica psql -U postgres -c "SELECT pg_is_in_recovery();"   # hasil: f

# 3. Ubah alamat koneksi aplikasi: edit .env
#      WRITE_NODE=node2
#      READ_NODE=node2
#    hapus data\koneksi.json bila ada, lalu jalankan ulang server (Ctrl+C, npm run dev)
```

**Data apa yang bisa hilang?** Replikasi di sini *asinkron*: primary menjawab "berhasil" ke aplikasi lebih dulu, lalu mengirim WAL ke replica. Tap yang tersimpan di primary tetapi WAL-nya belum terkirim saat primary mati tidak ada di replica, sehingga hilang setelah promosi walaupun operator sempat melihat pesan berhasil. Biasanya jumlahnya nol karena lag hanya milidetik. Cara mengecek: bandingkan ID tap terakhir di kedua node sebelum primary dimatikan.

---

## 8. Kembali ke kondisi awal

Setelah failover, node lama **tidak** otomatis menjadi replica lagi. Untuk mengulang demo:

```powershell
docker compose down -v      # hapus container DAN semua data
docker compose up -d        # buat ulang dari database/init
```

Lalu, di halaman **Failover**, klik **Kembalikan koneksi ke pengaturan .env** (atau hapus `data\koneksi.json` dan jalankan ulang server).

Langkah yang sama dipakai setelah mengubah skema di PowerDesigner: generate ulang `database/skema_brt.sql`, lalu `docker compose down -v` dan `docker compose up -d`.

---

## 9. Catatan teknis

- **Kode ID dibuat database**, bukan aplikasi (sequence + `DEFAULT` di `02-kode-id.sql`). Nomor bisa melompat: insert yang gagal tetap memakai satu nomor, dan setelah `pg_promote()` sequence melompat hingga 32 nomor. Nomor tidak pernah kembar.
- **Waktu tap** diisi `LOCALTIMESTAMP` oleh server database dengan zona waktu container `Asia/Jakarta` (WIB).
- **Satu halte = satu koridor**, mengikuti tabel saran di PDF (`halte.id_koridor`). Pada BRT nyata, halte transit bisa dilewati beberapa koridor.
- **Tabel `users`** hanya untuk login dan hak akses, sehingga tidak berelasi dengan tabel tap. Kolom `password` berisi hash bcrypt.
- **Tambahan di luar PDM:** sequence kode ID, nilai bawaan `waktu_tap` dan `saldo`, serta index `idx_tap_waktu`.
- **Saldo** hanya pelengkap dan tidak dipotong saat tap.

---

## 10. Jika ada masalah

| Gejala | Penyebab & solusi |
|---|---|
| `docker compose up` gagal: *port is already allocated* | Port 5433/5434 dipakai program lain. Ubah `"5433:5432"` di `docker-compose.yml` dan `NODE1_PORT` di `.env` (begitu juga untuk 5434). |
| `pg-replica` terus menulis *Primary belum siap* | Lihat `docker logs pg-primary`. Jika ada error di file init, perbaiki, lalu `docker compose down -v` dan `up -d`. |
| Aplikasi: *password authentication failed* | Password di `.env` diubah setelah database dibuat. Password hanya dipakai saat init, jadi jalankan `docker compose down -v` lalu `up -d`. |
| Terminal server: *TIDAK DAPAT DIHUBUNGI* | Container belum jalan atau port salah. Cek `docker compose ps`. |
| Laporan: *Node baca (replica) tidak dapat dihubungi* | Replica mati. `docker start pg-replica`, atau lakukan failover. |
| Operator: *Node tulis sedang read-only* | Koneksi tulis menunjuk ke replica. Periksa halaman Failover atau isi `data\koneksi.json`. |
| Mengubah `.env` tidak berpengaruh | Jalankan ulang server (`npm run dev` memantau `.env`, `npm start` tidak). Jika ada `data\koneksi.json`, file itu menimpa `WRITE_NODE`/`READ_NODE`. |

## 11. Batasan

- Failover tidak otomatis; admin menjalankan langkahnya sendiri (sesuai skenario tugas).
- Node lama tidak dipasang ulang sebagai replica; pemulihan dilakukan dengan membangun ulang database.
- Sesi login disimpan di cookie bertanda tangan selama 8 jam. Pencabutan sesi (setelah role diubah, akun dihapus, atau password diganti) disimpan di memori server dan hilang bila server dijalankan ulang.
- Tidak ada pembatasan jumlah percobaan login.
- Semua data (nama halte, kartu, email, transaksi) bersifat sintetik.
