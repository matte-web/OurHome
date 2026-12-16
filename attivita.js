// Gestione delle attività condivise nel database della casa attiva.
(async function initializeActivities() {
    const context = await window.ourHomeContext;
    if (!context) return;

    const { client, user, householdId, members } = context;
    const form = document.querySelector("#activity-form");
    const nameInput = document.querySelector("#activity-name");
    const personSelect = document.querySelector("#activity-person");
    const dateInput = document.querySelector("#activity-date");
    const timeInput = document.querySelector("#activity-time");
    const activityList = document.querySelector("#activity-list");
    const emptyState = document.querySelector("#empty-state");
    const activityCount = document.querySelector("#activity-count");
    const clearCompletedButton = document.querySelector("#clear-completed");
    const formHint = document.querySelector("#form-hint");
    const memberById = new Map(members.map((member) => [member.id, member]));
    let activities = [];

    // Il menu mostra gli account che fanno parte di questa casa.
    members.forEach((member) => {
        const option = document.createElement("option");
        option.value = member.id;
        option.textContent = member.name;
        personSelect.append(option);
    });

    function setMessage(message, isError = false) {
        formHint.textContent = message;
        formHint.classList.toggle("is-error", isError);
    }

    async function loadActivities() {
        setMessage("Carico le attività…");
        const { data, error } = await client
            .from("activities")
            .select("id, title, assigned_to, due_on, due_time, is_done, created_at")
            .eq("household_id", householdId)
            .order("created_at", { ascending: false });

        if (error) {
            setMessage("Non riesco a caricare le attività. Riprova.", true);
            return;
        }
        activities = data || [];
        setMessage("Le attività sono condivise con i membri della casa.");
        renderActivities();
    }

    function renderActivities() {
        activityList.replaceChildren();
        const openCount = activities.filter((activity) => !activity.is_done).length;
        activityCount.textContent = `${openCount} attività da fare`;
        emptyState.hidden = activities.length > 0;

        activities.forEach((activity) => {
            const item = document.createElement("li");
            item.className = `activity-item${activity.is_done ? " is-done" : ""}`;

            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.checked = activity.is_done;
            checkbox.setAttribute("aria-label", `Segna come completata: ${activity.title}`);
            checkbox.addEventListener("change", async () => {
                const { error } = await client.from("activities")
                    .update({ is_done: checkbox.checked })
                    .eq("id", activity.id)
                    .eq("household_id", householdId);
                if (error) {
                    setMessage("Non sono riuscito ad aggiornare l'attività.", true);
                    checkbox.checked = activity.is_done;
                    return;
                }
                activity.is_done = checkbox.checked;
                renderActivities();
            });

            const text = document.createElement("span");
            text.className = "activity-text";
            const title = document.createElement("strong");
            title.textContent = activity.title;
            const details = document.createElement("small");
            const detailParts = [];
            if (activity.assigned_to) detailParts.push(`Assegnata a ${memberById.get(activity.assigned_to)?.name || "coinquilino"}`);
            if (activity.due_on) detailParts.push(`Entro il ${new Date(`${activity.due_on}T00:00:00`).toLocaleDateString("it-IT")}`);
            if (activity.due_time) detailParts.push(`alle ${activity.due_time.slice(0, 5)}`);
            details.textContent = detailParts.join(" · ") || "Nessuna scadenza o assegnatario";
            text.append(title, details);

            const deleteButton = document.createElement("button");
            deleteButton.className = "delete-activity";
            deleteButton.type = "button";
            deleteButton.textContent = "×";
            deleteButton.setAttribute("aria-label", `Elimina: ${activity.title}`);
            deleteButton.addEventListener("click", async () => {
                const { error } = await client.from("activities").delete()
                    .eq("id", activity.id)
                    .eq("household_id", householdId);
                if (error) {
                    setMessage("Non sono riuscito a eliminare l'attività.", true);
                    return;
                }
                activities = activities.filter((entry) => entry.id !== activity.id);
                renderActivities();
            });

            item.append(checkbox, text, deleteButton);
            activityList.append(item);
        });
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const title = nameInput.value.trim();
        if (!title) return;

        const submitButton = form.querySelector('button[type="submit"]');
        submitButton.disabled = true;
        const { error } = await client.from("activities").insert({
            household_id: householdId,
            title,
            assigned_to: personSelect.value || null,
            due_on: dateInput.value || null,
            due_time: timeInput.value || null,
            created_by: user.id,
        });
        submitButton.disabled = false;

        if (error) {
            setMessage("Non sono riuscito a salvare l'attività. Riprova.", true);
            return;
        }
        form.reset();
        personSelect.value = "";
        await loadActivities();
        nameInput.focus();
    });

    clearCompletedButton.addEventListener("click", async () => {
        const { error } = await client.from("activities").delete()
            .eq("household_id", householdId)
            .eq("is_done", true);
        if (error) {
            setMessage("Non sono riuscito a rimuovere le attività completate.", true);
            return;
        }
        activities = activities.filter((activity) => !activity.is_done);
        renderActivities();
    });

    await loadActivities();
})();
