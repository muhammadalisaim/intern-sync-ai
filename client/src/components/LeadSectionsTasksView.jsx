import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Clock,
  Edit3,
  FolderPlus,
  Layers,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api';
import SkillPicker from './SkillPicker';

const PRIORITY_BADGE = {
  critical: 'bg-rose-50 text-rose-700 border-rose-200',
  high: 'bg-amber-50 text-amber-700 border-amber-200',
  medium: 'bg-sky-50 text-sky-700 border-sky-200',
  low: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function LeadSectionsTasksView({ state, meta, onStateChange, notify, onJumpToAI }) {
  const { sections, tasks, assignments, interns } = state;
  const [selectedSectionId, setSelectedSectionId] = useState('all');

  // Section modal
  const [sectionModalOpen, setSectionModalOpen] = useState(false);
  const [editingSection, setEditingSection] = useState(null);
  const [sectionForm, setSectionForm] = useState({
    name: '',
    lead_name: '',
    location: '',
    description: '',
    color: meta.sectionColors[0] || '#4f46e5',
  });

  // Task modal
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [taskForm, setTaskForm] = useState({
    section_id: sections[0]?.id || '',
    title: '',
    description: '',
    day: 'Flexible',
    slot: 'flexible',
    estimated_hours: 3,
    interns_needed: 1,
    required_skills: [],
    priority: 'medium',
  });

  const sectionById = useMemo(() => new Map(sections.map((s) => [s.id, s])), [sections]);
  const internById = useMemo(() => new Map(interns.map((i) => [i.id, i])), [interns]);
  const slotById = useMemo(() => new Map(meta.slots.map((s) => [s.id, s])), [meta.slots]);

  const assignmentsByTask = useMemo(() => {
    const map = new Map();
    for (const a of assignments) {
      if (!map.has(a.task_id)) map.set(a.task_id, []);
      map.get(a.task_id).push(a);
    }
    return map;
  }, [assignments]);

  const visibleTasks = useMemo(() => {
    if (selectedSectionId === 'all') return tasks;
    return tasks.filter((t) => t.section_id === Number(selectedSectionId));
  }, [tasks, selectedSectionId]);

  const openAddSection = () => {
    setEditingSection(null);
    setSectionForm({
      name: '',
      lead_name: '',
      location: 'Main Office / Remote',
      description: '',
      color: meta.sectionColors[sections.length % meta.sectionColors.length] || '#4f46e5',
    });
    setSectionModalOpen(true);
  };

  const openEditSection = (sec) => {
    setEditingSection(sec);
    setSectionForm({
      name: sec.name,
      lead_name: sec.lead_name,
      location: sec.location,
      description: sec.description,
      color: sec.color,
    });
    setSectionModalOpen(true);
  };

  const handleSaveSection = async (e) => {
    e.preventDefault();
    try {
      if (editingSection) {
        const res = await api.updateSection(editingSection.id, sectionForm);
        onStateChange(res.state);
        notify(`Updated section "${sectionForm.name}".`);
      } else {
        const res = await api.createSection(sectionForm);
        onStateChange(res.state);
        setSelectedSectionId(res.id);
        notify(`Created section "${sectionForm.name}". Now add tasks needed here!`);
      }
      setSectionModalOpen(false);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDeleteSection = async (sec) => {
    if (!window.confirm(`Delete section "${sec.name}" and all its tasks?`)) return;
    try {
      const res = await api.deleteSection(sec.id);
      onStateChange(res.state);
      if (selectedSectionId === sec.id) setSelectedSectionId('all');
      notify(`Deleted section "${sec.name}".`);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const openAddTask = (defaultSectionId = null) => {
    if (sections.length === 0) {
      notify('Please create a section first before adding tasks.', 'error');
      return;
    }
    setEditingTask(null);
    setTaskForm({
      section_id:
        defaultSectionId ||
        (selectedSectionId !== 'all' ? Number(selectedSectionId) : sections[0]?.id || ''),
      title: '',
      description: '',
      day: 'Flexible',
      slot: 'flexible',
      estimated_hours: 3,
      interns_needed: 1,
      required_skills: [],
      priority: 'high',
    });
    setTaskModalOpen(true);
  };

  const openEditTask = (task) => {
    setEditingTask(task);
    setTaskForm({
      section_id: task.section_id,
      title: task.title,
      description: task.description,
      day: task.day,
      slot: task.slot,
      estimated_hours: task.estimated_hours,
      interns_needed: task.interns_needed,
      required_skills: task.required_skills || [],
      priority: task.priority,
    });
    setTaskModalOpen(true);
  };

  const handleSaveTask = async (e) => {
    e.preventDefault();
    try {
      if (editingTask) {
        const res = await api.updateTask(editingTask.id, taskForm);
        onStateChange(res.state);
        notify(`Updated task "${taskForm.title}".`);
      } else {
        const res = await api.createTask(taskForm);
        onStateChange(res.state);
        notify(`Added task "${taskForm.title}". Run AI Auto-Assign to match available interns!`);
      }
      setTaskModalOpen(false);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDeleteTask = async (task) => {
    if (!window.confirm(`Delete task "${task.title}"?`)) return;
    try {
      const res = await api.deleteTask(task.id);
      onStateChange(res.state);
      notify(`Deleted task "${task.title}".`);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Sections Header & Grid */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Layers className="w-4.5 h-4.5 text-indigo-600" />
              Sections Where Interns Are Needed
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Define teams, pods, or work areas, then specify the tasks to be performed inside each section.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openAddSection}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition shadow-xs cursor-pointer"
            >
              <FolderPlus className="w-4 h-4" />
              Add Section
            </button>
            <button
              type="button"
              onClick={() => openAddTask()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Task
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {/* All Sections filter card */}
          <button
            type="button"
            onClick={() => setSelectedSectionId('all')}
            className={`text-left p-4 rounded-xl border transition cursor-pointer ${
              selectedSectionId === 'all'
                ? 'bg-indigo-50/70 border-indigo-500 ring-2 ring-indigo-500/15'
                : 'bg-slate-50/60 border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                Overview
              </span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700">
                {tasks.length} tasks
              </span>
            </div>
            <div className="text-sm font-semibold text-slate-900 mt-2">All Sections ({sections.length})</div>
            <p className="text-xs text-slate-500 mt-1">
              View and manage every task requirement across the organization.
            </p>
          </button>

          {sections.map((sec) => {
            const secTasks = tasks.filter((t) => t.section_id === sec.id);
            const needed = secTasks.reduce((s, t) => s + (t.interns_needed || 1), 0);
            const filled = secTasks.reduce(
              (s, t) => s + (assignmentsByTask.get(t.id)?.length || 0),
              0
            );
            const active = selectedSectionId === sec.id;

            return (
              <div
                key={sec.id}
                onClick={() => setSelectedSectionId(sec.id)}
                className={`group p-4 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
                  active
                    ? 'bg-white border-indigo-500 ring-2 ring-indigo-500/15 shadow-xs'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: sec.color }}
                      />
                      <h3 className="text-sm font-semibold text-slate-900 truncate">{sec.name}</h3>
                    </div>
                    <div
                      className="flex items-center gap-1 opacity-70 group-hover:opacity-100"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => openEditSection(sec)}
                        className="p-1 rounded-md hover:bg-slate-100 text-slate-500 cursor-pointer"
                        title="Edit section"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSection(sec)}
                        className="p-1 rounded-md hover:bg-rose-50 hover:text-rose-600 text-slate-400 cursor-pointer"
                        title="Delete section"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-1.5">
                    <span className="truncate">Lead: {sec.lead_name}</span>
                  </div>
                  {sec.location && (
                    <div className="flex items-center gap-1 text-[11px] text-slate-400 mt-0.5">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span className="truncate">{sec.location}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100 text-xs">
                  <span className="text-slate-500">{secTasks.length} task(s)</span>
                  <span
                    className={`font-semibold px-2 py-0.5 rounded-full ${
                      needed > 0 && filled >= needed
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {filled}/{needed} filled
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tasks List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Briefcase className="w-4.5 h-4.5 text-indigo-600" />
              Tasks to Be Performed ({visibleTasks.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {selectedSectionId === 'all'
                ? 'Showing tasks across all sections.'
                : `Filtered to ${sectionById.get(Number(selectedSectionId))?.name}.`}
            </p>
          </div>
          <button
            type="button"
            onClick={onJumpToAI}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold border border-indigo-200 transition cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Go to AI Auto-Assign →
          </button>
        </div>

        {visibleTasks.length === 0 ? (
          <div className="p-12 text-center">
            <Briefcase className="w-9 h-9 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-700">No tasks in this section yet</p>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Add a task requirement with needed skills, time slot, and headcount.
            </p>
            <button
              type="button"
              onClick={() => openAddTask()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Task
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleTasks.map((task) => {
              const section = sectionById.get(task.section_id);
              const taskAssignments = assignmentsByTask.get(task.id) || [];
              const filled = taskAssignments.length;
              const isFull = filled >= task.interns_needed;
              const slotLabel =
                task.slot === 'flexible'
                  ? 'Any Slot'
                  : slotById.get(task.slot)?.label || task.slot;

              return (
                <div
                  key={task.id}
                  className="p-5 hover:bg-slate-50/50 transition flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {section && (
                        <span
                          className="text-[11px] font-semibold px-2 py-0.5 rounded-md text-white"
                          style={{ backgroundColor: section.color }}
                        >
                          {section.name}
                        </span>
                      )}
                      <span
                        className={`text-[11px] font-semibold uppercase px-2 py-0.5 rounded-full border ${
                          PRIORITY_BADGE[task.priority] || PRIORITY_BADGE.medium
                        }`}
                      >
                        {task.priority}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                        <Clock className="w-3 h-3 text-slate-400" />
                        {task.day} • {slotLabel} ({task.estimated_hours}h)
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md ${
                          isFull
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        <Users className="w-3 h-3" />
                        {filled}/{task.interns_needed} intern(s)
                      </span>
                    </div>

                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">{task.title}</h4>
                      {task.description && (
                        <p className="text-xs text-slate-500 mt-0.5">{task.description}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {task.required_skills.map((skill) => (
                        <span
                          key={skill}
                          className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-indigo-50 text-indigo-700"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Assigned Interns + Actions */}
                  <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-2.5 shrink-0">
                    {taskAssignments.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {taskAssignments.map((a) => {
                          const intern = internById.get(a.intern_id);
                          return (
                            <span
                              key={a.id}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800"
                            >
                              <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                              {intern?.name || `Intern #${a.intern_id}`}
                              <span className="text-[10px] text-emerald-600 font-semibold">
                                {a.match_score}%
                              </span>
                            </span>
                          );
                        })}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400 italic">Awaiting AI assignment</span>
                    )}

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditTask(task)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTask(task)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Section Modal */}
      {sectionModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingSection ? 'Edit Section' : 'Add Section Where Interns Are Needed'}
              </h3>
              <button
                type="button"
                onClick={() => setSectionModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSection} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Section Name *</label>
                <input
                  required
                  type="text"
                  value={sectionForm.name}
                  onChange={(e) => setSectionForm({ ...sectionForm, name: e.target.value })}
                  placeholder="e.g., Mobile App QA, Frontend Lab, Operations"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Section Lead</label>
                  <input
                    type="text"
                    value={sectionForm.lead_name}
                    onChange={(e) => setSectionForm({ ...sectionForm, lead_name: e.target.value })}
                    placeholder="Lead's name"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Location / Channel</label>
                  <input
                    type="text"
                    value={sectionForm.location}
                    onChange={(e) => setSectionForm({ ...sectionForm, location: e.target.value })}
                    placeholder="e.g., Floor 2 / #design"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={sectionForm.description}
                  onChange={(e) => setSectionForm({ ...sectionForm, description: e.target.value })}
                  placeholder="What kind of work happens in this section?"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Accent Color</label>
                <div className="flex gap-2">
                  {meta.sectionColors.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setSectionForm({ ...sectionForm, color: c })}
                      className={`w-7 h-7 rounded-full transition cursor-pointer ${
                        sectionForm.color === c ? 'ring-2 ring-offset-2 ring-slate-900 scale-105' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSectionModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                >
                  {editingSection ? 'Save Changes' : 'Create Section'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Task Modal */}
      {taskModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingTask ? 'Edit Task Requirement' : 'Add Task to Be Performed'}
              </h3>
              <button
                type="button"
                onClick={() => setTaskModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveTask} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Section *</label>
                  <select
                    required
                    value={taskForm.section_id}
                    onChange={(e) => setTaskForm({ ...taskForm, section_id: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    {sections.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Priority</label>
                  <select
                    value={taskForm.priority}
                    onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    {meta.priorities.map((p) => (
                      <option key={p} value={p}>
                        {p[0].toUpperCase() + p.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Task Title *</label>
                <input
                  required
                  type="text"
                  value={taskForm.title}
                  onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                  placeholder="e.g., Audit Mobile Checkout Accessibility"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Task Details</label>
                <textarea
                  rows={2}
                  value={taskForm.description}
                  onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                  placeholder="Clear deliverables and context for the assigned intern..."
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Day</label>
                  <select
                    value={taskForm.day}
                    onChange={(e) => setTaskForm({ ...taskForm, day: e.target.value })}
                    className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="Flexible">Flexible</option>
                    {meta.days.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Time Slot</label>
                  <select
                    value={taskForm.slot}
                    onChange={(e) => setTaskForm({ ...taskForm, slot: e.target.value })}
                    className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="flexible">Any Slot</option>
                    {meta.slots.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Interns Needed</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={taskForm.interns_needed}
                    onChange={(e) => setTaskForm({ ...taskForm, interns_needed: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Est. Hours</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={taskForm.estimated_hours}
                    onChange={(e) => setTaskForm({ ...taskForm, estimated_hours: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <SkillPicker
                label="Required Skills (AI matches against intern profiles)"
                selected={taskForm.required_skills}
                suggestions={meta.suggestedSkills}
                onChange={(required_skills) => setTaskForm({ ...taskForm, required_skills })}
              />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTaskModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                >
                  {editingTask ? 'Save Task' : 'Create Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
