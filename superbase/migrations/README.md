# OurHome database setup

Il database usa Supabase (PostgreSQL e Supabase Auth). Le migrazioni si trovano in `migrations/` e vanno applicate nell'ordine indicato.

## Prima configurazione

1. Apri **SQL Editor** nel progetto Supabase.
2. Incolla il contenuto di `migrations/20261215000000_initial_schema.sql` e premi **Run**.
3. Controlla in **Table Editor** che siano presenti `profiles`, `households`, `household_members`, `activities`, `cleaning_tasks`, `expenses` ed `expense_shares`.

## Collegare le funzioni dell'app

Per abilitare la creazione delle spese divise in quote e l'aggiunta o rimozione dei coinquilini:

1. Apri `migrations/20261215000001_household_operations.sql`.
2. Copia tutto il contenuto e incollalo in una nuova query nell'SQL Editor dello stesso progetto.
3. Premi **Run** e controlla che Supabase mostri `Success`.

Le pagine richiedono un utente autenticato e una casa attiva. Le attività, le pulizie, le spese e i coinquilini vengono letti e salvati nel database; le regole RLS limitano l'accesso ai membri della casa. Per aggiungere un coinquilino, la persona deve prima registrarsi e confermare la propria email.

Per assegnare un nome diverso allo stesso account in ogni casa, applica anche `migrations/20261215000002_household_display_names.sql` dall'SQL Editor. La migrazione inizializza i nomi esistenti usando il nome del profilo.

La chiave publishable può essere usata nel browser. Non inserire mai nel frontend una chiave `service_role` o una secret key.

I dati creati in precedenza nel `localStorage` del browser non vengono importati automaticamente nel database.
