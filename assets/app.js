// Antarmuka kalkulator. Semua rumus ada di engine.js (window.DurasiEngine).
{
  const D = window.DurasiEngine;
  const $ = (id) => document.getElementById(id);
  const KEY = 'durasi-transmisi-v1';
  const VIEWS = ['durasi', 'kebutuhan-tim', 'metodologi'];
  const TEG = ['150', '275', '500'];
  const PROD = ['survey', 'dangkal', 'dalam', 'AA', 'BB', 'CC', 'DD', 'SP', 'stringing', 'finalCheck'];
  const TIM = D.JENIS_TIM;
  const NAMA_TIM = { survey: 'survey', pondasi: 'pondasi', erection: 'erection', stringing: 'stringing', finalCheck: 'final check' };
  const NAMA_FIELD = {
    kms: 'Panjang jalur', dangkal: 'Pondasi dangkal', dalam: 'Pondasi dalam', tower: 'Tower',
    'tower.AA': 'Tower AA', 'tower.BB': 'Tower BB', 'tower.CC': 'Tower CC', 'tower.DD': 'Tower DD', 'tower.SP': 'Tower spesial',
  };

  const num = (x, d = 2) => (Number.isFinite(x) ? x.toLocaleString('id-ID', { maximumFractionDigits: d }) : '–');
  const sgn = (x) => (x < 0 ? `(−${num(-x)})` : num(x));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const tf = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  const tgl = (s) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  };
  const geser = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const selisih = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);

  const awal = () => ({
    lingkup: { nama: '', ...D.clone(D.CONTOH.lingkup), mulai: '' },
    tim: D.clone(D.CONTOH.tim),
    target: { mode: 'bulan', bulan: 18, hari: 540, tanggal: '' },
    batas: { survey: '', pondasi: '', erection: '', stringing: '', finalCheck: '' },
    params: D.clone(D.DEFAULT_PARAMS),
  });
  let state = awal();
  let view = 'durasi';
  let lastH = null;
  let lastR = null;
  let lastTg = null;
  let undoState = null;
  let toastTimer = 0;

  // ---------- state ----------
  function gabung(base, src) {
    if (!src || typeof src !== 'object') return base;
    for (const k of Object.keys(base)) {
      if (!(k in src)) continue;
      if (base[k] && typeof base[k] === 'object') gabung(base[k], src[k]);
      else if (typeof src[k] === 'string' || typeof src[k] === 'number') base[k] = src[k];
    }
    return base;
  }
  function muat() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; }
  }
  function simpan() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* penyimpanan tidak tersedia */ }
  }
  const ambil = (p) => p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), state);
  function taruh(p, v) {
    const ks = p.split('.');
    const last = ks.pop();
    ks.reduce((o, k) => o[k], state)[last] = v;
  }
  function isi() {
    for (const el of document.querySelectorAll('[data-k]')) {
      const v = ambil(el.dataset.k);
      if (el.type === 'radio') el.checked = String(v) === el.value;
      else el.value = v ?? '';
    }
    $('p-form').checked = TEG.every((v) => state.params.produktivitas[v].survey === 1);
  }
  function snapshot() { undoState = D.clone(state); }
  function toast(msg, undo = true) {
    $('toast-t').textContent = msg;
    $('b-undo').hidden = !undo || !undoState;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 7000);
  }

  // ---------- validasi ----------
  function tandai(id, pesan) {
    const el = $(id);
    if (!el) return;
    if (pesan) { el.setAttribute('aria-invalid', 'true'); el.title = pesan; }
    else { el.removeAttribute('aria-invalid'); el.removeAttribute('title'); }
  }
  function validasiParam() {
    const e = {};
    for (const v of TEG) {
      for (const k of PROD) {
        const x = state.params.produktivitas[v][k];
        if (!(typeof x === 'number' && x >= 0)) e[`p-${v}-${k}`] = 'Isi angka ≥ 0.';
      }
    }
    for (const k of Object.keys(D.DEFAULT_PARAMS.tetap)) {
      const x = state.params.tetap[k];
      const min = k === 'towerPerSection' || k === 'hariPerBulan' ? 1 : 0;
      if (!(Number.isInteger(x) && x >= min)) e['x-' + k] = `Bilangan bulat ≥ ${min}.`;
    }
    return e;
  }
  function validasiBatas() {
    const e = {};
    for (const k of TIM) {
      const x = state.batas[k];
      if (x !== '' && !(Number.isInteger(x) && x >= 1)) e['bt-' + k] = 'Kosongkan atau isi bilangan bulat ≥ 1.';
    }
    return e;
  }

  function targetHari() {
    const t = state.target;
    const hpb = state.params.tetap.hariPerBulan;
    $('w-bulan').hidden = t.mode !== 'bulan';
    $('w-hari').hidden = t.mode !== 'hari';
    $('w-tanggal').hidden = t.mode !== 'tanggal';
    if (t.mode === 'hari') {
      if (!(Number.isInteger(t.hari) && t.hari >= 1)) return { err: 'Isi target hari berupa bilangan bulat ≥ 1.' };
      return { hari: t.hari, teks: `${num(t.hari)} hari`, ket: `≈ ${num(t.hari / hpb)} bulan (${hpb} hari per bulan).` };
    }
    if (t.mode === 'tanggal') {
      const a = tgl(state.lingkup.mulai);
      const b = tgl(t.tanggal);
      if (!a) return { err: 'Isi tanggal efektif kontrak di Data proyek untuk memakai target tanggal.' };
      if (!b) return { err: 'Isi tanggal target ST 1.' };
      const hari = selisih(a, b) + 1;
      if (hari < 1) return { err: 'Tanggal target harus setelah tanggal efektif kontrak.' };
      return { hari, teks: `ST 1 paling lambat ${tf.format(b)}`, ket: `= ${num(hari)} hari kalender sejak ${tf.format(a)} (tanggal efektif = hari ke-1).` };
    }
    if (!(Number.isInteger(t.bulan) && t.bulan >= 1)) return { err: 'Isi target bulan berupa bilangan bulat ≥ 1.' };
    return { hari: t.bulan * hpb, teks: `${t.bulan} bulan`, ket: `= maksimum ${num(t.bulan * hpb)} hari kalender (${t.bulan} × ${hpb} hari).` };
  }

  // ---------- tampilan bersama ----------
  function rentang(iv) {
    if (!iv) return '';
    const [s, e] = iv;
    if (e <= s) return '–';
    const m = tgl(state.lingkup.mulai);
    return m ? `<span class="nw">${tf.format(geser(m, s))}</span> – <span class="nw">${tf.format(geser(m, e - 1))}</span>` : `<span class="nw">hari ${num(s + 1)}–${num(e)}</span>`;
  }
  const rumus = (h) => `Durasi = A + B + (C − (B − B′)) + D′ + E + F + G + H = ${[h.A, h.B, h.CBB, h.Dp, h.E, h.F, h.G, h.H].map(sgn).join(' + ')} = ${num(h.total)} hari`;
  const LEVEL = { error: 0, warn: 1, info: 2 };
  const cekHtml = (list) => list.slice().sort((a, b) => LEVEL[a.level] - LEVEL[b.level]).map((c) =>
    `<li class="${c.level}"><span class="src">${c.sumber === 'pedoman' ? 'Ketentuan pedoman' : 'Pemeriksaan tambahan'}${c.level === 'info' ? ' · info' : ''}</span>${esc(c.teks)}</li>`).join('');
  const paramDiubah = () => JSON.stringify(state.params) !== JSON.stringify(D.DEFAULT_PARAMS);

  const ro = new ResizeObserver((entries) => {
    for (const en of entries) {
      const el = en.target;
      const w = Math.round(en.contentRect.width);
      if (el._h && w !== el._w) { el._w = w; gambar(el); }
    }
  });
  function gantt(el, h, target) {
    el._h = h;
    el._t = target || 0;
    if (!el._obs) { ro.observe(el); el._obs = true; }
    gambar(el);
  }
  function gambar(el) {
    const h = el._h;
    if (!h) { el.innerHTML = ''; return; }
    const target = el._t;
    const hpb = h.L.t.hariPerBulan;
    const T = Math.max(h.total, target);
    const pc = (x) => `${((100 * x) / T).toFixed(3)}%`;
    const j = h.jadwal;
    const bar = (iv, cls, txt) => (iv[1] > iv[0] ? `<i class="g-bar ${cls}" style="left:${pc(iv[0])};width:${pc(iv[1] - iv[0])}">${txt}</i>` : '');
    const w = el.clientWidth || 640;
    const trackW = Math.max(120, w - Math.min(210, Math.max(118, 0.3 * w)) - 10);
    const lag = (iv, txt) => (iv[1] > iv[0] ? `<i class="g-lag" style="left:${pc(iv[0])};width:${pc(iv[1] - iv[0])}">${((iv[1] - iv[0]) / T) * trackW >= 46 ? `<span>${txt}</span>` : ''}</i>` : '');
    const tgt = target ? `<i class="g-tgt" style="left:${pc(target)}"></i>` : '';
    const rows = [
      ['A', 'Persiapan', `${num(h.A)} hari`, bar(j.A, '', 'A')],
      ['B', 'Pondasi', `${num(h.B)} hari`, bar(j.B, h.valid ? 'lite' : 'bad', 'B')],
      ['C', 'Erection', `${num(h.C)} hari; B′\u00a0${num(h.Bp)}, D′\u00a0${num(h.Dp)}`, lag(j.Bp, `B′ ${num(h.Bp)}`) + bar(j.C, '', 'C') + lag(j.Dp, `D′ ${num(h.Dp)}`)],
      ['D', 'Stringing', `${num(h.D)} hari`, bar(j.D, 'lite', 'D')],
      ['E', 'Final check', `${num(h.E)} hari`, bar(j.E, '', 'E')],
      ['F G', 'RLB, energize', `${num(h.F + h.G)} hari`, bar([j.F[0], j.G[1]], '', '')],
      ['H', 'ST 1', `${num(h.H)} hari`, bar(j.H, '', 'H')],
    ];
    const bulan = T / hpb;
    const step = [1, 2, 3, 6, 12, 24].find((s) => (bulan / s) * 30 <= trackW) || 24;
    let ax = '';
    for (let m = step; m * hpb <= T; m += step) ax += `<span style="left:${pc(m * hpb)}">${m}</span>`;
    el.style.setProperty('--m', pc(hpb));
    el.innerHTML = rows.map(([k, nm, d, html]) =>
      `<div class="g-row"><div class="g-lab"><b>${k}</b> ${nm}<small>${d}</small></div><div class="g-trk">${html}${tgt}</div></div>`).join('') +
      `<div class="g-row g-ax"><div class="g-lab">bulan ke-</div><div class="g-trk">${ax}</div></div>`;
  }

  // ---------- Metode 1: hitung durasi ----------
  function efek(h) {
    const rows = TIM.map((k) => {
      const h2 = D.hitungDurasi(state.lingkup, { ...h.tim, [k]: h.tim[k] + 1 }, state.params);
      const baru = h2.cek.filter((c) => c.level !== 'info' && !h.cek.some((x) => x.kode === c.kode));
      const syarat = baru.map((c) => (c.kode === 'p2e' ? `butuh ≥ ${h2.minimal.pondasiPedoman} tim pondasi`
        : c.kode === 'str' ? `butuh ≥ ${h2.minimal.stringing} tim stringing`
          : c.kode === 'cbb' ? `butuh ≥ ${h2.minimal.pondasiPedoman} tim pondasi` : 'memicu catatan baru'));
      return { k, d: h.total - h2.total, syarat: [...new Set(syarat)] };
    });
    const max = Math.max(1, ...rows.map((r) => r.d));
    return rows.map((r) => `<div><span>Tim ${NAMA_TIM[r.k]} ${h.tim[r.k]} → ${h.tim[r.k] + 1}</span><p>${r.d > 0
      ? `<i style="width:${((60 * r.d) / max).toFixed(1)}%"></i><em>−${num(r.d)} hari${r.syarat.length ? ', ' + r.syarat.join(', ') : ''}</em>`
      : `<em>tidak mengubah total${r.syarat.length ? ', ' + r.syarat.join(', ') : ''}</em>`}</p></div>`).join('');
  }

  function tabelRinci(h) {
    const L = h.L;
    const p = L.p;
    const t = L.t;
    const n = h.tim;
    const j = h.jadwal;
    const sukuB = [L.Nd > 0 ? `(${num(L.Nd)} / ${n.pondasi}) × ${num(p.dangkal)}` : '', L.Nb > 0 ? `(${num(L.Nb)} / ${n.pondasi}) × ${num(p.dalam)}` : ''].filter(Boolean);
    const sukuC = D.TIPE_TOWER.filter((k) => L.tower[k] > 0).map((k) => `(${num(L.tower[k])} / ${n.erection}) × ${num(p[k])}`);
    const rows = [
      ['A', 'Pekerjaan persiapan', `KOM ${t.kom} + mobilisasi ${t.mobilisasi} + recheck survey ⌈${num(L.N)} × ${num(p.survey)} / ${n.survey}⌉ = ${h.survey} + approval drawing ${t.approval}`, h.A, j.A],
      ['B', 'Pondasi termasuk langsir', sukuB.length ? `⌈${sukuB.join(' + ')}⌉ = ⌈${num(L.kerja.pondasi / n.pondasi)}⌉` : 'Tidak ada pondasi', h.B, j.B],
      ['B′', 'Jeda fabrikasi dan mobilisasi tower', 'Nilai tetap, dihitung sejak pondasi mulai', h.Bp, j.Bp],
      ['C', 'Erection termasuk langsir', `⌈${sukuC.join(' + ')}⌉ = ⌈${num(L.kerja.erection / n.erection)}⌉`, h.C, j.C],
      ['C − (B − B′)', 'Erection setelah pondasi selesai', `${num(h.C)} − (${num(h.B)} − ${num(h.Bp)})`, h.CBB, null],
      ['D', 'Stringing total, informasi', `⌈(${num(L.N)} / ${t.towerPerSection}) / ${n.stringing} × ${num(p.stringing)}⌉ = ⌈${num(L.kerja.stringing / n.stringing)}⌉`, h.D, j.D],
      ['D′', 'Sisa stringing setelah erection', `1 section × ${num(p.stringing)} hari, berapa pun jumlah tim`, h.Dp, j.Dp],
      ['E', 'Final check', `⌈(${num(L.N)} / ${t.towerPerSection}) / ${n.finalCheck} × ${num(p.finalCheck)}⌉ = ⌈${num(L.kerja.finalCheck / n.finalCheck)}⌉`, h.E, j.E],
      ['F', 'Rekomendasi Laik Bertegangan', 'Nilai tetap', h.F, j.F],
      ['G', 'Energize', 'Nilai tetap', h.G, j.G],
      ['H', 'Penerbitan ST 1', 'Nilai tetap', h.H, j.H],
    ];
    return '<thead><tr><th>Kode</th><th>Item pekerjaan</th><th>Perhitungan</th><th class="n">Hari</th><th>Jadwal</th></tr></thead><tbody>' +
      rows.map(([k, nm, c, v, iv]) => `<tr><td>${k}</td><td>${nm}</td><td class="calc">${c}</td><td class="n">${sgn(v)}</td><td>${rentang(iv)}</td></tr>`).join('') +
      `<tr class="tot"><td>Total</td><td>Durasi konstruksi</td><td class="calc">A + B + (C − (B − B′)) + D′ + E + F + G + H; ${num(h.total)} / ${t.hariPerBulan} = ${num(h.bulanDesimal)} → ${h.bulan} bulan</td><td class="n">${num(h.total)}</td><td>${rentang([0, h.total])}</td></tr></tbody>`;
  }

  function render1(h) {
    $('r1-hari').textContent = h ? num(h.total) : '–';
    $('r1-bulan').textContent = h ? num(h.bulan) : '–';
    gantt($('r1-gantt'), h);
    if (!h) {
      for (const id of ['r1-meta', 'r1-status', 'r1-formula', 'r1-cek', 'r1-eff', 'r1-tabel']) $(id).innerHTML = '';
      return;
    }
    const L = h.L;
    const m = tgl(state.lingkup.mulai);
    let meta = `${num(h.bulanDesimal)} bulan dibulatkan ke atas · ${D.TEGANGAN[state.lingkup.tegangan]} · ${num(L.N)} tower · ${num(L.Nf)} tapak`;
    if (m) meta += ` · mulai ${tf.format(m)}, energize ${tf.format(geser(m, h.jadwal.G[1] - 1))}, ST 1 ${tf.format(geser(m, h.total - 1))}`;
    if (paramDiubah()) meta += ' · parameter diubah dari nilai pedoman';
    $('r1-meta').textContent = meta;
    const nErr = h.cek.filter((c) => c.level === 'error').length;
    const nWarn = h.cek.filter((c) => c.level === 'warn').length;
    const st = $('r1-status');
    st.className = 'status ' + (nErr || nWarn ? 'bad' : 'ok');
    st.textContent = nErr ? 'Tidak valid: lihat catatan di bawah timeline.'
      : nWarn ? `Perlu perhatian: ${nWarn} catatan di bawah timeline.`
        : `Memenuhi ketentuan pedoman dengan minimal ${TIM.map((k) => `${h.tim[k]} tim ${NAMA_TIM[k]}`).join(', ')}.`;
    $('r1-formula').textContent = rumus(h);
    $('r1-cek').innerHTML = cekHtml(h.cek);
    $('r1-eff').innerHTML = efek(h);
    $('r1-tabel').innerHTML = tabelRinci(h);
  }

  // ---------- Metode 2: hitung kebutuhan tim ----------
  function render2(r, tg) {
    $('r2-target').textContent = tg && !tg.err ? `Target ${tg.teks}: maksimum ${num(tg.hari)} hari kalender.` : '';
    const ok = $('r2-ok');
    const no = $('r2-no');
    if (!r || !r.layak) {
      ok.hidden = true;
      gantt($('r2-gantt'), null);
      if (!r) {
        no.hidden = !(tg && tg.err);
        no.innerHTML = tg && tg.err ? `<p>${esc(tg.err)}</p>` : '';
        return;
      }
      const c = r.tercepat;
      no.hidden = false;
      no.innerHTML = `<h2>Target ${num(r.targetHari)} hari tidak tercapai</h2>` +
        `<p>Komponen yang tidak bergantung jumlah tim (kick off, mobilisasi, approval drawing, jeda B′, sisa stringing D′, RLB, energize, ST 1) saja sudah <b>${num(r.tetap)} hari</b>.</p>` +
        (c ? `<p>Durasi tercepat dengan batas tim saat ini: <b>${num(c.total)} hari (${c.bulan} bulan)</b>, dengan ${c.erection} tim erection serta tim survey dan final check sebanyak mungkin. Longgarkan target atau batas tim.</p>`
          : '<p>Batas tim pondasi atau stringing terlalu kecil untuk berapa pun jumlah tim erection. Longgarkan batas tim.</p>');
      return;
    }
    ok.hidden = false;
    no.hidden = true;
    const s = r.rekomendasi;
    const h = s.hasil;
    const why = {
      erection: 'paling sedikit agar target tercapai',
      pondasi: s.alasanPondasi,
      stringing: 'agar stringing mengimbangi erection',
      survey: 'paling sedikit untuk sisa waktu',
      finalCheck: 'paling sedikit untuk sisa waktu',
    };
    $('r2-tim').innerHTML = ['erection', 'pondasi', 'stringing', 'survey', 'finalCheck'].map((k) =>
      `<div><span class="n">${num(s.tim[k])}</span><span class="k">${NAMA_TIM[k][0].toUpperCase() + NAMA_TIM[k].slice(1)}</span><span class="w">${why[k]}</span></div>`).join('');
    $('r2-status').className = 'status ok';
    $('r2-status').textContent = `Durasi hasil ${num(h.total)} hari (${h.bulan} bulan), ${s.sisa > 0 ? `${num(s.sisa)} hari lebih cepat dari target` : 'tepat sama dengan target'}. Garis merah pada timeline adalah target.`;
    $('r2-formula').textContent = rumus(h);
    gantt($('r2-gantt'), h, r.targetHari);
    $('r2-alt').innerHTML = '<thead><tr><th class="n">Erection</th><th class="n">Pondasi</th><th class="n">Stringing</th><th class="n">Survey</th><th class="n">Final check</th><th class="n">Durasi</th><th class="n">Bulan</th><th>Pakai</th></tr></thead><tbody>' +
      r.alternatif.map((a, i) => `<tr class="${i ? '' : 'rec'}"><td class="n">${a.tim.erection}</td><td class="n">${a.tim.pondasi}</td><td class="n">${a.tim.stringing}</td><td class="n">${a.tim.survey}</td><td class="n">${a.tim.finalCheck}</td><td class="n">${num(a.hasil.total)} hari</td><td class="n">${a.hasil.bulan}</td><td><button type="button" data-pakai="${i}">Pakai</button></td></tr>`).join('') +
      '</tbody>';
    $('r2-cek').innerHTML = cekHtml(h.cek.filter((c) => c.level === 'info'));
  }

  // ---------- ringkasan untuk disalin ----------
  function teksLingkup(L) {
    const l = state.lingkup;
    return [
      `${D.TEGANGAN[l.tegangan]}${l.nama ? ' · ' + l.nama : ''}`,
      L.kms ? `Panjang jalur\t${num(L.kms)} kms\t${num(L.kmr)} kmr` : null,
      `Pondasi dangkal / dalam\t${L.Nd} / ${L.Nb} tapak`,
      `Tower AA / BB / CC / DD / spesial\t${D.TIPE_TOWER.map((k) => L.tower[k]).join(' / ')}\t${L.N} tower`,
    ];
  }
  function teksHasil(h) {
    const m = tgl(state.lingkup.mulai);
    return [
      `Tim survey / pondasi / erection / stringing / final check\t${TIM.map((k) => h.tim[k]).join(' / ')}`,
      `A + B + (C − (B − B′)) + D′ + E + F + G + H\t${[h.A, h.B, h.CBB, h.Dp, h.E, h.F, h.G, h.H].map(sgn).join(' + ')}`,
      `Durasi konstruksi\t${h.total} hari\t${h.bulan} bulan`,
      m ? `Jadwal\tmulai ${tf.format(m)}\tenergize ${tf.format(geser(m, h.jadwal.G[1] - 1))}\tST 1 ${tf.format(geser(m, h.total - 1))}` : null,
      ...h.cek.filter((c) => c.level !== 'info').map((c) => `Catatan\t${c.teks}`),
      `Acuan: Pedoman Penyusunan Durasi Konstruksi Pembangunan Saluran Transmisi (2022); recheck survey ${num(h.L.p.survey)} hari/tower/tim${paramDiubah() ? '; parameter diubah dari nilai pedoman' : ''}.`,
    ];
  }
  async function salin(teks) {
    try {
      await navigator.clipboard.writeText(teks);
      toast('Ringkasan disalin. Tempel ke Excel atau dokumen.', false);
    } catch {
      const d = $('dlg');
      $('dlg-t').value = teks;
      try { d.showModal(); } catch { d.setAttribute('open', ''); }
      $('dlg-t').select();
    }
  }

  // ---------- alur utama ----------
  function turunan() {
    const l = state.lingkup;
    const int = (x) => (Number.isInteger(x) && x >= 0 ? x : 0);
    const N = D.TIPE_TOWER.reduce((s, k) => s + int(l.tower[k]), 0);
    const Nf = int(l.dangkal) + int(l.dalam);
    const kms = Number(l.kms);
    const tps = state.params.tetap.towerPerSection > 0 ? state.params.tetap.towerPerSection : 25;
    $('d-kms').innerHTML = kms > 0
      ? `= <b>${num(kms / 2)}</b> kmr (2 CCT)${N > 1 ? ` · span rata-rata ≈ <b>${num((kms / 2) * 1000 / (N - 1), 0)}</b> m` : ''}. Tidak memengaruhi durasi.`
      : 'Opsional: durasi dihitung dari jumlah tower dan pondasi.';
    $('d-pondasi').innerHTML = `Jumlah <b>${num(Nf)}</b> tapak${N && Nf !== N ? ` · tidak sama dengan jumlah tower (${num(N)})` : ''}`;
    $('d-tower').innerHTML = `Jumlah <b>${num(N)}</b> tower · <b>${num(N / tps)}</b> section @ ${tps} tower`;
  }

  function ringkasBawah() {
    const s = $('sum');
    if (view === 'kebutuhan-tim') {
      s.innerHTML = lastR && lastR.layak
        ? `<b>${lastR.rekomendasi.tim.erection} tim erection</b><span>${TIM.filter((k) => k !== 'erection').map((k) => `${lastR.rekomendasi.tim[k]} ${NAMA_TIM[k]}`).join(' · ')} → ${num(lastR.rekomendasi.hasil.total)} hari</span>`
        : lastR ? '<b>Target tidak tercapai</b><span>lihat penjelasan</span>' : '<b>Periksa isian</b>';
    } else {
      s.innerHTML = lastH ? `<b>${num(lastH.total)} hari · ${lastH.bulan} bulan</b><span>lihat timeline dan rincian</span>` : '<b>Periksa isian</b>';
    }
  }

  function hitung() {
    const eL = D.validasiLingkup(state.lingkup);
    const eT = D.validasiTim(state.tim);
    const eP = validasiParam();
    const eB = validasiBatas();
    for (const k of ['kms', 'dangkal', 'dalam']) tandai('l-' + k, eL[k]);
    for (const k of D.TIPE_TOWER) tandai('l-' + k, eL['tower.' + k]);
    for (const k of TIM) tandai('tim-' + k, eT[k]);
    for (const p of document.querySelectorAll('[id^="p-1"],[id^="p-2"],[id^="p-5"],[id^="x-"]')) tandai(p.id, eP[p.id]);
    for (const k of TIM) tandai('bt-' + k, eB['bt-' + k]);
    turunan();

    const okL = !Object.keys(eL).length;
    const okP = !Object.keys(eP).length;
    const okT = !Object.keys(eT).length;
    const pesan = [];
    if (!okL) pesan.push('Periksa data proyek: ' + Object.keys(eL).map((k) => `${NAMA_FIELD[k] || k} (${eL[k].replace(/\.$/, '').toLowerCase()})`).join(', ') + '.');
    if (!okP) pesan.push('Ada parameter yang tidak valid di tab Parameter & metodologi.');
    if (view === 'durasi' && !okT) pesan.push('Jumlah setiap tim harus bilangan bulat ≥ 1.');
    if (view === 'kebutuhan-tim' && Object.keys(eB).length) pesan.push('Batas maksimum tim harus kosong atau bilangan bulat ≥ 1.');
    $('r-err').hidden = !pesan.length;
    $('r-err').textContent = pesan.join(' ');

    lastH = okL && okP && okT ? D.hitungDurasi(state.lingkup, state.tim, state.params) : null;
    render1(lastH);

    lastTg = targetHari();
    $('d-target').textContent = lastTg.err || lastTg.ket;
    lastR = okL && okP && !lastTg.err && !Object.keys(eB).length ? D.cariTim(state.lingkup, lastTg.hari, state.params, state.batas) : null;
    render2(lastR, lastTg);

    ringkasBawah();
    simpan();
  }

  function setView() {
    const v = location.hash.slice(1);
    if (VIEWS.includes(v)) view = v;
    for (const el of document.querySelectorAll('[data-v]')) el.hidden = el.dataset.v !== view;
    $('app').hidden = view === 'metodologi';
    for (const k of VIEWS) {
      const a = $('tab-' + k);
      if (k === view) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
  }

  function verifikasi() {
    const rows = TEG.map((v) => {
      const l = { ...D.clone(D.CONTOH.lingkup), tegangan: v };
      const h = D.hitungDurasi(l, D.CONTOH.tim, D.DEFAULT_PARAMS);
      const p1 = D.clone(D.DEFAULT_PARAMS);
      p1.produktivitas[v].survey = 1;
      const h1 = D.hitungDurasi(l, D.CONTOH.tim, p1);
      const doc = D.CONTOH.dokumen[v];
      const sama1 = h.total === doc.total && h.bulan === doc.bulan && [h.A, h.B, h.CBB, h.Dp, h.E, h.F, h.G, h.H].join() === doc.rincian.join();
      const sama2 = h1.total === doc.formTotal && h1.bulan === doc.formBulan;
      const tanda = (ok) => `<span class="${ok ? 'ok-mark' : 'no-mark'}">${ok ? 'sama' : 'berbeda'}</span>`;
      return `<tr><td>${D.TEGANGAN[v]}</td><td>${doc.rincian.join(' + ')} = ${doc.total} hari, ${doc.bulan} bulan</td><td>${[h.A, h.B, h.CBB, h.Dp, h.E, h.F, h.G, h.H].join(' + ')} = ${h.total} hari, ${h.bulan} bulan ${tanda(sama1)}</td><td>${doc.formTotal} hari, ${doc.formBulan} bulan</td><td>${h1.total} hari, ${h1.bulan} bulan ${tanda(sama2)}</td></tr>`;
    }).join('');
    $('t-verif').innerHTML = `<thead><tr><th>Tegangan</th><th>Rincian di pedoman</th><th>Aplikasi, survey 0,25</th><th>Form Hasil di pedoman</th><th>Aplikasi, survey 1</th></tr></thead><tbody>${rows}</tbody>`;
  }

  // ---------- kejadian ----------
  function onInput(ev) {
    const el = ev.target;
    if (!el.dataset || !el.dataset.k) return;
    let v = el.value;
    if (el.type === 'number') v = v === '' ? '' : Number(v);
    taruh(el.dataset.k, v);
    if (el.dataset.k.endsWith('.survey')) $('p-form').checked = TEG.every((t) => state.params.produktivitas[t].survey === 1);
    hitung();
  }
  document.addEventListener('input', onInput);
  document.addEventListener('change', onInput);

  function pakaiTim(tim, pesan) {
    snapshot();
    state.tim = { ...tim };
    isi();
    location.hash = 'durasi';
    setView();
    hitung();
    toast(pesan);
    $('hasil').scrollIntoView({ block: 'start' });
  }

  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.step) {
      const p = b.dataset.step;
      const c = Number(ambil(p));
      taruh(p, Math.max(1, (Number.isFinite(c) ? Math.round(c) : 0) + Number(b.dataset.d)));
      document.querySelector(`[data-k="${p}"]`).value = ambil(p);
      hitung();
      return;
    }
    if (b.dataset.pakai != null) {
      const a = lastR && lastR.alternatif[Number(b.dataset.pakai)];
      if (a) pakaiTim(a.tim, `Kombinasi ${a.tim.erection} tim erection dipakai di Hitung durasi.`);
      return;
    }
    switch (b.id) {
      case 'b-contoh':
        snapshot();
        state.lingkup = { ...state.lingkup, ...D.clone(D.CONTOH.lingkup), tegangan: state.lingkup.tegangan };
        state.tim = D.clone(D.CONTOH.tim);
        isi(); hitung();
        toast('Contoh pedoman dimuat: 99 tower, 64,64 kms.');
        break;
      case 'b-kosong':
        snapshot();
        state.lingkup = { ...state.lingkup, nama: '', kms: '', dangkal: 0, dalam: 0, tower: { AA: 0, BB: 0, CC: 0, DD: 0, SP: 0 } };
        isi(); hitung();
        toast('Data proyek dikosongkan.');
        $('l-kms').focus();
        break;
      case 'b-reset':
        snapshot();
        state.params = D.clone(D.DEFAULT_PARAMS);
        isi(); hitung();
        toast('Parameter dikembalikan ke nilai pedoman.');
        break;
      case 'b-undo':
        if (undoState) { state = undoState; undoState = null; isi(); hitung(); }
        $('toast').hidden = true;
        break;
      case 'b-terapkan':
        if (lastR && lastR.layak) pakaiTim(lastR.rekomendasi.tim, 'Tim minimum dipakai di Hitung durasi.');
        break;
      case 'b-salin1':
        if (lastH) salin([...teksLingkup(lastH.L), ...teksHasil(lastH)].filter(Boolean).join('\n'));
        break;
      case 'b-salin2':
        if (lastR && lastR.layak) {
          salin([...teksLingkup(lastR.L), `Target\t${lastTg.teks}\tmaks. ${lastR.targetHari} hari`, 'Tim minimum yang dibutuhkan', ...teksHasil(lastR.rekomendasi.hasil)].filter(Boolean).join('\n'));
        }
        break;
      case 'b-cetak1':
        window.print();
        break;
      case 'sum':
        $('hasil').scrollIntoView({ block: 'start' });
        break;
      default:
    }
  });

  $('p-form').addEventListener('change', (ev) => {
    snapshot();
    for (const v of TEG) state.params.produktivitas[v].survey = ev.target.checked ? 1 : D.DEFAULT_PARAMS.produktivitas[v].survey;
    isi(); hitung();
    toast(ev.target.checked ? 'Recheck survey memakai 1 hari/tower/tim seperti Form Hasil pedoman.' : 'Recheck survey kembali 0,25 hari/tower/tim sesuai tabel.');
  });

  window.addEventListener('hashchange', () => { setView(); hitung(); });

  let bisaCetak = false;
  try { bisaCetak = window.self === window.top; } catch { bisaCetak = false; }
  $('b-cetak1').hidden = !bisaCetak;

  function start(data) {
    const simpanan = data && data.lingkup ? data : muat();
    state = gabung(awal(), simpanan);
    isi();
    verifikasi();
    setView();
    hitung();
  }
  window.claude?.hot?.snapshot?.(() => state);
  if (window.claude?.hot?.ready) window.claude.hot.ready(start);
  else start(window.claude?.hot?.data ?? {});
}
