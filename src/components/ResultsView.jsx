import { useState } from "react";
import { fmtDuration, DAYS, toMinutes } from "../lib/timeUtils";
import WeeklyCalendar from "./WeeklyCalendar";

function RankBadge({ rank }) {
  const styles = [
    { bg: "#EFD9A8", fg: "#7A5A1E", label: "۱" },
    { bg: "#DCE1E6", fg: "#4A5560", label: "۲" },
    { bg: "#E6CBB3", fg: "#7A4A26", label: "۳" },
  ];
  const s = styles[rank] || { bg: "#E9EBEE", fg: "#5B6470", label: String(rank + 1) };
  return <div className="rank-badge" style={{ backgroundColor: s.bg, color: s.fg }}>{s.label}</div>;
}

function StatusPill({ rank }) {
  const map = [
    { text: "عالی", bg: "#DCEFE7", fg: "#1F6B4F" },
    { text: "خوب", bg: "#E7EEF8", fg: "#2F5A8A" },
    { text: "قابل بررسی", bg: "#F3EADC", fg: "#8A5A2F" },
  ];
  const s = map[Math.min(rank, 2)];
  return <span className="status-pill" style={{ backgroundColor: s.bg, color: s.fg }}>{s.text}</span>;
}

export default function ResultsView({ result }) {
  const [selectedIndex, setSelectedIndex] = useState(0);

  if (!result.success) {
    return (
      <div className="error-box">
        <div className="error-title">هیچ برنامه‌ی بدون تداخلی پیدا نشد.</div>
        <ul>{result.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
      </div>
    );
  }

  const { options, validCount, truncated } = result;
  const selected = options[selectedIndex];

  const stats = (() => {
    const scheduled = selected.sections.filter((cs) => cs.section.day);
    const byDay = {};
    scheduled.forEach((cs) => { (byDay[cs.section.day] = byDay[cs.section.day] || []).push(cs); });
    const starts = scheduled.map((cs) => toMinutes(cs.section.start));
    const ends = scheduled.map((cs) => toMinutes(cs.section.end));
    return {
      totalClasses: selected.sections.length,
      earliest: starts.length ? Math.min(...starts) : null,
      latest: ends.length ? Math.max(...ends) : null,
      perDay: Object.entries(byDay).map(([day, list]) => [day, list.length]),
    };
  })();

  return (
    <div className="results-wrap">
      <div className="results-meta">
        {validCount.toLocaleString("fa-IR")} ترکیب بدون تداخل بررسی شد
        {truncated ? " (جستجو به‌دلیل حجم زیاد ترکیب‌ها زودتر متوقف شد)" : ""} — {options.length} گزینه برتر.
      </div>

      <div className="podium">
        {options.slice(0, 3).map((opt, idx) => (
          <button
            key={idx}
            className={"podium-card" + (selectedIndex === idx ? " podium-card-active" : "")}
            onClick={() => setSelectedIndex(idx)}
          >
            <div className="podium-head"><RankBadge rank={idx} /><StatusPill rank={idx} /></div>
            <div className="podium-stats">
              <div>روزهای حضور: {opt.metrics.universityDays.toLocaleString("fa-IR")}</div>
              <div>مجموع Gap: {fmtDuration(opt.metrics.totalGap)}</div>
              <div>بیشترین Gap: {fmtDuration(opt.metrics.maxGap)}</div>
            </div>
          </button>
        ))}
      </div>

      <div className="card">
        <div className="card-head"><RankBadge rank={selectedIndex} /><h3>{selectedIndex === 0 ? "بهترین برنامه" : `گزینه ${["اول", "دوم", "سوم"][selectedIndex] || selectedIndex + 1}`}</h3></div>
        <WeeklyCalendar sections={selected.sections} />

        <div className="stats-grid">
          <div><b>University Days:</b> {selected.metrics.universityDays}</div>
          <div><b>Total Classes:</b> {stats.totalClasses}</div>
          <div><b>Total Gap:</b> {fmtDuration(selected.metrics.totalGap)}</div>
          <div><b>Maximum Daily Gap:</b> {fmtDuration(selected.metrics.maxGap)}</div>
          {stats.earliest != null && <div><b>Earliest Class:</b> {String(Math.floor(stats.earliest / 60)).padStart(2, "0")}:{String(stats.earliest % 60).padStart(2, "0")}</div>}
          {stats.latest != null && <div><b>Latest Class:</b> {String(Math.floor(stats.latest / 60)).padStart(2, "0")}:{String(stats.latest % 60).padStart(2, "0")}</div>}
          {stats.perDay.map(([day, n]) => <div key={day}><b>{day}:</b> {n} classes</div>)}
        </div>

        <div className="day-list">
          {DAYS.map((day) => {
            const items = selected.sections
              .filter((cs) => cs.section.day === day)
              .sort((a, b) => toMinutes(a.section.start) - toMinutes(b.section.start));
            if (items.length === 0) return null;
            return (
              <div key={day} className="day-list-row">
                <b>{day}: </b>
                {items.map((cs) => `${cs.section.start}–${cs.section.end} ${cs.courseName}${cs.professor ? ` (${cs.professor})` : ""}`).join(" · ")}
              </div>
            );
          })}
        </div>
      </div>

      <div className="card">
        <table className="compare-table">
          <thead>
            <tr>
              <th>رتبه</th><th>روز دانشگاه</th><th>Total Gap</th><th>Max Gap</th><th>وضعیت</th><th></th>
            </tr>
          </thead>
          <tbody>
            {options.map((opt, idx) => (
              <tr key={idx} className={selectedIndex === idx ? "row-active" : ""}>
                <td>{(idx + 1).toLocaleString("fa-IR")}</td>
                <td>{opt.metrics.universityDays.toLocaleString("fa-IR")}</td>
                <td>{fmtDuration(opt.metrics.totalGap)}</td>
                <td>{fmtDuration(opt.metrics.maxGap)}</td>
                <td><StatusPill rank={idx} /></td>
                <td><button className="btn-small" onClick={() => setSelectedIndex(idx)}>نمایش</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
