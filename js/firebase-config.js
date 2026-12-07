/**
 * Konfigurasi Firebase & Inisialisasi SDK Modular (v11.2.0)
 * -----------------------------------------------------------------
 * Ganti nilai pada objek `firebaseConfig` di bawah ini sesuai dengan
 * Project Settings -> Web App di Firebase Console Anda.
 */

import { initializeApp, getApps, deleteApp } from "https://www.gstatic.com/firebasejs/11.2.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.2.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.2.0/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "GANTI_DENGAN_API_KEY_ANDA",
  authDomain: "GANTI_DENGAN_PROJECT_ID.firebaseapp.com",
  projectId: "GANTI_DENGAN_PROJECT_ID",
  storageBucket: "GANTI_DENGAN_PROJECT_ID.firebasestorage.app",
  messagingSenderId: "GANTI_DENGAN_SENDER_ID",
  appId: "GANTI_DENGAN_APP_ID"
};

export const COLLECTIONS = {
  SANTRI: "santri",
  TAGIHAN: "tagihan_spp",
  TRANSAKSI: "riwayat_transaksi",
  USERS: "users",
  PENGATURAN: "pengaturan",
};

/**
 * Mengecek apakah konfigurasi Firebase sudah diisi oleh pengguna.
 */
export function isFirebaseConfigured() {
  return (
    Boolean(firebaseConfig.apiKey) &&
    !firebaseConfig.apiKey.startsWith("GANTI_DENGAN_") &&
    Boolean(firebaseConfig.projectId) &&
    !firebaseConfig.projectId.startsWith("GANTI_DENGAN_")
  );
}

// Inisialisasi aplikasi utama Firebase
export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

/**
 * Membuat instance Auth sekunder sementara agar Admin dapat mendaftarkan
 * akun Staff baru tanpa mengeluarkan (sign-out) sesi Admin yang sedang aktif.
 */
export async function withSecondaryAuth(callback) {
  const secondaryName = "secondary-staff-creator";
  const existing = getApps().find((a) => a.name === secondaryName);
  const secondaryApp = existing || initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  try {
    return await callback(secondaryAuth);
  } finally {
    try {
      await deleteApp(secondaryApp);
    } catch {
      // Abaikan jika sudah dihapus
    }
  }
}
