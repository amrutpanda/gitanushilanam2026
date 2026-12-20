// First closed instant. Both registration APIs enforce REGISTRATION_DEADLINE independently.
(() => {
    const closesAt = Date.parse("2026-12-21T11:42:00+05:30");
    const closedPage = document.getElementById("registration-closed");
    let timer;

    function checkWindow() {
        clearTimeout(timer);
        const remaining = closesAt - Date.now();
        if (remaining > 0) {
            timer = setTimeout(checkWindow, Math.min(remaining, 2147483647));
            return true;
        }

        closedPage.hidden = false;
        document.title = "Registration closed · Gitanushilanam 2026";
        // Preserve any confirmation still being read at the cutoff.
        const openPage = document.getElementById("registration-open");
        if (openPage) {
            openPage.hidden = true;
            document.getElementById("competitionForm").inert = true;
            document.getElementById("registerAnotherButton").hidden = true;
        }
        window.removeEventListener("pageshow", checkWindow);
        document.removeEventListener("visibilitychange", checkWindow);
        return false;
    }

    document.getElementById("registration-check").remove();
    if (!checkWindow()) return;
    window.addEventListener("pageshow", checkWindow);
    document.addEventListener("visibilitychange", checkWindow);

    // Load the institute helper (when present), form handlers and Turnstile in that order.
    const template = document.getElementById("registration-template");
    const sources = [...template.content.querySelectorAll("script[src]")];
    sources.forEach(script => script.remove());
    template.replaceWith(template.content);
    const loading = document.getElementById("form-loading");
    const form = document.getElementById("competitionForm");

    async function loadForm() {
        for (const original of sources) {
            await new Promise((resolve, reject) => {
                const script = document.createElement("script");
                script.onload = resolve;
                script.onerror = reject;
                script.src = original.src;
                document.body.appendChild(script);
            });
            if (original.src.includes("/institute-registration.js") && !window.instituteRegistration) {
                throw new Error("School registration could not start.");
            }
        }
        if (!window.onTurnstileSuccess) throw new Error("Registration could not start.");
        if (checkWindow()) {
            loading.hidden = true;
            form.inert = false;
        }
    }
    loadForm().catch(() => {
        loading.textContent = "Registration could not load. Refresh the page to try again.";
    });
})();
