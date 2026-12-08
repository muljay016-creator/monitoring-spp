/**
 * Utilitas Umum: Format Rupiah, Tanggal, Nomor Kwitansi, WA, & UI Helpers
 */

const NAMA_BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

const NAMA_BULAN_SINGKAT = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des"
];

/**
 * Format angka ke format mata uang Rupiah (Rp 350.000)
 */
export function formatRupiah(amount) {
  const num = Number(amount) || 0;
  return "Rp " + num.toLocaleString("id-ID");
}

/**
 * Mengembalikan periode bulan saat ini dalam format YYYY-MM
 */
export function getCurrentMonthYM(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

/**
 * Mengembalikan periode bulan sebelumnya dalam format YYYY-MM
 */
export function getPrevMonthYM(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth() - 1, 1);
  return getCurrentMonthYM(d);
}

/**
 * Mengembalikan tanggal hari ini dalam format YYYY-MM-DD (untuk input type="date")
 */
export function getTodayDateInput(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Mengubah YYYY-MM menjadi label bahasa Indonesia (misal "2026-12" -> "Desember 2026")
 */
export function formatBulanLabel(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || "-";
  const [year, month] = ym.split("-");
  const idx = parseInt(month, 10) - 1;
  return `${NAMA_BULAN[idx] || month} ${year}`;
}

/**
 * Format tanggal YYYY-MM-DD / Date / Firestore Timestamp ke format Indonesia (07 Des 2026)
 */
export function formatTanggal(value, longMonth = false) {
  if (!value) return "-";
  let date;
  if (typeof value?.toDate === "function") {
    date = value.toDate();
  } else if (value instanceof Date) {
    date = value;
  } else if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    date = new Date(y, m - 1, d);
  } else {
    date = new Date(value);
  }
  if (Number.isNaN(date.getTime())) return String(value);

  const day = String(date.getDate()).padStart(2, "0");
  const months = longMonth ? NAMA_BULAN : NAMA_BULAN_SINGKAT;
  return `${day} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

/**
 * Format Firestore Timestamp / Date beserta jam (07 Des 2026, 08:30)
 */
export function formatDateTime(value) {
  if (!value) return "-";
  const date = typeof value?.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${formatTanggal(date)} ${hh}:${mm}`;
}

/**
 * Normalisasi nomor WhatsApp ke format internasional Indonesia 628xxx
 */
export function normalizeWaNumber(raw) {
  let digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) {
    digits = "62" + digits.slice(1);
  } else if (digits.startsWith("8")) {
    digits = "62" + digits;
  }
  return digits;
}

/**
 * Generate Nomor Kwitansi unik: KWT-YYYYMMDD-XXXX
 */
export function generateNoKwitansi(dateStr) {
  const cleanDate = (dateStr || getTodayDateInput()).replace(/-/g, "").slice(0, 8);
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `KWT-${cleanDate}-${suffix}`;
}

/**
 * ID Tagihan deterministik per santri & bulan agar tidak duplikat
 * dan mudah dicari pada portal publik wali santri via NIS.
 */
export function generateIdTagihan(nis, bulan) {
  const safeNis = String(nis || "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
  return `${safeNis}_${bulan}`;
}

/**
 * Escape karakter HTML untuk mencegah XSS saat merender string dinamis
 */
export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Konversi angka nominal ke teks terbilang Bahasa Indonesia (untuk kwitansi)
 */
export function terbilangRupiah(nilai) {
  const n = Math.floor(Math.abs(Number(nilai) || 0));
  if (n === 0) return "Nol Rupiah";

  const satuan = ["", "Satu", "Dua", "Tiga", "Empat", "Lima", "Enam", "Tujuh", "Delapan", "Sembilan", "Sepuluh", "Sebelas"];
  const convert = (num) => {
    if (num < 12) return satuan[num];
    if (num < 20) return `${convert(num - 10)} Belas`;
    if (num < 100) return `${convert(Math.floor(num / 10))} Puluh ${convert(num % 10)}`.trim();
    if (num < 200) return `Seratus ${convert(num - 100)}`.trim();
    if (num < 1000) return `${convert(Math.floor(num / 100))} Ratus ${convert(num % 100)}`.trim();
    if (num < 2000) return `Seribu ${convert(num - 1000)}`.trim();
    if (num < 1_000_000) return `${convert(Math.floor(num / 1000))} Ribu ${convert(num % 1000)}`.trim();
    if (num < 1_000_000_000) return `${convert(Math.floor(num / 1_000_000))} Juta ${convert(num % 1_000_000)}`.trim();
    return `${convert(Math.floor(num / 1_000_000_000))} Miliar ${convert(num % 1_000_000_000)}`.trim();
  };

  return `${convert(n).replace(/\s+/g, " ").trim()} Rupiah`;
}

/**
 * Menampilkan notifikasi toast di sudut kanan atas
 */
export function showToast(message, type = "success") {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const styles = {
    success: "bg-emerald-900 text-white border-emerald-700",
    error: "bg-rose-900 text-white border-rose-700",
    warning: "bg-amber-900 text-white border-amber-700",
    info: "bg-slate-900 text-white border-slate-700",
  };

  const toast = document.createElement("div");
  toast.className = `pointer-events-auto rounded-xl border px-4 py-3 text-xs font-medium shadow-lg transition-all duration-200 flex items-center justify-between gap-3 ${styles[type] || styles.info}`;
  toast.innerHTML = `
    <span class="leading-relaxed">${escapeHtml(message)}</span>
    <button type="button" class="text-white/70 hover:text-white shrink-0 font-bold" aria-label="Tutup">✕</button>
  `;

  const remove = () => {
    toast.classList.add("opacity-0", "translate-y-1");
    setTimeout(() => toast.remove(), 180);
  };

  toast.querySelector("button").addEventListener("click", remove);
  container.appendChild(toast);
  setTimeout(remove, 4200);
}

/**
 * Dialog konfirmasi berbasis Promise di dalam aplikasi (menggantikan window.confirm)
 */
export function openConfirmModal({
  title = "Konfirmasi Tindakan",
  message = "Apakah Anda yakin?",
  confirmText = "Ya, Lanjutkan",
  danger = false,
}) {
  return new Promise((resolve) => {
    const modal = document.getElementById("confirm-modal");
    const titleEl = document.getElementById("confirm-modal-title");
    const msgEl = document.getElementById("confirm-modal-message");
    const okBtn = document.getElementById("confirm-ok-btn");
    const cancelBtn = document.getElementById("confirm-cancel-btn");

    titleEl.textContent = title;
    msgEl.textContent = message;
    okBtn.textContent = confirmText;
    okBtn.className = danger
      ? "rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 text-xs font-semibold"
      : "rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-semibold";

    modal.classList.remove("hidden");

    const cleanup = (result) => {
      modal.classList.add("hidden");
      okBtn.removeEventListener("click", onOk);
      cancelBtn.removeEventListener("click", onCancel);
      resolve(result);
    };

    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);

    okBtn.addEventListener("click", onOk);
    cancelBtn.addEventListener("click", onCancel);
  });
}
