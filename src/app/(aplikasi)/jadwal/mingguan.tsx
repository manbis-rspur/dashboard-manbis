import { createClient } from "@/lib/supabase/server";
import { HARI_ISO, jam } from "@/lib/jadwal";

/**
 * Jadwal tetap Senin--Minggu, bentuk yang selama ini dipakai di Excel.
 *
 * Yang ditampilkan di sini sengaja jadwal TETAP, bukan jadwal nyata
 * per tanggal: inilah yang disalin ke website dan video TV, dan
 * keduanya memang memuat jadwal rutin, bukan tutup sehari-dua hari.
 * Perubahan sementara ada di tab sebelah, per tanggal. Perbedaan itu
 * dinyatakan terang-terangan di halaman supaya tidak ada yang
 * menyalin tabel ini lalu mengira sudah memperhitungkan yang tutup.
 */

type Sesi = {
  hari: number;
  jam_mulai: string;
  jam_selesai: string;
  jenis: string;
  operasi: boolean;
  berlaku_mulai: string;
  berlaku_sampai: string | null;
  dokter: {
    id: number;
    nama: string;
    aktif: boolean;
    tanggal_nonaktif: string | null;
  } | null;
  poli: { id: number; nama: string; urutan: number; aktif: boolean } | null;
};

type Baris = {
  poli: string;
  poliUrutan: number;
  poliId: number;
  dokter: string;
  hari: string[][];
};

export async function JadwalMingguan({
  tgl,
  poli,
  cari,
}: {
  tgl: string;
  poli: string;
  cari: string;
}) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("jd_sesi")
    .select(
      "hari, jam_mulai, jam_selesai, jenis, operasi, berlaku_mulai, berlaku_sampai, dokter:jd_dokter(id, nama, aktif, tanggal_nonaktif), poli:jd_poli(id, nama, urutan, aktif)",
    );

  if (error) {
    return (
      <p className="rounded-xl border border-garis bg-permukaan p-4 text-sm text-oker">
        Jadwal mingguan tidak bisa dibaca: {error.message}
      </p>
    );
  }

  // Disaring di sini, bukan di query. Seluruh tabel sesi cuma
  // ratusan baris, sementara menyaring tabel sambungan lewat
  // PostgREST menuntut bentuk penulisan yang mudah salah dan sulit
  // dibaca kembali setahun lagi.
  const cariKecil = cari.trim().toLowerCase();
  const sesi = (data as unknown as Sesi[]).filter((s) => {
    if (!s.dokter || !s.poli) return false;
    if (!s.dokter.aktif || !s.poli.aktif) return false;
    if (s.dokter.tanggal_nonaktif && s.dokter.tanggal_nonaktif < tgl) return false;
    if (s.berlaku_mulai > tgl) return false;
    if (s.berlaku_sampai && s.berlaku_sampai < tgl) return false;
    if (poli && String(s.poli.id) !== poli) return false;
    if (cariKecil && !s.dokter.nama.toLowerCase().includes(cariKecil)) return false;
    return true;
  });

  // Satu baris per pasangan poli-dokter: seorang dokter bisa praktik
  // di lebih dari satu poli, dan menggabungkannya jadi satu baris
  // akan menyembunyikan di poli mana jamnya berlaku.
  const peta = new Map<string, Baris>();
  for (const s of sesi) {
    const kunci = `${s.poli!.id}|${s.dokter!.id}`;
    let b = peta.get(kunci);
    if (!b) {
      b = {
        poli: s.poli!.nama,
        poliUrutan: s.poli!.urutan,
        poliId: s.poli!.id,
        dokter: s.dokter!.nama,
        hari: [[], [], [], [], [], [], []],
      };
      peta.set(kunci, b);
    }
    const tanda =
      jam(s.jam_mulai) +
      "–" +
      jam(s.jam_selesai) +
      (s.jenis === "eksekutif" ? " (Eks)" : "") +
      (s.operasi ? " (OK)" : "");
    b.hari[s.hari - 1].push(tanda);
  }

  const baris = [...peta.values()].sort(
    (a, b) =>
      a.poliUrutan - b.poliUrutan ||
      a.poli.localeCompare(b.poli) ||
      a.dokter.localeCompare(b.dokter),
  );

  if (baris.length === 0) {
    return (
      <p className="rounded-xl border border-garis bg-permukaan p-4 text-sm text-tinta-3">
        Tidak ada jadwal tetap yang cocok dengan saringan ini.
      </p>
    );
  }

  const kelompok: { poli: string; isi: Baris[] }[] = [];
  for (const b of baris) {
    const akhir = kelompok[kelompok.length - 1];
    if (akhir && akhir.poli === b.poli) akhir.isi.push(b);
    else kelompok.push({ poli: b.poli, isi: [b] });
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="rounded-xl border border-garis bg-permukaan-2 px-4 py-3 text-sm text-tinta-2">
        Ini <strong>jadwal tetap</strong> — bentuk yang disalin ke website dan
        video TV. Perubahan sementara seperti dokter yang sedang tutup tidak
        terlihat di sini; untuk itu buka tab <strong>Per Tanggal</strong>.
      </p>

      {kelompok.map((k) => (
        <section key={k.poli} className="flex flex-col gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-tinta-3">
            {k.poli}
          </h2>
          <div className="overflow-x-auto rounded-xl border border-garis bg-permukaan shadow-lembut">
            <table className="w-full min-w-[56rem] border-collapse text-sm">
              <thead>
                <tr className="border-b border-garis text-left">
                  <th className="px-4 py-2 font-medium text-tinta-3">Dokter</th>
                  {HARI_ISO.map((h) => (
                    <th
                      key={h}
                      className="px-3 py-2 font-medium text-tinta-3 whitespace-nowrap"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {k.isi.map((b, i) => (
                  <tr
                    key={`${b.poliId}-${b.dokter}`}
                    className={i > 0 ? "border-t border-garis" : ""}
                  >
                    <td className="px-4 py-2 font-medium">{b.dokter}</td>
                    {b.hari.map((isi, h) => (
                      <td
                        key={h}
                        className="px-3 py-2 align-top tabular-nums text-tinta-2"
                      >
                        {isi.length === 0 ? (
                          <span className="text-tinta-3">—</span>
                        ) : (
                          isi.map((t) => (
                            <div key={t} className="whitespace-nowrap">
                              {t}
                            </div>
                          ))
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
