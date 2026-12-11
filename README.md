# Cashflo

Cashflo è un'applicazione web per la gestione delle finanze personali. Tiene separati il conto e i contanti, registra in automatico abbonamenti e spese ricorrenti, prevede l'andamento del saldo e permette di fissare dei budget di spesa. Si adatta al tema chiaro e scuro del dispositivo e può essere installata sulla schermata Home come una normale app.

**Indirizzo:** https://acbruni.github.io/cashflo/

## Sezioni

L'applicazione è organizzata in tre sezioni, raggiungibili dal menu principale insieme alle impostazioni. Dalle impostazioni si accede anche alla ricerca tra i movimenti e alla sincronizzazione; sul computer ricerca e sincronizzazione sono disponibili anche nella barra in alto.

### Conto

- **Saldo del conto**, con le entrate e le uscite del mese corrente e il saldo previsto a fine mese
- **Abbonamenti e spese ricorrenti**, mensili o annuali, registrati automaticamente a ogni scadenza, con il costo mensile complessivo e la data del prossimo addebito
- **Addebiti dei prossimi 30 giorni**
- **Grafico con previsione:** l'andamento del saldo fino a oggi e, tratteggiato, quello previsto in base agli addebiti programmati
- **Storico** organizzato per anni e mesi, con la ripartizione delle uscite per categoria

### Contanti

- **Saldo del denaro liquido**, tenuto separato dai movimenti digitali
- **Prelievi e versamenti**, che spostano il denaro tra conto e contanti senza modificare il totale
- **Spese in contanti**, con grafico e storico dedicati

### Budget

- **Budget una tantum:** una cifra da destinare a uno scopo (ad esempio 50 € per i regali), con data di inizio ed eventuale scadenza
- **Budget mensili:** un tetto di spesa che si rinnova ogni mese, per categoria o per tutte le uscite
- Per ogni budget sono indicati la cifra spesa, quella rimanente o l'eventuale sforamento e l'elenco delle spese conteggiate; un avviso segnala il superamento dell'80%
- I budget conclusi restano consultabili con il relativo esito

Vengono conteggiate le uscite della categoria del budget, sia dal conto sia in contanti.

### Altre funzioni

- **Ricerca** tra tutti i movimenti
- **Importi nascosti** con un tocco
- **Esportazione** in CSV, backup completo e importazione
- **Funzionamento offline**

## Gestione dei dati

Questo repository contiene esclusivamente il codice dell'applicazione: nessun dato personale vi è memorizzato.

Al primo avvio è possibile scegliere dove conservare i propri movimenti:

- **Solo sul dispositivo.** Non è richiesto alcun account; i dati possono essere esportati in qualsiasi momento.
- **In un repository privato GitHub.** I dati, compresi abbonamenti e budget, vengono sincronizzati tra tutti i dispositivi e ogni modifica è registrata nella cronologia del repository.

In entrambi i casi i dati non transitano da server di terze parti: restano sul dispositivo oppure vengono inviati direttamente a GitHub. Gli aggiornamenti dell'applicazione non modificano in alcun modo i dati salvati.

### Configurazione della sincronizzazione

1. Creare un repository **privato** destinato ai dati, ad esempio `cashflo-dati`.
2. Generare un *fine-grained personal access token* da [questa pagina](https://github.com/settings/personal-access-tokens/new), limitando l'accesso al solo repository dei dati e concedendo il permesso **Contents: Read and write**.
3. Nell'applicazione, aprire **Impostazioni** e inserire nome utente, nome del repository e token.

Per configurare ulteriori dispositivi è sufficiente inquadrare il codice QR disponibile in **Impostazioni → Collega un altro dispositivo**.

La sincronizzazione avviene all'apertura dell'app, al ritorno sull'app e periodicamente mentre è in uso; può essere avviata manualmente toccando l'icona della nuvola. Alla scadenza del token l'applicazione lo segnala ed è sufficiente generarne uno nuovo.

## Installazione e piattaforme

- **iPhone e iPad:** in Safari, *Condividi → Aggiungi alla schermata Home*.
- **Android:** in Chrome, *menu → Installa app* (oppure *Aggiungi a schermata Home*).
- **Mac:** in Safari, *File → Aggiungi al Dock*.

L'interfaccia si adatta al sistema operativo. Su iPhone, iPad e Mac adotta lo stile Apple, con superfici traslucide, barra delle sezioni flottante e schede centrate. Su Android segue Material 3: barra di navigazione inferiore, pulsante di azione flottante, pannelli che salgono dal basso, chiusura con il tasto Indietro, interruttori e font di sistema e una leggera vibrazione al salvataggio; tenendo premuta l'icona dell'app sono disponibili le scorciatoie per le singole sezioni. Sul computer le sezioni sono raggiungibili anche dalla tastiera (tasti 1, 2 e 3).

Aperta dalla schermata Home, l'applicazione occupa l'intero schermo. Gli aggiornamenti vengono scaricati automaticamente all'avvio.

## Sviluppo

```sh
npm install
npm run dev
```

Tecnologie: React, TypeScript, Vite, Tailwind CSS, Recharts.

La pubblicazione su GitHub Pages avviene automaticamente a ogni push sul branch `main`.
