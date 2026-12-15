// Collega i moduli esistenti a Supabase Auth.
const authClient = window.ourHomeSupabase;

function showAuthMessage(element, message, isError = false) {
    element.textContent = message;
    element.classList.toggle("is-error", isError);
}

function setFormBusy(form, busy) {
    const button = form.querySelector('button[type="submit"]');
    button.disabled = busy;
    button.setAttribute("aria-busy", String(busy));
}

const loginForm = document.querySelector("#login-form");
if (loginForm) {
    const message = document.querySelector("#auth-message");
    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        showAuthMessage(message, "Accesso in corso…");
        setFormBusy(loginForm, true);

        const formData = new FormData(loginForm);
        const { error } = await authClient.auth.signInWithPassword({
            email: formData.get("email").trim(),
            password: formData.get("password"),
        });

        setFormBusy(loginForm, false);
        if (error) {
            showAuthMessage(message, "Accesso non riuscito: controlla email e password.", true);
            return;
        }

        window.location.assign("dashboard.html");
    });
}

const registerForm = document.querySelector("#register-form");
if (registerForm) {
    const message = document.querySelector("#form-message");
    const password = document.querySelector("#password");
    const confirmPassword = document.querySelector("#confirm-password");

    registerForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        message.classList.remove("is-error");

        if (password.value !== confirmPassword.value) {
            showAuthMessage(message, "Le password non coincidono.", true);
            confirmPassword.focus();
            return;
        }

        showAuthMessage(message, "Creazione dell'account in corso…");
        setFormBusy(registerForm, true);
        const formData = new FormData(registerForm);
        const { data, error } = await authClient.auth.signUp({
            email: formData.get("email").trim(),
            password: password.value,
            options: {
                data: { display_name: formData.get("name").trim() },
            },
        });
        setFormBusy(registerForm, false);

        if (error) {
            showAuthMessage(message, "Non è stato possibile creare l'account. Controlla i dati e riprova.", true);
            return;
        }

        if (data.session) {
            showAuthMessage(message, "Account creato. Ti porto alla dashboard…");
            window.location.assign("dashboard.html");
        } else {
            showAuthMessage(message, "Account creato: controlla la tua email per confermare l'indirizzo, poi accedi.");
        }
    });
}
