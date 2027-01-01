const API_BASE_URL =
    window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost"
        ? "http://127.0.0.1:8787"
        : "https://gitanushilanam-portal.panda2amrut.workers.dev";

const instituteFlow = window.instituteRegistration || null;
const form = document.getElementById("competitionForm");
const phone = document.getElementById("phone");
const phoneCountryCode = document.getElementById("phoneCountryCode");
const whatsapp = document.getElementById("whatsapp");
const whatsappCountryCode = document.getElementById("whatsappCountryCode");
const sameAsPhone = document.getElementById("sameAsPhone");
const ageInput = document.getElementById("age");
const participantGroupSelect = document.getElementById("participantGroup");
const participantGroupAgeInfo = document.getElementById("participantGroupAgeInfo");
const countrySelect = document.getElementById("country");
const stateSelect = document.getElementById("state");
const citySelect = document.getElementById("city");
const countryHelp = document.getElementById("countryHelp");
const stateHelp = document.getElementById("stateHelp");
const cityManual = document.getElementById("cityManual");
const competitionGrid = document.getElementById("competitionGrid");
const competitionCards = document.querySelectorAll("[data-competition-card]");
const selectedSummary = document.getElementById("selectedSummary");
const selectedTags = document.getElementById("selectedTags");
const participantGroupInfo = document.getElementById("participantGroupInfo");
const competitionError = document.getElementById("competitionError");
const status = document.getElementById("status");
const submitButton = form.querySelector('button[type="submit"]');
const progressSteps = document.querySelectorAll("[data-progress-step]");
const formSections = document.querySelectorAll("[data-form-section]");

const registrationModal = document.getElementById("registrationModal");
const registrationModalClose = document.getElementById("registrationModalClose");
const registrationModalIcon = document.getElementById("registrationModalIcon");
const registrationModalTitle = document.getElementById("registrationModalTitle");
const registrationModalMessage = document.getElementById("registrationModalMessage");
const registrationModalName = document.getElementById("registrationModalName");
const registrationCommunication = document.getElementById("registrationCommunication");
const registrationWhatsappGroups = document.getElementById("registrationWhatsappGroups");
const registrationEmailStatus = document.getElementById("registrationEmailStatus");
const registrationSuccessActions = document.getElementById("registrationSuccessActions");
const registrationFailureActions = document.getElementById("registrationFailureActions");
const registerAnotherButton = document.getElementById("registerAnotherButton");
const retryRegistrationButton = document.getElementById("retryRegistrationButton");

let turnstileToken = "";
let registrationPending = false;
let pendingRegistrationData = null;
let requestInFlight = false;
let turnstileNeedsReset = false;

const LOCATION_DATA_MODULE_URL =
    "https://cdn.jsdelivr.net/npm/@countrystatecity/countries-browser@1.0.4/+esm";

let locationDataModulePromise = null;
let selectedCountryCode = "";
let selectedStateCode = "";

/* =========================================================
   PARTICIPANT GROUPS AND COMPETITION ELIGIBILITY
========================================================= */

const participantGroups = {
    sub_junior: {
        label: "Sub-Junior",
        grade: "Class 3–5",
        minAge: 7,
        maxAge: 12,
        competitions: ["bhagavad_gita_quiz", "shloka_recitation"]
    },

    junior: {
        label: "Junior",
        grade: "Class 6–8",
        minAge: 10,
        maxAge: 15,
        competitions: ["bhagavad_gita_quiz", "shloka_recitation", "treasure_hunt"]
    },

    senior: {
        label: "Senior",
        grade: "Class 9–12",
        minAge: 13,
        maxAge: 19,
        competitions: ["bhagavad_gita_quiz", "shloka_recitation", "treasure_hunt"]
    },

    youth_adult: {
        label: "Youth / Adult",
        grade: "College / Adult",
        minAge: 16,
        maxAge: 120,
        competitions: ["bhagavad_gita_quiz", "shloka_recitation", "animated_bg_video", "treasure_hunt"]
    }
};

const competitionLabels = {
    bhagavad_gita_quiz: "Bhagavad Gita Quiz",
    shloka_recitation: "Shloka Recitation",
    animated_bg_video: "Gita Reel Making Challenge",
    treasure_hunt: "Treasure Hunt"
};

/* =========================================================
   STATUS MESSAGE
========================================================= */

function showStatus(message) {
    status.style.display = "block";
    status.textContent = message;
}

function clearStatus() {
    status.style.display = "none";
    status.textContent = "";
}

/* =========================================================
   RESULT MODAL
========================================================= */

function openResultModal({ type, title, message, participantName = "" }) {
    const isSuccess = type === "success";

    registrationModal.classList.toggle("is-success", isSuccess);
    registrationModal.classList.toggle("is-error", !isSuccess);
    registrationModalIcon.textContent = isSuccess ? "✓" : "!";
    registrationModalTitle.textContent = title;
    registrationModalMessage.textContent = message;
    registrationModalName.textContent = participantName;
    registrationModalName.hidden = !participantName;
    registrationCommunication.hidden = !isSuccess;
    registrationSuccessActions.hidden = !isSuccess;
    registrationFailureActions.hidden = isSuccess;
    registrationModal.hidden = false;
    document.body.classList.add("modal-open");

    requestAnimationFrame(() => registrationModal.classList.add("is-visible"));

    setTimeout(() => {
        if (isSuccess) {
            registerAnotherButton.focus();
        } else {
            retryRegistrationButton.focus();
        }
    }, 80);
}

function closeResultModal() {
    registrationModal.classList.remove("is-visible");
    if (registrationModal.classList.contains("is-success")) {
        registrationModalName.textContent = "";
        registrationEmailStatus.textContent = "";
        if (instituteFlow) {
            instituteFlow.lastSubmission = null;
            document.getElementById("instituteLoginReminder").textContent = "";
        }
    }
    document.body.classList.remove("modal-open");

    setTimeout(() => {
        registrationModal.hidden = true;
    }, 220);
}

function isValidWhatsAppGroupUrl(value) {
    if (typeof value !== "string") {
        return false;
    }

    try {
        const url = new URL(value);
        return url.protocol === "https:"
            && url.hostname === "chat.whatsapp.com"
            && url.pathname.length > 1;
    } catch {
        return false;
    }
}

function renderRegistrationCommunication(whatsappGroups, emailSent, emailAddress) {
    registrationWhatsappGroups.innerHTML = "";

    const groups = Array.isArray(whatsappGroups) ? whatsappGroups : [];

    groups.forEach(group => {
        const item = document.createElement("div");
        item.className = "registration-whatsapp-group";

        const label = document.createElement("strong");
        label.textContent = group?.label || "Competition group";
        item.appendChild(label);

        if (isValidWhatsAppGroupUrl(group?.url)) {
            const link = document.createElement("a");
            link.className = "registration-whatsapp-link";
            link.href = group.url;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            const joinLabels = {
                bhagavad_gita_quiz: "Join Quiz Group",
                shloka_recitation: "Join Shloka Group",
                animated_bg_video: "Join Reel Group",
                treasure_hunt: "Join Treasure Hunt Group"
            };
            link.textContent = joinLabels[group?.key] || "Join WhatsApp Group";
            item.appendChild(link);
        } else {
            const unavailable = document.createElement("span");
            unavailable.className = "registration-whatsapp-unavailable";
            unavailable.textContent = "Link will be communicated soon";
            item.appendChild(unavailable);
        }

        registrationWhatsappGroups.appendChild(item);
    });

    registrationEmailStatus.classList.toggle("is-warning", !emailSent);
    registrationEmailStatus.textContent = emailSent
        ? `A confirmation email with these links has been sent to ${emailAddress}.`
        : "Your registration is saved. Please use the links shown above; the confirmation email could not be sent.";
}

function showSuccessModal(participantName, whatsappGroups, emailSent, emailAddress) {
    clearStatus();
    renderRegistrationCommunication(whatsappGroups, emailSent, emailAddress);

    openResultModal({
        type: "success",
        title: "Registration successful!",
        message: "Thank you for registering in Gitanushilanam 2026.",
        participantName
    });
}

function showFailureModal(message, title = "Registration not completed") {
    clearStatus();
    registrationCommunication.hidden = true;
    registrationWhatsappGroups.innerHTML = "";
    registrationEmailStatus.textContent = "";

    openResultModal({
        type: "error",
        title,
        message: message || "Registration failed. Please try again."
    });
}

registrationModalClose.addEventListener("click", closeResultModal);

registrationModal
    .querySelectorAll("[data-modal-close]")
    .forEach(element => element.addEventListener("click", closeResultModal));

registerAnotherButton.addEventListener("click", function () {
    registrationPending = false;
    pendingRegistrationData = null;
    closeResultModal();
    clearStatus();

    setTimeout(() => {
        const nameField = document.getElementById("name");
        nameField.focus({ preventScroll: true });
        nameField.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 260);
});

retryRegistrationButton.addEventListener("click", function () {
    closeResultModal();
    clearStatus();

    if (turnstileNeedsReset) {
        turnstileNeedsReset = false;
        resetTurnstile();
    }

    setTimeout(() => {
        form.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 260);
});

if (instituteFlow) {
    document.getElementById("retryInstituteEmail").addEventListener("click", () => {
        if (requestInFlight || !instituteFlow.lastSubmission) return;
        pendingRegistrationData = instituteFlow.lastSubmission;
        closeResultModal();
        registrationPending = true;
        turnstileNeedsReset = false;
        showStatus("Your student is already registered. Complete security verification to retry the confirmation email.");
        document.querySelector(".turnstile-wrapper").scrollIntoView({ behavior: "smooth", block: "center" });
        resetTurnstile();
    });
}

document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !registrationModal.hidden) {
        closeResultModal();
    }
});

/* =========================================================
   FORM PROGRESS AND INLINE VALIDATION
========================================================= */

function setActiveProgressStep(sectionId) {
    progressSteps.forEach(step => {
        const isActive = step.dataset.progressStep === sectionId;
        step.classList.toggle("is-active", isActive);

        if (isActive) {
            step.setAttribute("aria-current", "step");
        } else {
            step.removeAttribute("aria-current");
        }
    });
}

if ("IntersectionObserver" in window) {
    const sectionObserver = new IntersectionObserver(entries => {
        const visibleSection = entries
            .filter(entry => entry.isIntersecting)
            .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];

        if (visibleSection) {
            setActiveProgressStep(visibleSection.target.id);
        }
    }, {
        rootMargin: "-24% 0px -58% 0px",
        threshold: [0, 0.15, 0.35]
    });

    formSections.forEach(section => sectionObserver.observe(section));
}

function clearFieldError(control) {
    const field = control.closest(".field");

    if (!field) {
        return;
    }

    field.classList.remove("has-error");
    field.querySelectorAll(".field-error").forEach(error => error.remove());
    control.removeAttribute("aria-invalid");
}

function showFieldError(control) {
    const field = control.closest(".field");

    if (!field || !control.validationMessage) {
        return;
    }

    clearFieldError(control);
    field.classList.add("has-error");
    control.setAttribute("aria-invalid", "true");

    const error = document.createElement("span");
    error.className = "field-error";
    error.textContent = control.validationMessage;
    field.appendChild(error);
}

form.addEventListener("invalid", event => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) {
        showFieldError(event.target);
    }
}, true);

form.addEventListener("input", event => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) {
        if (event.target.validity.valid) {
            clearFieldError(event.target);
        }
    }
});

form.addEventListener("change", event => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) {
        if (event.target.validity.valid) {
            clearFieldError(event.target);
        }
    }
});

function clearCompetitionError() {
    competitionError.hidden = true;
    competitionError.textContent = "";
}

function showCompetitionError(message) {
    competitionError.textContent = message;
    competitionError.hidden = false;
    competitionGrid.scrollIntoView({ behavior: "smooth", block: "center" });
}

/* =========================================================
   PHONE COUNTRY CODES

   Country/state/city data already loads from the browser
   package below. If that data exposes phone codes, use it to
   expand these dropdowns. A compact fallback list keeps the
   country-code selector useful even if the package is offline.
========================================================= */

const fallbackPhoneCountryCodes = [
    ["+91", "India"],
    ["+1", "USA / Canada"],
    ["+44", "United Kingdom"],
    ["+971", "United Arab Emirates"],
    ["+61", "Australia"],
    ["+65", "Singapore"],
    ["+64", "New Zealand"],
    ["+974", "Qatar"],
    ["+966", "Saudi Arabia"],
    ["+968", "Oman"],
    ["+973", "Bahrain"],
    ["+965", "Kuwait"],
    ["+977", "Nepal"],
    ["+880", "Bangladesh"],
    ["+94", "Sri Lanka"],
    ["+60", "Malaysia"],
    ["+62", "Indonesia"],
    ["+66", "Thailand"],
    ["+81", "Japan"],
    ["+82", "South Korea"],
    ["+49", "Germany"],
    ["+33", "France"],
    ["+39", "Italy"],
    ["+34", "Spain"],
    ["+31", "Netherlands"],
    ["+41", "Switzerland"],
    ["+46", "Sweden"],
    ["+47", "Norway"],
    ["+45", "Denmark"],
    ["+358", "Finland"],
    ["+353", "Ireland"],
    ["+27", "South Africa"],
    ["+230", "Mauritius"],
    ["+254", "Kenya"],
    ["+234", "Nigeria"],
    ["+20", "Egypt"],
    ["+55", "Brazil"],
    ["+52", "Mexico"],
    ["+54", "Argentina"]
];

function normalizePhoneCode(code) {
    if (code === null || code === undefined) {
        return "";
    }

    const firstCode = String(code).split(",")[0].trim();
    if (!firstCode) {
        return "";
    }

    return firstCode.startsWith("+") ? firstCode : `+${firstCode}`;
}

function setPhoneCountryCodeOptions(items) {
    const uniqueItems = new Map();

    fallbackPhoneCountryCodes.forEach(([code, name]) => {
        uniqueItems.set(`${code}|${name}`, { code, name });
    });

    items.forEach(country => {
        const rawCode = country.phonecode ?? country.phoneCode ?? country.dialCode ?? country.dial_code;
        const code = normalizePhoneCode(rawCode);

        if (code) {
            uniqueItems.set(`${code}|${country.name}`, { code, name: country.name });
        }
    });

    const options = [...uniqueItems.values()].sort((a, b) => {
        if (a.code === "+91") return -1;
        if (b.code === "+91") return 1;
        return a.name.localeCompare(b.name);
    });

    [phoneCountryCode, whatsappCountryCode].forEach(select => {
        const previousValue = select.value || "+91";
        select.innerHTML = "";

        options.forEach(({ code, name }) => {
            const option = document.createElement("option");
            option.value = code;
            option.textContent = `${code} ${name}`;
            select.appendChild(option);
        });

        select.value = [...select.options].some(option => option.value === previousValue)
            ? previousValue
            : "+91";
    });
}

function buildInternationalPhone(countryCodeSelect, numberInput) {
    const number = numberInput.value.trim();

    if (!number) {
        return "";
    }

    if (number.startsWith("+")) {
        return number;
    }

    return `${countryCodeSelect.value} ${number}`.trim();
}

setPhoneCountryCodeOptions([]);

/* =========================================================
   WHATSAPP NUMBER
========================================================= */

sameAsPhone.addEventListener("change", function () {
    if (this.checked) {
        whatsappCountryCode.value = phoneCountryCode.value;
        whatsapp.value = phone.value;
        whatsappCountryCode.disabled = true;
        whatsapp.readOnly = true;
    } else {
        whatsappCountryCode.disabled = false;
        whatsapp.readOnly = false;
    }
});

phoneCountryCode.addEventListener("change", function () {
    if (sameAsPhone.checked) {
        whatsappCountryCode.value = phoneCountryCode.value;
    }
});

phone.addEventListener("input", function () {
    if (sameAsPhone.checked) {
        whatsapp.value = phone.value;
    }
});

/* =========================================================
   COUNTRY / STATE / CITY DROPDOWNS

   The browser package lazy-loads geographic data from jsDelivr.
   Country and state must be selected from the provided lists.
   City entry can still be supplied manually when it is not listed.
========================================================= */

function getLocationDataModule() {
    if (!locationDataModulePromise) {
        locationDataModulePromise = import(LOCATION_DATA_MODULE_URL);
    }

    return locationDataModulePromise;
}

function sortByName(items) {
    return [...items].sort((a, b) => a.name.localeCompare(b.name));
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

function setManualLocationField(select, input, manualMode) {
    input.hidden = !manualMode;
    input.required = manualMode;
    select.required = !manualMode;

    if (manualMode) {
        input.value = "";
    }
}

let stateLoadVersion = 0;
let cityLoadVersion = 0;

function getLocationValue(select, manualInput = null) {
    if (manualInput && !manualInput.hidden) return manualInput.value.trim();
    const option = select.options[select.selectedIndex];
    if (select.disabled || !option || !option.value || option.value === "__other__") return "";
    return option.value.trim();
}

function getRequiredListedLocation() {
    const country = getLocationValue(countrySelect);
    const state = getLocationValue(stateSelect);
    if (!country || !state || !selectedCountryCode || !selectedStateCode) {
        showFailureModal("Please select your country and state / province from the lists. If the lists have not loaded, refresh the page and try again.");
        return null;
    }
    return { country, state };
}

function resetLocationFields() {
    stateLoadVersion++;
    cityLoadVersion++;
    selectedCountryCode = "";
    selectedStateCode = "";
    countrySelect.value = "";
    countryHelp.textContent = "Select your country from the list.";
    stateHelp.textContent = "Select your state / province from the list after choosing a country.";
    resetLocationSelect(stateSelect, "Select country first", true);
    resetLocationSelect(citySelect, "Select state first", true);
    stateSelect.classList.remove("location-select-loading");
    citySelect.classList.remove("location-select-loading");
    cityManual.value = "";
    setManualLocationField(citySelect, cityManual, false);
}

async function loadCountries() {
    resetLocationFields();
    countrySelect.classList.add("location-select-loading");
    resetLocationSelect(countrySelect, "Loading countries...", true);

    try {
        const { getCountries } = await getLocationDataModule();
        const countries = sortByName(await getCountries());
        if (!countries.length) throw new Error("Country list is empty.");
        setPhoneCountryCodeOptions(countries);
        resetLocationSelect(countrySelect, "Select country", false);
        countries.forEach(country => appendLocationOption(countrySelect, country.name, country.name, country.iso2));
    } catch (error) {
        console.error("Unable to load country data:", error);
        resetLocationSelect(countrySelect, "Countries unavailable — refresh to retry", false);
        countryHelp.textContent = "The country list could not load. Refresh the page and try again.";
    } finally {
        countrySelect.classList.remove("location-select-loading");
    }
}

countrySelect.addEventListener("change", async function () {
    const version = ++stateLoadVersion;
    cityLoadVersion++;
    selectedCountryCode = "";
    selectedStateCode = "";
    setManualLocationField(citySelect, cityManual, false);
    cityManual.value = "";
    stateSelect.classList.remove("location-select-loading");
    citySelect.classList.remove("location-select-loading");
    stateHelp.textContent = "Select your state / province from the list after choosing a country.";
    resetLocationSelect(stateSelect, "Select country first", true);
    resetLocationSelect(citySelect, "Select state first", true);
    if (!getLocationValue(countrySelect)) return;

    const countryCode = countrySelect.options[countrySelect.selectedIndex].dataset.code || "";
    if (!countryCode) return;
    selectedCountryCode = countryCode;
    stateSelect.classList.add("location-select-loading");
    resetLocationSelect(stateSelect, "Loading states...", true);
    try {
        const { getStatesOfCountry } = await getLocationDataModule();
        const states = sortByName(await getStatesOfCountry(countryCode));
        if (version !== stateLoadVersion) return;
        if (!states.length) {
            resetLocationSelect(stateSelect, "No states listed", false);
            stateHelp.textContent = "No state / province options are available for this country. Please contact support@gitanushilanam.net.";
            return;
        }
        resetLocationSelect(stateSelect, "Select state / province", false);
        states.forEach(state => appendLocationOption(stateSelect, state.name, state.name, state.iso2));
    } catch (error) {
        if (version !== stateLoadVersion) return;
        console.error("Unable to load state data:", error);
        resetLocationSelect(stateSelect, "States unavailable — select country again", false);
        stateHelp.textContent = "The state / province list could not load. Select your country again or refresh the page to retry.";
    } finally {
        if (version === stateLoadVersion) stateSelect.classList.remove("location-select-loading");
    }
});

stateSelect.addEventListener("change", async function () {
    const version = ++cityLoadVersion;
    selectedStateCode = "";
    setManualLocationField(citySelect, cityManual, false);
    cityManual.value = "";
    citySelect.classList.remove("location-select-loading");
    resetLocationSelect(citySelect, "Select state first", true);
    if (!getLocationValue(stateSelect)) return;

    const countryCode = selectedCountryCode;
    const stateCode = stateSelect.options[stateSelect.selectedIndex].dataset.code || "";
    if (!countryCode || !stateCode) return;
    selectedStateCode = stateCode;
    citySelect.classList.add("location-select-loading");
    resetLocationSelect(citySelect, "Loading cities...", true);
    try {
        const { getCitiesOfState } = await getLocationDataModule();
        const cities = sortByName(await getCitiesOfState(countryCode, stateCode));
        if (version !== cityLoadVersion) return;
        resetLocationSelect(citySelect, cities.length ? "Select city" : "No cities listed", false);
        cities.forEach(city => appendLocationOption(citySelect, city.name, city.name));
        appendOtherLocationOption(citySelect);
    } catch (error) {
        if (version !== cityLoadVersion) return;
        console.error("Unable to load city data:", error);
        resetLocationSelect(citySelect, "City data unavailable", true);
        setManualLocationField(citySelect, cityManual, true);
    } finally {
        if (version === cityLoadVersion) citySelect.classList.remove("location-select-loading");
    }
});

citySelect.addEventListener("change", function () {
    setManualLocationField(
        citySelect,
        cityManual,
        citySelect.value === "__other__"
    );
});

/* =========================================================
   COMPETITION CARD SELECTION
========================================================= */

competitionCards.forEach(card => {
    const checkbox = card.querySelector('input[type="checkbox"]');

    card.querySelectorAll(".competition-rules-link").forEach(link => {
        link.addEventListener("click", event => event.stopPropagation());
    });

    checkbox.addEventListener("change", function () {
        if (checkbox.disabled) {
            checkbox.checked = false;
            card.classList.remove("selected");
            return;
        }

        card.classList.toggle("selected", checkbox.checked);
        clearCompetitionError();
        updateSelectedCompetitionSummary();
    });
});

/* =========================================================
   SELECTED COMPETITIONS SUMMARY
========================================================= */

function updateSelectedCompetitionSummary() {
    const selected = document.querySelectorAll(instituteFlow
        ? 'input[name="competitions"]:checked'
        : 'input[name="competitions"]:checked:not(:disabled)');
    selectedTags.innerHTML = "";

    if (selected.length === 0) {
        selectedSummary.style.display = "none";
        return;
    }

    selectedSummary.style.display = "block";

    selected.forEach(checkbox => {
        const card = checkbox.closest(".competition-card");
        const title = card.querySelector("h4").textContent.trim();
        const tag = document.createElement("span");

        tag.className = "competition-tag";
        tag.textContent = title;
        selectedTags.appendChild(tag);
    });
}

/* =========================================================
   PARTICIPANT-GROUP COMPETITION FILTER
========================================================= */

function getParticipantGroup(groupKey) {
    return participantGroups[groupKey] || null;
}

function validateParticipantAge() {
    const participantGroup = getParticipantGroup(participantGroupSelect.value);
    const age = Number(ageInput.value);
    ageInput.setCustomValidity("");

    if (participantGroup) {
        const ageRange = participantGroupSelect.value === "youth_adult"
            ? `${participantGroup.minAge} years and above`
            : `${participantGroup.minAge}–${participantGroup.maxAge} years`;
        participantGroupAgeInfo.textContent =
            `Allowed age: ${ageRange}. Choose the group that matches the participant's current class or college/adult category.`;

        if (ageInput.value && ageInput.validity.valid
            && (age < participantGroup.minAge || age > participantGroup.maxAge)) {
            ageInput.setCustomValidity(
                `Age ${age} does not match ${participantGroup.label} (${participantGroup.grade}). `
                + `Allowed age: ${ageRange}. Please check the age and group. If registering a child, enter the child's age.`
            );
        }
    } else {
        participantGroupAgeInfo.textContent =
            "Select your group to see the age range and eligible competitions.";
    }

    if (ageInput.value && !ageInput.validity.valid) {
        showFieldError(ageInput);
    } else {
        clearFieldError(ageInput);
    }

    return ageInput.validity.valid;
}

function getEligibleCompetitions(participantGroup, age) {
    return participantGroup.competitions.filter(competition =>
        competition !== "treasure_hunt" || (Number.isInteger(age) && age >= 10)
    );
}

function clearCompetitionSelection() {
    competitionCards.forEach(card => {
        const checkbox = card.querySelector('input[type="checkbox"]');

        checkbox.checked = false;
        card.classList.remove("selected");
    });

    updateSelectedCompetitionSummary();
    clearCompetitionError();
}

function setCompetitionVisibility(eligibleCompetitions) {
    let visibleCount = 0;

    competitionCards.forEach(card => {
        const checkbox = card.querySelector('input[type="checkbox"]');
        const isEligible = eligibleCompetitions.includes(checkbox.value);

        checkbox.disabled = !isEligible;

        if (isEligible) {
            card.classList.remove("is-age-hidden");
            card.removeAttribute("aria-hidden");
            visibleCount += 1;
        } else {
            checkbox.checked = false;
            card.classList.remove("selected");
            card.classList.add("is-age-hidden");
            card.setAttribute("aria-hidden", "true");
        }
    });

    competitionGrid.dataset.visibleCount = String(visibleCount);
    updateSelectedCompetitionSummary();
}

function showParticipantGroupInfo(message, state = "info") {
    participantGroupInfo.style.display = "block";
    participantGroupInfo.classList.toggle("is-warning", state === "warning");
    participantGroupInfo.classList.toggle("is-ready", state === "ready");
    participantGroupInfo.textContent = message;
}

function updateCompetitionsForParticipantGroup(clearSelection = true) {
    validateParticipantAge();
    const groupKey = participantGroupSelect.value;

    if (instituteFlow) {
        const quiz = document.getElementById("competitionQuiz");
        quiz.checked = true;
        quiz.disabled = true;
        const card = quiz.closest(".competition-card");
        card.classList.remove("is-age-hidden");
        card.removeAttribute("aria-hidden");
        card.classList.add("selected");
        competitionGrid.dataset.visibleCount = "1";
        updateSelectedCompetitionSummary();
        clearCompetitionError();
        const group = getParticipantGroup(groupKey);
        showParticipantGroupInfo(group
            ? `${group.label} (${group.grade}). Bhagavad Gita Quiz is selected.`
            : "Select the student’s participant group above. Bhagavad Gita Quiz is already selected.",
            group ? "ready" : "info");
        return;
    }

    if (clearSelection) clearCompetitionSelection();

    if (!groupKey) {
        setCompetitionVisibility([]);
        showParticipantGroupInfo(
            "Select the participant group to see the competitions available for that group."
        );
        return;
    }

    const participantGroup = getParticipantGroup(groupKey);

    if (!participantGroup) {
        setCompetitionVisibility([]);
        showParticipantGroupInfo(
            "Please select a valid participant group.",
            "warning"
        );
        return;
    }

    const eligibleCompetitions = getEligibleCompetitions(participantGroup, Number(ageInput.value));
    setCompetitionVisibility(eligibleCompetitions);

    const eligibleNames = eligibleCompetitions
        .map(competition => competitionLabels[competition])
        .join(", ");

    showParticipantGroupInfo(
        `${participantGroup.label} (${participantGroup.grade}). Eligible competitions: ${eligibleNames}.` +
            (participantGroup.competitions.includes("treasure_hunt") ? " Treasure Hunt is open to ages 10 and above." : ""),
        "ready"
    );
}

participantGroupSelect.addEventListener("change", () => updateCompetitionsForParticipantGroup());
ageInput.addEventListener("input", () => updateCompetitionsForParticipantGroup(false));
ageInput.addEventListener("change", () => updateCompetitionsForParticipantGroup(false));

/* =========================================================
   TURNSTILE
========================================================= */

function getTurnstileToken() {
    const tokenField = document.querySelector('input[name="cf-turnstile-response"]');

    return tokenField instanceof HTMLInputElement
        ? tokenField.value.trim()
        : "";
}

function resetTurnstile() {
    turnstileToken = "";

    if (typeof turnstile === "undefined") {
        return;
    }

    try {
        turnstile.reset();
    } catch (error) {
        console.warn("Unable to reset Turnstile:", error);
    }
}

window.onTurnstileSuccess = async function (token) {
    turnstileToken = typeof token === "string" ? token.trim() : "";
    turnstileNeedsReset = false;

    if (turnstileToken && registrationPending && pendingRegistrationData && !requestInFlight) {
        await sendRegistration(pendingRegistrationData, turnstileToken);
    }
};

window.onTurnstileExpired = function () {
    turnstileToken = "";

    if (registrationPending) {
        showStatus("Security verification expired. Please complete it again.");
    }
};

window.onTurnstileError = function () {
    const registrationWasPending = registrationPending;

    turnstileToken = "";
    registrationPending = false;
    pendingRegistrationData = null;
    turnstileNeedsReset = true;

    if (registrationWasPending) {
        showFailureModal("Security verification failed. Please try again.");
    } else {
        showStatus("Security verification could not load. Please refresh the page and try again.");
    }
};

/* =========================================================
   FORM UI RESET
========================================================= */

function clearParticipant() {
    form.reset();
    if (instituteFlow) instituteFlow.restoreSchool();
    resetFormUi();
    setActiveProgressStep("personalInformation");
}

function resetFormUi() {
    phoneCountryCode.value = "+91";
    whatsappCountryCode.value = "+91";
    whatsappCountryCode.disabled = false;
    whatsapp.readOnly = false;

    resetLocationFields();

    competitionCards.forEach(card => {
        const checkbox = card.querySelector('input[type="checkbox"]');

        checkbox.checked = false;
        checkbox.disabled = true;
        card.classList.remove("selected");
        card.classList.add("is-age-hidden");
        card.setAttribute("aria-hidden", "true");
    });

    competitionGrid.dataset.visibleCount = "0";
    selectedTags.innerHTML = "";
    selectedSummary.style.display = "none";
    clearCompetitionError();
    form.querySelectorAll(".has-error").forEach(field => field.classList.remove("has-error"));
    form.querySelectorAll(".field-error").forEach(error => error.remove());
    validateParticipantAge();

    showParticipantGroupInfo(
        "Select the participant group to see the competitions available for that group."
    );
    if (instituteFlow) updateCompetitionsForParticipantGroup();
}

/* =========================================================
   BUILD REGISTRATION DATA
========================================================= */

function buildRegistrationData() {
    if (!validateParticipantAge()) {
        ageInput.reportValidity();
        return null;
    }

    const age = Number(ageInput.value);
    const participantGroupKey = participantGroupSelect.value;
    const participantGroup = getParticipantGroup(participantGroupKey);

    if (!participantGroup) {
        showFailureModal(
            "Please select a valid participant group before selecting a competition."
        );
        return null;
    }

    const selectedCompetitions = instituteFlow ? ["bhagavad_gita_quiz"] : Array.from(
        document.querySelectorAll('input[name="competitions"]:checked:not(:disabled)')
    ).map(checkbox => checkbox.value);

    if (selectedCompetitions.length === 0) {
        showCompetitionError(
            "Please select at least one competition available for this participant group."
        );
        return null;
    }

    const hasInvalidSelection = selectedCompetitions.some(
        competition => !getEligibleCompetitions(participantGroup, age).includes(competition)
    );

    if (hasInvalidSelection) {
        showCompetitionError(
            "One or more selected competitions are not available for this participant group and age."
        );
        return null;
    }

    const location = getRequiredListedLocation();
    if (!location) return null;

    return {
        name: document.getElementById("name").value.trim(),
        email: document.getElementById("email").value.trim(),
        phone: buildInternationalPhone(phoneCountryCode, phone),
        whatsapp: sameAsPhone.checked
            ? buildInternationalPhone(phoneCountryCode, phone)
            : buildInternationalPhone(whatsappCountryCode, whatsapp),
        gender: document.getElementById("gender").value,
        age,
        participant_group: participantGroupKey,
        institution_organization: document.getElementById("institutionOrganization").value.trim(),
        country: location.country,
        state: location.state,
        city: getLocationValue(citySelect, cityManual),
        heard_from: document.getElementById("heardFrom").value,
        competitions: selectedCompetitions
    };
}

/* =========================================================
   SEND REGISTRATION
========================================================= */

async function sendRegistration(registrationData, token) {
    if (requestInFlight || !registrationPending || !token) {
        return;
    }

    requestInFlight = true;
    registrationPending = false;
    submitButton.disabled = true;

    showStatus("Submitting registration...");

    try {
        const payload = instituteFlow ? await instituteFlow.prepare(registrationData) : registrationData;
        const endpoint = instituteFlow ? instituteFlow.endpoint : "/api/register";
        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                ...payload,
                turnstile_token: token
            })
        });

        let result;

        try {
            result = await response.json();
        } catch {
            throw new Error("The registration server returned an invalid response.");
        }

        if (!response.ok || !result.success) {
            turnstileToken = "";
            turnstileNeedsReset = true;
            pendingRegistrationData = null;

            showFailureModal(
                result.message || "Registration failed.",
                result.code === "registration_closed"
                    ? "Registration closed"
                    : "Registration not completed"
            );
            return;
        }

        const participantName = registrationData.name;

        pendingRegistrationData = null;
        turnstileToken = "";
        turnstileNeedsReset = false;

        if (instituteFlow) instituteFlow.rememberSchool();
        clearParticipant();
        resetTurnstile();
        showSuccessModal(
            participantName,
            result.whatsapp_groups,
            result.email_sent === true,
            registrationData.email
        );
        if (instituteFlow) instituteFlow.showResult(result, registrationData);
    } catch (error) {
        console.error("Registration error:", error);

        turnstileToken = "";
        turnstileNeedsReset = true;
        pendingRegistrationData = null;

        showFailureModal(
            error instanceof Error
                ? error.message
                : "Registration failed. Please try again."
        );
    } finally {
        requestInFlight = false;
        submitButton.disabled = false;
    }
}

/* =========================================================
   FORM SUBMISSION
========================================================= */

form.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (requestInFlight) {
        return;
    }

    const registrationData = buildRegistrationData();

    if (!registrationData) {
        return;
    }

    if (turnstileNeedsReset) {
        pendingRegistrationData = registrationData;
        registrationPending = true;
        turnstileNeedsReset = false;

        resetTurnstile();
        showStatus("Please complete the security verification again.");
        return;
    }

    const currentToken = turnstileToken || getTurnstileToken();

    pendingRegistrationData = registrationData;
    registrationPending = true;

    if (!currentToken) {
        showStatus("Please complete the security verification.");
        return;
    }

    turnstileToken = currentToken;

    await sendRegistration(registrationData, turnstileToken);
});

/* =========================================================
   INITIAL STATE
========================================================= */

updateCompetitionsForParticipantGroup();
loadCountries();

// A shared device can restore a completed page from the browser's back/forward cache.
window.addEventListener("pageshow", event => {
    if (!event.persisted || requestInFlight) return;
    registrationPending = false;
    pendingRegistrationData = null;
    if (!registrationModal.hidden) closeResultModal();
    clearStatus();
    clearParticipant();
    resetTurnstile();
});
