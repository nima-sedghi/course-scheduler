import { useEffect, useRef, useState } from "react";
const parseExcelFile = async file => (await import("./lib/parseExcel")).parseExcelFile(file);
import { parseCsvFile } from "./lib/parseCsv";
const parsePdfFile = async file => (await import("./lib/pdfParser")).parsePdfFile(file);
import { buildCatalog } from "./lib/catalog";
import { runOptimization } from "./lib/optimizer";
import { loadState, saveState, clearState } from "./lib/storage";
import CourseSetup from "./components/CourseSetup";
import ResultsView from "./components/ResultsView";
import "./styles.css";

const STEPS = ["upload", "preview", "setup", "results"];

function pickParser(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (ext === "pdf") return parsePdfFile;
  if (ext === "xlsx" || ext === "xls") return parseExcelFile;
  if (ext === "csv") return parseCsvFile;
  return null;
}

export default function App() {
  const [step, setStep] = useState("upload");
  const [busy, setBusy] = useState(false);
  const [pendingFiles, setPendingFiles] = useState([]);
  const [sections, setSections] = useState([]);
  const [warnings, setWarnings] = useState([]);
  const [selections, setSelections] = useState({});
  const [settings, setSettings] = useState({ maxDays: "", earliestPref: "08:00", latestPref: "18:00" });
  const [result, setResult] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    const saved = loadState();
    if (saved) {
      setSections(saved.sections || []);
      setSelections(saved.selections || {});
      setSettings(saved.settings || settings);
      if ((saved.sections || []).length > 0) setStep("preview");
    }
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!loaded) return;
    saveState({ sections, selections, settings });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sections, selections, settings, loaded]);

  const catalog = buildCatalog(sections);

  function handleFilesChosen(fileList) {
    setPendingFiles(Array.from(fileList));
  }

  async function processFiles() {
    if (pendingFiles.length === 0) return;
    setBusy(true);
    const allSections = [];
    const allWarnings = [];
    for (const file of pendingFiles) {
      const parser = pickParser(file);
      if (!parser) {
        allWarnings.push(`فرمت فایل «${file.name}» پشتیبانی نمی‌شود (فقط xlsx، csv، pdf).`);
        continue;
      }
      try {
        const { sections: s, warnings: w } = await parser(file);
        allSections.push(...s);
        allWarnings.push(...w);
        if (s.length === 0) allWarnings.push(`از فایل «${file.name}» هیچ سکشنی استخراج نشد.`);
      } catch (e) {
        allWarnings.push(`خطا در پردازش فایل «${file.name}»: ${e.message || e}`);
      }
    }
    setSections(allSections);
    setWarnings(allWarnings);
    setBusy(false);
    setStep("preview");
  }

  function goToSetup() {
    setStep("setup");
  }

  function handleOptimize() {
    const chosenKeys = Object.keys(selections);
    if (chosenKeys.length === 0) return;
    const courses = chosenKeys.map((key) => {
      const sel = selections[key];
      const course = catalog.find((c) => c.key === key);
      const prof = course.professors.find((p) => p.name === sel.professorKey) || course.professors[0];
      return {
        id: key,
        name: sel.displayName || course.name,
        professor: prof ? prof.name : "",
        genderPref: sel.genderPref,
        constraintType: sel.constraintType,
        sections: prof ? prof.sections : [],
      };
    });
    setBusy(true);
    setTimeout(() => {
      const r = runOptimization(courses, settings);
      setResult(r);
      setBusy(false);
      setStep("results");
    }, 30);
  }

  function resetAll() {
    clearState();
    setSections([]);
    setSelections({});
    setSettings({ maxDays: "", earliestPref: "08:00", latestPref: "18:00" });
    setResult(null);
    setPendingFiles([]);
    setStep("upload");
  }

  const selectedCount = Object.keys(selections).length;

  return (
    <div className="app-shell" dir="rtl">
      <header className="app-header">
        <div>
          <h1>Course Schedule Optimizer</h1>
          <p className="app-sub">فایل‌های ارائه دروس رو آپلود کن، بهترین برنامه بدون تداخل رو پیدا می‌کنیم.</p>
        </div>
        {sections.length > 0 && (
          <div className="header-actions">
            <button className="btn-ghost" onClick={() => setStep("upload")}>آپلود فایل جدید</button>
            <button className="btn-ghost btn-danger" onClick={resetAll}>پاک کردن اطلاعات</button>
          </div>
        )}
      </header>

      <nav className="step-nav">
        {STEPS.map((s, i) => (
          <div key={s} className={"step-pill" + (step === s ? " step-pill-active" : "")}>
            {i + 1}. {{ upload: "آپلود", preview: "پیش‌نمایش", setup: "انتخاب دروس", results: "نتایج" }[s]}
          </div>
        ))}
      </nav>

      <main className="app-main">
        {step === "upload" && (
          <div className="card upload-card">
            <label className="dropzone">
              📚🗂️ فایل‌های ارائه دروس (Excel / CSV / PDF)
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".xlsx,.xls,.csv,.pdf"
                onChange={(e) => handleFilesChosen(e.target.files)}
                className="file-input"
              />
              <span className="dropzone-hint">می‌تونی یک یا چند فایل با هم انتخاب کنی</span>
            </label>
            {pendingFiles.length > 0 && (
              <ul className="file-list">
                {pendingFiles.map((f) => <li key={f.name}>{f.name}</li>)}
              </ul>
            )}
            <button className="btn-primary" disabled={pendingFiles.length === 0 || busy} onClick={processFiles}>
              {busy ? "در حال پردازش…" : "پردازش فایل‌ها"}
            </button>
          </div>
        )}

        {step === "preview" && (
          <div className="card">
            <div className="preview-summary">
              ✅ فایل‌ها پردازش شدند — {sections.length.toLocaleString("fa-IR")} رکورد ارائه، {catalog.length.toLocaleString("fa-IR")} درس منحصربه‌فرد شناسایی شد.
            </div>
            {warnings.length > 0 && (
              <div className="warning-box">
                <div className="warning-title">⚠️ نکات قابل بررسی</div>
                <ul>{warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
              </div>
            )}
            <button className="btn-primary" onClick={goToSetup}>ادامه — انتخاب دروس</button>
          </div>
        )}

        {step === "setup" && (
          <>
            <CourseSetup catalog={catalog} selections={selections} setSelections={setSelections} />
            <div className="card settings-card">
              <h3>تنظیمات</h3>
              <div className="field-row">
                <div className="field-block">
                  <label className="field-label">حداکثر روز حضور (اختیاری)</label>
                  <input type="number" min="1" max="6" className="text-input"
                    value={settings.maxDays}
                    onChange={(e) => setSettings((s) => ({ ...s, maxDays: e.target.value }))} />
                </div>
                <div className="field-block">
                  <label className="field-label">زودترین ساعت ترجیحی</label>
                  <input type="time" className="text-input"
                    value={settings.earliestPref}
                    onChange={(e) => setSettings((s) => ({ ...s, earliestPref: e.target.value }))} />
                </div>
                <div className="field-block">
                  <label className="field-label">دیرترین ساعت ترجیحی</label>
                  <input type="time" className="text-input"
                    value={settings.latestPref}
                    onChange={(e) => setSettings((s) => ({ ...s, latestPref: e.target.value }))} />
                </div>
              </div>
            </div>
            <button className="btn-primary btn-fixed" disabled={selectedCount === 0 || busy} onClick={handleOptimize}>
              {busy ? "در حال محاسبه…" : `🚀 پیدا کردن بهترین برنامه (${selectedCount} درس انتخاب شده)`}
            </button>
          </>
        )}

        {step === "results" && result && <ResultsView result={result} />}
      </main>
    </div>
  );
}

