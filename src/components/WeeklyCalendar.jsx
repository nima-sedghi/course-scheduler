import { DAYS, toMinutes, fmtMinutes } from "../lib/timeUtils";

const PALETTE = ["#2F5D50", "#4A6FA5", "#C97C3D", "#8B5FBF", "#3D8C7D", "#B0524D", "#5C7A99", "#A68A3D"];

export default function WeeklyCalendar({ sections }) {
  const colorFor = (() => {
    const map = new Map();
    let i = 0;
    return (key) => {
      if (!map.has(key)) map.set(key, PALETTE[i++ % PALETTE.length]);
      return map.get(key);
    };
  })();

  const scheduled = sections.filter((cs) => cs.section.day && cs.section.start && cs.section.end);
  const starts = scheduled.map((cs) => toMinutes(cs.section.start));
  const ends = scheduled.map((cs) => toMinutes(cs.section.end));
  const gridStart = Math.floor(Math.min(8 * 60, ...starts) / 60) * 60;
  const gridEnd = Math.ceil(Math.max(18 * 60, ...ends) / 60) * 60;
  const slotMinutes = 30;
  const totalSlots = Math.max(1, (gridEnd - gridStart) / slotMinutes);
  const occupied = DAYS.map(() => new Array(totalSlots).fill(false));

  return (
    <div className="calendar-scroll">
      <table className="calendar-table">
        <thead>
          <tr>
            <th className="calendar-corner"></th>
            {DAYS.filter((d) => d !== "جمعه").map((d) => (
              <th key={d} className="calendar-day-head">{d}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: totalSlots }).map((_, slotIdx) => {
            const minute = gridStart + slotIdx * slotMinutes;
            const isHour = minute % 60 === 0;
            return (
              <tr key={slotIdx} className="calendar-row">
                <td className="calendar-time">{isHour ? fmtMinutes(minute) : ""}</td>
                {DAYS.filter((d) => d !== "جمعه").map((day, dayIdx) => {
                  if (occupied[dayIdx][slotIdx]) return null;
                  const cs = scheduled.find(
                    (item) => item.section.day === day && toMinutes(item.section.start) === minute
                  );
                  if (!cs) return <td key={day} className="calendar-cell" />;
                  const durSlots = Math.max(1, (toMinutes(cs.section.end) - toMinutes(cs.section.start)) / slotMinutes);
                  for (let k = 0; k < durSlots && slotIdx + k < totalSlots; k++) occupied[dayIdx][slotIdx + k] = true;
                  return (
                    <td key={day} rowSpan={durSlots} className="calendar-cell">
                      <div className="calendar-block" style={{ backgroundColor: colorFor(cs.courseId) }}>
                        <div className="calendar-block-title">{cs.courseName}</div>
                        <div className="calendar-block-sub">{cs.professor}</div>
                        <div className="calendar-block-sub">{cs.section.start}–{cs.section.end}</div>
                      </div>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      {sections.some((cs) => !cs.section.day) && (
        <div className="unscheduled-note">
          + {sections.filter((cs) => !cs.section.day).length} سکشن بدون زمان مشخص (بدون اثر روی تقویم): {" "}
          {sections.filter((cs) => !cs.section.day).map((cs) => cs.courseName).join("، ")}
        </div>
      )}
    </div>
  );
}
