
(function () {

    const parentDoc = window.parent.document;

    function initialize() {

        const module = parentDoc.getElementById("dashboard-course-schedule");
        const overlay = parentDoc.getElementById("course-schedule-overlay");
        const surface = parentDoc.getElementById("course-schedule-surface");
        const closeBtn = parentDoc.getElementById("course-schedule-close");

        if (!module || !overlay || !surface || !closeBtn) {
            return false;
        }

        if (module.dataset.transitionBound === "true") {
            return true;
        }

        module.dataset.transitionBound = "true";

        let originalRect = null;
        let isOpen = false;

        // Open
        function openPage() {

            if (isOpen) return;

            isOpen = true;

            originalRect = module.getBoundingClientRect();

            surface.style.transition = "none";

            surface.style.top = originalRect.top + "px";
            surface.style.left = originalRect.left + "px";
            surface.style.width = originalRect.width + "px";
            surface.style.height = originalRect.height + "px";
            surface.style.borderRadius = "22px";

            overlay.classList.add("detail-overlay--open");

            surface.offsetHeight;

            requestAnimationFrame(() => {

                surface.style.transition = "";

                surface.style.top = "0px";
                surface.style.left = "0px";
                surface.style.width = "100vw";
                surface.style.height = "100dvh";
                surface.style.borderRadius = "0px";

            });
        }

        // Close
        function closePage() {

            if (!isOpen || !originalRect) return;

            isOpen = false;

            surface.style.top = originalRect.top + "px";
            surface.style.left = originalRect.left + "px";
            surface.style.width = originalRect.width + "px";
            surface.style.height = originalRect.height + "px";
            surface.style.borderRadius = "22px";

            overlay.classList.remove("detail-overlay--open");

            setTimeout(() => {

                if (isOpen) return;

                surface.style.top = "";
                surface.style.left = "";
                surface.style.width = "";
                surface.style.height = "";
                surface.style.borderRadius = "";

            }, 900);
        }

        // Click
        module.addEventListener("click", openPage);

        // Keyboard
        module.addEventListener("keydown", (event) => {

            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openPage();
            }

        });

        closeBtn.addEventListener("click", closePage);

        parentDoc.addEventListener("keydown", (event) => {

            if (event.key === "Escape" && isOpen) {
                closePage();
            }

        });

        console.log("Module Transition Initialized");

        return true;
    }

    // Retry initialization
    let attempts = 0;

    const timer = setInterval(() => {

        attempts++;

        if (initialize() || attempts >= 50) {

            clearInterval(timer);

            if (attempts >= 50) {
                console.error("Module Transition Initialization Failed");
            }
        }

    }, 100);

})();