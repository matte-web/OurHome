# OurHome database setup

Il database usa Supabase (PostgreSQL e Supabase Auth). Le migrazioni si trovano in `migrations/` e vanno applicate nell'ordine indicato.

## Prima configurazione

1. Apri **SQL Editor** nel progetto Supabase.
2. Incolla il contenuto di `migrations/20261215000000_initial_schema.sql` e premi **Run**.
3. Controlla in **Table Editor** che siano presenti `profiles`, `households`, `household_members`, `activities`, `cleaning_tasks`, `expenses`, `expense_shares` ed `chat_messages` dopo aver applicato tutte le migrazioni.

## Collegare le funzioni dell'app

Per abilitare la creazione delle spese divise in quote e l'aggiunta o rimozione dei coinquilini:

1. Apri `migrations/20261215000001_household_operations.sql`.
2. Copia tutto il contenuto e incollalo in una nuova query nell'SQL Editor dello stesso progetto.
3. Premi **Run** e controlla che Supabase mostri `Success`.

## Attivare la chat di gruppo

1. Apri `migrations/20261216000003_chat_messages.sql`.
2. Copia tutto il contenuto in una nuova query nell'SQL Editor del progetto Supabase.
3. Premi **Run** e verifica che compaia `Success`.
4. Pubblica su GitHub i nuovi file `chat.html`, `chat.css`, `chat.js`, la migrazione SQL e gli HTML aggiornati con il collegamento **Chat**. Netlify pubblicherà poi l'aggiornamento.

La chat è separata per casa attiva. Le policy RLS permettono di leggere e inviare messaggi solo ai membri autenticati di quella casa; i messaggi vengono aggiornati in tempo reale.

Le pagine richiedono un utente autenticato e, per le aree condivise, una casa attiva. Le attività, le pulizie, le spese e i coinquilini vengono letti e salvati nel database; le regole RLS limitano l'accesso ai membri della casa.

Per assegnare un nome diverso allo stesso account in ogni casa, applica anche `migrations/20261215000002_household_display_names.sql` dall'SQL Editor. La migrazione inizializza i nomi esistenti usando il nome del profilo.

La chiave publishable può essere usata nel browser. Non inserire mai nel frontend una chiave `service_role` o una secret key.

## Codici d'invito, uscita, orari e notifiche

Applica `migrations/20261216000004_invites_notifications.sql` dall'SQL Editor dopo le migrazioni precedenti. Questa migrazione aggiunge un codice casuale a ogni casa, l'orario per le attività e le notifiche realtime. Ogni membro può condividere il codice mostrato nella dashboard; chi non appartiene ancora a una casa può inserirlo nella schermata iniziale. Il proprietario che esce trasferisce la proprietà al membro attivo più anziano; l'unico proprietario deve prima invitare qualcuno.

Gli avvisi realtime compaiono mentre OurHome è aperto. Per ricevere anche notifiche del browser, attivale dal menu Account e autorizzale nel browser.

I dati creati in precedenza nel `localStorage` del browser non vengono importati automaticamente nel database.
