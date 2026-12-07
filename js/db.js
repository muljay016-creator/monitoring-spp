/**
 * Modul Database Firestore:
 * - santri
 * - tagihan_spp
 * - riwayat_transaksi
 * - pengaturan (lembaga & wa_template)
 * - helper portal publik/wali santri (lookupPublicTagihanByNis)
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  runTransaction,
  writeBatch,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.2.0/firebase-firestore.js";
import { db, COLLECTIONS } from "./firebase-config.js";
import { isAdmin } from "./auth.js";
import {
  generateIdTagihan,
  generateNoKwitansi,
  getCurrentMonthYM,
  getPrevMonthYM,
  getTodayDateInput,
  normalizeWaNumber,
} from "./utils.js";

export const DEFAULT_LEMBAGA_SETTINGS = {
  nama_lembaga: "Pondok Pesantren Modern Al-Amanah",
  alamat_lembaga: "Jl. Pendidikan Islam No. 45, Kec. Sukamaju",
  no_telp: "(021) 8890-1234",
  kota: "Bogor",
  nama_bendahara: "Ust. Ahmad Hidayat, S.E.",
  nominal_spp_default: 350000,
  tanggal_jatuh_tempo: 10,
  daftar_jenjang: [
    "VII Putra",
    "VII Putri",
    "VIII Putra",
    "VIII Putri",
    "IX Putra",
    "IX Putri",
    "X MA",
    "XI MA",
    "XII MA",
  ],
};

export const DEFAULT_WA_TEMPLATE = `Assalamu'alaikum Wr. Wb.
Yth. Bapak/Ibu *{nama_wali}*,

Berikut informasi tagihan SPP santri dari Bagian Keuangan:
- Nama Santri : *{nama_santri}*
- NIS         : {nis}
- Kelas       : {jenjang_kelas}
- Periode     : {bulan}

Rincian Tagihan:
{rincian_tagihan}

*Total Sisa Tagihan: {total_tagihan}*

Mohon kesediaannya untuk melakukan pembayaran sebelum tanggal jatuh tempo. Apabila sudah membayar, mohon konfirmasi dengan mengirimkan bukti transfer.
Jazakumullahu khairan katsiran.
Wassalamu'alaikum Wr. Wb.`;

/**
 * Menghitung sisa_tagihan dan status otomatis tagihan SPP:
 * - sisa_tagihan == 0 -> 'Lunas'
 * - total_terbayar > 0 && sisa_tagihan > 0 -> 'Cicilan'
 * - total_terbayar == 0 & melewati jatuh tempo -> 'Tunggakan'
 * - lainnya -> 'Belum Bayar'
 */
export function computeTagihanStatus({
  nominal_tagihan,
  total_terbayar,
  bulan,
  dueDay = 10,
  forceTunggakanIfOverdue = false,
}) {
  const nominal = Math.max(0, Number(nominal_tagihan) || 0);
  const terbayar = Math.max(0, Number(total_terbayar) || 0);
  const sisa = Math.max(0, nominal - terbayar);

  if (sisa === 0) {
    return { sisa_tagihan: 0, status: "Lunas" };
  }

  const isOverdue = isBulanPastDue(bulan, dueDay);

  if (terbayar > 0 && sisa > 0) {
    if (forceTunggakanIfOverdue && isOverdue) {
      return { sisa_tagihan: sisa, status: "Tunggakan" };
    }
    return { sisa_tagihan: sisa, status: "Cicilan" };
  }

  if (isOverdue) {
    return { sisa_tagihan: sisa, status: "Tunggakan" };
  }

  return { sisa_tagihan: sisa, status: "Belum Bayar" };
}

/**
 * Mengecek apakah periode tagihan (YYYY-MM) sudah melewati tanggal jatuh tempo bulan berjalan
 */
export function isBulanPastDue(bulanYM, dueDay = 10, referenceDate = new Date()) {
  if (!bulanYM || !/^\d{4}-\d{2}$/.test(bulanYM)) return false;
  const currentYM = getCurrentMonthYM(referenceDate);
  if (bulanYM < currentYM) return true;
  if (bulanYM > currentYM) return false;
  return referenceDate.getDate() > Number(dueDay || 10);
}

/* =========================================================
   PENGATURAN LEMBAGA & TEMPLATE WA
========================================================= */

export async function fetchSettings() {
  const [lembagaSnap, waSnap] = await Promise.all([
    getDoc(doc(db, COLLECTIONS.PENGATURAN, "lembaga")),
    getDoc(doc(db, COLLECTIONS.PENGATURAN, "wa_template")),
  ]);

  const lembaga = lembagaSnap.exists()
    ? { ...DEFAULT_LEMBAGA_SETTINGS, ...lembagaSnap.data() }
    : { ...DEFAULT_LEMBAGA_SETTINGS };

  const waTemplate = waSnap.exists() && waSnap.data().template
    ? waSnap.data().template
    : DEFAULT_WA_TEMPLATE;

  return { lembaga, waTemplate };
}

export async function saveLembagaSettings(payload, currentProfile) {
  if (!isAdmin(currentProfile)) {
    throw new Error("Hanya Admin / Bendahara yang dapat mengubah pengaturan dasar.");
  }
  const clean = {
    nama_lembaga: String(payload.nama_lembaga || "").trim(),
    alamat_lembaga: String(payload.alamat_lembaga || "").trim(),
    no_telp: String(payload.no_telp || "").trim(),
    kota: String(payload.kota || "").trim(),
    nama_bendahara: String(payload.nama_bendahara || "").trim(),
    nominal_spp_default: Math.max(0, Number(payload.nominal_spp_default) || 0),
    tanggal_jatuh_tempo: Math.min(28, Math.max(1, Number(payload.tanggal_jatuh_tempo) || 10)),
    daftar_jenjang: Array.isArray(payload.daftar_jenjang)
      ? payload.daftar_jenjang.filter(Boolean)
      : DEFAULT_LEMBAGA_SETTINGS.daftar_jenjang,
    updated_at: serverTimestamp(),
  };

  await setDoc(doc(db, COLLECTIONS.PENGATURAN, "lembaga"), clean, { merge: true });
  return clean;
}

export async function saveWaTemplate(templateText, currentProfile) {
  if (!isAdmin(currentProfile)) {
    throw new Error("Hanya Admin / Bendahara yang dapat menyimpan template WA default.");
  }
  await setDoc(
    doc(db, COLLECTIONS.PENGATURAN, "wa_template"),
    { template: templateText, updated_at: serverTimestamp() },
    { merge: true }
  );
}

/* =========================================================
   DATA MASTER SANTRI
========================================================= */

export async function fetchAllSantri() {
  const snap = await getDocs(collection(db, COLLECTIONS.SANTRI));
  const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return list.sort((a, b) => String(a.nama || "").localeCompare(String(b.nama || ""), "id"));
}

export async function saveSantri(payload, isEdit, currentProfile) {
  if (!isAdmin(currentProfile)) {
    throw new Error("Hanya Admin / Bendahara yang dapat menambah atau mengubah data master santri.");
  }

  const nis = String(payload.nis || "").trim();
  if (!nis) throw new Error("NIS santri wajib diisi.");

  const santriRef = doc(db, COLLECTIONS.SANTRI, nis);
  if (!isEdit) {
    const existing = await getDoc(santriRef);
    if (existing.exists()) {
      throw new Error(`Santri dengan NIS ${nis} sudah terdaftar.`);
    }
  }

  const docData = {
    nis,
    nama: String(payload.nama || "").trim(),
    jenjang_kelas: String(payload.jenjang_kelas || "").trim(),
    nama_wali: String(payload.nama_wali || "").trim(),
    no_wa_wali: normalizeWaNumber(payload.no_wa_wali),
    nominal_spp_bulanan: Math.max(0, Number(payload.nominal_spp_bulanan) || 0),
    status_aktif: Boolean(payload.status_aktif),
    updated_at: serverTimestamp(),
  };

  if (!isEdit) {
    docData.created_at = serverTimestamp();
  }

  await setDoc(santriRef, docData, { merge: true });
  return { id: nis, ...docData };
}

export async function deleteSantri(nis, currentProfile) {
  if (!isAdmin(currentProfile)) {
    throw new Error("Staff Administrasi tidak memiliki izin menghapus data master santri.");
  }
  await deleteDoc(doc(db, COLLECTIONS.SANTRI, nis));
}

/* =========================================================
   TAGIHAN SPP
========================================================= */

export async function fetchAllTagihan() {
  const snap = await getDocs(collection(db, COLLECTIONS.TAGIHAN));
  const list = snap.docs.map((d) => ({ id_tagihan: d.id, ...d.data() }));
  return list.sort((a, b) => {
    if (a.bulan !== b.bulan) return String(b.bulan || "").localeCompare(String(a.bulan || ""));
    return String(a.nama_santri || "").localeCompare(String(b.nama_santri || ""), "id");
  });
}

/**
 * Membuat tagihan SPP bulanan untuk semua santri aktif yang belum memiliki
 * tagihan pada bulan terpilih.
 */
export async function generateMonthlyBills(bulan, dueDay = 10, currentProfile) {
  if (!isAdmin(currentProfile)) {
    throw new Error("Hanya Admin / Bendahara yang dapat membuat tagihan bulanan massal.");
  }
  if (!/^\d{4}-\d{2}$/.test(bulan)) {
    throw new Error("Format bulan tidak valid (gunakan YYYY-MM).");
  }

  const [santriList, existingTagihanSnap] = await Promise.all([
    fetchAllSantri(),
    getDocs(query(collection(db, COLLECTIONS.TAGIHAN), where("bulan", "==", bulan))),
  ]);

  const existingIds = new Set(existingTagihanSnap.docs.map((d) => d.id));
  const aktifSantri = santriList.filter((s) => s.status_aktif !== false);

  const batch = writeBatch(db);
  let createdCount = 0;

  for (const s of aktifSantri) {
    const idTagihan = generateIdTagihan(s.nis, bulan);
    if (existingIds.has(idTagihan)) continue;

    const nominal = Math.max(0, Number(s.nominal_spp_bulanan) || 0);
    const { sisa_tagihan, status } = computeTagihanStatus({
      nominal_tagihan: nominal,
      total_terbayar: 0,
      bulan,
      dueDay,
    });

    batch.set(doc(db, COLLECTIONS.TAGIHAN, idTagihan), {
      id_tagihan: idTagihan,
      nis: s.nis,
      nama_santri: s.nama,
      jenjang_kelas: s.jenjang_kelas,
      bulan,
      nominal_tagihan: nominal,
      total_terbayar: 0,
      sisa_tagihan,
      status,
      wa_terkirim: false,
      terakhir_kirim_wa: null,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
    createdCount++;
  }

  if (createdCount > 0) {
    await batch.commit();
  }

  return { createdCount, totalAktif: aktifSantri.length };
}

/**
 * Memperbarui tagihan yang sudah melewati tanggal jatuh tempo menjadi status `Tunggakan`
 */
export async function syncOverdueBills(dueDay = 10, includeCicilan = false) {
  const tagihanList = await fetchAllTagihan();
  const batch = writeBatch(db);
  let updatedCount = 0;

  for (const t of tagihanList) {
    if (t.status === "Lunas" || t.sisa_tagihan <= 0) continue;
    if (!isBulanPastDue(t.bulan, dueDay)) continue;
    if (t.status === "Tunggakan") continue;
    if (t.status === "Cicilan" && !includeCicilan) continue;

    batch.update(doc(db, COLLECTIONS.TAGIHAN, t.id_tagihan), {
      status: "Tunggakan",
      updated_at: serverTimestamp(),
    });
    updatedCount++;
  }

  if (updatedCount > 0) {
    await batch.commit();
  }
  return updatedCount;
}

/**
 * Memperbarui status pengiriman WhatsApp di Firestore
 */
export async function updateWaSentStatus(idTagihan, sent = true) {
  await updateDoc(doc(db, COLLECTIONS.TAGIHAN, idTagihan), {
    wa_terkirim: Boolean(sent),
    terakhir_kirim_wa: sent ? serverTimestamp() : null,
    updated_at: serverTimestamp(),
  });
}

export async function markWaSentBatch(idTagihanList) {
  if (!idTagihanList.length) return;
  const batch = writeBatch(db);
  for (const id of idTagihanList) {
    batch.update(doc(db, COLLECTIONS.TAGIHAN, id), {
      wa_terkirim: true,
      terakhir_kirim_wa: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
  }
  await batch.commit();
}

/* =========================================================
   PEMBAYARAN & RIWAYAT TRANSAKSI
========================================================= */

export async function fetchAllTransaksi() {
  const snap = await getDocs(collection(db, COLLECTIONS.TRANSAKSI));
  const list = snap.docs.map((d) => ({ no_kwitansi: d.id, ...d.data() }));
  return list.sort((a, b) => {
    const tglCompare = String(b.tanggal_bayar || "").localeCompare(String(a.tanggal_bayar || ""));
    if (tglCompare !== 0) return tglCompare;
    return String(b.no_kwitansi || "").localeCompare(String(a.no_kwitansi || ""));
  });
}

/**
 * Mencatat pembayaran baru secara atomik menggunakan Firestore Transaction.
 * Otomatis menghitung ulang `total_terbayar`, `sisa_tagihan`, dan `status`.
 */
export async function recordPayment(
  { id_tagihan, no_kwitansi, nominal_bayar, tanggal_bayar, metode_bayar, catatan },
  currentProfile,
  dueDay = 10
) {
  const bayar = Math.round(Number(nominal_bayar) || 0);
  if (bayar <= 0) throw new Error("Nominal bayar harus lebih besar dari Rp 0.");

  const tagihanRef = doc(db, COLLECTIONS.TAGIHAN, id_tagihan);
  const kwitansiNo = no_kwitansi || generateNoKwitansi(tanggal_bayar);
  const transaksiRef = doc(db, COLLECTIONS.TRANSAKSI, kwitansiNo);

  return await runTransaction(db, async (tx) => {
    const tagihanSnap = await tx.get(tagihanRef);
    if (!tagihanSnap.exists()) {
      throw new Error("Data tagihan tidak ditemukan.");
    }

    const t = tagihanSnap.data();
    const currentSisa = Math.max(0, Number(t.sisa_tagihan) || 0);
    if (bayar > currentSisa) {
      throw new Error(`Nominal bayar melebihi sisa tagihan (${currentSisa.toLocaleString("id-ID")}).`);
    }

    const newTotalTerbayar = (Number(t.total_terbayar) || 0) + bayar;
    const { sisa_tagihan, status } = computeTagihanStatus({
      nominal_tagihan: t.nominal_tagihan,
      total_terbayar: newTotalTerbayar,
      bulan: t.bulan,
      dueDay,
    });

    tx.update(tagihanRef, {
      total_terbayar: newTotalTerbayar,
      sisa_tagihan,
      status,
      updated_at: serverTimestamp(),
    });

    const transaksiData = {
      no_kwitansi: kwitansiNo,
      id_tagihan,
      nis: t.nis,
      nama_santri: t.nama_santri,
      jenjang_kelas: t.jenjang_kelas,
      bulan: t.bulan,
      nominal_bayar: bayar,
      tanggal_bayar,
      metode_bayar,
      catatan: String(catatan || "").trim(),
      petugas: currentProfile?.nama || currentProfile?.email || "Petugas",
      petugas_uid: currentProfile?.uid || "",
      created_at: serverTimestamp(),
    };

    tx.set(transaksiRef, transaksiData);

    return {
      transaksi: transaksiData,
      updatedTagihan: { ...t, id_tagihan, total_terbayar: newTotalTerbayar, sisa_tagihan, status },
    };
  });
}

/**
 * Mengedit transaksi pembayaran yang sudah tercatat (khusus Admin / Bendahara)
 * dan menghitung ulang total terbayar serta status tagihan secara atomik.
 */
export async function editPaymentTransaction(
  noKwitansi,
  { nominal_bayar, tanggal_bayar, metode_bayar, catatan },
  currentProfile,
  dueDay = 10
) {
  if (!isAdmin(currentProfile)) {
    throw new Error("Hanya Admin / Bendahara yang dapat mengedit riwayat transaksi.");
  }

  const newNominal = Math.round(Number(nominal_bayar) || 0);
  if (newNominal <= 0) throw new Error("Nominal bayar harus lebih besar dari Rp 0.");

  const transaksiRef = doc(db, COLLECTIONS.TRANSAKSI, noKwitansi);

  return await runTransaction(db, async (tx) => {
    const trxSnap = await tx.get(transaksiRef);
    if (!trxSnap.exists()) throw new Error("Data transaksi tidak ditemukan.");

    const oldTrx = trxSnap.data();
    const tagihanRef = doc(db, COLLECTIONS.TAGIHAN, oldTrx.id_tagihan);
    const tagihanSnap = await tx.get(tagihanRef);
    if (!tagihanSnap.exists()) throw new Error("Data tagihan terkait tidak ditemukan.");

    const t = tagihanSnap.data();
    const delta = newNominal - (Number(oldTrx.nominal_bayar) || 0);
    const newTotalTerbayar = Math.max(0, (Number(t.total_terbayar) || 0) + delta);

    if (newTotalTerbayar > Number(t.nominal_tagihan)) {
      throw new Error("Total terbayar setelah edit melebihi nominal tagihan SPP.");
    }

    const { sisa_tagihan, status } = computeTagihanStatus({
      nominal_tagihan: t.nominal_tagihan,
      total_terbayar: newTotalTerbayar,
      bulan: t.bulan,
      dueDay,
    });

    tx.update(tagihanRef, {
      total_terbayar: newTotalTerbayar,
      sisa_tagihan,
      status,
      updated_at: serverTimestamp(),
    });

    tx.update(transaksiRef, {
      nominal_bayar: newNominal,
      tanggal_bayar,
      metode_bayar,
      catatan: String(catatan || "").trim(),
      edited_by: currentProfile?.nama || currentProfile?.email || "Admin",
      updated_at: serverTimestamp(),
    });
  });
}

/* =========================================================
   HELPER PORTAL PUBLIK / WALI SANTRI (MASA DEPAN)
========================================================= */

/**
 * Helper terstruktur untuk Portal Wali Santri di masa mendatang (mis. cek-spp.html).
 * Mengambil daftar tagihan santri hanya berdasarkan NIS tanpa mengekspos data santri lain.
 */
export async function lookupPublicTagihanByNis(nis) {
  const cleanNis = String(nis || "").trim();
  if (!cleanNis) return [];

  const q = query(
    collection(db, COLLECTIONS.TAGIHAN),
    where("nis", "==", cleanNis),
    orderBy("bulan", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id_tagihan: d.id,
      nis: data.nis,
      nama_santri: data.nama_santri,
      jenjang_kelas: data.jenjang_kelas,
      bulan: data.bulan,
      nominal_tagihan: data.nominal_tagihan,
      total_terbayar: data.total_terbayar,
      sisa_tagihan: data.sisa_tagihan,
      status: data.status,
    };
  });
}

/* =========================================================
   SEED DATA DUMMY (PENGUJIAN AWAL)
========================================================= */

export async function seedDummyData(currentProfile) {
  if (!isAdmin(currentProfile)) {
    throw new Error("Hanya Admin / Bendahara yang dapat menjalankan Seed Data Dummy.");
  }

  const currentMonth = getCurrentMonthYM();
  const prevMonth = getPrevMonthYM();
  const todayStr = getTodayDateInput();
  const petugasNama = currentProfile?.nama || currentProfile?.email || "Bendahara";

  const dummySantri = [
    { nis: "2026001", nama: "Ahmad Fauzan Ramadhan", jenjang_kelas: "VII Putra", nama_wali: "Bpk. Hendra Kusuma", no_wa_wali: "6281234567001", nominal_spp_bulanan: 350000, status_aktif: true },
    { nis: "2026002", nama: "Siti Aisyah Azzahra", jenjang_kelas: "VII Putri", nama_wali: "Ibu Nurhayati", no_wa_wali: "6281234567002", nominal_spp_bulanan: 350000, status_aktif: true },
    { nis: "2026003", nama: "Muhammad Rizky Pratama", jenjang_kelas: "VIII Putra", nama_wali: "Bpk. Agus Salim", no_wa_wali: "6281234567003", nominal_spp_bulanan: 375000, status_aktif: true },
    { nis: "2026004", nama: "Fatimah Az-Zahra", jenjang_kelas: "VIII Putri", nama_wali: "Bpk. Lukman Hakim", no_wa_wali: "6281234567004", nominal_spp_bulanan: 375000, status_aktif: true },
    { nis: "2026005", nama: "Zaidan Al-Farizi", jenjang_kelas: "IX Putra", nama_wali: "Ibu Kartini", no_wa_wali: "6281234567005", nominal_spp_bulanan: 400000, status_aktif: true },
    { nis: "2026006", nama: "Nadia Putri Salsabila", jenjang_kelas: "IX Putri", nama_wali: "Bpk. Dedi Suryadi", no_wa_wali: "6281234567006", nominal_spp_bulanan: 400000, status_aktif: true },
    { nis: "2026007", nama: "Ibrahim Malik", jenjang_kelas: "X MA", nama_wali: "Bpk. Yusuf Mansyur", no_wa_wali: "6281234567007", nominal_spp_bulanan: 450000, status_aktif: true },
    { nis: "2026008", nama: "Khadijah Munawaroh", jenjang_kelas: "X MA", nama_wali: "Ibu Siti Aminah", no_wa_wali: "6281234567008", nominal_spp_bulanan: 450000, status_aktif: true },
    { nis: "2026009", nama: "Umar Abdul Aziz", jenjang_kelas: "XI MA", nama_wali: "Bpk. Bambang Hartono", no_wa_wali: "6281234567009", nominal_spp_bulanan: 450000, status_aktif: true },
    { nis: "2026010", nama: "Hafsah Nabila", jenjang_kelas: "XII MA", nama_wali: "Ibu Dewi Lestari", no_wa_wali: "6281234567010", nominal_spp_bulanan: 500000, status_aktif: true },
  ];

  const batch = writeBatch(db);

  // 1. Pengaturan default jika belum ada
  batch.set(
    doc(db, COLLECTIONS.PENGATURAN, "lembaga"),
    { ...DEFAULT_LEMBAGA_SETTINGS, updated_at: serverTimestamp() },
    { merge: true }
  );
  batch.set(
    doc(db, COLLECTIONS.PENGATURAN, "wa_template"),
    { template: DEFAULT_WA_TEMPLATE, updated_at: serverTimestamp() },
    { merge: true }
  );

  // 2. Santri + Tagihan 2 bulan + Contoh Transaksi
  dummySantri.forEach((s, idx) => {
    batch.set(doc(db, COLLECTIONS.SANTRI, s.nis), {
      ...s,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });

    // Bulan sebelumnya: sebagian besar Lunas, 2 santri Tunggakan
    const prevId = generateIdTagihan(s.nis, prevMonth);
    const isPrevUnpaid = idx === 4 || idx === 8;
    const prevPaid = isPrevUnpaid ? 0 : s.nominal_spp_bulanan;
    batch.set(doc(db, COLLECTIONS.TAGIHAN, prevId), {
      id_tagihan: prevId,
      nis: s.nis,
      nama_santri: s.nama,
      jenjang_kelas: s.jenjang_kelas,
      bulan: prevMonth,
      nominal_tagihan: s.nominal_spp_bulanan,
      total_terbayar: prevPaid,
      sisa_tagihan: s.nominal_spp_bulanan - prevPaid,
      status: isPrevUnpaid ? "Tunggakan" : "Lunas",
      wa_terkirim: isPrevUnpaid,
      terakhir_kirim_wa: isPrevUnpaid ? serverTimestamp() : null,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });

    if (!isPrevUnpaid) {
      const kwtPrev = `KWT-${prevMonth.replace("-", "")}10-00${idx + 1}`;
      batch.set(doc(db, COLLECTIONS.TRANSAKSI, kwtPrev), {
        no_kwitansi: kwtPrev,
        id_tagihan: prevId,
        nis: s.nis,
        nama_santri: s.nama,
        jenjang_kelas: s.jenjang_kelas,
        bulan: prevMonth,
        nominal_bayar: prevPaid,
        tanggal_bayar: `${prevMonth}-10`,
        metode_bayar: idx % 2 === 0 ? "Transfer/QRIS" : "Tunai",
        catatan: "Pembayaran SPP bulanan",
        petugas: petugasNama,
        petugas_uid: currentProfile?.uid || "",
        created_at: serverTimestamp(),
      });
    }

    // Bulan berjalan: variasi Lunas, Cicilan, Belum Bayar, Tunggakan
    const curId = generateIdTagihan(s.nis, currentMonth);
    let curPaid = 0;
    let curStatus = "Belum Bayar";
    let waSent = false;

    if (idx <= 2) {
      curPaid = s.nominal_spp_bulanan;
      curStatus = "Lunas";
    } else if (idx === 3 || idx === 6) {
      curPaid = Math.round(s.nominal_spp_bulanan * 0.5);
      curStatus = "Cicilan";
      waSent = idx === 3;
    } else if (idx === 4 || idx === 8) {
      curPaid = 0;
      curStatus = "Tunggakan";
      waSent = idx === 8;
    } else {
      curPaid = 0;
      curStatus = "Belum Bayar";
    }

    batch.set(doc(db, COLLECTIONS.TAGIHAN, curId), {
      id_tagihan: curId,
      nis: s.nis,
      nama_santri: s.nama,
      jenjang_kelas: s.jenjang_kelas,
      bulan: currentMonth,
      nominal_tagihan: s.nominal_spp_bulanan,
      total_terbayar: curPaid,
      sisa_tagihan: s.nominal_spp_bulanan - curPaid,
      status: curStatus,
      wa_terkirim: waSent,
      terakhir_kirim_wa: waSent ? serverTimestamp() : null,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });

    if (curPaid > 0) {
      const kwtCur = `KWT-${todayStr.replace(/-/g, "")}-D0${idx + 1}`;
      batch.set(doc(db, COLLECTIONS.TRANSAKSI, kwtCur), {
        no_kwitansi: kwtCur,
        id_tagihan: curId,
        nis: s.nis,
        nama_santri: s.nama,
        jenjang_kelas: s.jenjang_kelas,
        bulan: currentMonth,
        nominal_bayar: curPaid,
        tanggal_bayar: todayStr,
        metode_bayar: idx % 2 === 0 ? "Tunai" : "Transfer/QRIS",
        catatan: curStatus === "Cicilan" ? "Cicilan tahap 1" : "Pembayaran lunas SPP",
        petugas: petugasNama,
        petugas_uid: currentProfile?.uid || "",
        created_at: serverTimestamp(),
      });
    }
  });

  await batch.commit();
  return dummySantri.length;
}
