import type { Metadata } from "next";
import { wajibAkses } from "@/lib/akses";
import { createClient } from "@/lib/supabase/server";
import { hariIni } from "@/lib/tugas";
import { BULAN, HARI_ISO, jam } from "@/lib/jadwal";
import { ambilRekap, bulanTersedia } from "@/lib/jadwal-rekap";
import { TabModul } from "../tab-modul";
import { PilihBulan } from "./pilih-bulan";

export const metadata: Metadata = { title: "Rekap Bulanan" };

const NAMA_TARGET: Record<string, string> = {
  hfis: "HFIS",
  website: "Website",
  video: "Video TV",
};

const NAMA_JENIS: Record<string, string> = {
  sementara: "Sementara",
  tetap: "Tetap",
  dokter_baru: "Dokter baru",
  resign: "Resign",
};

const NAMA_AKSI: Record<string, string> = {
  tutup: "Tutup",
  ganti_jam: "Ganti jam",
  pengganti: "Dokter pengganti",
};

function Kotak({ judul, nilai, catatan }: { judul: string; nilai: string; catatan?: string }) {
  return (
    <div className="rounded-xl border border-garis bg-permukaan p-4 shadow-lembut">
      <p className="text-xs text-tinta-3">{judul}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{nilai}</p>
      {catatan && <p className="mt-1 text-xs text-tinta-3">{catatan}</p>}
    </div>
  );
}

function Tabel({
  judul,
  kolom,
  baris,
  kosong,
}: {
  judul: string;
  kolom: string[];
  baris: (string | number)[][];
  kosong: string;
}) {
  return (
    <section className="rounded-xl border border-garis bg-permukaan p-4 shadow-lembut">
      <h2 className="text-sm font-semibold">{judul}</h2>
      {baris.length === 0 ? (
        <p className="mt-2 text-sm text-tinta-3">{kosong}</p>
      ) : (
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="border-b border-garis text-left text-xs text-tinta-3">
              {kolom.map((k, i) => (
                <th key={k} className={`py-1.5 font-medium ${i ? "text-right" : ""}`}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {baris.map((b, i) => (
              <tr key={i} className="border-b border-garis/50 last:border-0">
                {b.map((sel, k) => (
                  <td key={k} className={`py-1.5 ${k ? "text-right tabular-nums" : ""}`}>{sel}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export default async function HalamanRekap({
  searchParams,
}: PageProps<"/jadwal/rekap">) {
  await wajibAkses("jadwal");

  const kini = hariIni();
  const supabase = await createClient();
  const daftar = await bulanTersedia(supabase, kini);

  const diminta = (await searchParams).bulan;
  const bulan =
    typeof diminta === "string" && /^\d{4}-\d{2}$/.test(diminta) && daftar.includes(diminta)
      ? diminta
      : (daftar[0] ?? kini.slice(0, 7));

  const { rekap, arsip, arsipGagal, sudahLewat } = await ambilRekap(
    supabase,
    bulan,
    kini,
  );
  const [thn, bln] = bulan.split("-").map(Number);
  const sebutBulan = `${BULAN[bln - 1]} ${thn}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Rekap Bulanan</h1>
          <p className="mt-1 text-tinta-2">
            {sebutBulan}
            {!sudahLewat && " — bulan masih berjalan, angkanya belum final."}
          </p>
        </div>
        <div className="flex items-center gap-3 cetak-sembunyi">
          <PilihBulan bulan={bulan} daftar={daftar} />
          <a
            href={`/api/jadwal/rekap?bulan=${bulan}`}
            className="rounded-lg bg-hijau px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
          >
            Unduh Excel
          </a>
        </div>
      </div>

      <div className="cetak-sembunyi">
        <TabModul aktif="rekap" />
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kotak judul="Perubahan dicatat" nilai={String(rekap.total)} />
        <Kotak judul="Dibatalkan" nilai={String(rekap.dibatalkan)} />
        <Kotak
          judul="Hari praktik tutup"
          nilai={String(rekap.perDokter.reduce((a, b) => a + b.hariTutup, 0))}
          catatan={rekap.adaTutupTerbuka ? "ada penutupan tanpa tanggal akhir" : undefined}
        />
        <Kotak judul="Dokter masuk / keluar" nilai={`${rekap.dokterMasuk.length} / ${rekap.dokterKeluar.length}`} />
      </div>

      <section className="rounded-xl border border-garis bg-permukaan p-4 shadow-lembut">
        <h2 className="text-sm font-semibold">Kepatuhan pembaruan</h2>
        <p className="mt-1 text-xs text-tinta-3">
          Dihitung dari perubahan yang dicatat bulan ini dan masih aktif. Jeda
          dihitung sejak perubahan dicatat sampai dicentang.
        </p>
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="border-b border-garis text-left text-xs text-tinta-3">
              <th className="py-1.5 font-medium">Tempat</th>
              <th className="py-1.5 text-right font-medium">Sudah</th>
              <th className="py-1.5 text-right font-medium">Dari</th>
              <th className="py-1.5 text-right font-medium">Persen</th>
              <th className="py-1.5 text-right font-medium">Rata-rata jeda</th>
            </tr>
          </thead>
          <tbody>
            {rekap.kepatuhan.map((k) => (
              <tr key={k.target} className="border-b border-garis/50 last:border-0">
                <td className="py-1.5">{NAMA_TARGET[k.target] ?? k.target}</td>
                <td className="py-1.5 text-right tabular-nums">{k.selesai}</td>
                <td className="py-1.5 text-right tabular-nums">{k.total}</td>
                <td className="py-1.5 text-right tabular-nums">
                  {k.persen === null ? "—" : `${k.persen}%`}
                </td>
                <td className="py-1.5 text-right tabular-nums">
                  {k.jedaRataJam === null ? "—" : `${k.jedaRataJam} jam`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <Tabel
          judul="Per jenis"
          kolom={["Jenis", "Jumlah"]}
          baris={Object.entries(rekap.perJenis).map(([j, n]) => [NAMA_JENIS[j] ?? j, n])}
          kosong="Tidak ada perubahan bulan ini."
        />
        <Tabel
          judul="Per tindakan"
          kolom={["Tindakan", "Jumlah"]}
          baris={Object.entries(rekap.perAksi).map(([a, n]) => [NAMA_AKSI[a] ?? a, n])}
          kosong="Tidak ada tindakan tercatat."
        />
      </div>

      <Tabel
        judul="Per poli"
        kolom={["Poli", "Perubahan", "Hari tutup"]}
        baris={rekap.perPoli.map((b) => [b.nama, b.perubahan, b.hariTutup])}
        kosong="Tidak ada perubahan bulan ini."
      />

      <Tabel
        judul="Per dokter"
        kolom={["Dokter", "Perubahan", "Hari tutup"]}
        baris={rekap.perDokter.map((b) => [b.nama, b.perubahan, b.hariTutup])}
        kosong="Tidak ada perubahan bulan ini."
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Tabel
          judul="Dokter masuk"
          kolom={["Nama"]}
          baris={rekap.dokterMasuk.map((n) => [n])}
          kosong="Tidak ada dokter baru bulan ini."
        />
        <Tabel
          judul="Dokter keluar"
          kolom={["Nama"]}
          baris={rekap.dokterKeluar.map((n) => [n])}
          kosong="Tidak ada dokter keluar bulan ini."
        />
      </div>

      <section className="rounded-xl border border-garis bg-permukaan p-4 shadow-lembut">
        <h2 className="text-sm font-semibold">
          Lampiran: jadwal tetap akhir {sebutBulan}
        </h2>
        {arsipGagal && (
          <p className="mt-2 rounded-lg border border-merah/30 bg-merah/5 p-3 text-sm text-merah">
            Lampiran ini <strong>gagal disimpan</strong> sebagai arsip, jadi yang
            tampil di bawah dihitung ulang tiap kali halaman dibuka dan bisa
            berubah. Sampaikan pesan ini ke Manajemen Bisnis: {arsipGagal}
          </p>
        )}
        {!sudahLewat ? (
          <p className="mt-2 text-sm text-tinta-3">
            Bulan ini belum selesai. Lampirannya dibuat sekali bulan berakhir,
            lalu tidak pernah diubah lagi.
          </p>
        ) : !arsip || arsip.length === 0 ? (
          <p className="mt-2 text-sm text-tinta-3">Arsipnya kosong.</p>
        ) : (
          <>
            <p className="mt-1 text-xs text-tinta-3">
              {arsip.length} sesi, dipotret dari keadaan pada {rekap.selesai}.
              Sekali tersimpan tidak pernah diubah.
            </p>
            <table className="mt-2 w-full text-sm">
              <thead>
                <tr className="border-b border-garis text-left text-xs text-tinta-3">
                  <th className="py-1.5 font-medium">Poli</th>
                  <th className="py-1.5 font-medium">Dokter</th>
                  <th className="py-1.5 font-medium">Hari</th>
                  <th className="py-1.5 font-medium">Jam</th>
                </tr>
              </thead>
              <tbody>
                {arsip.map((s, i) => (
                  <tr key={i} className="border-b border-garis/50 last:border-0">
                    <td className="py-1.5">{s.poli}</td>
                    <td className="py-1.5">{s.dokter}</td>
                    <td className="py-1.5">{HARI_ISO[s.hari - 1]}</td>
                    <td className="py-1.5 tabular-nums">
                      {jam(s.mulai)}–{jam(s.selesai)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>
    </div>
  );
}
