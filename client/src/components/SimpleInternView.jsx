import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, Sparkles } from 'lucide-react';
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
        Your intern profile could not be loaded. Please log out and sign in again.
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Welcome & My Skills */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6">
        <div className="flex items-center gap-3.5">
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center text-white font-bold text-base shrink-0 shadow-xs"
            style={{ backgroundColor: currentIntern.avatar_color }}
          >
            {currentIntern.name
              .split(' ')
              .map((w) => w[0])
              .slice(0, 2)
              .join('')
              .toUpperCase()}
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Welcome, {currentIntern.name}
            </h1>
            <p className="text-xs text-slate-500">
              {currentIntern.email} • {currentIntern.availability.length * 3}h available this week
            </p>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-100">
          <div className="text-xs font-semibold text-slate-500 mb-2">
            Tap your skills (helps AI match the best tasks to you):
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_SKILLS.map((skill) => {
              const has = currentIntern.skills.includes(skill);
              return (
                <button
                  key={skill}
                  type="button"
                  onClick={() => toggleMySkill(skill)}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                    has
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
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

      {/* Step 1: Tap Availability Grid (Auto-saves!) */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-semibold text-slate-900">
                1. Tap when you are available
              </h2>
              {savingText && (
                <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                  {savingText}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Tap any time slot to mark yourself free — it saves automatically.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={selectWeekdays}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition cursor-pointer"
            >
              Mon–Fri (9–3)
            </button>
            <button
              type="button"
              onClick={clearAvailability}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-600 font-medium transition cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] table-fixed border-separate border-spacing-2">
            <thead>
              <tr>
                <th className="w-28 text-left text-xs font-semibold text-slate-400 pb-1">
                  Time
                </th>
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
                    <td className="pr-1 align-middle">
                      <div className="text-xs font-semibold text-slate-800">{info.label}</div>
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
                                ? 'bg-indigo-50 border-indigo-400 text-indigo-800'
                                : isFree
                                ? 'bg-emerald-50 border-emerald-400 text-emerald-800 hover:bg-emerald-100/70'
                                : 'bg-slate-50 border-slate-200/80 text-slate-400 hover:border-slate-300'
                            }`}
                          >
                            {assigned ? (
                              <>
                                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                                <span className="text-[11px] px-1 truncate max-w-full">
                                  Task
                                </span>
                              </>
                            ) : isFree ? (
                              <>
                                <Check className="w-4 h-4 text-emerald-600 stroke-[2.5]" />
                                <span>Free</span>
                              </>
                            ) : (
                              <span className="font-normal">—</span>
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

      {/* Step 2: My Assigned Tasks */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-slate-900">
            2. Your Assigned Tasks ({myTasks.length})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tasks automatically assigned to you by AI will appear here.
          </p>
        </div>

        {myTasks.length === 0 ? (
          <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
            No tasks assigned yet — once you mark your free times above, your Admin/Lead can auto-assign tasks.
          </div>
        ) : (
          <div className="space-y-2.5">
            {myTasks.map((item) => {
              const done = item.status === 'completed';
              const slotInfo = SHORT_SLOTS[item.assigned_slot];
              return (
                <div
                  key={item.id}
                  className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                    done
                      ? 'bg-emerald-50/40 border-emerald-200'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {item.section && (
                        <span
                          className="text-[11px] font-semibold px-2 py-0.5 rounded-md text-white"
                          style={{ backgroundColor: item.section.color }}
                        >
                          {item.section.name}
                        </span>
                      )}
                      <span className="text-xs font-medium text-slate-500">
                        {item.assigned_day} •{' '}
                        {item.task?.custom_time
                          ? item.task.custom_time
                          : `${slotInfo?.label || item.assigned_slot} (${slotInfo?.time})`}
                      </span>
                    </div>
                    <div
                      className={`text-sm font-semibold ${
                        done ? 'line-through text-slate-400' : 'text-slate-900'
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
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer shrink-0 self-start sm:self-center ${
                      done
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {done ? 'Done' : 'Mark Done'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
