# PraticoPixel Transfer Studio

App desktop per trasferire palette, luminosità e contrasto da una foto di riferimento a un’altra immagine. L’elaborazione CIELAB avviene sulla CPU, in locale. L’app funziona offline e non richiede account, GPU o modelli da scaricare. Il metodo interviene sui colori e sui toni, conservando la composizione e i dettagli della foto.

## Windows 10 e 11 a 64 bit

La build portatile è disponibile come artefatto delle esecuzioni riuscite del workflow **Windows** nella scheda **Actions** di GitHub. Scarica `PraticoPixel-Transfer-Studio-Windows`, estrai tutto lo ZIP e avvia `PraticoPixel Transfer Studio.exe` dalla cartella estratta. Conserva la cartella completa perché contiene anche le librerie necessarie all’avvio. L’eseguibile non richiede un’installazione di Python.

### Avvio dal codice sorgente

Installa Python 3.12 a 64 bit con Tcl/Tk, poi apri PowerShell nella cartella del repository.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe studio.py
```

Dopo l’installazione iniziale, puoi avviare l’app offline anche con un doppio clic su `launch.bat`. Per preparare un PC senza connessione, scarica prima le dipendenze su un PC Windows con la stessa versione e architettura di Python usando `py -3.12 -m pip download --only-binary=:all: -r requirements.txt -d wheels`. Trasferisci la cartella `wheels` con il repository e installa con `.\.venv\Scripts\python.exe -m pip install --no-index --find-links wheels -r requirements.txt`.

## Uso

1. Apri la **Foto di partenza** e il **Riferimento**. Puoi usare PNG, JPEG, WebP, BMP e TIFF fino a 25 megapixel per immagine.
2. Regola **Intensità** guardando l’anteprima. A 0% l’app esporta i pixel della foto di partenza.
3. Premi **Esporta PNG**. Il file mantiene le dimensioni in pixel e la trasparenza della foto di partenza.

Per immagini animate o TIFF multipagina viene usato il primo fotogramma. L’anteprima è calcolata in risoluzione ridotta. Il risultato a piena risoluzione può variare leggermente.

## Verifiche

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```
