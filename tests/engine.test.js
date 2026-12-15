// Jalankan: npm test  (atau: node --test)
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../assets/engine.js');

const { CONTOH, DEFAULT_PARAMS } = D;
const lingkup = (teg) => ({ ...D.clone(CONTOH.lingkup), tegangan: teg });

test('contoh pedoman: rincian A..H dan total sama persis dengan hal. 22–24', () => {
  for (const teg of ['150', '275', '500']) {
    const h = D.hitungDurasi(lingkup(teg), CONTOH.tim, DEFAULT_PARAMS);
    const doc = CONTOH.dokumen[teg];
    assert.deepEqual([h.A, h.B, h.CBB, h.Dp, h.E, h.F, h.G, h.H], doc.rincian, `rincian ${teg} kV`);
    assert.equal(h.total, doc.total, `total ${teg} kV`);
    assert.equal(h.bulan, doc.bulan, `bulan ${teg} kV`);
    assert.equal(h.valid, true);
  }
});

test('contoh pedoman: angka "Form Hasil" (Gambar 3/5/7) muncul bila survey = 1 hari/tower/tim', () => {
  for (const teg of ['150', '275', '500']) {
    const p = D.clone(DEFAULT_PARAMS);
    p.produktivitas[teg].survey = 1;
    const h = D.hitungDurasi(lingkup(teg), CONTOH.tim, p);
    assert.equal(h.A, 53);
    assert.equal(h.total, CONTOH.dokumen[teg].formTotal);
    assert.equal(h.bulan, CONTOH.dokumen[teg].formBulan);
  }
});

test('nilai antara contoh SUTT 150 kV', () => {
  const h = D.hitungDurasi(lingkup('150'), CONTOH.tim, DEFAULT_PARAMS);
  assert.equal(h.survey, 7); // ⌈99 × 0,25 / 4⌉
  assert.equal(h.B, 324); // ⌈80/11×35 + 19/11×40⌉ = ⌈323,64⌉
  assert.equal(h.C, 265); // ⌈264,8⌉
  assert.equal(h.D, 119); // ⌈3,96/2 × 60⌉
  assert.equal(h.L.kmr, 32.32);
  assert.equal(h.L.K, 4);
  assert.equal(h.jadwal.H[1], h.total);
  assert.deepEqual(h.cek.filter((c) => c.level !== 'info'), []);
});

test('pembulatan tahan galat floating point (C 275 kV tepat 390)', () => {
  const h = D.hitungDurasi(lingkup('275'), CONTOH.tim, DEFAULT_PARAMS);
  assert.equal(h.C, 390);
});

test('tim pondasi tidak mengubah total selama C − (B − B′) ≥ 0', () => {
  const a = D.hitungDurasi(lingkup('150'), CONTOH.tim, DEFAULT_PARAMS);
  const b = D.hitungDurasi(lingkup('150'), { ...CONTOH.tim, pondasi: 30 }, DEFAULT_PARAMS);
  assert.equal(a.total, b.total);
});

test('C − (B − B′) negatif ditandai error dan menyarankan tim pondasi', () => {
  const h = D.hitungDurasi(lingkup('150'), { ...CONTOH.tim, pondasi: 2, erection: 10 }, DEFAULT_PARAMS);
  assert.equal(h.valid, false);
  const c = h.cek.find((x) => x.kode === 'cbb');
  assert.ok(c && c.level === 'error');
  const ok = D.hitungDurasi(lingkup('150'), { ...CONTOH.tim, pondasi: h.minimal.pondasiPedoman, erection: 10 }, DEFAULT_PARAMS);
  assert.equal(ok.valid, true);
  assert.equal(ok.cek.some((x) => x.kode === 'p2e'), false);
});

test('aturan tim pondasi ≥ 2 × tim erection', () => {
  const h = D.hitungDurasi(lingkup('150'), { ...CONTOH.tim, pondasi: 9 }, DEFAULT_PARAMS);
  assert.ok(h.cek.some((x) => x.kode === 'p2e'));
});

test('pemeriksaan tambahan: stringing tidak mengimbangi erection', () => {
  // 50 tower AA, 10 tim erection → C = 60 hari; 1 tim stringing → D = 120 hari > C.
  const l = { tegangan: '150', kms: '', dangkal: 50, dalam: 0, tower: { AA: 50, BB: 0, CC: 0, DD: 0, SP: 0 } };
  const h = D.hitungDurasi(l, { survey: 2, pondasi: 20, erection: 10, stringing: 1, finalCheck: 1 }, DEFAULT_PARAMS);
  assert.equal(h.C, 60);
  assert.equal(h.D, 120);
  assert.ok(h.cek.some((x) => x.kode === 'str'));
  assert.equal(h.minimal.stringing, 2);
});

test('validasi input', () => {
  assert.deepEqual(D.validasiLingkup(CONTOH.lingkup), {});
  assert.ok(D.validasiLingkup({ ...CONTOH.lingkup, tower: { AA: 0, BB: 0, CC: 0, DD: 0, SP: 0 } }).tower);
  assert.ok(D.validasiLingkup({ ...CONTOH.lingkup, dangkal: 2.5 }).dangkal);
  assert.ok(D.validasiTim({ ...CONTOH.tim, erection: 0 }).erection);
  assert.deepEqual(D.validasiTim(CONTOH.tim), {});
});

test('metode 2: target 18 bulan (540 hari) untuk contoh SUTT 150 kV', () => {
  const r = D.cariTim(lingkup('150'), 540, DEFAULT_PARAMS);
  assert.equal(r.layak, true);
  assert.equal(r.tetap, 224);
  assert.deepEqual(r.rekomendasi.tim, { survey: 1, pondasi: 10, erection: 5, stringing: 1, finalCheck: 2 });
  assert.equal(r.rekomendasi.hasil.total, 530);
  assert.equal(r.rekomendasi.hasil.valid, true);
  // 4 tim erection tidak cukup: ⌈1324/4⌉ = 331 → 224 + 331 + survey + E > 540
  const h4 = D.hitungDurasi(lingkup('150'), { survey: 99, pondasi: 8, erection: 4, stringing: 4, finalCheck: 4 }, DEFAULT_PARAMS);
  assert.ok(h4.total > 540);
});

test('metode 2: setiap solusi memenuhi target dan lolos semua pemeriksaan', () => {
  for (const teg of ['150', '275', '500']) {
    for (const bulan of [12, 15, 18, 22, 27, 36]) {
      const target = bulan * 30;
      const r = D.cariTim(lingkup(teg), target, DEFAULT_PARAMS);
      for (const s of r.alternatif) {
        assert.ok(s.hasil.total <= target, `${teg} kV ${bulan} bln: ${s.hasil.total} > ${target}`);
        assert.equal(s.hasil.valid, true);
        assert.deepEqual(s.hasil.cek.filter((c) => c.level !== 'info'), [], `${teg} kV ${bulan} bln`);
      }
      // Tim erection rekomendasi adalah yang paling sedikit: satu tim lebih sedikit tidak cukup.
      if (r.layak && r.rekomendasi.tim.erection > 1) {
        const e = r.rekomendasi.tim.erection - 1;
        const L = D.ringkas(lingkup(teg), DEFAULT_PARAMS);
        const C = D.up(L.kerja.erection / e);
        const tercepatDenganE = r.tetap + C + D.up(L.kerja.survey / L.N) + D.up(L.kerja.finalCheck / L.K);
        assert.ok(tercepatDenganE > target, `${teg} kV ${bulan} bln: e=${e} seharusnya cukup`);
      }
    }
  }
});

test('metode 2: target terlalu pendek → tidak layak, dengan durasi tercepat', () => {
  const r = D.cariTim(lingkup('500'), 200, DEFAULT_PARAMS);
  assert.equal(r.layak, false);
  assert.ok(r.tercepat.total > 200);
  assert.ok(r.tercepat.total >= r.tetap);
});

test('metode 2: batas maksimum tim dihormati', () => {
  const r = D.cariTim(lingkup('150'), 540, DEFAULT_PARAMS, { erection: 4 });
  assert.equal(r.layak, false);
  assert.equal(r.tercepat.erection, 4);
  const r2 = D.cariTim(lingkup('150'), 600, DEFAULT_PARAMS, { erection: 4, survey: 2 });
  assert.equal(r2.layak, true);
  assert.ok(r2.rekomendasi.tim.erection <= 4 && r2.rekomendasi.tim.survey <= 2);
});
