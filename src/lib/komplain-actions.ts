"use server";

import { revalidatePath } from "next/cache";
import { getPenggunaAktif } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { gabungKategori, LAINNYA } from "@/lib/komplain-pilihan";
import { dariIsianWaktu } from "@/lib/waktu";
import { rapikanDenganAI } from "@/lib/bahasa-ai";
import { KODE_MODUL } from "@/lib/modul";

import type { HasilKomplain } from "@/lib/hasil";

export type { HasilKomplain };

function isi(formData: FormData, nama: string) {
  return String(formData.get(nama) ?? "").trim();
}

function isiAtauNull(formData: FormData, nama: string) {
  const nilai = isi(formData, nama);
  return nilai === "" ? null : nilai;
}

/** Mencatat komplain baru. Nomornya diberikan database, bukan aplikasi. */
export async function catatKomplain(
  _s: HasilKomplain,
  formData: FormData,
): Promise<HasilKomplain> {
  const pengguna = await getPenggunaAktif();
  if (!pengguna) return { pesan: "Sesi Anda sudah berakhir. Masuk lagi.", kode: null };

  const wajib: Record<string, string> = {
    pelapor_nama: "Nama pelapor",
    pelapor_hp: "No. HP pelapor",
    pasien_nama: "Nama pasien",
    jalur_pelaporan: "Jalur pelaporan",
    media_pelaporan: "Media pelaporan",
    sumber_pelaporan: "Sumber pelaporan",
    detail_masalah: "Detail komplain",
  };

  for (const [kolom, sebutan] of Object.entries(wajib)) {
    if (!isi(formData, kolom)) return { pesan: `${sebutan} harus diisi.`, kode: null };
  }

  // Kategori diperiksa tersendiri: isinya kotak centang, bisa lebih
  // dari satu, dan yang kosong tidak terbaca oleh pemeriksaan di atas.
  const kategori = formData.getAll("kategori_masalah").map(String);
  if (kategori.length === 0) {
    return { pesan: "Kategori masalah harus dipilih, boleh lebih dari satu.", kode: null };
  }

  // "Lainnya" tanpa keterangan tidak memberi tahu apa-apa kepada yang
  // membacanya bulan depan — sama saja dengan tidak diisi.
  const kategoriLain = isi(formData, "kategori_lain");
  if (kategori.includes(LAINNYA) && kategoriLain === "") {
    return {
      pesan: 'Kategori "Lainnya" harus disertai keterangan singkat.',
      kode: null,
    };
  }

  // Komplain sering baru sempat dicatat beberapa jam setelah
  // diterima. Kalau waktunya tidak boleh diisi, yang tercatat jam
  // pengetikan — dan perhitungan SLA jadi menghitung kecepatan
  // mengetik, bukan kecepatan menanggapi.
  const waktuPelaporan = dariIsianWaktu(isi(formData, "waktu_pelaporan"));

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("komplain")
    .insert({
      ...(waktuPelaporan ? { waktu_pelaporan: waktuPelaporan } : {}),
      pelapor_nama: isi(formData, "pelapor_nama"),
      pelapor_hp: isi(formData, "pelapor_hp"),
      pelapor_alamat: isiAtauNull(formData, "pelapor_alamat"),
      pasien_nama: isi(formData, "pasien_nama"),
      pasien_tgl_lahir: isiAtauNull(formData, "pasien_tgl_lahir"),
      pasien_no_rm: isiAtauNull(formData, "pasien_no_rm"),
      pasien_hp: isiAtauNull(formData, "pasien_hp"),
      pasien_alamat: isiAtauNull(formData, "pasien_alamat"),
      jalur_pelaporan: isi(formData, "jalur_pelaporan"),
      media_pelaporan: isi(formData, "media_pelaporan"),
      kategori_masalah: gabungKategori(kategori, kategoriLain),
      sumber_pelaporan: isi(formData, "sumber_pelaporan"),
      detail_masalah: isi(formData, "detail_masalah"),
      detail_masalah_asli: isiAtauNull(formData, "detail_masalah_asli"),
      kepuasan_awal: isiAtauNull(formData, "kepuasan_awal"),
      dicatat_oleh: pengguna.id,
    })
    .select("id, kode")
    .single();

  if (error) return { pesan: `Komplain gagal dicatat: ${error.message}`, kode: null };

  await supabase.from("komplain_riwayat").insert({
    komplain_id: data.id,
    aktivitas: "Laporan diterima",
    detail: `Komplain masuk melalui ${isi(formData, "media_pelaporan")}`,
    oleh: pengguna.id,
  });

  revalidatePath("/komplain");
  return { pesan: null, kode: data.kode };
}

/**
 * Nama kolom seperti yang dikenal petugas.
 *
 * Dipakai menyusun catatan perubahan. Riwayat yang berbunyi
 * "pasien_no_rm diubah" memaksa yang membacanya menebak; yang
 * berbunyi "No. rekam medis" tidak.
 */
const SEBUTAN_KOLOM: Record<string, string> = {
  waktu_pelaporan: "Waktu pelaporan",
  pelapor_nama: "Nama pelapor",
  pelapor_hp: "No. HP pelapor",
  pelapor_alamat: "Alamat pelapor",
  pasien_nama: "Nama pasien",
  pasien_tgl_lahir: "Tanggal lahir pasien",
  pasien_no_rm: "No. rekam medis",
  pasien_hp: "No. HP pasien",
  pasien_alamat: "Alamat pasien",
  jalur_pelaporan: "Jalur pelaporan",
  media_pelaporan: "Media pelaporan",
  kategori_masalah: "Kategori masalah",
  sumber_pelaporan: "Sumber pelaporan",
  detail_masalah: "Detail komplain",
  kepuasan_awal: "Kepuasan awal",
};

/** Nilai kosong ditulis sebagai tanda hubung, bukan "null". */
function tampak(nilai: unknown): string {
  const t = nilai === null || nilai === undefined ? "" : String(nilai).trim();
  return t === "" ? "—" : t;
}

/**
 * Daftar perubahan dalam bahasa manusia.
 *
 * Yang dicatat nilai LAMA dan BARU-nya, bukan sekadar nama
 * kolomnya. Tanpa nilai lamanya, catatan perubahan tidak bisa
 * dipakai memeriksa apa pun — dan satu-satunya alasan mencatatnya
 * memang supaya bisa diperiksa.
 *
 * Teks panjang dipotong di catatan; yang utuh tetap tersimpan di
 * kolomnya sendiri.
 */
function daftarPerubahan(
  lama: Record<string, unknown>,
  baru: Record<string, unknown>,
): string[] {
  const hasil: string[] = [];

  for (const [kolom, sebutan] of Object.entries(SEBUTAN_KOLOM)) {
    if (!(kolom in baru)) continue;

    const a = tampak(lama[kolom]);
    const b = tampak(baru[kolom]);
    if (a === b) continue;

    const pendek = (v: string) => (v.length > 80 ? `${v.slice(0, 79)}…` : v);
    hasil.push(`${sebutan}: "${pendek(a)}" menjadi "${pendek(b)}"`);
  }

  return hasil;
}

/**
 * Memperbaiki data komplain yang sudah tercatat.
 *
 * Sebelum ini tidak ada jalan sama sekali memperbaikinya. Salah
 * ketik nomor rekam medis atau nama pasien — yang paling sering
 * terjadi justru saat menerima laporan lewat telepon — hanya bisa
 * ditebus dengan mencatat komplain baru, dan yang keliru tetap
 * tinggal di daftar.
 *
 * Dua hal yang membedakannya dari sekadar UPDATE biasa:
 *
 * 1. Tiap perubahan masuk ke riwayat berikut nilai lamanya. Ini
 *    berkas resmi yang dicetak, ditandatangani, dan bisa naik ke
 *    komite etik; perubahan diam-diam tidak pantas di sini.
 *
 * 2. Komplain yang sudah Selesai atau sudah dieskalasi terkunci
 *    bagi selain Admin. Memperbaiki salah ketik itu wajar;
 *    mengubah isi laporan sesudah ia ditandatangani dan diteruskan
 *    bukan lagi perbaikan.
 */
export async function ubahKomplain(
  _s: HasilKomplain,
  formData: FormData,
): Promise<HasilKomplain> {
  const pengguna = await getPenggunaAktif();
  if (!pengguna) return { pesan: "Sesi Anda sudah berakhir. Masuk lagi.", kode: null };

  const id = Number(formData.get("id"));
  if (!id) return { pesan: "Komplain yang mau diubah tidak jelas.", kode: null };

  const supabase = await createClient();

  const { data: lama } = await supabase
    .from("komplain")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!lama) return { pesan: "Komplainnya tidak ditemukan lagi.", kode: null };

  const terkunci = lama.status === "Selesai" || lama.perlu_eskalasi === true;
  if (terkunci && pengguna.peran !== "Admin") {
    return {
      pesan:
        lama.status === "Selesai"
          ? "Komplain ini sudah selesai, jadi datanya tidak bisa diubah lagi. Hubungi Admin bila memang ada yang keliru."
          : "Komplain ini sudah dieskalasi ke komite, jadi datanya dikunci. Hubungi Admin bila memang ada yang keliru.",
      kode: null,
    };
  }

  // Pemeriksaan isian sama persis dengan saat mencatat — kalau
  // berbeda, data yang tidak boleh lahir kosong bisa dikosongkan
  // lewat pintu belakang ini.
  const wajib: Record<string, string> = {
    pelapor_nama: "Nama pelapor",
    pelapor_hp: "No. HP pelapor",
    pasien_nama: "Nama pasien",
    jalur_pelaporan: "Jalur pelaporan",
    media_pelaporan: "Media pelaporan",
    sumber_pelaporan: "Sumber pelaporan",
    detail_masalah: "Detail komplain",
  };
  for (const [kolom, sebutan] of Object.entries(wajib)) {
    if (!isi(formData, kolom)) return { pesan: `${sebutan} harus diisi.`, kode: null };
  }

  const kategori = formData.getAll("kategori_masalah").map(String);
  if (kategori.length === 0) {
    return { pesan: "Kategori masalah harus dipilih, boleh lebih dari satu.", kode: null };
  }
  const kategoriLain = isi(formData, "kategori_lain");
  if (kategori.includes(LAINNYA) && kategoriLain === "") {
    return { pesan: 'Kategori "Lainnya" harus disertai keterangan singkat.', kode: null };
  }

  const waktuPelaporan = dariIsianWaktu(isi(formData, "waktu_pelaporan"));

  const baru: Record<string, unknown> = {
    ...(waktuPelaporan ? { waktu_pelaporan: waktuPelaporan } : {}),
    pelapor_nama: isi(formData, "pelapor_nama"),
    pelapor_hp: isi(formData, "pelapor_hp"),
    pelapor_alamat: isiAtauNull(formData, "pelapor_alamat"),
    pasien_nama: isi(formData, "pasien_nama"),
    pasien_tgl_lahir: isiAtauNull(formData, "pasien_tgl_lahir"),
    pasien_no_rm: isiAtauNull(formData, "pasien_no_rm"),
    pasien_hp: isiAtauNull(formData, "pasien_hp"),
    pasien_alamat: isiAtauNull(formData, "pasien_alamat"),
    jalur_pelaporan: isi(formData, "jalur_pelaporan"),
    media_pelaporan: isi(formData, "media_pelaporan"),
    kategori_masalah: gabungKategori(kategori, kategoriLain),
    sumber_pelaporan: isi(formData, "sumber_pelaporan"),
    detail_masalah: isi(formData, "detail_masalah"),
    detail_masalah_asli: isiAtauNull(formData, "detail_masalah_asli"),
    kepuasan_awal: isiAtauNull(formData, "kepuasan_awal"),
  };

  const perubahan = daftarPerubahan(lama, baru);

  // Menyimpan tanpa ada yang berubah tetap akan menulis baris
  // riwayat kosong, dan riwayat yang penuh baris "tidak ada
  // perubahan" membuat yang sungguhan sulit dicari.
  if (perubahan.length === 0) {
    return { pesan: "Tidak ada yang berubah.", kode: null };
  }

  const { error } = await supabase.from("komplain").update(baru).eq("id", id);
  if (error) return { pesan: `Gagal menyimpan: ${error.message}`, kode: null };

  await supabase.from("komplain_riwayat").insert({
    komplain_id: id,
    aktivitas: "Data diperbaiki",
    detail: perubahan.join("; "),
    oleh: pengguna.id,
  });

  revalidatePath("/komplain");
  revalidatePath(`/komplain/${id}`);
  return { pesan: null, kode: String(lama.kode) };
}

/**
 * Menyimpan tindak lanjut.
 *
 * Waktu ditanggapi diisi sekali saja, saat pertama kali
 * ditindaklanjuti — kalau ditimpa setiap kali disunting, angka SLA
 * akan ikut berubah dan tidak lagi mencerminkan kecepatan
 * tanggapan yang sebenarnya.
 */
export async function simpanTindakLanjut(
  _s: HasilKomplain,
  formData: FormData,
): Promise<HasilKomplain> {
  const pengguna = await getPenggunaAktif();
  if (!pengguna) return { pesan: "Sesi Anda sudah berakhir. Masuk lagi.", kode: null };

  const id = Number(formData.get("id"));
  if (!id) return { pesan: "Komplain tidak dikenali.", kode: null };

  const supabase = await createClient();

  const { data: sebelum } = await supabase
    .from("komplain")
    .select("kode, waktu_pelaporan, waktu_ditanggapi, status")
    .eq("id", id)
    .maybeSingle();

  if (!sebelum) return { pesan: "Komplain tidak ditemukan.", kode: null };

  const pertamaKali = !sebelum.waktu_ditanggapi;
  const eskalasi = isi(formData, "perlu_eskalasi") === "Ya";
  const status = isi(formData, "status") || "Diproses";
  const grading = isiAtauNull(formData, "grading");

  // Waktu pelaporan boleh dikoreksi belakangan — komplain yang
  // terlanjur tercatat dengan jam pengetikan tidak bisa dibetulkan
  // dari mana pun selain di sini. Yang kosong dibiarkan apa adanya:
  // kolomnya tidak boleh kosong, dan mengosongkannya karena isian
  // yang lupa diisi akan merusak catatan yang sudah benar.
  const waktuPelaporan = dariIsianWaktu(isi(formData, "waktu_pelaporan"));

  const { data: tersentuh, error } = await supabase
    .from("komplain")
    .update({
      ...(waktuPelaporan ? { waktu_pelaporan: waktuPelaporan } : {}),
      pasien_no_rm: isiAtauNull(formData, "pasien_no_rm"),
      penerima_nama: isiAtauNull(formData, "penerima_nama"),
      penerima_unit: isiAtauNull(formData, "penerima_unit"),
      penerima_jabatan: isiAtauNull(formData, "penerima_jabatan"),
      // Yang diketik petugas lebih dipercaya daripada jam sistem:
      // tanggapan bisa saja sudah diberikan lewat telepon kemarin,
      // dan baru dicatat hari ini.
      waktu_ditanggapi:
        dariIsianWaktu(isi(formData, "waktu_ditanggapi")) ??
        sebelum.waktu_ditanggapi ??
        new Date().toISOString(),
      jawaban: isiAtauNull(formData, "jawaban"),
      hasil_penyelesaian: isiAtauNull(formData, "hasil_penyelesaian"),
      status,
      grading,
      kepuasan_penanganan: isiAtauNull(formData, "kepuasan_penanganan"),
      evaluasi: isiAtauNull(formData, "evaluasi"),
      perlu_eskalasi: eskalasi,
      jenis_komite: eskalasi ? isiAtauNull(formData, "jenis_komite") : null,
      tgl_lapor_komite: eskalasi ? isiAtauNull(formData, "tgl_lapor_komite") : null,
    })
    .eq("id", id)
    .select("id");

  if (error) return { pesan: `Gagal disimpan: ${error.message}`, kode: null };

  // Perubahan yang ditolak aturan keamanan TIDAK menghasilkan galat —
  // hanya nol baris yang tersentuh. Tanpa pemeriksaan ini, halaman
  // akan berkata "tersimpan" padahal tidak ada yang berubah.
  if (!tersentuh || tersentuh.length === 0) {
    return {
      pesan:
        "Tidak ada yang tersimpan. Akun Anda mungkin belum berhak menanggapi " +
        "komplain — minta Admin memeriksa izinnya di menu Pengguna.",
      kode: null,
    };
  }

  const { error: galatRiwayat } = await supabase.from("komplain_riwayat").insert({
    komplain_id: id,
    aktivitas: pertamaKali ? "Tindak lanjut pertama" : "Pembaruan tindak lanjut",
    detail: `Status: ${status}; Grading: ${grading ?? "belum dinilai"}`,
    oleh: pengguna.id,
  });

  if (galatRiwayat) {
    return {
      pesan: `Tindak lanjut tersimpan, tetapi riwayatnya gagal dicatat: ${galatRiwayat.message}`,
      kode: null,
    };
  }

  if (eskalasi) {
    await supabase.from("komplain_riwayat").insert({
      komplain_id: id,
      aktivitas: "Eskalasi komite",
      detail: `Diteruskan ke ${isi(formData, "jenis_komite") || "komite"}`,
      oleh: pengguna.id,
    });
  }

  revalidatePath("/komplain");
  revalidatePath(`/komplain/${id}`);
  return { pesan: null, kode: sebelum.kode };
}

/** Mengatur izin modul seorang anggota. Hanya Admin. */
export async function aturAkses(formData: FormData) {
  const pengguna = await getPenggunaAktif();
  if (!pengguna || pengguna.peran !== "Admin") return;

  const penggunaId = Number(formData.get("pengguna_id"));
  const modul = String(formData.get("modul") ?? "");
  const beri = formData.get("beri") === "true";

  // Nama modul yang tidak dikenal tersimpan rapi di database dan
  // tidak pernah berlaku -- izin yang tampak diberikan padahal
  // tidak. Lebih baik tidak terjadi apa-apa sama sekali.
  if (!KODE_MODUL.includes(modul)) return;

  const supabase = await createClient();

  if (beri) {
    await supabase.from("akses_modul").insert({ pengguna_id: penggunaId, modul });
  } else {
    await supabase
      .from("akses_modul")
      .delete()
      .eq("pengguna_id", penggunaId)
      .eq("modul", modul);
  }

  revalidatePath("/pengaturan/pengguna");
}

/**
 * Menawarkan versi baku dari detail komplain.
 *
 * Hanya MENAWARKAN: tidak ada yang tersimpan di sini. Petugas
 * melihat sebelum dan sesudahnya berdampingan, lalu memutuskan
 * sendiri. Teks laporan orang tidak pantas berubah tanpa ada
 * manusia yang melihat perubahannya.
 */
export async function usulkanBahasaBaku(
  teks: string,
): Promise<{ teks: string | null; pesan: string | null }> {
  const pengguna = await getPenggunaAktif();
  if (!pengguna) return { teks: null, pesan: "Sesi Anda sudah berakhir. Masuk lagi." };

  const hasil = await rapikanDenganAI(teks);
  return hasil.ok
    ? { teks: hasil.teks, pesan: null }
    : { teks: null, pesan: hasil.sebab };
}
