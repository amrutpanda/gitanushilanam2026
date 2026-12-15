(() => {
    "use strict";
    const $ = id => document.getElementById(id);
    const section = $("schoolRegistrations");
    const form = $("schoolFilters");
    const tbody = $("schoolRows");
    const previous = $("schoolPrevious"), next = $("schoolNext"), download = $("schoolDownload");
    const dialog = $("schoolEditor"), editor = $("schoolEditForm");
    const groups = new Map([...$("schoolGroup").options].slice(1).map(o => [o.value, o.text]));
    const labels = [...section.querySelectorAll("thead th")].map(th => th.textContent);
    const endpoint = "/admin/api/school-registrations";
    let page = 1, pages = 1, sequence = 0, active = false, editing = null, exporting = false;
    let applied = null;
    const currentFilters = () => Object.fromEntries(new FormData(form));
    const number = value => Number(value).toLocaleString("en-IN");

    function notice(message = "", error = false) {
        const node = $("schoolNotice");
        node.textContent = message;
        node.classList.toggle("is-error", error);
        node.classList.toggle("is-visible", Boolean(message));
    }

    async function request(path, data, method = "POST") {
        const response = await adminFetch(endpoint + path, {
            method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data)
        });
        if (response.ok && path === "/export") return response.blob();
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || "Unable to retrieve school records.");
        return result;
    }

    function summary(schools) {
        const total = schools.reduce((sum, s) => sum + s.total, 0);
        const issued = schools.reduce((sum, s) => sum + s.issued, 0);
        $("schoolCount").textContent = number(schools.length);
        $("schoolStudentCount").textContent = number(total);
        $("schoolIssuedCount").textContent = number(issued);
        $("schoolHoldCount").textContent = number(total - issued);
        function options(select, entries) {
            const selected = select.value;
            select.replaceChildren(select.options[0], ...entries);
            select.value = selected;
        }
        options($("schoolSelector"), schools.map(s => new Option(
            s.name + " · " + s.school_id + " (" + number(s.total) + ")", String(s.school_id)
        )));
        const states = [...new Set(schools.map(s => s.state))].sort();
        options($("schoolState"), states.map(state => new Option(state, state)));
    }

    function display(students) {
        tbody.replaceChildren();
        if (!students.length) {
            const empty = tbody.insertRow().insertCell();
            empty.colSpan = labels.length;
            empty.textContent = "No matching school students. Try a different filter or clear the filters.";
            return;
        }
        for (const s of students) {
            const row = tbody.insertRow();
            function cell(value, detail) {
                const node = row.insertCell();
                node.dataset.label = labels[node.cellIndex];
                node.textContent = value;
                if (detail) node.append(createTextElement("small", detail));
                return node;
            }
            cell(s.name, "Reg. " + s.registration_no);
            cell(s.school_name, [s.school_id, s.district, s.state].filter(Boolean).join(" · "));
            cell(s.email);
            cell(groups.get(s.participant_group) || "Unassigned");
            cell(s.age ?? "—", s.gender?.replaceAll("_", " ") || "—");
            cell(s.phone || "—", "WhatsApp " + (s.whatsapp || "—"));
            const status = cell("");
            status.append(createTextElement("span", s.login_issued ? "Issued" : "On hold",
                "school-pill " + (s.login_issued ? "school-issued" : "school-held")));
            if (s.review_reason) status.append(createTextElement("small", s.review_reason.replaceAll("_", " ")));
            const button = createTextElement("button", "Review", "secondary-button compact-button");
            button.type = "button";
            button.setAttribute("aria-label", "Review " + s.name);
            button.addEventListener("click", () => review(s));
            cell("").append(button);
        }
    }

    function updateControls() {
        const ready = applied && JSON.stringify(applied) === JSON.stringify(currentFilters());
        previous.disabled = !ready || page <= 1;
        next.disabled = !ready || page >= pages;
        download.disabled = !ready || exporting || !tbody.querySelector("button");
    }

    async function load(target = 1, successMessage = "") {
        if (!active) return;
        const id = ++sequence, filters = currentFilters();
        applied = null;
        updateControls();
        notice();
        tbody.replaceChildren();
        $("schoolResultCount").textContent = "Loading school registrations…";
        $("schoolPage").textContent = "";
        try {
            const result = await request("", { ...filters, page: target });
            if (id !== sequence) return;
            pages = Math.max(1, Math.ceil(result.total / result.page_size));
            if (target > pages) return load(pages, successMessage);
            page = target;
            applied = filters;
            summary(result.schools);
            display(result.students);
            const first = (page - 1) * result.page_size + 1;
            $("schoolResultCount").textContent = result.total
                ? number(first) + "–" + number(first + result.students.length - 1) + " of " + number(result.total) + (result.total === 1 ? " student" : " students")
                : "0 students";
            $("schoolPage").textContent = "Page " + page + " of " + pages;
            notice(successMessage);
        } catch (error) {
            if (id !== sequence) return;
            $("schoolResultCount").textContent = "";
            notice(error.message + " Use Apply filters to retry.", true);
        } finally {
            if (id === sequence) updateControls();
        }
    }

    function review(student) {
        editing = student;
        $("schoolEditNumber").textContent = "Registration " + student.registration_no;
        $("schoolEditInfo").textContent = [
            student.school_name + " · " + student.school_id,
            [student.place, student.district, student.state].filter(Boolean).join(", "),
            student.email, [student.source_batch, "Workbook row " + student.source_row].filter(Boolean).join(" · "),
            student.revision ? "Last correction " + formatRegistrationDate(student.corrected_at) : ""
        ].filter(Boolean).join("\n");
        $("schoolReviewReason").textContent = student.review_reason
            ? "Login on hold · " + student.review_reason.replaceAll("_", " ") : "";
        for (const field of ["name", "age", "participant_group", "phone", "whatsapp"]) {
            editor.elements.namedItem(field).value = student[field] ?? "";
        }
        editor.elements.namedItem("gender").value = (student.gender || "").toLowerCase().replaceAll(" ", "_");
        $("schoolEditError").hidden = true;
        dialog.showModal();
    }

    editor.addEventListener("submit", async event => {
        event.preventDefault();
        if (!editing || !active || $("schoolSave").disabled) return;
        const data = Object.fromEntries(new FormData(editor));
        data.age = data.age ? Number(data.age) : null;
        data.revision = editing.revision;
        $("schoolSave").disabled = $("schoolCancel").disabled = true;
        try {
            await request("/" + editing.registration_no, data, "PATCH");
            dialog.close();
            await load(page, "School student details saved.");
        } catch (error) {
            $("schoolEditError").textContent = error.message;
            $("schoolEditError").hidden = false;
        } finally {
            $("schoolSave").disabled = $("schoolCancel").disabled = false;
        }
    });
    dialog.addEventListener("cancel", event => { if ($("schoolSave").disabled) event.preventDefault(); });
    dialog.addEventListener("close", () => { editing = null; editor.reset(); });
    $("schoolCancel").addEventListener("click", () => dialog.close());
    editor.elements.namedItem("participant_group").replaceChildren(...[...groups].map(([v, label]) => new Option(label, v)));

    download.addEventListener("click", async () => {
        if (!active || !applied || exporting) return;
        exporting = true;
        updateControls();
        const filters = applied, id = sequence;
        notice("Preparing your Excel file…");
        try {
            const blob = await request("/export", filters);
            if (id !== sequence) return;
            const link = document.createElement("a");
            link.href = URL.createObjectURL(blob);
            link.download = "school-registrations" + (filters.school_id ? "-" + filters.school_id : "") + ".xlsx";
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 30000);
            notice("Excel download started.");
        } catch (error) {
            if (id === sequence) notice(error.message, true);
        } finally {
            exporting = false;
            updateControls();
        }
    });

    form.addEventListener("submit", event => { event.preventDefault(); load(); });
    form.addEventListener("input", updateControls);
    form.addEventListener("change", event => { if (event.target.tagName === "SELECT") load(); });
    $("schoolClear").addEventListener("click", () => { form.reset(); load(); });
    function changePage(target) {
        load(target);
        section.scrollIntoView({ block: "start" });
    }
    previous.addEventListener("click", () => changePage(page - 1));
    next.addEventListener("click", () => changePage(page + 1));
    function start() {
        if (!isSuperAdmin || active) return;
        active = true;
        load();
        if (location.hash === "#schoolRegistrations") section.scrollIntoView({ block: "start" });
    }
    document.addEventListener("admin-session-ready", start);
    if (isSuperAdmin) start();
    window.addEventListener("pagehide", () => {
        active = false;
        ++sequence;
        if (dialog.open) dialog.close();
        tbody.replaceChildren();
        form.reset();
        section.hidden = true;
    });
    window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
})();
