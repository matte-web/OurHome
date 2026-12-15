// Inizializza il client Supabase condiviso da login e registrazione.
const config = window.OURHOME_SUPABASE_CONFIG;

if (!window.supabase?.createClient) {
    throw new Error("La libreria Supabase non è stata caricata.");
}

if (!config?.url || !config?.publishableKey || config.url.startsWith("INCOLLA_")) {
    throw new Error("Completa l'URL e la Publishable key in supabase-config.js.");
}

window.ourHomeSupabase = window.supabase.createClient(config.url, config.publishableKey);
