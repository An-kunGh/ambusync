/* Manajemen Koridor: tambah, ubah, hapus, dan tambah banyak halte sekaligus. Tulis ke primary. */
import { $, esc, icon, api, toast, num, bukaModal, tutupModal, konfirmasi, sibuk, callout, chipSumber, memuat, opsi } from '/shared/js/core.js';
import { pasangLayout } from '/shared/js/layout.js';
import { tabel, aksiBaris } from '/shared/js/tabel.js';

let data = [];
let halteData = [];

const warnaRute = ['#245cf5', '#087c50', '#df7b24', '#9b57c8'];

const posisiHalte = {
  1: [[70,92],[122,126],[168,142],[218,158],[278,176],[340,184],[410,188],[482,204],[550,230],[626,268]],
  2: [[682,74],[632,112],[580,132],[522,154],[462,174],[402,200],[338,224],[278,246],[220,278],[154,310]],
  3: [[660,54],[590,88],[512,104],[444,118],[382,150],[328,172],[260,202],[198,218],[140,250],[82,286]],
  4: [[106,66],[158,94],[208,124],[262,146],[318,158],[376,182],[430,210],[486,238],[548,270],[626,308]]
};

function renderPeta() {
  const legend = $('#legend-rute');
  if (!legend) return;

  const koridorAktif = data.slice(0, 4);
  legend.innerHTML = koridorAktif.map((k, i) => `
    <div class="legend-item">
      <span class="legend-color" style="background:${warnaRute[i]}"></span>
      <div class="legend-text">
        <strong>${esc(k.nama_koridor)}</strong>
        <span>${num(k.jumlah_halte)} titik pemberhentian</span>
      </div>
    </div>
  `).join('');

  const stops = $('#map-stops');
  stops.innerHTML = '';
  koridorAktif.forEach((k, i) => {
    const nomorRute = i + 1;
    const halteKoridor = halteData.filter(h => h.id_koridor === k.id_koridor).slice(0, 10);
    halteKoridor.forEach((h, j) => {
      const posisi = posisiHalte[nomorRute][j];
      if (!posisi) return;
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', posisi[0]);
      circle.setAttribute('cy', posisi[1]);
      circle.setAttribute('r', j === 0 || j === halteKoridor.length - 1 ? '6' : '4.5');
      circle.setAttribute('class', `halte-dot route-${nomorRute}`);
      const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      title.textContent = `${h.nama_halte} · ${k.nama_koridor}`;
      circle.appendChild(title);
      stops.appendChild(circle);
    });
  });
}

function tampilkan() {
  const q = $('#cari').value.trim().toLowerCase();
  const hasil = data.filter(k => `${k.id_koridor} ${k.nama_koridor}`.toLowerCase().includes(q));
  $('#tabel').innerHTML = tabel(
    ['ID', 'Nama Koridor', { label: 'Halte', kelas: 'num' }, 'Aksi'],
    hasil.map(k => {
      const idx = data.indexOf(k);
      const dot = idx >= 0 && idx < 4 ? `<span class="koridor-dot" style="background:${warnaRute[idx]}"></span>` : '';
      const aksi = `<div class="table-actions">
        <button type="button" class="add-multi" data-aksi="tambah-halte" data-id="${esc(k.id_koridor)}" title="Tambah banyak halte ke ${esc(k.nama_koridor)}">${icon('plus', 'sm')}<span>Halte</span></button>
        <button type="button" data-aksi="ubah" data-id="${esc(k.id_koridor)}" title="Ubah" aria-label="Ubah ${esc(k.id_koridor)}">${icon('edit', 'sm')}</button>
        <button type="button" class="delete" data-aksi="hapus" data-id="${esc(k.id_koridor)}" title="Hapus" aria-label="Hapus ${esc(k.id_koridor)}">${icon('trash', 'sm')}</button>
      </div>`;
      return [
        `<span class="id-chip">${esc(k.id_koridor)}</span>`,
        `<span class="koridor-nama">${dot}<strong>${esc(k.nama_koridor)}</strong></span>`,
        { html: `<a class="count-pill" href="/admin/manajemen-halte/?koridor=${encodeURIComponent(k.id_koridor)}" title="Lihat halte di koridor ini">${num(k.jumlah_halte)} halte</a>`, kelas: 'num' },
        aksi
      ];
    }),
    { pesanKosong: 'Tidak ada koridor yang cocok.' }
  );
}

async function muat() {
  $('#tabel').innerHTML = memuat();
  try {
    const [r, rh] = await Promise.all([
      api('/api/admin/koridor'),
      api('/api/admin/halte')
    ]);
    data = r.data;
    halteData = rh.data;
    $('#sumber').innerHTML = chipSumber(r.sumber);
    $('#peringatan').innerHTML = r.sumber.peran === 'baca'
      ? callout('warning', '<p>Primary tidak dapat dihubungi. Data ditampilkan dari replica dan tidak dapat diubah.</p>') : '';
    renderPeta();
    tampilkan();
  } catch (err) {
    $('#tabel').innerHTML = `<div class="panel-body">${callout('error', `<p>${esc(err.message)}</p>`)}</div>`;
  }
}

function bukaForm(item = null) {
  const m = bukaModal(item ? `Ubah Koridor ${item.id_koridor}` : 'Tambah Koridor', `
    <form id="form-koridor" class="form-grid" novalidate>
      <div class="field full"><label for="id">ID koridor</label>
        <input id="id" value="${esc(item ? item.id_koridor : 'Otomatis (KRxxxx)')}" readonly></div>
      <div class="field full"><label for="nama_koridor">Nama koridor *</label>
        <input id="nama_koridor" name="nama_koridor" maxlength="50" required value="${esc(item?.nama_koridor || '')}" placeholder="contoh: Koridor 5 Ngaliyan - Simpang Lima"></div>
      <div class="form-footer full">
        <button type="button" class="btn" data-tutup-modal>Batal</button>
        <button type="submit" class="btn primary">Simpan</button>
      </div>
    </form>`);
  const form = $('#form-koridor', m);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const nama = form.nama_koridor.value.trim();
    if (!nama) return toast('Nama koridor wajib diisi.', 'error');
    const tombol = form.querySelector('[type=submit]');
    sibuk(tombol, true, 'Menyimpan…');
    try {
      const body = { nama_koridor: nama };
      const r = item
        ? await api(`/api/admin/koridor/${item.id_koridor}`, { method: 'PUT', body })
        : await api('/api/admin/koridor', { method: 'POST', body });
      tutupModal();
      toast(item ? 'Koridor diperbarui.' : `Koridor ${r.data.id_koridor} ditambahkan.`);
      muat();
    } catch (err) {
      toast(err.message, 'error');
      sibuk(tombol, false);
    }
  });
}

function bukaFormBanyakHalte(koridorAwal = null) {
  if (!data.length) return toast('Belum ada koridor. Tambahkan koridor terlebih dahulu.', 'error');
  const m = bukaModal('Tambah Banyak Halte', `
    <form id="form-bulk-halte" class="form-grid" novalidate>
      <div class="field full">
        <label for="bulk_koridor">Pilih koridor *</label>
        <select id="bulk_koridor" name="id_koridor" required>
          ${opsi(data.map(k => [k.id_koridor, `${k.id_koridor} · ${k.nama_koridor} (${k.jumlah_halte} halte)`]), koridorAwal?.id_koridor || '', 'Pilih koridor')}
        </select>
      </div>
      <div class="field full">
        <label for="bulk_nama">Daftar nama halte (satu halte per baris) *</label>
        <textarea id="bulk_nama" name="nama_halte" rows="7" placeholder="Halte Simpang Lima&#10;Halte Pandanaran&#10;Halte Tugu Muda&#10;Halte Balai Kota"></textarea>
        <div class="bulk-meta">
          <span class="hint">Tekan Enter untuk memisahkan tiap nama halte (maks. 50 sekaligus).</span>
          <span class="bulk-count" id="bulk-count">0 halte</span>
        </div>
      </div>
      <div class="form-footer full">
        <button type="button" class="btn" data-tutup-modal>Batal</button>
        <button type="submit" class="btn primary">Simpan Semua Halte</button>
      </div>
    </form>`);
  const form = $('#form-bulk-halte', m);
  const textarea = $('#bulk_nama', m);
  const counter = $('#bulk-count', m);
  const ambilDaftar = () => textarea.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);

  textarea.addEventListener('input', () => {
    const n = ambilDaftar().length;
    counter.textContent = `${n} halte`;
    counter.classList.toggle('warn', n > 50);
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const idKoridor = form.id_koridor.value;
    const daftar = ambilDaftar();
    if (!idKoridor) return toast('Pilih koridor terlebih dahulu.', 'error');
    if (!daftar.length) return toast('Masukkan minimal satu nama halte.', 'error');
    if (daftar.length > 50) return toast('Maksimal 50 halte sekaligus.', 'error');

    const tombol = form.querySelector('[type=submit]');
    sibuk(tombol, true, `Menyimpan ${daftar.length} halte…`);
    try {
      const r = await api('/api/admin/halte/bulk', {
        method: 'POST',
        body: { id_koridor: idKoridor, nama_halte: daftar }
      });
      tutupModal();
      toast(`${r.jumlah} halte berhasil ditambahkan ke ${r.koridor.nama_koridor}.`);
      muat();
    } catch (err) {
      toast(err.message, 'error');
      sibuk(tombol, false);
    }
  });
}

async function hapus(item) {
  const ok = await konfirmasi({
    judul: 'Hapus koridor',
    pesan: `Hapus <strong>${esc(item.id_koridor)} · ${esc(item.nama_koridor)}</strong>? Koridor yang masih memiliki halte tidak dapat dihapus.`,
    label: 'Hapus'
  });
  if (!ok) return;
  try {
    await api(`/api/admin/koridor/${item.id_koridor}`, { method: 'DELETE' });
    toast('Koridor dihapus.');
    muat();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function mulai() {
  await pasangLayout();
  $('#tambah').addEventListener('click', () => bukaForm());
  $('#tambah-halte-bulk').addEventListener('click', () => bukaFormBanyakHalte());
  $('#cari').addEventListener('input', tampilkan);
  $('#tabel').addEventListener('click', e => {
    const b = e.target.closest('[data-aksi]');
    if (!b) return;
    const item = data.find(k => k.id_koridor === b.dataset.id);
    if (b.dataset.aksi === 'tambah-halte') bukaFormBanyakHalte(item);
    if (b.dataset.aksi === 'ubah') bukaForm(item);
    if (b.dataset.aksi === 'hapus') hapus(item);
  });
  muat();
}

mulai().catch(err => console.error(err));
