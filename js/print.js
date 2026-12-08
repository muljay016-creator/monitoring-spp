/**
 * Modul Preview & Cetak Langsung di Dalam Aplikasi (In-App Print)
 * -----------------------------------------------------------------
 * Menggunakan modal Print Preview + elemen #print-section + @media print CSS.
 * TIDAK PERNAH membuka tab baru (window.open).
 */

import {
  escapeHtml,
  formatBulanLabel,
  formatRupiah,
  formatTanggal,
  terbilangRupiah,
} from "./utils.js";

/**
 * Merender HTML Kwitansi Pembayaran SPP (ukuran proporsional A5 / setengah A4)
 */
export function buildKwitansiHtml({ transaksi, tagihan, lembaga }) {
  const nominalBayar = Number(transaksi.nominal_bayar) || 0;
  const sisaTagihan = Number(tagihan?.sisa_tagihan ?? 0);
  const nominalTagihan = Number(tagihan?.nominal_tagihan ?? nominalBayar);
  const statusTagihan = tagihan?.status || (sisaTagihan === 0 ? "Lunas" : "Cicilan");
  const kota = lembaga?.kota || "Indonesia";
  const tanggalCetak = formatTanggal(transaksi.tanggal_bayar || new Date(), true);

  return `
    <div class="print-receipt-box rounded-sm">
      <!-- Kop Lembaga -->
      <div class="flex items-start justify-between gap-4 pb-3 border-b-2 border-slate-800">
        <div>
          <h2 class="text-base font-extrabold uppercase tracking-wide text-slate-900">${escapeHtml(lembaga.nama_lembaga)}</h2>
          <p class="text-[11px] text-slate-600 mt-0.5">${escapeHtml(lembaga.alamat_lembaga)}</p>
          <p class="text-[11px] text-slate-600">Telp: ${escapeHtml(lembaga.no_telp || "-")}</p>
        </div>
        <div class="text-right shrink-0">
          <span class="inline-block border border-slate-800 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-900">
            KWITANSI PEMBAYARAN SPP
          </span>
          <p class="text-[11px] font-mono font-bold text-slate-800 mt-1.5">No: ${escapeHtml(transaksi.no_kwitansi)}</p>
        </div>
      </div>

      <!-- Identitas & Detail Pembayaran -->
      <div class="grid grid-cols-2 gap-x-6 gap-y-2 py-4 text-xs">
        <div class="space-y-1.5">
          <div class="flex">
            <span class="w-28 text-slate-500 shrink-0">NIS</span>
            <span class="font-mono font-semibold text-slate-900">: ${escapeHtml(transaksi.nis)}</span>
          </div>
          <div class="flex">
            <span class="w-28 text-slate-500 shrink-0">Nama Santri</span>
            <span class="font-bold text-slate-900">: ${escapeHtml(transaksi.nama_santri)}</span>
          </div>
          <div class="flex">
            <span class="w-28 text-slate-500 shrink-0">Jenjang / Kelas</span>
            <span class="font-medium text-slate-800">: ${escapeHtml(transaksi.jenjang_kelas)}</span>
          </div>
          <div class="flex">
            <span class="w-28 text-slate-500 shrink-0">Bulan Tagihan</span>
            <span class="font-semibold text-slate-900">: ${escapeHtml(formatBulanLabel(transaksi.bulan))}</span>
          </div>
        </div>

        <div class="space-y-1.5">
          <div class="flex">
            <span class="w-28 text-slate-500 shrink-0">Tanggal Bayar</span>
            <span class="font-medium text-slate-900">: ${escapeHtml(formatTanggal(transaksi.tanggal_bayar, true))}</span>
          </div>
          <div class="flex">
            <span class="w-28 text-slate-500 shrink-0">Metode Bayar</span>
            <span class="font-semibold text-slate-900">: ${escapeHtml(transaksi.metode_bayar)}</span>
          </div>
          <div class="flex">
            <span class="w-28 text-slate-500 shrink-0">Status Tagihan</span>
            <span class="font-bold text-slate-900">: ${escapeHtml(statusTagihan)}</span>
          </div>
          <div class="flex">
            <span class="w-28 text-slate-500 shrink-0">Petugas</span>
            <span class="font-medium text-slate-800">: ${escapeHtml(transaksi.petugas || "-")}</span>
          </div>
        </div>
      </div>

      <!-- Ringkasan Nominal -->
      <div class="border border-slate-300 bg-slate-50 p-3.5 rounded-sm space-y-2 text-xs">
        <div class="flex items-center justify-between">
          <span class="text-slate-600">Nominal Tagihan SPP (${escapeHtml(formatBulanLabel(transaksi.bulan))})</span>
          <span class="font-semibold text-slate-800">${escapeHtml(formatRupiah(nominalTagihan))}</span>
        </div>
        <div class="flex items-center justify-between text-sm border-y border-slate-200 py-2">
          <span class="font-bold text-slate-900 uppercase">Nominal Dibayar</span>
          <span class="font-extrabold text-emerald-700 text-base">${escapeHtml(formatRupiah(nominalBayar))}</span>
        </div>
        <div class="flex items-center justify-between">
          <span class="text-slate-600">Terbilang</span>
          <span class="italic font-medium text-slate-800 text-right">${escapeHtml(terbilangRupiah(nominalBayar))}</span>
        </div>
        <div class="flex items-center justify-between">
          <span class="text-slate-600">Sisa Tagihan Periode Ini</span>
          <span class="font-bold ${sisaTagihan > 0 ? "text-rose-700" : "text-emerald-700"}">${escapeHtml(formatRupiah(sisaTagihan))}</span>
        </div>
        ${
          transaksi.catatan
            ? `<div class="pt-1 text-[11px] text-slate-600 border-t border-slate-200">Catatan: ${escapeHtml(transaksi.catatan)}</div>`
            : ""
        }
      </div>

      <!-- Kolom Tanda Tangan -->
      <div class="mt-6 flex items-end justify-between text-xs">
        <div class="text-[10px] text-slate-500 max-w-xs">
          <p>Kwitansi ini merupakan bukti pembayaran resmi yang sah.</p>
          <p>Simpan dokumen ini untuk keperluan administrasi pondok.</p>
        </div>
        <div class="text-center min-w-[180px]">
          <p class="text-slate-700">${escapeHtml(kota)}, ${escapeHtml(tanggalCetak)}</p>
          <p class="text-slate-600 mt-0.5">Bendahara,</p>
          <div class="h-14"></div>
          <p class="font-bold text-slate-900 underline underline-offset-4">${escapeHtml(lembaga.nama_bendahara || "Bendahara")}</p>
        </div>
      </div>
    </div>
  `;
}

/**
 * Merender HTML Rekap Laporan Bulanan / Per Kelas siap cetak / PDF
 */
export function buildRekapLaporanHtml({ rows, filters, lembaga }) {
  const totalTagihan = rows.reduce((sum, r) => sum + (Number(r.nominal_tagihan) || 0), 0);
  const totalTerbayar = rows.reduce((sum, r) => sum + (Number(r.total_terbayar) || 0), 0);
  const totalSisa = rows.reduce((sum, r) => sum + (Number(r.sisa_tagihan) || 0), 0);
  const lunasCount = rows.filter((r) => r.status === "Lunas").length;
  const pctLunas = rows.length ? Math.round((lunasCount / rows.length) * 100) : 0;

  const bulanText = filters.bulan ? formatBulanLabel(filters.bulan) : "Semua Bulan";
  const kelasText = filters.kelas || "Semua Jenjang / Kelas";
  const statusText = filters.status || "Semua Status";
  const kota = lembaga?.kota || "Indonesia";
  const tanggalCetak = formatTanggal(new Date(), true);

  const bodyRows = rows.length
    ? rows
        .map(
          (r, i) => `
          <tr>
            <td class="text-center">${i + 1}</td>
            <td class="font-mono">${escapeHtml(r.nis)}</td>
            <td class="font-medium">${escapeHtml(r.nama_santri)}</td>
            <td>${escapeHtml(r.jenjang_kelas)}</td>
            <td>${escapeHtml(formatBulanLabel(r.bulan))}</td>
            <td class="text-right">${escapeHtml(formatRupiah(r.nominal_tagihan))}</td>
            <td class="text-right">${escapeHtml(formatRupiah(r.total_terbayar))}</td>
            <td class="text-right font-semibold">${escapeHtml(formatRupiah(r.sisa_tagihan))}</td>
            <td class="text-center font-semibold">${escapeHtml(r.status)}</td>
          </tr>
        `
        )
        .join("")
    : `<tr><td colspan="9" class="text-center py-6 text-slate-500">Tidak ada data tagihan untuk filter yang dipilih.</td></tr>`;

  return `
    <div class="space-y-4 text-slate-900">
      <!-- Kop Lembaga -->
      <div class="border-b-2 border-slate-800 pb-3 flex items-start justify-between gap-4">
        <div>
          <h2 class="text-base font-extrabold uppercase tracking-wide">${escapeHtml(lembaga.nama_lembaga)}</h2>
          <p class="text-[11px] text-slate-600">${escapeHtml(lembaga.alamat_lembaga)} • Telp: ${escapeHtml(lembaga.no_telp || "-")}</p>
        </div>
        <div class="text-right text-[11px] text-slate-600">
          <p class="font-bold text-slate-900 uppercase">Rekapitulasi Pembayaran SPP</p>
          <p>Dicetak: ${escapeHtml(tanggalCetak)}</p>
        </div>
      </div>

      <!-- Meta Filter -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] bg-slate-50 border border-slate-300 p-2.5">
        <div><span class="text-slate-500">Periode:</span> <strong>${escapeHtml(bulanText)}</strong></div>
        <div><span class="text-slate-500">Kelas:</span> <strong>${escapeHtml(kelasText)}</strong></div>
        <div><span class="text-slate-500">Status:</span> <strong>${escapeHtml(statusText)}</strong></div>
        <div><span class="text-slate-500">Kelunasan:</span> <strong>${lunasCount}/${rows.length} (${pctLunas}%)</strong></div>
      </div>

      <!-- Tabel Rekap -->
      <table class="print-report-table">
        <thead>
          <tr>
            <th class="w-8 text-center">No</th>
            <th>NIS</th>
            <th>Nama Santri</th>
            <th>Jenjang / Kelas</th>
            <th>Bulan</th>
            <th class="text-right">Nominal SPP</th>
            <th class="text-right">Terbayar</th>
            <th class="text-right">Sisa Tagihan</th>
            <th class="text-center">Status</th>
          </tr>
        </thead>
        <tbody>
          ${bodyRows}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="5" class="text-right uppercase">Total Keseluruhan</td>
            <td class="text-right">${escapeHtml(formatRupiah(totalTagihan))}</td>
            <td class="text-right text-emerald-800">${escapeHtml(formatRupiah(totalTerbayar))}</td>
            <td class="text-right text-rose-800">${escapeHtml(formatRupiah(totalSisa))}</td>
            <td class="text-center">${pctLunas}% Lunas</td>
          </tr>
        </tfoot>
      </table>

      <!-- Tanda Tangan -->
      <div class="pt-4 flex justify-end text-xs">
        <div class="text-center min-w-[200px]">
          <p>${escapeHtml(kota)}, ${escapeHtml(tanggalCetak)}</p>
          <p class="mt-0.5 text-slate-600">Mengetahui, Bendahara</p>
          <div class="h-14"></div>
          <p class="font-bold underline underline-offset-4">${escapeHtml(lembaga.nama_bendahara || "Bendahara")}</p>
        </div>
      </div>
    </div>
  `;
}

/**
 * Membuka modal Print Preview di dalam aplikasi dan menyinkronkan ke #print-section
 */
export function openPrintPreview({ title, html, receiptOptions = [], onSelectReceipt = null }) {
  const modal = document.getElementById("print-preview-modal");
  const titleEl = document.getElementById("print-preview-title");
  const paperEl = document.getElementById("print-preview-paper");
  const printSection = document.getElementById("print-section");
  const selector = document.getElementById("print-receipt-selector");

  titleEl.textContent = title;
  paperEl.innerHTML = html;
  printSection.innerHTML = html;

  if (receiptOptions.length > 1 && onSelectReceipt) {
    selector.innerHTML = receiptOptions
      .map(
        (opt, idx) =>
          `<option value="${escapeHtml(opt.no_kwitansi)}" ${idx === 0 ? "selected" : ""}>${escapeHtml(opt.no_kwitansi)} — ${escapeHtml(formatRupiah(opt.nominal_bayar))} (${escapeHtml(formatTanggal(opt.tanggal_bayar))})</option>`
      )
      .join("");
    selector.classList.remove("hidden");
    selector.onchange = () => {
      const updatedHtml = onSelectReceipt(selector.value);
      if (updatedHtml) {
        paperEl.innerHTML = updatedHtml;
        printSection.innerHTML = updatedHtml;
      }
    };
  } else {
    selector.classList.add("hidden");
    selector.onchange = null;
  }

  modal.classList.remove("hidden");
}

/**
 * Menjalankan dialog print browser langsung pada #print-section (tanpa window.open)
 */
export function executeInAppPrint() {
  const paperEl = document.getElementById("print-preview-paper");
  const printSection = document.getElementById("print-section");
  if (paperEl && printSection) {
    printSection.innerHTML = paperEl.innerHTML;
  }
  window.print();
}
