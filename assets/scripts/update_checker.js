(function () {
    const doc = window.parent.document;

    const container = doc.getElementById("update-checker");
    const link = doc.getElementById("update-checker-link");

    if (!container || !link) return;

    if (container.dataset.initialized === "true") return;
    container.dataset.initialized = "true";

    const CURRENT_VERSION = container.dataset.version;
    const REPOSITORY = "annmitsuhime/uniplanner";

    function isNewer(latest, current) {
        const pattern = /^v?\d+\.\d+\.\d+$/;

        if (!pattern.test(latest) || !pattern.test(current)) {
            return false;
        }

        const a = latest.replace(/^v/, "").split(".").map(Number);
        const b = current.replace(/^v/, "").split(".").map(Number);

        for (let i = 0; i < 3; i++) {
            if (a[i] !== b[i]) return a[i] > b[i];
        }

        return false;
    }

    async function checkUpdate() {
        try {
            const response = await fetch(
                `https://api.github.com/repos/${REPOSITORY}/releases/latest`,
                {
                    signal: AbortSignal.timeout(5000)
                }
            );

            if (!response.ok) return;

            const release = await response.json();

            if (!isNewer(release.tag_name, CURRENT_VERSION)) {
                return;
            }

            link.href =
                `https://github.com/${REPOSITORY}/releases/latest`;

            link.textContent = `${release.tag_name} available`;

            link.hidden = false;

        } catch (error) {
            console.warn("Update check unavailable:", error);
        }
    }

    checkUpdate();
})();