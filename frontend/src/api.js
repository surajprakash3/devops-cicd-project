import axios from "axios";

const BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

const api = axios.create({ baseURL: BASE });

// Attach JWT token from localStorage on every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("sp_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Auth
export const register = (data)    => api.post("/api/auth/register", data).then(r => r.data);
export const login    = (data)    => api.post("/api/auth/login",    data).then(r => r.data);
export const getMe    = ()        => api.get("/api/auth/me").then(r => r.data);

// Subjects
export const getSubjects   = ()       => api.get("/api/subjects").then(r => r.data);
export const addSubject    = (data)   => api.post("/api/subjects", data).then(r => r.data);
export const updateSubject = (id, d)  => api.put(`/api/subjects/${id}`, d).then(r => r.data);
export const deleteSubject = (id)     => api.delete(`/api/subjects/${id}`).then(r => r.data);

// Tasks
export const getTasks    = (params) => api.get("/api/tasks", { params }).then(r => r.data);
export const addTask     = (data)   => api.post("/api/tasks", data).then(r => r.data);
export const updateTask  = (id, d)  => api.put(`/api/tasks/${id}`, d).then(r => r.data);
export const deleteTask  = (id)     => api.delete(`/api/tasks/${id}`).then(r => r.data);

// Sessions
export const getSessions   = (params) => api.get("/api/sessions", { params }).then(r => r.data);
export const addSession    = (data)   => api.post("/api/sessions", data).then(r => r.data);
export const deleteSession = (id)     => api.delete(`/api/sessions/${id}`).then(r => r.data);

// Goals
export const getGoals   = ()      => api.get("/api/goals").then(r => r.data);
export const addGoal    = (data)  => api.post("/api/goals", data).then(r => r.data);
export const updateGoal = (id, d) => api.put(`/api/goals/${id}`, d).then(r => r.data);
export const deleteGoal = (id)    => api.delete(`/api/goals/${id}`).then(r => r.data);

// Stats
export const getStats = () => api.get("/api/stats").then(r => r.data);
