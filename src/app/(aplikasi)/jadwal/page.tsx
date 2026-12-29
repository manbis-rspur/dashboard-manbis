import { wajibAkses } from "@/lib/akses";
import { createClient } from "@/lib/supabase/server";
import { hariIni } from "@/lib/tugas";

/**
 * Jadwal dokter hari ini.
 *
 * Ini bentuk paling awal halaman Jadwal per Tanggal. Penjelajahan
 * tanggal, tab mingguan, saringan poli, dan pencarian nama menyusul
 * di tahapnya sendiri; yang ada sekarang sudah memakai perhitungan
 * yang sama persis -- jd_jadwal_pada -- jadi yang ditambahkan nanti
 * adalah caranya memilih tanggal, bukan caranya menghitung.
 */

type Baris = {
  poli: string;
  poli_urutan: number;
  dokter: string;
  jam_mulai: string;
  jam_selesai: string;
  jenis: string;
  operasi: boolean;
  status_sesi: string;
  pengganti: string | null;
  keterangan: string | null;
  dokter_baru: boolean;
};

const HARI = [
  "Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu",
];
const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/** "Rabu, 16 Desember 2026" dari "2026-12-16". */
function sebutTanggal(iso: string) {
  const [t, b, h] = iso.split("-").map(Number);
  const d = new Date(Date.UTC(t, b - 1, h));
  return `${HARI[d.getUTCDay()]}, ${h} ${BULAN[b - 1]} ${t}`;
}

const jam = (j: string) => j.slice(0, 5).replace(":", ".");

function Penanda({ warna, anak }: { warna: string; anak: string }) {
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide ${warna}`}
    >
      {anak}
    </span>
  );
}

export default async function HalamanJadwal() {
  await wajibAkses("jadwal");

  const tanggal = hariIni();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("jd_jadwal_pada", {
    p_tgl: tanggal,
  });

  const baris = (data ?? []) as Baris[];

  // Dikelompokkan per poli, urut seperti yang ditetapkan poli-nya
  // sendiri. Urutannya sudah benar dari database, jadi cukup
  // dipotong saat namanya berganti.
  const kelompok: { poli: string; isi: Baris[] }[] = [];
  for (const b of baris) {
    const akhir = kelompok[kelompok.length - 1];
    if (akhir && akhir.poli === b.poli) akhir.isi.push(b);
    else kelompok.push({ poli: b.poli, isi: [b] });
  }

  const tutup = baris.filter((b) => b.status_sesi === "tutup").length;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Jadwal Dokter</h1>
        <p className="mt-1 text-tinta-2">
          {sebutTanggal(tanggal)} · {baris.length} sesi di {kelompok.length}{" "}
          poli
          {tutup > 0 && ` · ${tutup} tutup`}
        </p>
      </div>

      {error && (
        <p className="rounded-xl border border-garis bg-permukaan p-4 text-sm text-oker">
          Jadwal tidak bisa dibaca: {error.message}
        </p>
      )}

      {!error && baris.length === 0 && (
        <p className="rounded-xl border border-garis bg-permukaan p-4 text-sm text-tinta-3">
          Tidak ada sesi praktik pada hari ini.
        </p>
      )}

      {kelompok.map((k) => (
        <section key={k.poli} className="flex flex-col gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-tinta-3">
            {k.poli}
          </h2>
          <div className="overflow-hidden rounded-xl border border-garis bg-permukaan shadow-lembut">
            {k.isi.map((b, i) => (
              <div
                key={`${b.dokter}-${b.jam_mulai}-${i}`}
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
                    warna="bg-hijau-muda text-hijau"
                    anak={`Digantikan ${b.pengganti}`}
                  />
                )}
                {b.jenis === "eksekutif" && (
                  <Penanda warna="bg-permukaan-2 text-tinta-2" anak="Eksekutif" />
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
