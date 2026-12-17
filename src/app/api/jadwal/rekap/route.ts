import { NextResponse } from "next/server";
import { bolehAkses } from "@/lib/akses";
import { createClient } from "@/lib/supabase/server";
import { hariIni } from "@/lib/tugas";
import { BULAN, HARI_ISO, jam } from "@/lib/jadwal";
import { ambilRekap } from "@/lib/jadwal-rekap";
import { buatXlsx, type Lembar } from "@/lib/xlsx";

/**
 * Mengunduh rekap bulanan sebagai Excel.
 *
 * Penjagaannya ditulis di sini dan wajib ada: seluruh /api masuk
 * daftar halaman terbuka di proxy.ts supaya penjadwal Vercel bisa
 * memanggil pengingat tanpa login. Lihat keterangan yang sama di
 * rute ekspor jadwal.
 */
export async function GET(permintaan: Request) {
  if (!(await bolehAkses("jadwal"))) {
    return NextResponse.json(
      { pesan: "Anda tidak berhak mengunduh rekap." },
      { status: 403 },
    );
  }

  const bulan = new URL(permintaan.url).searchParams.get("bulan") ?? "";
  if (!/^\d{4}-\d{2}$/.test(bulan)) {
    return NextResponse.json(
      { pesan: "Bulan tidak sah. Contoh yang benar: 2026-12." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const { rekap, arsip, sudahLewat } = await ambilRekap(supabase, bulan, hariIni());
  const [thn, bln] = bulan.split("-").map(Number);
  const sebut = `${BULAN[bln - 1]} ${thn}`;

  const NAMA_TARGET: Record<string, string> = {
    hfis: "HFIS", website: "Website", video: "Video TV",
  };

  const lembar: Lembar[] = [
    {
      nama: "Ringkasan",
      baris: [
        ["Rekap Jadwal Dokter"],
        ["Bulan", sebut],
        ["Keadaan", sudahLewat ? "Bulan sudah selesai" : "Bulan masih berjalan, angka belum final"],
        [],
        ["Perubahan dicatat", rekap.total],
        ["Dibatalkan", rekap.dibatalkan],
        ["Hari praktik tutup", rekap.perDokter.reduce((a, b) => a + b.hariTutup, 0)],
        ...(rekap.adaTutupTerbuka
          ? [["Catatan", "Ada penutupan tanpa tanggal akhir; dihitung sampai akhir bulan saja."]]
          : []),
        [],
        ["Per jenis", "Jumlah"],
        ...Object.entries(rekap.perJenis),
        [],
        ["Per tindakan", "Jumlah"],
        ...Object.entries(rekap.perAksi),
        [],
        ["Dokter masuk"],
        ...rekap.dokterMasuk.map((n) => [n]),
        [],
        ["Dokter keluar"],
        ...rekap.dokterKeluar.map((n) => [n]),
      ],
    },
    {
      nama: "Kepatuhan",
      baris: [
        ["Tempat", "Sudah", "Dari", "Persen", "Rata-rata jeda (jam)"],
        ...rekap.kepatuhan.map((k) => [
          NAMA_TARGET[k.target] ?? k.target,
          k.selesai,
          k.total,
          k.persen === null ? "—" : k.persen / 100,
          k.jedaRataJam ?? "—",
        ]),
      ],
    },
    {
      nama: "Per Poli",
      baris: [
        ["Poli", "Perubahan", "Hari tutup"],
        ...rekap.perPoli.map((b) => [b.nama, b.perubahan, b.hariTutup]),
      ],
    },
    {
      nama: "Per Dokter",
      baris: [
        ["Dokter", "Perubahan", "Hari tutup"],
        ...rekap.perDokter.map((b) => [b.nama, b.perubahan, b.hariTutup]),
      ],
    },
    {
      nama: "Lampiran Jadwal",
      baris: [
        ["Poli", "Dokter", "Hari", "Mulai", "Selesai"],
        ...(arsip ?? []).map((s) => [
          s.poli, s.dokter, HARI_ISO[s.hari - 1], jam(s.mulai), jam(s.selesai),
        ]),
      ],
    },
  ];

  return new NextResponse(buatXlsx(lembar) as unknown as BodyInit, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="rekap-jadwal-${bulan}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
