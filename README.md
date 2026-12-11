# Cashflo

Cashflo è un'applicazione web per la gestione delle finanze personali: registra entrate e uscite, calcola il saldo e ne mostra l'andamento nel tempo. È ottimizzata per iPhone, iPad e Mac e può essere installata sulla schermata Home come una normale app.

**Indirizzo:** https://acbruni.github.io/cashflo/

## Funzionalità

- Saldo totale, con la possibilità di nascondere gli importi
- Storico organizzato per anni e mesi, con ripartizione delle spese per categoria
- Grafico dell'andamento del saldo e confronto mensile tra entrate e uscite
- Voci ricorrenti mensili (ad esempio affitto o stipendio), generate automaticamente
- Ricerca tra tutte le voci
- Esportazione in CSV, backup completo e importazione
- Funzionamento offline

## Gestione dei dati

Questo repository contiene esclusivamente il codice dell'applicazione: nessun dato personale vi è memorizzato.

Al primo avvio è possibile scegliere dove conservare i propri movimenti:

- **Solo sul dispositivo.** Non è richiesto alcun account; i dati possono essere esportati in qualsiasi momento.
- **In un repository privato GitHub.** I dati vengono sincronizzati tra tutti i dispositivi e ogni modifica è registrata nella cronologia del repository.

In entrambi i casi i dati non transitano da server di terze parti: restano sul dispositivo oppure vengono inviati direttamente a GitHub.

### Configurazione della sincronizzazione

1. Creare un repository **privato** destinato ai dati (ad esempio `cashflo-dati`).
2. Generare un *fine-grained personal access token* da [questa pagina](https://github.com/settings/personal-access-tokens/new), limitando l'accesso al solo repository dei dati e concedendo il permesso **Contents: Read and write**.
3. Nell'applicazione, aprire **Impostazioni** e inserire nome utente, nome del repository e token.

Per configurare ulteriori dispositivi è sufficiente inquadrare il codice QR disponibile in **Impostazioni → Collega un altro dispositivo**.

## Installazione

- **iPhone e iPad:** in Safari, *Condividi → Aggiungi alla schermata Home*.
- **Mac:** in Safari, *File → Aggiungi al Dock*.

## Sviluppo

```sh
npm install
npm run dev
```

La pubblicazione su GitHub Pages avviene automaticamente a ogni push sul branch `main`.
