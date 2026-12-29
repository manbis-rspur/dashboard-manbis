import Link from "next/link";
import { wajibAkses } from "@/lib/akses";
import { createClient } from "@/lib/supabase/server";
import { hariIni } from "@/lib/tugas";
import {
  FormPerubahan,
  type DokterRingkas,
  type SesiRingkas,
} from "./form-perubahan";

type SesiMentah = {
  id: number;
  dokter_id: number;
  hari: number;
  jam_mulai: string;
  jam_selesai: string;
  berlaku_sampai: string | null;
  jd_poli: { nama: string } | null;
};

export default async function HalamanCatatPerubahan() {
  await wajibAkses("jadwal_ubah");

  const kini = hariIni();
  const supabase = await createClient();

  const [{ data: dokter }, { data: sesi }, { data: poli }] = await Promise.all([
    supabase
      .from("jd_dokter")
      .select("id, nama, aktif, tanggal_nonaktif")
      .eq("aktif", true)
      .order("nama"),
    supabase
      .from("jd_sesi")
      .select("id, dokter_id, hari, jam_mulai, jam_selesai, berlaku_sampai, jd_poli(nama)")
      .order("hari")
      .order("jam_mulai"),
    supabase.from("jd_poli").select("id, nama").eq("aktif", true).order("urutan"),
  ]);

  // Dokter yang hari terakhir praktiknya sudah lewat tidak
  // ditawarkan: mencatat perubahan untuk orang yang sudah tidak
  // praktik hanya menambah kebingungan di daftar nanti.
  const daftarDokter: DokterRingkas[] = (dokter ?? [])
    .filter((d) => !d.tanggal_nonaktif || d.tanggal_nonaktif >= kini)
    .map((d) => ({ id: d.id, nama: d.nama }));

  const semuaSesi: SesiRingkas[] = ((sesi ?? []) as unknown as SesiMentah[])
    .filter((s) => !s.berlaku_sampai || s.berlaku_sampai >= kini)
    .map((s) => ({
      id: s.id,
      dokter_id: s.dokter_id,
      hari: s.hari,
      jam_mulai: s.jam_mulai,
      jam_selesai: s.jam_selesai,
      berlaku_sampai: s.berlaku_sampai,
      poli: s.jd_poli?.nama ?? "—",
    }));

  return (
    <div className="max-w-2xl">
      <Link href="/jadwal" className="text-sm text-tinta-3 hover:text-tinta">
        ← Jadwal Dokter
      </Link>

      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        Catat Perubahan
      </h1>
      <p className="mt-1 mb-6 text-tinta-2">
        Setelah disimpan, teks konfirmasinya langsung tersedia untuk disalin
        atau dikirim ke grup WhatsApp.
      </p>

      <FormPerubahan
        daftarDokter={daftarDokter}
        semuaSesi={semuaSesi}
        daftarPoli={(poli ?? []) as { id: number; nama: string }[]}
        hariIni={kini}
      />
    </div>
  );
}
