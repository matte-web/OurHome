// Recupera sessione, casa attiva e coinquilini per le pagine interne.
window.ourHomeContext = (async () => {
    const client = window.ourHomeSupabase;
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) {
        window.location.replace("login.html");
        return null;
    }

    const { data: memberships, error: membershipError } = await client
        .from("household_members")
        .select("household_id, role")
        .eq("user_id", user.id)
        .is("left_at", null);

    if (membershipError) {
        showContextError("Non riesco a caricare i dati della casa. Ricarica la pagina e riprova.");
        return null;
    }
    if (!memberships?.length) {
        window.location.replace("dashboard.html");
        return null;
    }

    const householdIds = memberships.map((membership) => membership.household_id);
    const savedHouseholdId = window.localStorage.getItem("ourhome.activeHouseholdId");
    const householdId = householdIds.includes(savedHouseholdId) ? savedHouseholdId : householdIds[0];
    window.localStorage.setItem("ourhome.activeHouseholdId", householdId);

    const { data: households, error: householdsError } = await client
        .from("households")
        .select("id, name")
        .in("id", householdIds);
    if (householdsError) {
        showContextError("Non riesco a caricare l'elenco delle case.");
        return null;
    }
    populateHouseholdSwitcher(households || [], householdId);

    const { data: memberRows, error: memberError } = await client
        .from("household_members")
        .select("user_id, role, display_name")
        .eq("household_id", householdId)
        .is("left_at", null);
    if (memberError) {
        showContextError("Non riesco a caricare i coinquilini della casa.");
        return null;
    }

    const members = memberRows.map((member) => ({
        id: member.user_id,
        role: member.role,
        name: member.display_name || "Coinquilino",
    }));

    window.ourHomeHouseholdId = householdId;
    return { client, user, householdId, members, households: households || [], memberships };
})();

function populateHouseholdSwitcher(households, activeHouseholdId) {
    document.querySelectorAll(".household-switcher").forEach((container) => {
        container.replaceChildren();
        if (!households.length) return;

        const label = document.createElement("p");
        label.className = "household-switcher-label";
        label.textContent = "Le tue case";
        container.append(label);

        households.forEach((household) => {
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = household.name;
            button.classList.toggle("is-active", household.id === activeHouseholdId);
            if (household.id === activeHouseholdId) button.setAttribute("aria-current", "true");
            button.addEventListener("click", () => {
                window.localStorage.setItem("ourhome.activeHouseholdId", household.id);
                window.location.assign(window.location.pathname);
            });
            container.append(button);
        });
    });
}

window.ourHomeContext.then((context) => {
    if (!context) return;
    const isOwner = context.members.some((member) => member.id === context.user.id && member.role === "owner");
    document.querySelectorAll(".edit-household-link").forEach((link) => {
        link.hidden = !isOwner;
    });
    document.querySelectorAll(".account-menu-panel").forEach((menu) => {
        const leave = document.createElement("button");
        leave.type = "button";
        leave.className = "leave-household-button";
        leave.textContent = "Esci da questa casa";
        leave.addEventListener("click", async () => {
            if (!window.confirm("Vuoi davvero uscire da questa casa?")) return;
            leave.disabled = true;
            const { error } = await context.client.rpc("leave_household", { p_household_id: context.householdId });
            if (error) {
                window.alert(error.message.includes("Create or invite")
                    ? "Invita prima almeno un'altra persona: il proprietario non può lasciare la casa da solo."
                    : "Non sono riuscito a farti uscire dalla casa. Riprova.");
                leave.disabled = false;
                return;
            }
            window.localStorage.removeItem("ourhome.activeHouseholdId");
            window.location.assign("dashboard.html");
        });
        menu.append(leave);
    });
});

function showContextError(message) {
    let status = document.querySelector("#app-context-error");
    if (!status) {
        status = document.createElement("p");
        status.id = "app-context-error";
        status.className = "page-context-error";
        status.setAttribute("role", "alert");
        document.body.prepend(status);
    }
    status.textContent = message;
}

document.querySelectorAll(".logout").forEach((link) => {
    link.addEventListener("click", async (event) => {
        event.preventDefault();
        await window.ourHomeSupabase.auth.signOut();
        window.location.assign("index.html");
    });
});
