// Srinivas Borewells — admin dashboard behavior

const loginView = document.getElementById('loginView');
const dashboardView = document.getElementById('dashboardView');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
const loginBtn = document.getElementById('loginBtn');
const dashUser = document.getElementById('dashUser');
const logoutBtn = document.getElementById('logoutBtn');
const refreshBtn = document.getElementById('refreshBtn');
const dashStats = document.getElementById('dashStats');
const dashFilters = document.getElementById('dashFilters');
const leadsBody = document.getElementById('leadsBody');
const emptyState = document.getElementById('emptyState');

let allLeads = [];
let activeFilter = 'all';

const STATUS_OPTIONS = ['new', 'contacted', 'quoted', 'scheduled', 'completed', 'lost'];
const STATUS_LABELS = {
  new: 'New', contacted: 'Contacted', quoted: 'Quoted',
  scheduled: 'Scheduled', completed: 'Completed', lost: 'Lost',
};

function showLogin() {
  loginView.classList.remove('hidden');
  dashboardView.classList.add('hidden');
}

function showDashboard(username) {
  loginView.classList.add('hidden');
  dashboardView.classList.remove('hidden');
  dashUser.textContent = username;
  loadLeads();
}

// ---------- Session check on load ----------
(async function init() {
  try {
    const res = await fetch('/api/admin/me');
    const data = await res.json();
    if (data.authenticated) {
      showDashboard(data.username);
    } else {
      showLogin();
    }
  } catch {
    showLogin();
  }
})();

// ---------- Login ----------
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginError.textContent = '';
  loginBtn.disabled = true;
  loginBtn.textContent = 'Signing in…';

  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: document.getElementById('username').value.trim(),
        password: document.getElementById('password').value,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      loginError.textContent = data.error || 'Login failed.';
      return;
    }
    loginForm.reset();
    showDashboard(data.username);
  } catch {
    loginError.textContent = 'Network error — please try again.';
  } finally {
    loginBtn.disabled = false;
    loginBtn.textContent = 'Sign in';
  }
});

// ---------- Logout ----------
logoutBtn.addEventListener('click', async () => {
  await fetch('/api/admin/logout', { method: 'POST' });
  showLogin();
});

// ---------- Load leads ----------
async function loadLeads() {
  leadsBody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:40px; color:#8A7D6B;">Loading…</td></tr>';
  try {
    const res = await fetch('/api/admin/leads');
    if (res.status === 401) {
      showLogin();
      return;
    }
    const data = await res.json();
    allLeads = data.leads || [];
    renderStats();
    renderTable();
  } catch {
    leadsBody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:40px; color:#C0392B;">Couldn\'t load requests. Check your connection and refresh.</td></tr>';
  }
}

refreshBtn.addEventListener('click', loadLeads);

// ---------- Stats ----------
function renderStats() {
  const total = allLeads.length;
  const newCount = allLeads.filter((l) => l.status === 'new').length;
  const scheduled = allLeads.filter((l) => l.status === 'scheduled').length;
  const completed = allLeads.filter((l) => l.status === 'completed').length;

  dashStats.innerHTML = `
    <div class="dash-stat"><div class="num">${total}</div><div class="label">Total requests</div></div>
    <div class="dash-stat"><div class="num">${newCount}</div><div class="label">Awaiting callback</div></div>
    <div class="dash-stat"><div class="num">${scheduled}</div><div class="label">Scheduled jobs</div></div>
    <div class="dash-stat"><div class="num">${completed}</div><div class="label">Completed</div></div>
  `;
}

// ---------- Filters ----------
dashFilters.addEventListener('click', (e) => {
  const btn = e.target.closest('.filter-pill');
  if (!btn) return;
  activeFilter = btn.dataset.status;
  [...dashFilters.children].forEach((c) => c.classList.toggle('is-active', c === btn));
  renderTable();
});

// ---------- Table ----------
function formatDate(ts) {
  const d = new Date(ts);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) + ' · ' +
    d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

function renderTable() {
  const filtered = activeFilter === 'all' ? allLeads : allLeads.filter((l) => l.status === activeFilter);

  if (filtered.length === 0) {
    leadsBody.innerHTML = '';
    emptyState.classList.remove('hidden');
    return;
  }
  emptyState.classList.add('hidden');

  leadsBody.innerHTML = filtered.map((lead) => `
    <tr data-id="${lead.id}">
      <td>
        <div class="lead-name">${lead.name}</div>
        ${lead.message ? `<div class="lead-msg">${lead.message}</div>` : ''}
      </td>
      <td class="lead-phone"><a href="tel:+91${lead.phone}">${lead.phone}</a></td>
      <td>${lead.location}</td>
      <td>${lead.service}</td>
      <td class="lead-date">${formatDate(lead.createdAt)}</td>
      <td>
        <select class="status-select s-${lead.status}" data-id="${lead.id}">
          ${STATUS_OPTIONS.map((s) => `<option value="${s}" ${s === lead.status ? 'selected' : ''}>${STATUS_LABELS[s]}</option>`).join('')}
        </select>
      </td>
      <td><button class="delete-btn" data-id="${lead.id}" title="Delete request">✕</button></td>
    </tr>
  `).join('');
}

// ---------- Status update ----------
leadsBody.addEventListener('change', async (e) => {
  const select = e.target.closest('.status-select');
  if (!select) return;
  const id = select.dataset.id;
  const newStatus = select.value;

  select.disabled = true;
  try {
    const res = await fetch(`/api/admin/leads/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus }),
    });
    if (!res.ok) throw new Error('Update failed');
    const lead = allLeads.find((l) => l.id === id);
    if (lead) lead.status = newStatus;
    select.className = `status-select s-${newStatus}`;
    renderStats();
  } catch {
    alert('Could not update status. Please try again.');
    loadLeads();
  } finally {
    select.disabled = false;
  }
});

// ---------- Delete ----------
leadsBody.addEventListener('click', async (e) => {
  const btn = e.target.closest('.delete-btn');
  if (!btn) return;
  const id = btn.dataset.id;
  if (!confirm('Delete this request? This cannot be undone.')) return;

  try {
    const res = await fetch(`/api/admin/leads/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Delete failed');
    allLeads = allLeads.filter((l) => l.id !== id);
    renderStats();
    renderTable();
  } catch {
    alert('Could not delete this request. Please try again.');
  }
});
