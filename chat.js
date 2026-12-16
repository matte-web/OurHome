// Carica lo storico e ascolta i nuovi messaggi della casa attiva.
(async function initializeHouseChat() {
    const context = await window.ourHomeContext;
    if (!context) return;

    const { client, user, householdId, members } = context;
    const messagesContainer = document.querySelector("#chat-messages");
    const loadingMessage = document.querySelector("#chat-loading");
    const form = document.querySelector("#chat-form");
    const input = document.querySelector("#chat-input");
    const connectionStatus = document.querySelector("#chat-connection");
    const formStatus = document.querySelector("#chat-status");
    const memberNames = new Map(members.map((member) => [member.id, member.name]));
    let refreshTimer;

    function showFormStatus(text, isError = false) {
        formStatus.textContent = text;
        formStatus.classList.toggle("is-error", isError);
    }

    function renderMessages(rows) {
        messagesContainer.replaceChildren();
        if (!rows.length) {
            const empty = document.createElement("p");
            empty.className = "chat-empty";
            empty.textContent = "Ancora nessun messaggio. Inizia tu la conversazione!";
            messagesContainer.append(empty);
            return;
        }

        rows.forEach((row) => {
            const bubble = document.createElement("article");
            bubble.className = "chat-message";
            const isOwnMessage = row.sender_id === user.id;
            if (isOwnMessage) bubble.classList.add("is-own");

            const author = document.createElement("strong");
            author.className = "chat-message-author";
            author.textContent = isOwnMessage ? "Tu" : (memberNames.get(row.sender_id) || "Coinquilino");
            const body = document.createElement("p");
            body.className = "chat-message-body";
            body.textContent = row.body;
            const time = document.createElement("time");
            time.className = "chat-message-time";
            const date = new Date(row.created_at);
            time.dateTime = date.toISOString();
            time.textContent = date.toLocaleString("it-IT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
            bubble.append(author, body, time);
            messagesContainer.append(bubble);
        });

        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }

    async function loadMessages() {
        const { data, error } = await client.from("chat_messages")
            .select("id, sender_id, body, created_at")
            .eq("household_id", householdId)
            .order("created_at", { ascending: false })
            .limit(100);

        loadingMessage?.remove();
        if (error) {
            showFormStatus(`Non riesco a caricare i messaggi: ${error.message}`, true);
            return;
        }
        renderMessages((data || []).reverse());
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const body = input.value.trim();
        if (!body) {
            showFormStatus("Scrivi un messaggio prima di inviarlo.", true);
            return;
        }

        const button = form.querySelector('button[type="submit"]');
        button.disabled = true;
        showFormStatus("Invio del messaggio…");
        const { error } = await client.from("chat_messages").insert({
            household_id: householdId,
            sender_id: user.id,
            body,
        });
        button.disabled = false;

        if (error) {
            showFormStatus(`Messaggio non inviato: ${error.message}`, true);
            return;
        }
        input.value = "";
        showFormStatus("Messaggio inviato.");
        await loadMessages();
        input.focus();
    });

    await loadMessages();
    client.channel(`chat-household-${householdId}`)
        .on("postgres_changes", {
            event: "INSERT",
            schema: "public",
            table: "chat_messages",
            filter: `household_id=eq.${householdId}`,
        }, () => {
            clearTimeout(refreshTimer);
            refreshTimer = setTimeout(loadMessages, 150);
        })
        .subscribe((status) => {
            const connected = status === "SUBSCRIBED";
            connectionStatus.textContent = connected ? "In tempo reale" : status === "CHANNEL_ERROR" ? "Connessione interrotta" : "Connessione in corso…";
            connectionStatus.classList.toggle("is-error", status === "CHANNEL_ERROR" || status === "TIMED_OUT");
        });
})();
