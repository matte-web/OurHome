// Gestione dei turni di pulizia condivisi nel database della casa.
(async function initializeCleaning() {
    const context = await window.ourHomeContext;
    if (!context) return;

    const { client, user, householdId, members } = context;
    const cleaningForm = document.querySelector("#cleaning-form");
    const cleaningList = document.querySelector("#cleaning-list");
    const cleaningEmpty = document.querySelector("#cleaning-empty");
    const dueCount = document.querySelector("#due-count");
    const clearCleaningButton = document.querySelector("#clear-cleaning");
    const cleaningPersonSelect = document.querySelector("#cleaning-person");
    const memberById = new Map(members.map((member) => [member.id, member]));
    let cleaningTurns = [];

    members.forEach((member) => {
        const option = document.createElement("option");
        option.value = member.id;
        option.textContent = member.name;
        cleaningPersonSelect.append(option);
    });

    function formatDate(dateString) {
        if (!dateString) return "Mai fatta";
        return new Date(`${dateString}T00:00:00`).toLocaleDateString("it-IT");
    }

    function getFrequencyLabel(days) {
        const labels = { 1: "ogni giorno", 2: "ogni 2 giorni", 3: "ogni 3 giorni", 7: "ogni settimana", 10: "ogni 10 giorni", 14: "ogni 2 settimane", 30: "ogni mese", 60: "ogni 2 mesi", 90: "ogni 3 mesi" };
        return labels[Number(days)] || `ogni ${days} giorni`;
    }

    function isDue(turn) {
        if (!turn.last_done) return true;
        const nextDue = new Date(`${turn.last_done}T00:00:00`);
        nextDue.setDate(nextDue.getDate() + Number(turn.frequency_days));
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return nextDue <= today;
    }

    async function loadTurns() {
        const { data, error } = await client.from("cleaning_tasks")
            .select("id, room, task, assigned_to, frequency_days, last_done, created_at")
            .eq("household_id", householdId)
            .order("created_at", { ascending: false });
        if (error) {
            cleaningEmpty.hidden = false;
            cleaningEmpty.textContent = "Non riesco a caricare i turni di pulizia. Riprova.";
            return;
        }
        cleaningTurns = data || [];
        renderTurns();
    }

    function renderTurns() {
        cleaningList.replaceChildren();
        dueCount.textContent = cleaningTurns.filter(isDue).length;
        cleaningEmpty.hidden = cleaningTurns.length > 0;
        cleaningEmpty.textContent = "Non ci sono ancora turni. Aggiungi la prima pulizia qui sopra.";

        cleaningTurns.forEach((turn) => {
            const due = isDue(turn);
            const item = document.createElement("li");
            item.className = `cleaning-item${due ? "" : " is-done"}`;

            const icon = document.createElement("span");
            icon.className = "cleaning-room-icon";
            icon.setAttribute("aria-hidden", "true");
            icon.textContent = turn.room === "Bagno" ? "\u2668" : turn.room === "Cucina" ? "\u2302" : "\u2726";

            const description = document.createElement("span");
            description.className = "cleaning-description";
            const title = document.createElement("strong");
            title.textContent = `${turn.task} · ${turn.room}`;
            const details = document.createElement("small");
            const assignee = turn.assigned_to ? memberById.get(turn.assigned_to)?.name : "Non assegnata";
            details.textContent = `${assignee || "Non assegnata"} · ${getFrequencyLabel(turn.frequency_days)} · Ultima volta: ${formatDate(turn.last_done)}`;
            description.append(title, details);

            const status = document.createElement("span");
            status.className = `cleaning-status${due ? "" : " up-to-date"}`;
            status.textContent = due ? "Da fare" : "In regola";

            const doneButton = document.createElement("button");
            doneButton.className = "mark-cleaned";
            doneButton.type = "button";
            doneButton.textContent = "Segna pulito";
            doneButton.setAttribute("aria-label", `Segna come pulito: ${turn.task} in ${turn.room}`);
            doneButton.addEventListener("click", async () => {
                const now = new Date();
                const lastDone = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
                const { error } = await client.from("cleaning_tasks").update({ last_done: lastDone })
                    .eq("id", turn.id).eq("household_id", householdId);
                if (error) return;
                turn.last_done = lastDone;
                renderTurns();
            });

            const deleteButton = document.createElement("button");
            deleteButton.className = "delete-cleaning";
            deleteButton.type = "button";
            deleteButton.textContent = "×";
            deleteButton.setAttribute("aria-label", `Elimina turno: ${turn.task} in ${turn.room}`);
            deleteButton.addEventListener("click", async () => {
                const { error } = await client.from("cleaning_tasks").delete()
                    .eq("id", turn.id).eq("household_id", householdId);
                if (error) return;
                cleaningTurns = cleaningTurns.filter((entry) => entry.id !== turn.id);
                renderTurns();
            });

            item.append(icon, description, status, doneButton, deleteButton);
            cleaningList.append(item);
        });
    }

    cleaningForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const data = new FormData(cleaningForm);
        const button = cleaningForm.querySelector('button[type="submit"]');
        button.disabled = true;
        const { error } = await client.from("cleaning_tasks").insert({
            household_id: householdId,
            room: data.get("room"),
            task: data.get("task").trim(),
            assigned_to: data.get("person") || null,
            frequency_days: Number(data.get("frequency")),
            created_by: user.id,
        });
        button.disabled = false;
        if (error) {
            window.alert("Non sono riuscito a salvare il turno. Riprova.");
            return;
        }
        cleaningForm.reset();
        await loadTurns();
    });

    clearCleaningButton.addEventListener("click", async () => {
        if (!cleaningTurns.length || !window.confirm("Vuoi eliminare tutti i turni di pulizia?")) return;
        const { error } = await client.from("cleaning_tasks").delete().eq("household_id", householdId);
        if (error) {
            window.alert("Non sono riuscito a rimuovere i turni. Riprova.");
            return;
        }
        cleaningTurns = [];
        renderTurns();
    });

    await loadTurns();
})();
