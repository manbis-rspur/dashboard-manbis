import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lembarJadwal, namaBerkas } from "@/lib/jadwal-ekspor";
import { buatXlsx } from "@/lib/xlsx";
import { aman, kirimDokumenTelegram } from "@/lib/telegram";
import { urusanJadwal } from "@/lib/modul";

/**
 * Cadangan mingguan jadwal, dikirim ke Telegram Digital Marketing.
 *
 * Dua keputusan yang perlu diketahui.
 *
 * Pertama, ini menumpang pengingat pagi, bukan penjadwal
 * tersendiri. Vercel hanya memberi dua slot cron dan keduanya
 * sudah terpakai pengingat pagi dan sore. Menumpang membuatnya
 * tidak menambah slot sama sekali -- dan pengingat pagi memang
 * sudah berjalan tiap hari, jadi tinggal memeriksa harinya.
 *
 * Kedua, dikirim sebagai berkas ke Telegram, bukan diunggah ke
 * penyimpanan Supabase. Cadangan yang disimpan di dalam benda yang
 * sedang dicadangkan bukan cadangan: proyek Supabase gratis dijeda
 * sendiri kalau menganggur, dan kalau ia hilang, cadangannya ikut
 * hilang pada saat yang persis sama. Berkas yang sudah mendarat di
 * ponsel orang bertahan tanpa bergantung pada apa pun.
 */

type Hasil = { dikirim: number; gagal: string[]; dilewati: string | null };

/** Senin menurut waktu setempat; 1 = Senin pada penanggalan ISO. */
function hariSenin(iso: string): boolean {
  const [t, b, h] = iso.split("-").map(Number);
  const hari = new Date(Date.UTC(t, b - 1, h)).getUTCDay();
  return hari === 1;
}

export async function cadanganMingguan(
  admin: SupabaseClient,
  kini: string,
): Promise<Hasil> {
  if (!hariSenin(kini)) {
    return { dikirim: 0, gagal: [], dilewati: "bukan hari Senin" };
  }

  // Penerimanya Digital Marketing: yang berhak mencentang website
  // dan video. Dihitung langsung dari tabel izin, sebab fungsi
  // boleh_akses() bertanya "apakah SAYA berhak", sedangkan di sini
  // tidak ada siapa-siapa yang sedang masuk -- penjadwal yang
  // memanggilnya.
  const [{ data: orang }, { data: izin }] = await Promise.all([
    admin
      .from("pengguna")
      .select("id, nama, peran, telegram_chat_id")
      .eq("aktif", true)
      .not("telegram_chat_id", "is", null),
    admin.from("akses_modul").select("pengguna_id, modul"),
  ]);

  const punya = new Map<number, string[]>();
  for (const a of (izin ?? []) as { pengguna_id: number; modul: string }[]) {
    punya.set(a.pengguna_id, [...(punya.get(a.pengguna_id) ?? []), a.modul]);
  }

  const penerima = ((orang ?? []) as {
    id: number;
    nama: string;
    peran: string;
    telegram_chat_id: string;
  }[]).filter(
    (p) => p.peran === "Admin" || (punya.get(p.id) ?? []).includes("jadwal_web"),
  )
    // Orang luar unit tidak pernah jadi penerima, meski entah
    // bagaimana punya izin itu. Lihat cuma_jadwal() di migrasi 60.
    .filter((p) => {
      const m = punya.get(p.id) ?? [];
      return p.peran === "Admin" || !(m.length > 0 && m.every(urusanJadwal));
    });

  if (penerima.length === 0) {
    return { dikirim: 0, gagal: [], dilewati: "tidak ada penerima ber-Telegram" };
  }

  const berkas = buatXlsx(await lembarJadwal(admin, kini));
  const keterangan =
    `<b>Cadangan jadwal dokter</b>\n${aman(kini)}\n\n` +
    `Dibuat otomatis tiap Senin. Simpan berkasnya — ini salinan di ` +
    `luar database, yang tetap ada seandainya dashboard tidak bisa dibuka.`;

  const gagal: string[] = [];
  let dikirim = 0;
  for (const p of penerima) {
    const hasil = await kirimDokumenTelegram(
      p.telegram_chat_id,
      namaBerkas(kini),
      berkas,
      keterangan,
    );
    if (hasil.ok) dikirim++;
    else gagal.push(`${p.nama}: ${hasil.pesan}`);
  }

  return { dikirim, gagal, dilewati: null };
}
