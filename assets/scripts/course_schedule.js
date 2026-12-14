(function () {

    const doc = window.parent.document;
    const win = window.parent;

    const grid = doc.getElementById("course-timetable-grid");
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

    const MAX_SIMULTANEOUS_COURSES = 3;
    const STORAGE_KEY = "uniplanner_courses";

    const startSelect = doc.getElementById("course-form-start-time");
    const endSelect = doc.getElementById("course-form-end-time");

    const courseList = doc.getElementById("course-list-items");
    const emptyMessage = doc.getElementById("course-list-empty");

    const formHeading = doc.getElementById("course-form-heading");
    const saveButton = doc.getElementById("course-form-submit");
    const cancelButton = doc.getElementById("course-form-cancel");
    const message = doc.getElementById("course-form-message");
	
	const importButton = doc.getElementById("course-schedule-import");
	const exportButton = doc.getElementById("course-schedule-export");

	const importFile = doc.getElementById("course-schedule-import-file");
	const transferMessage = doc.getElementById("course-schedule-transfer-message");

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
        timeColumn.className = "course-timetable__time-column";

        const timeHeading = doc.createElement("div");
        timeHeading.className = "course-timetable__time-heading";
        timeHeading.textContent = "TIME";

        const timeBody = doc.createElement("div");
        timeBody.className = "course-timetable__time-body";

        for (let hour = 6; hour <= 21; hour++) {

            const label = doc.createElement("div");
            label.className = "course-timetable__time-label";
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
            column.className = "course-timetable__day-column";

            const heading = doc.createElement("div");
            heading.className = "course-timetable__day-heading";
            heading.textContent = day;

            const body = doc.createElement("div");
            body.className = "course-timetable__day-body";
            body.dataset.day = String(index + 1);

            const lines = doc.createElement("div");
            lines.className = "course-timetable__hour-lines";

            for (let hour = 0; hour < 15; hour++) {

                const line = doc.createElement("div");
                line.className = "course-timetable__hour-line";

                lines.appendChild(line);
            }

            const events = doc.createElement("div");
            events.className = "course-timetable__events";

            body.append(lines, events);
            column.append(heading, body);

            grid.appendChild(column);
        });
    }

    // ---------------------------------
    // Save data
    // ---------------------------------

    function persist(nextCourses = courses) {
		win.localStorage.setItem(
			STORAGE_KEY,
			JSON.stringify(nextCourses)
		);
	}

    // ---------------------------------
    // Render courses
    // ---------------------------------

    function render() {

        // Clear previous events
        grid.querySelectorAll(".course-timetable__events").forEach(
            container => container.replaceChildren()
        );

        // Sort by start time
        const courseLayouts = getCourseLayouts(courses);
        const sorted = [...courses].sort((a, b) => {
            return a.day - b.day ||
                timeToMinutes(a.start) - timeToMinutes(b.start);
        });

        sorted.forEach(course => {

            const body = grid.querySelector(
                `.course-timetable__day-body[data-day="${course.day}"]`
            );

            if (!body) return;

            const event = doc.createElement("button");
            event.type = "button";
            event.className = "course-timetable__event";

            const start = timeToMinutes(course.start);
            const end = timeToMinutes(course.end);

            const top = ((start - 360) / 60) * 64;
            const height = ((end - start) / 60) * 64;

            event.style.top = top + "px";
            event.style.height = height + "px";
            positionInLane(event, courseLayouts.get(course.id), 5);
            event.style.background = course.color;

            const name = doc.createElement("span");
            name.className = "course-timetable__event-name";
            name.textContent = course.name;

            const classroom = doc.createElement("span");
            classroom.className = "course-timetable__event-classroom";
            classroom.textContent = course.classroom;

            const time = doc.createElement("span");
            time.className = "course-timetable__event-time";
            time.textContent = course.start + " – " + course.end;

            event.append(name, classroom, time);

            event.addEventListener("click", () => {
                editCourse(course.id);
            });

            body.querySelector(".course-timetable__events").appendChild(event);
        });

        renderCourseList();
		renderDashboardPreview();
    }

    function getCourseLayouts(source) {
        const layouts = new Map();
        const dayGroups = new Map();

        source.forEach(course => {
            if (!dayGroups.has(course.day)) dayGroups.set(course.day, []);
            dayGroups.get(course.day).push(course);
        });

        dayGroups.forEach(dayCourses => {
            const sorted = [...dayCourses].sort((a, b) =>
                timeToMinutes(a.start) - timeToMinutes(b.start) ||
                timeToMinutes(a.end) - timeToMinutes(b.end) ||
                String(a.id).localeCompare(String(b.id))
            );
            let component = [];
            let componentEnd = -Infinity;

            const assignComponent = () => {
                if (!component.length) return;
                const laneEnds = [];
                const assignments = [];

                component.forEach(course => {
                    const start = timeToMinutes(course.start);
                    const lane = laneEnds.findIndex(end => end <= start);
                    const laneIndex = lane === -1 ? laneEnds.length : lane;
                    laneEnds[laneIndex] = timeToMinutes(course.end);
                    assignments.push({ course, laneIndex });
                });

                assignments.forEach(({ course, laneIndex }) => {
                    layouts.set(course.id, { laneIndex, laneCount: laneEnds.length });
                });
                component = [];
                componentEnd = -Infinity;
            };

            sorted.forEach(course => {
                const start = timeToMinutes(course.start);
                const end = timeToMinutes(course.end);
                if (component.length && start >= componentEnd) assignComponent();
                component.push(course);
                componentEnd = Math.max(componentEnd, end);
            });
            assignComponent();
        });

        return layouts;
    }

    function positionInLane(element, layout, horizontalInset) {
        const laneWidth = 100 / layout.laneCount;
        element.style.left = `calc(${layout.laneIndex * laneWidth}% + ${horizontalInset}px)`;
        element.style.width = `calc(${laneWidth}% - ${horizontalInset * 2}px)`;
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
            item.className = "course-list__item";

            const color = doc.createElement("div");
            color.className = "course-list__color";
            color.style.background = course.color;

            const info = doc.createElement("div");
            info.className = "course-list__info";

            const name = doc.createElement("strong");
            name.className = "course-list__name";
            name.textContent = course.name;

            const details = doc.createElement("span");
            details.className = "course-list__details";
            details.textContent =
                DAYS[course.day - 1] + " · " +
                course.start + " – " + course.end +
                " · " + course.classroom;

            const colorOptions = doc.createElement("div");
            colorOptions.className = "course-list__color-options";
            colorOptions.setAttribute("role", "group");
            colorOptions.setAttribute("aria-label", `Color options for ${course.name}`);

            COLORS.forEach(presetColor => {
                const colorButton = doc.createElement("button");
                colorButton.className = "course-list__color-option";
                colorButton.type = "button";
                colorButton.style.backgroundColor = presetColor;
                colorButton.title = `Set ${course.name} color to ${presetColor}`;
                colorButton.setAttribute(
                    "aria-label",
                    `Set ${course.name} color to ${presetColor}`
                );
                colorButton.setAttribute(
                    "aria-pressed",
                    String(course.color?.toLowerCase() === presetColor.toLowerCase())
                );
                colorButton.addEventListener("click", () => {
                    if (course.color?.toLowerCase() === presetColor.toLowerCase()) return;
                    course.color = presetColor;
                    persist();
                    render();
                });
                colorOptions.appendChild(colorButton);
            });

            info.append(name, details, colorOptions);

            const actions = doc.createElement("div");
            actions.className = "course-list__actions";

            const editButton = doc.createElement("button");
            editButton.className = "course-list__button";
            editButton.type = "button";
            editButton.textContent = "Edit";

            editButton.addEventListener("click", () => {
                editCourse(course.id);
            });

            const deleteButton = doc.createElement("button");
            deleteButton.className = "course-list__button";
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
        const container = doc.getElementById("dashboard-course-schedule-preview");
        if (!container) return;

        container.replaceChildren();

        if (!courses.length) {
            const empty = doc.createElement("div");
            empty.className = "course-preview__empty";
            empty.textContent = "No courses scheduled yet";
            container.appendChild(empty);
            return;
        }

        const miniGrid = doc.createElement("div");
        miniGrid.className = "course-preview__grid";

        const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri"];
        const DAY_START = 360; // 06:00
        const DAY_SPAN = 900;  // 06:00 到 21:00 共 900 分钟
        const courseLayouts = getCourseLayouts(courses);

        DAY_SHORT.forEach((label, idx) => {
            const dayNum = idx + 1;

            const col = doc.createElement("div");
            col.className = "course-preview__column";

            const header = doc.createElement("div");
            header.className = "course-preview__day";
            header.textContent = label;

            const track = doc.createElement("div");
            track.className = "course-preview__track";

            const dayCourses = courses.filter(c => c.day === dayNum);

            dayCourses.forEach(course => {
                const start = Math.max(DAY_START, timeToMinutes(course.start));
                const end = Math.min(DAY_START + DAY_SPAN, timeToMinutes(course.end));
                if (end <= start) return;

                const topPct = ((start - DAY_START) / DAY_SPAN) * 100;
                const heightPct = Math.max(((end - start) / DAY_SPAN) * 100, 6);

                const block = doc.createElement("div");
                block.className = "course-preview__event";
                block.style.top = `${topPct}%`;
                block.style.height = `${heightPct}%`;
                positionInLane(block, courseLayouts.get(course.id), 2);
                block.style.background = course.color;
                block.title = `${course.name} (${course.start}–${course.end})`;

                track.appendChild(block);
            });

            col.append(header, track);
            miniGrid.appendChild(col);
        });

        container.appendChild(miniGrid);
    }

    function exceedsCourseLimit(candidate, source = courses) {
        const candidateStart = timeToMinutes(candidate.start);
        const candidateEnd = timeToMinutes(candidate.end);
        const relevant = source.filter(course =>
            course.id !== candidate.id &&
            course.day === candidate.day &&
            timeToMinutes(course.start) < candidateEnd &&
            timeToMinutes(course.end) > candidateStart
        );
        const changePoints = new Set([candidateStart]);

        relevant.forEach(course => {
            const start = timeToMinutes(course.start);
            if (start > candidateStart && start < candidateEnd) changePoints.add(start);
        });

        return [...changePoints].some(time =>
            relevant.filter(course =>
                timeToMinutes(course.start) <= time &&
                timeToMinutes(course.end) > time
            ).length >= MAX_SIMULTANEOUS_COURSES
        );
    }

    function getCourseColor(day, start, end, excludeId, source = courses) {
        const startTime = timeToMinutes(start);
        const endTime = timeToMinutes(end);

        const neighborColors = source
            .filter(course => {
                if (course.id === excludeId) return false;
                if (course.day !== day) return false;

                const otherStart = timeToMinutes(course.start);
                const otherEnd = timeToMinutes(course.end);
                return (
                    (otherStart < endTime && otherEnd > startTime) ||
                    otherEnd === startTime ||
                    otherStart === endTime
                );
            })
            .map(course => course.color);

        return COLORS.find(
            color => !neighborColors.includes(color)
        ) || COLORS[source.length % COLORS.length];
    }

    // ---------------------------------
    // Import/export
    // ---------------------------------

	function normalizeImportedCourse(raw, index) {
		const fail = () => {
			throw new Error(`Invalid course at entry ${index + 1}.`);
		};

		if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
			fail();
		}

		const name = typeof raw.name === "string" ? raw.name.trim() : "";
		const classroom = typeof raw.classroom === "string" ? raw.classroom.trim() : "";

		const { day, start, end } = raw;

		const timePattern = /^(?:[01]\d|2[0-3]):(?:00|30)$/;

		if (
			!name || name.length > 80 ||
			!classroom || classroom.length > 80 ||
			!Number.isInteger(day) || day < 1 || day > 5 ||
			typeof start !== "string" || !timePattern.test(start) ||
			typeof end !== "string" || !timePattern.test(end)
		) {
			fail();
		}

		if (
			timeToMinutes(start) < 360 ||
			timeToMinutes(end) > 1260 ||
			timeToMinutes(start) >= timeToMinutes(end)
		) {
			fail();
		}

		const id = typeof raw.id === "string" && raw.id.trim()
			? raw.id.trim()
			: (
				win.crypto?.randomUUID
					? win.crypto.randomUUID()
					: String(Date.now()) + Math.random()
			);

		const color = typeof raw.color === "string" &&
					/^#[0-9a-f]{6}$/i.test(raw.color)
			? raw.color
			: null;

		return { id, name, classroom, day, start, end, color };
	}
	
	async function importCourses(file) {
		const data = JSON.parse(await file.text());

		if (!Array.isArray(data)) {
			throw new Error("The JSON file must contain an array of courses.");
		}

		const imported = data.map(normalizeImportedCourse);

		let merged = [...courses];
		let replaced = 0;

		for (const course of imported) {
			const previousLength = merged.length;

			merged = merged.filter(existing =>
				existing.id !== course.id
			);

			replaced += previousLength - merged.length;

			if (exceedsCourseLimit(course, merged)) {
				throw new Error(`At most ${MAX_SIMULTANEOUS_COURSES} courses can overlap at the same time.`);
			}

			course.color = course.color || getCourseColor(
				course.day,
				course.start,
				course.end,
				course.id,
				merged
			);

			merged.push(course);
		}

		persist(merged);

		courses = merged;

		render();
		resetForm();

		transferMessage.textContent =
			`Processed ${imported.length} courses. Replaced ${replaced} entries.`;
	}
	
	function exportCourses() {
		const blob = new win.Blob(
			[JSON.stringify(courses, null, 4)],
			{ type: "application/json" }
		);

		const url = win.URL.createObjectURL(blob);

		const link = doc.createElement("a");
		link.href = url;
		link.download = "uniplanner_courses.json";

		doc.body.appendChild(link);
		link.click();
		link.remove();

		win.setTimeout(() => {
			win.URL.revokeObjectURL(url);
		}, 1000);

		transferMessage.textContent =
			`Exported ${courses.length} courses.`;
	}

    // ---------------------------------
    // Reset form
    // ---------------------------------

    function resetForm() {

        form.reset();

        doc.getElementById("course-form-course-id").value = "";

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

        const idInput = doc.getElementById("course-form-course-id");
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

            name: doc.getElementById("course-form-name").value.trim(),

            classroom: doc.getElementById(
                "course-form-classroom"
            ).value.trim(),

            day: Number(
                doc.getElementById("course-form-day").value
            ),

            start: startSelect.value,
            end: endSelect.value,

            color: existing?.color || getCourseColor(
                Number(doc.getElementById("course-form-day").value),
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

        if (exceedsCourseLimit(course)) {
            message.textContent = `At most ${MAX_SIMULTANEOUS_COURSES} courses can overlap at the same time.`;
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

        doc.getElementById("course-form-course-id").value = course.id;
        doc.getElementById("course-form-name").value = course.name;

        doc.getElementById("course-form-classroom").value =
            course.classroom;

        doc.getElementById("course-form-day").value = course.day;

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
	
	importButton.addEventListener("click", () => {
		importFile.click();
	});

	importFile.addEventListener("change", async () => {
		const file = importFile.files[0];

		importFile.value = "";

		if (!file) return;

		importButton.disabled = true;

		try {
			await importCourses(file);
		} catch (error) {
			transferMessage.textContent =
				`Import failed: ${error.message}`;
		} finally {
			importButton.disabled = false;
		}
	});

	exportButton.addEventListener("click", exportCourses);

    populateTimeOptions();
    buildTimetable();
    render();
})();