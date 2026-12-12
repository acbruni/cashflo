# Wallet

Wallet è un'applicazione web per la gestione delle finanze personali. Tiene separati il conto e i contanti, registra in automatico gli abbonamenti e prevede il saldo di fine mese. Si adatta al tema chiaro e scuro del dispositivo e può essere installata sulla schermata Home come una normale app.

**Indirizzo:** https://acbruni.github.io/wallet/

## Sezioni

Il menu comprende due sezioni e le impostazioni. Su telefono è collocato in basso e il logo compare al centro, sopra il titolo della pagina; sul computer menu e logo si trovano in alto.

### Conto

- **Saldo del conto**, con entrate e uscite del mese corrente e saldo previsto a fine mese
- **Più conti (facoltativo):** dalle Impostazioni si può aggiungere un secondo conto, con un nome e il suo saldo iniziale; da quel momento la pagina Conto diventa una lista di conti apribili uno alla volta, ciascuno con saldo, abbonamenti, movimenti e storico propri. Con un conto solo la pagina resta com'era
- **Abbonamenti:** uscite fisse mensili o annuali, registrate automaticamente a ogni scadenza, con il costo mensile complessivo. Una modifica può essere salvata come **Nuovo prezzo**, valida dal prossimo addebito senza alterare lo storico, oppure come **Modifica**, che corregge anche i movimenti già registrati. Eliminando un abbonamento vengono rimossi anche tutti i movimenti che ha generato
- **Storico** per anni e mesi, con la ripartizione delle uscite per categoria; ogni movimento può essere modificato o eliminato, e l'eliminazione si riflette ovunque. La modifica di un addebito generato da un abbonamento vale soltanto per quel mese e non viene sovrascritta da successive modifiche dell'abbonamento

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

In entrambi i casi i dati non transitano da server di terze parti e non vengono raccolti, analizzati o condivisi. Anche nomi e saldi dei conti aggiuntivi stanno nello stesso posto degli altri dati e vengono cancellati con **Cancella tutto**. Il token di accesso a GitHub è conservato esclusivamente sul dispositivo. Anche i caratteri tipografici sono inclusi nell'applicazione: il sito non effettua richieste a servizi esterni, a parte GitHub quando la sincronizzazione è attiva.

In fondo alle Impostazioni, **Cancella tutto** elimina movimenti, abbonamenti, conti e saldi iniziali. Se la sincronizzazione è attiva, svuota anche il file nella repository privata, e la cancellazione si estende così a tutti i dispositivi collegati; al termine GitHub viene scollegato e il token rimosso. La cronologia della repository conserva però le versioni precedenti del file: per eliminarle del tutto occorre cancellare la repository da GitHub e revocare il token.

### Configurazione della sincronizzazione

1. Creare un repository **privato** denominato `wallet-dati`.
2. Generare un *fine-grained personal access token* limitato al solo repository dei dati, con il permesso **Contents: Read and write** e scadenza di un anno.
3. Nell'applicazione, aprire **Impostazioni → Account GitHub** e inserire nome utente e token.

La pagina **Account GitHub** dell'applicazione riporta gli stessi passaggi in dettaglio, con collegamenti che precompilano sia il repository sia il token.

Per configurare ulteriori dispositivi non occorre ripetere la procedura: sul dispositivo già collegato si sceglie **Collega un altro dispositivo**, che mostra un codice QR e il relativo link; sul nuovo dispositivo, in **Impostazioni → Account GitHub**, si preme **Inquadra il codice QR** oppure si incolla il link. La lettura avviene all'interno dell'applicazione, quindi funziona anche quando Wallet è installata sulla schermata Home, che su iPhone conserva i dati separatamente da Safari. La fotocamera viene attivata solo per la lettura del codice e le immagini non vengono salvate né trasmesse.

> **Attenzione:** il codice QR e il link contengono il token di accesso a GitHub, quindi vanno trattati come una password: non vanno mostrati, fotografati o inviati ad altri. Se si sospetta che qualcuno l'abbia visto, è bene revocare il token dalle impostazioni di GitHub e crearne uno nuovo.

La sincronizzazione avviene all'apertura dell'app, al ritorno sull'app e periodicamente mentre è in uso; può essere avviata manualmente da **Impostazioni → Sincronizza ora**.

## Installazione e piattaforme

- **iPhone e iPad:** in Safari, *Condividi → Aggiungi alla schermata Home*.
- **Android:** in Chrome, *menu → Installa app*.
- **Mac:** in Safari, *File → Aggiungi al Dock*.

L'icona installata corrisponde al tema attivo al momento dell'aggiunta: nera con il tema scuro, chiara con il tema chiaro. I sistemi operativi non consentono alle applicazioni web di cambiare icona automaticamente al variare del tema.

L'interfaccia si adatta al sistema operativo: su iPhone, iPad e Mac adotta lo stile Apple, con superfici traslucide e una barra di navigazione flottante in basso, a forma di capsula e con le sole icone; su Android segue Material 3, con indicatori di navigazione, pannelli dal basso, supporto al tasto Indietro e scorciatoie sull'icona dell'app. Sul computer le sezioni sono raggiungibili anche dalla tastiera. Nell'applicazione installata sulla schermata Home, trascinando verso il basso dall'inizio di una pagina, l'applicazione scarica l'ultima versione pubblicata, si ricarica e sincronizza i dati.

## Sviluppo

```sh
npm install
npm run dev
```

Tecnologie: React, TypeScript, Vite, Tailwind CSS. I caratteri Inter e Plus Jakarta Sans sono distribuiti insieme all'applicazione.

La pubblicazione su GitHub Pages avviene automaticamente a ogni push sul branch `main`.

## Manutenzione

- **Dipendenze:** Dependabot verifica il primo giorno di ogni mese la presenza di aggiornamenti per le librerie e per le GitHub Actions e, se necessario, apre una pull request. In caso di errori di compilazione la pubblicazione si interrompe e il sito resta alla versione precedente.
- **Token:** il token di sincronizzazione scade dopo un anno e va rigenerato seguendo i passaggi della pagina **Account GitHub**; nel frattempo i dati restano disponibili sul dispositivo.
- **Compatibilità dei dati:** il file dei dati riporta un numero di versione; le versioni precedenti vengono lette e convertite automaticamente.
