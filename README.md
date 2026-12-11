# Cashflo

Cashflo è un'applicazione web per la gestione delle finanze personali: registra entrate e uscite, calcola il saldo e ne mostra l'andamento nel tempo. È ottimizzata per iPhone, iPad e Mac, si adatta al tema chiaro e scuro del dispositivo e può essere installata sulla schermata Home come una normale app.

**Indirizzo:** https://acbruni.github.io/cashflo/

## Funzionalità

- **Saldo totale**, con le entrate e le uscite del mese corrente e la possibilità di nascondere tutti gli importi
- **Grafico dell'andamento del saldo** per periodo (1, 3, 6 o 12 mesi), con la variazione del periodo e il saldo di un giorno specifico al tocco
- **Confronto mensile** tra entrate e uscite (6 o 12 mesi)
- **Storico** organizzato per anni e mesi: ogni mese riporta i propri movimenti e la ripartizione delle uscite per categoria
- **Inserimento rapido** dei movimenti, con categorie predefinite e possibilità di crearne di nuove
- **Movimenti ricorrenti** mensili (ad esempio affitto o stipendio), generati automaticamente a ogni nuovo mese
- **Ricerca** tra tutti i movimenti
- **Esportazione** in CSV, backup completo e importazione
- **Funzionamento offline**

## Gestione dei dati

Questo repository contiene esclusivamente il codice dell'applicazione: nessun dato personale vi è memorizzato.

Al primo avvio è possibile scegliere dove conservare i propri movimenti:

- **Solo sul dispositivo.** Non è richiesto alcun account; i dati possono essere esportati in qualsiasi momento.
- **In un repository privato GitHub.** I dati vengono sincronizzati tra tutti i dispositivi e ogni modifica è registrata nella cronologia del repository.

In entrambi i casi i dati non transitano da server di terze parti: restano sul dispositivo oppure vengono inviati direttamente a GitHub. Gli aggiornamenti dell'applicazione non modificano in alcun modo i dati salvati.

### Configurazione della sincronizzazione

1. Creare un repository **privato** destinato ai dati, ad esempio `cashflo-dati`.
2. Generare un *fine-grained personal access token* da [questa pagina](https://github.com/settings/personal-access-tokens/new), limitando l'accesso al solo repository dei dati e concedendo il permesso **Contents: Read and write**.
3. Nell'applicazione, aprire **Impostazioni** e inserire nome utente, nome del repository e token.

Per configurare ulteriori dispositivi è sufficiente inquadrare il codice QR disponibile in **Impostazioni → Collega un altro dispositivo**.

La sincronizzazione avviene all'apertura dell'app, al ritorno sull'app e periodicamente mentre è in uso; può essere avviata manualmente toccando l'icona della nuvola. Alla scadenza del token l'applicazione lo segnala ed è sufficiente generarne uno nuovo.

## Installazione

- **iPhone e iPad:** in Safari, *Condividi → Aggiungi alla schermata Home*.
- **Mac:** in Safari, *File → Aggiungi al Dock*.

Aperta dalla schermata Home, l'applicazione occupa l'intero schermo. Gli aggiornamenti vengono scaricati automaticamente all'avvio.

## Sviluppo

```sh
npm install
npm run dev
```

Tecnologie: React, TypeScript, Vite, Tailwind CSS, Recharts.

La pubblicazione su GitHub Pages avviene automaticamente a ogni push sul branch `main`.
