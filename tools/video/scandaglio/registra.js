// Ripresa di Scandaglio in modalità dimostrativa: avvia l'app vera con dati simulati (demo/demo.py),
// preme "Avvia monitoraggio", segue il primo giro dei test sul fondale, apre il grafico del server che rallenta,
// mostra i test, la pagina Rete, ferma la sessione e scorre il report. Salva ripresa.mp4 (30 fps a tempi reali)
// e i "segni" (marks.json) usati da scenes.json.
//
// Uso: node scandaglio/registra.js <cartella-sorgenti-scandaglio>
//      (la cartella che contiene il pacchetto "netmon", repository network-monitor al tag v1.3.0)
// Variabili facoltative: BROWSER (percorso di Chrome o Edge), FFMPEG, PYTHON
const puppeteer = require('puppeteer-core');
const { spawn, execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

const SRC = process.argv[2];
if (!SRC || !fs.existsSync(path.join(SRC, 'netmon'))) { console.error('Indica la cartella dei sorgenti di Scandaglio (quella con netmon/).'); process.exit(1); }
const PORTA = 47310;
const W = 1440, H = 900;
const OUT = path.join(__dirname, '..', 'captures', 'scandaglio');
const DATI = path.join(os.tmpdir(), 'scandaglio-demo');
const BROWSER = process.env.BROWSER || (process.platform === 'win32'
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome');
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

let server;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  fs.rmSync(DATI, { recursive: true, force: true });
  // Il ciclo del rallentamento simulato parte all'avvio del server: va avviato qui, subito prima della ripresa
  server = spawn(process.env.PYTHON || 'python3', ['-u', path.join(__dirname, 'demo', 'demo.py'), SRC, DATI, String(PORTA)], { stdio: ['ignore', 'pipe', 'inherit'] });
  const avvioServer = Date.now();
  const url = await new Promise((ok, ko) => {
    let buf = '';
    server.stdout.on('data', (d) => { buf += d; const m = buf.match(/http:\/\/127\.0\.0\.1:\d+\/\?t=[\w-]+/); if (m) ok(m[0]); });
    server.on('exit', () => ko(new Error('Il server demo si è chiuso.')));
  });
  const orologio = () => (Date.now() - avvioServer) / 1000; // secondi dall'avvio del server (fase del rallentamento)

  // La scena del fondale è WebGL: senza GPU serve SwiftShader
  const browser = await puppeteer.launch({ executablePath: BROWSER, headless: true, args: ['--hide-scrollbars', '--force-device-scale-factor=1', `--window-size=${W},${H}`,
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
    ...(process.getuid?.() === 0 ? ['--no-sandbox'] : [])] });
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  page.on('pageerror', (e) => console.error('ERRORE PAGINA:', e.message));
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('nav a[data-route="monitor"]');
  await page.evaluate(() => document.fonts.ready);
  await pausa(800);

  // Cursore visibile (le riprese headless non hanno il puntatore); va rimesso dopo ogni cambio di pagina
  let mouse = { x: 1100, y: 520 };
  const cursore = () => page.evaluate((x, y) => {
    if (document.getElementById('cursore-ripresa')) return;
    const c = document.createElement('div');
    c.id = 'cursore-ripresa';
    c.innerHTML = '<svg width="28" height="28" viewBox="0 0 28 28"><path d="M4 2 L4 22 L9.5 17 L13 25.5 L16.5 24 L13 15.8 L20.5 15.8 Z" fill="#fff" stroke="#16191c" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: 'fixed', left: '0', top: '0', zIndex: 99999, pointerEvents: 'none', transform: `translate(${x - 4}px, ${y - 2}px)`, transition: 'transform .06s linear', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.35))' });
    document.body.append(c);
    addEventListener('mousemove', (e) => { c.style.transform = `translate(${e.clientX - 4}px, ${e.clientY - 2}px)`; }, true);
    addEventListener('mousedown', () => { c.firstChild.style.transform = 'scale(.85)'; }, true);
    addEventListener('mouseup', () => { c.firstChild.style.transform = ''; }, true);
  }, mouse.x, mouse.y);
  await cursore();
  await page.mouse.move(mouse.x, mouse.y);

  // Trova un elemento per testo e gli dà un selettore stabile
  const perTesto = (sel, testo) => page.evaluate((sel, testo) => {
    const el = [...document.querySelectorAll(sel)].find((e) => e.textContent.trim().startsWith(testo) && e.offsetParent);
    if (!el) return null;
    el.setAttribute('data-ripresa', testo);
    return `[data-ripresa="${testo}"]`;
  }, sel, testo);
  const vai = async (sel, passi = 28) => {
    await page.waitForSelector(sel, { visible: true });
    const b = await (await page.$(sel)).boundingBox();
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    await page.mouse.move(x, y, { steps: passi }); mouse = { x, y };
    await pausa(300);
  };
  const premi = async (sel) => { await vai(sel); await page.click(sel); };
  // Scorre la pagina con una curva morbida fino a portare l'elemento a "margine" px dal bordo alto
  // (la rotella, con il fondale WebGL in software, sarebbe troppo lenta)
  const scorriA = (sel, margine = 24, ms = 1500) => page.evaluate((sel, m, ms) => new Promise((ok) => {
    const el = document.querySelector(sel);
    const da = scrollY, max = document.documentElement.scrollHeight - innerHeight;
    const a = Math.min(max, Math.max(0, da + el.getBoundingClientRect().top - m));
    const t0 = performance.now();
    const f = (t) => {
      const k = Math.min(1, (t - t0) / ms), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      scrollTo(0, da + (a - da) * e);
      if (k < 1) requestAnimationFrame(f); else ok();
    };
    requestAnimationFrame(f);
  }), sel, margine, ms);
  const scorriDi = (px, ms) => page.evaluate((px, ms) => new Promise((ok) => {
    const da = scrollY, t0 = performance.now();
    const f = (t) => {
      const k = Math.min(1, (t - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      scrollTo(0, da + px * e);
      if (k < 1) requestAnimationFrame(f); else ok();
    };
    requestAnimationFrame(f);
  }), px, ms);

  // Segni: il tempo di ogni evento, dall'inizio della ripresa
  const marks = [];
  let t0;
  const segna = (type, extra = {}) => { const m = { t: +((Date.now() - t0) / 1000).toFixed(2), type, ...extra }; marks.push(m); console.log(m.t, type, extra.nome || ''); };

  // Fotogrammi direttamente da Chrome, ciascuno con il suo istante: il montaggio rispetta i tempi reali
  const RAW = path.join(OUT, 'raw');
  fs.rmSync(RAW, { recursive: true, force: true }); fs.mkdirSync(RAW, { recursive: true });
  const cdp = await page.createCDPSession();
  const frames = [];
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    const f = `${String(frames.length + 1).padStart(5, '0')}.jpg`;
    frames.push({ f, ts: metadata.timestamp });
    fs.writeFileSync(path.join(RAW, f), Buffer.from(data, 'base64'));
    await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  await pausa(300);
  t0 = Date.now();
  const tsInizio = Date.now() / 1000;
  await pausa(1800);

  // 1. Avvio
  await premi(await perTesto('button', 'Avvia monitoraggio'));
  segna('avvia');
  await page.waitForSelector('#mon-scene .rotta span');
  await page.mouse.move(1180, 640, { steps: 40 }); mouse = { x: 1180, y: 640 };

  // 2. Il primo giro dei test sul fondale: un segno per ogni test che parte
  let ultima = '';
  const giroDa = Date.now();
  while (Date.now() - giroDa < 70000) {
    const cap = await page.$eval('#mon-scene .rotta span', (e) => e.textContent).catch(() => '');
    if (cap !== ultima) {
      ultima = cap;
      const m = cap.match(/«(.+)» \((\d+) di/);
      if (m) segna('test', { nome: m[1], n: +m[2] }); else if (cap) segna('rotta', { nome: cap });
      if (!m && cap && marks.some((x) => x.n === 12)) break;
    }
    await pausa(120);
  }
  segna('giro_fine');
  await pausa(4500);

  // 3. I bersagli: il server del gestionale sta rallentando (fase 40-95 s del ciclo)
  await page.mouse.move(820, 600, { steps: 20 }); mouse = { x: 820, y: 600 };
  segna('scorri_bersagli');
  await scorriA('#mon-ports', 80, 1800);
  segna('bersagli');
  await pausa(1400);
  await premi('button.port[data-index="1"]');
  segna('grafico', { orologio: +orologio().toFixed(1) });
  await pausa(600);
  await page.mouse.move(980, 640, { steps: 24 }); mouse = { x: 980, y: 640 };
  await scorriA('#mon-ports', -150, 1200);
  // Si resta sul grafico finché la latenza supera la soglia e arriva la breve interruzione (66-69 s)
  while (orologio() < 74) await pausa(200);
  segna('grafico_fine', { orologio: +orologio().toFixed(1) });

  // 4. I test diagnostici
  const testi = await perTesto('h2, h3, .panel-title, div, span', 'Test diagnostici');
  await scorriA(testi, 90, 1600);
  segna('elenco_test');
  await pausa(3800);

  // 5. La pagina Rete
  await premi('nav a[data-route="network"]');
  segna('rete');
  await pausa(1200);
  await page.mouse.move(900, 560, { steps: 30 }); mouse = { x: 900, y: 560 };
  await pausa(2600);

  // 6. Fine sessione e report
  await premi('nav a[data-route="monitor"]');
  await pausa(900);
  await page.evaluate(() => scrollTo(0, 0));
  await pausa(300);
  await premi(await perTesto('button', 'Ferma'));
  segna('ferma');
  const apri = await (async () => { for (;;) { const s = await perTesto('a.btn', 'Apri il report'); if (s) return s; await pausa(200); } })();
  await pausa(1200);
  await page.$eval(apri, (a) => a.removeAttribute('target'));
  await vai(apri);
  await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.click(apri)]);
  await cursore();
  await page.evaluate(() => document.fonts.ready);
  segna('report');
  await pausa(2400);
  await page.mouse.move(820, 560, { steps: 24 }); mouse = { x: 820, y: 560 };
  segna('scorri_report');
  await scorriDi(1300, 6000);
  await pausa(2200);

  segna('stop');
  await cdp.send('Page.stopScreencast');
  await pausa(300);
  // Montaggio: ogni fotogramma resta a schermo fino al successivo (Chrome invia solo i cambiamenti)
  const lista = frames.filter((x) => x.ts >= tsInizio - 0.05);
  const fine = tsInizio + marks.at(-1).t;
  let concat = '';
  lista.forEach((x, i) => {
    const da = Math.max(x.ts, tsInizio), a = i + 1 < lista.length ? lista[i + 1].ts : fine;
    if (a > da) concat += `file 'raw/${x.f}'\nduration ${(a - da).toFixed(4)}\n`;
  });
  concat += `file 'raw/${lista.at(-1).f}'\n`;
  fs.writeFileSync(path.join(OUT, 'concat.txt'), concat);
  console.log(`${lista.length} fotogrammi in ${marks.at(-1).t} s (${(lista.length / marks.at(-1).t).toFixed(1)} al secondo)`);
  execFileSync(process.env.FFMPEG || 'ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', 'concat.txt',
    '-vf', `fps=30,scale=${W}:${H}:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-crf', '14', '-preset', 'slow', 'ripresa.mp4'], { cwd: OUT, stdio: 'inherit' });
  fs.writeFileSync(path.join(OUT, 'marks.json'), JSON.stringify(marks, null, 1));
  console.log(`Ripresa salvata in ${OUT} (${marks.at(-1).t} s, ${marks.length} segni)`);
  await browser.close();
  server.kill();
})().catch((e) => { console.error(e); server?.kill(); process.exit(1); });
