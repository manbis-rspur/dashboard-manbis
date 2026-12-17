import type { Metadata } from "next";
import { wajibAkses } from "@/lib/akses";
import { createClient } from "@/lib/supabase/server";
import { TabModul } from "../tab-modul";
import { SaringanRiwayat } from "./saringan";

export const metadata: Metadata = { title: "Riwayat Jadwal" };

const NAMA_TABEL: Record<string, string> = {
  jd_dokter: "Data dokter",
  jd_sesi: "Sesi jadwal",
  jd_perubahan: "Perubahan",
  jd_checklist: "Centang pembaruan",
};

const NAMA_AKSI: Record<string, string> = {
  insert: "Ditambah",
  update: "Diubah",
  delete: "Dihapus",
  batal: "Dibatalkan",
};

const WARNA: Record<string, string> = {
  insert: "bg-hijau/10 text-hijau",
  update: "bg-biru/10 text-biru",
  delete: "bg-merah/10 text-merah",
  batal: "bg-merah/10 text-merah",
};

const SEHALAMAN = 50;

type Baris = {
  id: number;
  tabel: string;
  record_id: number | null;
  aksi: string;
  data_lama: Record<string, unknown> | null;
  data_baru: Record<string, unknown> | null;
  oleh_nama: string | null;
  oleh_peran: string | null;
  waktu: string;
};

/**
 * Menyebut apa yang berubah, bukan menumpahkan seluruh barisnya.
 *
 * Satu baris update bisa memuat dua puluh kolom yang sama persis.
 * Yang ingin diketahui orang adalah mana yang berbeda.
 */
function ringkas(b: Baris): string {
  if (b.aksi !== "update" || !b.data_lama || !b.data_baru) return "";
  const berubah = Object.keys(b.data_baru).filter((k) => {
    if (k === "updated_at" || k === "diubah_pada" || k === "updated_by") return false;
    return JSON.stringify(b.data_lama![k]) !== JSON.stringify(b.data_baru![k]);
  });
  return berubah.join(", ");
}

function waktuLokal(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(d);
}

export default async function HalamanRiwayat({
  searchParams,
}: PageProps<"/jadwal/riwayat">) {
  await wajibAkses("jadwal");

  const sp = await searchParams;
  const tabel = typeof sp.tabel === "string" ? sp.tabel : "";
  const aksi = typeof sp.aksi === "string" ? sp.aksi : "";
  const halaman = Math.max(1, Number(sp.hal) || 1);

  const supabase = await createClient();
  let kueri = supabase
    .from("jd_audit")
    .select(
      "id, tabel, record_id, aksi, data_lama, data_baru, oleh_nama, oleh_peran, waktu",
      { count: "exact" },
    )
    .order("waktu", { ascending: false })
    // Pemecah seri: banyak baris lahir dari satu perintah SQL dan
    // berbagi waktu yang sama persis sampai mikrodetik. Tanpa ini,
    // urutannya berganti tiap kali halaman dibuka.
    .order("id", { ascending: false });

  if (tabel) kueri = kueri.eq("tabel", tabel);
  if (aksi) kueri = kueri.eq("aksi", aksi);

  const { data, count } = await kueri.range(
    (halaman - 1) * SEHALAMAN,
    halaman * SEHALAMAN - 1,
  );

  const baris = (data ?? []) as unknown as Baris[];
  const jumlah = count ?? 0;
  const halamanAkhir = Math.max(1, Math.ceil(jumlah / SEHALAMAN));
  const tautan = (h: number) => {
    const u = new URLSearchParams();
    if (tabel) u.set("tabel", tabel);
    if (aksi) u.set("aksi", aksi);
    if (h > 1) u.set("hal", String(h));
    const s = u.toString();
    return `/jadwal/riwayat${s ? `?${s}` : ""}`;
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Riwayat</h1>
        <p className="mt-1 text-tinta-2">
          Semua perubahan data modul jadwal, terbaru dulu. {jumlah} catatan.
        </p>
      </div>

      <TabModul aktif="riwayat" />
      <SaringanRiwayat tabel={tabel} aksi={aksi} />

      <div className="overflow-x-auto rounded-xl border border-garis bg-permukaan shadow-lembut">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-garis text-left text-xs text-tinta-3">
              <th className="px-3 py-2 font-medium">Waktu</th>
              <th className="px-3 py-2 font-medium">Siapa</th>
              <th className="px-3 py-2 font-medium">Apa</th>
              <th className="px-3 py-2 font-medium">Tindakan</th>
              <th className="px-3 py-2 font-medium">Kolom yang berubah</th>
            </tr>
          </thead>
          <tbody>
            {baris.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-tinta-3">
                  Tidak ada catatan yang cocok.
                </td>
              </tr>
            )}
            {baris.map((b) => (
              <tr key={b.id} className="border-b border-garis/50 last:border-0">
                <td className="whitespace-nowrap px-3 py-2 tabular-nums text-tinta-2">
                  {waktuLokal(b.waktu)}
                </td>
                <td className="px-3 py-2">
                  {b.oleh_nama ? (
                    <>
                      {b.oleh_nama}
                      {b.oleh_peran && (
                        <span className="text-tinta-3"> · {b.oleh_peran}</span>
                      )}
                    </>
                  ) : (
                    // Baris tanpa nama datang dari migrasi atau
                    // perbaikan langsung di database, bukan dari
                    // orang yang menekan tombol di dashboard.
                    <span className="text-tinta-3">sistem</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  {NAMA_TABEL[b.tabel] ?? b.tabel}
                  {b.record_id !== null && (
                    <span className="text-tinta-3"> #{b.record_id}</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${WARNA[b.aksi] ?? "bg-permukaan-2 text-tinta-2"}`}
                  >
                    {NAMA_AKSI[b.aksi] ?? b.aksi}
                  </span>
                </td>
                <td className="px-3 py-2 text-tinta-2">{ringkas(b) || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {halamanAkhir > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-tinta-3">
            Halaman {halaman} dari {halamanAkhir}
          </span>
          <div className="flex gap-2">
            {halaman > 1 && (
              <a href={tautan(halaman - 1)} className="rounded-lg border border-garis px-3 py-1.5 hover:bg-permukaan-2">
                Sebelumnya
              </a>
            )}
            {halaman < halamanAkhir && (
              <a href={tautan(halaman + 1)} className="rounded-lg border border-garis px-3 py-1.5 hover:bg-permukaan-2">
                Berikutnya
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
