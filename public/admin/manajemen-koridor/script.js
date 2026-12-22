/* Manajemen Koridor: tambah, ubah, hapus. Tulis ke primary. */
import { $, esc, api, toast, num, bukaModal, tutupModal, konfirmasi, sibuk, callout, chipSumber, memuat } from '/shared/js/core.js';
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
    ['ID Koridor', 'Nama Koridor', { label: 'Jumlah Halte', kelas: 'num' }, 'Aksi'],
    hasil.map(k => [
      `<strong>${esc(k.id_koridor)}</strong>`,
      esc(k.nama_koridor),
      { html: num(k.jumlah_halte), kelas: 'num' },
      aksiBaris(k.id_koridor)
    ]),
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
  $('#cari').addEventListener('input', tampilkan);
  $('#tabel').addEventListener('click', e => {
    const b = e.target.closest('[data-aksi]');
    if (!b) return;
    const item = data.find(k => k.id_koridor === b.dataset.id);
    if (b.dataset.aksi === 'ubah') bukaForm(item);
    if (b.dataset.aksi === 'hapus') hapus(item);
  });
  muat();
}

mulai().catch(err => console.error(err));
