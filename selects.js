// Sostituisce le tendine native con menu accessibili e personalizzabili.
document.documentElement.classList.add("has-custom-selects");

function enhanceSelect(select) {
    if (select.dataset.enhanced === "true") return;
    select.dataset.enhanced = "true";
    select.dataset.wasRequired = select.required ? "true" : "false";
    select.required = false;
    select.classList.add("enhanced-native-select");
    select.tabIndex = -1;
    select.setAttribute("aria-hidden", "true");

    const wrapper = document.createElement("div");
    wrapper.className = "custom-select";
    select.parentNode.insertBefore(wrapper, select);
    wrapper.append(select);

    const trigger = document.createElement("button");
    trigger.className = "custom-select-trigger";
    trigger.type = "button";
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-label", select.labels?.[0]?.textContent.trim() || "Scegli un'opzione");

    const menu = document.createElement("div");
    menu.className = "custom-select-menu";
    menu.hidden = true;
    menu.id = `menu-${select.id || Math.random().toString(36).slice(2)}`;
    menu.setAttribute("role", "listbox");
    menu.setAttribute("aria-label", select.labels?.[0]?.textContent.trim() || "Opzioni disponibili");
    trigger.setAttribute("aria-controls", menu.id);

    const error = document.createElement("span");
    error.className = "custom-select-error";
    error.textContent = "Scegli un'opzione per continuare.";
    error.hidden = true;

    wrapper.append(trigger, menu, error);

    function closeMenu(returnFocus = false) {
        wrapper.classList.remove("is-open");
        menu.hidden = true;
        trigger.setAttribute("aria-expanded", "false");
        if (returnFocus) trigger.focus();
    }

    function chooseOption(option) {
        if (option.disabled) return;
        select.value = option.value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
        error.hidden = true;
        trigger.removeAttribute("aria-invalid");
        renderMenu();
        closeMenu(true);
    }

    function renderMenu() {
        menu.replaceChildren();
        const selectedOption = [...select.options].find((option) => option.value === select.value);
        trigger.textContent = selectedOption?.textContent.trim() || "Seleziona un'opzione";

        [...select.options].forEach((option, index) => {
            const item = document.createElement("button");
            item.className = "custom-select-option";
            item.type = "button";
            item.setAttribute("role", "option");
            item.setAttribute("aria-selected", option.value === select.value ? "true" : "false");
            item.disabled = option.disabled;
            item.tabIndex = -1;
            item.textContent = option.textContent.trim();
            item.addEventListener("click", () => chooseOption(option));
            item.addEventListener("keydown", (event) => {
                const available = [...menu.querySelectorAll(".custom-select-option:not(:disabled)")];
                const currentIndex = available.indexOf(item);
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    event.preventDefault();
                    const direction = event.key === "ArrowDown" ? 1 : -1;
                    available[(currentIndex + direction + available.length) % available.length]?.focus();
                } else if (event.key === "Home" || event.key === "End") {
                    event.preventDefault();
                    available[event.key === "Home" ? 0 : available.length - 1]?.focus();
                } else if (event.key === "Escape") {
                    event.preventDefault();
                    closeMenu(true);
                } else if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    chooseOption(option);
                }
            });
            menu.append(item);
            if (option.value === select.value) item.dataset.selectedIndex = String(index);
        });
    }

    function openMenu() {
        document.querySelectorAll(".custom-select.is-open").forEach((other) => {
            if (other !== wrapper) {
                other.classList.remove("is-open");
                const otherMenu = other.querySelector(".custom-select-menu");
                const otherTrigger = other.querySelector(".custom-select-trigger");
                if (otherMenu) otherMenu.hidden = true;
                otherTrigger?.setAttribute("aria-expanded", "false");
            }
        });
        renderMenu();
        wrapper.classList.add("is-open");
        menu.hidden = false;
        trigger.setAttribute("aria-expanded", "true");
        const selected = menu.querySelector('[aria-selected="true"]:not(:disabled)');
        (selected || menu.querySelector(".custom-select-option:not(:disabled)"))?.focus();
    }

    trigger.addEventListener("click", () => {
        if (menu.hidden) openMenu();
        else closeMenu();
    });
    trigger.addEventListener("keydown", (event) => {
        if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
            event.preventDefault();
            openMenu();
        }
    });
    select.labels?.[0]?.addEventListener("click", (event) => {
        event.preventDefault();
        trigger.focus();
        openMenu();
    });
    select.addEventListener("change", () => {
        renderMenu();
        error.hidden = true;
        trigger.removeAttribute("aria-invalid");
    });
    document.addEventListener("click", (event) => {
        const labelClicked = select.labels?.[0]?.contains(event.target);
        if (!wrapper.contains(event.target) && !labelClicked) closeMenu();
    });

    // Rende visibili anche le opzioni aggiunte dopo l'inizializzazione.
    const observer = new MutationObserver(renderMenu);
    observer.observe(select, { childList: true, subtree: true, attributes: true });

    renderMenu();
    if (select.dataset.wasRequired === "true") {
        select.form?.addEventListener("submit", (event) => {
            if (!select.value) {
                event.preventDefault();
                event.stopImmediatePropagation();
                error.hidden = false;
                trigger.setAttribute("aria-invalid", "true");
                trigger.focus();
                openMenu();
            }
        }, true);
    }
}

document.querySelectorAll("select").forEach(enhanceSelect);
