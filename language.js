// Preferenze lingua salvate sul dispositivo, con traduzioni dell'interfaccia.
(function enableLanguageSwitch() {
    const words = {
        "Riepilogo":"Overview", "Attività":"Activities", "Pulizie":"Cleaning", "Spese":"Expenses", "Coinquilini":"Housemates", "Chat":"Chat",
        "Account":"Account", "Le tue case":"Your homes", "Crea un'altra casa":"Create another home", "Modifica casa":"Edit home",
        "Cambia il mio nome in questa casa":"Change my name in this home", "Chat di gruppo":"Group chat", "Esci":"Log out",
        "Esci da questa casa":"Leave this home", "Attività di casa":"Home activities", "Pulizie di casa":"Home cleaning",
        "Spese recenti":"Recent expenses", "I tuoi coinquilini":"Your housemates", "Persone in casa":"People in the home",
        "Da fare":"To do", "LA LISTA":"THE LIST", "NUOVA ATTIVITÀ":"NEW ACTIVITY", "Cosa c'è da fare?":"What needs doing?",
        "Attività":"Activity", "Assegnata a":"Assigned to", "Non assegnata":"Unassigned", "Entro il":"Due by", "Orario":"Time",
        "+ Aggiungi attività":"+ Add activity", "+ Aggiungi":"+ Add", "Rimuovi completate":"Remove completed",
        "Ancora nessuna attività. Aggiungine una qui sopra!":"No activities yet. Add one above!",
        "Torna al riepilogo":"Back to overview", "Entra in una casa":"Join a home", "Password di invito":"Invitation code",
        "Entra nella casa":"Join home", "Attiva notifiche":"Enable notifications", "Crea la tua casa":"Create your home",
        "Crea casa":"Create home", "Nome della casa":"Home name", "Invita coinquilino":"Invite housemate",
        "IL TUO SPAZIO CONDIVISO":"YOUR SHARED SPACE", "Tieni tutto in ordine, insieme ai tuoi coinquilini.":"Keep everything organized together with your housemates.",
        "IL GRUPPO":"THE GROUP", "Gestisci gruppo":"Manage group", "Controllo l'accesso…":"Checking access…",
        "ORGANIZZIAMOCI":"LET'S GET ORGANIZED", "Aggiungi le cose da fare e tenetevi aggiornati tutti insieme.":"Add tasks and keep everyone up to date.",
        "Ancora nessuna attività. Aggiungine una qui sopra!":"No activities yet. Add one above!", "Le tue case":"Your homes",
        "Dai un nome alla casa condivisa. In seguito potrai aggiungere i coinquilini.":"Name your shared home. You can invite housemates later.",
        "Attività aperte":"Open activities", "Spese da dividere":"Expenses to split", "Coinquilini":"Housemates",
        "Non hai ancora attività. Aggiungine una dalla schermata Attività.":"No activities yet. Add one from the Activities page.",
        "Vedi tutte le attività":"View all activities", "Apri le spese":"Open expenses", "Ancora nessuna spesa registrata.":"No expenses yet.",
        "Aggiungi le persone con cui condividi casa e organizzazione.":"Add people you share your home and plans with.",
        "Chiedi il codice a un coinquilino già nella casa.":"Ask a housemate for the invitation code.",
        "Persone nel gruppo:":"People in the group:", "Proprietario della casa":"Home owner", "Coinquilino":"Housemate",
        "Attività da fare":"Tasks to do", "Nessuna scadenza o assegnatario":"No due date or assignee",
        "Non assegnata":"Unassigned", "Salva modifiche":"Save changes", "Annulla":"Cancel",
        "Cambia casa":"Switch home", "Entro il":"Due by", "Nessuna scadenza":"No due date",
        "Pulizie":"Cleaning", "Chat di gruppo":"Group chat", "Attiva notifiche":"Enable notifications"
    };
    const english = localStorage.getItem("ourhome.language") === "en";
    function translateNode(node) {
        const source = node.dataset.originalText ?? node.nodeValue;
        if (!node.dataset.originalText && words[source.trim()]) node.dataset.originalText = source;
        if (node.dataset.originalText) node.nodeValue = english ? node.dataset.originalText.replace(source.trim(), words[node.dataset.originalText.trim()] || node.dataset.originalText.trim()) : node.dataset.originalText;
    }
    function translateTree() {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) translateNode(walker.currentNode);
    }
    function apply() {
        document.documentElement.lang = english ? "en" : "it";
        translateTree();
        let button = document.querySelector(".language-toggle");
        if (!button) {
            button = document.createElement("button"); button.type = "button"; button.className = "language-toggle";
            document.querySelector(".topbar nav")?.append(button);
            button.addEventListener("click", () => { localStorage.setItem("ourhome.language", english ? "it" : "en"); location.reload(); });
        }
        button.textContent = english ? "Italiano" : "English";
    }
    apply();
    new MutationObserver(translateTree).observe(document.body, { childList: true, subtree: true, characterData: true });
})();
