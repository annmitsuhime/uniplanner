(function () {

    const doc = window.parent.document;
    const win = window.parent;

    const grid = doc.getElementById("timetable-grid");
    const form = doc.getElementById("course-form");

    if (!grid || !form || grid.dataset.initialized === "true") {
        return;
    }

    grid.dataset.initialized = "true";

    const DAYS = [
        "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"
    ];

    const COLORS = [
        "#526C9D",
        "#477C70",
        "#9271A4",
        "#A47C51",
        "#477F96",
        "#9B626B",
        "#657D55",
        "#7770A5"
    ];

    const STORAGE_KEY = "uniplanner_courses";

    const startSelect = doc.getElementById("course-start");
    const endSelect = doc.getElementById("course-end");

    const courseList = doc.getElementById("course-list");
    const emptyMessage = doc.getElementById("course-empty");

    const formHeading = doc.getElementById("form-heading");
    const saveButton = doc.getElementById("course-save");
    const cancelButton = doc.getElementById("course-cancel");
    const message = doc.getElementById("course-form-message");

    let courses = [];

    try {
        courses = JSON.parse(
            win.localStorage.getItem(STORAGE_KEY) || "[]"
        );

        if (!Array.isArray(courses)) courses = [];

    } catch (error) {
        courses = [];
    }

    // ---------------------------------
    // Time helpers
    // ---------------------------------

    function timeToMinutes(time) {
        const [hour, minute] = time.split(":").map(Number);
        return hour * 60 + minute;
    }

    function minutesToTime(minutes) {
        const hour = Math.floor(minutes / 60);
        const minute = minutes % 60;

        return String(hour).padStart(2, "0") + ":" +
               String(minute).padStart(2, "0");
    }

    function populateTimeOptions() {

        for (let minutes = 360; minutes <= 1260; minutes += 30) {

            const value = minutesToTime(minutes);

            const startOption = doc.createElement("option");
            startOption.value = value;
            startOption.textContent = value;

            startSelect.appendChild(startOption);
        }

        startSelect.value = "08:00";

        updateEndOptions("09:00");
    }

    function updateEndOptions(selectedValue) {

        const previous = selectedValue || endSelect.value;

        endSelect.replaceChildren();

        const start = timeToMinutes(startSelect.value);

        for (
            let minutes = start + 30;
            minutes <= 1260;
            minutes += 30
        ) {

            const value = minutesToTime(minutes);

            const option = doc.createElement("option");
            option.value = value;
            option.textContent = value;

            endSelect.appendChild(option);
        }

        if (
            previous &&
            Array.from(endSelect.options).some(
                option => option.value === previous
            )
        ) {
            endSelect.value = previous;
        } else if (endSelect.options.length) {
            endSelect.selectedIndex = 0;
        }
    }

    startSelect.addEventListener("change", () => {
        updateEndOptions();
    });

    // ---------------------------------
    // Build timetable
    // ---------------------------------

    function buildTimetable() {

        grid.replaceChildren();

        const timeColumn = doc.createElement("div");
        timeColumn.className = "time-column";

        const timeHeading = doc.createElement("div");
        timeHeading.className = "time-heading";
        timeHeading.textContent = "TIME";

        const timeBody = doc.createElement("div");
        timeBody.className = "time-body";

        for (let hour = 6; hour <= 21; hour++) {

            const label = doc.createElement("div");
            label.className = "time-label";
            label.textContent =
                String(hour).padStart(2, "0") + ":00";

            label.style.top = ((hour - 6) * 64) + "px";

            if (hour === 21) {
                label.style.transform = "translateY(-100%)";
            }

            timeBody.appendChild(label);
        }

        timeColumn.append(timeHeading, timeBody);
        grid.appendChild(timeColumn);

        DAYS.forEach((day, index) => {

            const column = doc.createElement("div");
            column.className = "day-column";

            const heading = doc.createElement("div");
            heading.className = "day-heading";
            heading.textContent = day;

            const body = doc.createElement("div");
            body.className = "day-body";
            body.dataset.day = String(index + 1);

            const lines = doc.createElement("div");
            lines.className = "hour-lines";

            for (let hour = 0; hour < 15; hour++) {

                const line = doc.createElement("div");
                line.className = "hour-line";

                lines.appendChild(line);
            }

            const events = doc.createElement("div");
            events.className = "course-events";

            body.append(lines, events);
            column.append(heading, body);

            grid.appendChild(column);
        });
    }

    // ---------------------------------
    // Save data
    // ---------------------------------

    function persist() {
        win.localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(courses)
        );
    }

    // ---------------------------------
    // Render courses
    // ---------------------------------

    function render() {

        // Clear previous events
        grid.querySelectorAll(".course-events").forEach(
            container => container.replaceChildren()
        );

        // Sort by start time
        const sorted = [...courses].sort((a, b) => {
            return a.day - b.day ||
                timeToMinutes(a.start) - timeToMinutes(b.start);
        });

        sorted.forEach(course => {

            const body = grid.querySelector(
                `.day-body[data-day="${course.day}"]`
            );

            if (!body) return;

            const event = doc.createElement("button");
            event.type = "button";
            event.className = "course-event";

            const start = timeToMinutes(course.start);
            const end = timeToMinutes(course.end);

            const top = ((start - 360) / 60) * 64;
            const height = ((end - start) / 60) * 64;

            event.style.top = top + "px";
            event.style.height = height + "px";
            event.style.background = course.color;

            const name = doc.createElement("span");
            name.className = "course-event-name";
            name.textContent = course.name;

            const classroom = doc.createElement("span");
            classroom.className = "course-event-info";
            classroom.textContent = course.classroom;

            const time = doc.createElement("span");
            time.className = "course-event-time";
            time.textContent = course.start + " – " + course.end;

            event.append(name, classroom, time);

            event.addEventListener("click", () => {
                editCourse(course.id);
            });

            body.querySelector(".course-events").appendChild(event);
        });

        renderCourseList();
    }

    // ---------------------------------
    // Course list
    // ---------------------------------

    function renderCourseList() {

        courseList.replaceChildren();

        emptyMessage.hidden = courses.length > 0;

        const sorted = [...courses].sort((a, b) => {
            return a.day - b.day ||
                timeToMinutes(a.start) - timeToMinutes(b.start);
        });

        sorted.forEach(course => {

            const item = doc.createElement("div");
            item.className = "course-list-item";

            const color = doc.createElement("div");
            color.className = "course-list-color";
            color.style.background = course.color;

            const info = doc.createElement("div");
            info.className = "course-list-info";

            const name = doc.createElement("strong");
            name.textContent = course.name;

            const details = doc.createElement("span");
            details.textContent =
                DAYS[course.day - 1] + " · " +
                course.start + " – " + course.end +
                " · " + course.classroom;

            info.append(name, details);

            const actions = doc.createElement("div");
            actions.className = "course-list-actions";

            const editButton = doc.createElement("button");
            editButton.type = "button";
            editButton.textContent = "Edit";

            editButton.addEventListener("click", () => {
                editCourse(course.id);
            });

            const deleteButton = doc.createElement("button");
            deleteButton.type = "button";
            deleteButton.textContent = "Delete";

            deleteButton.addEventListener("click", () => {
                deleteCourse(course.id);
            });

            actions.append(editButton, deleteButton);

            item.append(color, info, actions);
            courseList.appendChild(item);
        });
    }

    function renderDashboardPreview() {
        const container = doc.querySelector(
            "#course-schedule .module-content"
        );
        if (!container) return;

        container.replaceChildren();

        if (!courses.length) {
            const empty = doc.createElement("div");
            empty.className = "schedule-mini-empty";
            empty.textContent = "No courses scheduled yet";
            container.appendChild(empty);
            return;
        }

        const miniGrid = doc.createElement("div");
        miniGrid.className = "schedule-mini-grid";

        const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri"];
        const DAY_START = 360; // 06:00
        const DAY_SPAN = 900;  // 06:00 到 21:00 共 900 分钟

        DAY_SHORT.forEach((label, idx) => {
            const dayNum = idx + 1;

            const col = doc.createElement("div");
            col.className = "schedule-mini-col";

            const header = doc.createElement("div");
            header.className = "schedule-mini-day";
            header.textContent = label;

            const track = doc.createElement("div");
            track.className = "schedule-mini-track";

            const dayCourses = courses.filter(c => c.day === dayNum);

            dayCourses.forEach(course => {
                const start = Math.max(DAY_START, timeToMinutes(course.start));
                const end = Math.min(DAY_START + DAY_SPAN, timeToMinutes(course.end));
                if (end <= start) return;

                const topPct = ((start - DAY_START) / DAY_SPAN) * 100;
                const heightPct = Math.max(((end - start) / DAY_SPAN) * 100, 6);

                const block = doc.createElement("div");
                block.className = "schedule-mini-block";
                block.style.top = `${topPct}%`;
                block.style.height = `${heightPct}%`;
                block.style.background = course.color;
                block.title = `${course.name} (${course.start}–${course.end})`;

                track.appendChild(block);
            });

            col.append(header, track);
            miniGrid.appendChild(col);
        });

        container.appendChild(miniGrid);
    }

    function getCourseColor(day, start, end, excludeId) {
        const startTime = timeToMinutes(start);
        const endTime = timeToMinutes(end);

        const neighborColors = courses
            .filter(course => {
                if (course.id === excludeId) return false;
                if (course.day !== day) return false;

                return (
                    timeToMinutes(course.end) === startTime ||
                    timeToMinutes(course.start) === endTime
                );
            })
            .map(course => course.color);

        return COLORS.find(
            color => !neighborColors.includes(color)
        ) || COLORS[courses.length % COLORS.length];
    }

    // ---------------------------------
    // Check overlapping courses
    // ---------------------------------

    function hasConflict(newCourse) {

        const newStart = timeToMinutes(newCourse.start);
        const newEnd = timeToMinutes(newCourse.end);

        return courses.some(course => {

            if (course.id === newCourse.id) return false;
            if (course.day !== newCourse.day) return false;

            const oldStart = timeToMinutes(course.start);
            const oldEnd = timeToMinutes(course.end);

            return newStart < oldEnd && newEnd > oldStart;
        });
    }

    // ---------------------------------
    // Reset form
    // ---------------------------------

    function resetForm() {

        form.reset();

        doc.getElementById("course-id").value = "";

        startSelect.value = "08:00";
        updateEndOptions("09:00");

        formHeading.textContent = "Add New Course";
        saveButton.textContent = "Add Course";

        cancelButton.hidden = true;
        message.textContent = "";
    }

    cancelButton.addEventListener("click", resetForm);

    // ---------------------------------
    // Add / Edit
    // ---------------------------------

    form.addEventListener("submit", event => {

        event.preventDefault();

        const idInput = doc.getElementById("course-id");
        const editingId = idInput.value;

        const existing = courses.find(
            course => course.id === editingId
        );

        const course = {

            id: editingId || (
                win.crypto && win.crypto.randomUUID
                    ? win.crypto.randomUUID()
                    : String(Date.now()) + Math.random()
            ),

            name: doc.getElementById("course-name").value.trim(),

            classroom: doc.getElementById(
                "course-classroom"
            ).value.trim(),

            day: Number(
                doc.getElementById("course-day").value
            ),

            start: startSelect.value,
            end: endSelect.value,

            color: getCourseColor(
                Number(doc.getElementById("course-day").value),
                startSelect.value,
                endSelect.value,
                editingId
            )
        };

        if (
            !course.name ||
            !course.classroom ||
            course.end <= course.start
        ) {
            message.textContent = "Please check your course information.";
            return;
        }

        if (hasConflict(course)) {
            message.textContent =
                "This time overlaps with another course.";
            return;
        }

        if (editingId) {

            courses = courses.map(item =>
                item.id === editingId ? course : item
            );

        } else {

            courses.push(course);
        }

        persist();
        render();
        resetForm();

    });

    // ---------------------------------
    // Edit course
    // ---------------------------------

    function editCourse(id) {

        const course = courses.find(item => item.id === id);

        if (!course) return;

        doc.getElementById("course-id").value = course.id;
        doc.getElementById("course-name").value = course.name;

        doc.getElementById("course-classroom").value =
            course.classroom;

        doc.getElementById("course-day").value = course.day;

        startSelect.value = course.start;
        updateEndOptions(course.end);

        formHeading.textContent = "Edit Course";
        saveButton.textContent = "Save Changes";

        cancelButton.hidden = false;

        message.textContent = "";

        form.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    }

    // ---------------------------------
    // Delete course
    // ---------------------------------

    function deleteCourse(id) {

        if (!win.confirm("Delete this course?")) return;

        courses = courses.filter(course => course.id !== id);

        persist();
        render();
        resetForm();
    }

    // ---------------------------------
    // Initialize
    // ---------------------------------

    populateTimeOptions();
    buildTimetable();
    render();
    renderDashboardPreview();
})();