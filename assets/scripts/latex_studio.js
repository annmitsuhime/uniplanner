(function initializeLatexEditor(attempt = 0) {
    const win = window.parent;
    const doc = win.document;
    const config = window.latexCompilerConfig;
    const latexEditor = doc.getElementById("latex-editor");
    const card = doc.getElementById("dashboard-latex-editor");
    const overlay = doc.getElementById("latex-editor-overlay");

    // Streamlit can mount the script's iframe before st.html finishes.
    if (!latexEditor || !card || !overlay || !doc.getElementById("latex-editor-input") || !doc.getElementById("latex-editor-auto-compile")) {
        if (attempt < 150) win.setTimeout(() => initializeLatexEditor(attempt + 1), 100);
        return;
    }
    if (latexEditor.dataset.initialized === "true") return;
    latexEditor.dataset.initialized = "true";

    const editor = doc.getElementById("latex-editor-input");
    const lineNumbers = doc.getElementById("latex-editor-line-numbers");
    const highlight = doc.getElementById("latex-editor-highlight");
    const filename = doc.getElementById("latex-editor-filename");
    const importFile = doc.getElementById("latex-editor-import-file");
    const importButton = doc.getElementById("latex-editor-import");
    const autoCompile = doc.getElementById("latex-editor-auto-compile");
    const exportPdf = doc.getElementById("latex-editor-export-pdf");
    const status = doc.getElementById("latex-editor-status");
    const saveStatus = doc.getElementById("latex-editor-save-status");
    const diagnostics = doc.getElementById("latex-editor-diagnostics");
    const log = doc.getElementById("latex-editor-log");
    const preview = doc.getElementById("latex-preview");
    const empty = doc.getElementById("latex-preview-empty");
    const previewLabel = doc.getElementById("latex-editor-preview-label");
    const cardFilename = doc.getElementById("latex-card-preview-filename");
    const cardSource = doc.getElementById("latex-card-preview-source");

    const STORAGE_KEY = "uniplanner_latex_draft";
    const MAX_SOURCE_BYTES = 512 * 1024;
    const TEMPLATE = String.raw`\documentclass{article}
\usepackage{xeCJK}
\IfFontExistsTF{Microsoft YaHei}{
    \setCJKmainfont{Microsoft YaHei}
}{
    \setCJKmainfont{SourceHanSansCN-Regular.otf}
}

\begin{document}
\null % 让空文档也能预览
% 在这里写正文
\end{document}`;

    let revision = 0;
    let compiledRevision = -1;
    let timer = null;
    let running = false;
    let pending = null;
    let pdfBlob = null;
    let currentFrame = null;
    let currentUrl = null;
    let staging = null;
    let opened = false;

    function setStatus(message, state = "") {
        status.textContent = message;
        status.classList.remove("latex-editor__status--success");
        status.classList.remove("latex-editor__status--error");
        status.classList.remove("latex-editor__status--warning");
        if (state === "warning") status.classList.add("latex-editor__status--warning");
        if (state === "success") status.classList.add("latex-editor__status--success");
        if (state === "error") status.classList.add("latex-editor__status--error");
    }

    function safeFilename() {
        const name = filename.value.trim().replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").replace(/\.tex$/i, "");
        return (name || "main") + ".tex";
    }

    function persist() {
        try {
            win.localStorage.setItem(STORAGE_KEY, JSON.stringify({
                source: editor.value, filename: filename.value,
                autoCompile: autoCompile.checked
            }));
            saveStatus.textContent = "DRAFT SAVED LOCALLY";
        } catch (error) {
            saveStatus.textContent = "LOCAL SAVE UNAVAILABLE";
        }
        if (cardFilename) cardFilename.textContent = safeFilename();
        if (cardSource) cardSource.textContent = editor.value.slice(0, 1200) || "Empty document";
    }

    function syncScroll() {
        highlight.scrollTop = editor.scrollTop;
        highlight.scrollLeft = editor.scrollLeft;
        // The textarea's horizontal scrollbar gives it a larger vertical scroll range.
        lineNumbers.style.transform = `translateY(${-editor.scrollTop}px)`;
    }

    function renderEditor() {
        const source = editor.value;
        const fragment = doc.createDocumentFragment();
        const pattern = /\\(?:[a-zA-Z@]+\*?|[^\r\n])|%[^\r\n]*|[{}\[\]$&]/g;
        let last = 0;

        for (const match of source.matchAll(pattern)) {
            fragment.append(doc.createTextNode(source.slice(last, match.index)));
            const token = doc.createElement("span");
            if (match[0].startsWith("\\")) token.className = "latex-editor__command";
            else if (match[0].startsWith("%")) token.className = "latex-editor__comment";
            else token.className = "latex-editor__delimiter";
            token.textContent = match[0];
            fragment.append(token);
            last = match.index + match[0].length;
        }

        fragment.append(doc.createTextNode(source.slice(last) + "\n"));
        highlight.replaceChildren(fragment);
        lineNumbers.textContent = source.split("\n").map((_, index) => index + 1).join("\n");
        syncScroll();
    }

    function discardStaging() {
        if (!staging) return;
        const item = staging;
        staging = null;
        win.clearTimeout(item.timer);
        item.frame.remove();
        win.URL.revokeObjectURL(item.url);
    }

    function clearPreview() {
        discardStaging();
        currentFrame?.remove();
        if (currentUrl) win.URL.revokeObjectURL(currentUrl);
        currentFrame = currentUrl = pdfBlob = null;
        compiledRevision = -1;
        empty.hidden = false;
        previewLabel.textContent = "PDF DOCUMENT";
        exportPdf.disabled = true;
    }

    function cancelQueuedCompile() {
        win.clearTimeout(timer);
        timer = null;
        pending = null;
    }

    function queueCompile(delay = 500, mode = "auto") {
        if (!opened || (mode === "auto" && !autoCompile.checked)) return;
        if (mode === "auto" && pending === "manual") return;

        cancelQueuedCompile();
        pending = mode;
        timer = win.setTimeout(() => {
            timer = null;
            if (!running) compile(mode);
        }, delay);
    }

    function changed(delay = 500) {
        revision++;
        discardStaging();
        cancelQueuedCompile();
        exportPdf.disabled = true;
        previewLabel.textContent = currentFrame ? "PREVIOUS PDF" : "PDF DOCUMENT";
        diagnostics.hidden = true;
        diagnostics.open = false;
        setStatus(autoCompile.checked
            ? "Editing · waiting to compile"
            : "Edited · manual compilation required");
        renderEditor();
        persist();
        queueCompile(delay);
    }

    function showPdf(blob, targetRevision) {
        discardStaging();
        if (win.navigator.pdfViewerEnabled === false) {
            // Avoid triggering a new automatic file download on every edit.
            empty.hidden = false;
            empty.textContent = "Enable the browser’s PDF viewer to preview here, or select Export .pdf.";
            return;
        }
        const url = win.URL.createObjectURL(blob);
        const frame = doc.createElement("iframe");
        frame.className = "latex-preview__frame";
        frame.classList.add("latex-preview__frame--pending");
        frame.title = "Compiled LaTeX PDF";
        frame.tabIndex = -1;
        const item = { frame, url, timer: null };
        staging = item;

        const commit = () => {
            if (staging !== item) return;
            if (targetRevision !== revision || !latexEditor.isConnected) return discardStaging();
            win.clearTimeout(item.timer);
            staging = null;
            frame.classList.remove("latex-preview__frame--pending");
            frame.tabIndex = 0;
            currentFrame?.remove();
            if (currentUrl) win.URL.revokeObjectURL(currentUrl);
            currentFrame = frame;
            currentUrl = url;
            empty.hidden = true;
        };

        frame.addEventListener("load", commit, { once: true });
        item.timer = win.setTimeout(commit, 1800);
        // Request a whole page in both the Chromium and Firefox PDF viewers.
        frame.src = url + "#view=Fit&zoom=page-fit";
        preview.appendChild(frame);
    }

    function bindResourceList({ route, toggle, panel, search, message, groups, unit, emptyMessage }) {
        let catalog = null;
        let loading = false;

        function render() {
            if (catalog === null) return;
            const query = search.value.trim().toLowerCase();
            let visible = 0;
            let total = 0;
            for (const { key, list, unavailable } of groups) {
                const names = catalog[key] ?? [];
                if (unavailable) unavailable.hidden = catalog[key] !== null;
                const matches = names.filter(name => name.toLowerCase().includes(query));
                total += names.length;
                visible += matches.length;
                const items = doc.createDocumentFragment();
                for (const name of matches) {
                    const item = doc.createElement("li");
                    item.textContent = name;
                    items.append(item);
                }
                list.replaceChildren(items);
            }
            message.textContent = visible ? `${visible} of ${total} ${unit}` : emptyMessage;
        }

        function setExpanded(show) {
            panel.hidden = !show;
            toggle.setAttribute("aria-expanded", String(show));
        }

        toggle.addEventListener("click", async () => {
            const show = panel.hidden;
            setExpanded(show);
            if (!show || loading) return;
            if (catalog !== null) return render();
            loading = true;
            message.textContent = "Loading local list…";
            try {
                if (!config?.url || !config?.token) throw new Error("Local compiler is unavailable.");
                const response = await win.fetch(new win.URL(route, config.url), {
                    headers: { "X-UniPlanner-Token": config.token },
                    signal: win.AbortSignal.timeout(30000)
                });
                const result = await response.json();
                if (!response.ok) throw new Error(result.error || "Could not load the local list.");
                catalog = result;
                render();
            } catch (error) {
                catalog = null;
                message.textContent = `List unavailable: ${error.message}`;
            } finally {
                loading = false;
            }
        });
        search.addEventListener("input", render);
    }

    async function compile(mode) {
        if (!latexEditor.isConnected || !opened) return;
        if (mode === "auto" && !autoCompile.checked) return;
        pending = null;
        if (!config?.url || !config?.token) {
            setStatus("Local compiler is unavailable.", "error");
            return;
        }

        const source = editor.value;
        const targetRevision = revision;
        if (!source.trim() || new win.TextEncoder().encode(source).length > MAX_SOURCE_BYTES) {
            setStatus("Source must be nonempty and at most 512 KiB.", "error");
            return;
        }

        running = true;
        setStatus("Compiling locally with Tectonic…");
        const setupNotice = win.setTimeout(() => {
            if (targetRevision !== revision) return;
            setStatus("Compiling locally · first-time setup can take a minute. You can keep editing.");
        }, 2500);
        diagnostics.hidden = true;
        exportPdf.disabled = true;

        try {
            const response = await win.fetch(config.url, {
                method: "POST",
                headers: { "Content-Type": "application/json", "X-UniPlanner-Token": config.token },
                body: JSON.stringify({ source }),
                signal: win.AbortSignal.timeout(210000)
            });

            if (response.status === 429) {
                if (targetRevision === revision && opened) {
                    if (mode === "auto" && !autoCompile.checked) {
                        setStatus("Manual compilation required");
                    } else if (pending === null) {
                        setStatus("Waiting for Tectonic…");
                        queueCompile(1000, mode);
                    }
                }
                return;
            }
            if (!response.ok) {
                const result = await response.json();
                throw new Error(result.error || "Compilation failed.");
            }
            const blob = await response.blob();
            if (targetRevision !== revision || !latexEditor.isConnected) return;
            if (blob.type !== "application/pdf" || !blob.size) throw new Error("Invalid PDF response.");

            showPdf(blob, targetRevision);
            pdfBlob = blob;
            compiledRevision = targetRevision;
            previewLabel.textContent = "PDF DOCUMENT";
            exportPdf.disabled = false;
            if (response.headers.get("X-UniPlanner-Warning") === "missing-glyphs") {
                setStatus("PDF created · some characters are missing from the selected font.", "warning");
            } else {
                setStatus("Compiled successfully", "success");
            }
        } catch (error) {
            if (targetRevision !== revision || !latexEditor.isConnected) return;
            log.textContent = error.name === "TimeoutError"
                ? "The local compiler did not respond in time. Select Compile to retry."
                : error.message;
            diagnostics.hidden = false;
            diagnostics.open = true;
            setStatus(currentFrame ? "Compilation failed · showing previous PDF" : "Compilation failed · see log", "error");
        } finally {
            win.clearTimeout(setupNotice);
            running = false;
            if (pending && opened && timer === null) {
                queueCompile(0, pending);
            }
        }
    }

    function download(blob, name) {
        const url = win.URL.createObjectURL(blob);
        const link = doc.createElement("a");
        link.href = url;
        link.download = name;
        doc.body.appendChild(link);
        link.click();
        link.remove();
        win.setTimeout(() => win.URL.revokeObjectURL(url), 1000);
    }

    function replaceDocument(source, name) {
        clearPreview();
        editor.value = source;
        filename.value = name;
        editor.scrollTop = editor.scrollLeft = 0;
        changed(0);
    }

    editor.addEventListener("input", () => changed());
    editor.addEventListener("scroll", syncScroll);
    editor.addEventListener("keydown", event => {
        if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
        if (event.key !== "Tab" && event.key !== "Enter") return;
        const start = editor.selectionStart;
        const end = editor.selectionEnd;
        const line = editor.value.slice(editor.value.lastIndexOf("\n", start - 1) + 1, start);
        const indent = line.match(/^\s*/)[0];
        if (event.key === "Tab" && event.shiftKey) return;
        event.preventDefault();
        editor.setRangeText(event.key === "Tab" ? "    " : "\n" + indent, start, end, "end");
        changed();
    });

    filename.addEventListener("input", persist);
    bindResourceList({
        route: "/packages",
        toggle: doc.getElementById("latex-editor-packages-toggle"),
        panel: doc.getElementById("latex-editor-packages-panel"),
        search: doc.getElementById("latex-editor-packages-search"),
        message: doc.getElementById("latex-editor-packages-status"),
        groups: [{ key: "files", list: doc.getElementById("latex-editor-packages-list") }],
        unit: "files",
        emptyMessage: "No matching files in this offline bundle."
    });
    bindResourceList({
        route: "/fonts",
        toggle: doc.getElementById("latex-editor-fonts-toggle"),
        panel: doc.getElementById("latex-editor-fonts-panel"),
        search: doc.getElementById("latex-editor-fonts-search"),
        message: doc.getElementById("latex-editor-fonts-status"),
        groups: [
            {
                key: "system", list: doc.getElementById("latex-editor-fonts-system-list"),
                unavailable: doc.getElementById("latex-editor-fonts-system-unavailable")
            },
            { key: "bundled", list: doc.getElementById("latex-editor-fonts-bundled-list") }
        ],
        unit: "font entries",
        emptyMessage: "No matching fonts."
    });
    doc.getElementById("latex-editor-compile").addEventListener("click", () => {
        queueCompile(0, "manual");
    });

    autoCompile.addEventListener("change", () => {
        persist();
        if (autoCompile.checked) {
            if (compiledRevision !== revision && pending !== "manual") {
                setStatus("Automatic compilation enabled");
                queueCompile(0);
            }
        } else {
            if (pending === "auto") cancelQueuedCompile();
            if (!running && pending !== "manual" && compiledRevision !== revision) {
                setStatus("Edited · manual compilation required");
            }
        }
    });

    doc.getElementById("latex-editor-new").addEventListener("click", () => {
        if (editor.value !== TEMPLATE && editor.value.trim() && !win.confirm("Replace the current draft? Export it first to keep a copy.")) return;
        replaceDocument(TEMPLATE, "main.tex");
    });

    importButton.addEventListener("click", () => importFile.click());
    importFile.addEventListener("change", async () => {
        const file = importFile.files[0];
        importFile.value = "";
        if (!file) return;
        if (!/\.tex$/i.test(file.name) || file.size > MAX_SOURCE_BYTES) {
            setStatus("Choose a .tex file no larger than 512 KiB.", "error");
            return;
        }
        if (editor.value !== TEMPLATE && editor.value.trim() && !win.confirm("Replace the current draft? Export it first to keep a copy.")) return;
        const targetRevision = revision;
        importButton.disabled = true;
        try {
            const source = new win.TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
            if (revision !== targetRevision) throw new Error("Draft changed during import; try again.");
            replaceDocument(source, file.name);
        } catch (error) {
            setStatus(`Import failed: ${error.message}`, "error");
        } finally {
            importButton.disabled = false;
        }
    });

    doc.getElementById("latex-editor-export-tex").addEventListener("click", () => {
        download(new win.Blob([editor.value], { type: "text/plain;charset=utf-8" }), safeFilename());
    });
    exportPdf.addEventListener("click", () => {
        if (pdfBlob && compiledRevision === revision) download(pdfBlob, safeFilename().replace(/\.tex$/i, ".pdf"));
    });

    editor.value = TEMPLATE;
    try {
        const draft = JSON.parse(win.localStorage.getItem(STORAGE_KEY) || "null");
        if (typeof draft?.source === "string") editor.value = draft.source;
        if (typeof draft?.filename === "string") filename.value = draft.filename;
        if (typeof draft?.autoCompile === "boolean") autoCompile.checked = draft.autoCompile;
    } catch (error) {
        // A corrupt saved draft must not prevent the workspace from opening.
    }
    renderEditor();
    persist();

    function updateVisibility() {
        if (!latexEditor.isConnected) {
            observer.disconnect();
            cancelQueuedCompile();
            clearPreview();
            return;
        }
        const isOpen = overlay.classList.contains("detail-overlay--open") && !overlay.classList.contains("detail-overlay--fading");
        if (isOpen === opened) return;
        opened = isOpen;
        if (opened && compiledRevision !== revision) {
            if (autoCompile.checked) queueCompile(0);
            else if (!running) setStatus("Manual compilation required");
        }
        if (!opened) cancelQueuedCompile();
    }
    const observer = new win.MutationObserver(updateVisibility);
    observer.observe(overlay, { attributes: true, attributeFilter: ["class"] });
    observer.observe(doc.body, { childList: true, subtree: true });
    updateVisibility();
})();
