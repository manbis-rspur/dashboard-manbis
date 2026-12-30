"use client";

import { useOptimistic, useState, useTransition } from "react";
import { centangTarget } from "@/lib/jadwal-actions";

/**
 * Satu kotak centang HFIS / Website / Video.
 *
 * Berubah seketika di layar lalu menyusul ke database. Ini dipakai
 * sambil berpindah antar layanan: menunggu satu detik tiap centang
 * membuat orang ragu apakah kliknya masuk, lalu mengkliknya dua
 * kali dan justru membatalkannya.
 *
 * Kalau penyimpanannya gagal, kotaknya kembali ke keadaan semula
 * dan sebabnya muncul sebagai tooltip. Centang yang tampak hijau
 * padahal tidak tersimpan jauh lebih berbahaya daripada centang
 * yang gagal terang-terangan -- yang satu membuat orang mengira
 * HFIS sudah diperbarui padahal belum.
 */
export function Centang({
  perubahanId,
  target,
  selesai,
  boleh,
  judul,
}: {
  perubahanId: number;
  target: string;
  selesai: boolean;
  boleh: boolean;
  judul: string;
}) {
  const [, mulai] = useTransition();
  const [galat, setGalat] = useState<string | null>(null);
  const [tampak, aturTampak] = useOptimistic(selesai);

  if (!boleh) {
    return (
      <span
        title={`${judul} — hanya bisa dicentang oleh yang berwenang`}
        className={`inline-block h-4 w-4 rounded border ${
          selesai ? "border-hijau bg-hijau" : "border-garis bg-permukaan-2"
        }`}
      />
    );
  }

  return (
    <label className="inline-flex cursor-pointer items-center" title={galat ?? judul}>
      <input
        type="checkbox"
        checked={tampak}
        className={galat ? "accent-merah" : "accent-hijau"}
        onChange={(e) => {
          const nilai = e.target.checked;
          setGalat(null);
          mulai(async () => {
            aturTampak(nilai);
            const pesan = await centangTarget(perubahanId, target, nilai);
            if (pesan) setGalat(pesan);
          });
        }}
      />
    </label>
  );
}
