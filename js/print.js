/**
 * Modul Pengingat WhatsApp (Template Engine, Link Builder, & Tracking)
 */

import { formatBulanLabel, formatRupiah, normalizeWaNumber } from "./utils.js";

/**
 * Mengisi variabel dinamis pada template pesan WA:
 * {nama_wali}, {nama_santri}, {nis}, {jenjang_kelas}, {bulan}, {rincian_tagihan}, {total_tagihan}
 */
export function renderWaMessage(templateText, tagihan, santri) {
  const namaWali = santri?.nama_wali || "Bapak/Ibu Wali Santri";
  const namaSantri = tagihan?.nama_santri || santri?.nama || "-";
  const nis = tagihan?.nis || santri?.nis || "-";
  const kelas = tagihan?.jenjang_kelas || santri?.jenjang_kelas || "-";
  const bulanLabel = formatBulanLabel(tagihan?.bulan);

  const nominal = Number(tagihan?.nominal_tagihan) || 0;
  const terbayar = Number(tagihan?.total_terbayar) || 0;
  const sisa = Number(tagihan?.sisa_tagihan) || 0;

  const rincian =
    `• SPP ${bulanLabel}: ${formatRupiah(nominal)}\n` +
    `• Sudah Dibayar: ${formatRupiah(terbayar)}\n` +
    `• Status: ${tagihan?.status || "Belum Bayar"}`;

  const totalTagihan = formatRupiah(sisa > 0 ? sisa : nominal);

  return String(templateText || "")
    .replaceAll("{nama_wali}", namaWali)
    .replaceAll("{nama_santri}", namaSantri)
    .replaceAll("{nis}", nis)
    .replaceAll("{jenjang_kelas}", kelas)
    .replaceAll("{bulan}", bulanLabel)
    .replaceAll("{rincian_tagihan}", rincian)
    .replaceAll("{total_tagihan}", totalTagihan);
}

/**
 * Membuat tautan resmi wa.me dengan nomor 628xxx dan pesan ter-encode
 */
export function buildWaLink(rawPhone, message) {
  const phone = normalizeWaNumber(rawPhone);
  if (!phone) return null;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}
