// assets/scroll_cue.js
(function () {
    const parentWin = window.parent;
    const parentDoc = parentWin.document;

    if ("scrollRestoration" in parentWin.history) {
        parentWin.history.scrollRestoration = "manual";
    }

    const scrollToTopNow = () => {
        parentWin.scrollTo({ top: 0, left: 0, behavior: "instant" });
        const mainEl = parentDoc.querySelector('[data-testid="stAppViewContainer"]');
        if (mainEl) {
            mainEl.scrollTop = 0;
        }
    };

    scrollToTopNow();
    parentWin.addEventListener("load", scrollToTopNow, { once: true });

    const bindScrollCue = () => {
        const btn = parentDoc.getElementById("landing-scroll-cue-btn");
        const target = parentDoc.getElementById("dashboard-section");
        if (btn && target && !btn.dataset.bound) {
            btn.dataset.bound = "true";
            btn.addEventListener("click", () => {
                target.scrollIntoView({ behavior: "smooth", block: "start" });
            });
        }
    };

    bindScrollCue();
})();