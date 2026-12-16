// Gestione dei membri autenticati della casa nel database.
(async function initializeRoommates() {
    const context = await window.ourHomeContext;
    if (!context) return;

    const { client, user, householdId } = context;
    const roommateForm = document.querySelector("#roommate-form");
    const roommateList = document.querySelector("#roommate-list");
    const roommateEmpty = document.querySelector("#roommate-empty");
    const roommateTotal = document.querySelector("#roommate-total");
    const roommateMessage = document.querySelector("#roommate-message");
    const codeInput = document.querySelector("#roommate-code");
    const colors = ["avatar-green", "avatar-sand", "avatar-rose", "avatar-blue"];
    let members = context.members;
    const currentMember = members.find((member) => member.id === user.id);
    const isOwner = currentMember?.role === "owner";

    // L'ingresso tramite codice è aperto a ogni utente autenticato.

    async function refreshMembers() {
        const { data: rows, error } = await client.from("household_members")
            .select("user_id, role, display_name")
            .eq("household_id", householdId)
            .is("left_at", null);
        if (error) {
            roommateMessage.textContent = "Non riesco a caricare il gruppo. Ricarica la pagina e riprova.";
            roommateMessage.classList.add("is-error");
            return;
        }
        members = rows.map((row) => ({
            id: row.user_id,
            role: row.role,
            name: row.display_name || "Coinquilino",
        }));
        context.members = members;
        renderMembers();
    }

    function renderMembers() {
        roommateList.replaceChildren();
        roommateTotal.textContent = members.length;
        roommateEmpty.hidden = members.length > 0;
        roommateEmpty.textContent = "Ancora nessun coinquilino.";

        members.forEach((member, index) => {
            const row = document.createElement("li");
            row.className = "roommate-row";
            const avatar = document.createElement("span");
            avatar.className = `avatar ${colors[index % colors.length]}`;
            avatar.setAttribute("aria-hidden", "true");
            avatar.textContent = member.name.trim().charAt(0).toUpperCase();
            const info = document.createElement("span");
            info.className = "roommate-info";
            const name = document.createElement("strong");
            name.textContent = `${member.name}${member.id === user.id ? " (Tu)" : ""}`;
            const role = document.createElement("small");
            role.textContent = member.role === "owner" ? "Proprietario della casa" : "Coinquilino";
            info.append(name, role);

            row.append(avatar, info);
            if (isOwner && member.id !== user.id) {
                const remove = document.createElement("button");
                remove.className = "delete-roommate";
                remove.type = "button";
                remove.textContent = "×";
                remove.setAttribute("aria-label", `Rimuovi ${member.name} dalla casa`);
                remove.addEventListener("click", async () => {
                    const { error } = await client.rpc("remove_household_member", {
                        p_household_id: householdId,
                        p_user_id: member.id,
                    });
                    if (error) {
                        showMessage("Non sono riuscito a rimuovere il coinquilino. Verifica che la migrazione sia stata applicata.", true);
                        return;
                    }
                    await refreshMembers();
                });
                row.append(remove);
            }
            roommateList.append(row);
        });
    }

    function showMessage(message, isError = false) {
        roommateMessage.textContent = message;
        roommateMessage.classList.toggle("is-error", isError);
    }

    roommateForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const code = codeInput.value.trim();
        if (!code) return;
        const button = roommateForm.querySelector('button[type="submit"]');
        button.disabled = true;
        showMessage("Verifico il codice…");
        const { data: joinedHouseholdId, error } = await client.rpc("join_household_by_code", { p_code: code });
        button.disabled = false;

        if (error) {
            if (error.code === "P0002") {
                showMessage("Codice non valido. Controllalo e riprova.", true);
            } else if (error.code === "42501") {
                showMessage("Accedi di nuovo per usare il codice d'invito.", true);
            } else {
                showMessage(`Errore durante l'aggiunta (${error.code || "Supabase"}): ${error.message}`, true);
            }
            return;
        }
        window.localStorage.setItem("ourhome.activeHouseholdId", joinedHouseholdId);
        showMessage("Accesso riuscito. Apro la casa…");
        window.location.assign("dashboard.html");
    });

    renderMembers();
})();
