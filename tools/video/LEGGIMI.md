# Video di presentazione (motion graphic)

- `comp.html`: la composizione animata (GSAP). Si apre con `?fmt=16` (1920×1080) o `?fmt=45` (1080×1350).
- `render.js`: la rende fotogramma per fotogramma con Microsoft Edge (puppeteer-core).

Preparazione: `npm install` in questa cartella; copiare i font Selawik e mettere in `frames/<scena>/` i fotogrammi
estratti dalle registrazioni dell'app (vedi `COUNT` e `SCENES` in `comp.html`).

Rendering: `node render.js 16 out16`, poi unire i fotogrammi e la musica con ffmpeg.
Concept di Filo: "il filo che cuce". Un filo luminoso sottile, con l'ago in punta, attraversa lo schermo da sinistra a destra con curve ampie e regolari, sottolinea la seconda riga del titolo e passa dietro al telefono frontale; lettere che cadono al loro posto, etichette con il bordo a punti.
Musica usata per Filo: «Chill (Loopable)» di Pro Sensory (Alex McCulloch), OpenGameArt, licenza CC0.

## Nocchiero (`nocchiero/`)
- Concept "plancia": copertine a tendina, titoli che salgono nelle righe, telefono e plancia in prospettiva, rotta tratteggiata, contatori.
- `scenes.json`: per ogni scena la ripresa di partenza, i tagli `[inizio, fine, velocità]` e la durata voluta.
- `extract.js`: estrae i fotogrammi delle scene in `frames/<scena>/` e scrive `counts.js` (le riprese stanno fuori dal repository).
- `comp.html` + `render.js`: come per Filo (`node render.js 16 out16`, `node render.js 45 out45`), palette e logo della vetrina Nocchiero.
- Durante le riprese della plancia il selettore del cliente (solo per l'amministratore) e i dati personali reali sono nascosti.
- Musica usata per Nocchiero: «cruise» di SpringySpringo, OpenGameArt (https://opengameart.org/content/cruise-0), licenza CC0; rallentata del 2% (atempo 0,981) perché il suo finale coincida con la chiusura del video.

## Family Hub (`familyhub/`)
- Riprese tutte su telefono (390×844) da un'istanza **locale e dimostrativa** dell'app: nessun dato reale della famiglia.
  - `demo/server.mjs` avvia l'app (repository `family-hub`) con un fornitore bancario e un consulente simulati: conti, movimenti e report sono inventati, le schermate sono quelle vere.
  - `demo/seed.mjs` crea la famiglia Bianchi (Giulia e Marco) con entrate, spese, scadenze, obiettivi, spesa, menu, rifiuti e lavagna; le password di prova generate restano in `demo/credenziali.json`, fuori dal repository.
- `extract.js`: velocità "intelligente": scorrimenti e interazioni quasi a velocità reale, pause tenute un attimo e poi accelerate (`move`, `keep`, `hold` in `scenes.json`).
- `comp.html` + `render.js`: concept "porta del frigo", come nella vetrina. Biglietti e post-it attaccati con le calamite che si staccano a ogni scena, frasi scritte a mano (Caveat), lista con le spunte, numeri sul post-it, telefono dritto fissato con il nastro (`node render.js 16 out16`, `node render.js 45 out45`).
- Musica: «Happy Clappy Loop» di OwlishMedia, OpenGameArt (https://opengameart.org/content/happy-clappy-loop), licenza CC0; ripetuta per tutta la durata, con dissolvenza finale.

## Agenti (`agenti/`, `metis/`, …)
Gli agenti AI (codice in `tools/agenti`) hanno una pipeline comune, che funziona sia su Windows con Edge sia su Linux con Chromium
(variabili facoltative `BROWSER` e `FFMPEG`).
1. `node agenti/registra.js <agente>`: avvia l'agente in modalità demo, preme il pulsante, approva le azioni con un cursore visibile,
   scorre il report. Salva `captures/<agente>/ripresa.mp4` (fotogrammi presi da Chrome con il loro istante, quindi a tempi reali)
   e `marks.json` con il momento di ogni evento dell'agente.
2. `node agenti/extract.js <agente>`: taglia le scene secondo `<agente>/scenes.json`. I tagli si possono indicare con i segni della
   ripresa (es. `"risultato:calcola_impatto#2+1.9"`), così restano giusti anche se si rifà la ripresa.
3. `python agenti/musica.py <agente> <durata> <agente>/musica.wav`: musica originale generata da zero (nessuna licenza da citare).
   In alternativa si può usare un brano CC0, come per gli altri video.
4. `node agenti/render.js <agente> 16 out16` e `node agenti/render.js <agente> 45 out45`.
5. `node agenti/monta.js <agente> ../../<vetrina> [secondo-locandina]`: video finali e locandine nella cartella della vetrina.

I testi dei video (categoria in apertura, frase di posizionamento, capitoli numerati, titoli delle scene, chiusura) sono centralizzati in
`agenti/copy_pro.py`: si modificano lì e si applicano con `python agenti/copy_pro.py`, poi si rifanno render e montaggio.

### Metis (`metis/`)
- Concept "la regia": crepuscolo color petrolio, un fascio di luce che spazza lentamente la scena, cerchi di radar dietro la finestra,
  copertine a sipario che sale, zoom sul punto chiave di ogni scena (piano, variante, SAL, approvazioni). La ripresa si chiude
  tornando sulla scheda del piano definitivo.
- Dati dimostrativi inventati (Ottavia Logistica, la nuova sede di Monza, i fornitori e gli importi).

### Quadra (`quadra/`)
- Concept "il registro": carta a quadretti chiara, inchiostro blu notte, il tratto di evidenziatore giallo sotto la seconda riga dei titoli,
  copertine che scorrono come una passata di evidenziatore.
- Dati dimostrativi inventati (Lariana Componenti, i fornitori, gli IBAN).

### Comitas (`comitas/`)
- Concept "la conversazione": fondo glicine, fumetti che salgono lentamente sullo sfondo, copertine che si aprono a cerchio come un messaggio.
- Dati dimostrativi inventati (Casa Ortensia, i clienti, i profili social, gli ordini).

### Minerva (`minerva/`)
- Concept "l'archivio": pietra chiara, oliva e bronzo, schede d'archivio che salgono sullo sfondo, copertine che si aprono dal basso.
- Dati dimostrativi inventati (Brianza Digital Services, i clienti, i colleghi, le pagine di Confluence e Notion).

## Scandaglio (`scandaglio/`)
Software desktop (repository `network-monitor`, tag v1.3.0): si riprende l'interfaccia vera dell'app, con la pipeline degli agenti
per estrazione, render e montaggio. Requisiti in più: Python con `scipy` e `numpy` (per la musica) e `@fontsource/inter` (già in `package.json`).
- `demo/demo.py`: avvia l'app con le sonde di rete sostituite da valori simulati (latenze, esiti dei dodici test, rete Wi-Fi
  "Studio-Rossi", il server gestionale che rallenta). Nessun pacchetto esce dal computer e nessun dato reale finisce nelle riprese.
- `node scandaglio/registra.js <sorgenti>` (la cartella con il pacchetto `netmon`): ripresa completa con cursore,
  `captures/scandaglio/ripresa.mp4` e `marks.json`.
- `node scandaglio/schermate.js <sorgenti>`: schermate a 1440×900 e il primo giro dei test sul fondale, senza cursore, in
  `captures/scandaglio/schermate/`. Da lì vengono `scandaglio/img/*.webp` della vetrina (il loop `fondale.mp4` non è più sulla pagina: la appesantiva).
- Poi, come per gli agenti: `node agenti/extract.js scandaglio`, `python agenti/musica.py scandaglio 74.5 scandaglio/musica.wav`
  (variante "scandaglio", Mi minore, lenta), `node agenti/render.js scandaglio 16 out16` e `... 45 out45`,
  `node agenti/monta.js scandaglio ../../scandaglio 41`. Su Linux: `BROWSER=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`.
- Concept "la carta nautica": fondo di grafite, isobate che scorrono piano, l'eco del sonar dietro la finestra, copertine che
  scendono come il piombo sulla sagola, numeri in Spectral corsivo. Il monitoraggio dell'app (i test che calano sul fondale) è il protagonista.
- Dati dimostrativi inventati (Studio Rossi, il server gestionale, i bersagli e le latenze).
