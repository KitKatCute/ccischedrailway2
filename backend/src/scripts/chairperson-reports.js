'use strict';

// ─────────────────────────────────────────────
//  REPORTS (Chairperson)
//  Look at any semester, current or past. Viewing is read-only; the one
//  action here is "Set as active semester", which moves the whole system
//  (dashboard, courses, availability, generation) to that semester.
// ─────────────────────────────────────────────

// ── Topbar date ──
(function () {
  const el = document.getElementById('topbarDate');
  if (!el) return;
  const now = new Date();
  el.textContent = `${now.toLocaleDateString('en-US', { weekday: 'long' })}, ` +
    now.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });
})();

const els = {
  select:       document.getElementById('reportSemester'),
  pill:         document.getElementById('reportPill'),
  setActiveBtn: document.getElementById('setActiveBtn'),
  error:        document.getElementById('reportError'),
  courses:      document.getElementById('statCourses'),
  sections:     document.getElementById('statSections'),
  covered:      document.getElementById('statCovered'),
  coveredPct:   document.getElementById('statCoveredPct'),
  unassigned:   document.getElementById('statUnassigned'),
  availability: document.getElementById('availabilityBody'),
  coverageNote: document.getElementById('coverageNote'),
  coverageBody: document.getElementById('coverageBody'),
};

let semesters = [];
let currentSemId = null;
let loadToken = 0; // ignore responses from a semester the user already navigated away from

function semesterLabel(s) {
  return `AY ${s.academic_year} · ${s.semester_term}`;
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

function showError(message) {
  els.error.textContent = message || '';
  els.error.hidden = !message;
}

// ── Semester picker ──
function renderSemesterOptions() {
  els.select.innerHTML = '';
  if (!semesters.length) {
    els.select.innerHTML = '<option value="">No semesters found</option>';
    els.select.disabled = true;
    return;
  }
  els.select.disabled = false;
  // API returns newest first
  semesters.forEach(sem => {
    const opt = document.createElement('option');
    opt.value = String(sem.id);
    opt.textContent = semesterLabel(sem) + (sem.is_active ? '  (active)' : '');
    els.select.appendChild(opt);
  });
  els.select.value = String(currentSemId);
}

function renderPill(sem) {
  els.pill.hidden = false;
  els.pill.textContent = sem.is_active ? 'Active semester' : 'Past semester · read-only';
  els.pill.className = 'rp-pill ' + (sem.is_active ? 'rp-pill--active' : 'rp-pill--past');
  els.setActiveBtn.hidden = !!sem.is_active;
}

// ── Stats + coverage ──
function resetReport() {
  [els.courses, els.sections, els.covered, els.unassigned].forEach(el => { el.textContent = '—'; });
  els.coveredPct.textContent = '';
  els.coverageNote.textContent = '';
  els.availability.innerHTML = '<p class="rp-muted">Loading…</p>';
  els.coverageBody.innerHTML = '<tr><td colspan="3" class="rp-empty">Loading…</td></tr>';
}

function renderCoverage(coverage) {
  const totals = coverage.totals || { total_courses: 0, total_sections: 0, sections_covered: 0 };
  const unassigned = Math.max(totals.total_sections - totals.sections_covered, 0);
  const pct = totals.total_sections > 0
    ? Math.round((totals.sections_covered / totals.total_sections) * 100) : 0;

  els.courses.textContent    = totals.total_courses;
  els.sections.textContent   = totals.total_sections;
  els.covered.textContent    = totals.sections_covered;
  els.coveredPct.textContent = totals.total_sections > 0 ? `${pct}% of sections` : '';
  els.unassigned.textContent = unassigned;

  const courses = coverage.courses || [];
  els.coverageNote.textContent = courses.length
    ? `${courses.length} course${courses.length === 1 ? '' : 's'}`
    : '';

  if (!courses.length) {
    els.coverageBody.innerHTML =
      '<tr><td colspan="3" class="rp-empty">No sections were set up for this semester.</td></tr>';
    return;
  }

  els.coverageBody.innerHTML = courses.map(course => {
    const total   = course.totalSections ?? course.sections.length;
    const covered = course.coveredSections ?? course.sections.filter(s => s.assignedTo).length;
    const coursePct = total > 0 ? Math.round((covered / total) * 100) : 0;

    const chips = (course.sections || []).map(sec => {
      const on = !!sec.assignedTo;
      const title = on ? `Assigned to ${sec.assignedTo}` : 'Not assigned yet';
      return `<span class="rp-chip ${on ? 'rp-chip--on' : 'rp-chip--off'}" title="${esc(title)}">` +
             `${esc(sec.label)}${on ? ` · ${esc(sec.assignedTo)}` : ''}</span>`;
    }).join('');

    return `
      <tr>
        <td class="rp-course">
          <span class="rp-course__code">${esc(course.code)}</span>
          <span class="rp-course__name">${esc(course.name)}</span>
        </td>
        <td class="rp-cover">
          <span class="rp-cover__num">${covered}/${total}</span>
          <span class="rp-bar" aria-hidden="true"><span class="rp-bar__fill" style="width:${coursePct}%"></span></span>
        </td>
        <td><div class="rp-chips">${chips || '<span class="rp-muted">No sections</span>'}</div></td>
      </tr>`;
  }).join('');
}

function renderAvailability(sem, submissions, facultyCount) {
  if (!sem.is_active) {
    els.availability.innerHTML =
      '<p class="rp-muted">Availability submissions are only reported for the active semester. ' +
      'Set this semester as active to see them.</p>';
    return;
  }
  const c = submissions?.counts || {};
  const submitted = c.submitted || 0;
  const approved  = c.approved  || 0;
  const rejected  = c.rejected  || 0;
  const returned  = c.returned  || 0; // legacy rows from before "Return" was removed
  const turnedIn  = submitted + approved + rejected + returned;
  const notYet    = Math.max(facultyCount - turnedIn, 0);

  const item = (label, value, cls = '') =>
    `<div class="rp-mini ${cls}"><span class="rp-mini__value">${value}</span><span class="rp-mini__label">${label}</span></div>`;

  els.availability.innerHTML = `<div class="rp-minis">` +
    item('Awaiting review', submitted) +
    item('Approved', approved, 'rp-mini--good') +
    item('Rejected', rejected, 'rp-mini--bad') +
    (returned ? item('Returned (legacy)', returned) : '') +
    item('Not yet submitted', notYet, 'rp-mini--warn') +
    `</div>`;
}

async function loadReport(semId) {
  const sem = semesters.find(s => s.id === semId);
  if (!sem) return;

  currentSemId = semId;
  const token = ++loadToken;
  showError('');
  renderPill(sem);
  resetReport();

  try {
    const [coverage, submissions, faculty] = await Promise.all([
      API.getCoverage(semId),
      sem.is_active ? API.getAllSubmissions() : Promise.resolve(null),
      sem.is_active ? API.getFacultyList()    : Promise.resolve([]),
    ]);
    if (token !== loadToken) return; // a newer selection superseded this one

    renderCoverage(coverage);
    renderAvailability(sem, submissions, (faculty || []).length);
  } catch (err) {
    if (token !== loadToken) return;
    console.error('[Reports] Failed to load:', err);
    showError(`Could not load this report: ${err.message || 'please try again.'}`);
    els.availability.innerHTML = '';
    els.coverageBody.innerHTML =
      '<tr><td colspan="3" class="rp-empty">Nothing to show.</td></tr>';
  }
}

// ── Set active ──
els.setActiveBtn.addEventListener('click', async () => {
  const sem = semesters.find(s => s.id === currentSemId);
  if (!sem || sem.is_active) return;

  const ok = window.confirm(
    `Set ${semesterLabel(sem)} as the active semester?\n\n` +
    `The dashboard, course offerings, section coverage, faculty assignment and ` +
    `availability will all follow this semester.`
  );
  if (!ok) return;

  els.setActiveBtn.disabled = true;
  try {
    const res = await API.setActiveSemester(sem.id);
    if (res?.offering?.created) alert(res.message);
    semesters = await API.getSemesters();
    renderSemesterOptions();
    await loadReport(sem.id);
  } catch (err) {
    showError(`Could not change the active semester: ${err.message}`);
  } finally {
    els.setActiveBtn.disabled = false;
  }
});

els.select.addEventListener('change', () => {
  const id = Number(els.select.value);
  if (id) loadReport(id);
});

// ── Init ──
(async function init() {
  try {
    semesters = await API.getSemesters();
  } catch (err) {
    console.error('[Reports] Failed to load semesters:', err);
    els.select.innerHTML = '<option value="">Could not load semesters</option>';
    els.select.disabled = true;
    showError(`Could not load semesters: ${err.message || 'please try again.'}`);
    els.availability.innerHTML = '';
    els.coverageBody.innerHTML = '<tr><td colspan="3" class="rp-empty">Nothing to show.</td></tr>';
    return;
  }

  if (!semesters.length) {
    renderSemesterOptions();
    els.availability.innerHTML = '<p class="rp-muted">There are no semesters yet.</p>';
    els.coverageBody.innerHTML = '<tr><td colspan="3" class="rp-empty">There are no semesters yet.</td></tr>';
    return;
  }

  const active = semesters.find(s => s.is_active) || semesters[0];
  currentSemId = active.id;
  renderSemesterOptions();
  loadReport(active.id);
})();
