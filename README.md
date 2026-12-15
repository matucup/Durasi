# Durasi konstruksi saluran transmisi

Kalkulator berbasis browser untuk **Pedoman Penyusunan Durasi Konstruksi Pembangunan Saluran Transmisi**
(Direktorat Manajemen Proyek dan EBT, 2022, DOK REV 0). Mencakup SUTT 150 kV, SUTET 275 kV dan SUTET 500 kV 2 CCT.

Dua metode:

1. **Hitung durasi**: isi panjang jalur, jumlah pondasi, jumlah tower per tipe dan jumlah tim. Hasilnya durasi
   dalam hari dan bulan, timeline seperti Gambar 1 pedoman, rincian A–H, dan pemeriksaan kelayakan.
2. **Hitung kebutuhan tim**: kunci target durasi (bulan, hari, atau tanggal ST 1). Hasilnya jumlah tim minimum per
   jenis, alasan tiap angka, dan alternatif bila tim erection ditambah. Batas maksimum tim bisa diisi untuk menjawab
   "dengan sumber daya yang ada, paling cepat berapa?"

## Cara pakai

Versi web: **https://matucup.github.io/Durasi/** (setelah GitHub Pages diaktifkan, lihat di bawah).

Atau buka `index.html` langsung di browser. Tidak perlu instalasi atau server. Isian dan parameter tersimpan di browser.

### Mengaktifkan GitHub Pages (sekali saja)

1. Buka **Settings → Pages** di repository ini.
2. Pada **Build and deployment → Source**, pilih **Deploy from a branch**.
3. Pilih branch tempat aplikasi berada (saat ini `claude/kind-brown-27y9w3`, atau `main` bila sudah di-merge), folder **/ (root)**, lalu **Save**.
4. Tunggu 1–2 menit sampai situs aktif di `https://matucup.github.io/Durasi/`.

Berkas `.nojekyll` membuat GitHub menyajikan berkas apa adanya tanpa diproses Jekyll.

## Rumus

```
Durasi = A + B + (C − (B − B′)) + D′ + E + F + G + H
A  = KOM 1 + mobilisasi 7 + ⌈tower × 0,25 / tim survey⌉ + approval drawing 20
B  = (pondasi dangkal / tim pondasi) × prod. dangkal + (pondasi dalam / tim pondasi) × prod. dalam
B′ = 120 hari (jeda fabrikasi dan mobilisasi tower)
C  = Σ (tower tipe i / tim erection) × prod. erection tipe i
D′ = 60 hari (sisa 1 section stringing setelah erection)
E  = ((tower / 25) / tim final check) × 8
F, G, H = 1, 1, 14 hari
Bulan = ⌈hari / 30⌉
```

Setiap komponen dibulatkan ke atas, sama seperti contoh pedoman. Produktivitas per tegangan (Tabel 3–5) dan durasi
tetap (Tabel 6) bisa diubah di tab **Parameter & metodologi**.

## Catatan atas pedoman

Hal-hal ini ditemukan saat mencocokkan rumus dengan contoh perhitungan pedoman. Semuanya memengaruhi hasil.

1. **Recheck survey tidak konsisten.** Rumus A tertulis tanpa faktor produktivitas. Tabel 3–5 dan baris rincian
   contoh memakai 0,25 hari/tower/tim (A = 35). Kotak "Form Hasil" (Gambar 3, 5, 7) setara 1 hari/tower/tim (A = 53).
   Akibatnya contoh pedoman punya dua total: 512/637/772 hari dan 530/655/790 hari. Untuk 500 kV hasilnya 26 atau 27 bulan.
   Aplikasi memakai 0,25. Satu centang di tab Parameter menyamakannya dengan Form Hasil.
2. **Rumus menulis "+ D", contoh menjumlahkan D′ = 60.** Aplikasi mengikuti contoh. D hanya dipakai untuk
   memeriksa apakah tim stringing cukup.
3. **Tim pondasi dan tim stringing tidak mengubah total.** A + B + (C − (B − B′)) = A + B′ + C. Keduanya hanya
   menentukan kelayakan: C − (B − B′) ≥ 0, tim pondasi ≥ 2 × tim erection, dan stringing mengimbangi erection.
4. **Panjang jalur tidak masuk rumus.** Durasi digerakkan oleh jumlah tower dan pondasi. Panjang jalur (kmr = kms/2)
   hanya informasi, dipakai untuk menampilkan span rata-rata sebagai cek kewajaran.
5. **Pemeriksaan tambahan di luar pedoman** ditandai "Pemeriksaan tambahan" di aplikasi: stringing tidak boleh
   lebih lambat dari erection (D ≤ C, kecuali satu tim per section), dan jumlah tim tidak melebihi jumlah tower atau section.

## Cara kerja "Hitung kebutuhan tim"

Karena total hanya bergantung pada tim survey, erection dan final check, pencarian berurutan:

1. tim erection paling sedikit yang masih memenuhi target (sumber daya terberat);
2. tim pondasi = maksimum dari 2 × tim erection dan syarat C − (B − B′) ≥ 0;
3. tim stringing secukupnya agar mengimbangi erection;
4. tim survey + final check sesedikit mungkin untuk sisa waktu.

Contoh pedoman (SUTT 150 kV, 99 tower) dengan target 18 bulan menghasilkan 5 tim erection, 10 pondasi,
1 stringing, 1 survey, 2 final check, yaitu 530 hari.

## Pengujian

```bash
npm test
```

Tes (`tests/engine.test.js`, Node ≥ 18, tanpa dependensi) memastikan aplikasi menghasilkan ulang semua angka contoh
pedoman, baik baris rincian maupun Form Hasil. Tes juga memeriksa bahwa setiap solusi metode 2 memenuhi target dan
lolos semua pemeriksaan, serta bahwa jumlah tim erection yang direkomendasikan memang minimum.

## Struktur

| Berkas | Isi |
| --- | --- |
| `index.html` | Halaman aplikasi |
| `assets/engine.js` | Semua rumus dan solver, tanpa DOM; dipakai halaman dan tes |
| `assets/app.js` | Antarmuka: input, timeline, tabel, salin ringkasan |
| `assets/style.css` | Tampilan, termasuk mode gelap dan cetak |
| `tests/engine.test.js` | Tes terhadap contoh pedoman |
