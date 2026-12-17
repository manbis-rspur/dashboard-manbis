import Link from "next/link";
import { notFound } from "next/navigation";
import { wajibAkses } from "@/lib/akses";
import { createClient } from "@/lib/supabase/server";
import { sebutTanggal, tanggalPendek } from "@/lib/jadwal";
import {
  ringkasanPerubahan,
  teksKonfirmasi,
  teksPembatalan,
  type Perubahan,
} from "@/lib/teks-perubahan";
import { TombolKirim } from "./kirim";

/**
 * Satu perubahan, berikut teks konfirmasi siap kirim.
 *
 * Teksnya disusun ulang setiap kali halaman dibuka, bukan disimpan
 * saat mencatat. Jadi kalau nanti ada yang mencentang HFIS, baris
 * "HFIS: menunggu" ikut berubah dengan sendirinya -- teks yang
 * disalin selalu menggambarkan keadaan sekarang, bukan keadaan
 * waktu dicatat.
 */

type Baris = {
  id: number;
  dokter_id: number;
  jenis: string;
  aksi: string | null;
  mode_tanggal: string;
  tanggal_mulai: string | null;
  tanggal_selesai: string | null;
  tanggal_list: string[] | null;
  semua_sesi: boolean;
  sesi_ids: number[] | null;
  jam_mulai_baru: string | null;
  jam_selesai_baru: string | null;
  sumber_info: string | null;
  sumber_tanggal: string | null;
  catatan: string | null;
  perlu_video: boolean;
  status: string;
  alasan_batal: string | null;
  created_at: string;
  dokter: { nama: string } | null;
  pengganti: { nama: string } | null;
  pencatat: { nama: string; jabatan: string | null } | null;
};

export default async function HalamanPerubahan({
  params,
}: PageProps<"/jadwal/perubahan/[id]">) {
  await wajibAkses("jadwal");

  const { id } = await params;
  const perubahanId = Number(id);
  if (!perubahanId) notFound();

  const supabase = await createClient();
  const { data } = await supabase
    .from("jd_perubahan")
    .select(
      "id, dokter_id, jenis, aksi, mode_tanggal, tanggal_mulai, tanggal_selesai, tanggal_list, semua_sesi, sesi_ids, jam_mulai_baru, jam_selesai_baru, sumber_info, sumber_tanggal, catatan, perlu_video, status, alasan_batal, created_at, dokter:jd_dokter!jd_perubahan_dokter_id_fkey(nama), pengganti:jd_dokter!jd_perubahan_pengganti_dokter_id_fkey(nama), pencatat:pengguna!jd_perubahan_created_by_fkey(nama, jabatan)",
    )
    .eq("id", perubahanId)
    .maybeSingle();

  if (!data) notFound();
  const p = data as unknown as Baris;

  // Poli diambil dari sesi dokternya. Perubahan sendiri tidak
  // menyimpan poli: seorang dokter bisa praktik di lebih dari satu,
  // dan menyalin namanya ke sini berarti dua tempat yang bisa
  // berbeda saat poli berganti nama.
  const { data: sesi } = await supabase
    .from("jd_sesi")
    .select("poli_id, jd_poli(nama)")
    .eq("dokter_id", p.dokter_id);

  const poli = [
    ...new Set(
      ((sesi ?? []) as unknown as { jd_poli: { nama: string } | null }[])
        .map((s) => s.jd_poli?.nama)
        .filter(Boolean),
    ),
  ] as string[];

  const { data: centang } = await supabase
    .from("jd_checklist")
    .select("target, selesai")
    .eq("perubahan_id", perubahanId);

  const sudah = (t: string) =>
    (centang ?? []).some((c) => c.target === t && c.selesai);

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
    hari_baru: null,
  };

  const dibatalkan = p.status === "dibatalkan";
  const teks = dibatalkan
    ? teksPembatalan({
        perubahan: bentuk,
        dokter: p.dokter?.nama ?? "—",
        poli: poli[0] ?? null,
        alasan: p.alasan_batal,
      })
    : teksKonfirmasi({
        perubahan: bentuk,
        dokter: p.dokter?.nama ?? "—",
        poli: poli[0] ?? null,
        sudahHfis: sudah("hfis"),
        sudahWebsite: sudah("website"),
        oleh: p.pencatat?.nama ?? "—",
        peran: p.pencatat?.jabatan ?? "Manajemen Bisnis",
      });

  return (
    <div className="flex max-w-2xl flex-col gap-5">
      <div>
        <Link href="/jadwal" className="text-sm text-tinta-3 hover:text-tinta">
          ← Jadwal Dokter
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          {dibatalkan ? "Perubahan dibatalkan" : "Perubahan tercatat"}
        </h1>
        <p className="mt-1 text-tinta-2">
          {p.dokter?.nama} · {ringkasanPerubahan(bentuk)}
        </p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-tinta-3">
          Teks untuk grup WhatsApp
        </h2>
        <pre className="overflow-x-auto whitespace-pre-wrap rounded-xl border border-garis bg-permukaan p-4 font-sans text-sm shadow-lembut">
          {teks}
        </pre>
        <TombolKirim teks={teks} />
        <p className="text-xs text-tinta-3">
          Tombol WhatsApp hanya membuka pesan yang sudah jadi — grup tujuannya
          Anda pilih sendiri, dan Anda yang menekan kirim.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-tinta-3">
          Rincian
        </h2>
        <dl className="overflow-hidden rounded-xl border border-garis bg-permukaan text-sm shadow-lembut">
          {[
            ["Jenis", p.jenis === "sementara" ? "Sementara" : p.jenis === "tetap" ? "Tetap" : p.jenis],
            ["Cakupan", p.semua_sesi ? "Semua sesi" : `${p.sesi_ids?.length ?? 0} sesi tertentu`],
            ["Kabar dari", p.sumber_info ?? "—"],
            ["Tanggal kabar", p.sumber_tanggal ? tanggalPendek(p.sumber_tanggal) : "—"],
            ["Perlu video TV", p.perlu_video ? "Ya" : "Tidak"],
            ["Catatan", p.catatan ?? "—"],
            ["Dicatat", `${sebutTanggal(p.created_at.slice(0, 10))} oleh ${p.pencatat?.nama ?? "—"}`],
          ].map(([k, v], i) => (
            <div
              key={k}
              className={`flex flex-wrap gap-x-4 px-4 py-2 ${i > 0 ? "border-t border-garis" : ""}`}
            >
              <dt className="w-36 shrink-0 text-tinta-3">{k}</dt>
              <dd className="text-tinta-2">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div>
        <Link
          href="/jadwal/perubahan/baru"
          className="rounded-lg border border-garis px-4 py-2 text-sm hover:bg-permukaan-2"
        >
          Catat perubahan lain
        </Link>
      </div>
    </div>
  );
}
