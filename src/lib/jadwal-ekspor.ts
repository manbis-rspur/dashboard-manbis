import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { HARI_ISO, jam, ringkasHari, tanggalPendek } from "@/lib/jadwal";
import { bacaHariBaru, kunciHariBaru } from "@/lib/jadwal-hari";
import {
  fasePerubahan,
  ringkasanPerubahan,
  type Perubahan,
} from "@/lib/teks-perubahan";
import type { Lembar } from "@/lib/xlsx";

/**
 * Menyusun isi ekspor jadwal.
 *
 * Dipakai dua pihak: halaman Ekspor yang diunduh orang, dan
 * cadangan mingguan yang berjalan sendiri. Keduanya harus
 * menghasilkan berkas yang sama persis -- cadangan yang isinya
 * berbeda dari yang dilihat orang bukan cadangan, melainkan
 * dokumen kedua yang tidak pernah diperiksa siapa pun.
 */

type SesiMentah = {
  hari: number;
  jam_mulai: string;
  jam_selesai: string;
  jenis: string;
  operasi: boolean;
  berlaku_mulai: string;
  berlaku_sampai: string | null;
  jd_dokter: { nama: string; tercantum_di_website: boolean } | null;
  jd_poli: { nama: string; urutan: number } | null;
};

type PerubahanMentah = {
  jenis: string;
  dokter_id: number;
  aksi: string | null;
  mode_tanggal: string;
  tanggal_mulai: string | null;
  tanggal_selesai: string | null;
  tanggal_list: string[] | null;
  jam_mulai_baru: string | null;
  jam_selesai_baru: string | null;
  sumber_info: string | null;
  sumber_tanggal: string | null;
  perlu_video: boolean;
  created_at: string;
  dokter: { nama: string } | null;
  pengganti: { nama: string } | null;
  jd_checklist: { target: string; selesai: boolean }[];
};

export type Baris = {
  poli: string;
  urutan: number;
  dokter: string;
  hari: number;
  mulai: string;
  selesai: string;
  jenis: string;
  operasi: boolean;
  web: boolean;
};

export async function sesiBerlaku(
  supabase: SupabaseClient,
  kini: string,
): Promise<Baris[]> {
  const { data } = await supabase
    .from("jd_sesi")
    .select(
      "hari, jam_mulai, jam_selesai, jenis, operasi, berlaku_mulai, berlaku_sampai, jd_dokter(nama, tercantum_di_website), jd_poli(nama, urutan)",
    )
    .order("hari")
    .order("jam_mulai");

  return ((data ?? []) as unknown as SesiMentah[])
    .filter(
      (s) =>
        s.berlaku_mulai <= kini &&
        (!s.berlaku_sampai || s.berlaku_sampai >= kini),
    )
    .map((s) => ({
      poli: s.jd_poli?.nama ?? "—",
      urutan: s.jd_poli?.urutan ?? 999,
      dokter: s.jd_dokter?.nama ?? "—",
      hari: s.hari,
      mulai: s.jam_mulai,
      selesai: s.jam_selesai,
      jenis: s.jenis,
      operasi: s.operasi,
      web: s.jd_dokter?.tercantum_di_website ?? false,
    }))
    .sort(
      (a, b) =>
        a.urutan - b.urutan ||
        a.poli.localeCompare(b.poli) ||
        a.hari - b.hari ||
        a.mulai.localeCompare(b.mulai),
    );
}

/** Dua lembar: jadwal tetap yang berlaku, dan perubahan yang aktif. */
export async function lembarJadwal(
  supabase: SupabaseClient,
  kini: string,
): Promise<Lembar[]> {
  const sesi = await sesiBerlaku(supabase, kini);

  const { data: ubah } = await supabase
    .from("jd_perubahan")
    .select(
      "jenis, dokter_id, aksi, mode_tanggal, tanggal_mulai, tanggal_selesai, tanggal_list, jam_mulai_baru, jam_selesai_baru, sumber_info, sumber_tanggal, perlu_video, created_at, dokter:jd_dokter!jd_perubahan_dokter_id_fkey(nama), pengganti:jd_dokter!jd_perubahan_pengganti_dokter_id_fkey(nama), jd_checklist(target, selesai)",
    )
    .eq("status", "aktif")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });

  const daftarUbah = (ubah ?? []) as unknown as PerubahanMentah[];

  // Hari praktik baru dibaca sekali untuk seluruh lembar.
  const petaHari = await bacaHariBaru(supabase, daftarUbah);

  const perubahan = daftarUbah
    .map((p) => {
      const bentuk: Perubahan = {
        jenis: p.jenis as Perubahan["jenis"],
        aksi: p.aksi as Perubahan["aksi"],
        mode_tanggal: p.mode_tanggal as Perubahan["mode_tanggal"],
        tanggal_mulai: p.tanggal_mulai,
        tanggal_selesai: p.tanggal_selesai,
        tanggal_list: p.tanggal_list,
        jam_mulai_baru: p.jam_mulai_baru,
        jam_selesai_baru: p.jam_selesai_baru,
        pengganti_nama: p.pengganti?.nama ?? null,
        hari_baru: petaHari.get(kunciHariBaru(p)) ?? null,
      };
      const centang = (t: string) =>
        p.jd_checklist.find((c) => c.target === t)?.selesai ? "sudah" : "belum";
      return { p, bentuk, fase: fasePerubahan(bentuk, kini), centang };
    })
    // Yang sudah lewat tidak diikutkan. Ekspor ini dipakai menyusun
    // jadwal yang akan datang, bukan menelusuri yang sudah terjadi --
    // untuk itu ada Riwayat.
    .filter((x) => x.fase !== "selesai");

  const LABEL_FASE: Record<string, string> = {
    akan: "Akan datang",
    berlaku: "Sedang berlaku",
  };

  return [
    {
      nama: "Jadwal Mingguan",
      baris: [
        ["Poli", "Dokter", "Hari", "Mulai", "Selesai", "Jenis", "Operasi", "Di website"],
        ...sesi.map((s) => [
          s.poli,
          s.dokter,
          HARI_ISO[s.hari - 1],
          jam(s.mulai),
          jam(s.selesai),
          s.jenis === "eksekutif" ? "Eksekutif" : "Reguler",
          s.operasi ? "Ya" : "",
          s.web ? "Ya" : "",
        ]),
      ],
    },
    {
      nama: "Perubahan Aktif",
      baris: [
        ["Dokter", "Jenis", "Perubahan", "Keadaan", "Kabar dari", "Tanggal kabar", "HFIS", "Website", "Video"],
        ...perubahan.map(({ p, bentuk, fase, centang }) => [
          p.dokter?.nama ?? "—",
          p.jenis,
          ringkasanPerubahan(bentuk),
          LABEL_FASE[fase] ?? fase,
          p.sumber_info ?? "",
          p.sumber_tanggal ? tanggalPendek(p.sumber_tanggal) : "",
          centang("hfis"),
          centang("website"),
          p.perlu_video ? centang("video") : "tidak perlu",
        ]),
      ],
    },
  ];
}

/**
 * Jadwal tetap dalam bentuk teks, satu blok per poli.
 *
 * Disalin apa adanya ke templat video TV lobi. Sengaja teks polos
 * tanpa tabel: yang menyusun videonya menempelkannya ke perangkat
 * lunak penyunting video, dan tabel apa pun akan hancur di situ.
 */
export async function teksVideo(
  supabase: SupabaseClient,
  kini: string,
): Promise<string> {
  const sesi = await sesiBerlaku(supabase, kini);

  const perPoli = new Map<string, Baris[]>();
  for (const s of sesi) perPoli.set(s.poli, [...(perPoli.get(s.poli) ?? []), s]);

  const blok: string[] = [];
  for (const [poli, daftar] of perPoli) {
    // Satu dokter bisa praktik beberapa hari di poli yang sama;
    // di video, namanya ditulis sekali dengan hari-harinya di
    // bawahnya. Mengulang nama tiap baris membuat satu layar
    // video hanya memuat tiga dokter.
    const perDokter = new Map<string, Baris[]>();
    for (const s of daftar)
      perDokter.set(s.dokter, [...(perDokter.get(s.dokter) ?? []), s]);

    const isi = [...perDokter.entries()].map(([dokter, baris]) => {
      // Hari-hari yang jamnya sama dirapatkan jadi satu baris.
      // Tanpa ini, dokter yang praktik tiap hari menghasilkan satu
      // baris berisi sepuluh pasang hari-jam -- di layar TV lobi
      // baris seperti itu tidak terbaca sama sekali.
      const perJam = new Map<string, number[]>();
      for (const b of baris) {
        const kunci = `${jam(b.mulai)}-${jam(b.selesai)}`;
        perJam.set(kunci, [...(perJam.get(kunci) ?? []), b.hari]);
      }
      const jadwal = [...perJam.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([waktu, hari]) => `  ${ringkasHari(hari)} ${waktu}`)
        .join("\n");
      return `${dokter}\n${jadwal}`;
    });

    blok.push(`${poli.toUpperCase()}\n${isi.join("\n")}`);
  }

  return [
    `JADWAL DOKTER — RS PERTAMEDIKA UMMI ROSNATI`,
    `Berlaku ${tanggalPendek(kini)}`,
    "",
    blok.join("\n\n"),
  ].join("\n");
}

/** Nama berkas yang menyebut tanggalnya, supaya tidak saling menimpa. */
export function namaBerkas(kini: string): string {
  return `jadwal-dokter-${kini}.xlsx`;
}
