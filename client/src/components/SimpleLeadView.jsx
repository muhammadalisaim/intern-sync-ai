import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  Layers,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api';

const SHORT_SLOTS = {
  morning: { label: 'Morning', time: '9am – 12pm' },
  afternoon: { label: 'Afternoon', time: '12pm – 3pm' },
  late_afternoon: { label: 'Evening', time: '3pm – 6pm' },
};

function formatTime12h(hhmm) {
  if (!hhmm || !hhmm.includes(':')) return hhmm || '';
  const [hStr, mStr] = hhmm.split(':');
  let h = Number(hStr);
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${mStr} ${ampm}`;
}

export default function SimpleLeadView({ state, meta, onStateChange, notify }) {
  const { interns, sections, tasks, assignments, stats } = state;

  const [sectionChoice, setSectionChoice] = useState(() =>
    sections[0]?.id ? String(sections[0].id) : '__new__'
  );
  const [newSectionName, setNewSectionName] = useState('');
  const [taskTopic, setTaskTopic] = useState('');
  const [taskDay, setTaskDay] = useState('Monday');
  const [taskSlot, setTaskSlot] = useState('morning');
  const [customStart, setCustomStart] = useState('10:00');
  const [customEnd, setCustomEnd] = useState('12:00');
  const [internsNeeded, setInternsNeeded] = useState(1);
  const [addingTask, setAddingTask] = useState(false);

  const [runningAI, setRunningAI] = useState(false);
  const [unfilledAlerts, setUnfilledAlerts] = useState([]);

  const sectionById = useMemo(() => new Map(sections.map((s) => [s.id, s])), [sections]);

  const assignmentsByTask = useMemo(() => {
    const map = new Map();
    for (const a of assignments) {
      if (!map.has(a.task_id)) map.set(a.task_id, []);
      map.get(a.task_id).push(a);
    }
    return map;
  }, [assignments]);

  const availGrid = useMemo(() => {
    const map = new Map();
    for (const day of meta.days) {
      for (const slot of meta.slots) {
        map.set(`${day}::${slot.id}`, []);
      }
    }
    for (const intern of interns) {
      for (const av of intern.availability) {
        const key = `${av.day}::${av.slot}`;
        if (!map.has(key)) continue;
        const isBooked = assignments.some(
          (a) => a.intern_id === intern.id && a.assigned_day === av.day && a.assigned_slot === av.slot
        );
        map.get(key).push({ intern, isBooked });
      }
    }
    return map;
  }, [interns, assignments, meta.days, meta.slots]);

  const handleAddTask = async (e) => {
    e.preventDefault();
    if (!taskTopic.trim()) return;
    setAddingTask(true);
    try {
      let targetSectionId = Number(sectionChoice);

      if (sectionChoice === '__new__' || !targetSectionId) {
        if (!newSectionName.trim()) {
          notify('Please enter a section name.', 'error');
          setAddingTask(false);
          return;
        }
        const secRes = await api.createSection({ name: newSectionName.trim() });
        targetSectionId = secRes.id;
        setSectionChoice(String(secRes.id));
        setNewSectionName('');
      }

      const customTimeLabel =
        taskSlot === 'custom'
          ? `${formatTime12h(customStart)} – ${formatTime12h(customEnd)}`
          : '';

      const res = await api.createTask({
        section_id: targetSectionId,
        title: taskTopic.trim(),
        day: taskDay,
        slot: taskSlot,
        custom_time: customTimeLabel,
        interns_needed: Number(internsNeeded) || 1,
        priority: 'high',
      });
      onStateChange(res.state);
      setTaskTopic('');
      notify('Task added. Click "Auto-Assign with AI" below to allocate.');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setAddingTask(false);
    }
  };

  const handleDeleteTask = async (taskId) => {
    try {
      const res = await api.deleteTask(taskId);
      onStateChange(res.state);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDeleteSection = async (sec) => {
    if (!window.confirm(`Delete section "${sec.name}" and all its tasks?`)) return;
    try {
      const res = await api.deleteSection(sec.id);
      onStateChange(res.state);
      if (String(sec.id) === sectionChoice) {
        setSectionChoice(res.state.sections[0]?.id ? String(res.state.sections[0].id) : '__new__');
      }
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleRunAI = async () => {
    setRunningAI(true);
    setUnfilledAlerts([]);
    try {
      const res = await api.runAIAssign({
        mode: 'reoptimize',
        strategy: 'balanced',
      });
      onStateChange(res.state);
      setUnfilledAlerts(res.unfilled || []);
      notify(`AI assigned ${res.metrics.newlyAssigned} task slot(s) automatically.`);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setRunningAI(false);
    }
  };

  const handleClearAssignments = async () => {
    try {
      const res = await api.clearUnlockedAssignments();
      onStateChange(res.state);
      setUnfilledAlerts([]);
      notify('Cleared all assignments.');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleRemoveAssignment = async (id) => {
    try {
      const res = await api.deleteAssignment(id);
      onStateChange(res.state);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleQuickSwap = async (assignment, newInternId) => {
    if (!newInternId || Number(newInternId) === assignment.intern_id) return;
    try {
      await api.deleteAssignment(assignment.id);
      const res = await api.createAssignment({
        task_id: assignment.task_id,
        intern_id: Number(newInternId),
        assigned_day: assignment.assigned_day,
        assigned_slot: assignment.assigned_slot,
        ai_reason: 'Updated by Admin / Lead',
      });
      onStateChange(res.state);
      notify('Updated intern assignment.');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Executive KPI Overview Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Interns
            </span>
            <div className="w-8 h-8 rounded-lg bg-sky-50 text-[#0284c7] flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-[#0a1f3d]">{stats.totalInterns}</div>
            <div className="text-xs text-slate-500 mt-0.5">
              {stats.totalAvailableSlotHours} weekly open hours
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Sections &amp; Tasks
            </span>
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-[#0b274d] flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-[#0a1f3d]">
              {stats.totalTasks}{' '}
              <span className="text-sm font-medium text-slate-400">
                in {stats.totalSections} sections
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {stats.totalSlotsNeeded} intern slot(s) required
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Coverage
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline justify-between">
              <div className="text-2xl font-bold text-[#0a1f3d]">{stats.coveragePercent}%</div>
              <span className="text-xs text-slate-500">
                {stats.totalAssignedSlots}/{stats.totalSlotsNeeded}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden mt-2">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0b274d] to-[#0284c7] transition-all"
                style={{ width: `${stats.coveragePercent}%` }}
              />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Open Needs
            </span>
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                stats.unfilledSlots > 0
                  ? 'bg-amber-50 text-amber-600'
                  : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              <Briefcase className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <div>
              <div className="text-2xl font-bold text-[#0a1f3d]">{stats.unfilledSlots}</div>
              <div className="text-xs text-slate-500 mt-0.5">
                {stats.unfilledSlots > 0 ? 'Ready for AI allocation' : 'All tasks covered'}
              </div>
            </div>
            {stats.unfilledSlots > 0 && (
              <button
                type="button"
                onClick={handleRunAI}
                disabled={runningAI}
                className="px-2.5 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-[11px] font-semibold transition cursor-pointer shrink-0"
              >
                Assign Now
              </button>
            )}
          </div>
        </div>
      </div>

      {/* STEP 01: TEAM AVAILABILITY MATRIX */}
      <section className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-[#0b274d] text-white text-[11px] font-bold tracking-wider uppercase shrink-0 mt-0.5">
              Step 01
            </span>
            <div>
              <h2 className="text-base font-bold text-[#0a1f3d] flex items-center gap-2">
                Team Availability Matrix
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time weekly availability submitted by registered interns.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Free
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0284c7]" /> Assigned
            </span>
          </div>
        </div>

        {/* Registered Interns Quick Ribbon */}
        <div className="px-5 sm:px-6 py-3 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
            Active Roster:
          </span>
          {interns.map((i) => (
            <span
              key={i.id}
              title={`${i.name} — Skills: ${i.skills.join(', ') || 'None specified'}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-xs text-slate-700 shadow-2xs"
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: i.avatar_color }}
              />
              <span className="font-semibold text-slate-800">{i.name.split(' ')[0]}</span>
              {i.skills[0] && <span className="text-slate-400 text-[11px]">· {i.skills[0]}</span>}
            </span>
          ))}
        </div>

        {/* Weekly Matrix Table */}
        <div className="p-4 sm:p-5 overflow-x-auto">
          <table className="w-full min-w-[660px] table-fixed border-separate border-spacing-1.5">
            <thead>
              <tr>
                <th className="w-28 text-left text-[11px] font-bold uppercase tracking-wider text-slate-400 pb-1.5 pl-1">
                  Time Block
                </th>
                {meta.days.map((day) => (
                  <th
                    key={day}
                    className="text-center text-xs font-bold text-[#0b274d] pb-1.5 bg-slate-50 rounded-lg py-1.5 border border-slate-200/60"
                  >
                    {day.slice(0, 3)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {meta.slots.map((slot) => {
                const info = SHORT_SLOTS[slot.id] || { label: slot.label, time: slot.range };
                return (
                  <tr key={slot.id}>
                    <td className="align-middle pr-2 pl-1">
                      <div className="text-xs font-bold text-slate-800">{info.label}</div>
                      <div className="text-[11px] text-slate-400">{info.time}</div>
                    </td>
                    {meta.days.map((day) => {
                      const list = availGrid.get(`${day}::${slot.id}`) || [];
                      return (
                        <td
                          key={`${day}::${slot.id}`}
                          className="align-top p-2 rounded-xl bg-slate-50/70 border border-slate-200/70 min-h-[70px]"
                        >
                          {list.length === 0 ? (
                            <div className="text-center text-xs text-slate-300 py-3.5">—</div>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {list.map(({ intern, isBooked }) => (
                                <span
                                  key={intern.id}
                                  title={`${intern.name} (${intern.skills.join(', ') || 'No skills'})`}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold truncate max-w-full ${
                                    isBooked
                                      ? 'bg-sky-100 text-[#0369a1] border border-sky-200/80'
                                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200/90'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                      isBooked ? 'bg-[#0284c7]' : 'bg-emerald-500'
                                    }`}
                                  />
                                  {intern.name.split(' ')[0]}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* STEP 02: SECTIONS & TASK SCHEDULING */}
      <section className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-start gap-3">
          <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-[#0b274d] text-white text-[11px] font-bold tracking-wider uppercase shrink-0 mt-0.5">
            Step 02
          </span>
          <div>
            <h2 className="text-base font-bold text-[#0a1f3d]">
              Section Requirements &amp; Task Topics
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select a department section, write the task topic, and specify the day and time window.
            </p>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Clean Institutional Inline Task Form */}
          <form
            onSubmit={handleAddTask}
            className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-3.5"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Section / Department
                </label>
                <select
                  value={sectionChoice}
                  onChange={(e) => setSectionChoice(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300/90 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-[#0284c7]"
                >
                  {sections.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.name}
                    </option>
                  ))}
                  <option value="__new__">+ Create New Section...</option>
                </select>
              </div>

              {sectionChoice === '__new__' && (
                <div className="md:col-span-4">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    New Section Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newSectionName}
                    onChange={(e) => setNewSectionName(e.target.value)}
                    placeholder="e.g., AI Lab, Frontend, QA"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-sky-400 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                  />
                </div>
              )}

              <div className={sectionChoice === '__new__' ? 'md:col-span-4' : 'md:col-span-8'}>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Task Topic
                </label>
                <input
                  type="text"
                  required
                  value={taskTopic}
                  onChange={(e) => setTaskTopic(e.target.value)}
                  placeholder="Write task topic (e.g., Build dashboard navbar, QA checkout flow)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300/90 bg-white text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-[#0284c7]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Day</label>
                <select
                  value={taskDay}
                  onChange={(e) => setTaskDay(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300/90 bg-white text-sm text-slate-800 focus:outline-none focus:border-[#0284c7]"
                >
                  <option value="Flexible">Any Day</option>
                  {meta.days.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div className={taskSlot === 'custom' ? 'sm:col-span-3' : 'sm:col-span-4'}>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Time</label>
                <select
                  value={taskSlot}
                  onChange={(e) => setTaskSlot(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300/90 bg-white text-sm text-slate-800 focus:outline-none focus:border-[#0284c7]"
                >
                  <option value="morning">Morning (9am – 12pm)</option>
                  <option value="afternoon">Afternoon (12pm – 3pm)</option>
                  <option value="late_afternoon">Evening (3pm – 6pm)</option>
                  <option value="flexible">Any Time</option>
                  <option value="custom">Custom Time...</option>
                </select>
              </div>

              {taskSlot === 'custom' && (
                <div className="sm:col-span-3 flex items-center gap-1.5">
                  <div className="flex-1">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      From
                    </label>
                    <input
                      type="time"
                      value={customStart}
                      onChange={(e) => setCustomStart(e.target.value)}
                      className="w-full px-2 py-2.5 rounded-xl border border-sky-400 bg-white text-xs font-semibold text-slate-800"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      To
                    </label>
                    <input
                      type="time"
                      value={customEnd}
                      onChange={(e) => setCustomEnd(e.target.value)}
                      className="w-full px-2 py-2.5 rounded-xl border border-sky-400 bg-white text-xs font-semibold text-slate-800"
                    />
                  </div>
                </div>
              )}

              <div className={taskSlot === 'custom' ? 'sm:col-span-1' : 'sm:col-span-2'}>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Interns</label>
                <select
                  value={internsNeeded}
                  onChange={(e) => setInternsNeeded(Number(e.target.value))}
                  className="w-full px-2.5 py-2.5 rounded-xl border border-slate-300/90 bg-white text-sm text-slate-800"
                >
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>

              <div className={taskSlot === 'custom' ? 'sm:col-span-2' : 'sm:col-span-3'}>
                <button
                  type="submit"
                  disabled={addingTask}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0b274d] to-[#0284c7] hover:from-[#0a1f3d] hover:to-[#0369a1] text-white text-sm font-semibold shadow-xs transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Task
                </button>
              </div>
            </div>
          </form>

          {/* Section Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sections.map((sec) => {
              const secTasks = tasks.filter((t) => t.section_id === sec.id);
              return (
                <div
                  key={sec.id}
                  className="rounded-xl border border-slate-200/90 bg-white overflow-hidden flex flex-col shadow-2xs"
                >
                  <div
                    className="h-1 w-full"
                    style={{ backgroundColor: sec.color }}
                  />
                  <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: sec.color }}
                      />
                      <span className="text-sm font-bold text-[#0a1f3d] truncate">{sec.name}</span>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-500">
                        {secTasks.length}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteSection(sec)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      title="Delete section"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="p-3 space-y-2 flex-1">
                    {secTasks.length === 0 ? (
                      <p className="text-xs text-slate-400 italic py-4 text-center">
                        No tasks scheduled in this section yet
                      </p>
                    ) : (
                      secTasks.map((t) => {
                        const timeText = t.custom_time
                          ? t.custom_time
                          : t.slot === 'flexible'
                          ? 'Any time'
                          : `${SHORT_SLOTS[t.slot]?.label || t.slot} (${SHORT_SLOTS[t.slot]?.time || ''})`;
                        const assignedCount = (assignmentsByTask.get(t.id) || []).length;
                        const covered = assignedCount >= (t.interns_needed || 1);

                        return (
                          <div
                            key={t.id}
                            className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/60 hover:border-slate-300/80 transition flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="text-xs font-bold text-slate-800 leading-snug">
                                {t.title}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                                <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-md border border-slate-200/80 font-medium text-slate-600">
                                  <Calendar className="w-3 h-3 text-[#0284c7]" />
                                  {t.day}
                                </span>
                                <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-md border border-slate-200/80 font-medium text-slate-600">
                                  <Clock className="w-3 h-3 text-[#0284c7]" />
                                  {timeText}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md font-semibold ${
                                    covered
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-amber-50 text-amber-700'
                                  }`}
                                >
                                  {assignedCount}/{t.interns_needed} intern
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteTask(t.id)}
                              className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0 transition cursor-pointer"
                              title="Delete task"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* STEP 03: AI AUTO-ASSIGNMENT CONSOLE */}
      <section className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="p-5 sm:p-6 bg-gradient-to-r from-[#071a34] via-[#0b274d] to-[#0284c7] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[10px] font-bold uppercase tracking-wider text-sky-200">
              <Sparkles className="w-3 h-3" />
              Step 03 • Automated Allocation
            </div>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight">
              AI Auto-Assignment Console
            </h2>
            <p className="text-xs sm:text-sm text-sky-100/90">
              Matches available interns to open tasks based on schedule, skills, and balanced workload.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleRunAI}
              disabled={runningAI}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white hover:bg-sky-50 text-[#0b274d] font-bold text-sm shadow-md transition cursor-pointer disabled:opacity-60"
            >
              {runningAI ? (
                <RefreshCw className="w-4 h-4 animate-spin text-[#0284c7]" />
              ) : (
                <Sparkles className="w-4 h-4 text-[#0284c7]" />
              )}
              {runningAI ? 'Allocating...' : 'Auto-Assign with AI'}
            </button>
            {assignments.length > 0 && (
              <button
                type="button"
                onClick={handleClearAssignments}
                className="px-3.5 py-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-semibold transition cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {unfilledAlerts.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5">
              <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                Action Needed — Unfilled Task Slots
              </div>
              {unfilledAlerts.map((u, idx) => (
                <div key={idx} className="text-xs text-amber-800">
                  • <span className="font-semibold">{u.task_title}</span>: {u.reason}
                </div>
              ))}
            </div>
          )}

          {assignments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 py-10 px-4 text-center">
              <Sparkles className="w-8 h-8 text-sky-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-800">
                Ready to allocate {stats.totalSlotsNeeded} intern slot(s) across {tasks.length} tasks
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Click &ldquo;Auto-Assign with AI&rdquo; above to generate the conflict-free schedule.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-slate-100 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  {stats.totalAssignedSlots} of {stats.totalSlotsNeeded} slots assigned ({stats.coveragePercent}%)
                </span>
                <span className="text-slate-400">
                  Use any dropdown to manually override an assignment
                </span>
              </div>

              {tasks.map((task) => {
                const taskAssns = assignmentsByTask.get(task.id) || [];
                if (taskAssns.length === 0) return null;
                const sec = sectionById.get(task.section_id);

                return taskAssns.map((a) => {
                  const slotInfo = SHORT_SLOTS[a.assigned_slot];
                  const displayTime = task.custom_time
                    ? task.custom_time
                    : `${slotInfo?.label || a.assigned_slot} (${slotInfo?.time || ''})`;

                  return (
                    <div
                      key={a.id}
                      className="p-4 rounded-xl border border-slate-200/90 bg-slate-50/50 hover:bg-white hover:border-sky-200 transition flex flex-col md:flex-row md:items-center justify-between gap-3.5"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {sec && (
                            <span
                              className="text-[11px] font-bold px-2.5 py-0.5 rounded-md text-white"
                              style={{ backgroundColor: sec.color }}
                            >
                              {sec.name}
                            </span>
                          )}
                          <span className="text-sm font-bold text-[#0a1f3d]">{task.title}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
                            <Clock className="w-3 h-3 text-[#0284c7]" />
                            {a.assigned_day} · {displayTime}
                          </span>
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Sparkles className="w-3 h-3 text-[#0284c7] shrink-0" />
                            {a.ai_reason}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          value={a.intern_id}
                          onChange={(e) => handleQuickSwap(a, e.target.value)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300/90 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#0284c7]"
                          title="Reassign to another intern"
                        >
                          {interns.map((i) => (
                            <option key={i.id} value={i.id}>
                              {i.name}
                            </option>
                          ))}
                        </select>
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                          {a.match_score}% match
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveAssignment(a.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          title="Remove assignment"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                });
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
