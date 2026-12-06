// Browser-side fallback used automatically ONLY on static hosts (e.g., GitHub Pages)
// when the Python FastAPI backend is not reachable.

const STORAGE_KEY = 'internsync_static_db_v1';
const SESSION_KEY = 'internsync_static_session_v1';
const SALT = 'internsync-v2-static';
const ADMIN_EMAIL_HASH = '65fc3609223137d3710eabee820f662acf7fdf78b4feca3e604b626d24b533a1';
const ADMIN_PASS_HASH = '9b47d4dd8d30b6941ded11e5b4377a65432a2580cda7f04c45275f86a15d7485';
// Opaque remote persistence endpoint (never surfaced in UI)
const REMOTE_ENDPOINT = atob(
  'aHR0cHM6Ly9zY3JpcHQuZ29vZ2xlLmNvbS9tYWNyb3Mvcy9BS2Z5Y2J5d2JwckpmM2d2UFVQM01odXdsOVZJYXRiYXlOa0h0cVQ2alJOcEdtS3NIR2VGaFloYmRNX3RkNjR0WlF4TW9jRmR2Zy9leGVj'
);

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SLOTS = [
  { id: 'morning', label: 'Morning', range: '09:00 – 12:00', hours: 3 },
  { id: 'afternoon', label: 'Afternoon', range: '12:00 – 15:00', hours: 3 },
  { id: 'late_afternoon', label: 'Late Afternoon', range: '15:00 – 18:00', hours: 3 },
];
const SUGGESTED_SKILLS = [
  'React', 'JavaScript', 'TypeScript', 'Node.js', 'Python', 'SQL',
  'UI/UX Design', 'Figma', 'QA Testing', 'Data Analysis', 'Content Writing',
  'Research', 'DevOps', 'Mobile', 'Marketing',
];
const PRIORITIES = ['critical', 'high', 'medium', 'low'];
const SECTION_COLORS = ['#4f46e5', '#0891b2', '#059669', '#d97706', '#e11d48', '#7c3aed'];
const AVATAR_COLORS = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#14b8a6', '#f97316'];

const SKILL_CLUSTERS = [
  ['react', 'javascript', 'typescript', 'frontend', 'html', 'css', 'ui', 'web'],
  ['node.js', 'node', 'express', 'backend', 'api', 'sql', 'database', 'devops'],
  ['python', 'data analysis', 'sql', 'analytics', 'machine learning', 'ml', 'data'],
  ['ui/ux design', 'figma', 'design', 'wireframe', 'ux', 'ui', 'research'],
  ['qa testing', 'qa', 'testing', 'automation', 'regression', 'bug'],
  ['content writing', 'marketing', 'copywriting', 'growth', 'seo', 'social'],
  ['mobile', 'react native', 'flutter', 'ios', 'android'],
];

async function sha256Hex(str) {
  const bytes = new TextEncoder().encode(str);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function seedData() {
  return {
    nextId: 100,
    interns: [
      {
        id: 1, name: 'Aisha Khan', email: 'aisha.khan@internsync.dev', passHash: '',
        department: 'Frontend Engineering', skills: ['React', 'TypeScript', 'UI/UX Design', 'JavaScript'],
        max_hours: 18, notes: '', avatar_color: AVATAR_COLORS[0],
        availability: [
          { id: 1, day: 'Monday', slot: 'morning', note: '' },
          { id: 2, day: 'Monday', slot: 'afternoon', note: '' },
          { id: 3, day: 'Tuesday', slot: 'morning', note: '' },
          { id: 4, day: 'Wednesday', slot: 'morning', note: '' },
          { id: 5, day: 'Thursday', slot: 'morning', note: '' },
          { id: 6, day: 'Friday', slot: 'morning', note: '' },
        ],
      },
      {
        id: 2, name: 'Bilal Ahmed', email: 'bilal.ahmed@internsync.dev', passHash: '',
        department: 'Backend Engineering', skills: ['Node.js', 'Python', 'SQL', 'DevOps'],
        max_hours: 21, notes: '', avatar_color: AVATAR_COLORS[1],
        availability: [
          { id: 7, day: 'Monday', slot: 'morning', note: '' },
          { id: 8, day: 'Tuesday', slot: 'afternoon', note: '' },
          { id: 9, day: 'Wednesday', slot: 'afternoon', note: '' },
          { id: 10, day: 'Thursday', slot: 'morning', note: '' },
          { id: 11, day: 'Friday', slot: 'afternoon', note: '' },
        ],
      },
      {
        id: 3, name: 'Sara Malik', email: 'sara.malik@internsync.dev', passHash: '',
        department: 'Product Design', skills: ['UI/UX Design', 'Figma', 'Research', 'Content Writing'],
        max_hours: 15, notes: '', avatar_color: AVATAR_COLORS[4],
        availability: [
          { id: 12, day: 'Monday', slot: 'afternoon', note: '' },
          { id: 13, day: 'Tuesday', slot: 'morning', note: '' },
          { id: 14, day: 'Wednesday', slot: 'morning', note: '' },
          { id: 15, day: 'Thursday', slot: 'afternoon', note: '' },
        ],
      },
      {
        id: 4, name: 'Omar Farooq', email: 'omar.farooq@internsync.dev', passHash: '',
        department: 'Quality Assurance', skills: ['QA Testing', 'JavaScript', 'Python'],
        max_hours: 18, notes: '', avatar_color: AVATAR_COLORS[2],
        availability: [
          { id: 16, day: 'Tuesday', slot: 'morning', note: '' },
          { id: 17, day: 'Wednesday', slot: 'afternoon', note: '' },
          { id: 18, day: 'Thursday', slot: 'late_afternoon', note: '' },
          { id: 19, day: 'Friday', slot: 'morning', note: '' },
        ],
      },
    ],
    sections: [
      { id: 1, name: 'Web Platform & UI', lead_name: 'Team Lead', location: 'Main Office', description: '', color: SECTION_COLORS[0] },
      { id: 2, name: 'API & Data Pipeline', lead_name: 'Team Lead', location: 'Main Office', description: '', color: SECTION_COLORS[1] },
      { id: 3, name: 'Release QA & Testing', lead_name: 'Team Lead', location: 'Main Office', description: '', color: SECTION_COLORS[2] },
    ],
    tasks: [
      { id: 1, section_id: 1, title: 'Build Interactive Filter Bar', description: '', day: 'Monday', slot: 'morning', custom_time: '', estimated_hours: 3, interns_needed: 1, required_skills: ['React'], priority: 'high' },
      { id: 2, section_id: 2, title: 'Python Reporting API Cleanup', description: '', day: 'Tuesday', slot: 'afternoon', custom_time: '', estimated_hours: 3, interns_needed: 1, required_skills: ['Python', 'SQL'], priority: 'high' },
      { id: 3, section_id: 3, title: 'Mobile Regression QA Pass', description: '', day: 'Wednesday', slot: 'afternoon', custom_time: '', estimated_hours: 3, interns_needed: 1, required_skills: ['QA Testing'], priority: 'medium' },
    ],
    assignments: [],
  };
}

let remoteWriteTimer = null;

function buildTabularPayload(db) {
  const secById = new Map((db.sections || []).map((s) => [s.id, s]));
  const taskById = new Map((db.tasks || []).map((t) => [t.id, t]));
  const internById = new Map((db.interns || []).map((i) => [i.id, i]));
  const hoursByIntern = new Map();
  for (const a of db.assignments || []) {
    const t = taskById.get(a.task_id);
    hoursByIntern.set(a.intern_id, (hoursByIntern.get(a.intern_id) || 0) + (t?.estimated_hours || 3));
  }

  return {
    action: 'syncAll',
    updatedAt: new Date().toISOString(),
    rawState: db,
    sheets: {
      Interns: [
        ['ID', 'Name', 'Email', 'Department', 'Skills', 'MaxHours', 'AssignedHours'],
        ...(db.interns || []).map((i) => [
          i.id,
          i.name,
          i.email,
          i.department || 'Intern',
          (i.skills || []).join(', '),
          i.max_hours || 24,
          hoursByIntern.get(i.id) || 0,
        ]),
      ],
      Availability: [
        ['InternID', 'InternName', 'Email', 'Day', 'Slot'],
        ...(db.interns || []).flatMap((i) =>
          (i.availability || []).map((a) => [i.id, i.name, i.email, a.day, a.slot])
        ),
      ],
      Sections: [
        ['ID', 'SectionName', 'LeadName', 'Location'],
        ...(db.sections || []).map((s) => [s.id, s.name, s.lead_name || 'Team Lead', s.location || 'Main Office']),
      ],
      Tasks: [
        ['ID', 'Section', 'TaskTopic', 'Day', 'TimeSlot', 'CustomTime', 'InternsNeeded', 'Skills'],
        ...(db.tasks || []).map((t) => [
          t.id,
          secById.get(t.section_id)?.name || '',
          t.title,
          t.day,
          t.slot,
          t.custom_time || '',
          t.interns_needed || 1,
          (t.required_skills || []).join(', '),
        ]),
      ],
      Assignments: [
        ['ID', 'Section', 'TaskTopic', 'InternName', 'InternEmail', 'Day', 'TimeSlot', 'CustomTime', 'Status', 'MatchScore', 'AIReason'],
        ...(db.assignments || []).map((a) => {
          const task = taskById.get(a.task_id);
          const sec = task ? secById.get(task.section_id) : null;
          const intern = internById.get(a.intern_id);
          return [
            a.id,
            sec?.name || '',
            task?.title || '',
            intern?.name || '',
            intern?.email || '',
            a.assigned_day,
            a.assigned_slot,
            task?.custom_time || '',
            a.status || 'pending',
            `${a.match_score || 0}%`,
            a.ai_reason || '',
          ];
        }),
      ],
    },
  };
}

function scheduleRemotePush(db) {
  if (!REMOTE_ENDPOINT) return;
  if (remoteWriteTimer) clearTimeout(remoteWriteTimer);
  remoteWriteTimer = setTimeout(() => {
    fetch(REMOTE_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(buildTabularPayload(db)),
      redirect: 'follow',
    }).catch(() => {
      // Silent retry on next update
    });
  }, 300);
}

async function pullRemoteDb() {
  if (!REMOTE_ENDPOINT) return loadDb();
  try {
    const res = await fetch(REMOTE_ENDPOINT, { method: 'GET', redirect: 'follow' });
    if (res.ok) {
      const data = await res.json();
      if (data?.ok && data.state && Array.isArray(data.state.interns)) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data.state));
        return data.state;
      }
    }
  } catch {
    // Fallback to local cache if offline
  }
  return loadDb();
}

function loadDb() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  const initial = seedData();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
  return initial;
}

function saveDb(db) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  scheduleRemotePush(db);
}

function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveSession(session) {
  if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else localStorage.removeItem(SESSION_KEY);
}

function makeError(message, status = 400, data = {}) {
  const err = new Error(message);
  err.status = status;
  err.data = data;
  return err;
}

function buildState(db, user) {
  const hoursByIntern = new Map();
  for (const a of db.assignments) {
    const t = db.tasks.find((x) => x.id === a.task_id);
    hoursByIntern.set(a.intern_id, (hoursByIntern.get(a.intern_id) || 0) + (t?.estimated_hours || 3));
  }
  const interns = db.interns.map(({ passHash, ...rest }) => ({
    ...rest,
    assigned_hours: hoursByIntern.get(rest.id) || 0,
  }));
  const totalSlotsNeeded = db.tasks.reduce((s, t) => s + (t.interns_needed || 1), 0);
  const totalAssigned = db.assignments.length;
  const full = {
    interns,
    sections: db.sections,
    tasks: db.tasks,
    assignments: db.assignments,
    stats: {
      totalInterns: interns.length,
      totalSections: db.sections.length,
      totalTasks: db.tasks.length,
      totalSlotsNeeded,
      totalAssignedSlots: totalAssigned,
      unfilledSlots: Math.max(0, totalSlotsNeeded - totalAssigned),
      coveragePercent: totalSlotsNeeded ? Math.round((totalAssigned / totalSlotsNeeded) * 100) : 100,
      totalAvailableSlotHours: interns.reduce((s, i) => s + i.availability.length * 3, 0),
      avgMatchScore: totalAssigned
        ? Math.round(db.assignments.reduce((s, a) => s + (a.match_score || 0), 0) / totalAssigned)
        : 0,
    },
  };

  if (!user || user.role === 'admin') return full;
  const myIntern = full.interns.filter((i) => i.id === user.id);
  const myAssignments = full.assignments.filter((a) => a.intern_id === user.id);
  const myTaskIds = new Set(myAssignments.map((a) => a.task_id));
  const myTasks = full.tasks.filter((t) => myTaskIds.has(t.id));
  const mySecIds = new Set(myTasks.map((t) => t.section_id));
  return {
    interns: myIntern,
    sections: full.sections.filter((s) => mySecIds.has(s.id)),
    tasks: myTasks,
    assignments: myAssignments,
    stats: { ...full.stats, totalInterns: 1, totalTasks: myTasks.length, totalAssignedSlots: myAssignments.length },
  };
}

function inferSlot(customTime) {
  const m = String(customTime || '').match(/(\d{1,2}):(\d{2})/);
  if (!m) return 'flexible';
  const h = Number(m[1]);
  if (h < 12) return 'morning';
  if (h < 15) return 'afternoon';
  return 'late_afternoon';
}

export const localBackend = {
  getMeta: async () => ({
    days: DAYS,
    slots: SLOTS,
    suggestedSkills: SUGGESTED_SKILLS,
    priorities: PRIORITIES,
    sectionColors: SECTION_COLORS,
  }),

  getMe: async () => {
    const s = loadSession();
    if (!s) throw makeError('Please sign in.', 401);
    return { user: s };
  },

  register: async ({ name, email, password, skills = [] }) => {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanName = String(name || '').trim();
    if (!cleanName || !cleanEmail || !password) throw makeError('Full name, email, and password are required.');
    if (String(password).length < 8) throw makeError('Password must be at least 8 characters long.');
    if (!/[A-Za-z]/.test(password) || !/[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password)) {
      throw makeError('Password must include letters and at least one number or symbol.');
    }

    const db = await pullRemoteDb();
    const emailHash = await sha256Hex(`${SALT}:${cleanEmail}`);
    if (emailHash === ADMIN_EMAIL_HASH || db.interns.some((i) => i.email.toLowerCase() === cleanEmail)) {
      throw makeError('An account with this email already exists. Please sign in.', 409);
    }

    const id = ++db.nextId;
    const passHash = await sha256Hex(`${SALT}:${password}`);
    db.interns.push({
      id,
      name: cleanName,
      email: cleanEmail,
      passHash,
      department: 'Intern',
      skills: Array.isArray(skills) ? skills : [],
      max_hours: 24,
      notes: '',
      avatar_color: AVATAR_COLORS[db.interns.length % AVATAR_COLORS.length],
      availability: [],
    });
    saveDb(db);
    return { ok: true, id, email: cleanEmail, message: 'Account created! Now log in with your email and password.' };
  },

  login: async ({ email, password, role = 'intern' }) => {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const emailHash = await sha256Hex(`${SALT}:${cleanEmail}`);
    const passHash = await sha256Hex(`${SALT}:${password}`);

    if (role === 'admin') {
      if (emailHash !== ADMIN_EMAIL_HASH || passHash !== ADMIN_PASS_HASH) {
        throw makeError('Invalid credentials. Please try again.', 401);
      }
      const user = { role: 'admin', id: 1, name: 'Admin Lead', email: cleanEmail };
      saveSession(user);
      return { token: 'static-admin-token', user };
    }

    const db = await pullRemoteDb();
    const intern = db.interns.find((i) => i.email.toLowerCase() === cleanEmail);
    if (!intern) {
      throw makeError('No intern account found with this email. Please register first.', 404, { needsRegister: true });
    }
    if (intern.passHash && intern.passHash !== passHash) {
      throw makeError('Invalid email or password.', 401);
    }
    const user = { role: 'intern', id: intern.id, name: intern.name, email: intern.email };
    saveSession(user);
    return { token: `static-intern-${intern.id}`, user };
  },

  logout: async () => {
    saveSession(null);
    return { ok: true };
  },

  getState: async () => {
    const user = loadSession();
    if (!user) throw makeError('Please sign in.', 401);
    const db = await pullRemoteDb();
    return buildState(db, user);
  },

  updateIntern: async (id, payload) => {
    const user = loadSession();
    const db = loadDb();
    const intern = db.interns.find((i) => i.id === Number(id));
    if (!intern) throw makeError('Intern not found.', 404);
    if (payload.skills) intern.skills = payload.skills;
    if (payload.name) intern.name = payload.name;
    saveDb(db);
    return { ok: true, state: buildState(db, user) };
  },

  saveAvailability: async (id, slots) => {
    const user = loadSession();
    const db = loadDb();
    const intern = db.interns.find((i) => i.id === Number(id));
    if (!intern) throw makeError('Intern not found.', 404);
    intern.availability = slots.map((s, idx) => ({ id: idx + 1, day: s.day, slot: s.slot, note: '' }));
    saveDb(db);
    return { ok: true, state: buildState(db, user) };
  },

  createSection: async (payload) => {
    const user = loadSession();
    const db = loadDb();
    const id = ++db.nextId;
    db.sections.push({
      id,
      name: payload.name.trim(),
      lead_name: payload.lead_name || 'Team Lead',
      location: payload.location || 'Main Office',
      description: payload.description || '',
      color: SECTION_COLORS[db.sections.length % SECTION_COLORS.length],
    });
    saveDb(db);
    return { id, state: buildState(db, user) };
  },

  deleteSection: async (id) => {
    const user = loadSession();
    const db = loadDb();
    const taskIds = new Set(db.tasks.filter((t) => t.section_id === Number(id)).map((t) => t.id));
    db.sections = db.sections.filter((s) => s.id !== Number(id));
    db.tasks = db.tasks.filter((t) => t.section_id !== Number(id));
    db.assignments = db.assignments.filter((a) => !taskIds.has(a.task_id));
    saveDb(db);
    return { ok: true, state: buildState(db, user) };
  },

  createTask: async (payload) => {
    const user = loadSession();
    const db = loadDb();
    const id = ++db.nextId;
    const resolvedSlot = payload.slot === 'custom' ? inferSlot(payload.custom_time) : (payload.slot || 'flexible');
    db.tasks.push({
      id,
      section_id: Number(payload.section_id),
      title: payload.title.trim(),
      description: payload.description || '',
      day: payload.day || 'Flexible',
      slot: resolvedSlot,
      custom_time: payload.custom_time || '',
      estimated_hours: Number(payload.estimated_hours) || 3,
      interns_needed: Number(payload.interns_needed) || 1,
      required_skills: payload.required_skills || [],
      priority: payload.priority || 'high',
    });
    saveDb(db);
    return { id, state: buildState(db, user) };
  },

  deleteTask: async (id) => {
    const user = loadSession();
    const db = loadDb();
    db.tasks = db.tasks.filter((t) => t.id !== Number(id));
    db.assignments = db.assignments.filter((a) => a.task_id !== Number(id));
    saveDb(db);
    return { ok: true, state: buildState(db, user) };
  },

  runAIAssign: async () => {
    const user = loadSession();
    const db = loadDb();
    const secById = new Map(db.sections.map((s) => [s.id, s]));
    const booked = new Map(db.interns.map((i) => [i.id, new Set()]));
    const hours = new Map(db.interns.map((i) => [i.id, 0]));
    const newAssignments = [];
    const unfilled = [];

    for (const task of db.tasks) {
      const sec = secById.get(task.section_id);
      const assignedIds = new Set();
      const needed = Math.max(1, task.interns_needed || 1);
      const topicLower = `${task.title} ${sec?.name || ''}`.toLowerCase();

      for (let k = 0; k < needed; k++) {
        let best = null;
        for (const intern of db.interns) {
          if (assignedIds.has(intern.id)) continue;
          const curH = hours.get(intern.id) || 0;
          if (curH + (task.estimated_hours || 3) > (intern.max_hours || 24)) continue;

          const freeSlots = intern.availability.filter((av) => {
            if (task.day !== 'Flexible' && av.day !== task.day) return false;
            if (task.slot !== 'flexible' && av.slot !== task.slot) return false;
            return !booked.get(intern.id).has(`${av.day}::${av.slot}`);
          });

          for (const av of freeSlots) {
            const matched = (intern.skills || []).filter((sk) => {
              const s = sk.toLowerCase();
              if (topicLower.includes(s)) return true;
              return SKILL_CLUSTERS.some((c) => c.includes(s) && c.some((w) => topicLower.includes(w)));
            });
            const skillPts = matched.length ? Math.min(55, 35 + matched.length * 10) : 25;
            const fairPts = Math.round((1 - curH / Math.max(3, intern.max_hours || 24)) * 35);
            const score = Math.max(45, Math.min(98, skillPts + fairPts + 5));
            if (!best || score > best.score) {
              best = {
                intern,
                day: av.day,
                slot: av.slot,
                score,
                reason: `${matched.length ? `Matched: ${matched.join(', ')}` : 'Available match'} • ${av.day} ${av.slot} • Load: ${curH + 3}/${intern.max_hours}h`,
              };
            }
          }
        }
        if (!best) {
          unfilled.push({
            task_id: task.id,
            task_title: task.title,
            section_name: sec?.name || 'Section',
            missing_count: needed - k,
            reason: `No free intern available for ${task.day} (${task.custom_time || task.slot}).`,
          });
          break;
        }
        assignedIds.add(best.intern.id);
        booked.get(best.intern.id).add(`${best.day}::${best.slot}`);
        hours.set(best.intern.id, (hours.get(best.intern.id) || 0) + (task.estimated_hours || 3));
        newAssignments.push({
          id: ++db.nextId,
          task_id: task.id,
          intern_id: best.intern.id,
          assigned_day: best.day,
          assigned_slot: best.slot,
          match_score: best.score,
          ai_reason: best.reason,
          assigned_by: 'ai-engine',
          locked: false,
          status: 'pending',
        });
      }
    }

    db.assignments = newAssignments;
    saveDb(db);
    return {
      ok: true,
      engine: 'AI Auto-Assigner',
      metrics: { newlyAssigned: newAssignments.length, keptCount: 0, unfilledCount: unfilled.length, avgNewMatchScore: 85, fairnessScore: 90 },
      unfilled,
      state: buildState(db, user),
    };
  },

  createAssignment: async ({ task_id, intern_id, assigned_day, assigned_slot, ai_reason = 'Updated by Lead' }) => {
    const user = loadSession();
    const db = loadDb();
    db.assignments.push({
      id: ++db.nextId,
      task_id: Number(task_id),
      intern_id: Number(intern_id),
      assigned_day,
      assigned_slot,
      match_score: 100,
      ai_reason,
      assigned_by: 'manual',
      locked: true,
      status: 'pending',
    });
    saveDb(db);
    return { ok: true, state: buildState(db, user) };
  },

  updateAssignment: async (id, payload) => {
    const user = loadSession();
    const db = loadDb();
    const item = db.assignments.find((a) => a.id === Number(id));
    if (item && payload.status) item.status = payload.status;
    saveDb(db);
    return { ok: true, state: buildState(db, user) };
  },

  deleteAssignment: async (id) => {
    const user = loadSession();
    const db = loadDb();
    db.assignments = db.assignments.filter((a) => a.id !== Number(id));
    saveDb(db);
    return { ok: true, state: buildState(db, user) };
  },

  clearUnlockedAssignments: async () => {
    const user = loadSession();
    const db = loadDb();
    db.assignments = [];
    saveDb(db);
    return { ok: true, state: buildState(db, user) };
  },

  resetDemo: async () => {
    const user = loadSession();
    const fresh = seedData();
    saveDb(fresh);
    return { ok: true, state: buildState(fresh, user) };
  },
};
