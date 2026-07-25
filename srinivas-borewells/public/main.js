// Srinivas Borewells — frontend behavior

document.getElementById('year').textContent = new Date().getFullYear();

// ---------- Strata rail scroll progress ----------
const strataFill = document.getElementById('strataFill');
function updateStrata() {
  const scrollable = document.documentElement.scrollHeight - window.innerHeight;
  const progress = scrollable > 0 ? (window.scrollY / scrollable) * 100 : 0;
  strataFill.style.height = Math.min(100, Math.max(0, progress)) + '%';
}
window.addEventListener('scroll', updateStrata, { passive: true });
window.addEventListener('resize', updateStrata);
updateStrata();

// ---------- Mobile nav toggle ----------
const navToggle = document.getElementById('navToggle');
const mainNav = document.getElementById('mainNav');
if (navToggle) {
  navToggle.addEventListener('click', () => {
    const isOpen = mainNav.classList.toggle('is-open');
    navToggle.setAttribute('aria-expanded', String(isOpen));
  });
}

// ---------- Lead form ----------
const form = document.getElementById('leadForm');
const statusEl = document.getElementById('formStatus');
const submitBtn = document.getElementById('submitBtn');

function clearErrors() {
  ['name', 'phone', 'location', 'service'].forEach((field) => {
    const errEl = document.getElementById('err-' + field);
    const row = document.getElementById(field)?.closest('.form-row');
    if (errEl) errEl.textContent = '';
    if (row) row.classList.remove('has-error');
  });
}

function showFieldErrors(fields) {
  Object.entries(fields || {}).forEach(([field, message]) => {
    const errEl = document.getElementById('err-' + field);
    const row = document.getElementById(field)?.closest('.form-row');
    if (errEl) errEl.textContent = message;
    if (row) row.classList.add('has-error');
  });
}

if (form) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();
    statusEl.textContent = '';
    statusEl.className = 'form-status';

    const payload = {
      name: form.name.value.trim(),
      phone: form.phone.value.trim(),
      location: form.location.value.trim(),
      service: form.service.value,
      message: form.message.value.trim(),
    };

    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending…';

    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        if (data.fields) showFieldErrors(data.fields);
        statusEl.textContent = data.error || 'Something went wrong. Please try again or call us directly.';
        statusEl.className = 'form-status error';
        return;
      }

      statusEl.textContent = data.message || "Thanks! We've received your request.";
      statusEl.className = 'form-status success';
      form.reset();
    } catch (err) {
      statusEl.textContent = 'Network error — please check your connection or call us directly.';
      statusEl.className = 'form-status error';
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Request my free survey';
    }
  });
}
