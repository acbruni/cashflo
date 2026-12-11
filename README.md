# Wallet

Wallet è un'applicazione web per la gestione delle finanze personali. Tiene separati il conto e i contanti, registra in automatico gli abbonamenti e prevede il saldo di fine mese. Si adatta al tema chiaro e scuro del dispositivo e può essere installata sulla schermata Home come una normale app.

**Indirizzo:** https://acbruni.github.io/wallet/

## Sezioni

Il menu, posto in alto accanto al logo, comprende due sezioni e le impostazioni.

### Conto

- **Saldo del conto**, con entrate e uscite del mese corrente e saldo previsto a fine mese
- **Più conti (facoltativo):** dalle Impostazioni si può aggiungere un secondo conto, con un nome e il suo saldo iniziale; da quel momento la pagina Conto diventa una lista di conti apribili uno alla volta, ciascuno con saldo, abbonamenti, movimenti e storico propri. Con un conto solo la pagina resta com'era
- **Abbonamenti:** uscite fisse mensili o annuali, registrate automaticamente a ogni scadenza, con il costo mensile complessivo; eliminando un abbonamento vengono rimossi anche tutti i movimenti che ha generato
- **Storico** per anni e mesi, con la ripartizione delle uscite per categoria; ogni movimento può essere modificato o eliminato, e l'eliminazione si riflette ovunque

### Contanti

- **Saldo del denaro liquido**, separato dai movimenti digitali
- **Entrate e uscite in contanti** del mese corrente
- **Ripartizione delle spese** per categoria e storico dedicato

### Impostazioni

Le impostazioni sono organizzate come un elenco di voci, ciascuna con una propria pagina:

- ricerca tra tutti i movimenti
- account GitHub e sincronizzazione manuale
- saldo iniziale dei conti e dei contanti, con possibilità di aggiungere, rinominare o eliminare un conto
- esportazione in CSV, backup completo e importazione
- cancellazione completa dei dati, locali o sincronizzati
- guida all'uso, informativa sulla privacy e collegamento al codice sorgente

## Gestione dei dati e privacy

Wallet è un progetto open source e non dispone di alcun server. Questo repository contiene esclusivamente il codice dell'applicazione.

Al primo avvio è possibile scegliere dove conservare i propri movimenti:

- **Solo sul dispositivo.** Non è richiesto alcun account; i dati possono essere esportati in qualsiasi momento.
- **In un repository privato GitHub.** I dati vengono sincronizzati tra tutti i dispositivi e ogni modifica è registrata nella cronologia del repository.

In entrambi i casi i dati non transitano da server di terze parti e non vengono raccolti, analizzati o condivisi. Anche nomi e saldi dei conti aggiuntivi stanno nello stesso posto degli altri dati e vengono cancellati con **Cancella tutto**. Il token di accesso a GitHub è conservato
esclusivamente sul dispositivo.

In fondo alle Impostazioni, **Cancella tutto** elimina i dati da questo dispositivo e, se la sincronizzazione è attiva, svuota il file nella repository privata, raggiungendo anche gli altri dispositivi collegati; GitHub viene scollegato e il token rimosso dal dispositivo. La cronologia della repository conserva però le versioni precedenti del file: per eliminarle del tutto occorre cancellare la repository da GitHub e revocare il token.

### Configurazione della sincronizzazione

1. Creare un repository **privato** destinato ai dati, ad esempio `wallet-dati`.
2. Generare un *fine-grained personal access token* da [questa pagina](https://github.com/settings/personal-access-tokens/new), limitando l'accesso al solo repository dei dati e concedendo il permesso **Contents: Read and write**.
3. Nell'applicazione, aprire **Impostazioni → Account GitHub** e inserire nome utente, nome del repository e token.

Per configurare ulteriori dispositivi è sufficiente inquadrare il codice QR disponibile nella stessa pagina.

**Attenzione:** il codice QR contiene il token di accesso a GitHub, quindi va trattato come una password: non va mostrato, fotografato o inviato ad altri. Se si sospetta che qualcuno l'abbia visto, è bene revocare il token dalle impostazioni di GitHub e crearne uno nuovo.

La sincronizzazione avviene all'apertura dell'app, al ritorno sull'app e periodicamente mentre è in uso; può essere avviata manualmente da **Impostazioni → Sincronizza ora**.

## Installazione e piattaforme

- **iPhone e iPad:** in Safari, *Condividi → Aggiungi alla schermata Home*.
- **Android:** in Chrome, *menu → Installa app*.
- **Mac:** in Safari, *File → Aggiungi al Dock*.

L'interfaccia si adatta al sistema operativo: su iPhone, iPad e Mac adotta lo stile Apple, con superfici traslucide e barra di navigazione flottante; su Android segue Material 3, con indicatori di navigazione, pulsante di azione flottante, pannelli dal basso, supporto al tasto Indietro e scorciatoie sull'icona dell'app. Sul computer le sezioni sono raggiungibili anche dalla tastiera.

## Sviluppo

```sh
npm install
npm run dev
```

Tecnologie: React, TypeScript, Vite, Tailwind CSS.

La pubblicazione su GitHub Pages avviene automaticamente a ogni push sul branch `main`.
