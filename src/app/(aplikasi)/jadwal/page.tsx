import Link from "next/link";
import { bolehAkses, wajibAkses } from "@/lib/akses";
import { TautanPublik } from "./tautan-publik";
import { createClient } from "@/lib/supabase/server";
import { hariIni } from "@/lib/tugas";
import {
  type BarisJadwal,
  jam,
  perPoli,
  sebutTanggal,
  tanggalMasukAkal,
} from "@/lib/jadwal";
import { KendaliJadwal } from "./kendali";
import { TabModul } from "./tab-modul";
import { JadwalMingguan } from "./mingguan";

/**
 * Halaman utama modul Jadwal Dokter.
 *
 * Dua tab: jadwal nyata per tanggal, dan jadwal tetap mingguan.
 * Keduanya memakai saringan poli dan pencarian nama yang sama,
 * karena orang yang sedang mencari satu dokter biasanya ingin
 * melihatnya dari dua sisi itu bergantian.
 *
 * Perhitungan jadwal per tanggal seluruhnya di database, lewat
 * jd_jadwal_pada. Halaman ini tidak pernah menyimpulkan sendiri
 * siapa yang tutup -- kalau aturannya berubah, yang perlu diperbaiki
 * cuma satu tempat, dan halaman publik untuk perawat poli ikut benar
 * dengan sendirinya.
 */

function Penanda({ warna, anak }: { warna: string; anak: string }) {
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide ${warna}`}
    >
      {anak}
    </span>
  );
}

export default async function HalamanJadwal({
  searchParams,
}: PageProps<"/jadwal">) {
  await wajibAkses("jadwal");
  const bolehUbah = await bolehAkses("jadwal_ubah");
  const { data: tokenPublik } = bolehUbah
    ? await (await createClient()).rpc("jd_token_baca")
    : { data: null };

  const q = await searchParams;
  const kini = hariIni();

  // Tanggal dari alamat halaman diperiksa dulu. Alamat bisa
  // disunting siapa saja, dan "?tgl=kemarin" tidak pantas berakhir
  // sebagai halaman galat.
  const mentah = typeof q.tgl === "string" ? q.tgl : undefined;
  const tgl = tanggalMasukAkal(mentah) ? mentah : kini;
  const poli = typeof q.poli === "string" ? q.poli : "";
  const cari = typeof q.cari === "string" ? q.cari.trim() : "";
  const mingguan = q.tab === "mingguan";

  const supabase = await createClient();

  const { data: dataPoli } = await supabase
    .from("jd_poli")
    .select("id, nama")
    .eq("aktif", true)
    .order("urutan")
    .order("nama");

  const daftarPoli = (dataPoli ?? []) as { id: number; nama: string }[];

  // Alamat tab menjaga saringan yang sedang dipakai, supaya
  // berpindah tab tidak diam-diam membuang pilihan orang.
  const bawa = new URLSearchParams();
  if (tgl !== kini) bawa.set("tgl", tgl);
  if (poli) bawa.set("poli", poli);
  if (cari) bawa.set("cari", cari);
  const sisa = bawa.toString();
  const hrefHarian = sisa ? `/jadwal?${sisa}` : "/jadwal";
  const hrefMingguan = `/jadwal?${sisa ? sisa + "&" : ""}tab=mingguan`;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Jadwal Dokter
          </h1>
          <p className="mt-1 text-tinta-2">
            {mingguan ? "Jadwal tetap Senin sampai Minggu." : sebutTanggal(tgl)}
          </p>
        </div>
        {bolehUbah && (
          <Link
            href="/jadwal/perubahan/baru"
            className="rounded-lg bg-hijau px-4 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            Catat perubahan
          </Link>
        )}
      </div>

      <TabModul
        aktif={mingguan ? "mingguan" : "harian"}
        hrefHarian={hrefHarian}
        hrefMingguan={hrefMingguan}
      />

      <KendaliJadwal
        tgl={tgl}
        poli={poli}
        cari={cari}
        hariIni={kini}
        daftarPoli={daftarPoli}
      />

      {mingguan ? (
        <JadwalMingguan tgl={tgl} poli={poli} cari={cari} />
      ) : (
        <JadwalHarian tgl={tgl} poli={poli} cari={cari} />
      )}

      {typeof tokenPublik === "string" && tokenPublik && (
        <TautanPublik token={tokenPublik} />
      )}
    </div>
  );
}

async function JadwalHarian({
  tgl,
  poli,
  cari,
}: {
  tgl: string;
  poli: string;
  cari: string;
}) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("jd_jadwal_pada", { p_tgl: tgl });

  if (error) {
    return (
      <p className="rounded-xl border border-garis bg-permukaan p-4 text-sm text-oker">
        Jadwal tidak bisa dibaca: {error.message}
      </p>
    );
  }

  const cariKecil = cari.toLowerCase();
  const baris = ((data ?? []) as BarisJadwal[]).filter(
    (b) =>
      (!poli || String(b.poli_id) === poli) &&
      (!cariKecil || b.dokter.toLowerCase().includes(cariKecil)),
  );

  const kelompok = perPoli(baris);
  const tutup = baris.filter((b) => b.status_sesi === "tutup").length;

  if (baris.length === 0) {
    return (
      <p className="rounded-xl border border-garis bg-permukaan p-4 text-sm text-tinta-3">
        {poli || cari
          ? "Tidak ada sesi yang cocok dengan saringan ini."
          : "Tidak ada sesi praktik pada hari ini."}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-tinta-3">
        {baris.length} sesi di {kelompok.length} poli
        {tutup > 0 && ` · ${tutup} tutup`}
      </p>

      {kelompok.map((k) => (
        <section key={k.poli} className="flex flex-col gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-tinta-3">
            {k.poli}
          </h2>
          <div className="overflow-hidden rounded-xl border border-garis bg-permukaan shadow-lembut">
            {k.isi.map((b, i) => (
              <div
                key={b.sesi_id}
                className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 ${
                  i > 0 ? "border-t border-garis" : ""
                }`}
              >
                <span className="w-28 shrink-0 text-sm tabular-nums text-tinta-2">
                  {jam(b.jam_mulai)}–{jam(b.jam_selesai)}
                </span>

                <span
                  className={`mr-auto text-sm ${
                    b.status_sesi === "tutup"
                      ? "text-tinta-3 line-through"
                      : "font-medium"
                  }`}
                >
                  {b.dokter}
                </span>

                {b.status_sesi === "tutup" && (
                  <Penanda warna="bg-merah/10 text-merah" anak="Tutup" />
                )}
                {b.status_sesi === "ganti_jam" && (
                  <Penanda warna="bg-oker/10 text-oker" anak="Ganti jam" />
                )}
                {b.status_sesi === "pengganti" && b.pengganti && (
                  <Penanda
                    warna="bg-biru-muda text-biru"
                    anak={`Pengganti: ${b.pengganti}`}
                  />
                )}
                {b.jenis === "eksekutif" && (
                  <Penanda
                    warna="bg-permukaan-2 text-tinta-2"
                    anak="Eksekutif"
                  />
                )}
                {b.operasi && (
                  <Penanda warna="bg-permukaan-2 text-tinta-2" anak="OK" />
                )}
                {b.dokter_baru && (
                  <Penanda warna="bg-hijau-muda text-hijau" anak="Baru" />
                )}

                {b.keterangan && (
                  <span className="w-full text-xs text-tinta-3">
                    {b.keterangan}
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
