import { useState } from "react";

export default function CourseSetup({ catalog, selections, setSelections }) {
  const [query, setQuery] = useState("");

  const filtered = catalog.filter((c) => !query.trim() || c.name.includes(query.trim()));

  function toggleCourse(course) {
    setSelections((prev) => {
      const next = { ...prev };
      if (next[course.key]) {
        delete next[course.key];
      } else {
        next[course.key] = {
          displayName: course.name,
          professorKey: course.professors[0] ? course.professors[0].name : null,
          genderPref: "any",
          constraintType: "prefer",
        };
      }
      return next;
    });
  }

  function updateSelection(courseKey, patch) {
    setSelections((prev) => ({ ...prev, [courseKey]: { ...prev[courseKey], ...patch } }));
  }

  return (
    <div className="setup-wrap">
      <input
        className="search-input"
        placeholder="جستجوی نام درس…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="course-list">
        {filtered.map((course) => {
          const sel = selections[course.key];
          const isSelected = !!sel;
          return (
            <div key={course.key} className={"course-row" + (isSelected ? " course-row-selected" : "")}>
              <label className="course-checkbox-row">
                <input type="checkbox" checked={isSelected} onChange={() => toggleCourse(course)} />
                <span className="course-name">{course.name}</span>
                <span className="course-meta">{course.code ? `کد ${course.code} · ` : ""}{course.totalSections} سکشن</span>
              </label>

              {isSelected && (
                <div className="course-config">
                  <div className="field-block">
                    <label className="field-label">نام نمایشی درس</label>
                    <input
                      className="text-input"
                      value={sel.displayName}
                      onChange={(e) => updateSelection(course.key, { displayName: e.target.value })}
                    />
                  </div>

                  <div className="field-block">
                    <label className="field-label">استاد</label>
                    <div className="radio-col">
                      {course.professors.map((p) => (
                        <label key={p.name} className="radio-row">
                          <input
                            type="radio"
                            name={`prof-${course.key}`}
                            checked={sel.professorKey === p.name}
                            onChange={() => updateSelection(course.key, { professorKey: p.name })}
                          />
                          <span>{p.name} — {p.sections.length} سکشن</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="field-row">
                    <div className="field-block">
                      <label className="field-label">ترجیح جنسیت</label>
                      <div className="pill-row">
                        {[["any", "هر دو"], ["male", "آقا"], ["female", "خانم"]].map(([val, lbl]) => (
                          <button
                            key={val}
                            type="button"
                            className={"pill" + (sel.genderPref === val ? " pill-active" : "")}
                            onClick={() => updateSelection(course.key, { genderPref: val })}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                    {sel.genderPref !== "any" && (
                      <div className="field-block">
                        <label className="field-label">نوع محدودیت</label>
                        <div className="pill-row">
                          {[["prefer", "ترجیحی"], ["strict", "الزامی"]].map(([val, lbl]) => (
                            <button
                              key={val}
                              type="button"
                              className={"pill" + (sel.constraintType === val ? " pill-active" : "")}
                              onClick={() => updateSelection(course.key, { constraintType: val })}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
        {filtered.length === 0 && <div className="empty-note">درسی با این نام پیدا نشد.</div>}
      </div>
    </div>
  );
}
