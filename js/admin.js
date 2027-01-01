const ADMIN_API_BASE_URL =
    window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost"
        ? "http://127.0.0.1:8787"
        : "https://gitanushilanam-portal.panda2amrut.workers.dev";

const ADMIN_SESSION_STORAGE_KEY = "gitanushilanam_admin_session";
const PAGE_SIZE = 30;
const MAX_EMAIL_RECIPIENTS = 100;
const adminReadCache = window.createAdminReadCache();
let registrationLoadSequence = 0;

const LOCATION_DATA_MODULE_URL =
    "https://cdn.jsdelivr.net/npm/@countrystatecity/countries-browser@1.0.4/+esm";

/* =========================================================
   PAGE ELEMENTS
========================================================= */

const adminIdentity = document.getElementById("adminIdentity");
const adminRoleBadge = document.getElementById("adminRoleBadge");
const logoutButton = document.getElementById("logoutButton");

const filterForm = document.getElementById("filterForm");
const searchFilter = document.getElementById("searchFilter");
const competitionFilter = document.getElementById("competitionFilter");
const participantGroupFilter = document.getElementById("participantGroupFilter");
const countryFilter = document.getElementById("countryFilter");
const stateFilter = document.getElementById("stateFilter");
const reviewFilter = document.getElementById("reviewFilter");
const clearFiltersButton = document.getElementById("clearFiltersButton");

const registrationsBody = document.getElementById("registrationsBody");
const resultCount = document.getElementById("resultCount");
const dashboardStatus = document.getElementById("dashboardStatus");
const previousPageButton = document.getElementById("previousPageButton");
const nextPageButton = document.getElementById("nextPageButton");
const pageIndicator = document.getElementById("pageIndicator");
const registrationPanelDescription = document.getElementById("registrationPanelDescription");
const selectCurrentPageCheckbox = document.getElementById("selectCurrentPageCheckbox");

const emailForm = document.getElementById("emailForm");
const emailSubject = document.getElementById("emailSubject");
const emailMessage = document.getElementById("emailMessage");
const emailSelectedCount = document.getElementById("emailSelectedCount");
const emailFormStatus = document.getElementById("emailFormStatus");
const clearEmailSelectionButton = document.getElementById("clearEmailSelectionButton");
const sendEmailButton = document.getElementById("sendEmailButton");

const participantGroupChart = document.getElementById("participantGroupChart");
const competitionChart = document.getElementById("competitionChart");
const registrationTrendChart = document.getElementById("registrationTrendChart");

const refreshAdminsButton = document.getElementById("refreshAdminsButton");
const refreshAuditButton = document.getElementById("refreshAuditButton");
const adminUsersBody = document.getElementById("adminUsersBody");
const auditBody = document.getElementById("auditBody");

const editRegistrationModal = document.getElementById("editRegistrationModal");
const editRegistrationForm = document.getElementById("editRegistrationForm");
const editRegistrationId = document.getElementById("editRegistrationId");
const editRegistrationSubtitle = document.getElementById("editRegistrationSubtitle");
const editFormStatus = document.getElementById("editFormStatus");
const saveRegistrationButton = document.getElementById("saveRegistrationButton");
const deleteRegistrationSection = document.getElementById("deleteRegistrationSection");
const deleteRegistrationExpectedEmail = document.getElementById("deleteRegistrationExpectedEmail");
const deleteRegistrationConfirmation = document.getElementById("deleteRegistrationConfirmation");
const deleteRegistrationButton = document.getElementById("deleteRegistrationButton");

const editName = document.getElementById("editName");
const editGender = document.getElementById("editGender");
const editEmail = document.getElementById("editEmail");
const editAge = document.getElementById("editAge");
const editParticipantGroup = document.getElementById("editParticipantGroup");
const editInstitution = document.getElementById("editInstitution");
const editPhone = document.getElementById("editPhone");
const editWhatsapp = document.getElementById("editWhatsapp");
const editHeardFrom = document.getElementById("editHeardFrom");

const editCountry = document.getElementById("editCountry");
const editState = document.getElementById("editState");
const editCity = document.getElementById("editCity");
const editCountryManual = document.getElementById("editCountryManual");
const editStateManual = document.getElementById("editStateManual");
const editCityManual = document.getElementById("editCityManual");
const storedLocationNote = document.getElementById("storedLocationNote");

const editQuiz = document.getElementById("editQuiz");
const editShloka = document.getElementById("editShloka");
const editAnimated = document.getElementById("editAnimated");
const editTreasure = document.getElementById("editTreasure");

const summaryElements = {
    total: document.getElementById("totalRegistrations"),
    quiz: document.getElementById("quizRegistrations"),
    shloka: document.getElementById("shlokaRegistrations"),
    animated: document.getElementById("animatedRegistrations"),
    treasure: document.getElementById("treasureRegistrations")
};

const reviewElements = {
    needsReview: document.getElementById("reviewNeedsReview"),
    missingGroup: document.getElementById("reviewMissingGroup"),
    missingCountry: document.getElementById("reviewMissingCountry"),
    missingState: document.getElementById("reviewMissingState"),
    missingCity: document.getElementById("reviewMissingCity"),
    complete: document.getElementById("reviewComplete")
};

/* =========================================================
   LABELS / STATE
========================================================= */

const participantGroupLabels = {
    sub_junior: "Sub-Junior (Class 3–5)",
    junior: "Junior (Class 6–8)",
    senior: "Senior (Class 9–12)",
    youth_adult: "Youth / Adult (College / Adult)"
};

const competitionDefinitions = [
    ["bhagavad_gita_quiz", "Bhagavad Gita Quiz", "Quiz"],
    ["shloka_recitation", "Shloka Recitation", "Shloka"],
    ["animated_bg_video", "Gita Reel Making Challenge", "Reel"],
    ["treasure_hunt", "Treasure Hunt", "Treasure Hunt"]
];

const auditFieldLabels = {
    name: "Name",
    email: "Email",
    phone: "Phone",
    whatsapp: "WhatsApp",
    age: "Age",
    participant_group: "Participant Group",
    gender: "Gender",
    institution_organization: "Institution / Organization",
    country: "Country",
    state: "State / Province",
    city: "City",
    heard_from: "Heard From",
    bhagavad_gita_quiz: "Bhagavad Gita Quiz",
    shloka_recitation: "Shloka Recitation",
    animated_bg_video: "Gita Reel Making Challenge",
    treasure_hunt: "Treasure Hunt"
};

let currentAdmin = null;
let isSuperAdmin = false;
let currentPage = 1;
let totalPages = 1;
let currentTotal = 0;
let registrationCache = new Map();
let currentPageRegistrationIds = [];
let appliedRegistrationSearch = "";
let deleteRegistrationTarget = null;
const selectedRegistrationIds = new Set();
let pendingEmailRequestId = null;
let emailSendInProgress = false;
let locationDataModulePromise = null;
let editSelectedCountryCode = "";
let editSelectedStateCode = "";

/* =========================================================
   SESSION / API HELPERS
========================================================= */

function goToLogin() {
    clearDashboardSnapshots();
    sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    window.location.replace("admin-login.html");
}

function showDashboardStatus(message, isError = false) {
    dashboardStatus.textContent = message;
    dashboardStatus.classList.toggle("is-visible", Boolean(message));
    dashboardStatus.classList.toggle("is-error", isError);
}

function showEditStatus(message, state = "") {
    editFormStatus.textContent = message;
    editFormStatus.classList.toggle("is-error", state === "error");
    editFormStatus.classList.toggle("is-success", state === "success");
}

function showEmailStatus(message, state = "") {
    emailFormStatus.textContent = message;
    emailFormStatus.classList.toggle("is-error", state === "error");
    emailFormStatus.classList.toggle("is-success", state === "success");
}

function clearDashboardSnapshots() {
    adminReadCache.clear();
    registrationLoadSequence++;
}

function showFetchedAt(id, response) {
    const target = document.getElementById(id), timestamp = Number(response.headers.get('X-Admin-Fetched-At'));
    if (target && timestamp) target.textContent = 'Data fetched: ' + new Date(timestamp).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST. Refresh for the latest records.';
}

async function adminFetch(path, options = {}) {
    const sessionToken = sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY);
    if (!sessionToken) { goToLogin(); throw new Error('No active admin session.'); }
    const method = (options.method || 'GET').toUpperCase();
    // School filters/export use POST to send search criteria, but do not change records.
    const pathname = new URL(path, ADMIN_API_BASE_URL).pathname;
    const schoolRead = method === 'POST' && [
        '/admin/api/school-registrations',
        '/admin/api/school-registrations/export'
    ].includes(pathname);
    const writing = !['GET', 'HEAD'].includes(method) && !schoolRead;
    const send = async () => {
        const response = await fetch(`${ADMIN_API_BASE_URL}${path}`, {
            ...options, headers: { ...(options.headers || {}), Authorization: `Bearer ${sessionToken}` }
        });
        if (sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY) !== sessionToken) throw new Error('Admin session changed.');
        if (response.status === 401) { goToLogin(); throw new Error('Admin session expired.'); }
        if (response.status === 403) clearDashboardSnapshots();
        return response;
    };
    if (method === 'GET' && adminReadCache.accepts(path)) return adminReadCache.read(path, send, sessionToken);
    if (writing) clearDashboardSnapshots();
    try { return await send(); }
    finally { if (writing) clearDashboardSnapshots(); }
}

async function loadSession() {
    const response = await adminFetch("/api/admin/session");

    if (!response.ok) {
        goToLogin();
        return false;
    }

    const result = await response.json();

    if (!result.success) {
        goToLogin();
        return false;
    }

    currentAdmin = result.admin;
    if (currentAdmin.role === 'judge') {
        location.replace('admin-judge.html');
        return false;
    }
    isSuperAdmin = result.admin.role === "super_admin";

    adminIdentity.textContent = result.admin.name
        ? `${result.admin.name} · ${result.admin.email}`
        : result.admin.email;

    adminRoleBadge.hidden = false;
    const roleLabels = {
        super_admin: "Super Admin",
        admin: "Admin",
        judge: "Judge"
    };

    adminRoleBadge.textContent = roleLabels[result.admin.role] || result.admin.role;
    adminRoleBadge.classList.toggle("is-super-admin", isSuperAdmin);

    document.querySelectorAll("[data-super-admin-only]").forEach(element => {
        element.hidden = !isSuperAdmin;
    });

    document.querySelectorAll("[data-regular-admin-only]").forEach(element => {
        element.hidden = isSuperAdmin;
    });

    registrationPanelDescription.textContent = isSuperAdmin
        ? "View all registrations and correct participant data with a full audit trail."
        : "Read-only registration records and filtering.";

    document.dispatchEvent(new Event('admin-session-ready'));

    return true;
}

/* =========================================================
   GENERAL FORMATTING HELPERS
========================================================= */

function createTextElement(tagName, text, className = "") {
    const element = document.createElement(tagName);
    element.textContent = text ?? "";

    if (className) {
        element.className = className;
    }

    return element;
}

function formatRegistrationDate(value) {
    if (!value) {
        return "-";
    }

    const normalized = value.includes("T") ? value : `${value.replace(" ", "T")}Z`;
    const date = new Date(normalized);

    if (Number.isNaN(date.getTime())) {
        return value;
    }

    return new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeStyle: "short"
    }).format(date);
}

function normalizeAuditValue(field, value) {
    if (field === "participant_group") {
        return participantGroupLabels[value] || value || "-";
    }

    if (
        field === "bhagavad_gita_quiz" ||
        field === "shloka_recitation" ||
        field === "animated_bg_video" ||
        field === "treasure_hunt"
    ) {
        return Number(value) === 1 ? "Yes" : "No";
    }

    if (value === null || value === undefined || value === "") {
        return "-";
    }

    return String(value);
}

/* =========================================================
   SUMMARY / CHARTS
========================================================= */

function renderBarChart(container, entries) {
    container.innerHTML = "";

    const maximum = Math.max(...entries.map(entry => Number(entry.value) || 0), 0);

    if (maximum === 0) {
        container.appendChild(
            createTextElement("div", "No data available yet.", "chart-empty-state")
        );
        return;
    }

    entries.forEach(entry => {
        const value = Number(entry.value) || 0;
        const row = document.createElement("div");
        row.className = "chart-bar-row";

        row.appendChild(createTextElement("div", entry.label, "chart-bar-label"));

        const track = document.createElement("div");
        track.className = "chart-bar-track";

        const fill = document.createElement("div");
        fill.className = "chart-bar-fill";
        fill.style.width = `${Math.max((value / maximum) * 100, value > 0 ? 2 : 0)}%`;

        track.appendChild(fill);
        row.appendChild(track);
        row.appendChild(
            createTextElement("div", value.toLocaleString(), "chart-bar-value")
        );

        container.appendChild(row);
    });
}

function renderStateChart(entries) {
    const container = document.getElementById("stateChart");
    container.replaceChildren();
    if (!Array.isArray(entries)) {
        container.appendChild(createTextElement("div", "State totals are unavailable. Please refresh later.", "chart-empty-state"));
        return;
    }
    if (entries.length === 0) {
        container.appendChild(createTextElement("div", "No participants registered yet.", "chart-empty-state"));
        return;
    }

    if (entries.some(entry => typeof entry.country !== "string")) {
        container.appendChild(createTextElement("div", "Country totals are unavailable. Please refresh later.", "chart-empty-state"));
        return;
    }
    const countries = new Map();
    entries.forEach(entry => {
        const name = entry.country.trim() || "Country not specified";
        const key = name.toLowerCase();
        if (!countries.has(key)) countries.set(key, { name, entries: [] });
        countries.get(key).entries.push(entry);
    });
    [...countries.values()].sort((a, b) => a.name.localeCompare(b.name)).forEach(country => {
        const section = document.createElement("section");
        section.className = "country-state-chart";
        const total = country.entries.reduce((sum, entry) => sum + Number(entry.count), 0);
        section.appendChild(createTextElement("h4", `${country.name} — ${total.toLocaleString()} participants`));
        const plot = document.createElement("div");
        plot.className = "state-chart";
        plot.tabIndex = 0;
        plot.setAttribute("role", "region");
        plot.setAttribute("aria-label", `${country.name}: participants by state; scroll horizontally for more states`);
        section.appendChild(plot);
        container.appendChild(section);
        renderCountryStateChart(plot, country.entries, country.name);
    });
}

function renderCountryStateChart(container, entries, country) {
    const width = Math.max(760, 90 + entries.length * 105);
    const height = 470;
    const left = 75;
    const top = 35;
    const bottom = 290;
    const plotWidth = width - left - 20;
    const maximum = Math.max(1, ...entries.map(entry => Number(entry.count) || 0));
    const step = Math.max(1, Math.ceil(maximum / 5));
    const ceiling = step * 5;
    const slot = plotWidth / entries.length;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.style.width = `${width}px`;
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `Participants by state in ${country}. ` + entries.map(entry => `${entry.state}: ${entry.count}`).join("; "));
    function add(tag, attributes, text) {
        const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
        Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
        if (text !== undefined) node.textContent = text;
        svg.appendChild(node);
        return node;
    }
    for (let tick = 0; tick <= 5; tick += 1) {
        const y = bottom - tick / 5 * (bottom - top);
        add("line", { x1: left, x2: width - 20, y1: y, y2: y, stroke: "#dce2eb" });
        add("text", { x: left - 10, y: y + 4, "text-anchor": "end" }, (tick * step).toLocaleString());
    }
    add("line", { x1: left, x2: left, y1: top, y2: bottom, stroke: "#68758a" });
    add("text", { x: 18, y: 165, transform: "rotate(-90 18 165)", "text-anchor": "middle" }, "Number of participants");
    entries.forEach((entry, index) => {
        const count = Math.max(0, Number(entry.count) || 0);
        const x = left + slot * (index + 0.5);
        const barHeight = count / ceiling * (bottom - top);
        const bar = add("rect", { x: x - 25, y: bottom - barHeight, width: 50, height: barHeight, rx: 4, fill: "#315efb" });
        const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
        title.textContent = `${entry.state}: ${count.toLocaleString()} participants`;
        bar.appendChild(title);
        add("text", { x, y: bottom - barHeight - 8, "text-anchor": "middle" }, count.toLocaleString());
        // Wrap long names rather than clipping or abbreviating state labels.
        const words = String(entry.state).split(/\s+/);
        const lines = [""];
        words.forEach(word => {
            if ((lines[lines.length - 1] + " " + word).trim().length > 14 && lines[lines.length - 1]) lines.push("");
            lines[lines.length - 1] = (lines[lines.length - 1] + " " + word).trim();
        });
        lines.forEach((line, lineIndex) => add("text", { x, y: bottom + 24 + lineIndex * 17, "text-anchor": "middle" }, line));
    });
    add("text", { x: left + plotWidth / 2, y: height - 15, "text-anchor": "middle" }, "State / Province");
    container.appendChild(svg);
}

function renderTrendChart(points) {
    registrationTrendChart.replaceChildren();
    if (!Array.isArray(points) || points.length === 0) {
        registrationTrendChart.appendChild(createTextElement("div", "No recent registration data.", "chart-empty-state"));
        return;
    }
    const data = points.map(point => ({ date: point.date, count: Math.max(0, Number(point.count) || 0) }));
    const formatDate = (date, full = false) => new Intl.DateTimeFormat("en-IN", {
        day: "numeric", month: "short", ...(full ? { year: "numeric" } : {}), timeZone: "UTC"
    }).format(new Date(`${date}T00:00:00Z`));
    const total = data.reduce((sum, point) => sum + point.count, 0);
    const peak = data.reduce((best, point) => point.count > best.count ? point : best, data[0]);
    const metrics = document.createElement("div");
    metrics.className = "trend-metrics";
    [
        ["Registrations in this period", total.toLocaleString()],
        ["Daily average", (total / data.length).toFixed(1)],
        ["Highest daily count", `${peak.count.toLocaleString()} · ${formatDate(peak.date)}`]
    ].forEach(([label, value]) => {
        const metric = document.createElement("div");
        metric.append(createTextElement("span", label), createTextElement("strong", value));
        metrics.appendChild(metric);
    });
    registrationTrendChart.appendChild(metrics);
    registrationTrendChart.appendChild(createTextElement("p", "Daily new registrations · UTC dates · Today is still in progress. Scroll to see every date; hover, tap or focus a bar for details.", "trend-help"));
    const detail = createTextElement("div", "", "trend-detail");
    detail.setAttribute("aria-live", "polite");
    registrationTrendChart.appendChild(detail);
    const viewport = document.createElement("div");
    viewport.className = "trend-viewport";
    viewport.tabIndex = 0;
    viewport.setAttribute("role", "region");
    viewport.setAttribute("aria-label", "Daily registration chart, scroll horizontally for all dates");
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    const width = Math.max(760, data.length * 48 + 90);
    const height = 350;
    const left = 60, right = width - 24, top = 32, bottom = 270;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.style.minWidth = `${width}px`;
    svg.setAttribute("aria-label", "Daily new registrations for the last 30 days");
    const add = (tag, attrs, text, parent = svg) => {
        const element = document.createElementNS(ns, tag);
        Object.entries(attrs).forEach(([name, value]) => element.setAttribute(name, String(value)));
        if (text !== undefined) element.textContent = text;
        parent.appendChild(element);
        return element;
    };
    const defs = add("defs", {});
    const gradient = add("linearGradient", { id: "dailyBarGradient", x1: 0, y1: 0, x2: 0, y2: 1 }, undefined, defs);
    add("stop", { offset: "0%", "stop-color": "#6488ff" }, undefined, gradient);
    add("stop", { offset: "100%", "stop-color": "#315efb" }, undefined, gradient);
    const step = Math.max(1, Math.ceil(peak.count / 5));
    const ceiling = step * 5;
    for (let i = 0; i <= 5; i++) {
        const y = bottom - i / 5 * (bottom - top);
        add("line", { x1: left, x2: right, y1: y, y2: y, class: "trend-grid-line" });
        add("text", { x: left - 12, y: y + 4, "text-anchor": "end", class: "trend-axis" }, (i * step).toLocaleString());
    }
    add("text", { x: left, y: 16, class: "trend-axis" }, "Participants");
    let active;
    const select = (group, point) => {
        if (active) active.classList.remove("is-active");
        active = group;
        active.classList.add("is-active");
        detail.textContent = `${formatDate(point.date, true)} — ${point.count.toLocaleString()} new registration${point.count === 1 ? "" : "s"}`;
    };
    const slot = (right - left) / data.length;
    data.forEach((point, index) => {
        const x = left + slot * (index + 0.5);
        const h = point.count / ceiling * (bottom - top);
        const group = add("g", { class: "daily-bar", tabindex: 0, role: "button", "aria-label": `${formatDate(point.date, true)}: ${point.count} new registrations` });
        add("rect", { x: x - slot / 2, y: top, width: slot, height: bottom - top, fill: "transparent" }, undefined, group);
        add("rect", { x: x - 14, y: bottom - h, width: 28, height: Math.max(h, 2), rx: 5, class: "daily-bar-fill" }, undefined, group);
        add("text", { x, y: bottom - h - 9, "text-anchor": "middle", class: "daily-bar-value" }, point.count.toLocaleString(), group);
        add("text", { x, y: bottom + 22, transform: `rotate(-45 ${x} ${bottom + 22})`, "text-anchor": "end", class: "trend-axis" }, formatDate(point.date));
        group.addEventListener("pointerenter", () => select(group, point));
        group.addEventListener("focus", () => select(group, point));
        group.addEventListener("click", () => select(group, point));
        group.addEventListener("keydown", event => {
            if (event.key === "Enter" || event.key === " ") { event.preventDefault(); select(group, point); }
        });
        if (index === data.length - 1) select(group, point);
    });
    viewport.appendChild(svg);
    registrationTrendChart.appendChild(viewport);
    const details = document.createElement("details");
    details.className = "trend-data";
    details.appendChild(createTextElement("summary", "View daily counts"));
    const table = document.createElement("table");
    const head = document.createElement("thead");
    const heading = document.createElement("tr");
    ["Date (UTC)", "New registrations"].forEach(label => {
        const th = createTextElement("th", label); th.scope = "col"; heading.appendChild(th);
    });
    head.appendChild(heading); table.appendChild(head);
    const body = document.createElement("tbody");
    [...data].reverse().forEach(point => {
        const row = document.createElement("tr");
        row.append(createTextElement("td", formatDate(point.date, true)), createTextElement("td", point.count.toLocaleString()));
        body.appendChild(row);
    });
    table.appendChild(body); details.appendChild(table); registrationTrendChart.appendChild(details);
}

async function loadSummary() {
    const response = await adminFetch("/admin/api/summary");
    const result = await response.json();

    if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load registration summary.");
    }

    showFetchedAt("summaryFetchedAt", response);
    summaryElements.total.textContent = Number(result.summary.total).toLocaleString();
    summaryElements.quiz.textContent = Number(result.summary.quiz).toLocaleString();
    summaryElements.shloka.textContent = Number(result.summary.shloka_recitation).toLocaleString();
    summaryElements.animated.textContent = Number(result.summary.animated_bg_video).toLocaleString();
    summaryElements.treasure.textContent = Number(result.summary.treasure_hunt).toLocaleString();

    renderBarChart(participantGroupChart, [
        {
            label: "Sub-Junior",
            value: result.participant_groups.sub_junior
        },
        {
            label: "Junior",
            value: result.participant_groups.junior
        },
        {
            label: "Senior",
            value: result.participant_groups.senior
        },
        {
            label: "Youth / Adult",
            value: result.participant_groups.youth_adult
        },
        {
            label: "Not assigned",
            value: result.participant_groups.unassigned
        }
    ]);

    renderBarChart(competitionChart, [
        {
            label: "Bhagavad Gita Quiz",
            value: result.summary.quiz
        },
        {
            label: "Shloka Recitation",
            value: result.summary.shloka_recitation
        },
        {
            label: "Gita Reel Making Challenge",
            value: result.summary.animated_bg_video
        },
        {
            label: "Treasure Hunt",
            value: result.summary.treasure_hunt
        }
    ]);

    renderTrendChart(result.daily_registrations);
    renderStateChart(result.participants_by_state);

    if (isSuperAdmin) {
        reviewElements.needsReview.textContent = Number(result.review.needs_review).toLocaleString();
        reviewElements.missingGroup.textContent = Number(result.review.missing_participant_group).toLocaleString();
        reviewElements.missingCountry.textContent = Number(result.review.missing_country).toLocaleString();
        reviewElements.missingState.textContent = Number(result.review.missing_state).toLocaleString();
        reviewElements.missingCity.textContent = Number(result.review.missing_city).toLocaleString();
        reviewElements.complete.textContent = Number(result.review.complete).toLocaleString();
    }
}

/* =========================================================
   FILTER OPTIONS
========================================================= */

function replaceSelectOptions(select, values) {
    const currentValue = select.value;

    while (select.options.length > 1) {
        select.remove(1);
    }

    values.forEach(value => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value;
        select.appendChild(option);
    });

    if (values.includes(currentValue)) {
        select.value = currentValue;
    }
}

async function loadFilterOptions() {
    const response = await adminFetch("/admin/api/filter-options");
    const result = await response.json();

    if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load filter options.");
    }

    replaceSelectOptions(countryFilter, result.countries);
    replaceSelectOptions(stateFilter, result.states);
}

function updateEmailSelectionUi() {
    const selectedCount = selectedRegistrationIds.size;
    const selectedOnPage = currentPageRegistrationIds.filter(id =>
        selectedRegistrationIds.has(id)
    ).length;

    emailSelectedCount.textContent = `${selectedCount} participant${selectedCount === 1 ? "" : "s"} selected`;
    clearEmailSelectionButton.disabled = selectedCount === 0 || emailSendInProgress;
    sendEmailButton.disabled = selectedCount === 0 || emailSendInProgress;
    sendEmailButton.textContent = emailSendInProgress
        ? "Sending..."
        : `Send to ${selectedCount} participant${selectedCount === 1 ? "" : "s"}`;

    if (selectCurrentPageCheckbox) {
        selectCurrentPageCheckbox.checked = currentPageRegistrationIds.length > 0
            && selectedOnPage === currentPageRegistrationIds.length;
        selectCurrentPageCheckbox.indeterminate = selectedOnPage > 0
            && selectedOnPage < currentPageRegistrationIds.length;
        selectCurrentPageCheckbox.disabled = currentPageRegistrationIds.length === 0
            || emailSendInProgress;
    }

    registrationsBody.querySelectorAll(".registration-email-checkbox").forEach(checkbox => {
        const registrationId = Number(checkbox.dataset.registrationId);
        checkbox.checked = selectedRegistrationIds.has(registrationId);
        checkbox.disabled = emailSendInProgress;
    });
    document.dispatchEvent(new Event('email-selection-changed'));
}

function setParticipantSelected(registrationId, selected) {
    if (selected && !selectedRegistrationIds.has(registrationId)) {
        if (selectedRegistrationIds.size >= MAX_EMAIL_RECIPIENTS) {
            showEmailStatus(
                `You can send to at most ${MAX_EMAIL_RECIPIENTS} participants at a time.`,
                "error"
            );
            return false;
        }

        selectedRegistrationIds.add(registrationId);
    } else if (!selected) {
        selectedRegistrationIds.delete(registrationId);
    }

    pendingEmailRequestId = null;
    showEmailStatus("");
    updateEmailSelectionUi();
    return true;
}

/* =========================================================
   REGISTRATION TABLE
========================================================= */

function renderCompetitionBadges(registration) {
    const wrapper = document.createElement("div");
    wrapper.className = "competition-badges";

    competitionDefinitions.forEach(([key, , shortLabel]) => {
        if (Number(registration[key]) === 1) {
            wrapper.appendChild(
                createTextElement("span", shortLabel, "competition-badge")
            );
        }
    });

    if (!wrapper.children.length) {
        wrapper.appendChild(createTextElement("span", "None", "muted-cell"));
    }

    return wrapper;
}

function renderRegistrations(registrations) {
    registrationsBody.innerHTML = "";
    registrationCache = new Map();
    currentPageRegistrationIds = registrations.map(registration => Number(registration.id));

    if (!registrations.length) {
        const row = document.createElement("tr");
        row.className = "empty-row";

        const cell = document.createElement("td");
        cell.colSpan = isSuperAdmin ? 13 : 11;
        cell.textContent = "No registrations match the selected filters.";

        row.appendChild(cell);
        registrationsBody.appendChild(row);
        updateEmailSelectionUi();
        return;
    }

    registrations.forEach(registration => {
        registrationCache.set(Number(registration.id), registration);

        const row = document.createElement("tr");

        if (Number(registration.needs_review) === 1) {
            row.classList.add("needs-review-row");
        }

        if (isSuperAdmin) {
            const selectionCell = document.createElement("td");
            selectionCell.className = "selection-column";

            const selectionCheckbox = document.createElement("input");
            selectionCheckbox.type = "checkbox";
            selectionCheckbox.className = "registration-email-checkbox";
            selectionCheckbox.checked = selectedRegistrationIds.has(Number(registration.id));
            selectionCheckbox.dataset.registrationId = String(registration.id);
            selectionCheckbox.setAttribute(
                "aria-label",
                `Select ${registration.name || "participant"} for email`
            );
            selectionCell.appendChild(selectionCheckbox);
            row.appendChild(selectionCell);
        }

        const nameCell = document.createElement("td");
        nameCell.className = "primary-cell";
        nameCell.appendChild(createTextElement("strong", registration.name || "-"));
        nameCell.appendChild(
            createTextElement("small", registration.email || "-", "muted-cell")
        );
        row.appendChild(nameCell);

        const contactCell = document.createElement("td");
        const contactStack = document.createElement("div");
        contactStack.className = "contact-stack";
        contactStack.appendChild(createTextElement("span", registration.phone || "-"));
        contactStack.appendChild(
            createTextElement(
                "small",
                `WhatsApp: ${registration.whatsapp || "-"}`
            )
        );
        contactCell.appendChild(contactStack);
        row.appendChild(contactCell);

        row.appendChild(createTextElement("td", String(registration.age ?? "-")));

        const participantGroupLabel =
            participantGroupLabels[registration.participant_group] || "Not assigned";
        row.appendChild(createTextElement("td", participantGroupLabel));

        row.appendChild(createTextElement("td", registration.gender || "-"));
        row.appendChild(
            createTextElement("td", registration.institution_organization || "-")
        );

        const locationCell = document.createElement("td");
        const locationStack = document.createElement("div");
        locationStack.className = "location-stack";

        const cityState = [registration.city, registration.state]
            .filter(Boolean)
            .join(", ");

        locationStack.appendChild(createTextElement("span", cityState || "-"));
        locationStack.appendChild(
            createTextElement("small", registration.country || "-")
        );
        locationCell.appendChild(locationStack);
        row.appendChild(locationCell);

        const competitionCell = document.createElement("td");
        competitionCell.appendChild(renderCompetitionBadges(registration));
        row.appendChild(competitionCell);

        row.appendChild(createTextElement("td", registration.heard_from || "-"));

        const statusCell = document.createElement("td");
        const statusBadge = createTextElement(
            "span",
            Number(registration.needs_review) === 1 ? "Needs review" : "Complete",
            Number(registration.needs_review) === 1
                ? "data-status-badge needs-review"
                : "data-status-badge is-complete"
        );
        statusCell.appendChild(statusBadge);
        row.appendChild(statusCell);

        row.appendChild(
            createTextElement("td", formatRegistrationDate(registration.created_at))
        );

        if (isSuperAdmin) {
            const actionCell = document.createElement("td");
            const editButton = document.createElement("button");
            editButton.type = "button";
            editButton.className = "edit-registration-button";
            editButton.textContent = "Edit";
            editButton.dataset.registrationId = String(registration.id);
            actionCell.appendChild(editButton);
            row.appendChild(actionCell);
        }

        registrationsBody.appendChild(row);
    });

    updateEmailSelectionUi();
}

function buildRegistrationQuery(page) {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("page_size", String(PAGE_SIZE));

    if (searchFilter.value.trim()) {
        params.set("search", searchFilter.value.trim());
    }

    if (competitionFilter.value) {
        params.set("competition", competitionFilter.value);
    }

    if (participantGroupFilter.value) {
        params.set("participant_group", participantGroupFilter.value);
    }

    if (countryFilter.value) {
        params.set("country", countryFilter.value);
    }

    if (stateFilter.value) {
        params.set("state", stateFilter.value);
    }

    if (isSuperAdmin && reviewFilter.value) {
        params.set("review", reviewFilter.value);
    }

    return params.toString();
}

async function loadRegistrations(page = 1) {
    const request = ++registrationLoadSequence;
    showDashboardStatus("Loading registrations...");
    const requestedSearch = searchFilter.value.trim();

    try {
        const response = await adminFetch(
            `/admin/api/registrations?${buildRegistrationQuery(page)}`
        );
        const result = await response.json();
        if (request !== registrationLoadSequence) return;

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Unable to load registrations.");
        }

        showFetchedAt("registrationsFetchedAt", response);
        currentPage = result.page;
        totalPages = result.total_pages;
        currentTotal = result.total;
        appliedRegistrationSearch = requestedSearch;

        renderRegistrations(result.registrations);

        const firstResult = currentTotal === 0
            ? 0
            : (currentPage - 1) * PAGE_SIZE + 1;
        const lastResult = Math.min(currentPage * PAGE_SIZE, currentTotal);

        resultCount.textContent = currentTotal === 0
            ? "0 matching registrations"
            : `Showing ${firstResult}-${lastResult} of ${currentTotal.toLocaleString()} matching registrations`;

        pageIndicator.textContent = `Page ${currentPage} of ${Math.max(totalPages, 1)}`;
        previousPageButton.disabled = currentPage <= 1;
        nextPageButton.disabled = currentPage >= totalPages || totalPages === 0;
        showDashboardStatus("");
    } catch (error) {
        if (request !== registrationLoadSequence) return;
        console.error("Registration loading error:", error);
        showDashboardStatus(
            error instanceof Error ? error.message : "Unable to load registrations.",
            true
        );
    }
}

/* =========================================================
   PARTICIPANT EMAIL
========================================================= */

registrationsBody.addEventListener("change", function (event) {
    const checkbox = event.target.closest(".registration-email-checkbox");

    if (!checkbox || !isSuperAdmin) {
        return;
    }

    const registrationId = Number(checkbox.dataset.registrationId);
    const selectionChanged = setParticipantSelected(registrationId, checkbox.checked);

    if (!selectionChanged) {
        checkbox.checked = false;
    }
});

selectCurrentPageCheckbox.addEventListener("change", function () {
    if (!isSuperAdmin) {
        return;
    }

    if (selectCurrentPageCheckbox.checked) {
        const availableSlots = MAX_EMAIL_RECIPIENTS - selectedRegistrationIds.size;
        const unselectedIds = currentPageRegistrationIds.filter(id =>
            !selectedRegistrationIds.has(id)
        );

        unselectedIds.slice(0, availableSlots).forEach(id => {
            selectedRegistrationIds.add(id);
        });

        if (unselectedIds.length > availableSlots) {
            showEmailStatus(
                `Only the first ${MAX_EMAIL_RECIPIENTS} participants were selected.`,
                "error"
            );
        } else {
            showEmailStatus("");
        }
    } else {
        currentPageRegistrationIds.forEach(id => {
            selectedRegistrationIds.delete(id);
        });
        showEmailStatus("");
    }

    pendingEmailRequestId = null;
    updateEmailSelectionUi();
});

clearEmailSelectionButton.addEventListener("click", function () {
    selectedRegistrationIds.clear();
    pendingEmailRequestId = null;
    showEmailStatus("");
    updateEmailSelectionUi();
});

document.querySelectorAll("[data-email-placeholder]").forEach(button => {
    button.addEventListener("click", function () {
        const placeholder = button.dataset.emailPlaceholder || "";
        const start = emailMessage.selectionStart ?? emailMessage.value.length;
        const end = emailMessage.selectionEnd ?? start;

        emailMessage.setRangeText(placeholder, start, end, "end");
        emailMessage.dispatchEvent(new Event('input', { bubbles: true }));
        emailMessage.focus();
        pendingEmailRequestId = null;
    });
});

[emailSubject, emailMessage].forEach(field => {
    field.addEventListener("input", function () {
        pendingEmailRequestId = null;
        showEmailStatus("");
    });
});

emailForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (window.emailCampaigns) await window.emailCampaigns.preview();
    else showEmailStatus('Email controls did not load. Refresh the page.', 'error');
});

/* =========================================================
   SUPER ADMIN DATA REVIEW SHORTCUTS
========================================================= */

document.querySelectorAll("[data-review-target]").forEach(button => {
    button.addEventListener("click", function () {
        if (!isSuperAdmin) {
            return;
        }

        reviewFilter.value = button.dataset.reviewTarget || "";
        loadRegistrations(1);
        document.getElementById("registrations").scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    });
});

/* =========================================================
   LOCATION DATA FOR SUPER ADMIN EDITING
========================================================= */

function getLocationDataModule() {
    if (!locationDataModulePromise) {
        locationDataModulePromise = import(LOCATION_DATA_MODULE_URL);
    }

    return locationDataModulePromise;
}

function sortByName(items) {
    return [...items].sort((left, right) => left.name.localeCompare(right.name));
}

function resetLocationSelect(select, message, disabled = true) {
    select.innerHTML = "";

    const option = document.createElement("option");
    option.value = "";
    option.textContent = message;
    select.appendChild(option);
    select.disabled = disabled;
}

function appendLocationOption(select, value, label, code = "") {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;

    if (code) {
        option.dataset.code = code;
    }

    select.appendChild(option);
}

function appendOtherLocationOption(select) {
    const option = document.createElement("option");
    option.value = "__other__";
    option.textContent = "Other / Not listed";
    select.appendChild(option);
}

function setManualLocationField(select, input, manualMode, currentValue = "") {
    input.hidden = !manualMode;
    input.required = manualMode;
    select.required = !manualMode;

    if (manualMode) {
        input.value = currentValue;
    }
}

function enableFullManualEditLocation(country, state, city) {
    [editCountry, editState, editCity].forEach(select => {
        select.hidden = true;
        select.disabled = true;
        select.required = false;
    });

    [
        [editCountryManual, country],
        [editStateManual, state],
        [editCityManual, city]
    ].forEach(([input, value]) => {
        input.hidden = false;
        input.required = true;
        input.value = value || "";
    });
}

function getEditLocationValue(select, manualInput) {
    if (!manualInput.hidden) {
        return manualInput.value.trim();
    }

    return select.value.trim();
}

function findLocationOptionByName(select, value) {
    const normalizedValue = String(value || "").trim().toLowerCase();

    if (!normalizedValue) {
        return null;
    }

    return [...select.options].find(option => {
        return option.value.toLowerCase() === normalizedValue;
    }) || null;
}

async function populateEditCountries(selectedCountry = "") {
    editCountry.hidden = false;
    editState.hidden = false;
    editCity.hidden = false;
    editCountryManual.hidden = true;
    editStateManual.hidden = true;
    editCityManual.hidden = true;

    resetLocationSelect(editCountry, "Loading countries...", true);
    resetLocationSelect(editState, "Select country first", true);
    resetLocationSelect(editCity, "Select state first", true);

    const { getCountries } = await getLocationDataModule();
    const countries = sortByName(await getCountries());

    resetLocationSelect(editCountry, "Select country", false);

    countries.forEach(country => {
        appendLocationOption(
            editCountry,
            country.name,
            country.name,
            country.iso2
        );
    });

    appendOtherLocationOption(editCountry);

    if (!selectedCountry) {
        return false;
    }

    const matchedCountry = findLocationOptionByName(editCountry, selectedCountry);

    if (!matchedCountry) {
        editCountry.value = "__other__";
        setManualLocationField(
            editCountry,
            editCountryManual,
            true,
            selectedCountry
        );
        return false;
    }

    editCountry.value = matchedCountry.value;
    editSelectedCountryCode = matchedCountry.dataset.code || "";
    return Boolean(editSelectedCountryCode);
}

async function populateEditStates(selectedState = "") {
    resetLocationSelect(editState, "Loading states...", true);
    resetLocationSelect(editCity, "Select state first", true);
    editSelectedStateCode = "";

    if (!editSelectedCountryCode) {
        return false;
    }

    const { getStatesOfCountry } = await getLocationDataModule();
    const states = sortByName(
        await getStatesOfCountry(editSelectedCountryCode)
    );

    resetLocationSelect(editState, "Select state / province", false);

    states.forEach(state => {
        appendLocationOption(
            editState,
            state.name,
            state.name,
            state.iso2
        );
    });

    appendOtherLocationOption(editState);

    if (!selectedState) {
        return false;
    }

    const matchedState = findLocationOptionByName(editState, selectedState);

    if (!matchedState) {
        editState.value = "__other__";
        setManualLocationField(
            editState,
            editStateManual,
            true,
            selectedState
        );
        return false;
    }

    editState.value = matchedState.value;
    editSelectedStateCode = matchedState.dataset.code || "";
    return Boolean(editSelectedStateCode);
}

async function populateEditCities(selectedCity = "") {
    resetLocationSelect(editCity, "Loading cities...", true);

    if (!editSelectedCountryCode || !editSelectedStateCode) {
        return false;
    }

    const { getCitiesOfState } = await getLocationDataModule();
    const cities = sortByName(
        await getCitiesOfState(editSelectedCountryCode, editSelectedStateCode)
    );

    resetLocationSelect(editCity, "Select city", false);

    cities.forEach(city => {
        appendLocationOption(editCity, city.name, city.name);
    });

    appendOtherLocationOption(editCity);

    if (!selectedCity) {
        return false;
    }

    const matchedCity = findLocationOptionByName(editCity, selectedCity);

    if (!matchedCity) {
        editCity.value = "__other__";
        setManualLocationField(editCity, editCityManual, true, selectedCity);
        return false;
    }

    editCity.value = matchedCity.value;
    return true;
}

async function prepareEditLocation(country, state, city) {
    storedLocationNote.textContent =
        `Currently stored: ${country || "-"} / ${state || "-"} / ${city || "-"}`;

    editSelectedCountryCode = "";
    editSelectedStateCode = "";

    try {
        const countryMatched = await populateEditCountries(country);

        if (!countryMatched) {
            if (editCountry.value === "__other__") {
                editState.hidden = true;
                editState.disabled = true;
                editState.required = false;
                editCity.hidden = true;
                editCity.disabled = true;
                editCity.required = false;

                editStateManual.hidden = false;
                editStateManual.required = true;
                editStateManual.value = state || "";

                editCityManual.hidden = false;
                editCityManual.required = true;
                editCityManual.value = city || "";
            }
            return;
        }

        const stateMatched = await populateEditStates(state);

        if (!stateMatched) {
            if (editState.value === "__other__") {
                editCity.hidden = true;
                editCity.disabled = true;
                editCity.required = false;
                editCityManual.hidden = false;
                editCityManual.required = true;
                editCityManual.value = city || "";
            }
            return;
        }

        await populateEditCities(city);
    } catch (error) {
        console.error("Unable to load edit location data:", error);
        enableFullManualEditLocation(country, state, city);
    }
}

editCountry.addEventListener("change", async function () {
    setManualLocationField(editCountry, editCountryManual, false);
    setManualLocationField(editState, editStateManual, false);
    setManualLocationField(editCity, editCityManual, false);

    editSelectedCountryCode = "";
    editSelectedStateCode = "";

    editState.hidden = false;
    editCity.hidden = false;
    resetLocationSelect(editState, "Select country first", true);
    resetLocationSelect(editCity, "Select state first", true);

    if (!editCountry.value) {
        return;
    }

    if (editCountry.value === "__other__") {
        setManualLocationField(editCountry, editCountryManual, true);

        editState.hidden = true;
        editState.disabled = true;
        editState.required = false;
        editCity.hidden = true;
        editCity.disabled = true;
        editCity.required = false;

        editStateManual.hidden = false;
        editStateManual.required = true;
        editStateManual.value = "";
        editCityManual.hidden = false;
        editCityManual.required = true;
        editCityManual.value = "";
        return;
    }

    const option = editCountry.options[editCountry.selectedIndex];
    editSelectedCountryCode = option.dataset.code || "";

    try {
        await populateEditStates("");
    } catch (error) {
        console.error("Unable to load states:", error);
        editState.hidden = true;
        editState.disabled = true;
        editState.required = false;
        editStateManual.hidden = false;
        editStateManual.required = true;
    }
});

editState.addEventListener("change", async function () {
    setManualLocationField(editState, editStateManual, false);
    setManualLocationField(editCity, editCityManual, false);

    editSelectedStateCode = "";
    editCity.hidden = false;
    resetLocationSelect(editCity, "Select state first", true);

    if (!editState.value) {
        return;
    }

    if (editState.value === "__other__") {
        setManualLocationField(editState, editStateManual, true);
        editCity.hidden = true;
        editCity.disabled = true;
        editCity.required = false;
        editCityManual.hidden = false;
        editCityManual.required = true;
        editCityManual.value = "";
        return;
    }

    const option = editState.options[editState.selectedIndex];
    editSelectedStateCode = option.dataset.code || "";

    try {
        await populateEditCities("");
    } catch (error) {
        console.error("Unable to load cities:", error);
        editCity.hidden = true;
        editCity.disabled = true;
        editCity.required = false;
        editCityManual.hidden = false;
        editCityManual.required = true;
    }
});

editCity.addEventListener("change", function () {
    setManualLocationField(
        editCity,
        editCityManual,
        editCity.value === "__other__"
    );
});

/* =========================================================
   EDIT REGISTRATION MODAL
========================================================= */

async function openEditRegistration(registration) {
    if (!isSuperAdmin) {
        return;
    }

    const isInstitute = registration.registration_type === "institute";
    editRegistrationId.value = String(registration.id);
    editRegistrationSubtitle.textContent =
        `Registration #${registration.id} · ${isInstitute ? "Institute · Quiz only" : "Individual"} · ${registration.email || registration.name || "Participant"}`;

    editName.value = registration.name || "";
    editGender.value = registration.gender || "";
    editEmail.value = registration.email || "";
    editAge.value = registration.age ?? "";
    editParticipantGroup.value = registration.participant_group || "";
    editInstitution.value = registration.institution_organization || "";
    editInstitution.required = isInstitute;
    editPhone.value = registration.phone || "";
    editWhatsapp.value = registration.whatsapp || "";
    editHeardFrom.value = registration.heard_from || "";

    editQuiz.checked = Number(registration.bhagavad_gita_quiz) === 1;
    editShloka.checked = Number(registration.shloka_recitation) === 1;
    editAnimated.checked = Number(registration.animated_bg_video) === 1;
    editTreasure.checked = Number(registration.treasure_hunt) === 1;
    [editQuiz, editShloka, editAnimated, editTreasure].forEach(checkbox => {
        checkbox.disabled = isInstitute;
        if (isInstitute) checkbox.checked = checkbox === editQuiz;
    });

    const deletionAvailable = appliedRegistrationSearch.length >= 3;
    deleteRegistrationTarget = deletionAvailable
        ? {
            id: Number(registration.id),
            name: registration.name || "Participant",
            email: registration.email || ""
        }
        : null;
    deleteRegistrationSection.hidden = !deletionAvailable;
    deleteRegistrationSection.open = false;
    deleteRegistrationExpectedEmail.textContent = deleteRegistrationTarget?.email || "";
    deleteRegistrationConfirmation.value = "";
    deleteRegistrationButton.disabled = true;

    showEditStatus("");
    editRegistrationModal.hidden = false;
    document.body.classList.add("modal-open");

    await prepareEditLocation(
        registration.country || "",
        registration.state || "",
        registration.city || ""
    );
}

function closeEditRegistration() {
    editRegistrationModal.hidden = true;
    document.body.classList.remove("modal-open");
    deleteRegistrationTarget = null;
    deleteRegistrationSection.open = false;
    deleteRegistrationConfirmation.value = "";
    deleteRegistrationButton.disabled = true;
    showEditStatus("");
}

document.querySelectorAll("[data-edit-modal-close]").forEach(element => {
    element.addEventListener("click", closeEditRegistration);
});

registrationsBody.addEventListener("click", function (event) {
    const button = event.target.closest(".edit-registration-button");

    if (!button || !isSuperAdmin) {
        return;
    }

    const registrationId = Number(button.dataset.registrationId);
    const registration = registrationCache.get(registrationId);

    if (registration) {
        openEditRegistration(registration);
    }
});

deleteRegistrationConfirmation.addEventListener("input", function () {
    const expectedEmail = deleteRegistrationTarget?.email.trim().toLowerCase() || "";
    const confirmationEmail = deleteRegistrationConfirmation.value.trim().toLowerCase();
    deleteRegistrationButton.disabled = !expectedEmail || confirmationEmail !== expectedEmail;
});

deleteRegistrationConfirmation.addEventListener("keydown", function (event) {
    if (event.key === "Enter") {
        event.preventDefault();
    }
});

deleteRegistrationButton.addEventListener("click", async function () {
    if (!isSuperAdmin || !deleteRegistrationTarget) {
        showEditStatus("Only a Super Admin can delete registrations.", "error");
        return;
    }

    const confirmationEmail = deleteRegistrationConfirmation.value.trim();

    if (confirmationEmail.toLowerCase() !== deleteRegistrationTarget.email.toLowerCase()) {
        showEditStatus("Type the participant's exact email address to continue.", "error");
        return;
    }

    const confirmed = window.confirm(
        `Permanently delete ${deleteRegistrationTarget.name} (${deleteRegistrationTarget.email})?`
    );

    if (!confirmed) {
        return;
    }

    const target = { ...deleteRegistrationTarget };
    deleteRegistrationButton.disabled = true;
    saveRegistrationButton.disabled = true;
    showEditStatus("Deleting participant registration...");

    try {
        const response = await adminFetch(
            `/admin/api/registrations/${target.id}`,
            {
                method: "DELETE",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    confirmation_email: confirmationEmail
                })
            }
        );
        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Unable to delete registration.");
        }

        selectedRegistrationIds.delete(target.id);
        closeEditRegistration();

        await Promise.all([
            loadSummary(),
            loadFilterOptions(),
            loadRegistrations(currentPage),
            loadAuditLog()
        ]);

        showDashboardStatus(`${target.name}'s registration was deleted.`);
    } catch (error) {
        console.error("Registration deletion error:", error);
        showEditStatus(
            error instanceof Error ? error.message : "Unable to delete registration.",
            "error"
        );
    } finally {
        saveRegistrationButton.disabled = false;

        if (deleteRegistrationTarget) {
            deleteRegistrationButton.disabled =
                deleteRegistrationConfirmation.value.trim().toLowerCase()
                !== deleteRegistrationTarget.email.toLowerCase();
        }
    }
});

editRegistrationForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (!isSuperAdmin) {
        showEditStatus("Only a Super Admin can edit registrations.", "error");
        return;
    }

    const competitionCheckboxes = [
        editQuiz,
        editShloka,
        editAnimated,
        editTreasure
    ];

    const competitions = competitionCheckboxes
        .filter(checkbox => checkbox.checked)
        .map(checkbox => checkbox.value);

    if (competitions.length === 0) {
        showEditStatus("Select at least one competition.", "error");
        return;
    }

    const payload = {
        name: editName.value.trim(),
        gender: editGender.value,
        email: editEmail.value.trim(),
        age: Number(editAge.value),
        participant_group: editParticipantGroup.value,
        institution_organization: editInstitution.value.trim(),
        phone: editPhone.value.trim(),
        whatsapp: editWhatsapp.value.trim(),
        country: getEditLocationValue(editCountry, editCountryManual),
        state: getEditLocationValue(editState, editStateManual),
        city: getEditLocationValue(editCity, editCityManual),
        heard_from: editHeardFrom.value.trim(),
        competitions
    };

    saveRegistrationButton.disabled = true;
    showEditStatus("Saving changes...");

    try {
        const registrationId = Number(editRegistrationId.value);
        const response = await adminFetch(
            `/admin/api/registrations/${registrationId}`,
            {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(payload)
            }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Unable to update registration.");
        }

        showEditStatus(
            result.no_changes
                ? "No changes were required."
                : "Registration updated and recorded in the audit log.",
            "success"
        );

        await Promise.all([
            loadSummary(),
            loadFilterOptions(),
            loadRegistrations(currentPage),
            loadAuditLog()
        ]);

        window.setTimeout(closeEditRegistration, 650);
    } catch (error) {
        console.error("Registration update error:", error);
        showEditStatus(
            error instanceof Error ? error.message : "Unable to update registration.",
            "error"
        );
    } finally {
        saveRegistrationButton.disabled = false;
    }
});

/* =========================================================
   ADMIN MANAGEMENT - READ ONLY
========================================================= */

async function loadAdmins() {
    if (!isSuperAdmin) {
        return;
    }

    const response = await adminFetch("/admin/api/admins");
    const result = await response.json();

    if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load admin accounts.");
    }

    adminUsersBody.innerHTML = "";

    if (!result.admins.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 7;
        cell.textContent = "No administrator accounts found.";
        row.appendChild(cell);
        adminUsersBody.appendChild(row);
        return;
    }

    result.admins.forEach(admin => {
        const row = document.createElement("tr");
        row.appendChild(createTextElement("td", admin.name || "-"));
        row.appendChild(createTextElement("td", admin.email));
        row.appendChild(
            createTextElement(
                "td",
                ({
                    super_admin: "Super Admin",
                    admin: "Admin",
                    judge: "Judge"
                })[admin.role] || admin.role
            )
        );

        const statusCell = document.createElement("td");
        statusCell.appendChild(
            createTextElement(
                "span",
                Number(admin.active) === 1 ? "Active" : "Disabled",
                Number(admin.active) === 1
                    ? "account-status is-active"
                    : "account-status is-disabled"
            )
        );
        row.appendChild(statusCell);

        const passwordCell = document.createElement("td");
        passwordCell.appendChild(
            createTextElement(
                "span",
                Number(admin.password_set) === 1 ? "Set" : "Not set",
                Number(admin.password_set) === 1
                    ? "password-status is-set"
                    : "password-status is-missing"
            )
        );
        row.appendChild(passwordCell);

        row.appendChild(createTextElement("td", formatRegistrationDate(admin.last_login_at)));
        row.appendChild(createTextElement("td", formatRegistrationDate(admin.created_at)));
        adminUsersBody.appendChild(row);
    });
}

/* =========================================================
   AUDIT LOG
========================================================= */

function parseAuditJson(value) {
    if (!value) {
        return {};
    }

    try {
        return JSON.parse(value);
    } catch {
        return {};
    }
}

function renderAuditChanges(oldValues, newValues) {
    const wrapper = document.createElement("div");
    wrapper.className = "audit-change-list";

    const oldData = parseAuditJson(oldValues);
    const newData = parseAuditJson(newValues);
    const fields = [...new Set([
        ...Object.keys(oldData),
        ...Object.keys(newData)
    ])];

    if (!fields.length) {
        wrapper.appendChild(
            createTextElement("span", "No field details", "muted-cell")
        );
        return wrapper;
    }

    fields.forEach(field => {
        const item = document.createElement("div");
        item.className = "audit-change-item";

        const label = auditFieldLabels[field] || field;
        const before = normalizeAuditValue(field, oldData[field]);
        const after = normalizeAuditValue(field, newData[field]);

        const strong = document.createElement("strong");
        strong.textContent = `${label}: `;
        item.appendChild(strong);
        item.appendChild(document.createTextNode(`${before} → ${after}`));
        wrapper.appendChild(item);
    });

    return wrapper;
}

async function loadAuditLog() {
    if (!isSuperAdmin) {
        return;
    }

    const response = await adminFetch("/admin/api/audit-log?page=1&page_size=50");
    const result = await response.json();

    if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load audit log.");
    }

    auditBody.innerHTML = "";

    if (!result.entries.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 5;
        cell.textContent = "No Super Admin registration changes recorded yet.";
        row.appendChild(cell);
        auditBody.appendChild(row);
        return;
    }

    result.entries.forEach(entry => {
        const row = document.createElement("tr");
        row.appendChild(createTextElement("td", formatRegistrationDate(entry.created_at)));

        const adminCell = document.createElement("td");
        adminCell.appendChild(createTextElement("strong", entry.admin_email));
        adminCell.appendChild(
            createTextElement("div", entry.admin_role || "-", "muted-cell")
        );
        row.appendChild(adminCell);

        row.appendChild(
            createTextElement(
                "td",
                entry.action === "registration_update"
                    ? "Registration updated"
                    : entry.action === "registration_delete"
                        ? "Registration deleted"
                    : entry.action === "participant_email_sent"
                        ? "Participant email sent"
                    : entry.action
            )
        );

        row.appendChild(
            createTextElement(
                "td",
                entry.entity_type === "registration"
                    ? `Registration #${entry.entity_id}`
                    : entry.entity_type === "email_batch"
                        ? "Email batch"
                    : `${entry.entity_type} ${entry.entity_id || ""}`.trim()
            )
        );

        const changesCell = document.createElement("td");
        if (entry.action === "participant_email_sent") {
            const details = parseAuditJson(entry.new_values);
            const recipientCount = Number(details.recipient_count) || 0;
            const summary = document.createElement("div");
            summary.className = "audit-change-list";
            summary.appendChild(
                createTextElement(
                    "div",
                    `${recipientCount} recipient${recipientCount === 1 ? "" : "s"}`,
                    "audit-change-item"
                )
            );
            summary.appendChild(
                createTextElement(
                    "div",
                    details.subject || "No subject recorded",
                    "muted-cell"
                )
            );
            changesCell.appendChild(summary);
        } else if (entry.action === "registration_delete") {
            const details = parseAuditJson(entry.old_values);
            const summary = document.createElement("div");
            summary.className = "audit-change-list";
            summary.appendChild(
                createTextElement(
                    "div",
                    details.name || "Participant",
                    "audit-change-item"
                )
            );
            summary.appendChild(
                createTextElement(
                    "div",
                    details.email || "Email unavailable",
                    "muted-cell"
                )
            );
            changesCell.appendChild(summary);
        } else {
            changesCell.appendChild(
                renderAuditChanges(entry.old_values, entry.new_values)
            );
        }
        row.appendChild(changesCell);
        auditBody.appendChild(row);
    });
}

/* =========================================================
   FILTER / PAGINATION EVENTS
========================================================= */

filterForm.addEventListener("submit", function (event) {
    event.preventDefault();
    loadRegistrations(1);
});

clearFiltersButton.addEventListener("click", function () {
    searchFilter.value = "";
    competitionFilter.value = "";
    participantGroupFilter.value = "";
    countryFilter.value = "";
    stateFilter.value = "";

    if (reviewFilter) {
        reviewFilter.value = "";
    }

    loadRegistrations(1);
});

previousPageButton.addEventListener("click", function () {
    if (currentPage > 1) {
        loadRegistrations(currentPage - 1);
    }
});

nextPageButton.addEventListener("click", function () {
    if (currentPage < totalPages) {
        loadRegistrations(currentPage + 1);
    }
});

if (refreshAdminsButton) {
    refreshAdminsButton.addEventListener("click", function () {
        loadAdmins().catch(error => {
            console.error("Admin refresh error:", error);
            showDashboardStatus(error.message, true);
        });
    });
}

if (refreshAuditButton) {
    refreshAuditButton.addEventListener("click", function () {
        loadAuditLog().catch(error => {
            console.error("Audit refresh error:", error);
            showDashboardStatus(error.message, true);
        });
    });
}

document.getElementById('refreshDashboardButton').addEventListener('click', async function () {
    this.disabled = true;
    clearDashboardSnapshots();
    try { await Promise.all([loadSummary(), loadFilterOptions(), loadRegistrations(currentPage)]); }
    catch (error) { showDashboardStatus(error.message, true); }
    finally { this.disabled = false; }
});
window.addEventListener('pagehide', () => {
    clearDashboardSnapshots();
    registrationCache.clear(); selectedRegistrationIds.clear();
    registrationsBody.replaceChildren();
});

/* =========================================================
   LOGOUT
========================================================= */

logoutButton.addEventListener("click", async function () {
    logoutButton.disabled = true;
    clearDashboardSnapshots();

    try {
        await adminFetch("/api/admin/logout", {
            method: "POST"
        });
    } catch (error) {
        console.warn("Logout request failed:", error);
    } finally {
        goToLogin();
    }
});

/* =========================================================
   INITIALIZATION
========================================================= */

async function initializeDashboard() {
    const refreshButton = document.getElementById('refreshDashboardButton');
    refreshButton.disabled = true;
    try {
        const sessionValid = await loadSession();

        if (!sessionValid) {
            return;
        }

        // Start each panel independently so an auxiliary failure cannot hide registrations.
        const results = await Promise.allSettled([
            loadSummary(),
            loadFilterOptions(),
            loadRegistrations(1),
            ...(isSuperAdmin ? [loadAdmins(), loadAuditLog()] : [])
        ]);
        const failed = results.find(result => result.status === 'rejected');
        if (failed) throw failed.reason;
    } catch (error) {
        console.error("Dashboard initialization error:", error);
        showDashboardStatus(
            error instanceof Error ? error.message : "Unable to initialize the dashboard.",
            true
        );
    } finally {
        refreshButton.disabled = false;
    }
}

initializeDashboard();
