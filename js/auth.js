/**
 * Modul Autentikasi & Role-Based Access Control (RBAC)
 * Mendukung 2 role internal:
 *  - 'admin' (Admin / Bendahara): Akses penuh
 *  - 'staff' (Staff Administrasi): Akses operasional tanpa hapus master / ubah nominal dasar
 */

import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
} from "https://www.gstatic.com/firebasejs/11.2.0/firebase-auth.js";
import {
  doc,
  getDoc,
  setDoc,
  getDocs,
  updateDoc,
  collection,
  query,
  limit,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.2.0/firebase-firestore.js";
import { auth, db, COLLECTIONS, withSecondaryAuth } from "./firebase-config.js";

/**
 * Mengecek apakah user memiliki hak akses Admin / Bendahara
 */
export function isAdmin(userProfile) {
  return userProfile?.role === "admin";
}

/**
 * Login menggunakan Email & Password Firebase Authentication
 */
export async function loginWithEmail(email, password) {
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

/**
 * Logout dari sesi aktif
 */
export async function logoutUser() {
  await signOut(auth);
}

/**
 * Mengambil profil & role user dari koleksi `users/{uid}`.
 * Jika koleksi `users` masih benar-benar kosong (setup pertama kali),
 * user pertama yang berhasil login otomatis didaftarkan sebagai `admin`.
 */
export async function resolveUserProfile(firebaseUser) {
  if (!firebaseUser) return null;

  const userRef = doc(db, COLLECTIONS.USERS, firebaseUser.uid);
  const snap = await getDoc(userRef);

  if (snap.exists()) {
    const data = snap.data();
    if (data.aktif === false) {
      throw new Error("Akun Anda telah dinonaktifkan oleh Admin/Bendahara.");
    }
    return { uid: firebaseUser.uid, ...data };
  }

  // Cek apakah koleksi users masih kosong (bootstrap Admin pertama)
  const existingUsersSnap = await getDocs(query(collection(db, COLLECTIONS.USERS), limit(1)));
  if (existingUsersSnap.empty) {
    const firstAdminProfile = {
      uid: firebaseUser.uid,
      email: firebaseUser.email || "",
      nama: firebaseUser.displayName || (firebaseUser.email ? firebaseUser.email.split("@")[0] : "Admin Utama"),
      role: "admin",
      aktif: true,
      created_at: serverTimestamp(),
    };
    await setDoc(userRef, firstAdminProfile);
    return { ...firstAdminProfile };
  }

  throw new Error("Akun tidak terdaftar pada daftar petugas internal. Hubungi Admin/Bendahara.");
}

/**
 * Mendengarkan perubahan status login Firebase Auth
 */
export function subscribeAuthState(onAuthenticated, onUnauthenticated, onError) {
  return onAuthStateChanged(
    auth,
    async (firebaseUser) => {
      if (!firebaseUser) {
        onUnauthenticated();
        return;
      }
      try {
        const profile = await resolveUserProfile(firebaseUser);
        onAuthenticated(profile);
      } catch (err) {
        await signOut(auth);
        if (onError) onError(err);
        onUnauthenticated();
      }
    },
    (authErr) => {
      if (onError) onError(authErr);
      onUnauthenticated();
    }
  );
}

/**
 * Membuat akun Staff / Admin baru oleh Admin yang sedang login
 * menggunakan instance secondary auth agar Admin tidak ter-logout.
 */
export async function createStaffAccount({ nama, email, password, role = "staff" }, currentProfile) {
  if (!isAdmin(currentProfile)) {
    throw new Error("Hanya Admin / Bendahara yang dapat membuat akun petugas.");
  }

  const normalizedRole = role === "admin" ? "admin" : "staff";
  const newUid = await withSecondaryAuth(async (secAuth) => {
    const cred = await createUserWithEmailAndPassword(secAuth, email.trim(), password);
    const uid = cred.user.uid;
    await signOut(secAuth);
    return uid;
  });

  const userDoc = {
    uid: newUid,
    nama: nama.trim(),
    email: email.trim().toLowerCase(),
    role: normalizedRole,
    aktif: true,
    created_at: serverTimestamp(),
  };

  await setDoc(doc(db, COLLECTIONS.USERS, newUid), userDoc);
  return userDoc;
}

/**
 * Mengambil seluruh daftar akun petugas (Admin only)
 */
export async function fetchAllUsers() {
  const snap = await getDocs(collection(db, COLLECTIONS.USERS));
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
}

/**
 * Mengubah role atau status aktif akun petugas (Admin only)
 */
export async function updateUserAccount(uid, updates, currentProfile) {
  if (!isAdmin(currentProfile)) {
    throw new Error("Akses ditolak: hanya Admin yang dapat mengubah akun petugas.");
  }
  await updateDoc(doc(db, COLLECTIONS.USERS, uid), updates);
}
