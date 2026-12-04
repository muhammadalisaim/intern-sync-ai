import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  Plus,
  Save,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { api } from '../api';
import SkillPicker from './SkillPicker';

const PRIORITY_STYLES = {
  critical: 'bg-rose-50 text-rose-700 border-rose-200',
  high: 'bg-amber-50 text-amber-700 border-amber-200',
  medium: 'bg-sky-50 text-sky-700 border-sky-200',
  low: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function InternPortal({ state, meta, onStateChange, notify }) {
  const { interns, sections, tasks, assignments } = state;
  const [selectedInternId, setSelectedInternId] = useState(() => interns[0]?.id || null);
  const [draftSlots, setDraftSlots] = useState(new Set());
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // Modal state for adding/editing intern profile
  const [modalOpen, setModalOpen] = useState(false);
  const [editingIntern, setEditingIntern] = useState(null);
  const [form, setForm] = useState({
    name: '',
    email: '',
    department: 'Engineering',
    skills: [],
    max_hours: 18,
    notes: '',
  });

  useEffect(() => {
    if (!interns.some((i) => i.id === selectedInternId)) {
      setSelectedInternId(interns[0]?.id || null);
    }
  }, [interns, selectedInternId]);

  const currentIntern = useMemo(
    () => interns.find((i) => i.id === selectedInternId) || null,
    [interns, selectedInternId]
  );

  useEffect(() => {
    if (!currentIntern) {
      setDraftSlots(new Set());
      setDirty(false);
      return;
    }
    const next = new Set(currentIntern.availability.map((a) => `${a.day}::${a.slot}`));
    setDraftSlots(next);
    setDirty(false);
  }, [currentIntern]);

  const sectionById = useMemo(() => new Map(sections.map((s) => [s.id, s])), [sections]);
  const taskById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const slotById = useMemo(() => new Map(meta.slots.map((s) => [s.id, s])), [meta.slots]);

  const myAssignments = useMemo(() => {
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
    for (const a of myAssignments) {
      map.set(`${a.assigned_day}::${a.assigned_slot}`, a);
    }
    return map;
  }, [myAssignments]);

  const toggleSlot = (day, slotId) => {
    const key = `${day}::${slotId}`;
    setDraftSlots((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
    setDirty(true);
  };

  const applyPreset = (preset) => {
    const next = new Set();
    const weekdays = meta.days.slice(0, 5);
    if (preset === 'weekdays_core') {
      for (const d of weekdays) {
        next.add(`${d}::morning`);
        next.add(`${d}::afternoon`);
      }
    } else if (preset === 'mornings') {
      for (const d of weekdays) next.add(`${d}::morning`);
    } else if (preset === 'afternoons') {
      for (const d of weekdays) {
        next.add(`${d}::afternoon`);
        next.add(`${d}::late_afternoon`);
      }
    }
    setDraftSlots(next);
    setDirty(true);
  };

  const handleSaveAvailability = async () => {
    if (!currentIntern) return;
    setSaving(true);
    try {
      const slots = [...draftSlots].map((k) => {
        const [day, slot] = k.split('::');
        return { day, slot };
      });
      const res = await api.saveAvailability(currentIntern.id, slots);
      onStateChange(res.state);
      setDirty(false);
      notify(`Saved ${slots.length} available slot(s) for ${currentIntern.name}.`);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const openAddModal = () => {
    setEditingIntern(null);
    setForm({
      name: '',
      email: '',
      department: 'Engineering',
      skills: [],
      max_hours: 18,
      notes: '',
    });
    setModalOpen(true);
  };

  const openEditModal = () => {
    if (!currentIntern) return;
    setEditingIntern(currentIntern);
    setForm({
      name: currentIntern.name,
      email: currentIntern.email,
      department: currentIntern.department,
      skills: currentIntern.skills || [],
      max_hours: currentIntern.max_hours || 18,
      notes: currentIntern.notes || '',
    });
    setModalOpen(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      if (editingIntern) {
        const res = await api.updateIntern(editingIntern.id, form);
        onStateChange(res.state);
        notify(`Updated profile for ${form.name}.`);
      } else {
        const res = await api.createIntern(form);
        onStateChange(res.state);
        setSelectedInternId(res.id);
        notify(`Added intern ${form.name}. Now select their weekly availability!`);
      }
      setModalOpen(false);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDeleteIntern = async () => {
    if (!currentIntern) return;
    if (!window.confirm(`Remove ${currentIntern.name} and all their availability & assignments?`)) return;
    try {
      const res = await api.deleteIntern(currentIntern.id);
      onStateChange(res.state);
      notify(`Removed ${currentIntern.name}.`);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleStatusChange = async (assignmentId, status) => {
    try {
      const res = await api.updateAssignment(assignmentId, { status });
      onStateChange(res.state);
      notify(`Task marked as ${status.replace('_', ' ')}.`);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const selectedHours = draftSlots.size * 3;

  return (
    <div className="space-y-6">
      {/* Intern Switcher & Action Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Select Intern Profile
            </div>
            <div className="flex flex-wrap gap-2">
              {interns.map((intern) => {
                const active = intern.id === currentIntern?.id;
                return (
                  <button
                    key={intern.id}
                    type="button"
                    onClick={() => setSelectedInternId(intern.id)}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-sm font-medium border transition cursor-pointer ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 ring-2 ring-white/80"
                      style={{ backgroundColor: intern.avatar_color }}
                    />
                    {intern.name}
                    <span
                      className={`text-[11px] px-1.5 py-0.2 rounded-md ${
                        active ? 'bg-white/20 text-white' : 'bg-white text-slate-500 border border-slate-200'
                      }`}
                    >
                      {intern.availability.length * 3}h
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition shadow-xs shrink-0 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Add New Intern
          </button>
        </div>

        {currentIntern && (
          <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center text-white font-semibold text-base shrink-0 shadow-xs"
                style={{ backgroundColor: currentIntern.avatar_color }}
              >
                {currentIntern.name
                  .split(' ')
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase()}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-slate-900">{currentIntern.name}</h2>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                    {currentIntern.department}
                  </span>
                  <span className="text-xs text-slate-400">{currentIntern.email}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  {currentIntern.skills.length > 0 ? (
                    currentIntern.skills.map((skill) => (
                      <span
                        key={skill}
                        className="px-2 py-0.5 rounded-md text-xs font-medium bg-indigo-50 text-indigo-700"
                      >
                        {skill}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-400 italic">No skills added yet</span>
                  )}
                </div>
                {currentIntern.notes && (
                  <p className="text-xs text-slate-500 mt-1.5">{currentIntern.notes}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="text-right mr-2">
                <div className="text-xs text-slate-500">Weekly Capacity</div>
                <div className="text-sm font-semibold text-slate-900">
                  {currentIntern.assigned_hours}h assigned / {currentIntern.max_hours}h max
                </div>
              </div>
              <button
                type="button"
                onClick={openEditModal}
                className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 transition cursor-pointer"
                title="Edit intern profile"
              >
                <Edit3 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleDeleteIntern}
                className="p-2 rounded-lg border border-slate-200 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 text-slate-500 transition cursor-pointer"
                title="Remove intern"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {!currentIntern ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center">
          <UserPlus className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-800">No intern profiles yet</h3>
          <p className="text-sm text-slate-500 mt-1 mb-4">
            Add your first intern profile so they can mark their weekly availability.
          </p>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add First Intern
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Weekly Availability Picker */}
          <div className="xl:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <CalendarCheck className="w-4.5 h-4.5 text-indigo-600" />
                  Weekly Availability Grid
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Click time blocks to mark when {currentIntern.name.split(' ')[0]} is available to work ({selectedHours} hrs selected).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {dirty && (
                  <span className="text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
                    Unsaved changes
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleSaveAvailability}
                  disabled={saving || !dirty}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium transition cursor-pointer ${
                    dirty
                      ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Save Availability'}
                </button>
              </div>
            </div>

            {/* Quick Presets */}
            <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-slate-500 mr-1">Quick presets:</span>
                <button
                  type="button"
                  onClick={() => applyPreset('weekdays_core')}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  Mon–Fri (9–3)
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('mornings')}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  Mornings Only
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('afternoons')}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  Afternoons Only
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('clear')}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium bg-white border border-slate-200 text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                >
                  Clear All
                </button>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Available
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500" /> Assigned Task
                </span>
              </div>
            </div>

            <div className="p-5 overflow-x-auto">
              <table className="w-full min-w-[600px] border-separate border-spacing-2">
                <thead>
                  <tr>
                    <th className="text-left text-xs font-semibold text-slate-500 pb-1 w-36">
                      Time Block
                    </th>
                    {meta.days.map((day) => (
                      <th
                        key={day}
                        className="text-center text-xs font-semibold text-slate-700 pb-1"
                      >
                        {day.slice(0, 3)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {meta.slots.map((slot) => (
                    <tr key={slot.id}>
                      <td className="pr-2 align-middle">
                        <div className="text-xs font-semibold text-slate-800">{slot.label}</div>
                        <div className="text-[11px] text-slate-400">{slot.range}</div>
                      </td>
                      {meta.days.map((day) => {
                        const key = `${day}::${slot.id}`;
                        const isAvail = draftSlots.has(key);
                        const booked = bookedByKey.get(key);

                        return (
                          <td key={key} className="align-top">
                            <button
                              type="button"
                              onClick={() => toggleSlot(day, slot.id)}
                              className={`w-full min-h-[72px] p-2 rounded-xl border text-left transition flex flex-col justify-between cursor-pointer ${
                                booked
                                  ? 'bg-indigo-50 border-indigo-300 text-indigo-900 shadow-2xs'
                                  : isAvail
                                  ? 'bg-emerald-50/90 border-emerald-300 text-emerald-900 hover:bg-emerald-100/80 shadow-2xs'
                                  : 'bg-slate-50/70 border-slate-200/80 text-slate-400 hover:border-slate-300 hover:bg-slate-100/70'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-semibold">
                                  {booked ? 'Assigned' : isAvail ? 'Available' : 'Off'}
                                </span>
                                {isAvail && (
                                  <span
                                    className={`w-4 h-4 rounded-full flex items-center justify-center ${
                                      booked ? 'bg-indigo-600 text-white' : 'bg-emerald-500 text-white'
                                    }`}
                                  >
                                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                                  </span>
                                )}
                              </div>
                              {booked ? (
                                <div className="text-[11px] leading-tight font-medium text-indigo-800 line-clamp-2 mt-1">
                                  {booked.task?.title}
                                </div>
                              ) : (
                                <div className="text-[10px] opacity-70 mt-1">
                                  {isAvail ? '3h open' : 'Click to add'}
                                </div>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Assigned Tasks for Current Intern */}
          <div className="xl:col-span-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs flex flex-col overflow-hidden">
            <div className="p-5 border-b border-slate-100">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4.5 h-4.5 text-indigo-600" />
                My Assigned Tasks ({myAssignments.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tasks automatically matched by AI or assigned by leads.
              </p>
            </div>

            <div className="p-4 space-y-3 flex-1 overflow-y-auto max-h-[540px]">
              {myAssignments.length === 0 ? (
                <div className="text-center py-10 px-4">
                  <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-700">No tasks assigned yet</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Save your availability, then head to the Lead AI Assignment tab to auto-assign tasks.
                  </p>
                </div>
              ) : (
                myAssignments.map((item) => {
                  const slotObj = slotById.get(item.assigned_slot);
                  return (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          {item.section && (
                            <span
                              className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-md text-white mb-1.5"
                              style={{ backgroundColor: item.section.color }}
                            >
                              {item.section.name}
                            </span>
                          )}
                          <h4 className="text-sm font-semibold text-slate-900 leading-snug">
                            {item.task?.title || 'Assigned Task'}
                          </h4>
                        </div>
                        {item.task && (
                          <span
                            className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border shrink-0 ${
                              PRIORITY_STYLES[item.task.priority] || PRIORITY_STYLES.medium
                            }`}
                          >
                            {item.task.priority}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1 bg-white border border-slate-200 px-2 py-0.5 rounded-md font-medium">
                          <Clock className="w-3 h-3 text-indigo-500" />
                          {item.assigned_day} • {slotObj?.label || item.assigned_slot}
                        </span>
                        <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                          {item.match_score}% AI Match
                        </span>
                      </div>

                      {item.ai_reason && (
                        <p className="text-[11px] text-slate-500 bg-white rounded-lg p-2 border border-slate-100">
                          {item.ai_reason}
                        </p>
                      )}

                      <div className="flex items-center gap-1.5 pt-1">
                        {['pending', 'in_progress', 'completed'].map((st) => {
                          const active = item.status === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={() => handleStatusChange(item.id, st)}
                              className={`flex-1 py-1 px-2 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                                active
                                  ? st === 'completed'
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : st === 'in_progress'
                                    ? 'bg-indigo-600 text-white border-indigo-600'
                                    : 'bg-slate-800 text-white border-slate-800'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {st === 'completed' && active && (
                                <CheckCircle2 className="w-3 h-3 inline mr-1 -mt-0.5" />
                              )}
                              {st === 'in_progress' ? 'In Progress' : st[0].toUpperCase() + st.slice(1)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Intern Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingIntern ? 'Edit Intern Profile' : 'Add New Intern'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveProfile} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Full Name *</label>
                  <input
                    required
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g., Daniyal Siddiqui"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Email *</label>
                  <input
                    required
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="daniyal@company.com"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Track / Department</label>
                  <input
                    type="text"
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    placeholder="e.g., Frontend Engineering"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Max Weekly Hours (3–45)
                  </label>
                  <input
                    type="number"
                    min={3}
                    max={45}
                    step={3}
                    value={form.max_hours}
                    onChange={(e) => setForm({ ...form, max_hours: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>

              <SkillPicker
                label="Skills & Strengths (used by AI for matching)"
                selected={form.skills}
                suggestions={meta.suggestedSkills}
                onChange={(skills) => setForm({ ...form, skills })}
              />

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Notes / Preferences</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional preferences, tools, or focus areas..."
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs cursor-pointer"
                >
                  {editingIntern ? 'Save Changes' : 'Create Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
