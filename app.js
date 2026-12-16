// app.js — ABSENMURID Kelas XI-D SMAN 1 BOLAANG
import {
  auth, db, collection, doc, getDoc, getDocs, setDoc, updateDoc,
  addDoc, deleteDoc, query, where, orderBy, limit, serverTimestamp, writeBatch,
  onAuthStateChanged, signInWithEmailAndPassword, signOut, updatePassword, reauthenticateWithCredential, EmailAuthProvider
} from "./firebase.js";

// ============================================================
// KONSTANTA KELAS & DAFTAR SISWA
// ============================================================
const SCHOOL_NAME  = "SMAN 1 BOLAANG";
const KELAS        = "XI-D";
const WALI_KELAS   = "Fahri Laode, S.Pd";

const NAMA_SISWA = [
  "Fauzi Syahputra Mamonto",
  "Givri Hutti",
  "Safira Febianti Bawone",
  "Moh Septiawan Paputungan",
  "Nahda Naira Asnawi",
  "Wahyu Abjul",
  "Abbiburahman Putra Mokogow",
  "Permata Asti Mokoginta",
  "Munarman Mamonto",
  "Aliya Paputungan",
  "Moh Mahfudzi",
  "Siti Nurfaina Mamonto",
  "Rafa Paputungan",
  "Moh Apriansyah Potabuga",
  "Meysila Woy",
  "Fitral Pinontoa",
  "Nurul Naz'la Paputungan",
  "Prawira Ramadhana Saputra",
  "Putri Kalsa Damanik",
  "Aditya Wahyu Marsya",
  "Moh Rasky Aliansyah R. Mandagi",
  "Usman Abuhasan",
  "Salsabila Paputungan",
  "Ragil Datuela",
  "Syafira Imanda Mokodompit",
  "Fadlan Paputungan",
  "Nurfadila Gobel",
  "Pitriyanti Zamandulak",
  "Fadyl Pesik",
  "Siti Nurfalah Mamonto",
  "Safa Marwa Dilapanga",
  "Nabila Ladua"
];

const SISWA = NAMA_SISWA.map((nama, i) => ({
  nis: "2024" + String(i + 1).padStart(3, "0"),
  nama,
  kelas: KELAS,
  username: "siswa" + String(i + 1).padStart(2, "0")
}));

const STATUS = {
  H: { label: "Hadir", cls: "b-green",  btn: "on-h" },
  S: { label: "Sakit", cls: "b-amber",  btn: "on-s" },
  I: { label: "Izin",  cls: "b-blue",   btn: "on-i" },
  A: { label: "Alfa",  cls: "b-red",    btn: "on-a" },
  B: { label: "Bolos", cls: "b-purple", btn: "on-b" }
};
const STATUS_KEYS = ["H","S","I","A","B"];

// ============================================================
// UTIL
// ============================================================
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const svgIcon = (d, cls="") => `<svg class="${cls}" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
const todayISO = () => {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off*60000).toISOString().slice(0,10);
};
const fmtTanggal = iso => new Date(iso + "T00:00:00").toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric"});

function toast(msg, type="") {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "toast show " + type;
  clearTimeout(t._tm);
  t._tm = setTimeout(() => t.classList.remove("show"), 2800);
}

// ============================================================
// STATE
// ============================================================
const state = {
  user: null,
  role: null,
  page: "dashboard",
  selectedRole: "siswa",
  siswa: [],
  attendance: {},        // key: `${tanggal}|${nis}` -> status
  absensiDate: todayISO(),
  todayAttendance: [],   // array of docs for today
  notifikasi: [
    {judul:"Rapat Wali Kelas", isi:"Rapat evaluasi absensi kelas XI-D diadakan Senin depan.", tgl:"15 Mei 2024"},
    {judul:"Rekap Bulanan",    isi:"Rekap kehadiran bulan ini sudah bisa dilihat di menu Laporan.", tgl:"12 Mei 2024"},
    {judul:"Batas Izin",       isi:"Izin tidak masuk wajib disertai surat dari orang tua/wali.", tgl:"10 Mei 2024"}
  ]
};

// Data awal dan akun Firebase dibuat melalui scripts/provision-users.mjs
// dengan Firebase Admin SDK. Browser tidak pernah membuat akun/role istimewa.

// ============================================================
// AUTENTIKASI
// ============================================================
const AUTH_EMAIL_DOMAIN = "absen-bc0f8.firebaseapp.com";
function usernameToAuthEmail(username) {
  const uname = String(username || "").trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(uname)) throw new Error("Format username tidak valid.");
  return `${uname}@${AUTH_EMAIL_DOMAIN}`;
}

async function loginUsername(username, password, requestedRole) {
  const uname = (username || "").trim().toLowerCase();
  if (!uname) throw new Error("Username wajib diisi.");
  if (!password) throw new Error("Password wajib diisi.");
  const credential = await signInWithEmailAndPassword(auth, usernameToAuthEmail(uname), password);
  try {
    const snap = await getDoc(doc(db, "users", uname));
    if (!snap.exists()) throw new Error("Profil akun belum disiapkan admin.");
    const u = snap.data();
    if (u.uid !== credential.user.uid) throw new Error("Identitas akun tidak cocok dengan profil.");
    const dbRole = String(u.role || "").toLowerCase();
    if (requestedRole && dbRole !== requestedRole) throw new Error(`Akun ini terdaftar sebagai ${dbRole.toUpperCase()}, bukan ${requestedRole.toUpperCase()}.`);
    return { username:uname, uid:credential.user.uid, role:dbRole, name:u.name || uname, kelas:u.kelas || KELAS, nis:u.nis || "", nip:u.nip || "" };
  } catch (err) {
    await signOut(auth);
    throw err;
  }
}

// ============================================================
// UI: LOGIN
// ============================================================
let loginBusy = false;

document.querySelectorAll(".role").forEach(btn => {
  btn.addEventListener("click", () => {
    if (loginBusy) return;
    document.querySelectorAll(".role").forEach(b => {
      b.classList.remove("active");
      b.setAttribute("aria-selected","false");
    });
    btn.classList.add("active");
    btn.setAttribute("aria-selected","true");
    state.selectedRole = btn.dataset.role;
  });
});

$("#togglePw").addEventListener("click", () => {
  const inp = $("#password");
  const isPw = inp.type === "password";
  inp.type = isPw ? "text" : "password";
  $("#togglePw").setAttribute("aria-label", isPw ? "Sembunyikan password" : "Tampilkan password");
});

$("#forgotBtn").addEventListener("click", () => {
  showMsg("Lupa password: hubungi admin atau wali kelas untuk reset password akun Anda.", "info");
});

$("#helpBtn").addEventListener("click", () => {
  showMsg("Gunakan username dan password yang diberikan admin sekolah.", "info");
});

function showMsg(text, type="error") {
  const el = $("#loginMsg");
  el.textContent = text;
  el.className = "msg show " + type;
}

$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (loginBusy) return;

  const username = $("#username").value.trim();
  const password = $("#password").value;
  const boxUser = $("#boxUser"), boxPass = $("#boxPass");
  boxUser.classList.remove("err"); boxPass.classList.remove("err");

  if (!username) { boxUser.classList.add("err"); showMsg("Username wajib diisi.", "error"); return; }
  if (!password) { boxPass.classList.add("err"); showMsg("Password wajib diisi.", "error"); return; }

  loginBusy = true;
  const btn = $("#loginBtn");
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span><span>Memverifikasi...</span>';
  $("#loginMsg").className = "msg";

  try {
    const user = await loginUsername(username, password, state.selectedRole);
    showMsg(`Login berhasil. Selamat datang, ${user.name}.`, "ok");
    // onAuthStateChanged akan memuat profil dan membuka aplikasi.
  } catch (err) {
    boxPass.classList.add("err");
    showMsg(err.message || "Login gagal.", "error");
    btn.disabled = false;
    btn.innerHTML = '<span id="loginBtnText">MASUK</span>';
    loginBusy = false;
  }
});

// ============================================================
// SESI
// ============================================================
async function restoreSession() {
  const current = auth.currentUser;
  if (!current || !current.email) return null;
  const username = current.email.split("@")[0].toLowerCase();
  const snap = await getDoc(doc(db, "users", username));
  if (!snap.exists()) { await signOut(auth); return null; }
  const u = snap.data();
  if (u.uid !== current.uid) { await signOut(auth); return null; }
  return { username, uid:current.uid, role:u.role, name:u.name || username, kelas:u.kelas || KELAS, nis:u.nis || "", nip:u.nip || "" };
}

function enterApp(user) {
  state.user = user;
  state.role = user.role;
  state.page = "dashboard";
  $("#loginView").classList.add("hidden");
  $("#appView").classList.remove("hidden");
  $("#brandSchool").textContent = `${SCHOOL_NAME} — Kelas ${KELAS}`;
  $("#sbSchool").textContent = `Kelas ${KELAS} — ${SCHOOL_NAME}`;
  $("#userName").textContent = user.name;
  $("#userRole").textContent = user.role.toUpperCase() + " • " + (user.role === "siswa" ? user.kelas : KELAS);
  $("#userAvatar").textContent = user.name.split(" ").map(w=>w[0]).slice(0,2).join("").toUpperCase();
  renderNav();
  renderPage("dashboard");
  loginBusy = false;
}

async function logout() {
  try { await signOut(auth); } catch (e) { console.error("Logout Firebase gagal", e); }
  state.user = null; state.role = null; state.page = "dashboard";
  state.attendance = {}; state.todayAttendance = [];
  $("#appView").classList.add("hidden");
  $("#loginView").classList.remove("hidden");
  $("#password").value = "";
  $("#loginMsg").className = "msg";
  $("#loginBtn").disabled = false;
  $("#loginBtn").innerHTML = '<span id="loginBtnText">MASUK</span>';
  $("#sidebar").classList.remove("open");
  $("#overlay").classList.remove("show");
}
$("#logoutBtn").addEventListener("click", logout);

// ============================================================
// NAVIGASI
// ============================================================
const NAV = {
  admin: [
    {id:"dashboard", label:"Dashboard", icon:"M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z"},
    {id:"absensi",   label:"Absensi",   icon:"M19 3h-1V1h-2v2H8V1H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11zM7 10h5v5H7z"},
    {id:"siswa",     label:"Data Siswa", icon:"M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"},
    {id:"guru",      label:"Wali Kelas", icon:"M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"},
    {id:"laporan",   label:"Laporan Absensi", icon:"M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z"},
    {id:"notifikasi",label:"Notifikasi", icon:"M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"},
    {id:"log",       label:"Log Aktivitas", icon:"M13 3c-4.97 0-9 4.03-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42C8.27 19.99 10.51 21 13 21c4.97 0 9-4.03 9-9s-4.03-9-9-9zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z"},
    {id:"pengaturan",label:"Pengaturan", icon:"M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"}
  ],
  guru: [
    {id:"dashboard", label:"Dashboard", icon:"M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z"},
    {id:"absensi",   label:"Absensi",   icon:"M19 3h-1V1h-2v2H8V1H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11zM7 10h5v5H7z"},
    {id:"siswa",     label:"Data Siswa", icon:"M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"},
    {id:"laporan",   label:"Laporan Absensi", icon:"M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z"},
    {id:"notifikasi",label:"Notifikasi", icon:"M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"},
    {id:"pengaturan",label:"Pengaturan", icon:"M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"}
  ],
  siswa: [
    {id:"dashboard", label:"Dashboard", icon:"M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z"},
    {id:"riwayat",   label:"Riwayat Absensi", icon:"M19 3h-1V1h-2v2H8V1H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11z"},
    {id:"notifikasi",label:"Notifikasi", icon:"M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"},
    {id:"pengaturan",label:"Pengaturan", icon:"M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"}
  ]
};

function renderNav() {
  const items = NAV[state.role] || [];
  $("#sbNav").innerHTML = items.map(it => `
    <button class="nav-item ${it.id===state.page?'active':''}" data-page="${it.id}">
      ${svgIcon(it.icon)}
      <span>${esc(it.label)}</span>
    </button>`).join("");
  $("#sbNav").querySelectorAll(".nav-item").forEach(b => {
    b.addEventListener("click", () => {
      renderPage(b.dataset.page);
      $("#sidebar").classList.remove("open");
      $("#overlay").classList.remove("show");
    });
  });
}

$("#hamburger").addEventListener("click", () => {
  $("#sidebar").classList.add("open");
  $("#overlay").classList.add("show");
});
$("#overlay").addEventListener("click", () => {
  $("#sidebar").classList.remove("open");
  $("#overlay").classList.remove("show");
});

// ============================================================
// ROUTER
// ============================================================
async function renderPage(pageId) {
  const allowed = (NAV[state.role] || []).map(n => n.id);
  if (!allowed.includes(pageId)) pageId = "dashboard";
  state.page = pageId;
  $("#sbNav").querySelectorAll(".nav-item").forEach(b => {
    b.classList.toggle("active", b.dataset.page === pageId);
  });
  const meta = (NAV[state.role] || []).find(n => n.id === pageId);
  $("#pageTitle").textContent = meta ? meta.label : "Dashboard";

  const c = $("#content");
  c.innerHTML = `<div class="page-card"><h3>Memuat...</h3></div>`;

  try {
    if (pageId === "dashboard")     { await loadTodayAttendance(); if (state.role !== "siswa") await loadSiswaIfNeeded(); c.innerHTML = await viewDashboard(); bindDashboard(); return; }
    if (pageId === "absensi")       { await loadSiswaIfNeeded(); await loadAttendance(state.absensiDate); c.innerHTML = viewAbsensi(); bindAbsensi(); return; }
    if (pageId === "siswa")         { await loadSiswaIfNeeded(); c.innerHTML = viewSiswa(); bindStudentSearch(); return; }
    if (pageId === "guru")          { c.innerHTML = viewGuru(); return; }
    if (pageId === "laporan")       { await loadSiswaIfNeeded(); c.innerHTML = await viewLaporan(); bindReportExport(); return; }
    if (pageId === "notifikasi")    { c.innerHTML = viewNotifikasi(); return; }
    if (pageId === "log")           { c.innerHTML = await viewLog(); return; }
    if (pageId === "pengaturan")    { c.innerHTML = viewPengaturan(); bindPengaturan(); return; }
    if (pageId === "riwayat")       { c.innerHTML = await viewRiwayat(); return; }
    c.innerHTML = await viewDashboard(); bindDashboard();
  } catch (err) {
    console.error(err);
    c.innerHTML = `<div class="page-card"><h3>Terjadi kesalahan</h3><p class="desc">${esc(err.message)}</p></div>`;
  }
}

async function loadSiswaIfNeeded() {
  if (state.siswa.length) return;
  const qs = await getDocs(collection(db, "students"));
  state.siswa = [];
  qs.forEach(d => state.siswa.push(d.data()));
  state.siswa.sort((a,b) => a.nis.localeCompare(b.nis));
}

// ============================================================
// ABSENSI — inti fitur
// ============================================================
// Load absensi untuk tanggal tertentu ke state.attendance
async function loadAttendance(dateStr) {
  // reset key untuk tanggal ini saja
  Object.keys(state.attendance).forEach(k => {
    if (k.startsWith(dateStr + "|")) delete state.attendance[k];
  });
  const qs = await getDocs(query(
    collection(db, "attendance"),
    where("kelas", "==", KELAS),
    where("tanggal", "==", dateStr)
  ));
  qs.forEach(d => {
    const a = d.data();
    state.attendance[`${dateStr}|${a.nis}`] = a.status;
  });
}

async function loadTodayAttendance() {
  const tgl = todayISO();
  // Siswa hanya mengambil catatan miliknya; guru/admin melihat rekap kelas.
  const filters = state.role === "siswa"
    ? [where("nis", "==", state.user.nis), where("tanggal", "==", tgl)]
    : [where("kelas", "==", KELAS), where("tanggal", "==", tgl)];
  const qs = await getDocs(query(collection(db, "attendance"), ...filters));
  state.todayAttendance = [];
  qs.forEach(d => state.todayAttendance.push(d.data()));
}

function viewAbsensi() {
  const dateStr = state.absensiDate;
  const list = state.siswa.length ? state.siswa : SISWA;
  const maxDate = todayISO();

  const rows = list.map((s, i) => {
    const key = `${dateStr}|${s.nis}`;
    const cur = state.attendance[key] || "";
    return `<tr>
      <td>${i+1}</td>
      <td><b>${esc(s.nama)}</b></td>
      <td>${esc(s.nis)}</td>
      <td>
        <div class="att-actions" data-key="${esc(key)}" data-nis="${esc(s.nis)}">
          ${STATUS_KEYS.map(st => `<button class="att-btn ${cur===st?STATUS[st].btn:''}" data-st="${st}" title="${STATUS[st].label}">${st}</button>`).join("")}
        </div>
      </td>
    </tr>`;
  }).join("") || `<tr><td colspan="4" style="text-align:center;color:#94a3b8;padding:20px">Belum ada siswa. Tunggu seed selesai.</td></tr>`;

  const summary = { H:0, S:0, I:0, A:0, B:0 };
  Object.keys(state.attendance).forEach(k => {
    if (k.startsWith(dateStr + "|")) {
      const st = state.attendance[k];
      if (summary[st] !== undefined) summary[st]++;
    }
  });
  const totalMarked = Object.values(summary).reduce((a,b) => a+b, 0);

  return `
    <div class="page-card">
      <h3>Absensi Kelas ${esc(KELAS)}</h3>
      <p class="desc">Pilih tanggal, tandai H (Hadir) / S (Sakit) / I (Izin) / A (Alfa) / B (Bolos), lalu Simpan.</p>
      <div class="toolbar">
        <input type="date" class="date-input" id="dateAbsen" value="${dateStr}" max="${maxDate}">
        <button class="btn-sm btn-green" id="btnSemuaHadir">${svgIcon("M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z")} Semua Hadir</button>
        <button class="btn-sm btn-blue" id="btnSimpanAbsensi">${svgIcon("M17 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V7l-4-4zm-5 16c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3zm3-10H5V5h10v4z")} Simpan Absensi</button>
        <button class="btn-sm btn-ghost" id="btnResetAbsensi">Reset Form</button>
      </div>
      <div class="mini-summary" id="absensiSummary">
        <span>Hadir: <b style="color:#15803d" id="sumH">${summary.H}</b></span>
        <span>Sakit: <b style="color:#b45309" id="sumS">${summary.S}</b></span>
        <span>Izin: <b style="color:#1d4ed8" id="sumI">${summary.I}</b></span>
        <span>Alfa: <b style="color:#b91c1c" id="sumA">${summary.A}</b></span>
        <span>Bolos: <b style="color:#6d28d9" id="sumB">${summary.B}</b></span>
        <span>Total ditandai: <b id="sumTotal">${totalMarked}</b> / ${list.length}</span>
      </div>
      <div style="overflow-x:auto">
        <table class="tbl">
          <thead><tr><th>#</th><th>Nama Siswa</th><th>NIS</th><th>Status</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`;
}

function updateAbsensiSummaryUI() {
  const dateStr = state.absensiDate;
  const summary = { H:0, S:0, I:0, A:0, B:0 };
  Object.keys(state.attendance).forEach(k => {
    if (k.startsWith(dateStr + "|")) {
      const st = state.attendance[k];
      if (summary[st] !== undefined) summary[st]++;
    }
  });
  const setTxt = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  setTxt("#sumH", summary.H);
  setTxt("#sumS", summary.S);
  setTxt("#sumI", summary.I);
  setTxt("#sumA", summary.A);
  setTxt("#sumB", summary.B);
  setTxt("#sumTotal", Object.values(summary).reduce((a,b)=>a+b,0));
}

function bindAbsensi() {
  // Ganti tanggal → load ulang dari Firestore
  const dateInput = $("#dateAbsen");
  if (dateInput) {
    dateInput.addEventListener("change", async () => {
      const d = dateInput.value;
      if (!d) return;
      state.absensiDate = d;
      await loadAttendance(d);
      renderPage("absensi");
    });
  }

  // Klik H/S/I/A/B
  document.querySelectorAll(".att-actions").forEach(group => {
    group.querySelectorAll(".att-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const key = group.dataset.key;
        const st = btn.dataset.st;
        state.attendance[key] = st;
        group.querySelectorAll(".att-btn").forEach(b => {
          b.classList.remove("on-h","on-s","on-i","on-a","on-b");
        });
        btn.classList.add(STATUS[st].btn);
        updateAbsensiSummaryUI();
      });
    });
  });

  // Semua Hadir
  const allH = $("#btnSemuaHadir");
  if (allH) {
    allH.addEventListener("click", () => {
      const list = state.siswa.length ? state.siswa : SISWA;
      const dateStr = state.absensiDate;
      list.forEach(s => { state.attendance[`${dateStr}|${s.nis}`] = "H"; });
      // update UI semua tombol
      document.querySelectorAll(".att-actions").forEach(group => {
        group.querySelectorAll(".att-btn").forEach(b => b.classList.remove("on-h","on-s","on-i","on-a","on-b"));
        const btnH = group.querySelector(`.att-btn[data-st="H"]`);
        if (btnH) btnH.classList.add("on-h");
      });
      updateAbsensiSummaryUI();
      toast("Semua siswa ditandai Hadir. Klik Simpan untuk menyimpan.", "");
    });
  }

  // Simpan
  const simpan = $("#btnSimpanAbsensi");
  if (simpan) {
    simpan.addEventListener("click", async () => {
      const dateStr = state.absensiDate;
      const list = state.siswa.length ? state.siswa : SISWA;
      const entries = [];
      for (const s of list) {
        const st = state.attendance[`${dateStr}|${s.nis}`];
        if (st) entries.push({ nis: s.nis, nama: s.nama, status: st });
      }
      if (!entries.length) { toast("Belum ada siswa ditandai untuk tanggal ini.", "err"); return; }

      simpan.disabled = true;
      simpan.innerHTML = '<span class="spinner" style="border-color:rgba(255,255,255,.4);border-top-color:#fff"></span> Menyimpan...';
      try {
        const batch = writeBatch(db);
        for (const e of entries) {
          const docId = `${dateStr}_${e.nis}`;
          batch.set(doc(db, "attendance", docId), {
            tanggal: dateStr,
            nis: e.nis,
            nama: e.nama,
            kelas: KELAS,
            status: e.status,
            recordedBy: state.user.username,
            recordedAt: serverTimestamp()
          }, { merge: true });
        }
        batch.set(doc(collection(db, "activityLog")), {
          waktu: new Date().toISOString(),
          user: state.user.username,
          aksi: `Simpan absensi ${KELAS} ${dateStr} (${entries.length} siswa)`,
          createdAt: serverTimestamp()
        });
        await batch.commit();
        toast(`Absensi ${KELAS} ${fmtTanggal(dateStr)} tersimpan (${entries.length} siswa)`, "ok");
        // reload dari Firestore untuk pastikan state sinkron
        await loadAttendance(dateStr);
        renderPage("absensi");
      } catch (err) {
        console.error(err);
        toast("Gagal menyimpan: " + err.message, "err");
        simpan.disabled = false;
        simpan.textContent = "Simpan Absensi";
      }
    });
  }

  // Reset form (hanya state lokal, belum hapus di Firestore)
  const reset = $("#btnResetAbsensi");
  if (reset) {
    reset.addEventListener("click", async () => {
      await loadAttendance(state.absensiDate);
      renderPage("absensi");
      toast("Form dimuat ulang dari data tersimpan.", "");
    });
  }
}

// ============================================================
// VIEW: DASHBOARD
// ============================================================
async function viewDashboard() {
  const u = state.user;
  const greeting = new Date().getHours() < 11 ? "Good Morning" : new Date().getHours() < 15 ? "Good Afternoon" : "Good Evening";
  const isSiswa = state.role === "siswa";
  const list = state.siswa.length ? state.siswa : SISWA;

  let stats;
  if (isSiswa) {
    // hitung personal
    const qs = await getDocs(query(collection(db, "attendance"), where("nis","==",u.nis)));
    const c = { H:0, S:0, I:0, A:0, B:0, total:0 };
    qs.forEach(d => { const st = d.data().status; c[st]++; c.total++; });
    const pct = c.total ? Math.round((c.H / c.total) * 100) : 0;
    stats = [
      {ic:"M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z", cls:"blue", lbl:"Kehadiran", val:pct+"%", sub:`${c.H} dari ${c.total} hari`},
      {ic:"M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z", cls:"green", lbl:"Sakit", val:String(c.S), sub:"Hari tercatat"},
      {ic:"M19 3h-1V1h-2v2H8V1H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11z", cls:"amber", lbl:"Izin", val:String(c.I), sub:"Hari tercatat"},
      {ic:"M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z", cls:"red", lbl:"Alfa / Bolos", val:`${c.A} / ${c.B}`, sub:"Tanpa keterangan / Bolos"}
    ];
  } else {
    const c = { H:0, S:0, I:0, A:0, B:0 };
    state.todayAttendance.forEach(a => { if (c[a.status] !== undefined) c[a.status]++; });
    const total = state.todayAttendance.length;
    const pct = total ? Math.round((c.H / total) * 100) : 0;
    stats = [
      {ic:"M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z", cls:"blue", lbl:"Total Siswa", val:String(list.length), sub:`Kelas ${KELAS}`},
      {ic:"M19 3h-1V1h-2v2H8V1H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11z", cls:"green", lbl:"Hadir Hari Ini", val:`${c.H}/${total||list.length}`, sub: total ? pct+"% hadir" : "Belum diinput"},
      {ic:"M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z", cls:"amber", lbl:"Sakit / Izin", val:`${c.S} / ${c.I}`, sub:"Hari ini"},
      {ic:"M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z", cls:"red", lbl:"Alfa / Bolos", val:`${c.A} / ${c.B}`, sub:"Hari ini"},
      {ic:"M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z", cls:"pink", lbl:"Wali Kelas", val:"—", sub:WALI_KELAS}
    ];
  }

  const statsHtml = stats.map(s => `
    <div class="stat">
      <div class="ic ${s.cls}">${svgIcon(s.ic)}</div>
      <div>
        <div class="lbl">${esc(s.lbl)}</div>
        <div class="val">${esc(s.val)}</div>
        <div class="sub" style="color:var(--${s.cls==='red'?'red':s.cls})">${esc(s.sub)}</div>
      </div>
    </div>`).join("");

  // Recent table — untuk admin/guru ambil dari todayAttendance; untuk siswa ambil ringkasan
  const mapAtt = {};
  state.todayAttendance.forEach(a => { mapAtt[a.nis] = a.status; });
  const dashboardRows = isSiswa
    ? [{ nama: u.name, nis: u.nis }]
    : list.slice(0, 8);
  const recentRows = dashboardRows.map(s => {
    const st = mapAtt[s.nis];
    const meta = st ? STATUS[st] : null;
    const badge = meta ? `<span class="badge ${meta.cls}">${meta.label}</span>` : `<span class="badge b-gray">Belum</span>`;
    return `<tr><td><b>${esc(s.nama)}</b></td><td>${esc(s.nis)}</td><td>${badge}</td></tr>`;
  }).join("");

  const noticesHtml = state.notifikasi.map(n => `
    <div class="notice">
      <div class="ic">${svgIcon("M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z")}</div>
      <div><h5>${esc(n.judul)}</h5><p>${esc(n.isi)}</p><div class="dt">${esc(n.tgl)}</div></div>
    </div>`).join("");

  const allowedPages = (NAV[state.role] || []).map(n => n.id);
  const qa = [
    {lbl:"Absensi", ic:"M19 3h-1V1h-2v2H8V1H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11z", pg:"absensi", cls:"blue"},
    {lbl:"Data Siswa", ic:"M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z", pg:"siswa", cls:"green"},
    {lbl:"Laporan", ic:"M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z", pg:"laporan", cls:"purple"},
    {lbl:"Wali Kelas", ic:"M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z", pg:"guru", cls:"amber"},
    {lbl:"Notifikasi", ic:"M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z", pg:"notifikasi", cls:"pink"},
    {lbl:"Pengaturan", ic:"M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z", pg:"pengaturan", cls:"gray"}
  ].filter(q => allowedPages.includes(q.pg));

  const qaHtml = qa.map(q => `
    <button class="qa" data-goto="${q.pg}">
      <span class="${q.cls}" style="width:38px;height:38px;border-radius:10px;display:grid;place-items:center">${svgIcon(q.ic)}</span>
      <span>${esc(q.lbl)}</span>
    </button>`).join("");

  // Donut chart dari todayAttendance (atau 0)
  const dc = { H:0, S:0, I:0, A:0, B:0 };
  state.todayAttendance.forEach(a => { if (dc[a.status] !== undefined) dc[a.status]++; });
  const dtotal = Object.values(dc).reduce((a,b)=>a+b,0);
  const pctOf = n => dtotal ? Math.round((n/dtotal)*100) : 0;
  const circumference = 2 * Math.PI * 52;
  let offset = 0;
  const colors = { H:"#22c55e", S:"#f59e0b", I:"#3b82f6", A:"#ef4444", B:"#7c3aed" };
  const segments = STATUS_KEYS.map(k => {
    const frac = dtotal ? dc[k]/dtotal : 0;
    const len = frac * circumference;
    const seg = `<circle cx="65" cy="65" r="52" fill="none" stroke="${colors[k]}" stroke-width="16" stroke-dasharray="${len} ${circumference}" stroke-dashoffset="${-offset}"/>`;
    offset += len;
    return seg;
  }).join("");

  return `
    <div class="hero">
      <div>
        <h2>${greeting}, 👋</h2>
        <h3>${esc(u.name)}!</h3>
        <p>Kelas ${esc(KELAS)} — Wali Kelas: ${esc(WALI_KELAS)}</p>
      </div>
      <div class="art">📚</div>
    </div>
    <div class="stats">${statsHtml}</div>
    <div class="grid2">
      <div class="panel">
        <div class="panel-head"><h4>${isSiswa?'Absensi Saya Hari Ini':'Absensi Hari Ini'}</h4><button class="link" data-goto="${isSiswa?'riwayat':'absensi'}">Lihat Semua</button></div>
        <div style="overflow-x:auto">
          <table class="tbl">
            <thead><tr><th>Nama</th><th>NIS</th><th>Status</th></tr></thead>
            <tbody>${recentRows}</tbody>
          </table>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h4>Notice Board</h4><button class="link" data-goto="notifikasi">Lihat Semua</button></div>
        ${noticesHtml}
      </div>
    </div>
    <div class="grid2">
      <div class="panel">
        <div class="panel-head"><h4>Quick Access</h4></div>
        <div class="qa-grid">${qaHtml}</div>
      </div>
      <div class="panel">
        <div class="panel-head"><h4>Performance Hari Ini</h4><button class="link" data-goto="laporan">View Details</button></div>
        <div class="donut-wrap">
          <div class="donut">
            <svg width="130" height="130" viewBox="0 0 130 130">
              <circle cx="65" cy="65" r="52" fill="none" stroke="#e2e8f0" stroke-width="16"/>
              ${segments}
            </svg>
            <div class="center"><b>${dtotal ? pctOf(dc.H)+"%" : "—"}</b><small>Hadir<br>Hari Ini</small></div>
          </div>
          <div class="legend">
            ${STATUS_KEYS.map(k => `<div class="li"><i style="background:${colors[k]}"></i>${STATUS[k].label} <b>${dtotal ? pctOf(dc[k])+"%" : "0%"}</b></div>`).join("")}
          </div>
        </div>
      </div>
    </div>`;
}

function bindDashboard() {
  $("#content").querySelectorAll("[data-goto]").forEach(b => b.addEventListener("click", () => renderPage(b.dataset.goto)));
}

// ============================================================
// VIEW: DATA SISWA
// ============================================================
function viewSiswa() {
  const list = state.siswa.length ? state.siswa : SISWA;
  const rows = list.map((s,i) => `<tr data-student-row><td>${i+1}</td><td><b>${esc(s.nama)}</b></td><td>${esc(s.nis)}</td><td>${esc(s.username||"-")}</td><td><span class="badge b-green">${esc(s.status||"Aktif")}</span></td></tr>`).join("");
  return `
    <div class="page-card">
      <h3>Data Siswa Kelas ${esc(KELAS)}</h3>
      <p class="desc">Total: ${list.length} siswa. Wali Kelas: ${esc(WALI_KELAS)}</p>
      <div class="field"><label for="studentSearch">Cari siswa</label><div class="input-box"><input id="studentSearch" type="search" placeholder="Cari nama, NIS, atau username..."></div></div>
      <div style="overflow-x:auto">
        <table class="tbl">
          <thead><tr><th>#</th><th>Nama Siswa</th><th>NIS</th><th>Username</th><th>Status</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`;
}

function bindStudentSearch() {
  const input = $("#studentSearch");
  if (!input) return;
  input.addEventListener("input", () => {
    const term = input.value.trim().toLocaleLowerCase("id-ID");
    $("#content").querySelectorAll("[data-student-row]").forEach(row => {
      row.hidden = !row.textContent.toLocaleLowerCase("id-ID").includes(term);
    });
  });
}

// ============================================================
// VIEW: WALI KELAS / GURU
// ============================================================
function viewGuru() {
  return `
    <div class="page-card">
      <h3>Wali Kelas ${esc(KELAS)}</h3>
      <p class="desc">Data wali kelas.</p>
      <div style="overflow-x:auto">
        <table class="tbl">
          <thead><tr><th>Nama</th><th>Jabatan</th><th>Kelas</th><th>Username</th></tr></thead>
          <tbody>
            <tr><td><b>${esc(WALI_KELAS)}</b></td><td>Wali Kelas</td><td>${esc(KELAS)}</td><td>guru</td></tr>
          </tbody>
        </table>
      </div>
    </div>`;
}

// ============================================================
// VIEW: LAPORAN
// ============================================================
async function viewLaporan() {
  const list = state.siswa.length ? state.siswa : SISWA;
  const qs = await getDocs(query(collection(db, "attendance"), where("kelas","==",KELAS)));
  const perNis = {};
  list.forEach(s => perNis[s.nis] = { H:0,S:0,I:0,A:0,B:0, total:0 });
  let totalDays = new Set();
  qs.forEach(d => {
    const a = d.data();
    if (perNis[a.nis]) { perNis[a.nis][a.status]++; perNis[a.nis].total++; }
    if (a.tanggal) totalDays.add(a.tanggal);
  });
  const reportData = list.map(s => {
    const c = perNis[s.nis];
    const pct = c.total ? Math.round((c.H/c.total)*100) : 0;
    return { nama:s.nama, nis:s.nis, hadir:c.H, sakit:c.S, izin:c.I, alfa:c.A, bolos:c.B, persentase:pct };
  });
  const rows = reportData.map((r,i) => {
    const pct = r.persentase;
    return `<tr>
      <td>${i+1}</td>
      <td><b>${esc(r.nama)}</b></td>
      <td>${r.hadir}</td>
      <td>${r.sakit}</td>
      <td>${r.izin}</td>
      <td>${r.alfa}</td>
      <td>${r.bolos}</td>
      <td><span class="badge ${pct>=80?'b-green':pct>=60?'b-amber':'b-red'}">${pct}%</span></td>
    </tr>`;
  }).join("");

  return `
    <div class="page-card">
      <h3>Laporan Absensi Kelas ${esc(KELAS)}</h3>
      <p class="desc">Total tanggal dengan catatan: ${totalDays.size} hari. Persentase dihitung dari catatan absensi yang tersimpan, bukan kalender hari efektif.</p>
      <button class="btn-sm btn-blue" id="exportAttendanceCsv" type="button">Unduh Laporan CSV</button>
      <div style="overflow-x:auto">
        <table class="tbl">
          <thead><tr><th>#</th><th>Nama</th><th>H</th><th>S</th><th>I</th><th>A</th><th>B</th><th>% Hadir</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
    <script type="application/json" id="reportExportData">${JSON.stringify(reportData).replace(/</g,"\\u003c")}</script>`;
}

function bindReportExport() {
  const btn = $("#exportAttendanceCsv");
  const dataNode = $("#reportExportData");
  if (!btn || !dataNode) return;
  btn.addEventListener("click", () => {
    const rows = JSON.parse(dataNode.textContent || "[]");
    const columns = ["nama","nis","hadir","sakit","izin","alfa","bolos","persentase"];
    const csvCell = value => `"${String(value ?? "").replace(/"/g,'""')}"`;
    const csv = [columns.join(";"), ...rows.map(row => columns.map(key => csvCell(row[key])).join(";"))].join("\r\n");
    const blob = new Blob(["\\uFEFF", csv], { type:"text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `laporan-absensi-${KELAS}-${todayISO()}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
    toast("Laporan CSV berhasil dibuat.", "ok");
  });
}

// ============================================================
// VIEW: NOTIFIKASI, LOG, PENGATURAN, RIWAYAT
// ============================================================
function viewNotifikasi() {
  const items = state.notifikasi.map(n => `
    <div class="notice">
      <div class="ic">${svgIcon("M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z")}</div>
      <div><h5>${esc(n.judul)}</h5><p>${esc(n.isi)}</p><div class="dt">${esc(n.tgl)}</div></div>
    </div>`).join("");
  return `<div class="page-card"><h3>Notifikasi</h3><p class="desc">Pengumuman dan pemberitahuan terbaru.</p>${items}</div>`;
}

async function viewLog() {
  const qs = await getDocs(query(collection(db, "activityLog"), orderBy("createdAt","desc"), limit(50)));
  const rows = [];
  qs.forEach(d => {
    const l = d.data();
    const w = l.waktu ? new Date(l.waktu).toLocaleString("id-ID") : "-";
    rows.push(`<tr><td>${esc(w)}</td><td><span class="badge b-purple">${esc(l.user||"-")}</span></td><td>${esc(l.aksi||"-")}</td></tr>`);
  });
  return `
    <div class="page-card">
      <h3>Log Aktivitas</h3>
      <p class="desc">50 aktivitas terakhir.</p>
      <div style="overflow-x:auto">
        <table class="tbl">
          <thead><tr><th>Waktu</th><th>User</th><th>Aksi</th></tr></thead>
          <tbody>${rows.join("") || '<tr><td colspan="3" style="text-align:center;color:#94a3b8">Belum ada log.</td></tr>'}</tbody>
        </table>
      </div>
    </div>`;
}

function viewPengaturan() {
  return `
    <div class="page-card">
      <h3>Pengaturan</h3>
      <p class="desc">Ganti password akun Anda. Password dikelola langsung oleh Firebase Authentication.</p>
      <div class="field"><label>Password Lama</label>
        <div class="input-box"><input type="password" id="setOldPw" placeholder="Masukkan password lama"></div>
      </div>
      <div class="field"><label>Password Baru</label>
        <div class="input-box"><input type="password" id="setNewPw" placeholder="Minimal 4 karakter"></div>
      </div>
      <button class="btn-sm btn-blue" id="btnSaveSetting">${svgIcon("M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z")} Simpan Password</button>
    </div>`;
}

function bindPengaturan() {
  const btn = $("#btnSaveSetting");
  if (!btn) return;
  btn.addEventListener("click", async () => {
    const oldPw = $("#setOldPw").value;
    const newPw = $("#setNewPw").value.trim();
    if (!oldPw) { toast("Password lama wajib diisi.", "err"); return; }
    if (newPw.length < 8) { toast("Password baru minimal 8 karakter.", "err"); return; }
    try {
      const current = auth.currentUser;
      if (!current) throw new Error("Sesi login berakhir. Silakan masuk kembali.");
      const credential = EmailAuthProvider.credential(current.email, oldPw);
      await reauthenticateWithCredential(current, credential);
      await updatePassword(current, newPw);
      toast("Password Firebase berhasil diganti.", "ok");
      $("#setOldPw").value = ""; $("#setNewPw").value = "";
    } catch (err) {
      console.error(err);
      toast("Gagal: " + err.message, "err");
    }
  });
}

async function viewRiwayat() {
  const qs = await getDocs(query(collection(db, "attendance"), where("nis","==",state.user.nis), orderBy("tanggal","desc"), limit(60)));
  const rows = [];
  qs.forEach(d => {
    const a = d.data();
    const meta = STATUS[a.status] || { label: a.status, cls: "b-gray" };
    rows.push(`<tr><td>${esc(fmtTanggal(a.tanggal))}</td><td><span class="badge ${meta.cls}">${esc(meta.label)}</span></td><td>${esc(a.kelas)}</td></tr>`);
  });
  return `
    <div class="page-card">
      <h3>Riwayat Absensi Pribadi</h3>
      <p class="desc">NIS: ${esc(state.user.nis||"-")} • ${esc(state.user.name)}</p>
      <div style="overflow-x:auto">
        <table class="tbl">
          <thead><tr><th>Tanggal</th><th>Status</th><th>Kelas</th></tr></thead>
          <tbody>${rows.join("") || '<tr><td colspan="3" style="text-align:center;color:#94a3b8">Belum ada riwayat.</td></tr>'}</tbody>
        </table>
      </div>
    </div>`;
}

// ============================================================
// BOOT — sesi dipulihkan dari Firebase Authentication, bukan localStorage
// ============================================================
onAuthStateChanged(auth, async (firebaseUser) => {
  if (!firebaseUser) return;
  try {
    const user = await restoreSession();
    if (user) enterApp(user);
  } catch (err) {
    console.error("Pemulihan sesi gagal:", err);
    try { await signOut(auth); } catch {}
    toast("Tidak dapat memulihkan sesi. Silakan login kembali.", "err");
  }
});
