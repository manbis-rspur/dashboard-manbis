import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Hari praktik yang dibawa sebuah perubahan jadwal tetap.
 *
 * Teks WhatsApp untuk perubahan jenis 'tetap' dan 'dokter_baru'
 * menyebut jadwal barunya -- hari dan jamnya. Jamnya tersimpan di
 * jd_perubahan, harinya tidak: harinya menjadi baris-baris jd_sesi,
 * satu baris per hari. Jadi di sinilah hari itu dibaca kembali.
 *
 * Dikenali dari berlaku_mulai sesi yang persis sama dengan
 * tanggal_mulai perubahannya -- itulah tanggal yang dipakai
 * catatPerubahan() saat membuat sesi barunya. Sengaja tidak
 * menyimpan salinan harinya di jd_perubahan: satu kebenaran di satu
 * tempat, dan sesi yang kelak disunting tangan tidak meninggalkan
 * catatan yang menyebut hari yang sudah tidak berlaku.
 *
 * Batasnya jujur: kalau satu dokter punya dua perubahan tetap yang
 * mulai berlaku pada tanggal yang sama, keduanya akan menyebut
 * gabungan hari dari keduanya. Itu keadaan yang tidak masuk akal
 * untuk dicatat sebagai dua baris -- dan lebih baik menyebut
 * kelebihan hari daripada tidak menyebut satu pun.
 */
export async function bacaHariBaru(
  supabase: SupabaseClient,
  perubahan: {
    jenis: string;
    dokter_id: number;
    tanggal_mulai: string | null;
  }[],
): Promise<Map<string, number[]>> {
  const peta = new Map<string, number[]>();

  // Hanya jenis yang teksnya memang menyebut jadwal baru. 'sementara'
  // dan 'resign' tidak, jadi tidak ada gunanya menanyakannya.
  const perlu = perubahan.filter(
    (p) =>
      (p.jenis === "tetap" || p.jenis === "dokter_baru") && p.tanggal_mulai,
  );
  if (perlu.length === 0) return peta;

  const dokter = [...new Set(perlu.map((p) => p.dokter_id))];
  const tanggal = [...new Set(perlu.map((p) => p.tanggal_mulai as string))];

  const { data } = await supabase
    .from("jd_sesi")
    .select("dokter_id, hari, berlaku_mulai")
    .in("dokter_id", dokter)
    .in("berlaku_mulai", tanggal);

  for (const s of (data ?? []) as {
    dokter_id: number;
    hari: number;
    berlaku_mulai: string;
  }[]) {
    const kunci = `${s.dokter_id}|${s.berlaku_mulai}`;
    const isi = peta.get(kunci) ?? [];
    if (!isi.includes(s.hari)) isi.push(s.hari);
    peta.set(kunci, isi);
  }

  // Diurutkan Senin lebih dulu, bukan menurut urutan baris dari
  // database -- "Rabu, Senin" membuat pembacanya berhenti sejenak.
  for (const isi of peta.values()) isi.sort((a, b) => a - b);

  return peta;
}

/** Kunci peta hasil bacaHariBaru untuk satu baris perubahan. */
export function kunciHariBaru(p: {
  dokter_id: number;
  tanggal_mulai: string | null;
}): string {
  return `${p.dokter_id}|${p.tanggal_mulai ?? ""}`;
}
