// Schermate e loop del fondale per la pagina vetrina di Scandaglio (scandaglio/ nel portfolio).
// Avvia l'app vera con i dati dimostrativi (demo/demo.py), senza cursore, e salva in
// captures/scandaglio/schermate/: le schermate PNG a 1440×900 e fondale.mp4, il primo giro dei test
// sul fondale ritagliato sulla scena (per il loop della pagina).
//
// Uso: node scandaglio/schermate.js <cartella-sorgenti-scandaglio>
//      (la cartella che contiene il pacchetto "netmon", repository network-monitor al tag v1.3.0)
// Variabili facoltative: BROWSER (percorso di Chrome o Edge), FFMPEG, PYTHON
const puppeteer = require('puppeteer-core');
const { spawn, execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

const SRC = process.argv[2];
if (!SRC || !fs.existsSync(path.join(SRC, 'netmon'))) { console.error('Indica la cartella dei sorgenti di Scandaglio (quella con netmon/).'); process.exit(1); }
const PORTA = 47311;
const W = 1440, H = 900;
const OUT = path.join(__dirname, '..', 'captures', 'scandaglio', 'schermate');
const DATI = path.join(os.tmpdir(), 'scandaglio-schermate');
const BROWSER = process.env.BROWSER || (process.platform === 'win32'
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome');
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

let server;
(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT, 'raw'), { recursive: true });
  fs.rmSync(DATI, { recursive: true, force: true });
  server = spawn(process.env.PYTHON || 'python3', ['-u', path.join(__dirname, 'demo', 'demo.py'), SRC, DATI, String(PORTA)], { stdio: ['ignore', 'pipe', 'inherit'] });
  const avvioServer = Date.now();
  const url = await new Promise((ok, ko) => {
    let buf = '';
    server.stdout.on('data', (d) => { buf += d; const m = buf.match(/http:\/\/127\.0\.0\.1:\d+\/\?t=[\w-]+/); if (m) ok(m[0]); });
    server.on('exit', () => ko(new Error('Il server demo si è chiuso.')));
  });
  const orologio = () => (Date.now() - avvioServer) / 1000;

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
  await page.mouse.move(W - 2, H - 2);
  await pausa(800);

  const perTesto = (sel, testo) => page.evaluate((sel, testo) => {
    const el = [...document.querySelectorAll(sel)].find((e) => e.textContent.trim().startsWith(testo) && e.offsetParent);
    if (!el) return null;
    el.setAttribute('data-ripresa', testo);
    return `[data-ripresa="${testo}"]`;
  }, sel, testo);
  const scorriA = (sel, margine) => page.evaluate((sel, m) => {
    const el = document.querySelector(sel);
    scrollTo(0, scrollY + el.getBoundingClientRect().top - m);
  }, sel, margine);
  const scatta = async (nome) => {
    // I nomi sono fissi, scritti in questo file: il controllo impedisce che diventino un percorso
    if (!/^[a-z0-9-]+$/.test(nome)) throw new Error(`nome di schermata non valido: ${nome}`);
    await pausa(500);
    // nosemgrep: javascript.lang.security.audit.path-traversal.path-join-resolve-traversal.path-join-resolve-traversal (nomi fissi, validati sopra)
    await page.screenshot({ path: path.join(OUT, `${nome}.png`) });
    console.log('schermata', nome);
  };

  // Il primo giro dei test sul fondale, registrato senza cursore per il loop
  const cdp = await page.createCDPSession();
  const frames = [];
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    const f = `${String(frames.length + 1).padStart(5, '0')}.jpg`;
    frames.push({ f, ts: metadata.timestamp });
    fs.writeFileSync(path.join(OUT, 'raw', f), Buffer.from(data, 'base64'));
    await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await page.click(await perTesto('button', 'Avvia monitoraggio'));
  await page.waitForSelector('#mon-scene .rotta span');
  const scena = await page.$eval('#mon-scene', (s) => { const e = s.querySelector('canvas') || s; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  const tsInizio = Date.now() / 1000;
  let giro12 = false;
  const giroDa = Date.now();
  while (Date.now() - giroDa < 70000) {
    const cap = await page.$eval('#mon-scene .rotta span', (e) => e.textContent).catch(() => '');
    if (/\(12 di/.test(cap)) giro12 = true;
    if (giro12 && !/\(\d+ di/.test(cap)) break;
    await pausa(150);
  }
  await pausa(2500);
  await scatta('monitoraggio');
  await cdp.send('Page.stopScreencast');
  const fine = Date.now() / 1000;
  let concat = '';
  const lista = frames.filter((x) => x.ts >= tsInizio - 0.05);
  lista.forEach((x, i) => {
    const da = Math.max(x.ts, tsInizio), a = i + 1 < lista.length ? lista[i + 1].ts : fine;
    if (a > da) concat += `file 'raw/${x.f}'\nduration ${(a - da).toFixed(4)}\n`;
  });
  concat += `file 'raw/${lista.at(-1).f}'\n`;
  fs.writeFileSync(path.join(OUT, 'concat.txt'), concat);
  // Ritaglio sulla scena, senza la riga di stato in basso
  const c = { x: Math.round(scena.x) + 1, y: Math.round(scena.y) + 1, w: Math.round(scena.w) - 2, h: Math.round(scena.h) - 2 };
  fs.writeFileSync(path.join(OUT, 'scena.json'), JSON.stringify(c));

  // Il server del gestionale che rallenta e la breve interruzione (66-69 s del ciclo)
  while (orologio() < 60) await pausa(200);
  await page.click('button.port[data-index="1"]');
  await pausa(400);
  await scorriA('#mon-ports', -150);
  while (orologio() < 73) await pausa(200);
  await scatta('grafico');
  await scorriA(await perTesto('h2, h3, .panel-title, div, span', 'Test diagnostici'), 90);
  await scatta('test');

  for (const [rotta, nome] of [['network', 'rete'], ['targets', 'bersagli'], ['diag', 'diagnostica']]) {
    const sel = `nav a[data-route="${rotta}"]`;
    if (!(await page.$(sel))) { console.log('manca', sel); continue; }
    await page.click(sel); await pausa(1000);
    await scatta(nome);
  }

  // Report di fine sessione
  await page.click('nav a[data-route="monitor"]');
  await pausa(900);
  await page.evaluate(() => scrollTo(0, 0));
  await page.click(await perTesto('button', 'Ferma'));
  const apri = await (async () => { for (;;) { const s = await perTesto('a.btn', 'Apri il report'); if (s) return s; await pausa(200); } })();
  await page.$eval(apri, (a) => a.removeAttribute('target'));
  await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.click(apri)]);
  await page.evaluate(() => document.fonts.ready);
  await scatta('report');
  await page.evaluate(() => scrollTo(0, 620));
  await scatta('report-2');

  await browser.close();
  server.kill();
  execFileSync(process.env.FFMPEG || 'ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', 'concat.txt',
    '-vf', `fps=30,crop=${c.w}:${c.h}:${c.x}:${c.y},format=yuv420p`, '-c:v', 'libx264', '-crf', '12', '-preset', 'slow', 'fondale.mp4'], { cwd: OUT, stdio: 'inherit' });
  console.log(`Salvato in ${OUT}`);
})().catch((e) => { console.error(e); server?.kill(); process.exit(1); });
