/**
 * Modul Rendering UI & Event Helpers
 */

import { isAdmin } from "./auth.js";
import {
  escapeHtml,
  formatBulanLabel,
  formatDateTime,
  formatRupiah,
  formatTanggal,
} from "./utils.js";
import { buildWaLink, renderWaMessage } from "./wa.js";

/**
 * Mengembalikan badge HTML berwarna sesuai status tagihan
 */
export function renderStatusBadge(status) {
  const map = {
    Lunas: "bg-emerald-100 text-emerald-800 border-emerald-200",
    Cicilan: "bg-sky-100 text-sky-800 border-sky-200",
    "Belum Bayar": "bg-slate-100 text-slate-700 border-slate-200",
    Tunggakan: "bg-rose-100 text-rose-800 border-rose-200",
  };
  const cls = map[status] || "bg-slate-100 text-slate-700 border-slate-200";
  return `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${cls}">${escapeHtml(status)}</span>`;
}

/**
 * Menerapkan visibilitas fitur berdasarkan role (Admin vs Staff)
 */
export function applyRolePermissions(userProfile) {
  const admin = isAdmin(userProfile);

  document.querySelectorAll(".admin-only").forEach((el) => {
    el.classList.toggle("hidden", !admin);
  });

  document.querySelectorAll(".staff-readonly-badge").forEach((el) => {
    el.classList.toggle("hidden", admin);
  });

  // Kunci input pengaturan lembaga untuk Staff
  const settingsForm = document.getElementById("settings-lembaga-form");
  if (settingsForm) {
    settingsForm.querySelectorAll("input, select, textarea").forEach((inp) => {
      inp.disabled = !admin;
      inp.classList.toggle("bg-slate-50", !admin);
      inp.classList.toggle("text-slate-500", !admin);
    });
  }

  // Template WA juga hanya bisa disimpan permanen oleh Admin (Staff tetap bisa edit sementara saat kirim)
  const waTemplateInput = document.getElementById("wa-template-input");
  if (waTemplateInput) {
    waTemplateInput.readOnly = false;
  }

  // Update badge user di sidebar
  const displayName = userProfile?.nama || userProfile?.email || "Petugas";
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("") || "PT";

  document.getElementById("user-avatar-initials").textContent = initials;
  document.getElementById("user-display-name").textContent = displayName;
  const roleBadge = document.getElementById("user-role-badge");
  roleBadge.textContent = admin ? "Admin / Bendahara" : "Staff Administrasi";
  roleBadge.className = admin
    ? "inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-500/20 text-emerald-300"
    : "inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-sky-500/20 text-sky-300";
}

/**
 * Memperbarui 4 Kartu Statistik Dashboard
 */
export function renderDashboardStats({ santriList, filteredTagihan, allTagihan, bulanFilter }) {
  const aktifCount = santriList.filter((s) => s.status_aktif !== false).length;
  document.getElementById("stat-santri-aktif").textContent = String(aktifCount);
  document.getElementById("stat-santri-sub").textContent = `Dari ${santriList.length} total santri terdaftar`;

  // Gunakan tagihan sesuai filter bulan (atau semua jika bulan kosong) untuk ringkasan periode
  const scopeTagihan = bulanFilter
    ? allTagihan.filter((t) => t.bulan === bulanFilter)
    : filteredTagihan;

  const totalPemasukan = scopeTagihan.reduce((sum, t) => sum + (Number(t.total_terbayar) || 0), 0);
  const totalSisa = scopeTagihan.reduce((sum, t) => sum + (Number(t.sisa_tagihan) || 0), 0);
  const belumLunasCount = scopeTagihan.filter((t) => t.status !== "Lunas").length;
  const lunasCount = scopeTagihan.filter((t) => t.status === "Lunas").length;
  const pctLunas = scopeTagihan.length ? Math.round((lunasCount / scopeTagihan.length) * 100) : 0;

  document.getElementById("stat-pemasukan").textContent = formatRupiah(totalPemasukan);
  document.getElementById("stat-pemasukan-sub").textContent = bulanFilter
    ? `Periode ${formatBulanLabel(bulanFilter)}`
    : "Semua periode terpilih";

  document.getElementById("stat-sisa-tagihan").textContent = formatRupiah(totalSisa);
  document.getElementById("stat-sisa-sub").textContent = `${belumLunasCount} tagihan belum lunas`;

  document.getElementById("stat-kelunasan").textContent = `${pctLunas}%`;
  document.getElementById("stat-kelunasan-count").textContent = `(${lunasCount}/${scopeTagihan.length} tagihan)`;
  document.getElementById("stat-kelunasan-bar").style.width = `${pctLunas}%`;
}

/**
 * Mengisi opsi filter kelas & datalist dari data santri + pengaturan lembaga
 */
export function populateKelasOptions(santriList, lembaga) {
  const kelasSet = new Set(lembaga?.daftar_jenjang || []);
  santriList.forEach((s) => {
    if (s.jenjang_kelas) kelasSet.add(s.jenjang_kelas);
  });
  const sortedKelas = Array.from(kelasSet).sort((a, b) => a.localeCompare(b, "id"));

  const filterSelect = document.getElementById("filter-kelas");
  const prevValue = filterSelect.value;
  filterSelect.innerHTML = `<option value="">Semua Jenjang / Kelas</option>` +
    sortedKelas.map((k) => `<option value="${escapeHtml(k)}">${escapeHtml(k)}</option>`).join("");
  if (sortedKelas.includes(prevValue)) {
    filterSelect.value = prevValue;
  }

  const datalist = document.getElementById("jenjang-datalist");
  if (datalist) {
    datalist.innerHTML = sortedKelas.map((k) => `<option value="${escapeHtml(k)}"></option>`).join("");
  }
}

/**
 * Merender Tabel Monitoring Utama (Desktop) dan Kartu Responsif (Mobile)
 */
export function renderMonitoringTable({
  rows,
  santriMap,
  selectedIds,
  waTemplate,
}) {
  const tbody = document.getElementById("monitoring-table-body");
  const mobileList = document.getElementById("monitoring-mobile-list");
  const emptyState = document.getElementById("monitoring-empty-state");
  const countBadge = document.getElementById("monitoring-count-badge");
  const clearBtn = document.getElementById("btn-clear-selection");
  const selectAllCheckbox = document.getElementById("select-all-monitoring");

  countBadge.textContent = `${rows.length} data`;
  document.getElementById("selected-wa-count").textContent = String(selectedIds.size);
  clearBtn.classList.toggle("hidden", selectedIds.size === 0);

  if (rows.length === 0) {
    tbody.innerHTML = "";
    mobileList.innerHTML = "";
    emptyState.classList.remove("hidden");
    selectAllCheckbox.checked = false;
    return;
  }

  emptyState.classList.add("hidden");
  selectAllCheckbox.checked = rows.length > 0 && rows.every((r) => selectedIds.has(r.id_tagihan));

  // Desktop rows
  tbody.innerHTML = rows
    .map((t) => {
      const santri = santriMap.get(t.nis);
      const checked = selectedIds.has(t.id_tagihan);
      const waSent = Boolean(t.wa_terkirim);
      const waTitle = waSent && t.terakhir_kirim_wa
        ? `Terkirim: ${formatDateTime(t.terakhir_kirim_wa)}`
        : waSent
        ? "Sudah dikirim"
        : "Belum dikirim";

      const waMessage = renderWaMessage(waTemplate, t, santri);
      const waHref = buildWaLink(santri?.no_wa_wali, waMessage);

      return `
        <tr class="hover:bg-slate-50/80 transition ${checked ? "bg-emerald-50/40" : ""}">
          <td class="py-3 pl-4 pr-2">
            <input type="checkbox" class="row-select-cb rounded border-slate-300 text-emerald-600 focus:ring-emerald-500" data-id="${escapeHtml(t.id_tagihan)}" ${checked ? "checked" : ""} />
          </td>
          <td class="py-3 px-3 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">${escapeHtml(t.nis)}</td>
          <td class="py-3 px-3">
            <div class="font-semibold text-slate-900">${escapeHtml(t.nama_santri)}</div>
            <div class="text-[11px] text-slate-500">Wali: ${escapeHtml(santri?.nama_wali || "-")}</div>
          </td>
          <td class="py-3 px-3 text-xs text-slate-700 whitespace-nowrap">${escapeHtml(t.jenjang_kelas)}</td>
          <td class="py-3 px-3 text-right font-medium text-slate-700 whitespace-nowrap">${escapeHtml(formatRupiah(t.nominal_tagihan))}</td>
          <td class="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">${escapeHtml(formatBulanLabel(t.bulan))}</td>
          <td class="py-3 px-3 whitespace-nowrap">${renderStatusBadge(t.status)}</td>
          <td class="py-3 px-3 text-right font-bold whitespace-nowrap ${t.sisa_tagihan > 0 ? "text-rose-600" : "text-emerald-700"}">${escapeHtml(formatRupiah(t.sisa_tagihan))}</td>
          <td class="py-3 px-3 text-center whitespace-nowrap">
            <div class="inline-flex flex-col items-center gap-0.5" title="${escapeHtml(waTitle)}">
              ${
                waSent
                  ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
                      Terkirim
                    </span>`
                  : `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-500">
                      Belum
                    </span>`
              }
            </div>
          </td>
          <td class="py-3 pl-3 pr-4 text-right whitespace-nowrap">
            <div class="inline-flex items-center justify-end gap-1.5">
              ${
                t.sisa_tagihan > 0
                  ? `<button type="button" data-action="pay" data-id="${escapeHtml(t.id_tagihan)}"
                      class="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 text-xs font-semibold transition">Bayar</button>`
                  : ""
              }
              ${
                t.total_terbayar > 0
                  ? `<button type="button" data-action="receipt" data-id="${escapeHtml(t.id_tagihan)}"
                      class="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-2.5 py-1.5 text-xs font-semibold transition">Kwitansi</button>`
                  : ""
              }
              ${
                waHref
                  ? `<a href="${escapeHtml(waHref)}" target="_blank" rel="noopener noreferrer" data-action="send-wa" data-id="${escapeHtml(t.id_tagihan)}"
                      class="rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 px-2.5 py-1.5 text-xs font-semibold transition">Kirim WA</a>`
                  : `<span class="text-[11px] text-slate-400 px-1">No WA -</span>`
              }
              ${
                !waSent
                  ? `<button type="button" data-action="mark-wa" data-id="${escapeHtml(t.id_tagihan)}" title="Tandai Sudah Dikirim Manual"
                      class="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 px-2 py-1.5 text-[11px] font-medium transition">✓</button>`
                  : ""
              }
            </div>
          </td>
        </tr>
      `;
    })
    .join("");

  // Mobile cards
  mobileList.innerHTML = rows
    .map((t) => {
      const santri = santriMap.get(t.nis);
      const checked = selectedIds.has(t.id_tagihan);
      const waSent = Boolean(t.wa_terkirim);
      const waMessage = renderWaMessage(waTemplate, t, santri);
      const waHref = buildWaLink(santri?.no_wa_wali, waMessage);

      return `
        <div class="p-4 space-y-3 ${checked ? "bg-emerald-50/40" : "bg-white"}">
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-start gap-2.5 min-w-0">
              <input type="checkbox" class="row-select-cb mt-1 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500" data-id="${escapeHtml(t.id_tagihan)}" ${checked ? "checked" : ""} />
              <div class="min-w-0">
                <p class="font-bold text-sm text-slate-900 truncate">${escapeHtml(t.nama_santri)}</p>
                <p class="text-xs text-slate-500 font-mono">${escapeHtml(t.nis)} • ${escapeHtml(t.jenjang_kelas)}</p>
              </div>
            </div>
            ${renderStatusBadge(t.status)}
          </div>

          <div class="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-3 border border-slate-100">
            <div>
              <span class="text-slate-500 block">Periode</span>
              <span class="font-semibold text-slate-800">${escapeHtml(formatBulanLabel(t.bulan))}</span>
            </div>
            <div class="text-right">
              <span class="text-slate-500 block">Nominal SPP</span>
              <span class="font-semibold text-slate-800">${escapeHtml(formatRupiah(t.nominal_tagihan))}</span>
            </div>
            <div>
              <span class="text-slate-500 block">Status WA</span>
              <span class="font-semibold ${waSent ? "text-emerald-700" : "text-slate-500"}">${waSent ? "✓ Terkirim" : "Belum dikirim"}</span>
            </div>
            <div class="text-right">
              <span class="text-slate-500 block">Sisa Tagihan</span>
              <span class="font-bold ${t.sisa_tagihan > 0 ? "text-rose-600" : "text-emerald-700"}">${escapeHtml(formatRupiah(t.sisa_tagihan))}</span>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            ${
              t.sisa_tagihan > 0
                ? `<button type="button" data-action="pay" data-id="${escapeHtml(t.id_tagihan)}"
                    class="flex-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 text-xs font-semibold text-center">Bayar</button>`
                : ""
            }
            ${
              t.total_terbayar > 0
                ? `<button type="button" data-action="receipt" data-id="${escapeHtml(t.id_tagihan)}"
                    class="rounded-xl border border-slate-200 bg-white text-slate-700 px-3 py-2 text-xs font-semibold">Kwitansi</button>`
                : ""
            }
            ${
              waHref
                ? `<a href="${escapeHtml(waHref)}" target="_blank" rel="noopener noreferrer" data-action="send-wa" data-id="${escapeHtml(t.id_tagihan)}"
                    class="rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 px-3 py-2 text-xs font-semibold">Kirim WA</a>`
                : ""
            }
            ${
              !waSent
                ? `<button type="button" data-action="mark-wa" data-id="${escapeHtml(t.id_tagihan)}"
                    class="rounded-xl border border-slate-200 bg-white text-slate-600 px-3 py-2 text-xs font-medium">Tandai Terkirim</button>`
                : ""
            }
          </div>
        </div>
      `;
    })
    .join("");
}

/**
 * Merender Tabel Data Master Santri
 */
export function renderSantriTable(santriList, userProfile) {
  const tbody = document.getElementById("santri-table-body");
  const mobileList = document.getElementById("santri-mobile-list");
  const emptyState = document.getElementById("santri-empty-state");
  const admin = isAdmin(userProfile);

  if (!santriList.length) {
    tbody.innerHTML = "";
    mobileList.innerHTML = "";
    emptyState.classList.remove("hidden");
    return;
  }

  emptyState.classList.add("hidden");

  tbody.innerHTML = santriList
    .map(
      (s) => `
      <tr class="hover:bg-slate-50/80 transition">
        <td class="py-3 px-4 font-mono text-xs font-semibold text-slate-700">${escapeHtml(s.nis)}</td>
        <td class="py-3 px-4 font-semibold text-slate-900">${escapeHtml(s.nama)}</td>
        <td class="py-3 px-4 text-xs text-slate-700">${escapeHtml(s.jenjang_kelas)}</td>
        <td class="py-3 px-4 text-xs text-slate-700">${escapeHtml(s.nama_wali)}</td>
        <td class="py-3 px-4 font-mono text-xs text-slate-600">${escapeHtml(s.no_wa_wali)}</td>
        <td class="py-3 px-4 text-right font-semibold text-slate-800">${escapeHtml(formatRupiah(s.nominal_spp_bulanan))}</td>
        <td class="py-3 px-4 text-center">
          <span class="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
            s.status_aktif !== false
              ? "bg-emerald-100 text-emerald-800"
              : "bg-slate-100 text-slate-600"
          }">${s.status_aktif !== false ? "Aktif" : "Non-Aktif"}</span>
        </td>
        <td class="py-3 px-4 text-right whitespace-nowrap">
          ${
            admin
              ? `<div class="inline-flex items-center gap-1.5">
                  <button type="button" data-santri-action="edit" data-nis="${escapeHtml(s.nis)}" class="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50">Edit</button>
                  <button type="button" data-santri-action="delete" data-nis="${escapeHtml(s.nis)}" class="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50">Hapus</button>
                </div>`
              : `<span class="text-xs text-slate-400">Hanya Lihat</span>`
          }
        </td>
      </tr>
    `
    )
    .join("");

  mobileList.innerHTML = santriList
    .map(
      (s) => `
      <div class="p-4 space-y-2">
        <div class="flex items-start justify-between gap-2">
          <div>
            <p class="font-bold text-sm text-slate-900">${escapeHtml(s.nama)}</p>
            <p class="text-xs font-mono text-slate-500">${escapeHtml(s.nis)} • ${escapeHtml(s.jenjang_kelas)}</p>
          </div>
          <span class="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
            s.status_aktif !== false ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"
          }">${s.status_aktif !== false ? "Aktif" : "Non-Aktif"}</span>
        </div>
        <div class="text-xs text-slate-600 flex justify-between">
          <span>Wali: ${escapeHtml(s.nama_wali)} (${escapeHtml(s.no_wa_wali)})</span>
          <span class="font-bold text-slate-900">${escapeHtml(formatRupiah(s.nominal_spp_bulanan))}</span>
        </div>
        ${
          admin
            ? `<div class="flex gap-2 pt-1">
                <button type="button" data-santri-action="edit" data-nis="${escapeHtml(s.nis)}" class="flex-1 rounded-xl border border-slate-200 py-1.5 text-xs font-semibold text-slate-700">Edit</button>
                <button type="button" data-santri-action="delete" data-nis="${escapeHtml(s.nis)}" class="rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700">Hapus</button>
              </div>`
            : ""
        }
      </div>
    `
    )
    .join("");
}

/**
 * Merender Tabel Riwayat Transaksi
 */
export function renderTransaksiTable(transaksiList, userProfile) {
  const tbody = document.getElementById("transaksi-table-body");
  const mobileList = document.getElementById("transaksi-mobile-list");
  const emptyState = document.getElementById("transaksi-empty-state");
  const countEl = document.getElementById("transaksi-count");
  const admin = isAdmin(userProfile);

  countEl.textContent = String(transaksiList.length);

  if (!transaksiList.length) {
    tbody.innerHTML = "";
    mobileList.innerHTML = "";
    emptyState.classList.remove("hidden");
    return;
  }

  emptyState.classList.add("hidden");

  tbody.innerHTML = transaksiList
    .map(
      (trx) => `
      <tr class="hover:bg-slate-50/80 transition">
        <td class="py-3 px-4 font-mono text-xs font-bold text-slate-800 whitespace-nowrap">${escapeHtml(trx.no_kwitansi)}</td>
        <td class="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">${escapeHtml(formatTanggal(trx.tanggal_bayar))}</td>
        <td class="py-3 px-4">
          <div class="font-semibold text-slate-900">${escapeHtml(trx.nama_santri)}</div>
          <div class="text-[11px] font-mono text-slate-500">${escapeHtml(trx.nis)} • ${escapeHtml(trx.jenjang_kelas)}</div>
        </td>
        <td class="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">${escapeHtml(formatBulanLabel(trx.bulan))}</td>
        <td class="py-3 px-4 whitespace-nowrap">
          <span class="inline-flex px-2 py-0.5 rounded-md text-[11px] font-medium ${
            trx.metode_bayar === "Tunai" ? "bg-amber-50 text-amber-800 border border-amber-200" : "bg-sky-50 text-sky-800 border border-sky-200"
          }">${escapeHtml(trx.metode_bayar)}</span>
        </td>
        <td class="py-3 px-4 text-right font-bold text-emerald-700 whitespace-nowrap">${escapeHtml(formatRupiah(trx.nominal_bayar))}</td>
        <td class="py-3 px-4 text-xs text-slate-600">${escapeHtml(trx.petugas || "-")}</td>
        <td class="py-3 px-4 text-right whitespace-nowrap">
          <div class="inline-flex items-center gap-1.5">
            <button type="button" data-trx-action="print" data-kwitansi="${escapeHtml(trx.no_kwitansi)}" class="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50">Kwitansi</button>
            ${
              admin
                ? `<button type="button" data-trx-action="edit" data-kwitansi="${escapeHtml(trx.no_kwitansi)}" class="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100">Edit</button>`
                : ""
            }
          </div>
        </td>
      </tr>
    `
    )
    .join("");

  mobileList.innerHTML = transaksiList
    .map(
      (trx) => `
      <div class="p-4 space-y-2">
        <div class="flex items-start justify-between gap-2">
          <div>
            <p class="font-mono text-xs font-bold text-slate-900">${escapeHtml(trx.no_kwitansi)}</p>
            <p class="font-semibold text-sm text-slate-800">${escapeHtml(trx.nama_santri)}</p>
          </div>
          <span class="font-bold text-sm text-emerald-700">${escapeHtml(formatRupiah(trx.nominal_bayar))}</span>
        </div>
        <div class="text-xs text-slate-500 flex justify-between">
          <span>${escapeHtml(formatTanggal(trx.tanggal_bayar))} • ${escapeHtml(trx.metode_bayar)}</span>
          <span>${escapeHtml(formatBulanLabel(trx.bulan))}</span>
        </div>
        <div class="flex gap-2 pt-1">
          <button type="button" data-trx-action="print" data-kwitansi="${escapeHtml(trx.no_kwitansi)}" class="flex-1 rounded-xl border border-slate-200 py-1.5 text-xs font-semibold text-slate-700">Cetak Kwitansi</button>
          ${
            admin
              ? `<button type="button" data-trx-action="edit" data-kwitansi="${escapeHtml(trx.no_kwitansi)}" class="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">Edit</button>`
              : ""
          }
        </div>
      </div>
    `
    )
    .join("");
}

/**
 * Merender Daftar Penerima di Modal Kirim Pengingat WA
 */
export function renderWaRecipientList({ recipients, santriMap, waTemplate, activePreviewId }) {
  const container = document.getElementById("wa-recipient-list");
  document.getElementById("wa-modal-count").textContent = String(recipients.length);

  if (!recipients.length) {
    container.innerHTML = `<div class="p-6 text-center text-xs text-slate-500">Belum ada tagihan dipilih. Gunakan tombol "Pilih Belum Bayar/Tunggakan" atau centang di tabel.</div>`;
    return;
  }

  container.innerHTML = recipients
    .map((t) => {
      const santri = santriMap.get(t.nis);
      const msg = renderWaMessage(waTemplate, t, santri);
      const href = buildWaLink(santri?.no_wa_wali, msg);
      const isPreview = t.id_tagihan === activePreviewId;
      const sent = Boolean(t.wa_terkirim);

      return `
        <div class="p-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 transition ${isPreview ? "bg-emerald-50/70" : ""}" data-wa-preview="${escapeHtml(t.id_tagihan)}">
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <p class="text-xs font-bold text-slate-900 truncate">${escapeHtml(t.nama_santri)}</p>
              ${renderStatusBadge(t.status)}
            </div>
            <p class="text-[11px] text-slate-500 truncate mt-0.5">
              Wali: ${escapeHtml(santri?.nama_wali || "-")} • <span class="font-mono">${escapeHtml(santri?.no_wa_wali || "No WA kosong")}</span>
            </p>
            <p class="text-[11px] font-semibold text-rose-600 mt-0.5">Sisa: ${escapeHtml(formatRupiah(t.sisa_tagihan))}</p>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            ${
              sent
                ? `<span class="px-2 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-semibold">✓ Terkirim</span>`
                : `<button type="button" data-wa-mark="${escapeHtml(t.id_tagihan)}" class="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-medium text-slate-600" title="Tandai Sudah Dikirim Manual">Tandai</button>`
            }
            ${
              href
                ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" data-wa-send="${escapeHtml(t.id_tagihan)}"
                    class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold">Kirim WA</a>`
                : `<span class="text-[11px] text-rose-500">No WA -</span>`
            }
          </div>
        </div>
      `;
    })
    .join("");
}

/**
 * Merender Daftar Akun Petugas di Halaman Pengaturan (Admin Only)
 */
export function renderUsersList(users, currentUid) {
  const container = document.getElementById("users-list");
  if (!users.length) {
    container.innerHTML = `<p class="text-xs text-slate-500 py-3">Belum ada data akun petugas.</p>`;
    return;
  }

  container.innerHTML = users
    .map((u) => {
      const isSelf = u.uid === currentUid;
      const isUserAdmin = u.role === "admin";
      return `
        <div class="py-3 flex flex-wrap items-center justify-between gap-2">
          <div class="min-w-0">
            <p class="text-xs font-bold text-slate-900">${escapeHtml(u.nama)} ${isSelf ? '<span class="text-emerald-600">(Anda)</span>' : ""}</p>
            <p class="text-[11px] text-slate-500">${escapeHtml(u.email)}</p>
          </div>
          <div class="flex items-center gap-2">
            <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${isUserAdmin ? "bg-emerald-100 text-emerald-800" : "bg-sky-100 text-sky-800"}">
              ${isUserAdmin ? "Admin / Bendahara" : "Staff Administrasi"}
            </span>
            ${
              !isSelf
                ? `<button type="button" data-user-toggle="${escapeHtml(u.uid)}" data-aktif="${u.aktif !== false ? "true" : "false"}"
                    class="px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                      u.aktif !== false
                        ? "border-rose-200 text-rose-700 hover:bg-rose-50"
                        : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                    }">
                    ${u.aktif !== false ? "Nonaktifkan" : "Aktifkan"}
                  </button>`
                : ""
            }
          </div>
        </div>
      `;
    })
    .join("");
}
