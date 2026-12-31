import Link from "next/link";
import Ikon from "@/components/ikon";
import { wajibAkses } from "@/lib/akses";
import { createClient } from "@/lib/supabase/server";

/**
 * Gambaran komplain satu tahun penuh, dari dua sumber sekaligus.
 *
 * 2026 tercatat di dua tempat. Januari sampai Oktober ada di rekapan
 * Excel yang dipakai unit sebelum modul Komplain jalan: tidak ada nama
 * pelapor, tidak ada nomor HP, tidak ada tanggal -- cuma bulannya.
 * September sampai Desember ada di tabel komplain, tercatat lengkap
 * lewat formulir.
 *
 * Halaman ini membaca keduanya dan tidak menyalin apa pun. Register
 * tetap satu-satunya sumber kebenaran untuk komplain yang masih
 * berjalan: begitu statusnya berubah dari Diproses ke Selesai, angka
 * di sini ikut berubah sendiri. Kalau datanya disalin ke tabel arsip,
 * yang didapat cuma potret beku yang lama-lama berselisih dengan
 * aslinya.
 *
 * Dua kejadian tercatat di kedua tempat. Yang dari Excel ditandai
 * duplikat_kode dan tidak ikut dihitung -- bukan dihapus, sebab berkas
 * asalnya memang berisi baris itu. Yang dipakai versi register, karena
 * catatannya lebih lengkap.
 *
 * Kategori kedua sumber TIDAK disatukan. Excel memakai 11 kategori
 * hasil penyimpulan, register memakai daftar pilihan petugas. Menumpuk
 * keduanya jadi satu peringkat cuma melahirkan angka yang kelihatan
 * rapi tapi tidak berarti apa-apa.
 */

export const metadata = { title: "Arsip Komplain" };

const TAHUN = 2026;

const NAMA_BULAN = [
  "", "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/**
 * Tanggal menurut jam Aceh, bukan UTC.
 *
 * waktu_pelaporan disimpan sebagai timestamptz. Kalau bulannya diambil
 * pakai getMonth() biasa, yang dipakai zona waktu peladen -- dan
 * komplain yang masuk lewat tengah malam WIB bisa terlempar ke bulan
 * sebelumnya. Sama persisnya dengan jebakan yang diperbaiki migrasi 62.
 */
const FORMAT_WIB = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function tanggalWIB(iso: string) {
  return FORMAT_WIB.format(new Date(iso)); // "2026-11-06"
}

type Asal = "arsip" | "register";

type Baris = {
  kunci: string;
  asal: Asal;
  bulan: number;
  kategori: string;
  unit: string | null;
  ruangan: string | null;
  kelas: string | null;
  sumber: string | null;
  pelapor: string | null;
  uraian: string;
  catatan: string | null;
  kode: string | null;
  tanggal: string | null;
  status: string | null;
};

/**
 * Memecah kategori register jadi butir-butir yang bisa diperingkat.
 *
 * Petugas boleh mencentang beberapa kategori sekaligus, dan "Lainnya"
 * diikuti penjelasan bebas yang panjangnya bisa satu kalimat penuh.
 * Untuk peringkat, penjelasannya dipangkas -- teks utuhnya tetap
 * terbaca di tabel di bawah.
 */
function pecahKategori(teks: string): string[] {
  return teks
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (s.toLowerCase().startsWith("lainnya") ? "Lainnya" : s));
}

/** Menghitung berapa kali tiap nilai muncul, terbanyak di atas. */
function hitung(nilai: (string | null)[]) {
  const peta = new Map<string, number>();
  for (const n of nilai) {
    if (!n) continue;
    peta.set(n, (peta.get(n) ?? 0) + 1);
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

function Peringkat({ judul, ikon, isi, dari, catatan }: {
  judul: string;
  ikon: "komplain" | "pengguna" | "obrolan";
  isi: [string, number][];
  dari: number;
  catatan?: string;
}) {
  if (isi.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-tinta-3">
        <Ikon nama={ikon} ukuran={14} />
        {judul}
      </h2>
      <ul className="divide-y divide-garis rounded-kartu border border-garis bg-permukaan px-5 py-2 shadow-lembut">
        {isi.map(([nama, n]) => (
          <Batang key={nama} nama={nama} jumlah={n} dari={dari} />
        ))}
      </ul>
      {catatan && <p className="text-xs text-tinta-3">{catatan}</p>}
    </section>
  );
}

function Lencana({ asal }: { asal: Asal }) {
  return asal === "register" ? (
    <span className="rounded-full bg-navy-muda px-2 py-0.5 text-[0.65rem] font-medium text-navy">
      Register
    </span>
  ) : (
    <span className="rounded-full bg-permukaan-2 px-2 py-0.5 text-[0.65rem] font-medium text-tinta-3">
      Rekapan
    </span>
  );
}

export default async function ArsipKomplain() {
  await wajibAkses("komplain");

  const supabase = await createClient();

  // Batas tahunnya dipatok pada jam Aceh, bukan UTC -- supaya komplain
  // yang masuk 1 Januari dini hari tidak jatuh ke tahun sebelumnya.
  const [hasilArsip, hasilRegister] = await Promise.all([
    supabase
      .from("komplain_arsip")
      .select("urutan, bulan, kategori, unit, ruangan, kelas, sumber, uraian, catatan, duplikat_kode")
      .eq("tahun", TAHUN)
      .order("bulan")
      .order("urutan"),
    supabase
      .from("komplain")
      .select("kode, waktu_pelaporan, kategori_masalah, sumber_pelaporan, media_pelaporan, detail_masalah, status")
      .gte("waktu_pelaporan", `${TAHUN}-01-01T00:00:00+07:00`)
      .lt("waktu_pelaporan", `${TAHUN + 1}-01-01T00:00:00+07:00`)
      .order("waktu_pelaporan"),
  ]);

  const mentahArsip = hasilArsip.data ?? [];
  const mentahRegister = hasilRegister.data ?? [];

  // Baris Excel yang kejadiannya sudah tercatat di register tidak ikut
  // dihitung, supaya satu kejadian tidak terhitung dua kali.
  const arsipDipakai = mentahArsip.filter((a) => !a.duplikat_kode);
  const jumlahKembar = mentahArsip.length - arsipDipakai.length;

  const barisArsip: Baris[] = arsipDipakai.map((a) => ({
    kunci: `a-${a.urutan}`,
    asal: "arsip",
    bulan: a.bulan,
    kategori: a.kategori,
    unit: a.unit,
    ruangan: a.ruangan,
    kelas: a.kelas,
    sumber: a.sumber,
    pelapor: null,
    uraian: a.uraian,
    catatan: a.catatan,
    kode: null,
    tanggal: null,
    status: null,
  }));

  const barisRegister: Baris[] = mentahRegister.map((k) => {
    const tgl = tanggalWIB(k.waktu_pelaporan as string);
    return {
      kunci: `r-${k.kode}`,
      asal: "register",
      bulan: Number(tgl.slice(5, 7)),
      kategori: k.kategori_masalah ?? "—",
      // Dikosongkan dengan sengaja. penerima_unit itu unit yang
      // menerima laporan, selalu Manbis -- bukan unit yang dikeluhkan.
      // Menaruhnya di kolom Unit cuma menyesatkan pembacanya.
      unit: null,
      ruangan: null,
      kelas: null,
      // media_pelaporan = lewat apa laporannya sampai.
      // sumber_pelaporan = siapa yang melapor. Dua hal berbeda, dan
      // kalau tertukar, "Keluarga Pasien" muncul di daftar kanal.
      sumber: k.media_pelaporan,
      pelapor: k.sumber_pelaporan,
      uraian: k.detail_masalah ?? "",
      catatan: null,
      kode: k.kode,
      tanggal: tgl,
      status: k.status,
    };
  });

  const baris = [...barisArsip, ...barisRegister].sort(
    (a, b) => a.bulan - b.bulan || a.kunci.localeCompare(b.kunci),
  );

  const total = baris.length;
  const belumSelesai = barisRegister.filter((b) => b.status !== "Selesai").length;

  const perBulan = Array.from({ length: 12 }, (_, i) =>
    baris.filter((b) => b.bulan === i + 1).length,
  );
  const bulanKosong = perBulan
    .map((n, i) => (n === 0 ? NAMA_BULAN[i + 1] : null))
    .filter(Boolean) as string[];
  const bulanTerisi = 12 - bulanKosong.length;
  const puncak = Math.max(...perBulan, 1);

  // Kategori dua sumber sengaja tidak disatukan -- taksonominya beda.
  const kategoriArsip = hitung(barisArsip.map((b) => b.kategori));
  const kategoriRegister = hitung(
    barisRegister.flatMap((b) => pecahKategori(b.kategori)),
  );
  // Unit hanya dari rekapan. Register tidak punya kolom unit terkait
  // sama sekali -- penerima_unit itu unit yang MENERIMA laporan, yang
  // selalu Manbis, jadi memasukkannya cuma melahirkan "Manbis 11" yang
  // tidak memberi tahu apa-apa. Unit yang dikeluhkan di register
  // tertulis di dalam uraiannya, tidak dalam kolom tersendiri.
  const perUnit = hitung(barisArsip.map((b) => b.unit));
  const kanalArsip = hitung(barisArsip.map((b) => b.sumber));
  const kanalRegister = hitung(barisRegister.map((b) => b.sumber));
  const perPelapor = hitung(barisRegister.map((b) => b.pelapor));

  return (
    <div className="flex flex-col gap-9">
      <header className="flex flex-wrap items-end justify-between gap-5 border-b border-garis pb-7">
        <div>
          <p className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-tinta-3">
            Arsip · {TAHUN}
          </p>
          <h1 className="mt-2 text-[1.75rem] font-semibold leading-tight tracking-tight text-navy-tua">
            Komplain {TAHUN}
          </h1>
          <p className="mt-1 text-tinta-2">
            Satu tahun penuh, dari rekapan Excel dan register sekaligus.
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
          Belum ada data. Migrasi 63 belum dijalankan di Supabase.
        </p>
      ) : (
        <>
          {/* Asal-usul data ditulis di halamannya sendiri, bukan cuma
              di komentar kode. Yang membaca angka ini setahun lagi
              berhak tahu mana yang dicatat petugas dan mana yang
              disimpulkan dari rekapan. */}
          <section className="rounded-kartu border border-garis bg-permukaan-2 p-5">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-navy">
              <Ikon nama="peringatan" ukuran={14} />
              Asal data ini
            </h2>
            <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-5 text-sm text-tinta-2">
              <li>
                <strong>{barisArsip.length} baris rekapan Excel</strong> dari
                sebelum modul Komplain dipakai. Tidak ada nama pelapor, nomor
                HP, maupun tanggal kejadian — yang tercatat hanya bulannya, dan
                kategori serta unitnya{" "}
                <strong>disimpulkan dari isi uraian</strong>.
              </li>
              <li>
                <strong>{barisRegister.length} catatan register</strong> yang
                dicatat petugas lewat formulir, lengkap dengan pelapor, tanggal
                dan status penanganan. Angkanya dibaca langsung dari sana, jadi
                ikut berubah kalau statusnya diperbarui.
              </li>
              {jumlahKembar > 0 && (
                <li>
                  {jumlahKembar} kejadian tercatat di kedua tempat. Yang
                  dihitung versi registernya saja, supaya tidak dobel.
                </li>
              )}
              {bulanKosong.length > 0 && (
                <li>
                  {bulanKosong.join(" dan ")} tidak punya satu pun baris. Belum
                  dipastikan apakah memang nihil komplain atau datanya belum
                  masuk.
                </li>
              )}
              <li>
                Uraian ditulis apa adanya seperti pada sumbernya, termasuk salah
                ketiknya.
              </li>
            </ul>
          </section>

          <section className="berurutan grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Angka
              label="Komplain"
              nilai={total}
              keterangan={`sepanjang ${TAHUN}`}
            />
            <Angka
              label="Bulan terisi"
              nilai={bulanTerisi}
              keterangan={
                bulanKosong.length > 0
                  ? `${bulanKosong.join(", ")} kosong`
                  : "tidak ada bulan kosong"
              }
            />
            <Angka
              label="Rata-rata"
              nilai={(total / bulanTerisi).toFixed(1)}
              keterangan="per bulan yang ada datanya"
            />
            <Angka
              label="Masih diproses"
              nilai={belumSelesai}
              keterangan="dari catatan register"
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
            <Peringkat
              judul={`Kategori — rekapan (${barisArsip.length})`}
              ikon="komplain"
              isi={kategoriArsip}
              dari={barisArsip.length}
              catatan="Disimpulkan dari isi uraian, satu kategori per baris."
            />
            <Peringkat
              judul={`Kategori — register (${barisRegister.length})`}
              ikon="komplain"
              isi={kategoriRegister}
              dari={barisRegister.length}
              catatan="Dipilih petugas. Satu komplain bisa punya beberapa kategori, jadi persennya bisa melebihi 100."
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Peringkat
              judul={`Unit terkait — rekapan (${barisArsip.length})`}
              ikon="pengguna"
              isi={perUnit}
              dari={barisArsip.length}
              catatan="Register tidak punya kolom unit terkait; di sana unitnya tertulis di dalam uraian."
            />
            <Peringkat
              judul={`Siapa yang melapor — register (${barisRegister.length})`}
              ikon="pengguna"
              isi={perPelapor}
              dari={barisRegister.length}
              catatan="Rekapan tidak mencatat ini."
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Peringkat
              judul={`Kanal — rekapan (${barisArsip.length})`}
              ikon="obrolan"
              isi={kanalArsip}
              dari={barisArsip.length}
            />
            <Peringkat
              judul={`Kanal — register (${barisRegister.length})`}
              ikon="obrolan"
              isi={kanalRegister}
              dari={barisRegister.length}
              catatan="Daftar pilihannya berbeda dari rekapan, jadi keduanya tidak dijumlahkan."
            />
          </div>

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
                        Waktu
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
                        key={b.kunci}
                        className="border-b border-garis last:border-0 align-top"
                      >
                        <td className="px-4 py-3 whitespace-nowrap text-tinta-3">
                          {b.tanggal ?? NAMA_BULAN[b.bulan]}
                          <span className="mt-1 block">
                            <Lencana asal={b.asal} />
                          </span>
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
                          {b.kode && (
                            <span className="mt-1 block text-xs text-tinta-3">
                              {b.kode}
                              {b.status && ` · ${b.status}`}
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
