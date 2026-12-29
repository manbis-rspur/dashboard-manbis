import Link from "next/link";
import { bolehAkses, wajibAkses } from "@/lib/akses";
import { createClient } from "@/lib/supabase/server";
import { hariIni } from "@/lib/tugas";
import { HARI_ISO, jam } from "@/lib/jadwal";
import { TabModul } from "../tab-modul";

/**
 * Daftar dokter beserta jadwal tetapnya.
 *
 * Dokter yang sudah resign tidak hilang, hanya pindah ke tab
 * sebelah. Rumah sakit perlu bisa menjawab "dulu siapa yang praktik
 * Selasa sore" setahun kemudian, dan jawaban itu lenyap kalau
 * barisnya dihapus.
 */

type Sesi = {
  id: number;
  hari: number;
  jam_mulai: string;
  jam_selesai: string;
  jenis: string;
  operasi: boolean;
  berlaku_sampai: string | null;
  jd_poli: { nama: string } | null;
};

type Dokter = {
  id: number;
  nama: string;
  aktif: boolean;
  tercantum_di_website: boolean;
  tanggal_mulai_praktik: string | null;
  tanggal_nonaktif: string | null;
  jd_sesi: Sesi[];
};

/** Dokter dihitung baru selama 30 hari sejak tanggal mulai praktik. */
function masihBaru(mulai: string | null, kini: string): boolean {
  if (!mulai || mulai > kini) return false;
  const a = Date.parse(mulai + "T00:00:00Z");
  const b = Date.parse(kini + "T00:00:00Z");
  return (b - a) / 86_400_000 <= 30;
}

export default async function HalamanDataDokter({
  searchParams,
}: PageProps<"/jadwal/dokter">) {
  await wajibAkses("jadwal");
  const bolehUbah = await bolehAkses("jadwal_ubah");

  const q = await searchParams;
  const cari = typeof q.cari === "string" ? q.cari.trim() : "";
  const lihatNonaktif = q.tab === "nonaktif";
  const kini = hariIni();

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("jd_dokter")
    .select(
      "id, nama, aktif, tercantum_di_website, tanggal_mulai_praktik, tanggal_nonaktif, jd_sesi(id, hari, jam_mulai, jam_selesai, jenis, operasi, berlaku_sampai, jd_poli(nama))",
    )
    .order("nama");

  const semua = (data ?? []) as unknown as Dokter[];

  // "Nonaktif" berarti tidak praktik lagi hari ini: entah
  // dinonaktifkan tangan, entah hari terakhir praktiknya sudah
  // lewat. Yang sudah ditandai resign tapi tanggalnya belum tiba
  // tetap di daftar aktif -- karena memang masih praktik.
  const sudahLewat = (d: Dokter) =>
    !d.aktif || (d.tanggal_nonaktif !== null && d.tanggal_nonaktif < kini);

  const cariKecil = cari.toLowerCase();
  const daftar = semua
    .filter((d) => sudahLewat(d) === lihatNonaktif)
    .filter((d) => !cariKecil || d.nama.toLowerCase().includes(cariKecil));

  const jumlahAktif = semua.filter((d) => !sudahLewat(d)).length;
  const jumlahNonaktif = semua.length - jumlahAktif;

  const tautanTab = (nonaktif: boolean) => {
    const p = new URLSearchParams();
    if (nonaktif) p.set("tab", "nonaktif");
    if (cari) p.set("cari", cari);
    const s = p.toString();
    return s ? `/jadwal/dokter?${s}` : "/jadwal/dokter";
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Data Dokter</h1>
          <p className="mt-1 text-tinta-2">
            Daftar dokter beserta jadwal tetapnya.
          </p>
        </div>
        {bolehUbah && (
          <Link
            href="/jadwal/dokter/baru"
            className="rounded-lg bg-hijau px-4 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            Tambah dokter
          </Link>
        )}
      </div>

      <TabModul aktif="dokter" />

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={tautanTab(false)}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
            !lihatNonaktif
              ? "bg-hijau-muda text-hijau"
              : "text-tinta-3 hover:bg-permukaan-2"
          }`}
        >
          Aktif ({jumlahAktif})
        </Link>
        <Link
          href={tautanTab(true)}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
            lihatNonaktif
              ? "bg-hijau-muda text-hijau"
              : "text-tinta-3 hover:bg-permukaan-2"
          }`}
        >
          Dokter Nonaktif ({jumlahNonaktif})
        </Link>

        <form className="ml-auto flex gap-2">
          {lihatNonaktif && <input type="hidden" name="tab" value="nonaktif" />}
          <input
            type="search"
            name="cari"
            defaultValue={cari}
            placeholder="Cari nama dokter"
            aria-label="Cari nama dokter"
            className="rounded border border-garis bg-permukaan px-3 py-2 text-sm outline-none focus:border-hijau focus:ring-2 focus:ring-hijau-muda"
          />
          <button
            type="submit"
            className="rounded border border-garis bg-permukaan px-3 py-2 text-sm hover:bg-permukaan-2"
          >
            Cari
          </button>
        </form>
      </div>

      {error && (
        <p className="rounded-xl border border-garis bg-permukaan p-4 text-sm text-oker">
          Data dokter tidak bisa dibaca: {error.message}
        </p>
      )}

      {!error && daftar.length === 0 && (
        <p className="rounded-xl border border-garis bg-permukaan p-4 text-sm text-tinta-3">
          {cari
            ? "Tidak ada dokter yang cocok dengan pencarian ini."
            : "Belum ada dokter di daftar ini."}
        </p>
      )}

      <div className="flex flex-col gap-2">
        {daftar.map((d) => {
          const sesi = d.jd_sesi
            .filter((s) => !s.berlaku_sampai || s.berlaku_sampai >= kini)
            .sort((a, b) => a.hari - b.hari || a.jam_mulai.localeCompare(b.jam_mulai));
          const poli = [...new Set(sesi.map((s) => s.jd_poli?.nama).filter(Boolean))];

          return (
            <Link
              key={d.id}
              href={`/jadwal/dokter/${d.id}`}
              className="rounded-xl border border-garis bg-permukaan px-4 py-3 shadow-lembut hover:border-hijau"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{d.nama}</span>

                {masihBaru(d.tanggal_mulai_praktik, kini) && (
                  <span className="rounded bg-hijau-muda px-1.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide text-hijau">
                    Baru
                  </span>
                )}
                {d.tanggal_nonaktif && (
                  <span className="rounded bg-merah/10 px-1.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide text-merah">
                    {d.tanggal_nonaktif >= kini
                      ? `Praktik terakhir ${d.tanggal_nonaktif}`
                      : `Resign ${d.tanggal_nonaktif}`}
                  </span>
                )}
                {!d.aktif && !d.tanggal_nonaktif && (
                  <span className="rounded bg-permukaan-2 px-1.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide text-tinta-2">
                    Nonaktif
                  </span>
                )}
                {d.tercantum_di_website && (
                  <span className="rounded bg-permukaan-2 px-1.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide text-tinta-2">
                    Web
                  </span>
                )}
              </div>

              <p className="mt-0.5 text-sm text-tinta-3">
                {poli.length > 0 ? poli.join(" · ") : "Belum ada poli"}
              </p>

              {sesi.length > 0 && (
                <p className="mt-1 text-sm tabular-nums text-tinta-2">
                  {sesi
                    .map(
                      (s) =>
                        `${HARI_ISO[s.hari - 1]} ${jam(s.jam_mulai)}–${jam(s.jam_selesai)}`,
                    )
                    .join(" · ")}
                </p>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
