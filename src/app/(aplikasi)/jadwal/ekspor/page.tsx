import { wajibAkses } from "@/lib/akses";
import { createClient } from "@/lib/supabase/server";
import { hariIni } from "@/lib/tugas";
import { sebutTanggal } from "@/lib/jadwal";
import { teksVideo } from "@/lib/jadwal-ekspor";
import { TabModul } from "../tab-modul";
import { SalinVideo } from "./salin-video";

export default async function HalamanEkspor() {
  await wajibAkses("jadwal");

  const kini = hariIni();
  const supabase = await createClient();
  const video = await teksVideo(supabase, kini);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Ekspor</h1>
        <p className="mt-1 text-tinta-2">
          Jadwal yang berlaku {sebutTanggal(kini)}.
        </p>
      </div>

      <TabModul aktif="ekspor" />

      <section className="flex flex-col gap-3 rounded-xl border border-garis bg-permukaan p-4 shadow-lembut">
        <h2 className="text-sm font-semibold">Excel</h2>
        <p className="text-sm text-tinta-2">
          Dua lembar: <strong>Jadwal Mingguan</strong> berisi seluruh sesi yang
          berlaku, dan <strong>Perubahan Aktif</strong> berisi perubahan yang
          sedang berjalan atau akan datang, lengkap dengan kemajuan centangnya.
        </p>
        <p className="text-xs text-tinta-3">
          Memuat nama pengabar dan catatan internal — jangan dibagikan ke luar
          rumah sakit. Untuk perawat poli, pakai tautan publik di halaman Jadwal.
        </p>
        <div>
          <a
            href="/api/jadwal/ekspor"
            className="inline-block rounded-lg bg-hijau px-4 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            Unduh Excel
          </a>
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-xl border border-garis bg-permukaan p-4 shadow-lembut">
        <h2 className="text-sm font-semibold">Teks untuk video TV lobi</h2>
        <p className="text-sm text-tinta-2">
          Satu blok per poli, nama dokter ditulis sekali dengan hari-harinya di
          bawahnya. Teks polos, siap ditempel ke penyunting video.
        </p>
        <SalinVideo teks={video} />
        <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg border border-garis bg-permukaan-2 p-3 text-xs">
          {video}
        </pre>
      </section>
    </div>
  );
}
