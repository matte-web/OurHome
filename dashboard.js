// Il riepilogo legge dati e sessione dal database della casa attiva.
const dashboardMain = document.querySelector("#riepilogo");
const dashboardLoading = document.querySelector("#dashboard-loading");
const householdSetup = document.querySelector("#household-setup");
const householdForm = document.querySelector("#household-form");
const householdNameInput = document.querySelector("#household-name");
const householdMessage = document.querySelector("#household-message");
const editHouseholdLink = document.querySelector(".edit-household-link");
const editHouseholdDialog = document.querySelector("#edit-household-dialog");
const editHouseholdForm = document.querySelector("#edit-household-form");
const editHouseholdName = document.querySelector("#edit-household-name");
const editHouseholdMessage = document.querySelector("#edit-household-message");
const editHouseholdMemberNameLink = document.querySelector(".edit-household-name-link");
const editHouseholdMemberNameDialog = document.querySelector("#edit-household-name-dialog");
const editHouseholdMemberNameForm = document.querySelector("#edit-household-name-form");
const editHouseholdMemberName = document.querySelector("#edit-household-member-name");
const editHouseholdMemberNameMessage = document.querySelector("#edit-household-name-message");
let currentHouseholdId = null;
let currentUserId = null;
const client = window.ourHomeSupabase;

document.querySelectorAll(".logout").forEach((link) => {
    link.addEventListener("click", async (event) => {
        event.preventDefault();
        await client.auth.signOut();
        window.location.assign("index.html");
    });
});

function showHouseholdSetup(show) {
    dashboardMain.hidden = false;
    householdSetup.hidden = !show;
    [...dashboardMain.children].forEach((child) => {
        if (child !== householdSetup) child.hidden = show;
    });
    dashboardLoading.hidden = true;
    if (show) {
        editHouseholdLink.hidden = true;
        editHouseholdMemberNameLink.hidden = true;
    }
}

function showSetupMessage(message, isError = false) {
    householdMessage.textContent = message;
    householdMessage.classList.toggle("is-error", isError);
}

async function populateDashboardHouseholdSwitcher(memberships, activeHouseholdId) {
    const container = document.querySelector(".household-switcher");
    container.replaceChildren();
    if (!memberships.length) return;

    const { data: households, error } = await client.from("households")
        .select("id, name")
        .in("id", memberships.map((membership) => membership.household_id));
    if (error) return;

    const label = document.createElement("p");
    label.className = "household-switcher-label";
    label.textContent = "Le tue case";
    container.append(label);
    (households || []).forEach((household) => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = household.name;
        button.classList.toggle("is-active", household.id === activeHouseholdId);
        if (household.id === activeHouseholdId) button.setAttribute("aria-current", "true");
        button.addEventListener("click", () => {
            window.localStorage.setItem("ourhome.activeHouseholdId", household.id);
            window.location.assign("dashboard.html");
        });
        container.append(button);
    });
}

// Carica le attività, le spese e le persone collegate alla casa.
async function loadHouseholdSummary(householdId, userId) {
    const [householdResult, memberResult, activityResult, expenseResult] = await Promise.all([
        client.from("households").select("name").eq("id", householdId).single(),
        client.from("household_members").select("user_id, role, display_name").eq("household_id", householdId).is("left_at", null),
        client.from("activities").select("id, title, assigned_to, due_on, is_done, created_at").eq("household_id", householdId).order("created_at", { ascending: false }),
        client.from("expenses").select("id, description, amount_cents, paid_by, expense_date").eq("household_id", householdId).order("expense_date", { ascending: false }),
    ]);

    if (householdResult.error || memberResult.error || activityResult.error || expenseResult.error) {
        dashboardLoading.hidden = false;
        dashboardLoading.textContent = "Non riesco a caricare il riepilogo. Ricarica la pagina e riprova.";
        return;
    }

    const memberRows = memberResult.data || [];
    const members = memberRows.map((member) => ({
        id: member.user_id,
        role: member.role,
        name: member.display_name || "Coinquilino",
    }));
    const memberById = new Map(members.map((member) => [member.id, member]));

    document.querySelector("#household-name-title").textContent = householdResult.data.name;
    const isOwner = memberRows.some((member) => member.user_id === userId && member.role === "owner");
    editHouseholdLink.hidden = !isOwner;
    editHouseholdName.value = householdResult.data.name;
    const ownMembership = memberRows.find((member) => member.user_id === userId);
    editHouseholdMemberNameLink.hidden = !ownMembership;
    editHouseholdMemberName.value = ownMembership?.display_name || "";
    if (isOwner && new URLSearchParams(window.location.search).has("edit-house")) {
        editHouseholdDialog.showModal();
        window.history.replaceState(null, "", window.location.pathname);
    }
    if (ownMembership && new URLSearchParams(window.location.search).has("edit-home-name")) {
        editHouseholdMemberNameDialog.showModal();
        window.history.replaceState(null, "", window.location.pathname);
    }
    document.querySelector("#roommate-count").textContent = `${members.length} ${members.length === 1 ? "persona" : "persone"}`;

    const activities = activityResult.data || [];
    const openActivities = activities.filter((activity) => !activity.is_done);
    document.querySelector("#open-activity-count").textContent = openActivities.length;
    const taskList = document.querySelector("#task-summary");
    taskList.replaceChildren();
    document.querySelector("#summary-empty").hidden = activities.length > 0;
    openActivities.slice(0, 3).forEach((activity) => {
        const row = document.createElement("li");
        const label = document.createElement("label");
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.setAttribute("aria-label", `Segna come completata: ${activity.title}`);
        checkbox.addEventListener("change", async () => {
            const { error } = await client.from("activities").update({ is_done: checkbox.checked })
                .eq("id", activity.id).eq("household_id", householdId);
            if (error) {
                checkbox.checked = false;
                return;
            }
            await loadHouseholdSummary(householdId, userId);
        });
        const text = document.createElement("span");
        const title = document.createElement("strong");
        title.textContent = activity.title;
        const details = document.createElement("small");
        const parts = [];
        if (activity.assigned_to) parts.push(memberById.get(activity.assigned_to)?.name || "Coinquilino");
        if (activity.due_on) parts.push(new Date(`${activity.due_on}T00:00:00`).toLocaleDateString("it-IT"));
        details.textContent = parts.join(" · ") || "Nessuna scadenza";
        text.append(title, details);
        label.append(checkbox, text);
        row.append(label);
        taskList.append(row);
    });

    const expenses = expenseResult.data || [];
    const expenseList = document.querySelector("#expense-summary");
    expenseList.replaceChildren();
    document.querySelector("#expense-empty").hidden = expenses.length > 0;
    let outstandingCents = 0;
    if (expenses.length) {
        const expenseIds = expenses.map((expense) => expense.id);
        const { data: shares, error: sharesError } = await client.from("expense_shares")
            .select("expense_id, share_cents, paid_at")
            .eq("household_id", householdId)
            .in("expense_id", expenseIds);
        if (sharesError) {
            dashboardLoading.hidden = false;
            dashboardLoading.textContent = "Non riesco a caricare le quote delle spese.";
            return;
        }
        (shares || []).forEach((share) => {
            if (!share.paid_at) outstandingCents += Number(share.share_cents);
        });
        expenses.slice(0, 2).forEach((expense) => {
            const row = document.createElement("li");
            const icon = document.createElement("span");
            icon.className = "expense-icon";
            icon.setAttribute("aria-hidden", "true");
            icon.textContent = "€";
            const description = document.createElement("span");
            description.className = "expense-description";
            const title = document.createElement("strong");
            title.textContent = expense.description;
            const details = document.createElement("small");
            const payerName = memberById.get(expense.paid_by)?.name || "Coinquilino";
            details.textContent = `${payerName} · ${new Date(`${expense.expense_date}T00:00:00`).toLocaleDateString("it-IT")}`;
            description.append(title, details);
            const amount = document.createElement("span");
            amount.className = "expense-amount";
            amount.textContent = (Number(expense.amount_cents) / 100).toLocaleString("it-IT", { style: "currency", currency: "EUR" });
            row.append(icon, description, amount);
            expenseList.append(row);
        });
    }
    document.querySelector("#expense-total").textContent = (outstandingCents / 100).toLocaleString("it-IT", { style: "currency", currency: "EUR" });

    const roommateList = document.querySelector("#roommate-summary");
    roommateList.replaceChildren();
    document.querySelector("#roommate-empty").hidden = members.length > 0;
    const avatarColors = ["avatar-green", "avatar-sand", "avatar-rose", "avatar-blue"];
    members.slice(0, 4).forEach((member, index) => {
        const row = document.createElement("li");
        const avatar = document.createElement("span");
        avatar.className = `avatar ${avatarColors[index % avatarColors.length]}`;
        avatar.setAttribute("aria-hidden", "true");
        avatar.textContent = member.name.trim().charAt(0).toUpperCase();
        const details = document.createElement("span");
        const name = document.createElement("strong");
        name.textContent = member.id === userId ? `${member.name} (Tu)` : member.name;
        const role = document.createElement("small");
        role.textContent = member.role === "owner" ? "Proprietario" : "Coinquilino";
        details.append(name, role);
        row.append(avatar, details);
        roommateList.append(row);
    });
}

async function initializeDashboard() {
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) {
        window.location.replace("login.html");
        return;
    }
    currentUserId = user.id;

    const { data: memberships, error: membershipError } = await client.from("household_members")
        .select("household_id, role")
        .eq("user_id", user.id)
        .is("left_at", null);
    if (membershipError) {
        dashboardLoading.textContent = "Non riesco a verificare la casa. Ricarica la pagina e riprova.";
        return;
    }
    const activeMemberships = memberships || [];
    if (!activeMemberships.length) {
        window.localStorage.removeItem("ourhome.activeHouseholdId");
        await populateDashboardHouseholdSwitcher([]);
        showHouseholdSetup(true);
        return;
    }

    const createAnotherHouse = new URLSearchParams(window.location.search).has("create-house");
    const householdIds = activeMemberships.map((membership) => membership.household_id);
    const savedHouseholdId = window.localStorage.getItem("ourhome.activeHouseholdId");
    const householdId = householdIds.includes(savedHouseholdId) ? savedHouseholdId : householdIds[0];
    window.localStorage.setItem("ourhome.activeHouseholdId", householdId);
    await populateDashboardHouseholdSwitcher(activeMemberships, householdId);

    if (createAnotherHouse) {
        document.querySelector("#household-title").textContent = "Crea un'altra casa";
        document.querySelector("#cancel-household-setup").hidden = false;
        showHouseholdSetup(true);
        return;
    }

    document.querySelector("#household-title").textContent = "Crea la tua casa";
    document.querySelector("#cancel-household-setup").hidden = true;
    currentHouseholdId = householdId;
    window.ourHomeHouseholdId = householdId;
    showHouseholdSetup(false);
    await loadHouseholdSummary(householdId, user.id);
}

// Il trigger del database aggiunge automaticamente chi crea la casa come proprietario.
householdForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = householdNameInput.value.trim();
    if (!name) return;
    const button = householdForm.querySelector('button[type="submit"]');
    button.disabled = true;
    showSetupMessage("Creo la casa…");
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) {
        showSetupMessage("La sessione è scaduta. Accedi di nuovo.", true);
        button.disabled = false;
        return;
    }

    // Imposto l'ID nel browser così non serve chiedere la riga inserita con una SELECT.
    const householdId = window.crypto?.randomUUID
        ? window.crypto.randomUUID()
        : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (character) => {
            const random = Math.random() * 16 | 0;
            return (character === "x" ? random : (random & 0x3 | 0x8)).toString(16);
        });
    const { error } = await client.from("households")
        .insert({ id: householdId, name, created_by: user.id });
    button.disabled = false;
    if (error) {
        showSetupMessage(`Non sono riuscito a creare la casa: ${error.message}`, true);
        return;
    }
    window.localStorage.setItem("ourhome.activeHouseholdId", householdId);
    householdNameInput.value = "";
    window.history.replaceState(null, "", window.location.pathname);
    await initializeDashboard();
});

document.querySelector("#cancel-household-setup").addEventListener("click", () => {
    window.history.replaceState(null, "", window.location.pathname);
    initializeDashboard();
});

document.querySelector("#cancel-edit-household").addEventListener("click", () => {
    editHouseholdDialog.close();
});

document.querySelector("#cancel-edit-household-name").addEventListener("click", () => {
    editHouseholdMemberNameDialog.close();
});

editHouseholdMemberNameForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const displayName = editHouseholdMemberName.value.trim();
    if (!displayName || !currentHouseholdId || !currentUserId) return;
    const submitButton = editHouseholdMemberNameForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    editHouseholdMemberNameMessage.textContent = "Salvo il nome per questa casa…";
    editHouseholdMemberNameMessage.classList.remove("is-error");
    const { error } = await client.from("household_members")
        .update({ display_name: displayName })
        .eq("household_id", currentHouseholdId)
        .eq("user_id", currentUserId);
    submitButton.disabled = false;
    if (error) {
        editHouseholdMemberNameMessage.textContent = `Non sono riuscito a cambiare il nome: ${error.message}`;
        editHouseholdMemberNameMessage.classList.add("is-error");
        return;
    }
    editHouseholdMemberNameDialog.close();
    await loadHouseholdSummary(currentHouseholdId, currentUserId);
});

editHouseholdForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = editHouseholdName.value.trim();
    if (!name || !currentHouseholdId) return;
    const submitButton = editHouseholdForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    editHouseholdMessage.textContent = "Salvo le modifiche…";
    editHouseholdMessage.classList.remove("is-error");
    const { error } = await client.from("households").update({ name })
        .eq("id", currentHouseholdId);
    submitButton.disabled = false;
    if (error) {
        editHouseholdMessage.textContent = "Non sono riuscito a modificare il nome della casa. Riprova.";
        editHouseholdMessage.classList.add("is-error");
        return;
    }
    document.querySelector("#household-name-title").textContent = name;
    editHouseholdDialog.close();
});

initializeDashboard();
