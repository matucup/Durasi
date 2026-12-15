/*
 * Mesin hitung durasi konstruksi pembangunan saluran transmisi (SUTT/SUTET 2 CCT).
 *
 * Sumber: Pedoman Penyusunan Durasi Konstruksi Pembangunan Saluran Transmisi,
 * Direktorat Manajemen Proyek dan EBT, 2022 (DOK REV 0), Bab II.
 *
 *   Durasi = A + B + (C − (B − B′)) + D′ + E + F + G + H
 *
 * Komponen survey, B, C, D dan E dibulatkan ke atas ke hari penuh, sama seperti
 * contoh perhitungan pedoman (hal. 22–24). Bulan = ⌈hari / 30⌉.
 *
 * Berkas ini tidak menyentuh DOM: dipakai halaman (window.DurasiEngine) dan tes Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DurasiEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const EPS = 1e-9;
  const TIPE_TOWER = ['AA', 'BB', 'CC', 'DD', 'SP'];
  const JENIS_TIM = ['survey', 'pondasi', 'erection', 'stringing', 'finalCheck'];

  const TEGANGAN = {
    150: 'SUTT 150 kV 2 CCT',
    275: 'SUTET 275 kV 2 CCT',
    500: 'SUTET 500 kV 2 CCT',
  };

  // Tabel 3, 4, 5 (produktivitas tim kerja) dan Tabel 6 (durasi tetap) pedoman.
  // survey: hari/tower/tim · dangkal, dalam: hari/pondasi/tim · AA..SP: hari/tower/tim
  // stringing, finalCheck: hari/section/tim
  const DEFAULT_PARAMS = {
    produktivitas: {
      150: { survey: 0.25, dangkal: 35, dalam: 40, AA: 12, BB: 14, CC: 16, DD: 20, SP: 30, stringing: 60, finalCheck: 8 },
      275: { survey: 0.25, dangkal: 40, dalam: 50, AA: 18, BB: 20, CC: 24, DD: 27, SP: 35, stringing: 60, finalCheck: 8 },
      500: { survey: 0.25, dangkal: 45, dalam: 65, AA: 24, BB: 27, CC: 33, DD: 34, SP: 40, stringing: 60, finalCheck: 8 },
    },
    tetap: {
      kom: 1, // Kick off meeting
      mobilisasi: 7, // Mobilisasi tenaga kerja
      approval: 20, // Approval drawing
      jeda: 120, // B′: jeda fabrikasi & mobilisasi tower sejak pondasi dimulai
      rlb: 1, // F
      energize: 1, // G
      st1: 14, // H
      towerPerSection: 25,
      hariPerBulan: 30,
    },
  };

  // Contoh kasus pedoman (hal. 21–25): SUTT/SUTET AB-CD, 64,64 kms, 99 tower.
  const CONTOH = {
    lingkup: { tegangan: '150', kms: 64.64, dangkal: 80, dalam: 19, tower: { AA: 52, BB: 30, CC: 15, DD: 2, SP: 0 } },
    tim: { survey: 4, pondasi: 11, erection: 5, stringing: 2, finalCheck: 2 },
    // Angka yang tercetak di pedoman: baris rincian [A, B, C−(B−B′), D′, E, F, G, H]
    // dan kotak "Form Hasil" (Gambar 3, 5, 7).
    dokumen: {
      150: { rincian: [35, 324, 61, 60, 16, 1, 1, 14], total: 512, bulan: 18, formTotal: 530, formBulan: 18 },
      275: { rincian: [35, 378, 132, 60, 16, 1, 1, 14], total: 637, bulan: 22, formTotal: 655, formBulan: 22 },
      500: { rincian: [35, 440, 205, 60, 16, 1, 1, 14], total: 772, bulan: 26, formTotal: 790, formBulan: 27 },
    },
  };

  // Pembulatan ke atas yang tahan galat floating point (390,00000000000006 → 390).
  function up(x) {
    const r = Math.ceil(x - EPS);
    return r === 0 ? 0 : r;
  }

  function clone(o) {
    return JSON.parse(JSON.stringify(o));
  }

  function bil(x) {
    const n = typeof x === 'string' ? parseFloat(x.replace(',', '.')) : Number(x);
    return Number.isFinite(n) ? n : NaN;
  }

  function bulat(x) {
    const n = bil(x);
    return Number.isInteger(n) ? n : NaN;
  }

  // Jumlah tim terkecil n ≥ 1 sehingga ⌈kerja / n⌉ ≤ batas (hari).
  function minTim(kerja, batas) {
    if (kerja <= EPS) return batas >= 0 ? 1 : Infinity;
    if (!(batas >= 1)) return Infinity;
    let n = Math.max(1, up(kerja / batas));
    while (up(kerja / n) > batas) n++;
    return n;
  }

  function validasiLingkup(l) {
    const err = {};
    if (!TEGANGAN[l.tegangan]) err.tegangan = 'Pilih tegangan.';
    if (l.kms !== '' && l.kms != null && !(bil(l.kms) >= 0)) err.kms = 'Isi angka ≥ 0 atau kosongkan.';
    for (const k of ['dangkal', 'dalam']) if (!(bulat(l[k]) >= 0)) err[k] = 'Bilangan bulat ≥ 0.';
    let n = 0;
    for (const k of TIPE_TOWER) {
      const v = bulat(l.tower[k]);
      if (!(v >= 0)) err['tower.' + k] = 'Bilangan bulat ≥ 0.';
      else n += v;
    }
    if (!Object.keys(err).some((k) => k.startsWith('tower.')) && n < 1) err.tower = 'Isi minimal 1 tower.';
    return err;
  }

  function validasiTim(t) {
    const err = {};
    for (const k of JENIS_TIM) if (!(bulat(t[k]) >= 1)) err[k] = 'Bilangan bulat ≥ 1.';
    return err;
  }

  // Besaran turunan dari lingkup pekerjaan: jumlah, section, dan beban kerja (hari·tim).
  function ringkas(lingkup, params) {
    const p = params.produktivitas[lingkup.tegangan];
    const t = params.tetap;
    const tower = {};
    let N = 0;
    for (const k of TIPE_TOWER) {
      tower[k] = bulat(lingkup.tower[k]) || 0;
      N += tower[k];
    }
    const Nd = bulat(lingkup.dangkal) || 0;
    const Nb = bulat(lingkup.dalam) || 0;
    const Nf = Nd + Nb;
    const S = N / t.towerPerSection; // section pecahan, seperti formula D dan E pedoman
    const K = Math.max(1, up(S)); // section utuh
    const kms = bil(lingkup.kms);
    const kmr = kms > 0 ? kms / 2 : null; // 2 CCT: 1 kmr = 2 kms
    return {
      p, t, tower, N, Nd, Nb, Nf, S, K, kms: kms > 0 ? kms : null, kmr,
      spanM: kmr && N > 1 ? (kmr * 1000) / (N - 1) : null,
      kerja: {
        survey: N * p.survey,
        pondasi: Nd * p.dangkal + Nb * p.dalam,
        erection: TIPE_TOWER.reduce((s, k) => s + tower[k] * p[k], 0),
        stringing: (N * p.stringing) / t.towerPerSection,
        finalCheck: (N * p.finalCheck) / t.towerPerSection,
      },
      dAksen: p.stringing, // D′ = 1 section terakhir × produktivitas stringing
    };
  }

  // Komponen yang tidak bergantung jumlah tim (hari).
  function komponenTetap(L) {
    const t = L.t;
    return t.kom + t.mobilisasi + t.approval + t.jeda + L.dAksen + t.rlb + t.energize + t.st1;
  }

  /**
   * Metode 1: durasi konstruksi dari lingkup pekerjaan dan jumlah tim.
   * @returns komponen A..H, total hari & bulan, jadwal (Gambar 1), dan hasil pemeriksaan.
   */
  function hitungDurasi(lingkup, tim, params) {
    params = params || DEFAULT_PARAMS;
    const L = ringkas(lingkup, params);
    const t = L.t;
    const w = L.kerja;
    const n = {};
    for (const k of JENIS_TIM) n[k] = bulat(tim[k]);

    const survey = up(w.survey / n.survey);
    const A = t.kom + t.mobilisasi + survey + t.approval;
    const B = L.Nf > 0 ? up(w.pondasi / n.pondasi) : 0;
    const Bp = t.jeda;
    const C = up(w.erection / n.erection);
    const CBB = C - (B - Bp);
    const D = up(w.stringing / n.stringing);
    const Dp = L.dAksen;
    const E = up(w.finalCheck / n.finalCheck);
    const F = t.rlb;
    const G = t.energize;
    const H = t.st1;
    const total = A + B + CBB + Dp + E + F + G + H; // = A + B′ + C + D′ + E + F + G + H
    const bulanDesimal = total / t.hariPerBulan;
    const bulan = up(bulanDesimal);

    // Jadwal relatif (hari ke-0, selesai eksklusif), mengikuti Gambar 1 pedoman.
    const cMulai = A + Bp;
    const cSelesai = cMulai + C;
    const dSelesai = cSelesai + Dp;
    const dMulai = Math.max(cMulai, dSelesai - D);
    const eSelesai = dSelesai + E;
    const jadwal = {
      kom: [0, t.kom],
      mobilisasi: [t.kom, t.kom + t.mobilisasi],
      survey: [t.kom + t.mobilisasi, t.kom + t.mobilisasi + survey],
      approval: [t.kom + t.mobilisasi + survey, A],
      A: [0, A],
      B: [A, A + B],
      Bp: [A, cMulai],
      C: [cMulai, cSelesai],
      Dp: [cSelesai, dSelesai],
      D: [dMulai, dSelesai],
      E: [dSelesai, eSelesai],
      F: [eSelesai, eSelesai + F],
      G: [eSelesai + F, eSelesai + F + G],
      H: [eSelesai + F + G, total],
    };

    // Pemeriksaan: "pedoman" = aturan tertulis di pedoman, "tambahan" = uji kewajaran aplikasi.
    const cek = [];
    const pValid = L.Nf > 0 ? minTim(w.pondasi, C + Bp) : 0;
    const pAturan = Math.min(2 * n.erection, L.Nf);
    const stMin = Math.min(L.K, minTim(w.stringing, C));
    if (CBB < 0) {
      cek.push({
        level: 'error', sumber: 'pedoman', kode: 'cbb',
        teks: `C − (B − B′) = ${CBB} hari (negatif): erection selesai sebelum pondasi selesai, tidak mungkin terjadi. Tambah tim pondasi menjadi minimal ${Math.max(pValid, pAturan)} tim.`,
      });
    }
    if (L.Nf > 0 && n.pondasi < pAturan) {
      cek.push({
        level: 'warn', sumber: 'pedoman', kode: 'p2e',
        teks: `Tim pondasi (${n.pondasi}) kurang dari 2 × tim erection. Pedoman meminta minimal ${pAturan} tim agar pondasi selalu siap untuk erection.`,
      });
    }
    if (n.stringing < stMin) {
      cek.push({
        level: 'warn', sumber: 'tambahan', kode: 'str',
        teks: `Stringing tidak mengimbangi erection: D = ${D} hari lebih lama dari C = ${C} hari, sehingga sisa stringing setelah erection bisa melebihi D′ = ${Dp} hari dan durasi nyata lebih panjang dari formula. Pakai minimal ${stMin} tim stringing.`,
      });
    }
    if (n.erection > L.N) {
      cek.push({
        level: 'warn', sumber: 'tambahan', kode: 'eN',
        teks: `Tim erection (${n.erection}) melebihi jumlah tower (${L.N}); formula membagi beban rata sehingga C terlalu optimis.`,
      });
    }
    if (n.finalCheck > L.K) {
      cek.push({
        level: 'warn', sumber: 'tambahan', kode: 'fK',
        teks: `Tim final check (${n.finalCheck}) melebihi jumlah section (${L.K}); E terlalu optimis.`,
      });
    }
    if (n.survey > L.N) {
      cek.push({ level: 'info', sumber: 'tambahan', kode: 'sN', teks: `Tim survey (${n.survey}) melebihi jumlah tower (${L.N}).` });
    }
    if (n.stringing > L.K) {
      cek.push({
        level: 'info', sumber: 'tambahan', kode: 'stK',
        teks: `Tim stringing (${n.stringing}) melebihi jumlah section (${L.K}); kelebihan tim tidak bisa bekerja paralel.`,
      });
    }
    if (L.Nf > 0 && n.pondasi > L.Nf) {
      cek.push({ level: 'info', sumber: 'tambahan', kode: 'pN', teks: `Tim pondasi (${n.pondasi}) melebihi jumlah pondasi (${L.Nf} tapak).` });
    }
    if (L.Nf !== L.N) {
      cek.push({
        level: 'info', sumber: 'tambahan', kode: 'nfN',
        teks: `Jumlah pondasi (${L.Nf} tapak) tidak sama dengan jumlah tower (${L.N}). Pada contoh pedoman, 1 tower = 1 tapak.`,
      });
    }

    return {
      L, tim: n, survey, A, B, Bp, C, CBB, D, Dp, E, F, G, H,
      total, bulan, bulanDesimal, jadwal, cek,
      valid: CBB >= 0,
      minimal: { pondasiValid: pValid, pondasiPedoman: Math.max(pValid, pAturan), stringing: stMin },
    };
  }

  /**
   * Metode 2: jumlah tim minimum agar durasi ≤ targetHari.
   *
   * Karena A + B + (C − (B − B′)) = A + B′ + C, total hanya bergantung pada tim survey,
   * erection dan final check; tim pondasi dan stringing ditentukan oleh syarat kelayakan.
   * Urutan prioritas: tim erection paling sedikit (sumber daya terberat), lalu tim pondasi
   * = max(syarat C − (B − B′) ≥ 0, 2 × erection), tim stringing = cukup untuk mengimbangi
   * erection, dan tim survey + final check sesedikit mungkin untuk sisa waktu.
   *
   * @param batas batas maksimum tim per jenis (opsional, kosong = tanpa batas).
   */
  function cariTim(lingkup, targetHari, params, batas) {
    params = params || DEFAULT_PARAMS;
    batas = batas || {};
    const L = ringkas(lingkup, params);
    const w = L.kerja;
    const tetap = komponenTetap(L);
    const maks = (k, fisik) => {
      const b = bulat(batas[k]);
      return b >= 1 ? Math.min(b, fisik) : fisik;
    };
    const cap = {
      survey: maks('survey', L.N),
      pondasi: L.Nf > 0 ? maks('pondasi', L.Nf) : 0,
      erection: maks('erection', L.N),
      stringing: maks('stringing', L.K),
      finalCheck: maks('finalCheck', L.K),
    };

    const solusi = [];
    let tercepat = null;
    for (let e = 1; e <= cap.erection; e++) {
      const C = up(w.erection / e);
      const pValid = L.Nf > 0 ? minTim(w.pondasi, C + L.t.jeda) : 0;
      const p = L.Nf > 0 ? Math.max(pValid, Math.min(2 * e, L.Nf)) : 0;
      if (p > cap.pondasi) continue;
      const st = Math.min(L.K, minTim(w.stringing, C));
      if (st > cap.stringing) continue;

      const cepat = tetap + C + up(w.survey / cap.survey) + up(w.finalCheck / cap.finalCheck);
      if (!tercepat || cepat < tercepat.total) tercepat = { total: cepat, erection: e };

      if (solusi.length >= 5) continue;
      const sisa = targetHari - tetap - C;
      let pilih = null;
      for (let f = 1; f <= cap.finalCheck; f++) {
        const Ef = up(w.finalCheck / f);
        const s = minTim(w.survey, sisa - Ef);
        if (s > cap.survey) continue;
        const dur = up(w.survey / s) + Ef;
        if (!pilih || s + f < pilih.s + pilih.f || (s + f === pilih.s + pilih.f && dur < pilih.dur)) pilih = { s, f, dur };
      }
      if (!pilih) continue;
      const tim = { survey: pilih.s, pondasi: p, erection: e, stringing: st, finalCheck: pilih.f };
      const hasil = hitungDurasi(lingkup, tim, params);
      const alasanPondasi = L.Nf === 0 ? 'tidak ada pondasi'
        : p === Math.min(2 * e, L.Nf) ? 'minimal 2 × tim erection (pedoman)'
          : 'agar pondasi selesai sebelum erection selesai';
      solusi.push({ tim, hasil, sisa: targetHari - hasil.total, alasanPondasi });
    }

    if (tercepat) {
      tercepat.bulan = up(tercepat.total / L.t.hariPerBulan);
    }
    return {
      targetHari, tetap, cap, L,
      layak: solusi.length > 0,
      rekomendasi: solusi[0] || null,
      alternatif: solusi,
      tercepat,
    };
  }

  return {
    TIPE_TOWER, JENIS_TIM, TEGANGAN, DEFAULT_PARAMS, CONTOH,
    up, clone, minTim, ringkas, komponenTetap,
    validasiLingkup, validasiTim, hitungDurasi, cariTim,
  };
});
