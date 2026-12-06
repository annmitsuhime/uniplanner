from pathlib import Path
import streamlit as st
import streamlit.components.v1 as components

st.set_page_config(
    page_title="Greetings",
    layout="wide",
    initial_sidebar_state="collapsed",
)

SCRIPTS_DIR = Path(__file__).parent / "assets" / "scripts"
STYLES_DIR = Path(__file__).parent / "assets" / "styles"

def load_scripts(filename: str) -> str:
    return (SCRIPTS_DIR / filename).read_text(encoding="utf-8")

def load_styles(filename: str) -> str:
    return (STYLES_DIR / filename).read_text(encoding="utf-8")

# 按功能顺序注入样式
combined_css = "\n\n".join([
    load_styles("base.css"),
    load_styles("landing.css"),
    load_styles("dashboard.css"),
])

st.markdown(f"<style>{combined_css}</style>", unsafe_allow_html=True)

# 1. 首屏：纯黑背景 + Greetings + 中空正三角形滚动指引
st.markdown(
    """
    <section class="landing-section" aria-label="Landing">
        <div class="greeting-wrap">
            <h1 class="greeting-text">WELCOME BACK</h1>
            <div class="greeting-subtitle">
                <span class="typewriter">Every Minute Counts.</span>
            </div>
        </div>
        <button
            id="scrollDownCue"
            class="scroll-cue-btn"
            type="button"
            aria-label="向下翻页"
        >
            <svg class="triangle-outline" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
                <path fill-rule="evenodd" d="M32 2 L57.981 47 L6.019 47 Z M32 16 L45.856 40 L18.144 40 Z"/>
            </svg>
        </button>
    </section>
    <div id="content-start"></div>
    """,
    unsafe_allow_html=True,
)

# 2. 翻页后的Dashboard区域
st.markdown(
    """
    <section class="dashboard-section", id="dashboard-id">
        <div class="dashboard-panel">
            <div class="preview-module" id="course-schedule">
                <div class="module-header">
                    <span class="module-index">01</span>
                    <h2 class="module-title">Course Schedule</h2>
                </div>
                <div class="module-content"></div>
            </div>
            <div class="preview-module" id="module-02">
                <div class="module-header">
                    <span class="module-index">02</span>
                </div>
                <div class="module-content"></div>
            </div>
            <div class="preview-module" id="module-03">
                <div class="module-header">
                    <span class="module-index">03</span>
                </div>
                <div class="module-content"></div>
            </div>
            <div class="preview-module" id="module-04">
                <div class="module-header">
                    <span class="module-index">04</span>
                </div>
                <div class="module-content"></div>
            </div>
        </div>
    </section>
    """,
    unsafe_allow_html=True,
)

# 绑定点击三角形平滑滚动父页面的脚本（零高度占位）
scroll_js = load_scripts("scroll_cue.js")

components.html(
    """
    <script>
    __SCROLL_CUE_JS__
    </script>
    """.replace("__SCROLL_CUE_JS__", scroll_js),
    height=0,
)