"use server";

import { revalidatePath } from "next/cache";
import { bolehAkses } from "@/lib/akses";
import { getPenggunaAktif } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { hariIni } from "@/lib/tugas";

import type { Hasil, HasilCatat } from "@/lib/hasil";

export type { Hasil, HasilCatat };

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
  revalidatePath("/jadwal/perubahan");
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
    teksAtauNull(formData, "berlaku_mulai") ?? hariIni();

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

/* ------------------------------------------------------------------ */
/*  Catat perubahan jadwal                                             */
/* ------------------------------------------------------------------ */

/** Sehari sebelum tanggal ini, dihitung di UTC. */
function sehariSebelum(iso: string): string {
  const [t, b, h] = iso.split("-").map(Number);
  const d = new Date(Date.UTC(t, b - 1, h));
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

const TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Mencatat perubahan jadwal.
 *
 * Dua jenis ditangani di sini:
 *
 *   sementara -- tidak menyentuh jadwal tetap sama sekali. Hanya
 *     satu baris catatan; jd_jadwal_pada yang menerapkannya saat
 *     jadwal sebuah tanggal diminta. Jadi membatalkannya nanti
 *     cukup mengubah statusnya, tanpa perlu menyusun ulang apa pun.
 *
 *   tetap -- jadwal tetapnya memang berubah. Sesi lama TIDAK
 *     dihapus, hanya ditutup sehari sebelum jadwal baru berlaku,
 *     lalu sesi barunya dibuat. Dengan begitu jadwal bulan lalu
 *     tetap bisa dibuka apa adanya, dan rekap bulanan tidak
 *     berubah isi hanya karena ada perubahan hari ini.
 *
 * Dokter baru dan resign tidak lewat sini: keduanya sudah punya
 * jalannya sendiri di halaman Data Dokter, dan menduakannya berarti
 * dua tempat yang bisa berbeda perilaku.
 */
export async function catatPerubahan(
  _s: HasilCatat,
  formData: FormData,
): Promise<HasilCatat> {
  const galat = await pastikanBolehUbah();
  if (galat) return { pesan: galat, id: null };

  const pengguna = await getPenggunaAktif();
  const dokterId = Number(formData.get("dokter_id"));
  const jenis = teks(formData, "jenis");

  if (!dokterId) return { pesan: "Dokter wajib dipilih.", id: null };
  if (jenis !== "sementara" && jenis !== "tetap") {
    return { pesan: "Jenis perubahan belum dipilih.", id: null };
  }

  const modeTanggal = teks(formData, "mode_tanggal") === "daftar" ? "daftar" : "rentang";
  const daftarTanggal = formData
    .getAll("tanggal_list")
    .map(String)
    .map((t) => t.trim())
    .filter((t) => TANGGAL.test(t));
  const mulai = teksAtauNull(formData, "tanggal_mulai");
  const selesai = teksAtauNull(formData, "tanggal_selesai");

  const semuaSesi = formData.get("semua_sesi") !== "pilih";
  const sesiIds = formData.getAll("sesi_ids").map(Number).filter(Boolean);

  const jamBaru = teksAtauNull(formData, "jam_mulai_baru");
  const jamSelesaiBaru = teksAtauNull(formData, "jam_selesai_baru");

  const supabase = await createClient();

  /* ---------- pemeriksaan yang berlaku untuk keduanya ---------- */

  if (!semuaSesi && sesiIds.length === 0) {
    return { pesan: "Pilih minimal satu sesi, atau pilih semua sesi.", id: null };
  }

  if (jenis === "sementara") {
    const aksi = teks(formData, "aksi");
    if (!["tutup", "ganti_jam", "pengganti"].includes(aksi)) {
      return { pesan: "Pilih dulu: tutup, ganti jam, atau digantikan dokter lain.", id: null };
    }

    if (modeTanggal === "daftar" && daftarTanggal.length === 0) {
      return { pesan: "Isi minimal satu tanggal.", id: null };
    }
    if (modeTanggal === "rentang" && !mulai) {
      return { pesan: "Tanggal mulai wajib diisi.", id: null };
    }
    if (mulai && selesai && selesai < mulai) {
      return { pesan: "Tanggal selesai mendahului tanggal mulai.", id: null };
    }

    if (aksi === "ganti_jam") {
      if (!jamBaru || !jamSelesaiBaru) {
        return { pesan: "Jam baru wajib diisi untuk perubahan ganti jam.", id: null };
      }
      if (jamSelesaiBaru <= jamBaru) {
        return { pesan: "Jam selesai harus lebih malam dari jam mulai.", id: null };
      }
    }

    const penggantiId = Number(formData.get("pengganti_dokter_id")) || null;
    if (aksi === "pengganti") {
      if (!penggantiId) return { pesan: "Pilih dokter penggantinya.", id: null };
      if (penggantiId === dokterId) {
        return { pesan: "Dokter pengganti tidak boleh orang yang sama.", id: null };
      }
    }

    const { data, error } = await supabase
      .from("jd_perubahan")
      .insert({
        jenis: "sementara",
        aksi,
        dokter_id: dokterId,
        mode_tanggal: modeTanggal,
        tanggal_mulai: modeTanggal === "daftar" ? null : mulai,
        tanggal_selesai: modeTanggal === "daftar" ? null : selesai,
        tanggal_list: modeTanggal === "daftar" ? daftarTanggal : null,
        semua_sesi: semuaSesi,
        sesi_ids: semuaSesi ? null : sesiIds,
        jam_mulai_baru: aksi === "ganti_jam" ? jamBaru : null,
        jam_selesai_baru: aksi === "ganti_jam" ? jamSelesaiBaru : null,
        pengganti_dokter_id: aksi === "pengganti" ? penggantiId : null,
        sumber_info: teksAtauNull(formData, "sumber_info"),
        sumber_tanggal: teksAtauNull(formData, "sumber_tanggal"),
        catatan: teksAtauNull(formData, "catatan"),
        perlu_video: formData.get("perlu_video") === "on",
        created_by: pengguna?.id ?? null,
      })
      .select("id")
      .single();

    if (error) return { pesan: `Gagal menyimpan: ${error.message}`, id: null };

    segarkan(dokterId);
    return { pesan: null, id: data.id };
  }

  /* ---------- jenis tetap ---------- */

  if (!mulai) return { pesan: "Tanggal mulai berlaku wajib diisi.", id: null };

  const poliId = Number(formData.get("poli_id"));
  const hari = formData.getAll("hari").map(Number).filter((h) => h >= 1 && h <= 7);

  if (!poliId) return { pesan: "Poli untuk jadwal barunya wajib dipilih.", id: null };
  if (hari.length === 0) return { pesan: "Pilih minimal satu hari untuk jadwal barunya.", id: null };
  if (!jamBaru || !jamSelesaiBaru) {
    return { pesan: "Jam jadwal barunya wajib diisi.", id: null };
  }
  if (jamSelesaiBaru <= jamBaru) {
    return { pesan: "Jam selesai harus lebih malam dari jam mulai.", id: null };
  }

  // Catatannya dibuat lebih dulu. Kalau penyusunan sesi gagal di
  // tengah jalan, yang tertinggal adalah catatan tanpa sesi baru --
  // terlihat dan bisa diperbaiki. Urutan sebaliknya meninggalkan
  // jadwal yang sudah berubah tanpa ada catatan siapa pun yang
  // mengubahnya.
  const { data: catatan, error: eCatat } = await supabase
    .from("jd_perubahan")
    .insert({
      jenis: "tetap",
      aksi: null,
      dokter_id: dokterId,
      mode_tanggal: "rentang",
      tanggal_mulai: mulai,
      semua_sesi: semuaSesi,
      sesi_ids: semuaSesi ? null : sesiIds,
      jam_mulai_baru: jamBaru,
      jam_selesai_baru: jamSelesaiBaru,
      sumber_info: teksAtauNull(formData, "sumber_info"),
      sumber_tanggal: teksAtauNull(formData, "sumber_tanggal"),
      catatan: teksAtauNull(formData, "catatan"),
      perlu_video: formData.get("perlu_video") === "on",
      created_by: pengguna?.id ?? null,
    })
    .select("id")
    .single();

  if (eCatat) return { pesan: `Gagal menyimpan: ${eCatat.message}`, id: null };

  // Sesi lama ditutup sehari sebelum yang baru berlaku, bukan
  // dihapus: jadwal bulan lalu harus tetap bisa dibuka apa adanya.
  const akhirLama = sehariSebelum(mulai);
  const { data: sesiLama } = await supabase
    .from("jd_sesi")
    .select("id, berlaku_sampai")
    .eq("dokter_id", dokterId);

  const ditutup = (sesiLama ?? [])
    .filter((s) => semuaSesi || sesiIds.includes(s.id))
    .filter((s) => s.berlaku_sampai === null || s.berlaku_sampai > akhirLama)
    .map((s) => s.id);

  if (ditutup.length > 0) {
    const { error } = await supabase
      .from("jd_sesi")
      .update({ berlaku_sampai: akhirLama })
      .in("id", ditutup);
    if (error) {
      return {
        pesan: `Catatan tersimpan, tapi jadwal lama gagal ditutup: ${error.message}`,
        id: catatan.id,
      };
    }
  }

  const { error: eSesi } = await supabase.from("jd_sesi").insert(
    hari.map((h) => ({
      dokter_id: dokterId,
      poli_id: poliId,
      hari: h,
      jam_mulai: jamBaru,
      jam_selesai: jamSelesaiBaru,
      jenis: teks(formData, "jenis_sesi") === "eksekutif" ? "eksekutif" : "reguler",
      operasi: formData.get("operasi") === "on",
      berlaku_mulai: mulai,
    })),
  );

  if (eSesi) {
    return {
      pesan: `Catatan tersimpan, tapi jadwal baru gagal dibuat: ${eSesi.message}`,
      id: catatan.id,
    };
  }

  segarkan(dokterId);
  return { pesan: null, id: catatan.id };
}

/* ------------------------------------------------------------------ */
/*  Centang per peran                                                  */
/* ------------------------------------------------------------------ */

/** Izin yang dituntut tiap kolom centang. */
const IZIN_CENTANG: Record<string, string> = {
  hfis: "jadwal_hfis",
  website: "jadwal_web",
  video: "jadwal_web",
};

/**
 * Mencentang atau membatalkan centang satu kolom.
 *
 * Pemeriksaan izinnya sama persis dengan kebijakan RLS di migrasi
 * 58, bukan karena dua penjaga lebih aman, tetapi karena yang di
 * sini bisa menjelaskan diri. Tanpanya staf pendaftaran yang
 * mencoba mencentang Website hanya melihat kotak yang kembali
 * kosong tanpa sebab.
 *
 * Nama pencentang dan waktunya ikut disimpan. Bukan untuk mengawasi
 * siapa pun: ketika jadwal di HFIS ternyata masih yang lama,
 * pertanyaannya "kapan dicentang, sebelum atau sesudah kabar
 * perubahan kedua" -- dan itu hanya bisa dijawab kalau waktunya
 * tercatat.
 */
export async function centangTarget(
  perubahanId: number,
  target: string,
  nilai: boolean,
): Promise<string | null> {
  const pengguna = await getPenggunaAktif();
  if (!pengguna) return "Sesi Anda sudah berakhir. Muat ulang halaman lalu masuk lagi.";

  const izin = IZIN_CENTANG[target];
  if (!izin) return "Kolom centang tidak dikenal.";
  if (!(await bolehAkses(izin))) {
    return target === "hfis"
      ? "Centang HFIS hanya untuk staf pendaftaran."
      : "Centang Website dan Video hanya untuk Digital Marketing.";
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("jd_checklist")
    .update({
      selesai: nilai,
      selesai_oleh: nilai ? pengguna.id : null,
      selesai_at: nilai ? new Date().toISOString() : null,
    })
    .eq("perubahan_id", perubahanId)
    .eq("target", target);

  if (error) return "Gagal menyimpan centang. Coba lagi.";
  segarkan();
  revalidatePath(`/jadwal/perubahan/${perubahanId}`);
  return null;
}

/* ------------------------------------------------------------------ */
/*  Pembatalan                                                         */
/* ------------------------------------------------------------------ */

/**
 * Membatalkan perubahan yang terlanjur dicatat.
 *
 * Barisnya tidak dihapus, hanya ditandai 'dibatalkan' beserta
 * alasannya. Perubahan yang pernah dikabarkan ke grup WhatsApp
 * tidak boleh hilang tanpa bekas: yang membacanya kemarin berhak
 * menemukan jejaknya hari ini, lengkap dengan sebab ia dicabut.
 *
 * Hanya berlaku untuk jenis 'sementara'. Jenis itu tidak pernah
 * menyentuh jadwal tetap, jadi membatalkannya cukup mengubah satu
 * kolom dan jadwal langsung kembali benar dengan sendirinya.
 *
 * Jenis 'tetap' sengaja ditolak. Membatalkannya menuntut
 * pengembalian sesi: menghapus yang baru dibuat dan membuka lagi
 * yang ditutup -- padahal jd_perubahan belum menyimpan sesi mana
 * yang mana. Menebaknya dari tanggal akan benar hampir selalu, dan
 * "hampir" adalah kata yang tidak pantas ada di jadwal rumah sakit.
 * Kolom pencatatnya menyusul di tahap berikutnya.
 */
export async function batalkanPerubahan(_s: Hasil, formData: FormData): Promise<Hasil> {
  const galat = await pastikanBolehUbah();
  if (galat) return { pesan: galat, berhasil: null };

  const id = Number(teks(formData, "perubahan_id"));
  if (!id) return { pesan: "Perubahan tidak ditemukan.", berhasil: null };

  const alasan = teks(formData, "alasan_batal");
  if (alasan.length < 4) {
    return {
      pesan: "Tulis alasan pembatalannya, supaya yang membaca nanti mengerti.",
      berhasil: null,
    };
  }

  const supabase = await createClient();
  const { data: baris } = await supabase
    .from("jd_perubahan")
    .select("jenis, status")
    .eq("id", id)
    .maybeSingle();

  if (!baris) return { pesan: "Perubahan tidak ditemukan.", berhasil: null };
  if (baris.status === "dibatalkan") {
    return { pesan: "Perubahan ini sudah dibatalkan sebelumnya.", berhasil: null };
  }
  if (baris.jenis !== "sementara") {
    return {
      pesan:
        "Baru perubahan sementara yang bisa dibatalkan di sini. Jadwal tetap, dokter baru, dan resign diurus lewat Data Dokter.",
      berhasil: null,
    };
  }

  const { error } = await supabase
    .from("jd_perubahan")
    .update({ status: "dibatalkan", alasan_batal: alasan })
    .eq("id", id);

  if (error) return { pesan: "Gagal membatalkan. Coba lagi.", berhasil: null };

  segarkan();
  revalidatePath(`/jadwal/perubahan/${id}`);
  return { pesan: null, berhasil: "Perubahan dibatalkan." };
}

/* ------------------------------------------------------------------ */
/*  Token halaman publik                                               */
/* ------------------------------------------------------------------ */

/**
 * Mengganti token tautan jadwal publik.
 *
 * Dipakai kalau tautannya terlanjur tersebar ke luar. Tautan lama
 * mati seketika -- itu memang maksudnya, dan perawat poli harus
 * diberi tautan barunya. Karena itu tombolnya diberi peringatan,
 * bukan disembunyikan: orang yang menekannya harus tahu bahwa
 * tautan di semua grup WhatsApp ikut mati detik itu juga.
 */
export async function gantiTokenPublik(): Promise<{ pesan: string | null }> {
  const galat = await pastikanBolehUbah();
  if (galat) return { pesan: galat };

  const supabase = await createClient();
  const { error } = await supabase.rpc("jd_token_ganti");
  if (error) return { pesan: "Gagal mengganti token. Coba lagi." };

  revalidatePath("/jadwal");
  return { pesan: null };
}
