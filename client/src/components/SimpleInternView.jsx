import React, { useMemo, useState } from 'react';
import {
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  Sparkles,
} from 'lucide-react';
import { api } from '../api';

const QUICK_SKILLS = [
  'React',
  'JavaScript',
  'Node.js',
  'Python',
  'SQL',
  'UI/UX Design',
  'Figma',
  'QA Testing',
  'Data Analysis',
  'Content Writing',
  'Marketing',
];

const SHORT_SLOTS = {
  morning: { label: 'Morning', time: '9am – 12pm' },
  afternoon: { label: 'Afternoon', time: '12pm – 3pm' },
  late_afternoon: { label: 'Evening', time: '3pm – 6pm' },
};

export default function SimpleInternView({ state, meta, onStateChange, notify }) {
  const { interns, sections, tasks, assignments } = state;
  const [savingText, setSavingText] = useState('');

  const currentIntern = interns[0] || null;

  const availSet = useMemo(() => {
    if (!currentIntern) return new Set();
    return new Set(currentIntern.availability.map((a) => `${a.day}::${a.slot}`));
  }, [currentIntern]);

  const sectionById = useMemo(() => new Map(sections.map((s) => [s.id, s])), [sections]);
  const taskById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  const myTasks = useMemo(() => {
    if (!currentIntern) return [];
    return assignments
      .filter((a) => a.intern_id === currentIntern.id)
      .map((a) => {
        const task = taskById.get(a.task_id);
        const section = task ? sectionById.get(task.section_id) : null;
        return { ...a, task, section };
      });
  }, [assignments, currentIntern, taskById, sectionById]);

  const bookedByKey = useMemo(() => {
    const map = new Map();
    for (const item of myTasks) {
      map.set(`${item.assigned_day}::${item.assigned_slot}`, item);
    }
    return map;
  }, [myTasks]);

  const saveSlotsImmediately = async (nextSet) => {
    if (!currentIntern) return;
    setSavingText('Saving...');
    try {
      const slots = [...nextSet].map((key) => {
        const [day, slot] = key.split('::');
        return { day, slot };
      });
      const res = await api.saveAvailability(currentIntern.id, slots);
      onStateChange(res.state);
      setSavingText('Saved ✓');
      setTimeout(() => setSavingText(''), 1800);
    } catch (err) {
      setSavingText('');
      notify(err.message, 'error');
    }
  };

  const toggleSlot = (day, slotId) => {
    const key = `${day}::${slotId}`;
    const next = new Set(availSet);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    saveSlotsImmediately(next);
  };

  const selectWeekdays = () => {
    const next = new Set();
    for (const day of meta.days.slice(0, 5)) {
      next.add(`${day}::morning`);
      next.add(`${day}::afternoon`);
    }
    saveSlotsImmediately(next);
  };

  const clearAvailability = () => {
    saveSlotsImmediately(new Set());
  };

  const toggleMySkill = async (skill) => {
    if (!currentIntern) return;
    const exists = currentIntern.skills.includes(skill);
    const updated = exists
      ? currentIntern.skills.filter((s) => s !== skill)
      : [...currentIntern.skills, skill];
    try {
      const res = await api.updateIntern(currentIntern.id, { skills: updated });
      onStateChange(res.state);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const toggleTaskDone = async (assignment) => {
    const nextStatus = assignment.status === 'completed' ? 'pending' : 'completed';
    try {
      const res = await api.updateAssignment(assignment.id, { status: nextStatus });
      onStateChange(res.state);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (!currentIntern) {
    return (
      <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
        Your intern profile could not be loaded. Please sign out and sign in again.
      </div>
    );
  }

  const completedCount = myTasks.filter((t) => t.status === 'completed').length;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Intern Profile & Stats Banner */}
      <section className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="bg-gradient-to-r from-[#071a34] via-[#0b274d] to-[#0284c7] px-5 sm:px-6 py-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center text-white font-bold text-base shrink-0">
              {currentIntern.name
                .split(' ')
                .map((w) => w[0])
                .slice(0, 2)
                .join('')
                .toUpperCase()}
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-200">
                Registered CAIPSD Intern
              </div>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight">
                Welcome, {currentIntern.name}
              </h1>
              <p className="text-xs text-sky-100/80">{currentIntern.email}</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 shrink-0">
            <div className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/15 text-center">
              <div className="text-base font-bold">{currentIntern.availability.length * 3}h</div>
              <div className="text-[10px] text-sky-200 uppercase font-semibold">Available</div>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/15 text-center">
              <div className="text-base font-bold">{myTasks.length}</div>
              <div className="text-[10px] text-sky-200 uppercase font-semibold">Assigned</div>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/15 text-center">
              <div className="text-base font-bold">{completedCount}</div>
              <div className="text-[10px] text-sky-200 uppercase font-semibold">Done</div>
            </div>
          </div>
        </div>

        {/* Skills Selection Bar */}
        <div className="px-5 sm:px-6 py-4 bg-white">
          <div className="text-xs font-semibold text-slate-600 mb-2">
            Your Skills <span className="font-normal text-slate-400">(tap to update for AI task matching)</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_SKILLS.map((skill) => {
              const has = currentIntern.skills.includes(skill);
              return (
                <button
                  key={skill}
                  type="button"
                  onClick={() => toggleMySkill(skill)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition cursor-pointer ${
                    has
                      ? 'bg-[#0284c7] text-white border-[#0284c7] shadow-2xs'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {has ? '✓ ' : '+ '}
                  {skill}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* STEP 01: WEEKLY AVAILABILITY GRID */}
      <section className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-[#0b274d] text-white text-[11px] font-bold tracking-wider uppercase shrink-0 mt-0.5">
              Step 01
            </span>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-bold text-[#0a1f3d]">
                  Weekly Availability Schedule
                </h2>
                {savingText && (
                  <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                    {savingText}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Tap any block to mark yourself available — changes save automatically.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={selectWeekdays}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition cursor-pointer"
            >
              Mon–Fri (9–3)
            </button>
            <button
              type="button"
              onClick={clearAvailability}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-600 font-semibold transition cursor-pointer"
            >
              Clear All
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 overflow-x-auto">
          <table className="w-full min-w-[560px] table-fixed border-separate border-spacing-2">
            <thead>
              <tr>
                <th className="w-28 text-left text-[11px] font-bold uppercase tracking-wider text-slate-400 pb-1">
                  Time Block
                </th>
                {meta.days.map((day) => (
                  <th
                    key={day}
                    className="text-center text-xs font-bold text-[#0b274d] bg-slate-50 rounded-lg py-1.5 border border-slate-200/60"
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
                    <td className="pr-1 align-middle">
                      <div className="text-xs font-bold text-slate-800">{info.label}</div>
                      <div className="text-[11px] text-slate-400">{info.time}</div>
                    </td>
                    {meta.days.map((day) => {
                      const key = `${day}::${slot.id}`;
                      const isFree = availSet.has(key);
                      const assigned = bookedByKey.get(key);

                      return (
                        <td key={key}>
                          <button
                            type="button"
                            onClick={() => toggleSlot(day, slot.id)}
                            className={`w-full h-16 rounded-xl border-2 font-semibold text-xs flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
                              assigned
                                ? 'bg-sky-50 border-[#0284c7] text-[#0b274d] shadow-2xs'
                                : isFree
                                ? 'bg-emerald-50 border-emerald-500 text-emerald-800 hover:bg-emerald-100/70 shadow-2xs'
                                : 'bg-slate-50 border-slate-200/80 text-slate-400 hover:border-slate-300 hover:bg-slate-100/60'
                            }`}
                          >
                            {assigned ? (
                              <>
                                <Sparkles className="w-3.5 h-3.5 text-[#0284c7]" />
                                <span className="text-[11px] px-1 truncate max-w-full font-bold">
                                  Assigned
                                </span>
                              </>
                            ) : isFree ? (
                              <>
                                <Check className="w-4 h-4 text-emerald-600 stroke-[2.5]" />
                                <span>Available</span>
                              </>
                            ) : (
                              <span className="font-normal text-slate-300">—</span>
                            )}
                          </button>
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

      {/* STEP 02: MY ASSIGNED TASKS */}
      <section className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-start gap-3">
          <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-[#0b274d] text-white text-[11px] font-bold tracking-wider uppercase shrink-0 mt-0.5">
            Step 02
          </span>
          <div>
            <h2 className="text-base font-bold text-[#0a1f3d]">
              My Assigned Tasks ({myTasks.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Updates automatically whenever your coordinator runs AI task allocation.
            </p>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          {myTasks.length === 0 ? (
            <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 py-10 px-4 text-center">
              <CalendarCheck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">No tasks assigned yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Keep your availability up to date above — newly assigned tasks will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {myTasks.map((item) => {
                const done = item.status === 'completed';
                const slotInfo = SHORT_SLOTS[item.assigned_slot];
                const displayTime = item.task?.custom_time
                  ? item.task.custom_time
                  : `${slotInfo?.label || item.assigned_slot} (${slotInfo?.time || ''})`;

                return (
                  <div
                    key={item.id}
                    className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 transition ${
                      done
                        ? 'bg-emerald-50/40 border-emerald-200'
                        : 'bg-slate-50/50 border-slate-200/90 hover:bg-white hover:border-sky-200'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {item.section && (
                          <span
                            className="text-[11px] font-bold px-2.5 py-0.5 rounded-md text-white"
                            style={{ backgroundColor: item.section.color }}
                          >
                            {item.section.name}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
                          <Clock className="w-3 h-3 text-[#0284c7]" />
                          {item.assigned_day} · {displayTime}
                        </span>
                      </div>
                      <div
                        className={`text-sm font-bold ${
                          done ? 'line-through text-slate-400' : 'text-[#0a1f3d]'
                        }`}
                      >
                        {item.task?.title}
                      </div>
                      {item.task?.description && (
                        <p className="text-xs text-slate-500">{item.task.description}</p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleTaskDone(item)}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border transition cursor-pointer shrink-0 self-start sm:self-center ${
                        done
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {done ? 'Completed' : 'Mark Done'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
