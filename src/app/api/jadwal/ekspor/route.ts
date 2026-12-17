import { NextResponse } from "next/server";
import { bolehAkses } from "@/lib/akses";
import { createClient } from "@/lib/supabase/server";
import { hariIni } from "@/lib/tugas";
import { lembarJadwal, namaBerkas } from "@/lib/jadwal-ekspor";
import { buatXlsx } from "@/lib/xlsx";

/**
 * Mengunduh jadwal sebagai berkas Excel.
 *
 * Penjagaannya ditulis di sini, dan itu WAJIB: seluruh /api masuk
 * daftar halaman terbuka di proxy.ts supaya penjadwal Vercel bisa
 * memanggil pengingat tanpa login. Artinya tidak ada yang
 * menghadang permintaan ke alamat ini selain baris di bawah.
 * Berkasnya memuat nama perawat pengabar dan catatan internal.
 */
export async function GET() {
  if (!(await bolehAkses("jadwal"))) {
    return NextResponse.json(
      { pesan: "Anda tidak berhak mengunduh jadwal." },
      { status: 403 },
    );
  }

  const kini = hariIni();
  const supabase = await createClient();
  const berkas = buatXlsx(await lembarJadwal(supabase, kini));

  return new NextResponse(berkas as unknown as BodyInit, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${namaBerkas(kini)}"`,
      // Jadwal berubah tiap hari; berkas kemarin yang tersimpan di
      // singgahan peramban adalah jawaban yang salah.
      "Cache-Control": "no-store",
    },
  });
}
