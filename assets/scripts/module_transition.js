(function () {
    const parentWin = window.parent;
    const parentDoc = parentWin.document;
    const controllerKey = Symbol.for("uniplanner.module-transition");

    // Streamlit reruns must not register duplicate listeners.
    parentDoc[controllerKey]?.dispose();

    const listeners = new parentWin.AbortController();
    const options = { signal: listeners.signal };
    let active = null;

    function setRect(surface, rect, radius) {
        surface.style.top = `${rect.top}px`;
        surface.style.left = `${rect.left}px`;
        surface.style.width = `${rect.width}px`;
        surface.style.height = `${rect.height}px`;
        surface.style.borderRadius = radius;
    }

    function resetSurface(surface) {
        for (const property of ["top", "left", "width", "height", "borderRadius", "transition"]) {
            surface.style[property] = "";
        }
    }

    function finishClose(state) {
        if (active !== state) return;

        state.surface.removeEventListener("transitionend", state.onEnd);
        parentWin.clearTimeout(state.timer);
        parentWin.clearTimeout(state.fadeTimer);
        state.surface.inert = state.wasInert ?? false;
        // Hide only after the reverse animation finishes.
        state.overlay.classList.remove("detail-overlay--closing");
        state.overlay.classList.remove("detail-overlay--open");
        state.overlay.classList.remove("detail-overlay--fading");
        resetSurface(state.surface);
        active = null;
    }

    function openPage(card) {
        if (active || !card.id.startsWith("dashboard-")) return;

        // dashboard-course-schedule -> course-schedule-overlay
        // New modules use exactly the same ID convention.
        const name = card.id.slice("dashboard-".length);
        const overlay = parentDoc.getElementById(`${name}-overlay`);
        const surface = overlay?.querySelector(".detail-overlay__surface");
        if (!overlay || !surface) return;

        const rect = card.getBoundingClientRect();
        const radius = parentWin.getComputedStyle(card).borderRadius;
        active = { card, overlay, surface, rect, radius, closing: false, wasInert: surface.inert };

        surface.style.transition = "none";
        setRect(surface, rect, radius);
        overlay.classList.add("detail-overlay--open");
        // Commit the starting geometry before enabling CSS transitions.
        void surface.offsetWidth;
        surface.style.transition = "";
        surface.style.top = "0px";
        surface.style.left = "0px";
        surface.style.width = "100vw";
        surface.style.height = "100dvh";
        surface.style.borderRadius = "0px";
    }

    function closePage() {
        if (!active || active.closing) return;

        const state = active;
        const { card, overlay, surface } = state;
        state.closing = true;
        surface.inert = true;
        overlay.classList.add("detail-overlay--fading");

        // Fade all detail content before changing the surface geometry.
        const fadeDuration = parentWin.getComputedStyle(overlay)
            .getPropertyValue("--detail-content-fade-duration").trim();
        const fadeMs = parseFloat(fadeDuration) * (fadeDuration.endsWith("ms") ? 1 : 1000);
        if (fadeMs > 0) {
            state.fadeTimer = parentWin.setTimeout(() => shrinkPage(state), fadeMs);
        } else {
            shrinkPage(state);
        }
    }

    function shrinkPage(state) {
        if (active !== state) return;
        const { card, overlay, surface } = state;

        // Use the card's current position in case the viewport changed.
        const rect = card.isConnected ? card.getBoundingClientRect() : state.rect;
        const radius = card.isConnected
            ? parentWin.getComputedStyle(card).borderRadius : state.radius;

        state.onEnd = (event) => {
            if (event.target !== surface) return;
            if (!["top", "left", "width", "height", "border-top-left-radius",
                "border-top-right-radius", "border-bottom-left-radius",
                "border-bottom-right-radius"].includes(event.propertyName)) return;
            finishClose(state);
        };
        surface.addEventListener("transitionend", state.onEnd);

        // Keep the overlay visible while the backdrop fades and the surface shrinks.
        overlay.classList.add("detail-overlay--closing");
        overlay.classList.remove("detail-overlay--open");
        setRect(surface, rect, radius);

        // Fallback when no geometry transition fires (e.g. unchanged geometry).
        const style = parentWin.getComputedStyle(surface);
        const toMs = (value) => parseFloat(value) * (value.trim().endsWith("ms") ? 1 : 1000);
        const durations = style.transitionDuration.split(",").map(toMs);
        const delays = style.transitionDelay.split(",").map(toMs);
        const duration = Math.max(0, ...durations.map((d, i) => d + delays[i % delays.length]));
        state.timer = parentWin.setTimeout(() => finishClose(state), duration + 80);
    }

    // Event delegation also supports cards rendered later by Streamlit.
    parentDoc.addEventListener("click", (event) => {
        const closeButton = event.target.closest?.(".detail-overlay__close-button");
        if (closeButton && active?.overlay.contains(closeButton)) {
            closePage();
            return;
        }
        const card = event.target.closest?.(".dashboard-card--interactive");
        if (card) openPage(card);
    }, options);

    parentDoc.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && active) {
            event.preventDefault();
            closePage();
            return;
        }
        const card = event.target.closest?.(".dashboard-card--interactive");
        if (!active && card && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            openPage(card);
        }
    }, options);

    parentDoc[controllerKey] = {
        dispose() {
            listeners.abort();
            if (active) finishClose(active);
        }
    };
})();
