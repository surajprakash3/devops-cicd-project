import { useState, useEffect, useCallback, useRef } from "react";
import "./App.css";
import * as api from "./api";
import AuthPage from "./AuthPage";

/* ─────────────────────────────────────────
   CONSTANTS
───────────────────────────────────────── */
const COLORS = ["#6366f1","#22d3ee","#34d399","#f59e0b","#fb7185","#c084fc","#38bdf8","#f97316","#84cc16","#a78bfa"];
const ICONS  = ["📐","⚛️","🧪","📜","💻","📖","🎯","🔬","🌍","🎨","🧠","📊"];
const PAGE_LABELS = {
  dashboard:"Dashboard", tasks:"Tasks", sessions:"Study Sessions",
  goals:"Goals", subjects:"Subjects", timer:"Focus Timer"
};

/* ─────────────────────────────────────────
   HELPERS
───────────────────────────────────────── */
function fmtDue(iso) {
  if (!iso) return null;
  const d = new Date(iso), now = new Date();
  const diff = Math.round((d - now) / 86400000);
  if (diff < 0)  return { label: `${Math.abs(diff)}d overdue`, overdue: true };
  if (diff === 0) return { label: "Due today",  overdue: false };
  if (diff === 1) return { label: "Due tomorrow", overdue: false };
  return { label: `Due in ${diff}d`, overdue: false };
}
function fmtDate(iso) {
  return new Date(iso).toLocaleDateString("en-US",{ month:"short", day:"numeric", year:"numeric" });
}
function fmtDuration(mins) {
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins/60), m = mins%60;
  return m ? `${h}h ${m}m` : `${h}h`;
}
function pad(n){ return String(n).padStart(2,"0"); }
function randomColor() { return COLORS[Math.floor(Math.random() * COLORS.length)]; }

/* ─────────────────────────────────────────
   TOAST
───────────────────────────────────────── */
function Toast({ toasts }) {
  return (
    <div className="toast-dock">
      {toasts.map(t => (
        <div key={t.id} className={`toast ${t.type}`}>
          <span style={{fontSize:16}}>{t.icon}</span>
          <span className="toast-msg">{t.msg}</span>
        </div>
      ))}
    </div>
  );
}

/* ─────────────────────────────────────────
   MODAL WRAPPER
───────────────────────────────────────── */
function Modal({ title, onClose, children, footer }) {
  return (
    <div className="modal-overlay" onClick={e => e.target===e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-hd">
          <h3>{title}</h3>
          <button className="btn btn-ghost btn-icon" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   WEEKLY BAR CHART
───────────────────────────────────────── */
function WeekChart({ data }) {
  if (!data?.length) return null;
  const max = Math.max(...data.map(d => d.hours), 1);
  return (
    <div className="chart-wrap">
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
        <span style={{fontSize:13,fontWeight:700,color:"var(--text)"}}>Weekly Study Hours</span>
        <span style={{fontSize:12,color:"var(--text3)"}}>Total: {data.reduce((a,d)=>a+d.hours,0).toFixed(1)}h</span>
      </div>
      <div className="chart-bars">
        {data.map((d, i) => (
          <div key={i} className="chart-col">
            <div className="chart-bar-val">{d.hours > 0 ? `${d.hours}h` : ""}</div>
            <div className="chart-bar-wrap">
              <div
                className="chart-bar"
                style={{
                  height: `${(d.hours / max) * 100}%`,
                  background: `linear-gradient(180deg, var(--cyan), var(--indigo,#818cf8))`,
                  opacity: d.hours === 0 ? 0.15 : 1,
                  "--w": `${(d.hours/max)*100}%`,
                }}
                title={`${d.day}: ${d.hours}h`}
              />
            </div>
            <div className="chart-day">{d.day}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   FOCUS TIMER
───────────────────────────────────────── */
function FocusTimer({ subjects, onSessionSave, toast }) {
  const [selectedSubject, setSelectedSubject] = useState("");
  const [mode, setMode] = useState("pomodoro"); // pomodoro | custom
  const [customMins, setCustomMins] = useState(30);
  const [totalSecs, setTotalSecs] = useState(25 * 60);
  const [secsLeft, setSecsLeft]   = useState(25 * 60);
  const [running, setRunning]     = useState(false);
  const [finished, setFinished]   = useState(false);
  const intervalRef = useRef(null);

  const MODES = { pomodoro: 25*60, short: 5*60, long: 15*60 };

  const setTimer = (secs) => {
    clearInterval(intervalRef.current);
    setRunning(false); setFinished(false);
    setTotalSecs(secs); setSecsLeft(secs);
  };

  useEffect(() => {
    if (mode === "pomodoro") setTimer(MODES.pomodoro);
    else if (mode === "short") setTimer(MODES.short);
    else if (mode === "long") setTimer(MODES.long);
    else setTimer(customMins * 60);
  }, [mode, customMins]);

  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(() => {
        setSecsLeft(s => {
          if (s <= 1) { clearInterval(intervalRef.current); setRunning(false); setFinished(true); return 0; }
          return s - 1;
        });
      }, 1000);
    } else clearInterval(intervalRef.current);
    return () => clearInterval(intervalRef.current);
  }, [running]);

  const progress = totalSecs > 0 ? ((totalSecs - secsLeft) / totalSecs) * 100 : 0;
  const mins = Math.floor(secsLeft / 60), secs = secsLeft % 60;

  const saveSession = async () => {
    if (!selectedSubject) { toast("Please select a subject","error","⚠️"); return; }
    const elapsed = Math.round((totalSecs - secsLeft) / 60);
    if (elapsed < 1) { toast("No time recorded yet","error","⚠️"); return; }
    await onSessionSave({ subjectId: selectedSubject, duration: elapsed });
    setFinished(false); setSecsLeft(totalSecs); setRunning(false);
  };

  return (
    <div className="page">
      <div className="section-hd"><h2><span>⏱</span> Focus Timer</h2></div>
      <div className="two-col" style={{gridTemplateColumns:"1fr 1.2fr"}}>
        <div className="card" style={{gridRow:"span 2"}}>
          <div className="card-hd"><h3>Pomodoro Timer</h3></div>
          <div className="timer-display">
            <div className="timer-ring" style={{"--p":`${progress * 3.6}deg`}}>
              <div
                className="timer-ring-inner"
                style={{
                  background: finished
                    ? "radial-gradient(circle,rgba(52,211,153,.12),var(--bg3))"
                    : "var(--bg3)"
                }}
              >
                <div className="timer-time">{pad(mins)}:{pad(secs)}</div>
                <div className="timer-label">{finished ? "🎉 Done!" : running ? "Focusing…" : "Ready"}</div>
              </div>
            </div>
            <div className="timer-controls">
              {!running && !finished && (
                <button className="btn btn-primary" onClick={() => setRunning(true)} disabled={!selectedSubject}>▶ Start</button>
              )}
              {running && (
                <button className="btn btn-ghost" onClick={() => setRunning(false)}>⏸ Pause</button>
              )}
              <button className="btn btn-ghost" onClick={() => setTimer(totalSecs)}>↺ Reset</button>
              {(finished || (!running && secsLeft < totalSecs && secsLeft > 0)) && (
                <button className="btn btn-primary" onClick={saveSession}>💾 Save Session</button>
              )}
            </div>
          </div>
        </div>
        <div className="card">
          <div className="card-hd"><h3>Configure</h3></div>
          <div className="card-body" style={{display:"flex",flexDirection:"column",gap:16}}>
            <div className="form-group">
              <label className="form-label">Subject</label>
              <select className="form-select" value={selectedSubject} onChange={e=>setSelectedSubject(e.target.value)}>
                <option value="">Select subject…</option>
                {subjects.map(s => <option key={s.id} value={s.id}>{s.icon} {s.name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Mode</label>
              <div className="pill-tabs">
                {[["pomodoro","25m"],["short","5m"],["long","15m"],["custom","Custom"]].map(([m,l])=>(
                  <button key={m} className={`pill-tab ${mode===m?"active":""}`} onClick={()=>setMode(m)}>{l}</button>
                ))}
              </div>
            </div>
            {mode === "custom" && (
              <div className="form-group">
                <label className="form-label">Duration (minutes)</label>
                <input type="number" className="form-input" min={1} max={240} value={customMins} onChange={e=>setCustomMins(Number(e.target.value))} />
              </div>
            )}
          </div>
        </div>
        <div className="card">
          <div className="card-hd"><h3>Tips</h3></div>
          <div className="card-body" style={{display:"flex",flexDirection:"column",gap:10}}>
            {[
              ["🎯","Focus on one task at a time"],
              ["📵","Put your phone away"],
              ["💧","Keep water nearby"],
              ["🪟","Good lighting helps focus"],
              ["🎵","Try lo-fi music if needed"],
            ].map(([icon,tip])=>(
              <div key={tip} style={{display:"flex",gap:8,alignItems:"center"}}>
                <span style={{fontSize:16}}>{icon}</span>
                <span style={{fontSize:12,color:"var(--text2)"}}>{tip}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   SUBJECTS PAGE
───────────────────────────────────────── */
function SubjectsPage({ subjects, stats, onAdd, onUpdate, onDelete, toast }) {
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ name:"", color: COLORS[0], icon: ICONS[0], targetHours: 10 });
  const [saving, setSaving] = useState(false);

  const subjectStats = stats?.subjectStats || [];

  const handleEdit = (sub) => {
    setEditingId(sub.id);
    setForm({ name: sub.name, color: sub.color, icon: sub.icon, targetHours: sub.targetHours || 10 });
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingId(null);
    setForm({ name:"", color: COLORS[0], icon: ICONS[0], targetHours: 10 });
  };

  const handleSave = async () => {
    if (!form.name.trim()) { toast("Subject name required","error","⚠️"); return; }
    setSaving(true);
    if (editingId) {
      await onUpdate(editingId, form);
    } else {
      await onAdd(form);
    }
    setSaving(false);
    closeModal();
  };

  return (
    <div className="page">
      <div className="section-hd">
        <h2><span>📚</span> Subjects</h2>
        <button className="btn btn-primary btn-sm" onClick={() => setShowModal(true)}>+ Add Subject</button>
      </div>
      <div className="three-col">
        {subjects.map((sub, i) => {
          const ss = subjectStats.find(s => s.id === sub.id) || {};
          return (
            <div key={sub.id} className="card" style={{animationDelay:`${i*0.05}s`}}>
              <div style={{padding:"22px 22px 0",display:"flex",alignItems:"center",gap:12}}>
                <div style={{
                  width:52, height:52, borderRadius:14,
                  background:`${sub.color}22`,
                  border:`2px solid ${sub.color}44`,
                  display:"flex",alignItems:"center",justifyContent:"center",
                  fontSize:24
                }}>{sub.icon}</div>
                <div style={{flex:1}}>
                  <div style={{fontWeight:700,color:"var(--text)",fontSize:15}}>{sub.name}</div>
                  <div style={{fontSize:11,color:"var(--text3)",marginTop:2}}>
                    {ss.sessionCount||0} sessions · {ss.taskCount||0} tasks
                  </div>
                </div>
                <div style={{display:"flex", gap:6}}>
                  <button className="btn btn-ghost btn-icon btn-xs" onClick={() => handleEdit(sub)} title="Edit">✏️</button>
                  <button className="btn btn-danger btn-icon btn-xs" onClick={() => onDelete(sub.id)} title="Delete">🗑</button>
                </div>
              </div>
              <div style={{padding:"16px 22px 20px",display:"flex",flexDirection:"column",gap:12}}>
                <div className="prog-row">
                  <span style={{fontSize:12,color:"var(--text2)"}}>Progress</span>
                  <span className="prog-pct" style={{color:sub.color,fontSize:12}}>{ss.progress||0}%</span>
                </div>
                <div className="prog-track">
                  <div className="prog-fill" style={{width:`${ss.progress||0}%`, background:sub.color, "--w":`${ss.progress||0}%`}} />
                </div>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:12,color:"var(--text2)"}}>
                  <span>📘 {sub.totalHours}h studied</span>
                  <span>🎯 {sub.targetHours}h target</span>
                </div>
              </div>
            </div>
          );
        })}
        {subjects.length === 0 && (
          <div className="empty-state" style={{gridColumn:"span 3"}}>
            <div className="empty-icon">📚</div>
            <p>No subjects yet. Add one to start tracking!</p>
          </div>
        )}
      </div>

      {showModal && (
        <Modal
          title={editingId ? "Edit Subject" : "Add Subject"}
          onClose={closeModal}
          footer={<>
            <button className="btn btn-ghost" onClick={closeModal}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? "Saving…" : editingId ? "Save Changes" : "Add Subject"}
            </button>
          </>}
        >
          <div className="form-group">
            <label className="form-label">Name</label>
            <input className="form-input" placeholder="e.g. Mathematics" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} />
          </div>
          <div className="form-group">
            <label className="form-label">Icon</label>
            <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
              {ICONS.map(ic => (
                <button key={ic} onClick={()=>setForm({...form,icon:ic})}
                  style={{width:36,height:36,borderRadius:8,border:`2px solid ${form.icon===ic?"var(--cyan)":"var(--border)"}`,
                  background:form.icon===ic?"rgba(34,211,238,.12)":"var(--bg2)",fontSize:18,cursor:"pointer"}}>
                  {ic}
                </button>
              ))}
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Color</label>
            <div className="color-row">
              {COLORS.map(c => (
                <div key={c} className={`color-swatch ${form.color===c?"selected":""}`}
                  style={{ background:c }} onClick={() => setForm({...form,color:c})} />
              ))}
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Target Hours</label>
            <input type="number" className="form-input" min={1} max={500} value={form.targetHours}
              onChange={e => setForm({...form,targetHours:Number(e.target.value)})} />
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────
   SUBJECT COMBOBOX  — type to search or create
───────────────────────────────────────── */
function SubjectCombobox({ subjects, value, onChange, placeholder = "Type subject name…", style }) {
  const [input, setInput]   = useState(value || "");
  const [open, setOpen]     = useState(false);
  const [focused, setFocused] = useState(false);
  const wrapRef = useRef(null);

  // Keep display in sync when value resets externally
  useEffect(() => {
    if (!value) setInput("");
  }, [value]);

  // Close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const filtered = subjects.filter(s =>
    s.name.toLowerCase().includes(input.toLowerCase())
  );
  const exactMatch = subjects.find(s => s.name.toLowerCase() === input.toLowerCase().trim());
  const showCreate = input.trim().length > 0 && !exactMatch;

  const select = (sub) => {
    setInput(sub.name);
    onChange({ id: sub.id, name: sub.name, isNew: false });
    setOpen(false);
  };

  const createNew = () => {
    const name = input.trim();
    if (!name) return;
    onChange({ id: null, name, isNew: true });
    setOpen(false);
  };

  const handleKey = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (filtered.length === 1) select(filtered[0]);
      else if (showCreate) createNew();
      else if (exactMatch) select(exactMatch);
    }
    if (e.key === "Escape") setOpen(false);
  };

  return (
    <div ref={wrapRef} className="subj-combo" style={style}>
      <div className={`subj-combo-input-wrap ${focused ? "focused" : ""}`}>
        <span className="subj-combo-icon">📚</span>
        <input
          className="subj-combo-input"
          type="text"
          placeholder={placeholder}
          value={input}
          autoComplete="off"
          onChange={e => {
            const val = e.target.value;
            setInput(val);
            setOpen(true);
            const match = subjects.find(s => s.name.toLowerCase() === val.trim().toLowerCase());
            onChange({ 
              id: match ? match.id : null, 
              name: val, 
              isNew: !match && val.trim().length > 0 
            });
          }}
          onFocus={() => { setFocused(true); setOpen(true); }}
          onBlur={() => setFocused(false)}
          onKeyDown={handleKey}
        />
        {input && (
          <button
            type="button"
            className="subj-combo-clear"
            onClick={() => { setInput(""); onChange({ id: null, name: "", isNew: false }); setOpen(false); }}
          >×</button>
        )}
      </div>

      {open && (filtered.length > 0 || showCreate) && (
        <div className="subj-combo-dropdown">
          {filtered.map(s => (
            <div key={s.id} className="subj-combo-item" onMouseDown={() => select(s)}>
              <span
                className="subj-combo-dot"
                style={{ background: s.color }}
              />
              <span>{s.icon} {s.name}</span>
            </div>
          ))}
          {showCreate && (
            <div className="subj-combo-item subj-combo-create" onMouseDown={createNew}>
              <span style={{fontSize:14}}>✨</span>
              <span>Create <strong>"{input.trim()}"</strong> as new subject</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────
   TASKS PAGE
───────────────────────────────────────── */
/* ── Quick-add row component ── */
function QuickAddTask({ subjects, onAdd, onAddSubject, toast }) {
  const [title, setTitle]       = useState("");
  const [subjectSel, setSubjectSel] = useState({ id: null, name: "", isNew: false });
  const [priority, setPriority] = useState("medium");
  const [adding, setAdding]     = useState(false);
  const inputRef = useRef(null);

  const resetSubject = () => setSubjectSel({ id: null, name: "", isNew: false });

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!title.trim())          { toast("Enter a task title",   "error", "⚠️"); return; }
    if (!subjectSel.name.trim()) { toast("Type a subject name",  "error", "⚠️"); return; }
    setAdding(true);
    try {
      let subjectId = subjectSel.id;
      // Auto-create subject if new
      if (subjectSel.isNew || !subjectId) {
        const newSub = await onAddSubject({ name: subjectSel.name.trim(), color: randomColor(), icon: "📚", targetHours: 10 });
        subjectId = newSub.id;
      }
      await onAdd({ title: title.trim(), subjectId, priority, dueDate: "", notes: "" });
      setTitle("");
      resetSubject();
      inputRef.current?.focus();
    } catch { toast("Failed to add task", "error", "❌"); }
    setAdding(false);
  };

  return (
    <form onSubmit={handleAdd} className="quick-add-bar">
      <span style={{fontSize:18,flexShrink:0}}>➕</span>
      <input
        ref={inputRef}
        className="quick-add-input"
        placeholder="Type a task and press Enter…"
        value={title}
        onChange={e => setTitle(e.target.value)}
        disabled={adding}
      />
      <SubjectCombobox
        subjects={subjects}
        value={subjectSel.name}
        onChange={setSubjectSel}
        placeholder="Subject…"
        style={{width:200,flexShrink:0}}
      />
      <select className="form-select" style={{width:130,flexShrink:0}} value={priority} onChange={e=>setPriority(e.target.value)}>
        <option value="high">🔴 High</option>
        <option value="medium">🟡 Medium</option>
        <option value="low">🟢 Low</option>
      </select>
      <button type="submit" className="btn btn-primary" disabled={adding || !title.trim()}>
        {adding ? <span className="spinner" style={{width:14,height:14,borderWidth:1.5}} /> : "Add"}
      </button>
    </form>
  );
}

function TasksPage({ tasks, subjects, onAdd, onUpdate, onDelete, onAddSubject, toast }) {
  const [filter, setFilter]   = useState("all");
  const [search, setSearch]   = useState("");
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ subjectName: "", subjectSel: { id: null, name: "", isNew: false }, title: "", priority: "medium", dueDate: "", notes: "" });
  const [saving, setSaving]   = useState(false);

  const filtered = tasks.filter(t => {
    if (filter !== "all" && t.status !== filter && filter !== t.priority) return false;
    if (search && !t.title.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const handleSave = async () => {
    if (!form.title.trim())          { toast("Title is required",       "error", "⚠️"); return; }
    if (!form.subjectSel?.name?.trim()) { toast("Subject name required", "error", "⚠️"); return; }
    setSaving(true);
    try {
      let subjectId = form.subjectSel.id;
      if (form.subjectSel.isNew || !subjectId) {
        const newSub = await onAddSubject({ name: form.subjectSel.name.trim(), color: randomColor(), icon: "📚", targetHours: 10 });
        subjectId = newSub.id;
      }
      await onAdd({ title: form.title.trim(), subjectId, priority: form.priority, dueDate: form.dueDate, notes: form.notes });
      setSaving(false);
      setShowModal(false);
      setForm({ subjectSel: { id: null, name: "", isNew: false }, title: "", priority: "medium", dueDate: "", notes: "" });
    } catch { setSaving(false); toast("Failed to add task", "error", "❌"); }
  };

  const toggleStatus = (task) => {
    const next = task.status === "completed" ? "pending" : task.status === "pending" ? "in-progress" : "completed";
    onUpdate(task.id, { status: next });
  };

  return (
    <div className="page">
      <div className="section-hd">
        <h2><span>✅</span> Tasks
          <span style={{fontSize:12,fontWeight:400,color:"var(--text3)",marginLeft:8}}>{tasks.length} total</span>
        </h2>
        <button className="btn btn-primary btn-sm" onClick={() => setShowModal(true)}>+ Add with Details</button>
      </div>

      {/* ── Always show quick-add and task list (subjects auto-created) ── */}
      <>
        {/* ── Inline Quick-Add ── */}
        <QuickAddTask subjects={subjects} onAdd={onAdd} onAddSubject={onAddSubject} toast={toast} />

          {/* ── Filters & Search ── */}
          <div style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap"}}>
            <div className="search-wrap">
              <span className="search-icon">🔍</span>
              <input className="search-input" placeholder="Search tasks…" value={search} onChange={e=>setSearch(e.target.value)} />
            </div>
            <div className="filter-bar">
              {[["all",`All (${tasks.length})`],["pending","Pending"],["in-progress","In Progress"],["completed","Done"],["high","🔴 High"],["medium","🟡 Medium"],["low","🟢 Low"]].map(([v,l])=>(
                <button key={v} className={`filter-chip ${filter===v?"active":""}`} onClick={()=>setFilter(v)}>{l}</button>
              ))}
            </div>
          </div>

          {/* ── Task List ── */}
          <div className="card">
            {filtered.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">📝</div>
                <p>{tasks.length === 0 ? "No tasks yet — use the bar above to add one!" : "No tasks match this filter."}</p>
              </div>
            ) : (
              <div className="tasks-list">
                {filtered.map((task, i) => {
                  const due = task.dueDate ? fmtDue(task.dueDate) : null;
                  const sub = subjects.find(s => s.id === task.subjectId);
                  return (
                    <div
                      key={task.id}
                      className={`task-item ${task.status==="completed"?"completed":""} ${due?.overdue?"overdue-glow":""}`}
                      style={{animationDelay:`${i*0.04}s`}}
                    >
                      <div
                        className={`task-check ${task.status==="completed"?"done":task.status==="in-progress"?"inprog":""}`}
                        onClick={() => toggleStatus(task)}
                        title="Click to cycle status"
                      >
                        {task.status==="completed"   && "✓"}
                        {task.status==="in-progress" && <span style={{fontSize:8,color:"var(--cyan)"}}>●</span>}
                      </div>
                      <div className="task-body">
                        <div className="task-title">{task.title}</div>
                        <div className="task-meta">
                          <span className={`badge badge-${task.priority}`}>{task.priority}</span>
                          <span className={`badge badge-${task.status}`}>{task.status.replace("-"," ")}</span>
                          {sub && (
                            <span className="task-subject-tag" style={{background:`${sub.color}18`,color:sub.color}}>
                              {sub.icon} {sub.name}
                            </span>
                          )}
                          {due && <span className={`task-due ${due.overdue?"overdue":""}`}>📅 {due.label}</span>}
                          {task.notes && <span style={{fontSize:11,color:"var(--text3)"}}>· {task.notes}</span>}
                        </div>
                      </div>
                      <div className="task-actions">
                        <button
                          className="btn btn-ghost btn-icon btn-xs"
                          onClick={() => {
                            const next = task.status==="completed"?"pending":task.status==="pending"?"in-progress":"completed";
                            onUpdate(task.id,{status:next});
                          }}
                          title={task.status==="pending"?"Mark in-progress":task.status==="in-progress"?"Mark done":"Mark pending"}
                        >
                          {task.status==="pending"?"▶":task.status==="in-progress"?"✓":"↺"}
                        </button>
                        <button className="btn btn-danger btn-icon btn-xs" onClick={() => onDelete(task.id)} title="Delete">🗑</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>

      {/* ── Full Detail Modal ── */}
      {showModal && (
        <Modal title="Add Task with Details" onClose={() => setShowModal(false)}
          footer={<>
            <button className="btn btn-ghost" onClick={() => setShowModal(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving?"Saving…":"Add Task"}</button>
          </>}
        >
          <div className="form-group">
            <label className="form-label">Title *</label>
            <input
              className="form-input"
              placeholder="What needs to be done?"
              value={form.title}
              onChange={e=>setForm({...form,title:e.target.value})}
              autoFocus
            />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Subject * <span style={{fontWeight:400,color:"var(--text3)",fontSize:11}}>(type to search or create)</span></label>
              <SubjectCombobox
                subjects={subjects}
                value={form.subjectSel?.name || ""}
                onChange={sel => setForm({...form, subjectSel: sel})}
                placeholder="e.g. Mathematics, Biology…"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Priority</label>
              <select className="form-select" value={form.priority} onChange={e=>setForm({...form,priority:e.target.value})}>
                <option value="high">🔴 High</option>
                <option value="medium">🟡 Medium</option>
                <option value="low">🟢 Low</option>
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Due Date</label>
            <input type="date" className="form-input" value={form.dueDate} onChange={e=>setForm({...form,dueDate:e.target.value})} />
          </div>
          <div className="form-group">
            <label className="form-label">Notes <span style={{color:"var(--text3)",fontWeight:400}}>(optional)</span></label>
            <textarea className="form-textarea" placeholder="Any extra details…" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} />
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────
   SESSIONS PAGE
───────────────────────────────────────── */
function SessionsPage({ sessions, subjects, onAdd, onDelete, toast }) {
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ subjectId:"", duration:60, date:"", notes:"" });
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!form.subjectId || !form.duration) { toast("Subject and duration required","error","⚠️"); return; }
    setSaving(true);
    await onAdd({ ...form, date: form.date ? new Date(form.date).toISOString() : new Date().toISOString() });
    setSaving(false);
    setShowModal(false);
    setForm({ subjectId:"", duration:60, date:"", notes:"" });
  };

  const grouped = sessions.reduce((acc, s) => {
    const day = new Date(s.date).toDateString();
    if (!acc[day]) acc[day] = [];
    acc[day].push(s);
    return acc;
  }, {});

  return (
    <div className="page">
      <div className="section-hd">
        <h2><span>📖</span> Study Sessions</h2>
        <button className="btn btn-primary btn-sm" onClick={() => setShowModal(true)}>+ Log Session</button>
      </div>

      {Object.entries(grouped).length === 0 ? (
        <div className="card"><div className="empty-state"><div className="empty-icon">📖</div><p>No sessions logged yet</p></div></div>
      ) : (
        Object.entries(grouped).map(([day, daySessions]) => (
          <div key={day}>
            <div style={{fontSize:12,fontWeight:700,color:"var(--text3)",textTransform:"uppercase",letterSpacing:".8px",marginBottom:8,display:"flex",alignItems:"center",gap:8}}>
              <span>{day}</span>
              <span style={{color:"var(--text3)",fontWeight:400}}>·</span>
              <span style={{color:"var(--cyan)"}}>
                {fmtDuration(daySessions.reduce((a,s)=>a+s.duration,0))}
              </span>
            </div>
            <div className="card" style={{marginBottom:16}}>
              <div className="session-list">
                {daySessions.map((s, i) => {
                  const sub = subjects.find(x => x.id === s.subjectId);
                  return (
                    <div key={s.id} className="session-item" style={{animationDelay:`${i*0.05}s`}}>
                      <div className="session-icon" style={{background:sub?`${sub.color}18`:"rgba(255,255,255,.06)"}}>
                        {sub?.icon || "📚"}
                      </div>
                      <div className="session-info">
                        <div className="session-subject">{sub?.name || "Unknown"}</div>
                        <div className="session-date">
                          {new Date(s.date).toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit"})}
                          {s.notes && <span style={{marginLeft:8,color:"var(--text3)"}}>· {s.notes}</span>}
                        </div>
                      </div>
                      <div className="session-dur">{fmtDuration(s.duration)}</div>
                      <button className="btn btn-danger btn-icon btn-xs" onClick={() => onDelete(s.id)} title="Delete">🗑</button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ))
      )}

      {showModal && (
        <Modal title="Log Study Session" onClose={() => setShowModal(false)}
          footer={<>
            <button className="btn btn-ghost" onClick={() => setShowModal(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving?"Saving…":"Log Session"}</button>
          </>}
        >
          <div className="form-group">
            <label className="form-label">Subject</label>
            <select className="form-select" value={form.subjectId} onChange={e=>setForm({...form,subjectId:e.target.value})}>
              <option value="">Select…</option>
              {subjects.map(s=><option key={s.id} value={s.id}>{s.icon} {s.name}</option>)}
            </select>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Duration (minutes)</label>
              <input type="number" className="form-input" min={1} max={480} value={form.duration} onChange={e=>setForm({...form,duration:Number(e.target.value)})} />
            </div>
            <div className="form-group">
              <label className="form-label">Date & Time</label>
              <input type="datetime-local" className="form-input" value={form.date} onChange={e=>setForm({...form,date:e.target.value})} />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Notes (optional)</label>
            <textarea className="form-textarea" placeholder="What did you cover?" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} />
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────
   GOALS PAGE
───────────────────────────────────────── */
function GoalsPage({ goals, onAdd, onUpdate, onDelete, toast }) {
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ title:"", deadline:"" });
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!form.title.trim()) { toast("Goal title required","error","⚠️"); return; }
    setSaving(true);
    await onAdd({ ...form, deadline: form.deadline ? new Date(form.deadline).toISOString() : null });
    setSaving(false);
    setShowModal(false);
    setForm({ title:"", deadline:"" });
  };

  const active = goals.filter(g => !g.completed);
  const done = goals.filter(g => g.completed);

  return (
    <div className="page">
      <div className="section-hd">
        <h2><span>🎯</span> Goals</h2>
        <button className="btn btn-primary btn-sm" onClick={() => setShowModal(true)}>+ Add Goal</button>
      </div>

      {active.length > 0 && (
        <div>
          <div style={{fontSize:12,fontWeight:700,color:"var(--text3)",textTransform:"uppercase",letterSpacing:".8px",marginBottom:10}}>Active Goals</div>
          <div className="card">
            <div className="goals-list">
              {active.map((g,i) => {
                const due = g.deadline ? fmtDue(g.deadline) : null;
                return (
                  <div key={g.id} className="goal-item" style={{animationDelay:`${i*0.06}s`}}>
                    <div className="goal-icon active"><span style={{fontSize:18}}>🎯</span></div>
                    <div className="goal-info">
                      <div className="goal-title">{g.title}</div>
                      {g.deadline && <div className="goal-deadline">📅 Deadline: {fmtDate(g.deadline)}{due && <span style={{color:due.overdue?"var(--rose)":"var(--text3)",marginLeft:6}}>({due.label})</span>}</div>}
                    </div>
                    <div style={{display:"flex",gap:6}}>
                      <button className="btn btn-sm" style={{background:"rgba(52,211,153,.1)",color:"var(--emerald)",border:"1px solid rgba(52,211,153,.2)"}}
                        onClick={() => onUpdate(g.id, { completed: true })}>✓ Done</button>
                      <button className="btn btn-danger btn-icon btn-xs" onClick={() => onDelete(g.id)}>🗑</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {done.length > 0 && (
        <div>
          <div style={{fontSize:12,fontWeight:700,color:"var(--text3)",textTransform:"uppercase",letterSpacing:".8px",marginBottom:10}}>Completed</div>
          <div className="card">
            <div className="goals-list">
              {done.map(g => (
                <div key={g.id} className="goal-item done">
                  <div className="goal-icon done"><span style={{fontSize:18}}>✅</span></div>
                  <div className="goal-info">
                    <div className="goal-title">{g.title}</div>
                  </div>
                  <button className="btn btn-ghost btn-xs" onClick={() => onUpdate(g.id,{completed:false})}>Undo</button>
                  <button className="btn btn-danger btn-icon btn-xs" onClick={() => onDelete(g.id)}>🗑</button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {goals.length === 0 && (
        <div className="card"><div className="empty-state"><div className="empty-icon">🎯</div><p>No goals yet. Set one!</p></div></div>
      )}

      {showModal && (
        <Modal title="Add Goal" onClose={() => setShowModal(false)}
          footer={<>
            <button className="btn btn-ghost" onClick={() => setShowModal(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving?"Saving…":"Add Goal"}</button>
          </>}
        >
          <div className="form-group">
            <label className="form-label">Goal Title</label>
            <input className="form-input" placeholder="e.g. Score 90% in Math exam" value={form.title} onChange={e=>setForm({...form,title:e.target.value})} />
          </div>
          <div className="form-group">
            <label className="form-label">Deadline (optional)</label>
            <input type="date" className="form-input" value={form.deadline} onChange={e=>setForm({...form,deadline:e.target.value})} />
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────
   DASHBOARD PAGE
───────────────────────────────────────── */
function Dashboard({ stats, subjects, tasks, sessions }) {
  if (!stats) return (
    <div className="page" style={{alignItems:"center",justifyContent:"center",minHeight:"60vh"}}>
      <div className="spinner" style={{width:40,height:40}} />
    </div>
  );

  const overdueTasks = tasks.filter(t => t.dueDate && new Date(t.dueDate) < new Date() && t.status !== "completed");
  const todayTasks   = tasks.filter(t => t.dueDate && new Date(t.dueDate).toDateString() === new Date().toDateString() && t.status !== "completed");
  const recentSessions = sessions.slice(0,5);

  return (
    <div className="page">
      {/* Stats */}
      <div className="stat-grid">
        <div className="stat-card cyan" style={{animationDelay:"0s"}}>
          <div className="stat-top">
            <div className="stat-icon cyan">📘</div>
            <span className="stat-trend up">↑ Active</span>
          </div>
          <div>
            <div className="stat-val">{stats.totalStudyHours}h</div>
            <div className="stat-lbl">Total Study Hours</div>
            <div className="stat-sub">{stats.totalSessions} sessions logged</div>
          </div>
        </div>
        <div className="stat-card emerald" style={{animationDelay:".05s"}}>
          <div className="stat-top">
            <div className="stat-icon emerald">✅</div>
            <span className="stat-trend up">{stats.completionRate}%</span>
          </div>
          <div>
            <div className="stat-val">{stats.completedTasks}</div>
            <div className="stat-lbl">Tasks Completed</div>
            <div className="stat-sub">{stats.pendingTasks} pending · {stats.inProgressTasks} in progress</div>
          </div>
          <div className="stat-bar-track">
            <div className="stat-bar-fill" style={{width:`${stats.completionRate}%`, background:"var(--grad-emerald)", "--w":`${stats.completionRate}%`}} />
          </div>
        </div>
        <div className="stat-card amber" style={{animationDelay:".1s"}}>
          <div className="stat-top">
            <div className="stat-icon amber">🔥</div>
            <span className="stat-trend neutral">streak</span>
          </div>
          <div>
            <div className="stat-val">{stats.streak}</div>
            <div className="stat-lbl">Day Streak</div>
            <div className="stat-sub">Keep it going!</div>
          </div>
        </div>
        <div className={`stat-card ${stats.overdueTasks > 0 ? "rose" : "emerald"}`} style={{animationDelay:".15s"}}>
          <div className="stat-top">
            <div className={`stat-icon ${stats.overdueTasks > 0 ? "rose" : "emerald"}`}>
              {stats.overdueTasks > 0 ? "⚠️" : "🎯"}
            </div>
            <span className={`stat-trend ${stats.overdueTasks > 0 ? "down" : "up"}`}>
              {stats.overdueTasks > 0 ? `${stats.overdueTasks} overdue` : "On track"}
            </span>
          </div>
          <div>
            <div className="stat-val">{stats.goalsCompleted}/{stats.totalGoals}</div>
            <div className="stat-lbl">Goals Achieved</div>
            <div className="stat-sub">{stats.overdueTasks} overdue tasks</div>
          </div>
        </div>
      </div>

      {/* Chart + Subject Progress */}
      <div className="two-col">
        <div className="card">
          <div className="card-hd">
            <h3>📊 Weekly Overview</h3>
            <span style={{fontSize:11,color:"var(--text3)"}}>{new Date().toLocaleDateString("en-US",{month:"long",year:"numeric"})}</span>
          </div>
          <WeekChart data={stats.weeklyData} />
        </div>
        <div className="card">
          <div className="card-hd"><h3>📚 Subject Progress</h3></div>
          <div className="subject-list">
            {(stats.subjectStats || []).map(sub => (
              <div key={sub.id} className="subject-row">
                <span style={{fontSize:18}}>{sub.icon}</span>
                <div className="subject-info">
                  <div className="subject-name">{sub.name}</div>
                  <div className="subject-meta">{sub.totalHours}h / {sub.targetHours}h</div>
                </div>
                <div className="subject-prog">
                  <div className="prog-row">
                    <span></span>
                    <span className="prog-pct" style={{color:sub.color}}>{sub.progress}%</span>
                  </div>
                  <div className="prog-track">
                    <div className="prog-fill" style={{width:`${sub.progress}%`, background:sub.color}} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Today Tasks + Recent Sessions */}
      <div className="two-col">
        <div className="card">
          <div className="card-hd">
            <h3>📋 Today's Tasks</h3>
            <span style={{fontSize:12,color:"var(--text3)"}}>{todayTasks.length} due today</span>
          </div>
          {todayTasks.length === 0 && overdueTasks.length === 0 ? (
            <div className="empty-state"><div className="empty-icon">🎉</div><p>All clear for today!</p></div>
          ) : (
            <div className="tasks-list">
              {[...overdueTasks.slice(0,3), ...todayTasks.slice(0,3)].slice(0,5).map(task => {
                const due = task.dueDate ? fmtDue(task.dueDate) : null;
                const sub = subjects.find(s => s.id === task.subjectId);
                return (
                  <div key={task.id} className={`task-item ${due?.overdue?"overdue-glow":""}`}>
                    <div className="task-check" style={{borderColor:due?.overdue?"var(--rose)":"var(--border2)"}} />
                    <div className="task-body">
                      <div className="task-title">{task.title}</div>
                      <div className="task-meta">
                        <span className={`badge badge-${task.priority}`}>{task.priority}</span>
                        {sub && <span className="task-subject-tag" style={{background:`${sub.color}18`,color:sub.color}}>{sub.icon} {sub.name}</span>}
                        {due && <span className={`task-due ${due.overdue?"overdue":""}`}>📅 {due.label}</span>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <div className="card">
          <div className="card-hd"><h3>⏱ Recent Sessions</h3></div>
          {recentSessions.length === 0 ? (
            <div className="empty-state"><div className="empty-icon">📖</div><p>No sessions yet</p></div>
          ) : (
            <div className="session-list">
              {recentSessions.map(s => {
                const sub = subjects.find(x => x.id === s.subjectId);
                return (
                  <div key={s.id} className="session-item">
                    <div className="session-icon" style={{background:sub?`${sub.color}18`:"rgba(255,255,255,.06)"}}>
                      {sub?.icon || "📚"}
                    </div>
                    <div className="session-info">
                      <div className="session-subject">{sub?.name || "Unknown"}</div>
                      <div className="session-date">{fmtDate(s.date)}</div>
                    </div>
                    <div className="session-dur">{fmtDuration(s.duration)}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   MAIN APP
───────────────────────────────────────── */
export default function App() {
  // ── Auth state ──
  const [currentUser, setCurrentUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem("sp_user")); } catch { return null; }
  });

  // ── App state ──
  const [page, setPage]       = useState("dashboard");
  const [subjects, setSubjects] = useState([]);
  const [tasks, setTasks]       = useState([]);
  const [sessions, setSessions] = useState([]);
  const [goals, setGoals]       = useState([]);
  const [stats, setStats]       = useState(null);
  const [toasts, setToasts]     = useState([]);
  const [loading, setLoading]   = useState(false);

  const toast = useCallback((msg, type="success", icon="✅") => {
    const id = Date.now();
    setToasts(t => [...t, { id, msg, type, icon }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3000);
  }, []);

  const fetchAll = useCallback(async () => {
    if (!localStorage.getItem("sp_token")) return;
    setLoading(true);
    try {
      const [sub, tsk, ses, gls, st] = await Promise.all([
        api.getSubjects(), api.getTasks(), api.getSessions(),
        api.getGoals(), api.getStats(),
      ]);
      setSubjects(sub); setTasks(tsk); setSessions(ses); setGoals(gls); setStats(st);
    } catch (err) {
      if (err?.response?.status === 401) handleLogout();
      else toast("Could not connect to backend","error","❌");
    } finally { setLoading(false); }
  }, [toast]);

  useEffect(() => { if (currentUser) fetchAll(); }, [currentUser]);

  /* ── Auth handlers ── */
  const handleAuth = (user) => {
    setCurrentUser(user);
    setPage("dashboard");
  };

  const handleLogout = () => {
    localStorage.removeItem("sp_token");
    localStorage.removeItem("sp_user");
    setCurrentUser(null);
    setSubjects([]); setTasks([]); setSessions([]); setGoals([]); setStats(null);
    setPage("dashboard");
  };

  /* ── Subject handlers ── */
  const handleAddSubject = async (data) => {
    try { const s = await api.addSubject(data); setSubjects(p => [...p, s]); await fetchAll(); toast(`Subject "${s.name}" added`); }
    catch { toast("Failed to add subject","error","❌"); }
  };
  const handleUpdateSubject = async (id, data) => {
    try { const s = await api.updateSubject(id, data); setSubjects(p => p.map(x => x.id===id ? s : x)); await fetchAll(); toast(`Subject "${s.name}" updated`); }
    catch { toast("Failed to update subject","error","❌"); }
  };
  const handleDeleteSubject = async (id) => {
    try { await api.deleteSubject(id); await fetchAll(); toast("Subject deleted"); }
    catch { toast("Failed to delete subject","error","❌"); }
  };

  /* ── Task handlers ── */
  const handleAddTask = async (data) => {
    try { const t = await api.addTask(data); setTasks(p => [t, ...p]); toast("Task added ✅"); }
    catch { toast("Failed to add task","error","❌"); }
  };
  const handleUpdateTask = async (id, data) => {
    try { const t = await api.updateTask(id, data); setTasks(p => p.map(x => x.id===id ? t : x)); if (data.status) toast(`Status → ${data.status}`,"success","🔄"); }
    catch { toast("Failed to update task","error","❌"); }
  };
  const handleDeleteTask = async (id) => {
    try { await api.deleteTask(id); setTasks(p => p.filter(x => x.id!==id)); toast("Task deleted"); }
    catch { toast("Failed to delete task","error","❌"); }
  };

  /* ── Session handlers ── */
  const handleAddSession = async (data) => {
    try { const s = await api.addSession(data); setSessions(p => [s, ...p]); await fetchAll(); toast(`Session logged: ${fmtDuration(data.duration)}`); }
    catch { toast("Failed to log session","error","❌"); }
  };
  const handleDeleteSession = async (id) => {
    try { await api.deleteSession(id); setSessions(p => p.filter(x => x.id!==id)); await fetchAll(); toast("Session removed"); }
    catch { toast("Failed to delete session","error","❌"); }
  };

  /* ── Goal handlers ── */
  const handleAddGoal = async (data) => {
    try { const g = await api.addGoal(data); setGoals(p => [...p, g]); await fetchAll(); toast("Goal added 🎯"); }
    catch { toast("Failed to add goal","error","❌"); }
  };
  const handleUpdateGoal = async (id, data) => {
    try { const g = await api.updateGoal(id, data); setGoals(p => p.map(x => x.id===id ? g : x)); await fetchAll(); if (data.completed) toast("Goal completed! 🎉","success","🎉"); }
    catch { toast("Failed to update goal","error","❌"); }
  };
  const handleDeleteGoal = async (id) => {
    try { await api.deleteGoal(id); setGoals(p => p.filter(x => x.id!==id)); await fetchAll(); toast("Goal deleted"); }
    catch { toast("Failed to delete goal","error","❌"); }
  };

  /* ── Show auth page if not logged in ── */
  if (!currentUser) {
    return (
      <>
        <AuthPage onAuth={handleAuth} />
        <Toast toasts={toasts} />
      </>
    );
  }

  const overdueCnt = tasks.filter(t => t.dueDate && new Date(t.dueDate)<new Date() && t.status!=="completed").length;
  const pendingCnt = tasks.filter(t => t.status==="pending").length;
  const avatarLetter = (currentUser.name || "U")[0].toUpperCase();

  const NAV = [
    { id:"dashboard",  icon:"⬡",  label:"Dashboard" },
    { id:"tasks",      icon:"✅",  label:"Tasks",    badge: pendingCnt || null },
    { id:"sessions",   icon:"📖",  label:"Sessions" },
    { id:"goals",      icon:"🎯",  label:"Goals" },
    { id:"subjects",   icon:"📚",  label:"Subjects" },
    { id:"timer",      icon:"⏱",  label:"Focus Timer" },
  ];

  return (
    <div className="app-shell">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-icon">📚</div>
          <div>
            <div className="brand-name">StudyPlan</div>
            <div className="brand-sub">Your study companion</div>
          </div>
        </div>
        <nav className="sidebar-nav">
          <div className="nav-section-label">Navigation</div>
          {NAV.map(n => (
            <div key={n.id} className={`nav-item ${page===n.id?"active":""}`} onClick={() => setPage(n.id)}>
              <span className="nav-icon">{n.icon}</span>
              <span>{n.label}</span>
              {n.badge ? <span className="nav-badge">{n.badge}</span> : null}
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="user-avatar">{avatarLetter}</div>
          <div className="user-info">
            <div className="user-name">{currentUser.name}</div>
            <div className="user-role">{currentUser.email}</div>
          </div>
          <button
            onClick={handleLogout}
            title="Sign out"
            style={{
              background:"none", border:"none", cursor:"pointer",
              fontSize:16, color:"var(--text3)", flexShrink:0,
              padding:"4px", borderRadius:6, transition:"color .15s"
            }}
            onMouseOver={e=>e.currentTarget.style.color="var(--rose)"}
            onMouseOut={e=>e.currentTarget.style.color="var(--text3)"}
          >⏻</button>
        </div>
      </aside>

      {/* Main content */}
      <main className="main">
        <header className="topbar">
          <div className="topbar-left">
            <h1>{PAGE_LABELS[page] || "StudyPlan"}</h1>
            <p>{new Date().toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric"})}</p>
          </div>
          <div className="topbar-right">
            {stats?.streak > 0 && (
              <div className="streak-badge">🔥 {stats.streak}-day streak</div>
            )}
            {overdueCnt > 0 && (
              <div className="streak-badge" style={{background:"rgba(251,113,133,.1)",borderColor:"rgba(251,113,133,.25)",color:"var(--rose)"}}>
                ⚠️ {overdueCnt} overdue
              </div>
            )}
            <button className="btn btn-ghost btn-sm" onClick={fetchAll}>↺ Refresh</button>
            <button
              className="btn btn-ghost btn-sm"
              onClick={handleLogout}
              style={{color:"var(--rose)",borderColor:"rgba(251,113,133,.2)"}}
            >⏻ Logout</button>
          </div>
        </header>

        {loading ? (
          <div style={{display:"flex",alignItems:"center",justifyContent:"center",minHeight:"60vh",flexDirection:"column",gap:16}}>
            <div className="spinner" style={{width:40,height:40}} />
            <span style={{color:"var(--text3)",fontSize:13}}>Loading your data…</span>
          </div>
        ) : (
          <>
            {page === "dashboard" && <Dashboard stats={stats} subjects={subjects} tasks={tasks} sessions={sessions} />}
            {page === "tasks"     && <TasksPage tasks={tasks} subjects={subjects} onAdd={handleAddTask} onUpdate={handleUpdateTask} onDelete={handleDeleteTask} onAddSubject={handleAddSubject} toast={toast} />}
            {page === "sessions"  && <SessionsPage sessions={sessions} subjects={subjects} onAdd={handleAddSession} onDelete={handleDeleteSession} toast={toast} />}
            {page === "goals"     && <GoalsPage goals={goals} onAdd={handleAddGoal} onUpdate={handleUpdateGoal} onDelete={handleDeleteGoal} toast={toast} />}
            {page === "subjects"  && <SubjectsPage subjects={subjects} stats={stats} onAdd={handleAddSubject} onUpdate={handleUpdateSubject} onDelete={handleDeleteSubject} toast={toast} />}
            {page === "timer"     && <FocusTimer subjects={subjects} onSessionSave={handleAddSession} toast={toast} />}
          </>
        )}
      </main>

      <Toast toasts={toasts} />
    </div>
  );
}