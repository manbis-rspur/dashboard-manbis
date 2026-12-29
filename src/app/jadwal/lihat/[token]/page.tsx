import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hariIni } from "@/lib/tugas";
import { geserTanggal, jam, sebutTanggal, tanggalMasukAkal } from "@/lib/jadwal";

/**
 * Jadwal dokter per tanggal, untuk perawat poli, tanpa login.
 *
 * Dibuka lewat tautan rahasia dan sengaja tidak memakai kerangka
 * dashboard: yang membukanya berdiri di depan pasien sambil
 * memegang HP, dan satu-satunya pertanyaannya adalah "hari ini
 * dokter siapa yang ada".
 *
 * Datanya diambil dari jd_jadwal_publik, bukan jd_jadwal_pada.
 * Fungsi publik itu hanya mengembalikan kolom aman -- tanpa nama
 * perawat pengabar, tanpa catatan internal, tanpa id apa pun. Jadi
 * seandainya tautannya tersebar ke luar rumah sakit, yang bocor
 * hanyalah jadwal praktik yang memang ditempel di lobi.
 */

export const metadata: Metadata = {
  title: "Jadwal Dokter",
  robots: { index: false, follow: false, nocache: true },
};

type Sesi = {
  poli: string;
  poli_urutan: number;
  dokter: string;
  jam_mulai: string;
  jam_selesai: string;
  jenis: string;
  operasi: boolean;
  status_sesi: string;
  pengganti: string | null;
};

export default async function JadwalPublik({
  params,
  searchParams,
}: PageProps<"/jadwal/lihat/[token]">) {
  const { token } = await params;
  const sp = await searchParams;

  const supabase = await createClient();

  // Dicocokkan di database, bukan di sini. Tokennya sendiri tidak
  // pernah dikirim ke peladen halaman ini, apalagi ke peramban.
  const { data: sah } = await supabase.rpc("jd_token_cocok", { p_token: token });
  if (!sah) notFound();

  const diminta = typeof sp.tgl === "string" ? sp.tgl : "";
  const tgl = tanggalMasukAkal(diminta) ? diminta : hariIni();

  const { data } = await supabase.rpc("jd_jadwal_publik", { p_tgl: tgl });
  const sesi = (data ?? []) as Sesi[];

  const perPoli = new Map<string, Sesi[]>();
  for (const s of sesi) {
    perPoli.set(s.poli, [...(perPoli.get(s.poli) ?? []), s]);
  }

  const tautan = (t: string) => `/jadwal/lihat/${token}?tgl=${t}`;
  const kini = hariIni();

  return (
    <main className="mx-auto min-h-dvh max-w-xl bg-kertas px-4 py-5">
      <header className="mb-4">
        <h1 className="text-xl font-semibold tracking-tight">Jadwal Dokter</h1>
        <p className="text-sm text-tinta-3">RS Pertamedika Ummi Rosnati</p>
      </header>

      <nav className="mb-4 flex items-center gap-2">
        <Link
          href={tautan(geserTanggal(tgl, -1))}
          aria-label="Sehari sebelumnya"
          className="rounded-lg border border-garis bg-permukaan px-3 py-2 text-sm hover:bg-permukaan-2"
        >
          ◀
        </Link>
        <div className="flex-1 rounded-lg border border-garis bg-permukaan px-3 py-2 text-center">
          <span className="block text-sm font-medium">{sebutTanggal(tgl)}</span>
          {tgl !== kini && (
            <Link
              href={tautan(kini)}
              className="text-xs text-hijau underline underline-offset-4"
            >
              kembali ke hari ini
            </Link>
          )}
        </div>
        <Link
          href={tautan(geserTanggal(tgl, 1))}
          aria-label="Sehari berikutnya"
          className="rounded-lg border border-garis bg-permukaan px-3 py-2 text-sm hover:bg-permukaan-2"
        >
          ▶
        </Link>
      </nav>

      {perPoli.size === 0 ? (
        <p className="rounded-xl border border-garis bg-permukaan px-4 py-8 text-center text-tinta-3">
          Tidak ada jadwal praktik pada tanggal ini.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {[...perPoli.entries()]
            .sort((a, b) => a[1][0].poli_urutan - b[1][0].poli_urutan)
            .map(([poli, daftar]) => (
              <section
                key={poli}
                className="overflow-hidden rounded-xl border border-garis bg-permukaan"
              >
                <h2 className="border-b border-garis bg-permukaan-2 px-4 py-2 text-sm font-semibold">
                  {poli}
                </h2>
                <ul>
                  {daftar.map((s, i) => {
                    const tutup = s.status_sesi === "tutup";
                    return (
                      <li
                        key={`${s.dokter}-${s.jam_mulai}-${i}`}
                        className={`flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-2.5 ${
                          i > 0 ? "border-t border-garis" : ""
                        }`}
                      >
                        <span
                          className={`font-medium ${tutup ? "text-tinta-3 line-through" : ""}`}
                        >
                          {s.dokter}
                        </span>
                        <span className="tabular-nums text-sm text-tinta-2">
                          {jam(s.jam_mulai)}–{jam(s.jam_selesai)}
                        </span>
                        {tutup && (
                          <span className="rounded bg-merah/10 px-2 py-0.5 text-xs font-medium text-merah">
                            Tidak praktik
                          </span>
                        )}
                        {s.pengganti && (
                          <span className="rounded bg-biru-muda px-2 py-0.5 text-xs font-medium text-biru">
                            Diganti {s.pengganti}
                          </span>
                        )}
                        {s.jenis === "eksekutif" && (
                          <span className="rounded bg-permukaan-2 px-2 py-0.5 text-xs text-tinta-3">
                            Eksekutif
                          </span>
                        )}
                        {s.operasi && (
                          <span className="rounded bg-permukaan-2 px-2 py-0.5 text-xs text-tinta-3">
                            OK
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
        </div>
      )}

      <p className="mt-5 text-center text-xs text-tinta-3">
        Jadwal dapat berubah sewaktu-waktu. Kabarkan perubahan ke grup
        koordinasi agar tercatat di sini.
      </p>
    </main>
  );
}
