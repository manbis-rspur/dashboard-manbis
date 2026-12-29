"use server";

import { revalidatePath } from "next/cache";
import { bolehAkses } from "@/lib/akses";
import { getPenggunaAktif } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import type { Hasil } from "@/lib/hasil";

export type { Hasil };

/**
 * Siapa yang boleh mengubah data jadwal.
 *
 * Membacanya cukup izin 'jadwal'; mengubahnya menuntut
 * 'jadwal_ubah'. Dipisah karena Wadir Yanmed dan staf pendaftaran
 * memang perlu melihat seluruh jadwal tanpa pernah boleh
 * mengubahnya.
 *
 * Pemeriksaan ini bukan satu-satunya penjaga: RLS di database
 * menuntut izin yang sama, jadi permintaan yang menembus halaman
 * tetap ditolak. Yang dilakukan di sini hanya memberi pesan yang
 * bisa dibaca orang, alih-alih galat database yang tidak dimengerti
 * siapa pun.
 */
async function pastikanBolehUbah(): Promise<string | null> {
  const pengguna = await getPenggunaAktif();
  if (!pengguna) return "Sesi Anda sudah berakhir. Muat ulang halaman lalu masuk lagi.";
  if (!(await bolehAkses("jadwal_ubah"))) {
    return "Anda tidak berhak mengubah data jadwal dokter.";
  }
  return null;
}

function teks(formData: FormData, nama: string): string {
  return String(formData.get(nama) ?? "").trim();
}

function teksAtauNull(formData: FormData, nama: string): string | null {
  const t = teks(formData, nama);
  return t === "" ? null : t;
}

function segarkan(id?: number) {
  revalidatePath("/jadwal");
  revalidatePath("/jadwal/dokter");
  if (id) revalidatePath(`/jadwal/dokter/${id}`);
}

/* ------------------------------------------------------------------ */
/*  Dokter                                                             */
/* ------------------------------------------------------------------ */

export async function tambahDokter(_s: Hasil, formData: FormData): Promise<Hasil> {
  const galat = await pastikanBolehUbah();
  if (galat) return { pesan: galat, berhasil: null };

  const nama = teks(formData, "nama");
  if (nama.length < 3) {
    return { pesan: "Nama dokter beserta gelarnya wajib diisi.", berhasil: null };
  }

  const supabase = await createClient();

  // Nama dokter unik di database. Tanpa pemeriksaan ini orangnya
  // cuma melihat galat kunci ganda yang tidak menjelaskan apa-apa.
  const { data: kembar } = await supabase
    .from("jd_dokter")
    .select("id, aktif")
    .eq("nama", nama)
    .maybeSingle();

  if (kembar) {
    return {
      pesan: kembar.aktif
        ? "Dokter dengan nama itu sudah ada."
        : "Dokter dengan nama itu ada di daftar nonaktif. Buka daftar nonaktif lalu aktifkan kembali supaya jadwal lamanya tidak hilang.",
      berhasil: null,
    };
  }

  const { data, error } = await supabase
    .from("jd_dokter")
    .insert({
      nama,
      tercantum_di_website: formData.get("tercantum_di_website") === "on",
      tanggal_mulai_praktik: teksAtauNull(formData, "tanggal_mulai_praktik"),
      catatan: teksAtauNull(formData, "catatan"),
    })
    .select("id")
    .single();

  if (error) return { pesan: `Gagal menyimpan: ${error.message}`, berhasil: null };

  segarkan(data.id);
  return { pesan: null, berhasil: String(data.id) };
}

export async function ubahDokter(_s: Hasil, formData: FormData): Promise<Hasil> {
  const galat = await pastikanBolehUbah();
  if (galat) return { pesan: galat, berhasil: null };

  const id = Number(formData.get("id"));
  const nama = teks(formData, "nama");
  if (!id || nama.length < 3) {
    return { pesan: "Nama dokter beserta gelarnya wajib diisi.", berhasil: null };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("jd_dokter")
    .update({
      nama,
      tercantum_di_website: formData.get("tercantum_di_website") === "on",
      tanggal_mulai_praktik: teksAtauNull(formData, "tanggal_mulai_praktik"),
      catatan: teksAtauNull(formData, "catatan"),
    })
    .eq("id", id);

  if (error) return { pesan: `Gagal menyimpan: ${error.message}`, berhasil: null };

  segarkan(id);
  return { pesan: null, berhasil: "Perubahan tersimpan." };
}

/* ------------------------------------------------------------------ */
/*  Sesi praktik                                                       */
/* ------------------------------------------------------------------ */

/**
 * Menambah sesi, bisa beberapa hari sekaligus.
 *
 * Seorang dokter biasanya praktik pada jam yang sama beberapa hari
 * dalam seminggu. Mengisi formulir yang sama lima kali adalah cara
 * terbaik untuk membuat orang salah ketik pada kali keempat.
 */
export async function tambahSesi(_s: Hasil, formData: FormData): Promise<Hasil> {
  const galat = await pastikanBolehUbah();
  if (galat) return { pesan: galat, berhasil: null };

  const dokterId = Number(formData.get("dokter_id"));
  const poliId = Number(formData.get("poli_id"));
  const mulai = teks(formData, "jam_mulai");
  const selesai = teks(formData, "jam_selesai");
  const hari = formData.getAll("hari").map(Number).filter((h) => h >= 1 && h <= 7);

  if (!dokterId || !poliId) return { pesan: "Poli wajib dipilih.", berhasil: null };
  if (hari.length === 0) return { pesan: "Pilih minimal satu hari.", berhasil: null };
  if (!mulai || !selesai) return { pesan: "Jam mulai dan selesai wajib diisi.", berhasil: null };
  if (selesai <= mulai) {
    return { pesan: "Jam selesai harus lebih malam dari jam mulai.", berhasil: null };
  }

  const berlakuMulai =
    teksAtauNull(formData, "berlaku_mulai") ?? new Date().toISOString().slice(0, 10);

  const supabase = await createClient();

  // Bentrok dengan sesi dokter yang sama pada hari yang sama
  // dihentikan di sini. Dua sesi yang bertumpang tindih berarti
  // jadwal yang tidak mungkin dijalani, dan yang menanggung
  // akibatnya pasien yang sudah datang.
  const { data: adaSesi } = await supabase
    .from("jd_sesi")
    .select("hari, jam_mulai, jam_selesai, berlaku_sampai")
    .eq("dokter_id", dokterId)
    .in("hari", hari);

  const H = ["", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
  for (const s of adaSesi ?? []) {
    if (s.berlaku_sampai && s.berlaku_sampai < berlakuMulai) continue;
    if (s.jam_mulai < selesai + ":00" && mulai + ":00" < s.jam_selesai) {
      return {
        pesan: `Bentrok dengan sesi ${H[s.hari]} ${s.jam_mulai.slice(0, 5)}–${s.jam_selesai.slice(0, 5)} yang sudah ada.`,
        berhasil: null,
      };
    }
  }

  const { error } = await supabase.from("jd_sesi").insert(
    hari.map((h) => ({
      dokter_id: dokterId,
      poli_id: poliId,
      hari: h,
      jam_mulai: mulai,
      jam_selesai: selesai,
      jenis: teks(formData, "jenis") === "eksekutif" ? "eksekutif" : "reguler",
      operasi: formData.get("operasi") === "on",
      berlaku_mulai: berlakuMulai,
    })),
  );

  if (error) return { pesan: `Gagal menyimpan: ${error.message}`, berhasil: null };

  segarkan(dokterId);
  return {
    pesan: null,
    berhasil: `${hari.length} sesi ditambahkan.`,
  };
}

export async function hapusSesi(formData: FormData) {
  if (await pastikanBolehUbah()) return;

  const id = Number(formData.get("sesi_id"));
  const dokterId = Number(formData.get("dokter_id"));
  if (!id) return;

  const supabase = await createClient();
  await supabase.from("jd_sesi").delete().eq("id", id);
  segarkan(dokterId);
}

/* ------------------------------------------------------------------ */
/*  Resign dan pengaktifan kembali                                     */
/* ------------------------------------------------------------------ */

/**
 * Menandai dokter resign.
 *
 * Datanya tidak dihapus, dan dokternya tidak langsung hilang.
 * tanggal_nonaktif adalah HARI TERAKHIR praktik: sampai tanggal itu
 * namanya tetap muncul di jadwal, baru sesudahnya hilang dengan
 * sendirinya. Pasien yang sudah terlanjur mendapat jadwal lama
 * karena itu tidak datang ke poli yang kosong.
 */
export async function tandaiResign(_s: Hasil, formData: FormData): Promise<Hasil> {
  const galat = await pastikanBolehUbah();
  if (galat) return { pesan: galat, berhasil: null };

  const pengguna = await getPenggunaAktif();
  const id = Number(formData.get("dokter_id"));
  const tanggal = teks(formData, "tanggal_nonaktif");

  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
    return { pesan: "Tanggal praktik terakhir wajib diisi.", berhasil: null };
  }

  const supabase = await createClient();

  const { error: e1 } = await supabase
    .from("jd_dokter")
    .update({ tanggal_nonaktif: tanggal })
    .eq("id", id);
  if (e1) return { pesan: `Gagal menyimpan: ${e1.message}`, berhasil: null };

  // Sesi yang masa berlakunya sudah berakhir lebih awal dibiarkan;
  // hanya yang masih terbuka atau berakhir lebih lambat yang
  // dipotong sampai hari terakhir praktik.
  const { data: sesi } = await supabase
    .from("jd_sesi")
    .select("id, berlaku_sampai")
    .eq("dokter_id", id);

  const perluDipotong = (sesi ?? [])
    .filter((s) => s.berlaku_sampai === null || s.berlaku_sampai > tanggal)
    .map((s) => s.id);

  if (perluDipotong.length > 0) {
    await supabase
      .from("jd_sesi")
      .update({ berlaku_sampai: tanggal })
      .in("id", perluDipotong);
  }

  // Dicatat sebagai perubahan supaya ikut terhitung di rekap bulanan
  // dan muncul di daftar yang harus diperbarui di HFIS, website, dan
  // video -- pemicu di database yang membuatkan ketiga centangnya.
  const { error: e3 } = await supabase.from("jd_perubahan").insert({
    jenis: "resign",
    dokter_id: id,
    mode_tanggal: "rentang",
    tanggal_mulai: tanggal,
    sumber_info: teksAtauNull(formData, "sumber_info"),
    catatan: teksAtauNull(formData, "catatan"),
    perlu_video: true,
    created_by: pengguna?.id ?? null,
  });
  if (e3) return { pesan: `Gagal mencatat perubahan: ${e3.message}`, berhasil: null };

  segarkan(id);
  return {
    pesan: null,
    berhasil: `Tercatat resign, praktik terakhir ${tanggal}. Perubahannya masuk daftar yang perlu diperbarui di HFIS, website, dan video.`,
  };
}

/**
 * Mengembalikan dokter yang sudah ditandai resign atau dinonaktifkan.
 *
 * Masa berlaku sesi yang dipotong oleh resign dibuka kembali --
 * dikenali dari berlaku_sampai yang persis sama dengan hari terakhir
 * praktiknya. Sesi yang memang sudah berakhir sebelum itu dibiarkan,
 * karena berakhirnya bukan karena resign.
 */
export async function aktifkanDokter(formData: FormData) {
  if (await pastikanBolehUbah()) return;

  const id = Number(formData.get("dokter_id"));
  if (!id) return;

  const supabase = await createClient();
  const { data: dokter } = await supabase
    .from("jd_dokter")
    .select("tanggal_nonaktif")
    .eq("id", id)
    .single();

  if (dokter?.tanggal_nonaktif) {
    await supabase
      .from("jd_sesi")
      .update({ berlaku_sampai: null })
      .eq("dokter_id", id)
      .eq("berlaku_sampai", dokter.tanggal_nonaktif);
  }

  await supabase
    .from("jd_dokter")
    .update({ aktif: true, tanggal_nonaktif: null })
    .eq("id", id);

  segarkan(id);
}
