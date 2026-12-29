import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sesiBerlaku, type Baris } from "@/lib/jadwal-ekspor";
import {
  batasBulan,
  hitungRekap,
  type DokterRekap,
  type PerubahanRekap,
  type Rekap,
} from "@/lib/rekap-jadwal";

/** Pengambilan data rekap bulanan, beserta arsip lampirannya. */

export type HasilRekap = {
  rekap: Rekap;
  arsip: Baris[] | null;
  arsipBaru: boolean;
  arsipGagal: string | null;
  sudahLewat: boolean;
};

/**
 * Arsip jadwal akhir bulan.
 *
 * Dibuat saat rekap bulan yang sudah lewat pertama kali dibuka,
 * bukan oleh cron. Dua jatah cron Vercel sudah terpakai pengingat
 * pagi dan sore -- dan cara ini punya kelebihannya sendiri: tidak
 * ada yang bisa gagal diam-diam di tengah malam tanpa ada yang
 * tahu. Kalau arsipnya gagal dibuat, orang yang membuka rekapnya
 * melihatnya saat itu juga.
 *
 * Sekali tersimpan tidak pernah ditulis ulang. Ia lampiran laporan
 * yang sudah dikirim; kalau isinya masih bisa berubah belakangan,
 * ia tidak membuktikan apa pun.
 */
async function pastikanArsip(
  supabase: SupabaseClient,
  bulan: string,
  akhirBulan: string,
): Promise<{ isi: Baris[] | null; baru: boolean; galat: string | null }> {
  const { data: ada } = await supabase
    .from("jd_arsip_bulanan")
    .select("snapshot")
    .eq("bulan", `${bulan}-01`)
    .maybeSingle();

  if (ada) return { isi: ada.snapshot as Baris[], baru: false, galat: null };

  const isi = await sesiBerlaku(supabase, akhirBulan);

  const { error } = await supabase
    .from("jd_arsip_bulanan")
    .insert({ bulan: `${bulan}-01`, snapshot: isi });

  if (!error) return { isi, baru: true, galat: null };

  // Bentrok kunci unik dibiarkan lewat tanpa keluhan: kalau dua
  // orang membuka rekap bulan yang sama pada saat bersamaan,
  // salah satunya kalah. Yang kalah tetap menampilkan isi yang
  // baru saja ia susun, dan isinya sama persis -- keduanya
  // memotret tanggal yang sama dari data yang sama.
  if (error.code === "23505") return { isi, baru: false, galat: null };

  // Kegagalan lain HARUS kelihatan. Tanpa ini halamannya
  // menampilkan lampiran yang tampak beres padahal tidak pernah
  // tersimpan, dan ketahuannya baru berbulan-bulan kemudian saat
  // ada yang mencari arsipnya dan tidak menemukan apa-apa.
  return { isi, baru: false, galat: error.message };
}

export async function ambilRekap(
  supabase: SupabaseClient,
  bulan: string,
  hariIni: string,
): Promise<HasilRekap> {
  const { mulai, selesai } = batasBulan(bulan);
  const sudahLewat = selesai < hariIni;

  const [{ data: ubah }, { data: dokter }, { data: sesi }] = await Promise.all([
    supabase
      .from("jd_perubahan")
      .select(
        "id, jenis, aksi, dokter_id, mode_tanggal, tanggal_mulai, tanggal_selesai, tanggal_list, status, perlu_video, created_at, jd_checklist(target, selesai, selesai_at)",
      )
      .gte("created_at", `${mulai}T00:00:00`)
      .lte("created_at", `${selesai}T23:59:59.999`),
    supabase
      .from("jd_dokter")
      .select("id, nama, tanggal_mulai_praktik, tanggal_nonaktif"),
    supabase.from("jd_sesi").select("dokter_id, jd_poli(nama)"),
  ]);

  const poliDokter = new Map<number, string[]>();
  for (const s of (sesi ?? []) as unknown as {
    dokter_id: number;
    jd_poli: { nama: string } | null;
  }[]) {
    const nama = s.jd_poli?.nama;
    if (!nama) continue;
    const ada = poliDokter.get(s.dokter_id) ?? [];
    if (!ada.includes(nama)) poliDokter.set(s.dokter_id, [...ada, nama]);
  }

  const perubahan = ((ubah ?? []) as unknown as (Omit<PerubahanRekap, "checklist"> & {
    jd_checklist: PerubahanRekap["checklist"];
  })[]).map((p) => ({ ...p, checklist: p.jd_checklist ?? [] }));

  const rekap = hitungRekap(
    bulan,
    perubahan,
    (dokter ?? []) as DokterRekap[],
    poliDokter,
  );

  // Bulan yang masih berjalan tidak diarsipkan. Memotret jadwal
  // yang masih bisa berubah akan mengunci angka yang belum selesai.
  const { isi, baru, galat } = sudahLewat
    ? await pastikanArsip(supabase, bulan, selesai)
    : { isi: null, baru: false, galat: null };

  return { rekap, arsip: isi, arsipBaru: baru, arsipGagal: galat, sudahLewat };
}

/** Daftar bulan yang punya isi, terbaru dulu, untuk pemilih bulan. */
export async function bulanTersedia(
  supabase: SupabaseClient,
  hariIni: string,
): Promise<string[]> {
  const { data } = await supabase
    .from("jd_perubahan")
    .select("created_at")
    .order("created_at", { ascending: true })
    .limit(1);

  const awal = (data?.[0]?.created_at as string | undefined)?.slice(0, 7)
    ?? hariIni.slice(0, 7);

  const daftar: string[] = [];
  let [t, b] = awal.split("-").map(Number);
  const [tAkhir, bAkhir] = hariIni.slice(0, 7).split("-").map(Number);
  while (t < tAkhir || (t === tAkhir && b <= bAkhir)) {
    daftar.push(`${t}-${String(b).padStart(2, "0")}`);
    b++;
    if (b > 12) { b = 1; t++; }
  }
  return daftar.reverse();
}
