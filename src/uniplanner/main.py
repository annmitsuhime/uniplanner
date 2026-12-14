import json
from pathlib import Path
from textwrap import dedent

import streamlit as st
import streamlit.components.v1 as components

from latex_compiler import start_compiler


st.set_page_config(
    page_title="Greetings",
    layout="wide",
    initial_sidebar_state="collapsed",
)

PATH_ROOT = Path(__file__).resolve().parents[2]

SCRIPTS_DIR = PATH_ROOT / "assets" / "scripts"
STYLES_DIR = PATH_ROOT / "assets" / "styles"
COMPONENTS_DIR = PATH_ROOT / "assets" / "components"

def load_scripts(filename: str) -> str:
    return (SCRIPTS_DIR / filename).read_text(encoding="utf-8")

def load_styles(filename: str) -> str:
    return (STYLES_DIR / filename).read_text(encoding="utf-8")

def load_components(filename: str) -> str:
    return (COMPONENTS_DIR / filename).read_text(encoding="utf-8")

# 按功能顺序注入样式
combined_css = "\n\n".join([
    load_styles("base.css"),
    load_styles("landing.css"),
    load_styles("weather_widget.css"),
    load_styles("dashboard.css"),
    load_styles("course_schedule.css"),
    load_styles("latex_studio.css"),
])

st.markdown(f"<style>{combined_css}</style>", unsafe_allow_html=True)

# 1. 首屏：纯黑背景 + Greetings + 中空正三角形滚动指引
landing_html = dedent(
    """
    <section class="landing" id="landing" aria-label="Landing">
        <div class="landing__version update-checker"
            id="update-checker"
            data-version="1.1.1">

            <span class="update-checker__version">
                UniPlanner v1.1.1
            </span>

            <a class="update-checker__link"
            id="update-checker-link"
            target="_blank"
            rel="noopener noreferrer"
            hidden>
            </a>
    </div>

        <div class="landing__weather weather-widget"
             id="landing-weather-widget"
             aria-label="Local weather">

            <svg class="weather-widget__icon"
                 id="weather-widget-icon"
                 viewBox="0 0 96 96"
                 aria-hidden="true"
                 focusable="false">
                <circle cx="48" cy="48" r="24"
                        stroke-dasharray="3 7"/>
            </svg>

            <div class="weather-widget__details"
                 role="status" aria-live="polite">

                <span class="weather-widget__temperature"
                      id="weather-widget-temperature">
                    --°
                </span>

                <span class="weather-widget__condition"
                      id="weather-widget-condition">
                    Locating...
                </span>

                <button class="weather-widget__retry"
                        id="weather-widget-retry"
                        type="button" hidden>
                    Try again
                </button>

                <span class="weather-widget__source"
                      id="weather-widget-source" hidden>
                    Data:
                    <a href="https://open-meteo.com/">Open-Meteo</a>
                    · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
                </span>
            </div>
        </div>
        <div class="landing__title-group">
            <h1 class="landing__title">WELCOME BACK</h1>
            <div class="landing__subtitle">
                <span class="landing__typewriter">Every Minute Counts.</span>
            </div>
        </div>
        <button
            id="landing-scroll-cue"
            class="landing__scroll-cue"
            type="button"
            aria-label="向下翻页"
        >
            <svg class="landing__scroll-cue-icon" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
                <path fill-rule="evenodd" d="M32 2 L57.981 47 L6.019 47 Z M32 16 L45.856 40 L18.144 40 Z"/>
            </svg>
        </button>
    </section>
    <div id="dashboard-start"></div>
    """
).strip()

landing_html = "\n".join(
    line for line in landing_html.splitlines()
    if line.strip()
)

st.markdown(landing_html, unsafe_allow_html=True)

# Landing Weather Widget
weather_js = load_scripts("weather_widget.js")

components.html(
    f"""
    <script>
    {weather_js}
    </script>
    """,
    height=0,
)

# 2. 翻页后的Dashboard区域
st.markdown(
    """
    <section class="dashboard" id="dashboard">
        <div class="dashboard__panel">
            <div
                class="dashboard-card dashboard-card--interactive"
                id="dashboard-course-schedule"
                role="button"
                tabindex="0"
                aria-label="Open Course Schedule"
            >
                <div class="dashboard-card__header">
                    <span class="dashboard-card__index">01</span>
                    <h2 class="dashboard-card__title">Course Schedule</h2>
                </div>
                <div class="dashboard-card__content course-preview" id="dashboard-course-schedule-preview"></div>
            </div>
            <div
                class="dashboard-card dashboard-card--interactive"
                id="dashboard-latex-editor"
                role="button"
                tabindex="0"
                aria-label="Open LaTeX Editor"
            >
                <div class="dashboard-card__header">
                    <span class="dashboard-card__index">02</span>
                    <h2 class="dashboard-card__title">LaTeX Editor</h2>
                </div>
                <div class="dashboard-card__content latex-card-preview">
                    <span class="latex-card-preview__filename" id="latex-card-preview-filename">main.tex</span>
                    <div class="latex-card-preview__source" id="latex-card-preview-source"></div>
                </div>
            </div>
            <div class="dashboard-card" id="dashboard-module-03">
                <div class="dashboard-card__header">
                    <span class="dashboard-card__index">03</span>
                </div>
                <div class="dashboard-card__content"></div>
            </div>
            <div class="dashboard-card" id="dashboard-module-04">
                <div class="dashboard-card__header">
                    <span class="dashboard-card__index">04</span>
                </div>
                <div class="dashboard-card__content"></div>
            </div>
        </div>
    </section>
    """,
    unsafe_allow_html=True,
)

# 绑定点击三角形平滑滚动父页面的脚本（零高度占位）

# 3. Course Schedule Page
# 必须先渲染 HTML，再加载对应的 JS
course_schedule_html = load_components("course_schedule.html")

st.html(course_schedule_html)

# LaTeX Editor
st.html(load_components("latex_studio.html"))

# 4. Scroll Cue
scroll_js = load_scripts("scroll_cue.js")

components.html(
    f"""
    <script>
    {scroll_js}
    </script>
    """,
    height=0,
)


# 5. Module Transition
module_js = load_scripts("module_transition.js")

components.html(
    f"""
    <script>
    {module_js}
    </script>
    """,
    height=0,
)

# Course Schedule functionality
schedule_js = load_scripts("course_schedule.js")

components.html(
    f"""
    <script>
    {schedule_js}
    </script>
    """,
    height=0,
)

# Project Update Check
update_js = load_scripts("update_checker.js")

components.html(
    f"""
    <script>
    {update_js}
    </script>
    """,
    height=0,
)

# LaTeX Editor functionality
@st.cache_resource
def get_latex_compiler():
    return start_compiler()


try:
    compiler_url, compiler_token = get_latex_compiler()
    compiler_config = {"url": compiler_url, "token": compiler_token}
except OSError:
    compiler_config = {}

latex_js = load_scripts("latex_studio.js")

components.html(
    f"""
    <script>
    window.latexCompilerConfig = {json.dumps(compiler_config)};
    {latex_js}
    </script>
    """,
    height=0,
)
