require("dotenv").config();
const express  = require("express");
const cors     = require("cors");
const bcrypt   = require("bcryptjs");
const jwt      = require("jsonwebtoken");
const { v4: uuidv4 } = require("uuid");

const app = express();
app.use(cors());
app.use(express.json());

const PORT       = process.env.PORT       || 5000;
const JWT_SECRET = process.env.JWT_SECRET || "studyplan_secret";

/* ════════════════════════════════════════
   IN-MEMORY STORE  (per-user data)
════════════════════════════════════════ */
let users    = [];  // { id, name, email, passwordHash, createdAt }
let subjects = {};  // { [userId]: [...] }
let tasks    = {};  // { [userId]: [...] }
let sessions = {};  // { [userId]: [...] }
let goals    = {};  // { [userId]: [...] }

/* ── helpers ── */
const getU  = (uid, store) => store[uid] || [];
const setU  = (uid, store, val) => { store[uid] = val; };
const findById    = (arr, id) => arr.find(x => x.id === id);
const removeById  = (arr, id) => arr.filter(x => x.id !== id);

/* ════════════════════════════════════════
   JWT MIDDLEWARE
════════════════════════════════════════ */
function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const token  = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "No token provided" });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

/* ════════════════════════════════════════
   AUTH ROUTES
════════════════════════════════════════ */

// REGISTER
app.post("/api/auth/register", async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password)
    return res.status(400).json({ error: "name, email and password are required" });
  if (password.length < 6)
    return res.status(400).json({ error: "Password must be at least 6 characters" });
  if (users.find(u => u.email.toLowerCase() === email.toLowerCase()))
    return res.status(409).json({ error: "Email already registered" });

  const passwordHash = await bcrypt.hash(password, 10);
  const user = { id: uuidv4(), name: name.trim(), email: email.toLowerCase().trim(), passwordHash, createdAt: new Date().toISOString() };
  users.push(user);

  // Initialise empty stores for this user
  subjects[user.id] = [];
  tasks[user.id]    = [];
  sessions[user.id] = [];
  goals[user.id]    = [];

  const token = jwt.sign({ id: user.id, name: user.name, email: user.email }, JWT_SECRET, { expiresIn: "7d" });
  res.status(201).json({ token, user: { id: user.id, name: user.name, email: user.email } });
});

// LOGIN
app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password)
    return res.status(400).json({ error: "email and password are required" });

  const user = users.find(u => u.email === email.toLowerCase().trim());
  if (!user) return res.status(401).json({ error: "Invalid email or password" });

  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) return res.status(401).json({ error: "Invalid email or password" });

  const token = jwt.sign({ id: user.id, name: user.name, email: user.email }, JWT_SECRET, { expiresIn: "7d" });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
});

// ME
app.get("/api/auth/me", auth, (req, res) => {
  const user = findById(users, req.user.id);
  if (!user) return res.status(404).json({ error: "User not found" });
  res.json({ id: user.id, name: user.name, email: user.email });
});

/* ════════════════════════════════════════
   SUBJECTS
════════════════════════════════════════ */
app.get("/api/subjects", auth, (req, res) => {
  res.json(getU(req.user.id, subjects));
});

app.post("/api/subjects", auth, (req, res) => {
  const { name, color, icon, targetHours } = req.body;
  if (!name) return res.status(400).json({ error: "name is required" });
  const sub = { id: uuidv4(), name: name.trim(), color: color || "#6366f1", icon: icon || "📚", totalHours: 0, targetHours: targetHours || 10 };
  subjects[req.user.id] = [...getU(req.user.id, subjects), sub];
  res.status(201).json(sub);
});

app.put("/api/subjects/:id", auth, (req, res) => {
  const uid = req.user.id;
  const idx = getU(uid, subjects).findIndex(s => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Not found" });
  subjects[uid][idx] = { ...subjects[uid][idx], ...req.body, id: subjects[uid][idx].id };
  res.json(subjects[uid][idx]);
});

app.delete("/api/subjects/:id", auth, (req, res) => {
  const uid = req.user.id;
  if (!findById(getU(uid, subjects), req.params.id)) return res.status(404).json({ error: "Not found" });
  subjects[uid] = removeById(subjects[uid], req.params.id);
  tasks[uid]    = (tasks[uid] || []).filter(t => t.subjectId !== req.params.id);
  sessions[uid] = (sessions[uid] || []).filter(s => s.subjectId !== req.params.id);
  res.json({ message: "Deleted" });
});

/* ════════════════════════════════════════
   TASKS
════════════════════════════════════════ */
app.get("/api/tasks", auth, (req, res) => {
  const uid = req.user.id;
  const { subjectId, status } = req.query;
  let result = getU(uid, tasks);
  if (subjectId) result = result.filter(t => t.subjectId === subjectId);
  if (status)    result = result.filter(t => t.status === status);
  result = result.map(t => ({ ...t, subject: findById(getU(uid, subjects), t.subjectId) || null }));
  res.json(result);
});

app.post("/api/tasks", auth, (req, res) => {
  const uid = req.user.id;
  const { subjectId, title, priority, dueDate, notes } = req.body;
  if (!title || !subjectId) return res.status(400).json({ error: "title and subjectId required" });
  const task = { id: uuidv4(), subjectId, title: title.trim(), priority: priority || "medium", status: "pending", dueDate: dueDate || null, notes: notes || "", createdAt: new Date().toISOString() };
  tasks[uid] = [task, ...getU(uid, tasks)];
  res.status(201).json({ ...task, subject: findById(getU(uid, subjects), subjectId) || null });
});

app.put("/api/tasks/:id", auth, (req, res) => {
  const uid = req.user.id;
  const idx = getU(uid, tasks).findIndex(t => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Not found" });
  tasks[uid][idx] = { ...tasks[uid][idx], ...req.body, id: tasks[uid][idx].id };
  res.json({ ...tasks[uid][idx], subject: findById(getU(uid, subjects), tasks[uid][idx].subjectId) || null });
});

app.delete("/api/tasks/:id", auth, (req, res) => {
  const uid = req.user.id;
  if (!findById(getU(uid, tasks), req.params.id)) return res.status(404).json({ error: "Not found" });
  tasks[uid] = removeById(tasks[uid], req.params.id);
  res.json({ message: "Deleted" });
});

/* ════════════════════════════════════════
   SESSIONS
════════════════════════════════════════ */
app.get("/api/sessions", auth, (req, res) => {
  const uid = req.user.id;
  const { subjectId } = req.query;
  let result = getU(uid, sessions);
  if (subjectId) result = result.filter(s => s.subjectId === subjectId);
  result = result
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .map(s => ({ ...s, subject: findById(getU(uid, subjects), s.subjectId) || null }));
  res.json(result);
});

app.post("/api/sessions", auth, (req, res) => {
  const uid = req.user.id;
  const { subjectId, duration, date, notes } = req.body;
  if (!subjectId || !duration) return res.status(400).json({ error: "subjectId and duration required" });
  const session = { id: uuidv4(), subjectId, duration: Number(duration), date: date || new Date().toISOString(), notes: notes || "" };
  sessions[uid] = [session, ...getU(uid, sessions)];
  // Update subject total hours
  const subs = subjects[uid] || [];
  const idx = subs.findIndex(s => s.id === subjectId);
  if (idx !== -1) subs[idx].totalHours = Math.round((subs[idx].totalHours + Number(duration) / 60) * 10) / 10;
  res.status(201).json({ ...session, subject: findById(subs, subjectId) || null });
});

app.delete("/api/sessions/:id", auth, (req, res) => {
  const uid = req.user.id;
  const session = findById(getU(uid, sessions), req.params.id);
  if (!session) return res.status(404).json({ error: "Not found" });
  const subs = subjects[uid] || [];
  const idx = subs.findIndex(s => s.id === session.subjectId);
  if (idx !== -1) subs[idx].totalHours = Math.max(0, Math.round((subs[idx].totalHours - session.duration / 60) * 10) / 10);
  sessions[uid] = removeById(sessions[uid], req.params.id);
  res.json({ message: "Deleted" });
});

/* ════════════════════════════════════════
   GOALS
════════════════════════════════════════ */
app.get("/api/goals", auth, (req, res) => res.json(getU(req.user.id, goals)));

app.post("/api/goals", auth, (req, res) => {
  const { title, deadline } = req.body;
  if (!title) return res.status(400).json({ error: "title required" });
  const goal = { id: uuidv4(), title: title.trim(), deadline: deadline || null, completed: false, createdAt: new Date().toISOString() };
  goals[req.user.id] = [...getU(req.user.id, goals), goal];
  res.status(201).json(goal);
});

app.put("/api/goals/:id", auth, (req, res) => {
  const uid = req.user.id;
  const idx = getU(uid, goals).findIndex(g => g.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Not found" });
  goals[uid][idx] = { ...goals[uid][idx], ...req.body, id: goals[uid][idx].id };
  res.json(goals[uid][idx]);
});

app.delete("/api/goals/:id", auth, (req, res) => {
  const uid = req.user.id;
  if (!findById(getU(uid, goals), req.params.id)) return res.status(404).json({ error: "Not found" });
  goals[uid] = removeById(goals[uid], req.params.id);
  res.json({ message: "Deleted" });
});

/* ════════════════════════════════════════
   STATS
════════════════════════════════════════ */
app.get("/api/stats", auth, (req, res) => {
  const uid = req.user.id;
  const userSubs = getU(uid, subjects);
  const userTasks = getU(uid, tasks);
  const userSessions = getU(uid, sessions);
  const userGoals = getU(uid, goals);

  const totalStudyHours = Math.round(userSessions.reduce((acc, s) => acc + s.duration / 60, 0) * 10) / 10;
  const completedTasks  = userTasks.filter(t => t.status === "completed").length;
  const pendingTasks    = userTasks.filter(t => t.status === "pending").length;
  const inProgressTasks = userTasks.filter(t => t.status === "in-progress").length;

  const weeklyData = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(); day.setDate(day.getDate() - (6 - i));
    const dayStr = day.toDateString();
    const mins = userSessions.filter(s => new Date(s.date).toDateString() === dayStr).reduce((acc, s) => acc + s.duration, 0);
    return { day: day.toLocaleDateString("en-US", { weekday: "short" }), hours: Math.round((mins / 60) * 10) / 10 };
  });

  const subjectStats = userSubs.map(sub => ({
    id: sub.id, name: sub.name, color: sub.color, icon: sub.icon,
    totalHours: sub.totalHours, targetHours: sub.targetHours,
    progress: sub.targetHours > 0 ? Math.min(100, Math.round((sub.totalHours / sub.targetHours) * 100)) : 0,
    taskCount: userTasks.filter(t => t.subjectId === sub.id).length,
    sessionCount: userSessions.filter(s => s.subjectId === sub.id).length,
  }));

  const studyDays = [...new Set(userSessions.map(s => new Date(s.date).toDateString()))];
  let streak = 0;
  for (let i = 0; i < 30; i++) {
    const d = new Date(); d.setDate(d.getDate() - i);
    if (studyDays.includes(d.toDateString())) streak++;
    else break;
  }

  const now = new Date();
  const overdueTasks = userTasks.filter(t => t.dueDate && new Date(t.dueDate) < now && t.status !== "completed").length;

  res.json({
    totalStudyHours, totalTasks: userTasks.length,
    completedTasks, pendingTasks, inProgressTasks,
    completionRate: userTasks.length ? Math.round((completedTasks / userTasks.length) * 100) : 0,
    weeklyData, subjectStats, streak, overdueTasks,
    totalSessions: userSessions.length,
    goalsCompleted: userGoals.filter(g => g.completed).length,
    totalGoals: userGoals.length,
  });
});

/* ════════════════════════════════════════
   MISC
════════════════════════════════════════ */
app.get("/api/health", (req, res) => res.json({ status: "ok", timestamp: new Date().toISOString() }));
app.get("/", (req, res) => res.send("📚 StudyPlan API — with Auth"));

app.listen(PORT, () => console.log(`📚 StudyPlan API → http://localhost:${PORT}`));