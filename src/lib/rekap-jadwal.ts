/**
 * Perhitungan rekap bulanan jadwal dokter.
 *
 * Sengaja murni: tidak menyentuh database, hanya menerima baris
 * yang sudah diambil. Angka laporan bulanan dibaca pimpinan dan
 * dipakai menilai kepatuhan orang -- aritmetikanya harus bisa
 * diuji sendiri, tanpa perlu menyiapkan seisi database dulu.
 */

export type PerubahanRekap = {
  id: number;
  jenis: string;
  aksi: string | null;
  dokter_id: number;
  mode_tanggal: string;
  tanggal_mulai: string | null;
  tanggal_selesai: string | null;
  tanggal_list: string[] | null;
  status: string;
  perlu_video: boolean;
  created_at: string;
  checklist: { target: string; selesai: boolean; selesai_at: string | null }[];
};

export type DokterRekap = {
  id: number;
  nama: string;
  tanggal_mulai_praktik: string | null;
  tanggal_nonaktif: string | null;
};

export type BarisHitung = { nama: string; perubahan: number; hariTutup: number };

export type Kepatuhan = {
  target: string;
  total: number;
  selesai: number;
  persen: number | null;
  jedaRataJam: number | null;
};

export type Rekap = {
  bulan: string;
  mulai: string;
  selesai: string;
  total: number;
  dibatalkan: number;
  perJenis: Record<string, number>;
  perAksi: Record<string, number>;
  perPoli: BarisHitung[];
  perDokter: BarisHitung[];
  dokterMasuk: string[];
  dokterKeluar: string[];
  kepatuhan: Kepatuhan[];
  adaTutupTerbuka: boolean;
};

/** "2026-12" -> tanggal 1 dan tanggal terakhir bulan itu. */
export function batasBulan(bulan: string): { mulai: string; selesai: string } {
  const [t, b] = bulan.split("-").map(Number);
  const akhir = new Date(Date.UTC(t, b, 0)).getUTCDate();
  return {
    mulai: `${bulan}-01`,
    selesai: `${bulan}-${String(akhir).padStart(2, "0")}`,
  };
}

function selisihHari(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}

/**
 * Berapa hari praktik yang ditutup perubahan ini DI DALAM bulan itu.
 *
 * Perubahan yang berlanjut "sampai ada kabar" dihitung sampai akhir
 * bulan saja, dan angkanya ditandai masih berjalan. Menghitungnya
 * sampai hari ini akan membuat rekap bulan lalu berubah tiap kali
 * dibuka -- laporan yang angkanya bergerak sendiri tidak bisa
 * dipakai membandingkan apa pun.
 */
export function hariTutup(
  p: PerubahanRekap,
  mulai: string,
  selesai: string,
): { hari: number; terbuka: boolean } {
  if (p.aksi !== "tutup") return { hari: 0, terbuka: false };

  if (p.mode_tanggal === "daftar") {
    const hari = (p.tanggal_list ?? []).filter(
      (t) => t >= mulai && t <= selesai,
    ).length;
    return { hari, terbuka: false };
  }

  if (!p.tanggal_mulai) return { hari: 0, terbuka: false };

  const awal = p.tanggal_mulai > mulai ? p.tanggal_mulai : mulai;
  const terbuka = !p.tanggal_selesai;
  const akhir = !p.tanggal_selesai
    ? selesai
    : p.tanggal_selesai < selesai
      ? p.tanggal_selesai
      : selesai;

  if (awal > akhir) return { hari: 0, terbuka: false };
  return { hari: selisihHari(awal, akhir) + 1, terbuka };
}

function tambah(peta: Map<string, BarisHitung>, nama: string, hari: number) {
  const ada = peta.get(nama) ?? { nama, perubahan: 0, hariTutup: 0 };
  ada.perubahan += 1;
  ada.hariTutup += hari;
  peta.set(nama, ada);
}

const TARGET = ["hfis", "website", "video"] as const;

export function hitungRekap(
  bulan: string,
  perubahan: PerubahanRekap[],
  dokter: DokterRekap[],
  poliDokter: Map<number, string[]>,
): Rekap {
  const { mulai, selesai } = batasBulan(bulan);
  const namaDokter = new Map(dokter.map((d) => [d.id, d.nama]));

  // Perubahan milik bulan ini: yang DICATAT bulan itu. Bukan yang
  // berlakunya jatuh di bulan itu -- rekap ini menilai kerja
  // pencatatan dan pembaruan, dan kerja itu terjadi saat dicatat.
  const milik = perubahan.filter(
    (p) => p.created_at.slice(0, 10) >= mulai && p.created_at.slice(0, 10) <= selesai,
  );

  const perJenis: Record<string, number> = {};
  const perAksi: Record<string, number> = {};
  const peta = { poli: new Map<string, BarisHitung>(), dokter: new Map<string, BarisHitung>() };
  let adaTutupTerbuka = false;
  let dibatalkan = 0;

  for (const p of milik) {
    if (p.status === "dibatalkan") dibatalkan++;
    perJenis[p.jenis] = (perJenis[p.jenis] ?? 0) + 1;
    if (p.aksi) perAksi[p.aksi] = (perAksi[p.aksi] ?? 0) + 1;

    const { hari, terbuka } = hariTutup(p, mulai, selesai);
    if (terbuka) adaTutupTerbuka = true;

    tambah(peta.dokter, namaDokter.get(p.dokter_id) ?? "—", hari);
    const daftarPoli = poliDokter.get(p.dokter_id) ?? ["—"];
    for (const nm of daftarPoli) tambah(peta.poli, nm, hari);
  }

  // Kepatuhan dihitung hanya dari perubahan yang masih aktif.
  // Yang dibatalkan tidak perlu dicentang di mana pun, jadi
  // memasukkannya akan menurunkan persentase orang karena
  // pekerjaan yang memang tidak ada.
  const aktif = milik.filter((p) => p.status !== "dibatalkan");

  const kepatuhan: Kepatuhan[] = TARGET.map((target) => {
    const terkait = aktif.filter(
      (p) => (target !== "video" || p.perlu_video) &&
        p.checklist.some((c) => c.target === target),
    );
    const baris = terkait
      .map((p) => ({ p, c: p.checklist.find((c) => c.target === target)! }));
    const sudah = baris.filter((b) => b.c.selesai);

    const jeda = sudah
      .filter((b) => b.c.selesai_at)
      .map(
        (b) =>
          (Date.parse(b.c.selesai_at!) - Date.parse(b.p.created_at)) / 3600000,
      );

    return {
      target,
      total: baris.length,
      selesai: sudah.length,
      persen: baris.length ? Math.round((sudah.length / baris.length) * 100) : null,
      jedaRataJam: jeda.length
        ? Math.round((jeda.reduce((a, b) => a + b, 0) / jeda.length) * 10) / 10
        : null,
    };
  });

  const dalam = (t: string | null) => Boolean(t && t >= mulai && t <= selesai);

  const urut = (a: BarisHitung, b: BarisHitung) =>
    b.perubahan - a.perubahan || b.hariTutup - a.hariTutup ||
    a.nama.localeCompare(b.nama);

  return {
    bulan,
    mulai,
    selesai,
    total: milik.length,
    dibatalkan,
    perJenis,
    perAksi,
    perPoli: [...peta.poli.values()].sort(urut),
    perDokter: [...peta.dokter.values()].sort(urut),
    dokterMasuk: dokter
      .filter((d) => dalam(d.tanggal_mulai_praktik))
      .map((d) => d.nama)
      .sort(),
    dokterKeluar: dokter
      .filter((d) => dalam(d.tanggal_nonaktif))
      .map((d) => d.nama)
      .sort(),
    kepatuhan,
    adaTutupTerbuka,
  };
}
