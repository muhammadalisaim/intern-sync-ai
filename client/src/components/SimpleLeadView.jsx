import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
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

  // Ultra-simple inline task form: Section -> Topic -> Day -> Time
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

  // AI run state
  const [runningAI, setRunningAI] = useState(false);
  const [unfilledAlerts, setUnfilledAlerts] = useState([]);

  const internById = useMemo(() => new Map(interns.map((i) => [i.id, i])), [interns]);
  const sectionById = useMemo(() => new Map(sections.map((s) => [s.id, s])), [sections]);

  const assignmentsByTask = useMemo(() => {
    const map = new Map();
    for (const a of assignments) {
      if (!map.has(a.task_id)) map.set(a.task_id, []);
      map.get(a.task_id).push(a);
    }
    return map;
  }, [assignments]);

  // Availability lookup: `${day}::${slot}` -> [{ intern, isBooked }]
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
      notify('Task added! Click "Auto-Assign with AI" below.');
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
    if (!window.confirm(`Delete section "${sec.name}" and its tasks?`)) return;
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
      notify(`AI assigned ${res.metrics.newlyAssigned} task slot(s) automatically!`);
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
      notify('Cleared assignments.');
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
        ai_reason: 'Updated by Lead',
      });
      onStateChange(res.state);
      notify('Updated intern assignment.');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* STEP 1: VIEW INTERN AVAILABILITY */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              1. Available Interns ({interns.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Green = free • Purple = assigned a task
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {interns.map((i) => (
              <span
                key={i.id}
                title={i.skills.join(', ')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700"
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: i.avatar_color }}
                />
                <span className="font-medium">{i.name.split(' ')[0]}</span>
                {i.skills[0] && <span className="text-slate-400">• {i.skills[0]}</span>}
              </span>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] table-fixed border-separate border-spacing-1.5">
            <thead>
              <tr>
                <th className="w-24 text-left text-xs font-semibold text-slate-400 pb-1">Time</th>
                {meta.days.map((day) => (
                  <th key={day} className="text-center text-xs font-semibold text-slate-700 pb-1">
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
                    <td className="align-middle pr-1">
                      <div className="text-xs font-semibold text-slate-800">{info.label}</div>
                      <div className="text-[11px] text-slate-400">{info.time}</div>
                    </td>
                    {meta.days.map((day) => {
                      const list = availGrid.get(`${day}::${slot.id}`) || [];
                      return (
                        <td
                          key={`${day}::${slot.id}`}
                          className="align-top p-1.5 rounded-xl bg-slate-50/80 border border-slate-200/70 min-h-[64px]"
                        >
                          {list.length === 0 ? (
                            <div className="text-center text-xs text-slate-300 py-3">—</div>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {list.map(({ intern, isBooked }) => (
                                <span
                                  key={intern.id}
                                  title={`${intern.name} (${intern.skills.join(', ') || 'No skills'})`}
                                  className={`px-2 py-0.5 rounded-md text-[11px] font-medium truncate max-w-full ${
                                    isBooked
                                      ? 'bg-indigo-100 text-indigo-800'
                                      : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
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

      {/* STEP 2: SIMPLE SECTION + TOPIC + DAY + TIME */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            2. Add Task Topic, Day &amp; Time
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Select a section, write the task topic, and choose the day and time yourself.
          </p>
        </div>

        <form
          onSubmit={handleAddTask}
          className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            {/* Section Option */}
            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Section</label>
              <select
                value={sectionChoice}
                onChange={(e) => setSectionChoice(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              >
                {sections.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.name}
                  </option>
                ))}
                <option value="__new__">+ New Section...</option>
              </select>
            </div>

            {sectionChoice === '__new__' && (
              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  New Section Name
                </label>
                <input
                  type="text"
                  required
                  value={newSectionName}
                  onChange={(e) => setNewSectionName(e.target.value)}
                  placeholder="e.g., Frontend, QA, Design"
                  className="w-full px-3 py-2.5 rounded-xl border border-indigo-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            )}

            {/* Task Topic */}
            <div className={sectionChoice === '__new__' ? 'md:col-span-4' : 'md:col-span-8'}>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Task Topic</label>
              <input
                type="text"
                required
                value={taskTopic}
                onChange={(e) => setTaskTopic(e.target.value)}
                placeholder="Write task topic (e.g., Build login screen, QA checkout)"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            {/* Day */}
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Day</label>
              <select
                value={taskDay}
                onChange={(e) => setTaskDay(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm"
              >
                <option value="Flexible">Any Day</option>
                {meta.days.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            {/* Time */}
            <div className={taskSlot === 'custom' ? 'sm:col-span-3' : 'sm:col-span-4'}>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Time</label>
              <select
                value={taskSlot}
                onChange={(e) => setTaskSlot(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm"
              >
                <option value="morning">Morning (9am – 12pm)</option>
                <option value="afternoon">Afternoon (12pm – 3pm)</option>
                <option value="late_afternoon">Evening (3pm – 6pm)</option>
                <option value="flexible">Any Time</option>
                <option value="custom">Custom Time...</option>
              </select>
            </div>

            {/* Custom Time Picker */}
            {taskSlot === 'custom' && (
              <div className="sm:col-span-3 flex items-center gap-1.5">
                <div className="flex-1">
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">From</label>
                  <input
                    type="time"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="w-full px-2 py-2 rounded-xl border border-indigo-300 bg-white text-xs font-medium"
                  />
                </div>
                <div className="flex-1">
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">To</label>
                  <input
                    type="time"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="w-full px-2 py-2 rounded-xl border border-indigo-300 bg-white text-xs font-medium"
                  />
                </div>
              </div>
            )}

            {/* Interns Needed */}
            <div className={taskSlot === 'custom' ? 'sm:col-span-1' : 'sm:col-span-2'}>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Interns</label>
              <select
                value={internsNeeded}
                onChange={(e) => setInternsNeeded(Number(e.target.value))}
                className="w-full px-2.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>

            {/* Submit */}
            <div className={taskSlot === 'custom' ? 'sm:col-span-2' : 'sm:col-span-3'}>
              <button
                type="submit"
                disabled={addingTask}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Task
              </button>
            </div>
          </div>
        </form>

        {/* Compact Section + Task List */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {sections.map((sec) => {
            const secTasks = tasks.filter((t) => t.section_id === sec.id);
            return (
              <div
                key={sec.id}
                className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col"
              >
                <div className="px-4 py-2.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: sec.color }}
                    />
                    <span className="text-sm font-semibold text-slate-900 truncate">{sec.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteSection(sec)}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    title="Delete section"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="p-3 space-y-2 flex-1">
                  {secTasks.length === 0 ? (
                    <p className="text-xs text-slate-400 italic py-2 text-center">
                      No tasks added yet
                    </p>
                  ) : (
                    secTasks.map((t) => {
                      const timeText = t.custom_time
                        ? t.custom_time
                        : t.slot === 'flexible'
                        ? 'Any time'
                        : `${SHORT_SLOTS[t.slot]?.label || t.slot} (${SHORT_SLOTS[t.slot]?.time || ''})`;
                      return (
                        <div
                          key={t.id}
                          className="p-2.5 rounded-lg bg-slate-50/70 border border-slate-100 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-800">{t.title}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {t.day} • {timeText} • Need {t.interns_needed}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteTask(t.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 shrink-0 cursor-pointer"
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
      </section>

      {/* STEP 3: AI AUTO-ASSIGN */}
      <section className="bg-white rounded-2xl border border-indigo-200/80 shadow-xs overflow-hidden">
        <div className="p-5 sm:p-6 bg-gradient-to-r from-indigo-600 to-violet-600 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Sparkles className="w-5 h-5" />
              3. AI Auto-Assign Tasks
            </h2>
            <p className="text-xs sm:text-sm text-indigo-100 mt-0.5">
              Click once — AI matches available interns to your tasks automatically.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRunAI}
              disabled={runningAI}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white hover:bg-indigo-50 text-indigo-700 font-bold text-sm shadow-sm transition cursor-pointer disabled:opacity-60"
            >
              {runningAI ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              {runningAI ? 'Assigning...' : 'Auto-Assign with AI'}
            </button>
            {assignments.length > 0 && (
              <button
                type="button"
                onClick={handleClearAssignments}
                className="px-3.5 py-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {unfilledAlerts.length > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
              <div className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                Some tasks still need an available intern:
              </div>
              {unfilledAlerts.map((u, idx) => (
                <div key={idx} className="text-xs text-amber-800">
                  • <span className="font-semibold">{u.task_title}</span>: {u.reason}
                </div>
              ))}
            </div>
          )}

          {assignments.length === 0 ? (
            <div className="text-center py-8 text-slate-500">
              <p className="text-sm font-medium text-slate-700">
                Ready to assign {stats.totalSlotsNeeded} intern slot(s) across {tasks.length} tasks
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Click &ldquo;Auto-Assign with AI&rdquo; above and assignments will appear here instantly.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-slate-500 pb-1">
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  {stats.totalAssignedSlots} of {stats.totalSlotsNeeded} slots assigned ({stats.coveragePercent}%)
                </span>
                <span>Swap any intern manually if needed</span>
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
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/40 flex flex-col md:flex-row md:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {sec && (
                            <span
                              className="text-[11px] font-semibold px-2 py-0.5 rounded-md text-white"
                              style={{ backgroundColor: sec.color }}
                            >
                              {sec.name}
                            </span>
                          )}
                          <span className="text-sm font-semibold text-slate-900">{task.title}</span>
                        </div>
                        <div className="text-xs text-slate-500">
                          {a.assigned_day} • {displayTime} —{' '}
                          <span className="text-slate-600">{a.ai_reason}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          value={a.intern_id}
                          onChange={(e) => handleQuickSwap(a, e.target.value)}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
                          title="Change assigned intern"
                        >
                          {interns.map((i) => (
                            <option key={i.id} value={i.id}>
                              {i.name}
                            </option>
                          ))}
                        </select>
                        <span className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                          {a.match_score}%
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
