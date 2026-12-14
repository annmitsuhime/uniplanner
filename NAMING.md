# DOM 命名规范 / DOM Naming Convention

本项目采用 **BEM（Block / Element / Modifier）** + 小写 kebab-case ID。适用于 `main.py` 内嵌 HTML、`assets/components/`、`assets/styles/` 和 `assets/scripts/`。已有功能的重构原则：只变更命名、选择器和必要的组件归属，不改变业务逻辑或视觉参数。

## 1. Class

| 类型 | 格式 | 示例 |
| --- | --- | --- |
| Block：独立组件 | `block-name` | `dashboard-card` |
| Element：组件内元素 | `block-name__element-name` | `dashboard-card__title` |
| Modifier：组件状态/变体 | `block-name--modifier` | `detail-overlay--open` |
| Element Modifier：元素变体 | `block-name__element--modifier` | `course-form__button--primary` |

- 全部使用小写英文，单词之间用 `-`，Block 与 Element 之间用 `__`，变体和状态用 `--`。
- 不使用 camelCase、全局 `active`、`title`、`header`、`module-content` 等模糊 class；不要用 `btn`、`col`、`wrap` 等缩写，优先使用完整且有意义的名称。
- 元素即使有多层嵌套，也只写一次 `__`。例如 `course-timetable__event-name`，不要写 `course-timetable__event__name`。
- Modifier 必须与对应的基础 class 同时存在，不能单独使用。状态由 JS 添加/移除 Modifier，CSS 负责表现。
- 一个 DOM 元素可以同时是外层 Block 的 Element 和另一个独立 Block 的根，例如 `dashboard-card__content course-preview`。
- 为有样式职责的自定义元素设置明确 class；允许无样式的纯结构标签以及在组件内使用原生 `option`、`svg` 等标签选择器。无样式的 Block 根不必定义空 CSS 规则。

## 2. ID 与 JavaScript

- ID 使用 `component-role` 或 `feature-component-role` 格式（小写 kebab-case），同一页面唯一。例如 `dashboard-course-schedule`、`course-form-start-time`、`course-schedule-overlay`。
- ID 用于唯一 DOM 节点定位、锚点、`label[for]` 等关联；CSS 样式通过 class 定义，不依赖自定义 ID。
- JavaScript 优先用 `getElementById` 获取唯一节点；重复生成的节点可以使用已命名的 BEM class 和 `data-*` 属性在组件范围内查找。
- 动态 `className`、`classList.add/remove`、`querySelector` 等必须与 HTML/CSS 同步。新增功能时使用 `data-*` 保存行为标记或领域数据，避免为纯行为创建没有表现职责的通用 class。
- JS 局部变量、函数使用 camelCase，常量保留原约定；业务数据 ID、localStorage key 不属于 DOM ID，不随 UI 重命名。

## 3. 组件职责

| Block | 负责内容 | 样式文件 |
| --- | --- | --- |
| `landing` | 首屏、标题、字幕、滚动指引 | `landing.css` |
| `dashboard` | 全屏面板布局 | `dashboard.css` |
| `dashboard-card` | 可复用功能卡片 | `dashboard.css` |
| `detail-overlay` | 全屏遮罩、展开容器、关闭按钮 | `dashboard.css` |
| `course-schedule` | 课程管理页面布局及区块标题 | `course_schedule.css` |
| `course-timetable` | 完整周课表、时间轴及课程事件 | `course_schedule.css` |
| `course-form` | 新增/编辑课程表单 | `course_schedule.css` |
| `course-list` | 已有课程列表及操作 | `course_schedule.css` |
| `course-preview` | Dashboard 中的小型课程表 | `course_schedule.css` |
| `latex-editor` | LaTeX 工作区布局、源码编辑器、工具栏与编译状态 | `latex_studio.css` |
| `latex-preview` | PDF 预览区域 | `latex_studio.css` |
| `latex-card-preview` | Dashboard 中的 LaTeX 草稿预览 | `latex_studio.css` |

`base.css` 只负责全局主题及 Streamlit 框架适配。Streamlit 的 `data-testid`、`.block-container`、`.anchor-link`、`#MainMenu` 等框架选择器不得自行重命名。动画使用组件前缀的 kebab-case，例如 `landing-scroll-cue-enter`；局部 CSS 变量同样加组件前缀，全局主题变量保留。

## 4. 新功能示例

```html
<div class="dashboard-card dashboard-card--interactive" id="dashboard-task-list">
    <div class="dashboard-card__header">
        <span class="dashboard-card__index">02</span>
        <h2 class="dashboard-card__title">Tasks</h2>
    </div>
    <div class="dashboard-card__content task-preview" id="dashboard-task-list-preview">
        <p class="task-preview__empty">No tasks yet.</p>
    </div>
</div>
```

```css
.task-preview__empty {
    color: var(--text-muted);
}
```

```javascript
const preview = document.getElementById("dashboard-task-list-preview");
```

不要再创造 `.module-02-title` 或 `.task-list-dashboard-card-header` 这类与具体位置绑定或重复定义的名称。共用的 Dashboard 样式继续使用 `dashboard-card`，新功能自己的内容才使用 `task-preview`。

## 5. 检查与使用

解压后将 `main.py` 和 `assets/` 按原目录覆盖（先备份）；`tools/` 和本文件是新增辅助文件。不要仅替换其中一个 HTML 或 CSS 文件。

```bash
python tools/check_dom_names.py
streamlit run src/uniplanner/main.py
```

检查脚本无第三方依赖，覆盖当前项目使用的字面量 HTML、BEM class、重复 ID、常见 JS DOM 选择器、CSS 选择器和 `label[for]`；不是完整的 JS/CSS parser，复杂动态拼接仍需人工或浏览器测试。

### 原命名迁移的验证记录

- Python 语法检查及 3 个 JS 文件的 Node.js 语法检查通过。
- 静态检查：82 个自定义 class、26 个唯一 ID、109 个去重后的选择器/label 引用，通过。
- Chromium 测试：使用从原版和新版提取的真实 HTML/CSS/JS，通过 srcdoc iframe 运行脚本、模拟 localStorage；1440×900 和 390×844 尺寸下，287 个元素的计算样式相同（不比较预期变化的动画名称、自定义属性）。滚动、滚动指引 pointer-events、课程初始化、增删改、重叠检测、键盘/按钮开启和关闭均通过。
- 未在完整 Streamlit 服务中运行：当前环境未安装 Streamlit，浏览器测试使用独立 DOM 环境，不能覆盖 Streamlit 本身的样式、iframe 限制和 rerun 生命周期。需要在实际项目中再运行确认。
- 原有 `renderDashboardPreview()` 只在初始化调用，课程增删改后预览不立即刷新；本次命名重构未改这一业务逻辑。localStorage key `uniplanner_courses` 和数据结构保持不变。
- 本次只覆盖提供的 9 个源文件；如另有未上传的模块依赖旧 ID/class，请按照下表迁移。

## 6. 原命名迁移对照

### Class

| 原名 | 新名 |
| --- | --- |
| `landing-section` | `landing` |
| `landing-title-wrap` | `landing__title-group` |
| `landing-title` | `landing__title` |
| `landing-subtitle-wrap` | `landing__subtitle` |
| `landing-typewriter` | `landing__typewriter` |
| `landing-scroll-cue-btn` | `landing__scroll-cue` |
| `triangle-outline` | `landing__scroll-cue-icon` |
| `dashboard-section` | `dashboard` |
| `dashboard-panel` | `dashboard__panel` |
| `preview-module` | `dashboard-card` |
| `module-header` | `dashboard-card__header` |
| `module-index` | `dashboard-card__index` |
| `module-title` | `dashboard-card__title` |
| `module-content` | `dashboard-card__content` |
| `detail-overlay` | `detail-overlay` |
| `detail-surface` | `detail-overlay__surface` |
| `detail-close` | `detail-overlay__close-button` |
| `active` | `detail-overlay--open` |
| `course-page` | `course-schedule` |
| `course-page-header` | `course-schedule__header` |
| `course-eyebrow` | `course-schedule__eyebrow` |
| `course-week-label` | `course-schedule__week-label` |
| `timetable-section` | `course-schedule__timetable-section` |
| `section-heading` | `course-schedule__section-heading` |
| `section-index` | `course-schedule__section-index` |
| `section-description` | `course-schedule__section-description` |
| `course-management` | `course-schedule__management-section` |
| `course-management-grid` | `course-schedule__management-grid` |
| `course-form-panel` | `course-schedule__form-panel` |
| `course-list-panel` | `course-schedule__list-panel` |
| `timetable-scroll` | `course-timetable` |
| `timetable-grid` | `course-timetable__grid` |
| `time-column` | `course-timetable__time-column` |
| `time-heading` | `course-timetable__time-heading` |
| `time-body` | `course-timetable__time-body` |
| `time-label` | `course-timetable__time-label` |
| `day-column` | `course-timetable__day-column` |
| `day-heading` | `course-timetable__day-heading` |
| `day-body` | `course-timetable__day-body` |
| `hour-lines` | `course-timetable__hour-lines` |
| `hour-line` | `course-timetable__hour-line` |
| `course-events` | `course-timetable__events` |
| `course-event` | `course-timetable__event` |
| `course-event-name` | `course-timetable__event-name` |
| `course-event-info` | `course-timetable__event-classroom` |
| `course-event-time` | `course-timetable__event-time` |
| `course-time-fields` | `course-form__time-fields` |
| `course-form-actions` | `course-form__actions` |
| `course-save-btn` | `course-form__button--primary` |
| `course-cancel-btn` | `course-form__button--secondary` |
| `course-form-message` | `course-form__message` |
| `course-list` | `course-list__items (原列表容器；新增 course-list 块根节点在外层 panel)` |
| `course-list-item` | `course-list__item` |
| `course-list-color` | `course-list__color` |
| `course-list-info` | `course-list__info` |
| `course-list-actions` | `course-list__actions` |
| `course-empty` | `course-list__empty` |
| `schedule-mini-grid` | `course-preview__grid` |
| `schedule-mini-col` | `course-preview__column` |
| `schedule-mini-day` | `course-preview__day` |
| `schedule-mini-track` | `course-preview__track` |
| `schedule-mini-block` | `course-preview__event` |
| `schedule-mini-empty` | `course-preview__empty` |

### ID

| 原名 | 新名 |
| --- | --- |
| `landing-section` | `landing` |
| `landing-scroll-cue-btn` | `landing-scroll-cue` |
| `content-start` | `dashboard-start` |
| `dashboard-section` | `dashboard` |
| `course-schedule` | `dashboard-course-schedule` |
| `module-02` | `dashboard-module-02` |
| `module-03` | `dashboard-module-03` |
| `module-04` | `dashboard-module-04` |
| `course-overlay` | `course-schedule-overlay` |
| `course-detail` | `course-schedule-surface` |
| `course-close` | `course-schedule-close` |
| `timetable-grid` | `course-timetable-grid` |
| `form-heading` | `course-form-heading` |
| `course-form` | `course-form` |
| `course-id` | `course-form-course-id` |
| `course-name` | `course-form-name` |
| `course-classroom` | `course-form-classroom` |
| `course-day` | `course-form-day` |
| `course-start` | `course-form-start-time` |
| `course-end` | `course-form-end-time` |
| `course-save` | `course-form-submit` |
| `course-cancel` | `course-form-cancel` |
| `course-form-message` | `course-form-message` |
| `course-list` | `course-list-items` |
| `course-empty` | `course-list-empty` |
| 无 | `dashboard-course-schedule-preview`（新增唯一 JS 定位点） |

### Animation

| 原名 | 新名 |
| --- | --- |
| `greetingReveal` | `landing-title-reveal` |
| `subtitleTyping` | `landing-subtitle-typing` |
| `subtitleCaret` | `landing-subtitle-caret` |
| `cueEnter` | `landing-scroll-cue-enter` |
| `cueFloat` | `landing-scroll-cue-float` |
| `cueEnable` | `landing-scroll-cue-enable` |
| `triangleTwirl` | `landing-scroll-cue-spin` |

另新增显式 class 用于原先通过标签选择器定位的表单、标题、列表按钮等，以及 `dashboard-card--interactive`、`detail-overlay__surface--scrollable`、`course-form__button` 等基础/变体类。


## 7. LaTeX Editor

工作区根节点使用 `.latex-editor` / `#latex-editor`，源码输入区为 `latex-editor__source`；第二张 Dashboard 卡片使用 `dashboard-latex-editor`，对应 `latex-editor-overlay`、`latex-editor-surface` 和 `latex-editor-close`。卡片草稿采用 `latex-card-preview`，文件名和源码通过 `latex-card-preview-filename` 和 `latex-card-preview-source` 更新。

输入控件使用 `latex-editor-input`，预览使用 `latex-preview`，编译状态使用 `latex-editor-status`。Tectonic 是固定的离线引擎。浏览器草稿继续使用 `uniplanner_latex_draft`。
