/* =============================================================
   Tap Kartu (operator)
   Alur: pilih halte -> pilih jenis -> masukkan ID kartu -> "Tempelkan Kartu".
   POST /api/operator/tap menulis satu baris ke tabel tap di node primary.
   ============================================================= */
import { $, esc, icon, api, toast, rupiah, formatWaktu, jamSaja, callout, badgeJenis, kosong, chipSumber } from '/shared/js/core.js';
import { pasangLayout } from '/shared/js/layout.js';

const KUNCI_HALTE = 'ambusync.operator.halte';
const POLA_KARTU = /^KT\d{4}$/;

const el = {
  form: $('#form-tap'),
  halte: $('#halte'),
  kartu: $('#kartu'),
  infoKartu: $('#info-kartu'),
  saranJenis: $('#saran-jenis'),
  tombol: $('#tombol-tap'),
  reader: $('#reader'),
  rsTitle: $('#rs-title'),
  rsSub: $('#rs-sub'),
  readerLabel: $('#reader-label'),
  kartuVisual: $('#kartu-visual'),
  kvId: $('#kv-id'),
  kvSaldo: $('#kv-saldo')
};

let daftarKartu = [];
let daftarKoridor = [];
let semuaHalte = [];
let namaHalte = {};
let kartuAktif = null;
let layananTersedia = false;
let sedangTap = false;
let timerReset;

/* ---------- Penyimpanan pilihan halte (aman bila localStorage tidak tersedia) ---------- */
function simpanHalte(id) { try { localStorage.setItem(KUNCI_HALTE, id); } catch {} }
function ambilHalte() { try { return localStorage.getItem(KUNCI_HALTE) || ''; } catch { return ''; } }

/* ---------- Tampilan alat pembaca ---------- */
function layarReader(state, judul, sub) {
  el.reader.dataset.state = state;
  el.rsTitle.textContent = judul;
  el.rsSub.textContent = sub;
}

function layarSiap() {
  const h = namaHalte[el.halte.value];
  layarReader('idle', layananTersedia ? 'SIAP' : 'OFFLINE',
    !layananTersedia ? 'Pencatatan tidak tersedia' : h ? 'Tempelkan kartu' : 'Pilih halte dulu');
  el.readerLabel.textContent = h || 'Halte —';
}

function tampilkanKartu(id, saldo) {
  el.kartuVisual.classList.toggle('kosong', !id);
  el.kvId.textContent = id || 'KT····';
  el.kvSaldo.textContent = saldo === undefined || saldo === null ? 'Saldo —' : rupiah(saldo);
}

/* ---------- Status layanan (apakah primary bisa menerima tulis) ---------- */
async function cekLayanan() {
  try {
    const s = await api('/api/operator/layanan');
    layananTersedia = s.tersedia;
    $('#chip-layanan').innerHTML = `${icon('db', 'sm')}Ditulis ke ${esc(s.node)} (primary)`;
    $('#status-layanan').innerHTML = s.tersedia ? '' : callout('error',
      `<p><strong>Pencatatan tap sedang tidak tersedia.</strong> ${esc(s.pesan)}</p>
       <p>Tap tidak dapat disimpan sampai node primary hidup kembali atau admin menyelesaikan failover.</p>`);
  } catch (err) {
    layananTersedia = false;
    $('#status-layanan').innerHTML = callout('error', `<p>${esc(err.message)}</p>`);
  }
  el.tombol.disabled = !layananTersedia;
  if (!sedangTap) layarSiap();
}

/* ---------- Data referensi ---------- */
function renderPilihanHalte(koridorList, halteList, pesanKosong = 'Pilih halte') {
  const nilaiLama = el.halte.value;
  el.halte.innerHTML = `<option value="">${esc(pesanKosong)}</option>` + koridorList.map(k =>
    `<optgroup label="${esc(k.nama_koridor)}">${halteList.filter(h => h.id_koridor === k.id_koridor)
      .map(h => `<option value="${esc(h.id_halte)}">${esc(h.id_halte)} · ${esc(h.nama_halte)}</option>`).join('')}</optgroup>`).join('');
  if (halteList.some(h => h.id_halte === nilaiLama)) {
    el.halte.value = nilaiLama;
  } else {
    el.halte.value = '';
  }
  layarSiap();
}

async function segarkanPilihanHalte() {
  const jenis = el.form.querySelector('input[name=jenis_tap]:checked')?.value;
  if (jenis === 'KELUAR' && kartuAktif?.jenis_tap === 'MASUK') {
    try {
      const qs = new URLSearchParams({ kartu: kartuAktif.id_kartu, jenis: 'KELUAR' });
      const ref = await api('/api/operator/referensi?' + qs);
      renderPilihanHalte(ref.koridor, ref.halte, `Pilih halte (${kartuAktif.nama_koridor})`);
      return;
    } catch {
      // Fallback jika gagal memanggil filter endpoint
    }
  }
  renderPilihanHalte(daftarKoridor, semuaHalte, 'Pilih halte');
}

async function muatReferensi() {
  const ref = await api('/api/operator/referensi');
  daftarKartu = ref.kartu;
  daftarKoridor = ref.koridor;
  semuaHalte = ref.halte;
  $('#daftar-kartu').innerHTML = ref.kartu.map(id => `<option value="${esc(id)}">`).join('');
  namaHalte = Object.fromEntries(ref.halte.map(h => [h.id_halte, h.nama_halte]));
  renderPilihanHalte(ref.koridor, ref.halte, 'Pilih halte');
  const tersimpan = ambilHalte();
  if (namaHalte[tersimpan]) el.halte.value = tersimpan;
  layarSiap();
}

/* ---------- Info kartu (saldo + tap terakhir) ---------- */
function normalisasiKartu(nilai) {
  const t = String(nilai || '').trim().toUpperCase();
  if (/^\d{1,4}$/.test(t)) return 'KT' + t.padStart(4, '0');
  return t;
}

function aturTombolJenis(wajib) {
  const rMasuk = el.form.querySelector('input[name=jenis_tap][value=MASUK]');
  const rKeluar = el.form.querySelector('input[name=jenis_tap][value=KELUAR]');
  if (wajib === 'MASUK') {
    rMasuk.disabled = false;
    rKeluar.disabled = true;
    rMasuk.checked = true;
  } else if (wajib === 'KELUAR') {
    rMasuk.disabled = true;
    rKeluar.disabled = false;
    rKeluar.checked = true;
  } else {
    rMasuk.disabled = false;
    rKeluar.disabled = false;
  }
}

let permintaanKartu = 0;
async function periksaKartu() {
  const id = normalisasiKartu(el.kartu.value);
  el.infoKartu.className = 'hint';
  if (!POLA_KARTU.test(id)) {
    kartuAktif = null;
    aturTombolJenis(null);
    tampilkanKartu(null);
    el.infoKartu.textContent = 'Ketik ID kartu (contoh KT0012 atau cukup 12), atau pilih kartu acak.';
    el.saranJenis.className = 'hint';
    el.saranJenis.textContent = 'MASUK gratis, tarif Rp 5.000 dipotong saat KELUAR di koridor yang sama.';
    segarkanPilihanHalte();
    return;
  }
  const nomor = ++permintaanKartu;
  try {
    const { kartu } = await api('/api/operator/kartu/' + id);
    if (nomor !== permintaanKartu) return;
    kartuAktif = kartu;
    tampilkanKartu(kartu.id_kartu, kartu.saldo);
    el.infoKartu.className = 'hint ok';
    if (kartu.id_tap) {
      el.infoKartu.textContent = `Tap terakhir: ${kartu.jenis_tap} di ${kartu.nama_halte} (${kartu.nama_koridor}), ${formatWaktu(kartu.waktu_tap)}.`;
      const wajib = kartu.jenis_tap === 'MASUK' ? 'KELUAR' : 'MASUK';
      aturTombolJenis(wajib);
      el.saranJenis.className = 'hint saran';
      el.saranJenis.textContent = wajib === 'KELUAR'
        ? `Wajib KELUAR di ${kartu.nama_koridor} (tarif Rp 5.000 dipotong saat keluar). Tombol MASUK dinonaktifkan.`
        : `Wajib MASUK karena tap terakhir kartu ini ${kartu.jenis_tap}. Tombol KELUAR dinonaktifkan.`;
    } else {
      el.infoKartu.textContent = 'Kartu terdaftar dan belum pernah dipakai.';
      aturTombolJenis('MASUK');
      el.saranJenis.className = 'hint saran';
      el.saranJenis.textContent = 'Kartu baru wajib tap MASUK terlebih dahulu. Tombol KELUAR dinonaktifkan.';
    }
    await segarkanPilihanHalte();
  } catch (err) {
    if (nomor !== permintaanKartu) return;
    kartuAktif = null;
    aturTombolJenis(null);
    tampilkanKartu(null);
    el.infoKartu.className = 'hint gagal';
    el.infoKartu.textContent = err.message;
    segarkanPilihanHalte();
  }
}

/* ---------- Daftar tap terbaru ---------- */
async function muatTerbaru(idBaru = null) {
  const wadah = $('#daftar-terbaru');
  try {
    const { tap, sumber } = await api('/api/operator/tap-terbaru');
    $('#sumber-terbaru').textContent = `8 tap terakhir · dibaca dari ${sumber.label}`;
    wadah.innerHTML = tap.length ? `<div class="tap-list">${tap.map(t => `
      <div class="tap-item ${t.id_tap === idBaru ? 'baru' : ''}">
        <div class="metric-icon ${t.jenis_tap === 'MASUK' ? 'green' : 'red'}">${icon(t.jenis_tap === 'MASUK' ? 'in' : 'out', 'sm')}</div>
        <div class="tap-info"><strong>${esc(t.id_tap)} · ${esc(t.id_kartu)}</strong>
          <small>${esc(t.nama_halte)} · ${esc(jamSaja(t.waktu_tap))}</small></div>
        ${badgeJenis(t.jenis_tap)}
      </div>`).join('')}</div>` : kosong('Belum ada tap.');
  } catch (err) {
    wadah.innerHTML = `<div class="panel-body">${callout('error', `<p>${esc(err.message)}</p>`)}</div>`;
  }
}

/* ---------- Struk ---------- */
function tampilkanStruk(t, sumber) {
  $('#panel-struk').hidden = false;
  $('#struk-sumber').innerHTML = chipSumber(sumber, 'Ditulis ke');
  const teksTarif = t.tarif > 0 ? `- ${rupiah(t.tarif)}` : 'Rp 0 (dibayar saat keluar)';
  $('#struk').innerHTML = `<dl class="detail-list">
    <div><dt>ID Tap</dt><dd>${esc(t.id_tap)}</dd></div>
    <div><dt>ID Kartu</dt><dd>${esc(t.id_kartu)}</dd></div>
    <div><dt>Jenis</dt><dd>${badgeJenis(t.jenis_tap)}</dd></div>
    <div><dt>Halte</dt><dd>${esc(t.id_halte)} · ${esc(t.nama_halte)}</dd></div>
    <div><dt>Koridor</dt><dd>${esc(t.nama_koridor)}</dd></div>
    <div><dt>Waktu tap</dt><dd>${esc(formatWaktu(t.waktu_tap))}</dd></div>
    <div><dt>Tarif</dt><dd>${esc(teksTarif)}</dd></div>
    <div><dt>Saldo akhir</dt><dd>${esc(rupiah(t.saldo))}</dd></div>
  </dl>`;
}

/* ---------- Proses tap ---------- */
async function prosesTap(e) {
  e.preventDefault();
  if (sedangTap) return;
  const idKartu = normalisasiKartu(el.kartu.value);
  const idHalte = el.halte.value;
  const jenis = el.form.querySelector('input[name=jenis_tap]:checked')?.value;

  if (!idHalte) { el.halte.focus(); return toast('Pilih halte terlebih dahulu.', 'error'); }
  if (!POLA_KARTU.test(idKartu)) { el.kartu.focus(); return toast('ID kartu harus berformat KT0001.', 'error'); }
  el.kartu.value = idKartu;

  sedangTap = true;
  clearTimeout(timerReset);
  el.tombol.disabled = true;
  el.kartuVisual.classList.add('menempel');
  layarReader('proses', 'MEMBACA…', idKartu);

  try {
    const [{ tap, sumber }] = await Promise.all([
      api('/api/operator/tap', {
        method: 'POST',
        body: { id_kartu: idKartu, id_halte: idHalte, jenis_tap: jenis }
      }),
      // Jeda singkat agar animasi kartu menempel & status MEMBACA terlihat jelas.
      new Promise(r => setTimeout(r, 650))
    ]);
    layarReader('ok', `${tap.jenis_tap} ✓`, `${tap.id_tap} · ${jamSaja(tap.waktu_tap)}`);
    tampilkanKartu(tap.id_kartu, tap.saldo);
    tampilkanStruk(tap, sumber);
    toast(tap.tarif > 0
      ? `Tap ${tap.jenis_tap} tersimpan (${tap.id_tap}). Saldo dipotong ${rupiah(tap.tarif)}.`
      : `Tap ${tap.jenis_tap} tersimpan sebagai ${tap.id_tap}.`);
    muatTerbaru(tap.id_tap);
    periksaKartu();
  } catch (err) {
    layarReader('gagal', 'GAGAL', err.message);
    toast(err.message, 'error');
    if (err.status === 503) cekLayanan();
  } finally {
    sedangTap = false;
    el.tombol.disabled = !layananTersedia;
    setTimeout(() => el.kartuVisual.classList.remove('menempel'), 1400);
    timerReset = setTimeout(layarSiap, 4500);
  }
}

/* ---------- Simulasi beruntun ---------- */
async function kirimAcak(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const jumlah = Number(form.jumlah.value);
  if (!Number.isInteger(jumlah) || jumlah < 1 || jumlah > 200) return toast('Jumlah tap harus 1 sampai 200.', 'error');
  const tombol = form.querySelector('button');
  tombol.disabled = true;
  try {
    const h = await api('/api/operator/tap-acak', { method: 'POST', body: { jumlah } });
    $('#hasil-acak').textContent = `${h.jumlah} tap dibuat di ${h.sumber.label}: ${h.pertama} sampai ${h.terakhir}.`;
    toast(`${h.jumlah} tap acak tersimpan.`);
    muatTerbaru(h.terakhir);
  } catch (err) {
    toast(err.message, 'error');
    if (err.status === 503) cekLayanan();
  } finally {
    tombol.disabled = false;
  }
}

/* ---------- Mulai ---------- */
let timerKartu;
async function mulai() {
  await pasangLayout();
  tampilkanKartu(null);

  el.form.addEventListener('submit', prosesTap);
  $('#form-acak').addEventListener('submit', kirimAcak);
  el.halte.addEventListener('change', () => { simpanHalte(el.halte.value); layarSiap(); });
  el.form.querySelectorAll('input[name=jenis_tap]').forEach(r => r.addEventListener('change', segarkanPilihanHalte));
  el.kartu.addEventListener('input', () => { clearTimeout(timerKartu); timerKartu = setTimeout(periksaKartu, 250); });
  el.kartu.addEventListener('blur', () => {
    const n = normalisasiKartu(el.kartu.value);
    if (n !== el.kartu.value.trim()) { el.kartu.value = n; periksaKartu(); }
  });
  $('#kartu-acak').addEventListener('click', () => {
    if (!daftarKartu.length) return;
    el.kartu.value = daftarKartu[Math.floor(Math.random() * daftarKartu.length)];
    periksaKartu();
  });
  $('#muat-ulang').addEventListener('click', () => muatTerbaru());

  try {
    await muatReferensi();
  } catch (err) {
    $('#status-layanan').innerHTML = callout('error', `<p>${esc(err.message)}</p>`);
  }
  await cekLayanan();
  muatTerbaru();
  setInterval(cekLayanan, 10000);
}

mulai().catch(err => console.error(err));
