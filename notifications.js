// Avvisi live per le modifiche apportate dagli altri membri della casa.
(async function startHouseNotifications() {
    const client = window.ourHomeSupabase;
    if (!client) return;
    const { data: { user } } = await client.auth.getUser();
    if (!user) return;
    const { data: memberships } = await client.from("household_members")
        .select("household_id").eq("user_id", user.id).is("left_at", null);
    if (!memberships?.length) return;

    const toast = document.createElement("aside");
    toast.className = "ourhome-notification";
    toast.setAttribute("role", "status");
    toast.hidden = true;
    document.body.append(toast);
    const permissionButton = document.createElement("button");
    permissionButton.type = "button";
    permissionButton.className = "notification-permission";
    permissionButton.textContent = "Attiva notifiche";
    permissionButton.hidden = !("Notification" in window) || Notification.permission !== "default";
    document.querySelector(".account-menu-panel")?.append(permissionButton);
    permissionButton.addEventListener("click", async () => {
        await Notification.requestPermission();
        permissionButton.hidden = true;
    });

    const { data: unread } = await client.from("household_notifications")
        .select("id, message").eq("recipient_id", user.id).is("read_at", null)
        .order("created_at", { ascending: false }).limit(5);
    if (unread?.length) {
        toast.textContent = unread[0].message;
        toast.hidden = false;
        window.setTimeout(() => { toast.hidden = true; }, 6500);
        await client.from("household_notifications")
            .update({ read_at: new Date().toISOString() })
            .in("id", unread.map((notice) => notice.id));
    }

    const channel = client.channel(`house-notifications-${user.id}`)
        .on("postgres_changes", {
            event: "INSERT", schema: "public", table: "household_notifications",
            filter: `recipient_id=eq.${user.id}`,
        }, ({ new: notice }) => {
            toast.textContent = notice.message;
            toast.hidden = false;
            window.clearTimeout(toast.hideTimer);
            toast.hideTimer = window.setTimeout(() => { toast.hidden = true; }, 6500);
            if ("Notification" in window && Notification.permission === "granted") {
                new Notification("OurHome", { body: notice.message });
            }
        }).subscribe();
    window.addEventListener("pagehide", () => client.removeChannel(channel), { once: true });
})();
