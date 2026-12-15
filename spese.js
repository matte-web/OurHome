// Gestione delle spese condivise e delle singole quote pagate.
(async function initializeExpenses() {
    const context = await window.ourHomeContext;
    if (!context) return;

    const { client, user, householdId, members } = context;
    const expenseForm = document.querySelector("#expense-form");
    const payerSelect = document.querySelector("#expense-payer");
    const participantOptions = document.querySelector("#participant-options");
    const formMessage = document.querySelector("#expense-form-message");
    const expenseList = document.querySelector("#expense-list");
    const expenseEmpty = document.querySelector("#expense-empty");
    const expenseTotal = document.querySelector("#expense-total");
    const expenseOutstanding = document.querySelector("#expense-outstanding");
    const clearExpensesButton = document.querySelector("#clear-expenses");
    const dateField = document.querySelector("#expense-date");
    const memberById = new Map(members.map((member) => [member.id, member]));
    let expenses = [];

    function formatCurrency(cents) {
        return (Number(cents) / 100).toLocaleString("it-IT", { style: "currency", currency: "EUR" });
    }

    // I menu di pagante e partecipanti usano gli account attivi della casa.
    members.forEach((member) => {
        const payerOption = document.createElement("option");
        payerOption.value = member.id;
        payerOption.textContent = member.name;
        payerSelect.append(payerOption);

        const label = document.createElement("label");
        label.className = "participant-option";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.name = "participants";
        checkbox.value = member.id;
        const name = document.createElement("span");
        name.textContent = member.name;
        label.append(checkbox, name);
        participantOptions.append(label);
    });

    async function loadExpenses() {
        const { data, error } = await client.from("expenses")
            .select("id, description, amount_cents, paid_by, expense_date, created_at")
            .eq("household_id", householdId)
            .order("expense_date", { ascending: false })
            .order("created_at", { ascending: false });
        if (error) {
            expenseEmpty.hidden = false;
            expenseEmpty.textContent = "Non riesco a caricare le spese. Ricarica la pagina e riprova.";
            return;
        }

        expenses = data || [];
        if (expenses.length) {
            const ids = expenses.map((expense) => expense.id);
            const { data: shares, error: sharesError } = await client.from("expense_shares")
                .select("id, expense_id, user_id, share_cents, paid_at")
                .eq("household_id", householdId)
                .in("expense_id", ids);
            if (sharesError) {
                expenseEmpty.hidden = false;
                expenseEmpty.textContent = "Non riesco a caricare le quote delle spese.";
                return;
            }
            const sharesByExpense = new Map();
            (shares || []).forEach((share) => {
                if (!sharesByExpense.has(share.expense_id)) sharesByExpense.set(share.expense_id, []);
                sharesByExpense.get(share.expense_id).push(share);
            });
            expenses.forEach((expense) => { expense.shares = sharesByExpense.get(expense.id) || []; });
        }
        renderExpenses();
    }

    function renderExpenses() {
        expenseList.replaceChildren();
        const totalCents = expenses.reduce((sum, expense) => sum + Number(expense.amount_cents), 0);
        const unpaidCents = expenses.reduce((sum, expense) => sum + expense.shares
            .filter((share) => !share.paid_at)
            .reduce((shareSum, share) => shareSum + Number(share.share_cents), 0), 0);
        expenseTotal.textContent = formatCurrency(totalCents);
        expenseOutstanding.textContent = formatCurrency(unpaidCents);
        expenseEmpty.hidden = expenses.length > 0;
        expenseEmpty.textContent = "Ancora nessuna spesa. Aggiungi la prima qui sopra.";

        expenses.forEach((expense) => {
            const wrapper = document.createElement("li");
            wrapper.className = "expense-entry";
            const row = document.createElement("div");
            row.className = "entry-row";
            const icon = document.createElement("span");
            icon.className = "entry-icon";
            icon.setAttribute("aria-hidden", "true");
            icon.textContent = "€";
            const description = document.createElement("span");
            description.className = "entry-description";
            const title = document.createElement("strong");
            title.textContent = expense.description;
            const details = document.createElement("small");
            const payerName = memberById.get(expense.paid_by)?.name || "Coinquilino";
            details.textContent = `Pagata da ${payerName} · ${new Date(`${expense.expense_date}T00:00:00`).toLocaleDateString("it-IT")}`;
            description.append(title, details);
            const amount = document.createElement("span");
            amount.className = "entry-amount";
            amount.textContent = formatCurrency(expense.amount_cents);
            const remove = document.createElement("button");
            remove.className = "delete-entry";
            remove.type = "button";
            remove.textContent = "×";
            remove.setAttribute("aria-label", `Elimina spesa: ${expense.description}`);
            remove.addEventListener("click", async () => {
                const { error } = await client.from("expenses").delete()
                    .eq("id", expense.id).eq("household_id", householdId);
                if (error) {
                    formMessage.textContent = "Non sono riuscito a eliminare la spesa.";
                    return;
                }
                await loadExpenses();
            });
            row.append(icon, description, amount, remove);

            const tracking = document.createElement("div");
            tracking.className = "payment-tracking";
            const remaining = expense.shares.filter((share) => !share.paid_at)
                .reduce((sum, share) => sum + Number(share.share_cents), 0);
            const unpaidText = document.createElement("p");
            unpaidText.className = "unpaid-amount";
            unpaidText.textContent = `Da pagare: ${formatCurrency(remaining)}`;
            const options = document.createElement("div");
            options.className = "paid-options";
            let paidCount = 0;

            expense.shares.forEach((share) => {
                const paid = Boolean(share.paid_at);
                if (paid) paidCount += 1;
                const person = memberById.get(share.user_id);
                const label = document.createElement("label");
                label.className = `paid-person${paid ? " is-paid" : ""}`;
                const checkbox = document.createElement("input");
                checkbox.type = "checkbox";
                checkbox.checked = paid;
                checkbox.disabled = share.user_id !== user.id && !members.some((member) => member.id === user.id && member.role === "owner");
                checkbox.setAttribute("aria-label", `${paid ? "Segna come non pagata" : "Segna come pagata"}: ${person?.name || "coinquilino"}`);
                const text = document.createElement("span");
                text.textContent = `${person?.name || "Coinquilino"}: ${formatCurrency(share.share_cents)}`;
                label.append(checkbox, text);
                checkbox.addEventListener("change", async () => {
                    const { error } = await client.from("expense_shares")
                        .update({ paid_at: checkbox.checked ? new Date().toISOString() : null })
                        .eq("id", share.id).eq("household_id", householdId);
                    if (error) {
                        checkbox.checked = paid;
                        formMessage.textContent = "Puoi aggiornare solo la tua quota, oppure chiedere al proprietario della casa.";
                        return;
                    }
                    await loadExpenses();
                });
                options.append(label);
            });

            const progress = document.createElement("span");
            progress.className = "paid-progress";
            progress.textContent = `${paidCount}/${expense.shares.length} pagate`;
            tracking.append(unpaidText, options, progress);
            wrapper.append(row, tracking);
            expenseList.append(wrapper);
        });
    }

    function setDateToToday() {
        const today = new Date();
        dateField.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    }

    expenseForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        formMessage.textContent = "";
        const data = new FormData(expenseForm);
        const participantIds = data.getAll("participants");
        if (!participantIds.length) {
            formMessage.textContent = "Seleziona almeno una persona con cui dividere la spesa.";
            return;
        }

        const button = expenseForm.querySelector('button[type="submit"]');
        button.disabled = true;
        const amountCents = Math.round(Number(data.get("amount")) * 100);
        const { error } = await client.rpc("create_expense_with_shares", {
            p_household_id: householdId,
            p_description: data.get("name").trim(),
            p_amount_cents: amountCents,
            p_paid_by: data.get("payer"),
            p_expense_date: data.get("date"),
            p_share_user_ids: participantIds,
        });
        button.disabled = false;

        if (error) {
            formMessage.textContent = "Non sono riuscito a registrare la spesa. Verifica che la migrazione delle spese sia stata applicata.";
            formMessage.classList.add("is-error");
            return;
        }
        formMessage.classList.remove("is-error");
        expenseForm.reset();
        setDateToToday();
        await loadExpenses();
    });

    clearExpensesButton.addEventListener("click", async () => {
        if (!expenses.length || !window.confirm("Vuoi eliminare tutte le spese registrate?")) return;
        const { error } = await client.from("expenses").delete().eq("household_id", householdId);
        if (error) {
            formMessage.textContent = "Non sono riuscito a rimuovere le spese.";
            return;
        }
        await loadExpenses();
    });

    setDateToToday();
    await loadExpenses();
})();
