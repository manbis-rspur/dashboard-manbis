import { redirect } from "next/navigation";
import { getPenggunaAktif, type PenggunaAktif } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { urusanJadwal } from "@/lib/modul";

/**
 * Memeriksa apakah orang yang sedang masuk berhak membuka sebuah
 * modul. Admin selalu berhak; selain itu harus diberi izin oleh
 * Koordinator lewat menu Pengguna.
 *
 * Jawabannya diambil dari database, bukan disimpulkan di aplikasi,
 * supaya sama persis dengan aturan yang menjaga tabelnya.
 */
export async function bolehAkses(modul: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("boleh_akses", { p_modul: modul });
  return data === true;
}

/** Versi yang menutup halaman bagi yang tidak berhak. */
export async function wajibAkses(modul: string): Promise<PenggunaAktif> {
  const pengguna = await getPenggunaAktif();
  if (!pengguna) redirect("/login");
  if (!(await bolehAkses(modul))) redirect("/tanpa-akses");
  return pengguna;
}


/**
 * Izin yang benar-benar diberikan, bukan yang ditembus.
 *
 * bolehAkses() mengizinkan Admin menembus semua modul — disengaja,
 * supaya ada jalan pemulihan saat ada yang keliru. Untuk hal yang
 * memang tidak boleh ditembus siapa pun, dipakai pemeriksaan ini:
 * daftar pekerjaan seseorang bukan data yang pantas terbuka hanya
 * karena seseorang memegang kunci teknis.
 */
export async function punyaIzin(modul: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("punya_izin", { p_modul: modul });
  return data === true;
}


/**
 * Benar bila orang ini hanya mengurus Jadwal Dokter.
 *
 * Staf pendaftaran dan Wadir Pelayanan Medis masuk ke dashboard ini
 * untuk satu hal saja. Menyodorkan Beranda, Tugas, Penomoran,
 * Obrolan, dan Rekap unit kepada mereka bukan cuma berantakan --
 * itu isi pekerjaan unit lain.
 *
 * Diputuskan dari apa yang TIDAK dipunyai: punya izin 'jadwal', dan
 * tidak punya satu pun izin di luar keluarga jadwal. Cara ini
 * dipilih supaya kelima akun yang sudah ada tidak perlu disentuh
 * sama sekali -- tidak satu pun dari mereka punya izin 'jadwal',
 * jadi tidak satu pun berubah tampilannya. Kalau sebaliknya yang
 * dipakai -- menandai siapa "anggota Manbis" -- setiap akun lama
 * harus diberi tanda itu dulu, dan yang terlewat akan kehilangan
 * seluruh menunya.
 *
 * Ini hanya mengatur APA YANG TAMPAK. Yang menjaga datanya tetap
 * RLS di database, dan tidak bergantung pada fungsi ini.
 */
/**
 * Benar bila orang ini hanya mengurus Jadwal Dokter -- Wadir Yanmed
 * dan staf pendaftaran, yang bukan anggota Manbis.
 *
 * Aturan yang sama juga hidup sebagai fungsi cuma_jadwal() di
 * migrasi 60, sebab RLS hanya mengerti SQL. Dua salinan satu aturan
 * memang rawan menyimpang, dan itu disengaja ditanggung: yang di
 * sini mengatur menu tanpa bergantung pada migrasi sudah dijalankan
 * atau belum, sedangkan yang di SQL mengunci datanya. Kalau yang
 * ini diubah, ubah pula yang di sana.
 */
export async function cumaJadwal(): Promise<boolean> {
  const pengguna = await getPenggunaAktif();
  if (!pengguna) return false;

  // Admin selalu melihat semuanya; itu jalan pemulihan kalau
  // izinnya terlanjur keliru.
  if (pengguna.peran === "Admin") return false;

  const supabase = await createClient();
  const { data } = await supabase
    .from("akses_modul")
    .select("modul")
    .eq("pengguna_id", pengguna.id);

  const modul = (data ?? []).map((m) => String(m.modul));
  return modul.includes("jadwal") && modul.every(urusanJadwal);
}

/**
 * Menutup halaman milik unit Manbis bagi yang hanya mengurus jadwal.
 *
 * Menyembunyikan menu saja tidak cukup: alamatnya tetap bisa
 * diketik, dan orang yang penasaran akan sampai di sana.
 */
export async function tolakJikaCumaJadwal(): Promise<void> {
  if (await cumaJadwal()) redirect("/jadwal");
}
