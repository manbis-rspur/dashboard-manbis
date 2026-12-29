import { BULAN_PENDEK, HARI_ISO, jam, tanggalPendek } from "@/lib/jadwal";

/**
 * Teks konfirmasi yang dikirim ke grup WhatsApp.
 *
 * Dibuat di sini, bukan dirangkai di dalam halaman, karena teks ini
 * adalah kabar resmi: perawat poli membacanya lalu bertindak. Satu
 * fungsi murni tanpa database dan tanpa peramban bisa diuji
 * sungguhan -- dan memang diuji -- sehingga "Tutup 22 Des" tidak
 * pernah tertulis untuk perubahan yang sebenarnya berlaku 23 Des.
 *
 * Tidak memakai API WhatsApp. Tombolnya hanya membuka wa.me dengan
 * teks yang sudah jadi, lalu orangnya sendiri yang memilih grup
 * tujuannya. Itu disengaja: dashboard ini tidak pantas bisa
 * mengirim pesan atas nama siapa pun tanpa seorang manusia menekan
 * kirim.
 */

export type Perubahan = {
  jenis: "sementara" | "tetap" | "dokter_baru" | "resign";
  aksi: "tutup" | "ganti_jam" | "pengganti" | null;
  mode_tanggal: "rentang" | "daftar";
  tanggal_mulai: string | null;
  tanggal_selesai: string | null;
  tanggal_list: string[] | null;
  jam_mulai_baru: string | null;
  jam_selesai_baru: string | null;
  pengganti_nama: string | null;
  /**
   * Untuk jenis tetap dan dokter baru: hari ISO (1-7) sesi barunya.
   *
   * Tidak tersimpan di jd_perubahan -- harinya adalah baris-baris
   * jd_sesi. Dibaca kembali dengan bacaHariBaru() di jadwal-hari.ts.
   * Dibiarkan null kalau yang dipanggil hanya fasePerubahan().
   */
  hari_baru: number[] | null;
};

/**
 * Daftar tanggal, dikelompokkan per bulan.
 *
 * Bulan dan tahun tidak diulang untuk tiap tanggal. Sepuluh tanggal
 * yang ditulis lengkap satu per satu menjadi satu baris panjang
 * yang terlipat berkali-kali di layar HP, dan baris itulah yang
 * harus dibaca cepat oleh perawat poli di tengah pelayanan.
 */
function sebutDaftar(tanggal: string[]): string {
  if (tanggal.length === 0) return "";
  const urut = [...new Set(tanggal)].sort();

  const grup: { kunci: string; hari: string[] }[] = [];
  for (const t of urut) {
    const kunci = t.slice(0, 7);
    const akhir = grup[grup.length - 1];
    const hari = String(Number(t.slice(8)));
    if (akhir && akhir.kunci === kunci) akhir.hari.push(hari);
    else grup.push({ kunci, hari: [hari] });
  }

  const bulanTahun = (kunci: string) => {
    const [t, b] = kunci.split("-").map(Number);
    return `${BULAN_PENDEK[b - 1]} ${t}`;
  };

  const sambung = (bagian: string[]) =>
    bagian.length === 1
      ? bagian[0]
      : bagian.slice(0, -1).join(", ") + " dan " + bagian[bagian.length - 1];

  // Satu bulan saja: "18, 21 dan 22 Des 2026". Lebih dari satu,
  // "dan" dipakai untuk memisahkan bulannya, bukan tanggalnya --
  // kalau keduanya, kalimatnya jadi penuh "dan" dan malah kabur.
  if (grup.length === 1) {
    return `${sambung(grup[0].hari)} ${bulanTahun(grup[0].kunci)}`;
  }

  return sambung(grup.map((g) => `${g.hari.join(", ")} ${bulanTahun(g.kunci)}`));
}

/** "22 Des 2026 – 3 Jan 2027", atau yang berkepala terbuka. */
function sebutRentang(mulai: string | null, selesai: string | null): string {
  if (!mulai) return "";
  if (!selesai) return `mulai ${tanggalPendek(mulai)}, sampai ada kabar`;
  if (selesai === mulai) return tanggalPendek(mulai);
  return `${tanggalPendek(mulai)} – ${tanggalPendek(selesai)}`;
}

function sebutTanggal(p: Perubahan): string {
  return p.mode_tanggal === "daftar"
    ? sebutDaftar(p.tanggal_list ?? [])
    : sebutRentang(p.tanggal_mulai, p.tanggal_selesai);
}

/**
 * Satu baris yang menerangkan isi perubahannya.
 *
 * Inilah baris yang paling banyak dibaca orang, dan satu-satunya
 * yang bisa menyesatkan kalau salah.
 */
export function ringkasanPerubahan(p: Perubahan): string {
  const kapan = sebutTanggal(p);

  if (p.jenis === "resign") {
    return `Resign, praktik terakhir ${p.tanggal_mulai ? tanggalPendek(p.tanggal_mulai) : "-"}`;
  }

  if (p.jenis === "dokter_baru" || p.jenis === "tetap") {
    const hari = (p.hari_baru ?? []).map((h) => HARI_ISO[h - 1]).join(", ");
    const waktu =
      p.jam_mulai_baru && p.jam_selesai_baru
        ? `${jam(p.jam_mulai_baru)} - ${jam(p.jam_selesai_baru)}`
        : "";
    const jadwal = [hari, waktu].filter(Boolean).join(" ");
    const awalan = p.jenis === "dokter_baru" ? "Mulai praktik" : "Mulai";
    return jadwal
      ? `${awalan} ${p.tanggal_mulai ? tanggalPendek(p.tanggal_mulai) : "-"}: ${jadwal}`
      : `${awalan} ${p.tanggal_mulai ? tanggalPendek(p.tanggal_mulai) : "-"}`;
  }

  // Sementara
  if (p.aksi === "ganti_jam") {
    const waktu =
      p.jam_mulai_baru && p.jam_selesai_baru
        ? `${jam(p.jam_mulai_baru)} - ${jam(p.jam_selesai_baru)}`
        : "";
    return waktu ? `Ganti jam ${kapan}: ${waktu}` : `Ganti jam ${kapan}`;
  }

  if (p.aksi === "pengganti") {
    return p.pengganti_nama
      ? `Digantikan ${p.pengganti_nama}, ${kapan}`
      : `Digantikan dokter lain, ${kapan}`;
  }

  return `Tutup ${kapan}`;
}

/**
 * Teks lengkap yang disalin ke WhatsApp.
 *
 * Baris HFIS/Website sengaja ikut: yang membaca pesan ini di grup
 * sebagian adalah orang yang bertugas memperbaruinya, dan "menunggu"
 * di situ adalah pengingat yang paling murah.
 */
export function teksKonfirmasi(arg: {
  perubahan: Perubahan;
  dokter: string;
  poli: string | null;
  sudahHfis?: boolean;
  sudahWebsite?: boolean;
  oleh: string;
  peran: string;
}): string {
  const { perubahan, dokter, poli, oleh, peran } = arg;
  return [
    "✅ Sudah dicatat di dashboard",
    poli ? `${dokter} – ${poli}` : dokter,
    ringkasanPerubahan(perubahan),
    `HFIS: ${arg.sudahHfis ? "✓" : "menunggu"} | Website: ${arg.sudahWebsite ? "✓" : "menunggu"}`,
    `Dicatat oleh: ${oleh} (${peran})`,
  ].join("\n");
}

export function teksPembatalan(arg: {
  perubahan: Perubahan;
  dokter: string;
  poli: string | null;
  alasan: string | null;
}): string {
  return [
    "❌ Perubahan DIBATALKAN",
    arg.poli ? `${arg.dokter} – ${arg.poli}` : arg.dokter,
    ringkasanPerubahan(arg.perubahan),
    `Alasan: ${arg.alasan?.trim() || "-"}`,
  ].join("\n");
}

/** Alamat wa.me berisi teks yang sudah jadi; grupnya dipilih sendiri. */
export function tautanWhatsApp(teks: string): string {
  return `https://wa.me/?text=${encodeURIComponent(teks)}`;
}

export type Fase = "akan" | "berlaku" | "selesai";

/**
 * Perubahan ini belum mulai, sedang berjalan, atau sudah lewat.
 *
 * Dihitung dari tanggalnya, bukan disimpan. Status yang disimpan
 * harus ada yang memperbaruinya tiap hari, dan pekerjaan semacam
 * itu selalu berhenti diam-diam pada hari pertama orangnya cuti.
 *
 * Rentang tanpa tanggal selesai tidak pernah "selesai": selama
 * belum ada kabar dokternya kembali, perubahan itu memang masih
 * berlaku, dan menandainya selesai berarti berbohong kepada yang
 * membaca daftarnya.
 */
export function fasePerubahan(p: Perubahan, hariIni: string): Fase {
  const tanggal =
    p.mode_tanggal === "daftar"
      ? [...(p.tanggal_list ?? [])].sort()
      : [p.tanggal_mulai, p.tanggal_selesai].filter(Boolean) as string[];

  if (tanggal.length === 0) return "berlaku";

  const awal = tanggal[0];
  if (awal > hariIni) return "akan";

  // Rentang berkepala terbuka: ada mulai, tidak ada selesai.
  if (p.mode_tanggal === "rentang" && !p.tanggal_selesai) return "berlaku";

  const akhir = tanggal[tanggal.length - 1];
  return akhir < hariIni ? "selesai" : "berlaku";
}
