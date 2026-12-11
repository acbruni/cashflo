# Entrate e Spese

Una piccola app per tenere traccia di entrate e uscite. La uso su iPhone, iPad e Mac.

👉 https://acbruni.github.io/entrate-e-spese/

Cosa fa:

- saldo totale (gli importi si possono nascondere con l'occhio)
- storico diviso per anni e mesi, con il dettaglio di dove sono finiti i soldi
- grafico del saldo e confronto entrate/uscite degli ultimi 12 mesi
- voci che si ripetono ogni mese (affitto, stipendio…)
- ricerca, esportazione in CSV e backup

## I dati

Qui c'è solo il codice, nessun dato.

Al primo avvio puoi scegliere se tenere i movimenti solo sul telefono oppure salvarli in una tua repo privata su GitHub. Con la seconda opzione li ritrovi su tutti i dispositivi e ogni modifica resta nella cronologia della repo. In entrambi i casi i dati non passano da nessun server esterno.

Per collegare GitHub:

1. crea una repo privata, per esempio `entrate-e-spese-dati`
2. crea un token "fine-grained" da https://github.com/settings/personal-access-tokens/new, dagli accesso solo a quella repo con il permesso *Contents: Read and write*
3. nell'app vai su Impostazioni e incolla utente, nome della repo e token

Sugli altri dispositivi basta inquadrare il QR code che trovi in Impostazioni → Collega un altro dispositivo.

## Installarla come app

- iPhone/iPad: in Safari, Condividi → Aggiungi alla schermata Home
- Mac: in Safari, File → Aggiungi al Dock

## Sviluppo

```sh
npm install
npm run dev
```

Ogni push su `main` aggiorna il sito tramite GitHub Pages.
