import React, { useState, useEffect, useMemo } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
} from "firebase/firestore";
import { auth, db } from "./firebase";
import * as XLSX from "xlsx";
import {
  Plus,
  Search,
  FileSpreadsheet,
  Printer,
  CheckCircle2,
  Clock,
  Trash2,
  Edit3,
  LogOut,
  LogIn,
  Settings,
  Archive,
  CalendarDays,
  X,
  Check,
} from "lucide-react";

const DEFAULT_DISPOSISI = [
  "Camat Bawang",
  "Sekretaris Camat",
  "Seksi Pemerintahan",
  "Seksi Ketentraman dan Ketertiban Umum (Trantibum)",
  "Seksi Pemberdayaan Masyarakat dan Desa (PMD)",
  "Seksi Kesejahteraan Rakyat (Kesra)",
  "Seksi Pelayanan Umum",
  "Subbagian Umum dan Kepegawaian",
  "Subbagian Perencanaan dan Keuangan",
];

const QUICK_NOTES = [
  "Konfirmasi hadir",
  "Agenda penting",
  "Perlu koordinasi tim",
  "Selesai dilaksanakan",
];

const HARI_INDONESIA = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

function getNamaHari(tanggalStr) {
  if (!tanggalStr) return "-";
  const [y, m, d] = tanggalStr.split("-").map(Number);
  if (!y || !m || !d) return "-";
  const dateObj = new Date(y, m - 1, d);
  return HARI_INDONESIA[dateObj.getDay()] || "-";
}

function formatTanggalIndo(tanggalStr) {
  if (!tanggalStr) return "-";
  const [y, m, d] = tanggalStr.split("-");
  if (!y || !m || !d) return tanggalStr;
  return `${d}-${m}-${y}`;
}

function getWaktuPelaksanaanTimestamp(item) {
  const tgl = (item?.tanggalPelaksanaan || "").trim();
  if (!tgl) return Number.POSITIVE_INFINITY;

  const rawWaktu = (item?.waktu || "").trim();
  const matchJam = rawWaktu.match(/(\d{1,2})[:.](\d{2})/);
  const jam = matchJam ? matchJam[1].padStart(2, "0") : "00";
  const menit = matchJam ? matchJam[2] : "00";

  const dt = new Date(`${tgl}T${jam}:${menit}:00`);
  return Number.isNaN(dt.getTime()) ? Number.POSITIVE_INFINITY : dt.getTime();
}

export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  const [items, setItems] = useState([]);
  const [disposisiList, setDisposisiList] = useState(DEFAULT_DISPOSISI);
  const [newDisposisi, setNewDisposisi] = useState("");
  const [showDisposisiModal, setShowDisposisiModal] = useState(false);

  const [activeTab, setActiveTab] = useState("aktif"); // 'aktif' | 'arsip'
  const [filterDisposisi, setFilterDisposisi] = useState("SEMUA");
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState(null);

  const [formData, setFormData] = useState({
    nomorSurat: "",
    tanggalSurat: "",
    asalSurat: "",
    perihal: "",
    tanggalPelaksanaan: "",
    waktu: "",
    tempat: "",
    disposisi: DEFAULT_DISPOSISI[0],
    status: "Belum Dilaksanakan",
    keterangan: "",
  });

  // Pantau status login Firebase
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  // Pantau data Firestore real-time saat sudah login
  useEffect(() => {
    if (!user) {
      setItems([]);
      return;
    }

    const q = query(collection(db, "agenda_surat"), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((docItem) => ({
          id: docItem.id,
          ...docItem.data(),
        }));
        setItems(list);
      },
      (err) => {
        console.error("Gagal memuat Firestore:", err);
      }
    );

    const savedDisp = localStorage.getItem("custom_disposisi_bawang");
    if (savedDisp) {
      try {
        const parsed = JSON.parse(savedDisp);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setDisposisiList(parsed);
        }
      } catch (e) {
        console.error(e);
      }
    }

    return () => unsub();
  }, [user]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError("");
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setLoginError("Email atau kata sandi salah. Pastikan akun terdaftar di Firebase.");
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
  };

  const resetForm = () => {
    setEditingId(null);
    setFormData({
      nomorSurat: "",
      tanggalSurat: "",
      asalSurat: "",
      perihal: "",
      tanggalPelaksanaan: "",
      waktu: "",
      tempat: "",
      disposisi: disposisiList[0] || DEFAULT_DISPOSISI[0],
      status: "Belum Dilaksanakan",
      keterangan: "",
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.perihal.trim()) return;

    const payload = {
      ...formData,
      hariSurat: getNamaHari(formData.tanggalSurat),
      hariPelaksanaan: getNamaHari(formData.tanggalPelaksanaan),
      updatedBy: user?.email || "Staf",
      updatedAt: serverTimestamp(),
    };

    try {
      if (editingId) {
        await updateDoc(doc(db, "agenda_surat", editingId), payload);
      } else {
        await addDoc(collection(db, "agenda_surat"), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
      resetForm();
    } catch (err) {
      alert("Gagal menyimpan data: " + err.message);
    }
  };

  const handleEdit = (item) => {
    setEditingId(item.id);
    setFormData({
      nomorSurat: item.nomorSurat || "",
      tanggalSurat: item.tanggalSurat || "",
      asalSurat: item.asalSurat || "",
      perihal: item.perihal || "",
      tanggalPelaksanaan: item.tanggalPelaksanaan || "",
      waktu: item.waktu || "",
      tempat: item.tempat || "",
      disposisi: item.disposisi || disposisiList[0],
      status: item.status || "Belum Dilaksanakan",
      keterangan: item.keterangan || "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleToggleStatus = async (item) => {
    const nextStatus =
      item.status === "Sudah Dilaksanakan"
        ? "Belum Dilaksanakan"
        : "Sudah Dilaksanakan";
    try {
      await updateDoc(doc(db, "agenda_surat", item.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      alert("Gagal memperbarui status: " + err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Hapus catatan agenda/surat ini?")) return;
    try {
      await deleteDoc(doc(db, "agenda_surat", id));
    } catch (err) {
      alert("Gagal menghapus data: " + err.message);
    }
  };

  const handleAddDisposisi = (e) => {
    e.preventDefault();
    const val = newDisposisi.trim();
    if (!val || disposisiList.includes(val)) return;
    const updated = [...disposisiList, val];
    setDisposisiList(updated);
    localStorage.setItem("custom_disposisi_bawang", JSON.stringify(updated));
    setNewDisposisi("");
  };

  const handleRemoveDisposisi = (target) => {
    if (disposisiList.length <= 1) return;
    const updated = disposisiList.filter((d) => d !== target);
    setDisposisiList(updated);
    localStorage.setItem("custom_disposisi_bawang", JSON.stringify(updated));
  };

  const appendQuickNote = (note) => {
    setFormData((prev) => ({
      ...prev,
      keterangan: prev.keterangan ? `${prev.keterangan}; ${note}` : note,
    }));
  };

  const aktifCount = useMemo(
    () => items.filter((i) => i.status !== "Sudah Dilaksanakan").length,
    [items]
  );
  const arsipCount = useMemo(
    () => items.filter((i) => i.status === "Sudah Dilaksanakan").length,
    [items]
  );

  const filteredItems = useMemo(() => {
    return items
      .filter((item) => {
        const isArsip = item.status === "Sudah Dilaksanakan";
        if (activeTab === "aktif" && isArsip) return false;
        if (activeTab === "arsip" && !isArsip) return false;

        if (filterDisposisi !== "SEMUA" && item.disposisi !== filterDisposisi) {
          return false;
        }

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const combined = [
            item.nomorSurat,
            item.asalSurat,
            item.perihal,
            item.tempat,
            item.disposisi,
            item.keterangan,
          ]
            .join(" ")
            .toLowerCase();
          if (!combined.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const selisihWaktu =
          getWaktuPelaksanaanTimestamp(a) - getWaktuPelaksanaanTimestamp(b);
        if (selisihWaktu !== 0) return selisihWaktu;
        return (a.perihal || "").localeCompare(b.perihal || "", "id");
      });
  }, [items, activeTab, filterDisposisi, searchQuery]);

  const handleExportExcel = () => {
    const rows = filteredItems.map((item, idx) => ({
      No: idx + 1,
      "Nomor Surat": item.nomorSurat || "-",
      "Surat Masuk (Hari, Tgl)": `${getNamaHari(item.tanggalSurat)}, ${formatTanggalIndo(item.tanggalSurat)}`,
      "Asal Surat / Instansi": item.asalSurat || "-",
      "Perihal / Uraian Kegiatan": item.perihal || "-",
      "Waktu Pelaksanaan (Hari, Tgl)": `${getNamaHari(item.tanggalPelaksanaan)}, ${formatTanggalIndo(item.tanggalPelaksanaan)}`,
      "Pukul / Waktu": item.waktu || "-",
      Tempat: item.tempat || "-",
      Disposisi: item.disposisi || "-",
      Status: item.status || "Belum Dilaksanakan",
      Keterangan: item.keterangan || "-",
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      activeTab === "aktif" ? "Kegiatan Aktif" : "Arsip Kegiatan"
    );
    XLSX.writeFile(
      workbook,
      `Laporan_${activeTab === "aktif" ? "Kegiatan_Aktif" : "Arsip"}_Kec_Bawang.xlsx`
    );
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-600 font-medium">
        Memuat sistem e-Agenda...
      </div>
    );
  }

  // Halaman Login Internal Tim
  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-950 via-blue-900 to-slate-900 flex items-center justify-center p-4">
        <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-8 border border-slate-200">
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-blue-900 text-amber-400 mb-3 shadow-md">
              <CalendarDays className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              E-AGENDA & SURAT MASUK
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Akses Internal Tim • Kecamatan Bawang
            </p>
          </div>

          {loginError && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {loginError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Email Tim
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@bawang.id"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Kata Sandi
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 px-4 bg-blue-900 hover:bg-blue-800 text-white font-semibold rounded-lg text-sm shadow transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              Masuk ke Sistem
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 pb-12">
      {/* Header Atas (disembunyikan saat cetak PDF) */}
      <header className="bg-blue-950 text-white shadow-md print:hidden">
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h1 className="text-lg md:text-xl font-bold tracking-wide">
              E-AGENDA & SURAT MASUK
            </h1>
            <p className="text-xs text-blue-200">
              Operator: <span className="font-semibold text-amber-300">{user.email}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDisposisiModal(true)}
              className="px-3 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 border border-blue-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-amber-300" />
              Atur Disposisi
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Ekspor Excel
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak / PDF
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3 py-1.5 rounded-lg bg-red-600/90 hover:bg-red-600 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 mt-6 space-y-6">
        {/* Form Input Kegiatan & Surat Masuk (disembunyikan saat cetak) */}
        <section className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 print:hidden">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <Plus className="w-4 h-4 text-blue-700" />
              {editingId ? "Edit Data Kegiatan & Surat Masuk" : "Form Input Kegiatan & Surat Masuk"}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-red-600 hover:underline font-medium cursor-pointer"
              >
                Batal Edit
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Nomor Surat
              </label>
              <input
                type="text"
                value={formData.nomorSurat}
                onChange={(e) => setFormData({ ...formData, nomorSurat: e.target.value })}
                placeholder="Contoh: 005/124/2026"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Tanggal Surat Masuk
              </label>
              <input
                type="date"
                value={formData.tanggalSurat}
                onChange={(e) => setFormData({ ...formData, tanggalSurat: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
              <span className="text-[11px] text-blue-700 font-medium">
                Hari: {getNamaHari(formData.tanggalSurat)}
              </span>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Asal Surat / Instansi
              </label>
              <input
                type="text"
                value={formData.asalSurat}
                onChange={(e) => setFormData({ ...formData, asalSurat: e.target.value })}
                placeholder="Contoh: Setda Kab. Batang"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Perihal / Uraian Kegiatan <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.perihal}
                onChange={(e) => setFormData({ ...formData, perihal: e.target.value })}
                placeholder="Contoh: Rapat Koordinasi Perencanaan Pembangunan Kecamatan"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Tanggal Pelaksanaan
              </label>
              <input
                type="date"
                value={formData.tanggalPelaksanaan}
                onChange={(e) =>
                  setFormData({ ...formData, tanggalPelaksanaan: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
              <span className="text-[11px] text-emerald-700 font-medium">
                Hari: {getNamaHari(formData.tanggalPelaksanaan)}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Waktu / Pukul
              </label>
              <input
                type="text"
                value={formData.waktu}
                onChange={(e) => setFormData({ ...formData, waktu: e.target.value })}
                placeholder="08.30 WIB s.d. selesai"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Tempat Kegiatan
              </label>
              <input
                type="text"
                value={formData.tempat}
                onChange={(e) => setFormData({ ...formData, tempat: e.target.value })}
                placeholder="Contoh: Aula Kecamatan Bawang"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Disposisi Seksi / Subbag
              </label>
              <select
                value={formData.disposisi}
                onChange={(e) => setFormData({ ...formData, disposisi: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
              >
                {disposisiList.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Status Pelaksanaan
              </label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
              >
                <option value="Belum Dilaksanakan">
                  Belum Dilaksanakan (Laporan Aktif)
                </option>
                <option value="Sudah Dilaksanakan">
                  Sudah Dilaksanakan (Arsip)
                </option>
              </select>
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Keterangan / Catatan Disposisi
              </label>
              <input
                type="text"
                value={formData.keterangan}
                onChange={(e) => setFormData({ ...formData, keterangan: e.target.value })}
                placeholder="Catatan tambahan atau petunjuk pimpinan..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {QUICK_NOTES.map((note) => (
                  <button
                    key={note}
                    type="button"
                    onClick={() => appendQuickNote(note)}
                    className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-700 border border-slate-200 text-xs transition cursor-pointer"
                  >
                    + {note}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-4 flex justify-end pt-2">
              <button
                type="submit"
                className="px-6 py-2.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-semibold text-sm shadow transition flex items-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {editingId ? "Simpan Perubahan" : "Simpan ke Agenda"}
              </button>
            </div>
          </form>
        </section>

        {/* Tab Navigasi & Filter (disembunyikan saat cetak) */}
        <section className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 print:shadow-none print:border-none print:p-0">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4 print:hidden">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("aktif")}
                className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                  activeTab === "aktif"
                    ? "bg-blue-900 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                <Clock className="w-4 h-4" />
                Laporan Kegiatan Aktif ({aktifCount})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("arsip")}
                className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                  activeTab === "arsip"
                    ? "bg-emerald-700 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                <Archive className="w-4 h-4" />
                Arsip (Telah Dilaksanakan) ({arsipCount})
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={filterDisposisi}
                onChange={(e) => setFilterDisposisi(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="SEMUA">Semua Disposisi</option>
                {disposisiList.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari perihal, asal surat..."
                  className="pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs w-full sm:w-60 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          </div>

          {/* Judul Cetak Formal */}
          <div className="hidden print:block text-center mb-4">
            <h2 className="text-base font-bold uppercase underline">
              {activeTab === "aktif"
                ? "LAPORAN AGENDA KEGIATAN & SURAT MASUK"
                : "ARSIP KEGIATAN & SURAT MASUK TELAH DILAKSANAKAN"}
            </h2>
            <p className="text-xs text-slate-600">Pemerintah Kecamatan Bawang</p>
          </div>

          {/* Tabel Laporan Formal dengan Header Kuning */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-slate-400 text-xs">
              <thead>
                <tr className="bg-amber-300 text-slate-950 font-bold text-center">
                  <th className="border border-slate-400 px-2 py-2.5 w-10">No</th>
                  <th className="border border-slate-400 px-2 py-2.5">Nomor Surat</th>
                  <th className="border border-slate-400 px-2 py-2.5">
                    Surat Masuk (Hari, Tgl)
                  </th>
                  <th className="border border-slate-400 px-2 py-2.5">
                    Asal Surat / Instansi
                  </th>
                  <th className="border border-slate-400 px-2 py-2.5">
                    Perihal / Uraian Kegiatan
                  </th>
                  <th className="border border-slate-400 px-2 py-2.5">
                    Waktu Pelaksanaan (Hari, Tgl)
                  </th>
                  <th className="border border-slate-400 px-2 py-2.5">Pukul</th>
                  <th className="border border-slate-400 px-2 py-2.5">Tempat</th>
                  <th className="border border-slate-400 px-2 py-2.5">Disposisi</th>
                  <th className="border border-slate-400 px-2 py-2.5">Keterangan</th>
                  <th className="border border-slate-400 px-2 py-2.5 print:hidden w-28">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.length === 0 ? (
                  <tr>
                    <td
                      colSpan={11}
                      className="border border-slate-400 px-4 py-8 text-center text-slate-500"
                    >
                      Belum ada data pada daftar ini.
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item, index) => (
                    <tr key={item.id} className="hover:bg-slate-50 align-top">
                      <td className="border border-slate-400 px-2 py-2 text-center font-medium">
                        {index + 1}
                      </td>
                      <td className="border border-slate-400 px-2 py-2">
                        {item.nomorSurat || "-"}
                      </td>
                      <td className="border border-slate-400 px-2 py-2 whitespace-nowrap">
                        {item.tanggalSurat
                          ? `${getNamaHari(item.tanggalSurat)}, ${formatTanggalIndo(item.tanggalSurat)}`
                          : "-"}
                      </td>
                      <td className="border border-slate-400 px-2 py-2">
                        {item.asalSurat || "-"}
                      </td>
                      <td className="border border-slate-400 px-2 py-2 font-medium text-slate-900">
                        {item.perihal}
                      </td>
                      <td className="border border-slate-400 px-2 py-2 whitespace-nowrap">
                        {item.tanggalPelaksanaan
                          ? `${getNamaHari(item.tanggalPelaksanaan)}, ${formatTanggalIndo(item.tanggalPelaksanaan)}`
                          : "-"}
                      </td>
                      <td className="border border-slate-400 px-2 py-2 whitespace-nowrap">
                        {item.waktu || "-"}
                      </td>
                      <td className="border border-slate-400 px-2 py-2">
                        {item.tempat || "-"}
                      </td>
                      <td className="border border-slate-400 px-2 py-2 font-semibold text-blue-900">
                        {item.disposisi || "-"}
                      </td>
                      <td className="border border-slate-400 px-2 py-2">
                        {item.keterangan || "-"}
                      </td>
                      <td className="border border-slate-400 px-2 py-2 print:hidden">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(item)}
                            title={
                              item.status === "Sudah Dilaksanakan"
                                ? "Kembalikan ke Aktif"
                                : "Tandai Selesai & Arsipkan"
                            }
                            className={`p-1.5 rounded text-white cursor-pointer ${
                              item.status === "Sudah Dilaksanakan"
                                ? "bg-amber-600 hover:bg-amber-500"
                                : "bg-emerald-600 hover:bg-emerald-500"
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEdit(item)}
                            title="Edit"
                            className="p-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            title="Hapus"
                            className="p-1.5 rounded bg-red-600 hover:bg-red-500 text-white cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Modal Kelola Daftar Disposisi */}
      {showDisposisiModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-xl">
            <div className="flex items-center justify-between border-b pb-3 mb-4">
              <h3 className="font-bold text-sm text-slate-800">
                Kelola Daftar Tujuan Disposisi
              </h3>
              <button
                type="button"
                onClick={() => setShowDisposisiModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddDisposisi} className="flex gap-2 mb-4">
              <input
                type="text"
                value={newDisposisi}
                onChange={(e) => setNewDisposisi(e.target.value)}
                placeholder="Nama seksi / subbag baru..."
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-lg bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800 cursor-pointer"
              >
                Tambah
              </button>
            </form>

            <ul className="space-y-1.5 max-h-60 overflow-y-auto">
              {disposisiList.map((item) => (
                <li
                  key={item}
                  className="flex items-center justify-between px-3 py-2 bg-slate-50 rounded-lg border border-slate-200 text-xs"
                >
                  <span>{item}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveDisposisi(item)}
                    className="text-red-600 hover:text-red-800 font-semibold cursor-pointer"
                  >
                    Hapus
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
