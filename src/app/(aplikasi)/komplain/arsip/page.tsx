import Link from "next/link";
import Ikon from "@/components/ikon";
import { wajibAkses } from "@/lib/akses";
import { createClient } from "@/lib/supabase/server";

/**
 * Arsip komplain tahun-tahun lampau.
 *
 * Datanya datang dari rekapan Excel yang dipakai unit sebelum modul
 * Komplain ada, dan bentuknya memang berbeda dari komplain yang
 * dicatat petugas hari ini: tidak ada nama pelapor, tidak ada nomor
 * HP, tidak ada tanggal -- cuma bulannya.
 *
 * Itu sebabnya ia tidak dicampur ke daftar komplain utama. Kalau
 * dicampur, 51 baris berisi identitas karangan akan berbaur dengan
 * komplain sungguhan, dan tidak akan ada lagi yang bisa membedakan
 * mana yang benar-benar tercatat lengkap. Halaman ini jujur: yang
 * tidak diketahui ditampilkan sebagai tidak diketahui.
 *
 * Hanya bisa dibaca. Arsip tidak diubah dari layar -- kalau berkas
 * sumbernya diperbaiki, migrasinya dijalankan ulang.
 */

export const metadata = { title: "Arsip Komplain" };

const NAMA_BULAN = [
  "", "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

type Baris = {
  urutan: number;
  bulan: number;
  kategori: string;
  unit: string | null;
  ruangan: string | null;
  kelas: string | null;
  sumber: string | null;
  uraian: string;
  catatan: string | null;
};

/** Menghitung berapa kali tiap nilai muncul, terbanyak di atas. */
function hitung(baris: Baris[], ambil: (b: Baris) => string | null) {
  const peta = new Map<string, number>();
  for (const b of baris) {
    const nilai = ambil(b);
    if (!nilai) continue;
    peta.set(nilai, (peta.get(nilai) ?? 0) + 1);
  }
  return [...peta.entries()].sort((a, b) => b[1] - a[1]);
}

function Angka({ label, nilai, keterangan }: {
  label: string;
  nilai: string | number;
  keterangan?: string;
}) {
  return (
    <div className="rounded-kartu border border-garis bg-permukaan p-4 shadow-lembut">
      <p className="text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-tinta-3">
        {label}
      </p>
      <p className="mt-2.5 text-[1.75rem] font-semibold leading-none tracking-tight tabular-nums text-navy-tua">
        {nilai}
      </p>
      {keterangan && <p className="mt-1.5 text-xs text-tinta-3">{keterangan}</p>}
    </div>
  );
}

/** Satu baris batang untuk tabel peringkat. */
function Batang({ nama, jumlah, dari }: { nama: string; jumlah: number; dari: number }) {
  const persen = Math.round((jumlah / dari) * 100);
  return (
    <li className="flex items-center gap-3 py-2">
      <span className="min-w-0 flex-1 truncate text-sm" title={nama}>
        {nama}
      </span>
      {/* Batangnya cuma pembantu mata supaya urutan besar-kecil
          terbaca sekilas. Angkanya tetap ditulis -- batang sendirian
          tidak bisa dibaca orang yang memakai pembaca layar. */}
      <span aria-hidden className="h-1.5 w-28 overflow-hidden rounded-full bg-permukaan-2">
        <span
          className="block h-full rounded-full bg-navy"
          style={{ width: `${Math.max(persen, 3)}%` }}
        />
      </span>
      <span className="w-14 text-right text-sm tabular-nums text-tinta-2">
        {jumlah}
        <span className="ml-1 text-xs text-tinta-3">{persen}%</span>
      </span>
    </li>
  );
}

export default async function ArsipKomplain() {
  await wajibAkses("komplain");

  const supabase = await createClient();
  const { data } = await supabase
    .from("komplain_arsip")
    .select("urutan, bulan, kategori, unit, ruangan, kelas, sumber, uraian, catatan")
    .eq("tahun", 2026)
    .order("bulan")
    .order("urutan");

  const baris = (data ?? []) as Baris[];
  const total = baris.length;

  const perKategori = hitung(baris, (b) => b.kategori);
  const perUnit = hitung(baris, (b) => b.unit);
  const perSumber = hitung(baris, (b) => b.sumber);

  const perBulan = Array.from({ length: 12 }, (_, i) =>
    baris.filter((b) => b.bulan === i + 1).length,
  );
  const bulanTerisi = perBulan.filter((n) => n > 0).length;
  const puncak = Math.max(...perBulan, 1);

  return (
    <div className="flex flex-col gap-9">
      <header className="flex flex-wrap items-end justify-between gap-5 border-b border-garis pb-7">
        <div>
          <p className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-tinta-3">
            Arsip · 2026
          </p>
          <h1 className="mt-2 text-[1.75rem] font-semibold leading-tight tracking-tight text-navy-tua">
            Arsip Komplain 2026
          </h1>
          <p className="mt-1 text-tinta-2">
            Rekapan sebelum modul Komplain dipakai. Hanya bisa dibaca.
          </p>
        </div>
        <Link
          prefetch={false}
          href="/komplain"
          className="flex items-center gap-2 rounded-lg border border-garis px-4 py-2.5 text-sm font-medium text-tinta-2 hover:bg-permukaan-2"
        >
          <Ikon nama="komplain" ukuran={16} />
          Daftar komplain
        </Link>
      </header>

      {total === 0 ? (
        <p className="rounded-kartu border border-garis bg-permukaan px-5 py-10 text-center text-tinta-3 shadow-lembut">
          Arsip belum terisi. Migrasi 63 belum dijalankan di Supabase.
        </p>
      ) : (
        <>
          {/* Asal-usul data ditulis di halamannya sendiri, bukan cuma
              di komentar kode. Yang membaca angka ini setahun lagi
              berhak tahu bahwa kategorinya disimpulkan, bukan diisi
              petugas saat kejadian. */}
          <section className="rounded-kartu border border-garis bg-permukaan-2 p-5">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-navy">
              <Ikon nama="peringatan" ukuran={14} />
              Asal data ini
            </h2>
            <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-5 text-sm text-tinta-2">
              <li>
                Disalin dari rekapan Excel unit, bukan dicatat lewat formulir
                komplain. Karena itu tidak ada nama pelapor, nomor HP, maupun
                tanggal kejadian — yang tercatat hanya bulannya.
              </li>
              <li>
                Kategori, unit terkait, ruangan dan kelas rawat{" "}
                <strong>disimpulkan dari isi uraian</strong>, bukan diisi
                petugas saat kejadian.
              </li>
              <li>
                Agustus tidak punya satu pun baris. Belum dipastikan apakah
                memang nihil komplain atau datanya belum masuk.
              </li>
              <li>
                Uraian ditulis apa adanya seperti pada berkas asal, termasuk
                salah ketiknya.
              </li>
            </ul>
          </section>

          <section className="berurutan grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Angka label="Komplain" nilai={total} keterangan="sepanjang 2026" />
            <Angka
              label="Bulan terisi"
              nilai={bulanTerisi}
              keterangan="Agustus kosong"
            />
            <Angka
              label="Rata-rata"
              nilai={(total / bulanTerisi).toFixed(1)}
              keterangan="per bulan yang ada datanya"
            />
            <Angka
              label="Tiga teratas"
              nilai={`${Math.round(
                (perKategori.slice(0, 3).reduce((j, [, n]) => j + n, 0) / total) * 100,
              )}%`}
              keterangan="ditanggung 3 kategori"
            />
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-tinta-3">
              <Ikon nama="rekap" ukuran={14} />
              Sebaran per bulan
            </h2>
            <div className="rounded-kartu border border-garis bg-permukaan p-5 shadow-lembut">
              <div className="flex items-end justify-between gap-1.5">
                {perBulan.map((n, i) => (
                  <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
                    <span className="text-xs tabular-nums text-tinta-3">
                      {n > 0 ? n : ""}
                    </span>
                    <span
                      aria-hidden
                      className="w-full rounded-t bg-navy-muda"
                      style={{ height: `${Math.max((n / puncak) * 90, 2)}px` }}
                    >
                      <span
                        className="block h-full w-full rounded-t bg-navy"
                        style={{ opacity: n > 0 ? 1 : 0 }}
                      />
                    </span>
                    <span className="text-[0.6rem] uppercase tracking-wide text-tinta-3">
                      {NAMA_BULAN[i + 1].slice(0, 3)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="flex flex-col gap-3">
              <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-tinta-3">
                <Ikon nama="komplain" ukuran={14} />
                Kategori masalah
              </h2>
              <ul className="divide-y divide-garis rounded-kartu border border-garis bg-permukaan px-5 py-2 shadow-lembut">
                {perKategori.map(([nama, n]) => (
                  <Batang key={nama} nama={nama} jumlah={n} dari={total} />
                ))}
              </ul>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-tinta-3">
                <Ikon nama="pengguna" ukuran={14} />
                Unit terkait
              </h2>
              <ul className="divide-y divide-garis rounded-kartu border border-garis bg-permukaan px-5 py-2 shadow-lembut">
                {perUnit.map(([nama, n]) => (
                  <Batang key={nama} nama={nama} jumlah={n} dari={total} />
                ))}
              </ul>
            </section>
          </div>

          <section className="flex flex-col gap-3">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-tinta-3">
              <Ikon nama="obrolan" ukuran={14} />
              Lewat kanal mana komplain sampai
            </h2>
            <ul className="divide-y divide-garis rounded-kartu border border-garis bg-permukaan px-5 py-2 shadow-lembut">
              {perSumber.map(([nama, n]) => (
                <Batang key={nama} nama={nama} jumlah={n} dari={total} />
              ))}
            </ul>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-tinta-3">
              <Ikon nama="rekap" ukuran={14} />
              Daftar lengkap
              <span className="rounded-full bg-permukaan-2 px-2 py-0.5 font-normal normal-case tracking-normal tabular-nums text-tinta-3">
                {total}
              </span>
            </h2>

            <div className="overflow-hidden rounded-kartu border border-garis bg-permukaan shadow-lembut">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-garis-tegas bg-permukaan-2 text-left">
                      <th className="px-4 py-2.5 text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-tinta-3">
                        Bulan
                      </th>
                      <th className="px-4 py-2.5 text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-tinta-3">
                        Kategori
                      </th>
                      <th className="px-4 py-2.5 text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-tinta-3">
                        Unit
                      </th>
                      <th className="px-4 py-2.5 text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-tinta-3">
                        Uraian
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {baris.map((b) => (
                      <tr
                        key={b.urutan}
                        className="border-b border-garis last:border-0 align-top"
                      >
                        <td className="px-4 py-3 whitespace-nowrap text-tinta-3">
                          {NAMA_BULAN[b.bulan]}
                        </td>
                        <td className="px-4 py-3">{b.kategori}</td>
                        <td className="px-4 py-3 text-tinta-2">{b.unit ?? "—"}</td>
                        <td className="px-4 py-3 text-tinta-2">
                          {b.uraian}
                          {(b.ruangan || b.kelas) && (
                            <span className="mt-1 block text-xs text-tinta-3">
                              {[b.ruangan, b.kelas].filter(Boolean).join(" · ")}
                            </span>
                          )}
                          {b.catatan && (
                            <span className="mt-1 block text-xs italic text-tinta-3">
                              {b.catatan}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
