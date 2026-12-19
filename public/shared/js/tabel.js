/* =============================================================
   Tabel data dan paginasi.
   ============================================================= */
import { esc, icon, kosong, num } from './core.js';

/**
 * @param {Array<string|{label:string,kelas?:string}>} kolom judul kolom
 * @param {Array<Array<string|{html:string,kelas?:string}>>} baris isi sel (HTML yang sudah di-escape)
 */
export function tabel(kolom, baris, { kelasWrap = '', kelasBaris = () => '', pesanKosong } = {}) {
  if (!baris.length) return kosong(pesanKosong);
  const th = kolom.map(k => typeof k === 'string'
    ? `<th scope="col">${esc(k)}</th>`
    : `<th scope="col" class="${k.kelas || ''}">${esc(k.label)}</th>`).join('');
  const tr = baris.map((b, i) => `<tr class="${kelasBaris(i)}">${b.map(sel => typeof sel === 'object' && sel !== null
    ? `<td class="${sel.kelas || ''}">${sel.html}</td>`
    : `<td>${sel}</td>`).join('')}</tr>`).join('');
  return `<div class="table-wrap ${kelasWrap}"><table class="data-table"><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></div>`;
}

/* Footer paginasi. Tombol memakai atribut data-hal="nomor". */
export function paginasi({ halaman, ukuran, total }) {
  const jumlahHal = Math.max(1, Math.ceil(total / ukuran));
  const awal = total ? (halaman - 1) * ukuran + 1 : 0;
  const akhir = Math.min(halaman * ukuran, total);
  return `<div class="table-footer">
    <span>Menampilkan ${num(awal)}–${num(akhir)} dari ${num(total)} data</span>
    <div class="actions">
      <button type="button" class="btn small" data-hal="${halaman - 1}" ${halaman <= 1 ? 'disabled' : ''}>${icon('left', 'sm')}Sebelumnya</button>
      <span>${num(halaman)} / ${num(jumlahHal)}</span>
      <button type="button" class="btn small" data-hal="${halaman + 1}" ${halaman >= jumlahHal ? 'disabled' : ''}>Berikutnya${icon('right', 'sm')}</button>
    </div></div>`;
}

export const aksiBaris = (id, { bisaHapus = true } = {}) => `<div class="table-actions">
  <button type="button" data-aksi="ubah" data-id="${esc(id)}" title="Ubah" aria-label="Ubah ${esc(id)}">${icon('edit', 'sm')}</button>
  <button type="button" class="delete" data-aksi="hapus" data-id="${esc(id)}" title="Hapus" aria-label="Hapus ${esc(id)}" ${bisaHapus ? '' : 'disabled'}>${icon('trash', 'sm')}</button>
</div>`;
