// Zero-dependency JSON-file datastore.
// Swap this module for a real DB (Postgres/Mongo) later without touching routes —
// every function here is the only place that touches storage.

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const LEADS_FILE = path.join(DATA_DIR, 'leads.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(LEADS_FILE)) fs.writeFileSync(LEADS_FILE, '[]');
  if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, '[]');
}

function readJSON(file) {
  ensureStore();
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8') || '[]');
  } catch {
    return [];
  }
}

function writeJSON(file, data) {
  ensureStore();
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

// ---------- Leads ----------

function listLeads() {
  return readJSON(LEADS_FILE).sort((a, b) => b.createdAt - a.createdAt);
}

function addLead(lead) {
  const leads = readJSON(LEADS_FILE);
  const record = {
    id: 'L' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase(),
    status: 'new', // new | contacted | quoted | scheduled | completed | lost
    createdAt: Date.now(),
    ...lead,
  };
  leads.push(record);
  writeJSON(LEADS_FILE, leads);
  return record;
}

function updateLeadStatus(id, status) {
  const leads = readJSON(LEADS_FILE);
  const idx = leads.findIndex((l) => l.id === id);
  if (idx === -1) return null;
  leads[idx].status = status;
  leads[idx].updatedAt = Date.now();
  writeJSON(LEADS_FILE, leads);
  return leads[idx];
}

function deleteLead(id) {
  const leads = readJSON(LEADS_FILE);
  const next = leads.filter((l) => l.id !== id);
  writeJSON(LEADS_FILE, next);
  return next.length !== leads.length;
}

// ---------- Users (admin) ----------

function listUsers() {
  return readJSON(USERS_FILE);
}

function findUserByUsername(username) {
  return readJSON(USERS_FILE).find((u) => u.username === username);
}

function addUser(user) {
  const users = readJSON(USERS_FILE);
  users.push(user);
  writeJSON(USERS_FILE, users);
  return user;
}

module.exports = {
  ensureStore,
  listLeads,
  addLead,
  updateLeadStatus,
  deleteLead,
  listUsers,
  findUserByUsername,
  addUser,
};
