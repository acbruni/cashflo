# Wallet

Wallet è un'applicazione web per la gestione delle finanze personali. Tiene separati il conto e i contanti, registra in automatico gli abbonamenti, prevede l'andamento del saldo e permette di fissare dei budget. Si adatta al tema chiaro e scuro del dispositivo e può essere installata sulla schermata Home come una normale app.

**Indirizzo:** https://acbruni.github.io/cashflo/

## Sezioni

Il menu principale comprende tre sezioni e le impostazioni.

### Conto

- **Saldo del conto**, con entrate e uscite del mese corrente e saldo previsto a fine mese
- **Abbonamenti:** uscite fisse mensili o annuali, registrate automaticamente a ogni scadenza, con il costo mensile complessivo
- **Addebiti dei prossimi 30 giorni**
- **Grafico** dell'andamento del saldo, con la previsione tratteggiata basata sugli addebiti programmati
- **Storico** per anni e mesi, con la ripartizione delle uscite per categoria

### Contanti

- **Saldo del denaro liquido**, separato dai movimenti digitali
- **Prelievi e versamenti** tra conto e contanti, che non modificano il totale
- **Entrate e uscite in contanti**, con grafico e storico dedicati

### Budget

Un budget è una cifra destinata a uno scopo, ad esempio 50 € per i regali. Le uscite della categoria corrispondente, dal conto o in contanti, ne riducono la disponibilità; per ciascun budget sono indicati la cifra rimanente oppure l'importo dello sforamento e l'elenco delle spese conteggiate.

### Impostazioni

Le impostazioni sono organizzate come un elenco di voci, ciascuna con una propria pagina:

- ricerca tra tutti i movimenti
- account GitHub e sincronizzazione manuale
- saldo iniziale del conto e dei contanti
- esportazione in CSV, backup completo e importazione
- guida all'uso, informativa sulla privacy e collegamento al codice sorgente

## Gestione dei dati e privacy

Wallet è un progetto open source e non dispone di alcun server. Questo repository contiene esclusivamente il codice dell'applicazione.

Al primo avvio è possibile scegliere dove conservare i propri movimenti:

- **Solo sul dispositivo.** Non è richiesto alcun account; i dati possono essere esportati in qualsiasi momento.
- **In un repository privato GitHub.** I dati vengono sincronizzati tra tutti i dispositivi e ogni modifica è registrata nella cronologia del repository.

In entrambi i casi i dati non transitano da server di terze parti e non vengono raccolti, analizzati o condivisi. Il token di accesso a GitHub è conservato esclusivamente sul dispositivo.

### Configurazione della sincronizzazione

1. Creare un repository **privato** destinato ai dati, ad esempio `cashflo-dati`.
2. Generare un *fine-grained personal access token* da [questa pagina](https://github.com/settings/personal-access-tokens/new), limitando l'accesso al solo repository dei dati e concedendo il permesso **Contents: Read and write**.
3. Nell'applicazione, aprire **Impostazioni → Account GitHub** e inserire nome utente, nome del repository e token.

Per configurare ulteriori dispositivi è sufficiente inquadrare il codice QR disponibile nella stessa pagina.

La sincronizzazione avviene all'apertura dell'app, al ritorno sull'app e periodicamente mentre è in uso; può essere avviata manualmente da **Impostazioni → Sincronizza ora**.

## Installazione e piattaforme

- **iPhone e iPad:** in Safari, *Condividi → Aggiungi alla schermata Home*.
- **Android:** in Chrome, *menu → Installa app*.
- **Mac:** in Safari, *File → Aggiungi al Dock*.

L'interfaccia si adatta al sistema operativo: su iPhone, iPad e Mac adotta lo stile Apple, con superfici traslucide e barra di navigazione flottante; su Android segue Material 3, con barra di navigazione inferiore, pulsante di azione flottante, pannelli dal basso, supporto al tasto Indietro e scorciatoie sull'icona dell'app. Sul computer le sezioni sono raggiungibili anche dalla tastiera.

## Sviluppo

```sh
npm install
npm run dev
```

Tecnologie: React, TypeScript, Vite, Tailwind CSS, Recharts.

La pubblicazione su GitHub Pages avviene automaticamente a ogni push sul branch `main`.
