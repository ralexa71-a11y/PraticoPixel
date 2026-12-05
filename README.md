# PraticoPixel Transfer Studio

Crea grafiche per carta transfer da una foto, da un testo o da entrambi. L’app è contenuta in **PraticoPixel.html** e si apre con un doppio clic in Chrome, Edge, Firefox o Safari aggiornati su Windows, macOS e Linux. Su Windows puoi anche usare **launch.bat**. Estrai lo ZIP prima di avviare l’app. Non servono un account, una connessione, Python o una GPU dedicata.

## Crea un transfer

1. **Carica una foto** di una persona o di un animale. Il riquadro propone un ritratto verticale. Trascinalo oppure usa **Zoom**, **Orizzontale** e **Verticale** per includere tutta la testa, le spalle o le orecchie e il petto. Per un animale che il rilevatore non classifica, imposta esplicitamente **Animale**. Le parti già fuori dalla foto non possono essere recuperate.
2. **Faccia reale** mantiene la foto nel riquadro. **Faccia buffa** ingrandisce e deforma leggermente il volto, semplifica i colori e rimarca i contorni. **Aggiungi un gesto** disegna una mano che saluta per la persona o una zampa alzata per l’animale. L’illustrazione resta entro la grafica e l’inquadratura mantiene il ritratto a mezzo busto.
3. Scrivi fino a **90 caratteri**. **Genera una frase** propone un testo dall’elenco locale che puoi modificare. Per una grafica solo testo, lascia vuota la foto o usa **Rimuovi**.
4. Premi **GENERA** e **Esporta PNG**. Il file è largo 1800 px, con altezza variabile, metadati a 300 dpi e trasparenza intorno al ritratto e al testo. Lo sfondo della foto resta visibile dentro il ritratto.
5. Se le istruzioni della tua carta richiedono un’immagine a specchio, attiva **Specchia per la stampa** prima di esportare. La larghezza complessiva a 300 dpi è 15,24 cm. Puoi regolare la scala nella finestra di stampa.

Il rilevamento frontale usa due classificatori locali, per volti umani e di gatto. Quando il riconoscimento non trova un volto, ad esempio in una foto di cane, offre un ritaglio stimato dalla composizione della foto. In caso di più soggetti, profilo, sfondo complesso o risultato impreciso, sposta manualmente il riquadro. I gesti sono illustrazioni incorporate e la frase è scelta localmente da un elenco. L’app non invia immagini o testi a servizi esterni.

## Sorgenti e collaudo

- `src/` contiene interfaccia, rilevamento, ritaglio, composizione e esportazione.
- `models/` contiene i classificatori Haar con licenza nei relativi file XML.
- `fonts/` contiene Barlow Condensed ExtraBold con licenza SIL Open Font License.
- `tests/offline.cjs` collauda la stessa interfaccia in Chromium con rete e GPU disattivate. Il test copre caricamento, ritaglio, modalità reale e buffa, testo, specchio ed esportazione PNG.

Per ricostruire il file HTML dai sorgenti usa Python 3, senza pacchetti aggiuntivi.

```sh
python3 scripts/build.py
```

Per ripetere il collaudo, installa Playwright in un ambiente Node.js di sviluppo, prepara Chromium e usa le foto indicate in [Provenienza delle foto di prova](tests/FOTO.md).

```sh
node tests/offline.cjs PraticoPixel.html percorso/foto percorso/risultati
```

Imposta `CHROMIUM` al percorso del browser se usi un Chromium già installato. Negli ambienti amministrati che impediscono gli URL `file:`, `PP_DOCUMENT_CONTENT=1` carica lo stesso documento da memoria a fini di collaudo.
