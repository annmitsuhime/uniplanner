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
])

st.markdown(f"<style>{combined_css}</style>", unsafe_allow_html=True)

# 1. 首屏：纯黑背景 + Greetings + 向下三角形指引
st.markdown(
    """
    <section class="landing-stage" aria-label="Landing">
        <div class="greeting-wrap">
            <h1 class="greeting-text">WELCOME BACK</h1>
        </div>
        <button
            id="scrollDownCue"
            class="scroll-cue-btn"
            type="button"
            aria-label="向下翻页"
            title="向下翻页"
        >
            <span class="triangle-down"></span>
        </button>
    </section>
    <div id="content-start"></div>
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

# 2. 翻页后的正文区域（按需替换为你的实际内容）
st.markdown('<section class="next-section">', unsafe_allow_html=True)
st.write("这里是向下翻页后的内容区。")
st.markdown("</section>", unsafe_allow_html=True)