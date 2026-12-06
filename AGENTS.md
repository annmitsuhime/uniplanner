# Project DOM conventions

Read and follow `NAMING.md` before editing or adding any HTML, CSS, or DOM-related JavaScript. Keep BEM classes and kebab-case IDs consistent across Python inline markup, HTML, CSS and JavaScript. Use CSS classes for styling and unique IDs for DOM hooks. Never rename Streamlit-owned selectors or business storage keys as part of UI naming changes. Run `python tools/check_dom_names.py` after DOM edits. Preserve unrelated behavior and visuals.
