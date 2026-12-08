/**
 * Entry Point Aplikasi Monitoring SPP Santri
 * Menghubungkan state, Firebase Auth, Firestore, WhatsApp Reminder, & In-App Print
 */

import { isFirebaseConfigured } from "./firebase-config.js";
import {
  createStaffAccount,
  fetchAllUsers,
  isAdmin,
  loginWithEmail,
  logoutUser,
  subscribeAuthState,
  updateUserAccount,
} from "./auth.js";
import {
  computeTagihanStatus,
  DEFAULT_LEMBAGA_SETTINGS,
  DEFAULT_WA_TEMPLATE,
  deleteSantri,
  editPaymentTransaction,
  fetchAllSantri,
  fetchAllTagihan,
  fetchAllTransaksi,
  fetchSettings,
  generateMonthlyBills,
  markWaSentBatch,
  recordPayment,
  saveLembagaSettings,
  saveSantri,
  saveWaTemplate,
  seedDummyData,
  syncOverdueBills,
  updateWaSentStatus,
} from "./db.js";
import {
  applyRolePermissions,
  populateKelasOptions,
  renderDashboardStats,
  renderMonitoringTable,
  renderSantriTable,
  renderTransaksiTable,
  renderUsersList,
  renderWaRecipientList,
} from "./ui.js";
import {
  formatBulanLabel,
  formatRupiah,
  generateNoKwitansi,
  getCurrentMonthYM,
  getTodayDateInput,
  openConfirmModal,
  showToast,
} from "./utils.js";
import { renderWaMessage } from "./wa.js";
import {
  buildKwitansiHtml,
  buildRekapLaporanHtml,
  executeInAppPrint,
  openPrintPreview,
} from "./print.js";

/* =========================================================
   CENTRAL APPLICATION STATE
========================================================= */
const state = {
  userProfile: null,
  santri: [],
  santriMap: new Map(),
  tagihan: [],
  transaksi: [],
  users: [],
  lembaga: { ...DEFAULT_LEMBAGA_SETTINGS },
  waTemplate: DEFAULT_WA_TEMPLATE,
  activeView: "dashboard",
  selectedTagihanIds: new Set(),
  waPreviewTagihanId: null,
  filters: {
    search: "",
    bulan: getCurrentMonthYM(),
    kelas: "",
    status: "",
    santriSearch: "",
    transaksiSearch: "",
  },
};

/* =========================================================
   INITIALIZATION & AUTH SUBSCRIPTION
========================================================= */
function init() {
  // Tampilkan banner peringatan jika firebaseConfig masih placeholder
  if (!isFirebaseConfigured()) {
    document.getElementById("firebase-config-warning")?.classList.remove("hidden");
  }

  // Set default input bulan filter & generate tagihan secara aman
  const filterBulanEl = document.getElementById("filter-bulan");
  const genBulanEl = document.getElementById("gen-bulan");
  if (filterBulanEl) filterBulanEl.value = state.filters.bulan;
  if (genBulanEl) genBulanEl.value = state.filters.bulan;

  bindStaticEventListeners();

  // Pengaman: jika dalam 3 detik Firebase belum merespons, tetap buka layar Login
  const loadingFallback = setTimeout(() => {
    document.getElementById("auth-loading-view")?.classList.add("hidden");
    document.getElementById("login-view")?.classList.remove("hidden");
  }, 3000);

  try {
    subscribeAuthState(
      async (profile) => {
        clearTimeout(loadingFallback);
        state.userProfile = profile;
        document.getElementById("auth-loading-view")?.classList.add("hidden");
        document.getElementById("login-view")?.classList.add("hidden");
        document.getElementById("app-shell")?.classList.remove("hidden");

        applyRolePermissions(profile);
        await loadAllData();
      },
      () => {
        clearTimeout(loadingFallback);
        state.userProfile = null;
        document.getElementById("auth-loading-view")?.classList.add("hidden");
        document.getElementById("app-shell")?.classList.add("hidden");
        document.getElementById("login-view")?.classList.remove("hidden");
      },
      (err) => {
        clearTimeout(loadingFallback);
        document.getElementById("auth-loading-view")?.classList.add("hidden");
        document.getElementById("login-view")?.classList.remove("hidden");
        showToast(err?.message || "Gagal memverifikasi akses akun.", "error");
      }
    );
  } catch (err) {
    clearTimeout(loadingFallback);
    document.getElementById("auth-loading-view")?.classList.add("hidden");
    document.getElementById("login-view")?.classList.remove("hidden");
    console.error("Init error:", err);
  }
}

/* =========================================================
   DATA LOADING & RENDERING
========================================================= */
async function loadAllData() {
  try {
    const [settings, santriList, tagihanList, transaksiList] = await Promise.all([
      fetchSettings(),
      fetchAllSantri(),
      fetchAllTagihan(),
      fetchAllTransaksi(),
    ]);

    state.lembaga = settings.lembaga;
    state.waTemplate = settings.waTemplate;
    state.santri = santriList;
    state.santriMap = new Map(santriList.map((s) => [s.nis, s]));
    state.tagihan = tagihanList;
    state.transaksi = transaksiList;

    if (isAdmin(state.userProfile)) {
      state.users = await fetchAllUsers();
      renderUsersList(state.users, state.userProfile.uid);
    }

    // Update header & settings form
    document.getElementById("sidebar-lembaga-name").textContent =
      state.lembaga.nama_lembaga || "Monitoring SPP";
    fillSettingsForm();
    populateKelasOptions(state.santri, state.lembaga);
    renderAllViews();
  } catch (err) {
    console.error("Error loading data:", err);
    showToast(`Gagal memuat data Firestore: ${err.message}`, "error");
  }
}

function getFilteredTagihan() {
  const q = state.filters.search.trim().toLowerCase();
  return state.tagihan.filter((t) => {
    if (state.filters.bulan && t.bulan !== state.filters.bulan) return false;
    if (state.filters.kelas && t.jenjang_kelas !== state.filters.kelas) return false;
    if (state.filters.status && t.status !== state.filters.status) return false;
    if (q) {
      const hay = `${t.nis} ${t.nama_santri} ${t.jenjang_kelas}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderAllViews() {
  const filteredTagihan = getFilteredTagihan();

  renderDashboardStats({
    santriList: state.santri,
    filteredTagihan,
    allTagihan: state.tagihan,
    bulanFilter: state.filters.bulan,
  });

  renderMonitoringTable({
    rows: filteredTagihan,
    santriMap: state.santriMap,
    selectedIds: state.selectedTagihanIds,
    waTemplate: state.waTemplate,
  });

  // Filter & render santri
  const sq = state.filters.santriSearch.trim().toLowerCase();
  const filteredSantri = sq
    ? state.santri.filter((s) =>
        `${s.nis} ${s.nama} ${s.jenjang_kelas} ${s.nama_wali}`.toLowerCase().includes(sq)
      )
    : state.santri;
  renderSantriTable(filteredSantri, state.userProfile);

  // Filter & render transaksi
  const tq = state.filters.transaksiSearch.trim().toLowerCase();
  const filteredTrx = tq
    ? state.transaksi.filter((trx) =>
        `${trx.no_kwitansi} ${trx.nis} ${trx.nama_santri} ${trx.petugas}`.toLowerCase().includes(tq)
      )
    : state.transaksi;
  renderTransaksiTable(filteredTrx, state.userProfile);
}

function fillSettingsForm() {
  const l = state.lembaga;
  document.getElementById("set-nama-lembaga").value = l.nama_lembaga || "";
  document.getElementById("set-alamat-lembaga").value = l.alamat_lembaga || "";
  document.getElementById("set-telp-lembaga").value = l.no_telp || "";
  document.getElementById("set-kota-lembaga").value = l.kota || "";
  document.getElementById("set-nama-bendahara").value = l.nama_bendahara || "";
  document.getElementById("set-nominal-default").value = l.nominal_spp_default ?? 350000;
  document.getElementById("set-jatuh-tempo").value = l.tanggal_jatuh_tempo ?? 10;
  document.getElementById("set-daftar-jenjang").value = (l.daftar_jenjang || []).join(", ");
}

/* =========================================================
   NAVIGATION & MODALS
========================================================= */
function switchView(viewName) {
  state.activeView = viewName;
  const views = ["dashboard", "santri", "transaksi", "pengaturan"];
  const titles = {
    dashboard: ["Dashboard Monitoring SPP", "Pantau status tagihan, pencatatan pembayaran, pengingat WhatsApp, dan rekap cetak."],
    santri: ["Data Master Santri", "Kelola data induk santri, wali santri, nomor WA, dan nominal SPP bulanan."],
    transaksi: ["Riwayat Transaksi Pembayaran", "Daftar seluruh pembayaran SPP tercatat beserta nomor kwitansi resmi."],
    pengaturan: ["Pengaturan & Seed Data", "Konfigurasi identitas lembaga, akun petugas, dan data contoh pengujian."],
  };

  views.forEach((v) => {
    document.getElementById(`view-${v}`).classList.toggle("hidden", v !== viewName);
  });

  document.querySelectorAll(".nav-item").forEach((btn) => {
    const active = btn.dataset.nav === viewName;
    btn.className = active
      ? "nav-item w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition text-left bg-emerald-600/15 text-emerald-400"
      : "nav-item w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition text-left text-slate-300 hover:bg-slate-800 hover:text-white";
  });

  const [title, subtitle] = titles[viewName] || titles.dashboard;
  document.getElementById("page-title").textContent = title;
  document.getElementById("page-subtitle").textContent = subtitle;

  // Tutup sidebar di mobile
  closeSidebarMobile();
}

function openSidebarMobile() {
  document.getElementById("sidebar").classList.remove("-translate-x-full");
  document.getElementById("sidebar-backdrop").classList.remove("hidden");
}

function closeSidebarMobile() {
  document.getElementById("sidebar").classList.add("-translate-x-full");
  document.getElementById("sidebar-backdrop").classList.add("hidden");
}

function closeModal(modalId) {
  document.getElementById(modalId)?.classList.add("hidden");
}

/* =========================================================
   MODAL HANDLERS: PAYMENT, WA, SANTRI, PRINT
========================================================= */
function openPaymentModalForTagihan(idTagihan) {
  const t = state.tagihan.find((x) => x.id_tagihan === idTagihan);
  if (!t) return;

  document.getElementById("payment-modal-title").textContent = "Catat Pembayaran SPP";
  document.getElementById("pay-id-tagihan").value = t.id_tagihan;
  document.getElementById("pay-edit-kwitansi").value = "";
  document.getElementById("pay-info-santri").textContent = t.nama_santri;
  document.getElementById("pay-info-kelas").textContent = `${t.nis} • ${t.jenjang_kelas}`;
  document.getElementById("pay-info-bulan").textContent = formatBulanLabel(t.bulan);
  document.getElementById("pay-info-total").textContent = `${formatRupiah(t.nominal_tagihan)} / Terbayar ${formatRupiah(t.total_terbayar)}`;
  document.getElementById("pay-info-sisa").textContent = formatRupiah(t.sisa_tagihan);

  const today = getTodayDateInput();
  document.getElementById("pay-no-kwitansi").value = generateNoKwitansi(today);
  document.getElementById("pay-tanggal").value = today;
  document.getElementById("pay-nominal").value = t.sisa_tagihan;
  document.getElementById("pay-nominal").max = t.sisa_tagihan;
  document.getElementById("pay-metode").value = "Tunai";
  document.getElementById("pay-catatan").value = "";

  updatePaymentStatusPreview();
  document.getElementById("payment-modal").classList.remove("hidden");
}

function openPaymentModalForEdit(noKwitansi) {
  if (!isAdmin(state.userProfile)) {
    showToast("Hanya Admin / Bendahara yang dapat mengedit transaksi.", "error");
    return;
  }
  const trx = state.transaksi.find((x) => x.no_kwitansi === noKwitansi);
  if (!trx) return;
  const t = state.tagihan.find((x) => x.id_tagihan === trx.id_tagihan);
  if (!t) return;

  const maxAllowed = (Number(t.sisa_tagihan) || 0) + (Number(trx.nominal_bayar) || 0);

  document.getElementById("payment-modal-title").textContent = "Edit Transaksi Pembayaran";
  document.getElementById("pay-id-tagihan").value = t.id_tagihan;
  document.getElementById("pay-edit-kwitansi").value = trx.no_kwitansi;
  document.getElementById("pay-info-santri").textContent = trx.nama_santri;
  document.getElementById("pay-info-kelas").textContent = `${trx.nis} • ${trx.jenjang_kelas}`;
  document.getElementById("pay-info-bulan").textContent = formatBulanLabel(trx.bulan);
  document.getElementById("pay-info-total").textContent = `${formatRupiah(t.nominal_tagihan)} / Terbayar ${formatRupiah(t.total_terbayar)}`;
  document.getElementById("pay-info-sisa").textContent = formatRupiah(t.sisa_tagihan);

  document.getElementById("pay-no-kwitansi").value = trx.no_kwitansi;
  document.getElementById("pay-tanggal").value = trx.tanggal_bayar || getTodayDateInput();
  document.getElementById("pay-nominal").value = trx.nominal_bayar;
  document.getElementById("pay-nominal").max = maxAllowed;
  document.getElementById("pay-metode").value = trx.metode_bayar || "Tunai";
  document.getElementById("pay-catatan").value = trx.catatan || "";

  updatePaymentStatusPreview();
  document.getElementById("payment-modal").classList.remove("hidden");
}

function updatePaymentStatusPreview() {
  const idTagihan = document.getElementById("pay-id-tagihan").value;
  const editKwitansi = document.getElementById("pay-edit-kwitansi").value;
  const nominalInput = Number(document.getElementById("pay-nominal").value) || 0;
  const t = state.tagihan.find((x) => x.id_tagihan === idTagihan);
  if (!t) return;

  let basePaid = Number(t.total_terbayar) || 0;
  if (editKwitansi) {
    const oldTrx = state.transaksi.find((x) => x.no_kwitansi === editKwitansi);
    basePaid = Math.max(0, basePaid - (Number(oldTrx?.nominal_bayar) || 0));
  }

  const simulatedPaid = basePaid + nominalInput;
  const { sisa_tagihan, status } = computeTagihanStatus({
    nominal_tagihan: t.nominal_tagihan,
    total_terbayar: simulatedPaid,
    bulan: t.bulan,
    dueDay: state.lembaga.tanggal_jatuh_tempo,
  });

  const el = document.getElementById("pay-preview-status");
  el.textContent = `${status} (Sisa: ${formatRupiah(sisa_tagihan)})`;
  el.className =
    status === "Lunas"
      ? "font-bold text-emerald-700"
      : status === "Cicilan"
      ? "font-bold text-sky-700"
      : "font-bold text-rose-700";
}

function openWaModal() {
  const templateEl = document.getElementById("wa-template-input");
  templateEl.value = state.waTemplate;

  refreshWaModalContent();
  document.getElementById("wa-modal").classList.remove("hidden");
}

function refreshWaModalContent() {
  const templateText = document.getElementById("wa-template-input").value;
  const recipients = state.tagihan.filter((t) => state.selectedTagihanIds.has(t.id_tagihan));

  if (recipients.length && (!state.waPreviewTagihanId || !state.selectedTagihanIds.has(state.waPreviewTagihanId))) {
    state.waPreviewTagihanId = recipients[0].id_tagihan;
  } else if (!recipients.length) {
    state.waPreviewTagihanId = null;
  }

  renderWaRecipientList({
    recipients,
    santriMap: state.santriMap,
    waTemplate: templateText,
    activePreviewId: state.waPreviewTagihanId,
  });

  updateWaPreviewPane();
}

function updateWaPreviewPane() {
  const previewBox = document.getElementById("wa-message-preview");
  const targetName = document.getElementById("wa-preview-target-name");
  const templateText = document.getElementById("wa-template-input").value;
  const target = state.tagihan.find((t) => t.id_tagihan === state.waPreviewTagihanId);

  if (!target) {
    targetName.textContent = "Pilih santri di kanan";
    previewBox.textContent = "Klik salah satu santri di daftar penerima untuk melihat pratinjau pesan...";
    return;
  }

  const santri = state.santriMap.get(target.nis);
  targetName.textContent = target.nama_santri;
  previewBox.textContent = renderWaMessage(templateText, target, santri);
}

function openSantriModal(nis = null) {
  if (!isAdmin(state.userProfile)) {
    showToast("Hanya Admin / Bendahara yang dapat mengelola data master santri.", "error");
    return;
  }

  const isEdit = Boolean(nis);
  const santri = isEdit ? state.santriMap.get(nis) : null;

  document.getElementById("santri-modal-title").textContent = isEdit ? "Edit Data Santri" : "Tambah Data Santri";
  document.getElementById("santri-edit-mode").value = isEdit ? "edit" : "create";

  const nisInput = document.getElementById("santri-nis");
  nisInput.value = santri?.nis || "";
  nisInput.readOnly = isEdit;
  nisInput.classList.toggle("bg-slate-100", isEdit);

  document.getElementById("santri-nama").value = santri?.nama || "";
  document.getElementById("santri-kelas").value = santri?.jenjang_kelas || "";
  document.getElementById("santri-wali").value = santri?.nama_wali || "";
  document.getElementById("santri-wa").value = santri?.no_wa_wali || "628";
  document.getElementById("santri-nominal").value =
    santri?.nominal_spp_bulanan ?? state.lembaga.nominal_spp_default ?? 350000;
  document.getElementById("santri-aktif").value = santri?.status_aktif === false ? "false" : "true";

  document.getElementById("santri-modal").classList.remove("hidden");
}

function openReceiptPreviewForTagihan(idTagihan) {
  const tagihan = state.tagihan.find((t) => t.id_tagihan === idTagihan);
  if (!tagihan) return;

  const relatedTrx = state.transaksi.filter((trx) => trx.id_tagihan === idTagihan);
  if (!relatedTrx.length) {
    showToast("Belum ada riwayat transaksi kwitansi untuk tagihan ini.", "warning");
    return;
  }

  const initialHtml = buildKwitansiHtml({
    transaksi: relatedTrx[0],
    tagihan,
    lembaga: state.lembaga,
  });

  openPrintPreview({
    title: `Print Preview Kwitansi — ${tagihan.nama_santri}`,
    html: initialHtml,
    receiptOptions: relatedTrx,
    onSelectReceipt: (selectedNoKwt) => {
      const chosen = relatedTrx.find((r) => r.no_kwitansi === selectedNoKwt);
      if (!chosen) return "";
      return buildKwitansiHtml({ transaksi: chosen, tagihan, lembaga: state.lembaga });
    },
  });
}

function openReceiptPreviewByKwitansi(noKwitansi) {
  const trx = state.transaksi.find((x) => x.no_kwitansi === noKwitansi);
  if (!trx) return;
  const tagihan = state.tagihan.find((t) => t.id_tagihan === trx.id_tagihan);
  const html = buildKwitansiHtml({ transaksi: trx, tagihan, lembaga: state.lembaga });

  openPrintPreview({
    title: `Print Preview Kwitansi — ${trx.no_kwitansi}`,
    html,
  });
}

function openRekapReportPreview() {
  const rows = getFilteredTagihan();
  const html = buildRekapLaporanHtml({
    rows,
    filters: state.filters,
    lembaga: state.lembaga,
  });

  openPrintPreview({
    title: "Print Preview Rekap Laporan SPP",
    html,
  });
}

/* =========================================================
   EVENT LISTENERS
========================================================= */
function bindStaticEventListeners() {
  // Login form
  document.getElementById("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("login-email").value;
    const password = document.getElementById("login-password").value;
    const errBox = document.getElementById("login-error-box");
    const btn = document.getElementById("login-submit-btn");

    errBox.classList.add("hidden");
    btn.disabled = true;

    try {
      await loginWithEmail(email, password);
    } catch (err) {
      errBox.textContent = mapFirebaseAuthError(err);
      errBox.classList.remove("hidden");
    } finally {
      btn.disabled = false;
    }
  });

  // Toggle password visibility
  document.getElementById("toggle-password-btn").addEventListener("click", () => {
    const inp = document.getElementById("login-password");
    inp.type = inp.type === "password" ? "text" : "password";
  });

  // Logout
  document.getElementById("logout-btn").addEventListener("click", async () => {
    const ok = await openConfirmModal({
      title: "Keluar dari Sistem",
      message: "Apakah Anda yakin ingin mengakhiri sesi login saat ini?",
      confirmText: "Keluar",
    });
    if (ok) await logoutUser();
  });

  // Navigation
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.nav));
  });

  document.getElementById("open-sidebar-btn").addEventListener("click", openSidebarMobile);
  document.getElementById("close-sidebar-btn").addEventListener("click", closeSidebarMobile);
  document.getElementById("sidebar-backdrop").addEventListener("click", closeSidebarMobile);

  // Close modal buttons
  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
  });

  // Refresh & Print Rekap
  document.getElementById("refresh-data-btn").addEventListener("click", async () => {
    await loadAllData();
    showToast("Data berhasil disinkronkan dari Firestore.", "info");
  });
  document.getElementById("header-print-rekap-btn").addEventListener("click", openRekapReportPreview);
  document.getElementById("btn-execute-print").addEventListener("click", executeInAppPrint);

  // Dashboard filters
  document.getElementById("filter-search").addEventListener("input", (e) => {
    state.filters.search = e.target.value;
    renderAllViews();
  });
  document.getElementById("filter-bulan").addEventListener("change", (e) => {
    state.filters.bulan = e.target.value;
    renderAllViews();
  });
  document.getElementById("filter-kelas").addEventListener("change", (e) => {
    state.filters.kelas = e.target.value;
    renderAllViews();
  });
  document.getElementById("filter-status").addEventListener("change", (e) => {
    state.filters.status = e.target.value;
    renderAllViews();
  });
  document.getElementById("btn-reset-filters").addEventListener("click", () => {
    state.filters.search = "";
    state.filters.bulan = getCurrentMonthYM();
    state.filters.kelas = "";
    state.filters.status = "";
    document.getElementById("filter-search").value = "";
    document.getElementById("filter-bulan").value = state.filters.bulan;
    document.getElementById("filter-kelas").value = "";
    document.getElementById("filter-status").value = "";
    renderAllViews();
  });

  // Santri & Transaksi searches
  document.getElementById("santri-search").addEventListener("input", (e) => {
    state.filters.santriSearch = e.target.value;
    renderAllViews();
  });
  document.getElementById("transaksi-search").addEventListener("input", (e) => {
    state.filters.transaksiSearch = e.target.value;
    renderAllViews();
  });

  // Select All & Bulk Selection
  document.getElementById("select-all-monitoring").addEventListener("change", (e) => {
    const rows = getFilteredTagihan();
    if (e.target.checked) {
      rows.forEach((r) => state.selectedTagihanIds.add(r.id_tagihan));
    } else {
      rows.forEach((r) => state.selectedTagihanIds.delete(r.id_tagihan));
    }
    renderAllViews();
  });

  document.getElementById("btn-clear-selection").addEventListener("click", () => {
    state.selectedTagihanIds.clear();
    renderAllViews();
  });

  const selectAllUnpaid = () => {
    const rows = getFilteredTagihan();
    let count = 0;
    rows.forEach((r) => {
      if (r.status === "Belum Bayar" || r.status === "Tunggakan" || r.status === "Cicilan") {
        state.selectedTagihanIds.add(r.id_tagihan);
        count++;
      }
    });
    renderAllViews();
    showToast(`${count} santri dengan tagihan belum lunas dipilih.`, "info");
  };

  document.getElementById("btn-select-unpaid-wa").addEventListener("click", selectAllUnpaid);
  document.getElementById("btn-open-wa-modal").addEventListener("click", openWaModal);

  // Event delegation: Monitoring Table & Mobile Cards
  const handleMonitoringInteraction = async (e) => {
    const cb = e.target.closest(".row-select-cb");
    if (cb) {
      const id = cb.dataset.id;
      if (cb.checked) state.selectedTagihanIds.add(id);
      else state.selectedTagihanIds.delete(id);
      renderAllViews();
      return;
    }

    const actionEl = e.target.closest("[data-action]");
    if (!actionEl) return;

    const action = actionEl.dataset.action;
    const id = actionEl.dataset.id;

    if (action === "pay") {
      openPaymentModalForTagihan(id);
    } else if (action === "receipt") {
      openReceiptPreviewForTagihan(id);
    } else if (action === "send-wa") {
      // Link <a> membuka wa.me secara alami, sekaligus otomatis tandai terkirim di Firestore
      try {
        await updateWaSentStatus(id, true);
        state.selectedTagihanIds.add(id);
        await loadAllData();
        showToast("Tautan WhatsApp dibuka & status WA ditandai terkirim.", "success");
      } catch (err) {
        showToast(`Gagal memperbarui status WA: ${err.message}`, "error");
      }
    } else if (action === "mark-wa") {
      try {
        await updateWaSentStatus(id, true);
        await loadAllData();
        showToast("Status WA ditandai sudah dikirim.", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    }
  };

  document.getElementById("monitoring-table-body").addEventListener("click", handleMonitoringInteraction);
  document.getElementById("monitoring-mobile-list").addEventListener("click", handleMonitoringInteraction);

  // Payment Modal interactions
  document.getElementById("pay-fill-full-btn").addEventListener("click", () => {
    const maxVal = document.getElementById("pay-nominal").max;
    if (maxVal) {
      document.getElementById("pay-nominal").value = maxVal;
      updatePaymentStatusPreview();
    }
  });
  document.getElementById("pay-nominal").addEventListener("input", updatePaymentStatusPreview);
  document.getElementById("pay-tanggal").addEventListener("change", (e) => {
    if (!document.getElementById("pay-edit-kwitansi").value) {
      document.getElementById("pay-no-kwitansi").value = generateNoKwitansi(e.target.value);
    }
  });

  document.getElementById("payment-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const idTagihan = document.getElementById("pay-id-tagihan").value;
    const editKwitansi = document.getElementById("pay-edit-kwitansi").value;
    const noKwitansi = document.getElementById("pay-no-kwitansi").value;
    const tanggalBayar = document.getElementById("pay-tanggal").value;
    const nominalBayar = Number(document.getElementById("pay-nominal").value);
    const metodeBayar = document.getElementById("pay-metode").value;
    const catatan = document.getElementById("pay-catatan").value;

    const btn = document.getElementById("pay-submit-btn");
    btn.disabled = true;

    try {
      if (editKwitansi) {
        await editPaymentTransaction(
          editKwitansi,
          { nominal_bayar: nominalBayar, tanggal_bayar: tanggalBayar, metode_bayar: metodeBayar, catatan },
          state.userProfile,
          state.lembaga.tanggal_jatuh_tempo
        );
        closeModal("payment-modal");
        await loadAllData();
        showToast(`Transaksi ${editKwitansi} berhasil diperbarui.`, "success");
      } else {
        const res = await recordPayment(
          {
            id_tagihan: idTagihan,
            no_kwitansi: noKwitansi,
            nominal_bayar: nominalBayar,
            tanggal_bayar: tanggalBayar,
            metode_bayar: metodeBayar,
            catatan,
          },
          state.userProfile,
          state.lembaga.tanggal_jatuh_tempo
        );
        closeModal("payment-modal");
        await loadAllData();
        showToast(`Pembayaran ${res.transaksi.no_kwitansi} berhasil dicatat (${res.updatedTagihan.status}).`, "success");
      }
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });

  // WA Modal interactions
  document.getElementById("wa-template-input").addEventListener("input", () => {
    refreshWaModalContent();
  });

  document.querySelectorAll(".wa-var-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const textarea = document.getElementById("wa-template-input");
      const v = chip.dataset.var;
      const start = textarea.selectionStart ?? textarea.value.length;
      const end = textarea.selectionEnd ?? textarea.value.length;
      textarea.value = textarea.value.slice(0, start) + v + textarea.value.slice(end);
      textarea.focus();
      textarea.selectionStart = textarea.selectionEnd = start + v.length;
      refreshWaModalContent();
    });
  });

  document.getElementById("wa-save-template-btn").addEventListener("click", async () => {
    const templateText = document.getElementById("wa-template-input").value;
    try {
      await saveWaTemplate(templateText, state.userProfile);
      state.waTemplate = templateText;
      renderAllViews();
      showToast("Template pesan WhatsApp berhasil disimpan sebagai default.", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.getElementById("wa-modal-select-unpaid").addEventListener("click", () => {
    selectAllUnpaid();
    refreshWaModalContent();
  });

  document.getElementById("wa-modal-mark-all-sent").addEventListener("click", async () => {
    const ids = Array.from(state.selectedTagihanIds);
    if (!ids.length) {
      showToast("Belum ada tagihan terpilih.", "warning");
      return;
    }
    try {
      await markWaSentBatch(ids);
      await loadAllData();
      refreshWaModalContent();
      showToast(`${ids.length} tagihan ditandai sudah dikirimi pengingat WA.`, "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.getElementById("wa-recipient-list").addEventListener("click", async (e) => {
    const sendLink = e.target.closest("[data-wa-send]");
    if (sendLink) {
      const id = sendLink.dataset.waSend;
      try {
        await updateWaSentStatus(id, true);
        await loadAllData();
        refreshWaModalContent();
      } catch (err) {
        showToast(err.message, "error");
      }
      return;
    }

    const markBtn = e.target.closest("[data-wa-mark]");
    if (markBtn) {
      e.stopPropagation();
      const id = markBtn.dataset.waMark;
      try {
        await updateWaSentStatus(id, true);
        await loadAllData();
        refreshWaModalContent();
        showToast("Status WA ditandai terkirim.", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
      return;
    }

    const row = e.target.closest("[data-wa-preview]");
    if (row) {
      state.waPreviewTagihanId = row.dataset.waPreview;
      refreshWaModalContent();
    }
  });

  // Generate Tagihan Bulanan & Sync Tunggakan
  document.getElementById("btn-open-generate-tagihan").addEventListener("click", () => {
    document.getElementById("gen-bulan").value = state.filters.bulan || getCurrentMonthYM();
    document.getElementById("generate-modal").classList.remove("hidden");
  });

  document.getElementById("generate-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const bulan = document.getElementById("gen-bulan").value;
    try {
      const { createdCount, totalAktif } = await generateMonthlyBills(
        bulan,
        state.lembaga.tanggal_jatuh_tempo,
        state.userProfile
      );
      closeModal("generate-modal");
      state.filters.bulan = bulan;
      document.getElementById("filter-bulan").value = bulan;
      await loadAllData();
      showToast(
        createdCount > 0
          ? `${createdCount} tagihan baru dibuat untuk periode ${formatBulanLabel(bulan)}.`
          : `Semua ${totalAktif} santri aktif sudah memiliki tagihan untuk ${formatBulanLabel(bulan)}.`,
        "success"
      );
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.getElementById("btn-update-tunggakan").addEventListener("click", async () => {
    try {
      const updated = await syncOverdueBills(state.lembaga.tanggal_jatuh_tempo, false);
      await loadAllData();
      showToast(
        updated > 0
          ? `${updated} tagihan melewati jatuh tempo diperbarui menjadi Tunggakan.`
          : "Tidak ada tagihan baru yang melewati jatuh tempo.",
        "info"
      );
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Santri CRUD
  document.getElementById("btn-add-santri").addEventListener("click", () => openSantriModal(null));

  document.getElementById("santri-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const isEdit = document.getElementById("santri-edit-mode").value === "edit";
    const payload = {
      nis: document.getElementById("santri-nis").value,
      nama: document.getElementById("santri-nama").value,
      jenjang_kelas: document.getElementById("santri-kelas").value,
      nama_wali: document.getElementById("santri-wali").value,
      no_wa_wali: document.getElementById("santri-wa").value,
      nominal_spp_bulanan: document.getElementById("santri-nominal").value,
      status_aktif: document.getElementById("santri-aktif").value === "true",
    };

    try {
      await saveSantri(payload, isEdit, state.userProfile);
      closeModal("santri-modal");
      await loadAllData();
      showToast(isEdit ? "Data santri berhasil diperbarui." : "Santri baru berhasil ditambahkan.", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  const handleSantriAction = async (e) => {
    const btn = e.target.closest("[data-santri-action]");
    if (!btn) return;
    const action = btn.dataset.santriAction;
    const nis = btn.dataset.nis;
    if (action === "edit") {
      openSantriModal(nis);
    } else if (action === "delete") {
      const s = state.santriMap.get(nis);
      const ok = await openConfirmModal({
        title: "Hapus Data Santri",
        message: `Hapus data master santri "${s?.nama || nis}" (${nis})? Tindakan ini tidak dapat dibatalkan.`,
        confirmText: "Hapus Santri",
        danger: true,
      });
      if (!ok) return;
      try {
        await deleteSantri(nis, state.userProfile);
        await loadAllData();
        showToast("Data santri berhasil dihapus.", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    }
  };

  document.getElementById("santri-table-body").addEventListener("click", handleSantriAction);
  document.getElementById("santri-mobile-list").addEventListener("click", handleSantriAction);

  // Riwayat Transaksi actions
  const handleTrxAction = (e) => {
    const btn = e.target.closest("[data-trx-action]");
    if (!btn) return;
    const action = btn.dataset.trxAction;
    const kwitansi = btn.dataset.kwitansi;
    if (action === "print") openReceiptPreviewByKwitansi(kwitansi);
    else if (action === "edit") openPaymentModalForEdit(kwitansi);
  };
  document.getElementById("transaksi-table-body").addEventListener("click", handleTrxAction);
  document.getElementById("transaksi-mobile-list").addEventListener("click", handleTrxAction);

  // Pengaturan Lembaga
  document.getElementById("settings-lembaga-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const jenjangArr = document
      .getElementById("set-daftar-jenjang")
      .value.split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      await saveLembagaSettings(
        {
          nama_lembaga: document.getElementById("set-nama-lembaga").value,
          alamat_lembaga: document.getElementById("set-alamat-lembaga").value,
          no_telp: document.getElementById("set-telp-lembaga").value,
          kota: document.getElementById("set-kota-lembaga").value,
          nama_bendahara: document.getElementById("set-nama-bendahara").value,
          nominal_spp_default: document.getElementById("set-nominal-default").value,
          tanggal_jatuh_tempo: document.getElementById("set-jatuh-tempo").value,
          daftar_jenjang: jenjangArr,
        },
        state.userProfile
      );
      await loadAllData();
      showToast("Pengaturan lembaga berhasil disimpan.", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Seed Data Dummy
  document.getElementById("btn-seed-dummy").addEventListener("click", async () => {
    const ok = await openConfirmModal({
      title: "Isi Data Dummy ke Firestore?",
      message:
        "Sistem akan menambahkan 10 santri contoh, tagihan 2 bulan (Lunas, Cicilan, Belum Bayar, Tunggakan), dan riwayat kwitansi ke Firestore.",
      confirmText: "Ya, Isi Data Dummy",
    });
    if (!ok) return;

    try {
      const count = await seedDummyData(state.userProfile);
      await loadAllData();
      showToast(`Berhasil mengisi ${count} santri dummy beserta tagihan & transaksi contoh.`, "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Kelola Akun Staff
  document.getElementById("btn-open-add-user").addEventListener("click", () => {
    document.getElementById("user-form").reset();
    document.getElementById("user-modal").classList.remove("hidden");
  });

  document.getElementById("user-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await createStaffAccount(
        {
          nama: document.getElementById("new-user-nama").value,
          email: document.getElementById("new-user-email").value,
          password: document.getElementById("new-user-password").value,
          role: document.getElementById("new-user-role").value,
        },
        state.userProfile
      );
      closeModal("user-modal");
      await loadAllData();
      showToast("Akun petugas baru berhasil dibuat.", "success");
    } catch (err) {
      showToast(mapFirebaseAuthError(err), "error");
    }
  });

  document.getElementById("users-list").addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-user-toggle]");
    if (!btn) return;
    const uid = btn.dataset.userToggle;
    const currentlyAktif = btn.dataset.aktif === "true";
    try {
      await updateUserAccount(uid, { aktif: !currentlyAktif }, state.userProfile);
      await loadAllData();
      showToast(`Akun berhasil ${currentlyAktif ? "dinonaktifkan" : "diaktifkan"}.`, "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}

function mapFirebaseAuthError(err) {
  const code = err?.code || "";
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "Email atau kata sandi salah.";
  }
  if (code === "auth/email-already-in-use") {
    return "Email sudah terdaftar pada Firebase Authentication.";
  }
  if (code === "auth/weak-password") {
    return "Kata sandi minimal 6 karakter.";
  }
  if (code === "auth/invalid-api-key") {
    return "API Key Firebase belum valid. Periksa file js/firebase-config.js.";
  }
  return err?.message || "Terjadi kesalahan autentikasi.";
}

// Start App
init();
