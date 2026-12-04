import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Cpu,
  Download,
  KeyRound,
  LayoutList,
  Lock,
  Play,
  RefreshCw,
  Sparkles,
  Trash2,
  Unlock,
  UserPlus,
  X,
} from 'lucide-react';
import { api } from '../api';

export default function AIAssignmentView({ state, meta, onStateChange, notify }) {
  const { interns, sections, tasks, assignments, stats } = state;

  const [mode, setMode] = useState('unassigned'); // unassigned | reoptimize
  const [strategy, setStrategy] = useState('balanced'); // balanced | skill_first | workload_first
  const [sectionId, setSectionId] = useState('');
  const [useGemini, setUseGemini] = useState(false);
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [showGeminiConfig, setShowGeminiConfig] = useState(false);

  const [running, setRunning] = useState(false);
  const [lastReport, setLastReport] = useState(null);
  const [viewMode, setViewMode] = useState('sections'); // sections | schedule

  // Manual assign modal
  const [manualTask, setManualTask] = useState(null);
  const [manualInternId, setManualInternId] = useState('');
  const [manualDay, setManualDay] = useState('Monday');
  const [manualSlot, setManualSlot] = useState('morning');

  const internById = useMemo(() => new Map(interns.map((i) => [i.id, i])), [interns]);
  const sectionById = useMemo(() => new Map(sections.map((s) => [s.id, s])), [sections]);
  const taskById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const slotById = useMemo(() => new Map(meta.slots.map((s) => [s.id, s])), [meta.slots]);

  const assignmentsByTask = useMemo(() => {
    const map = new Map();
    for (const a of assignments) {
      if (!map.has(a.task_id)) map.set(a.task_id, []);
      map.get(a.task_id).push(a);
    }
    return map;
  }, [assignments]);

  const handleRunAI = async () => {
    setRunning(true);
    try {
      const res = await api.runAIAssign({
        mode,
        strategy,
        sectionId: sectionId || null,
        useGemini,
        geminiApiKey,
      });
      onStateChange(res.state);
      setLastReport(res);
      if (res.metrics.newlyAssigned > 0) {
        notify(
          `AI assigned ${res.metrics.newlyAssigned} intern slot(s) with ${res.metrics.avgNewMatchScore}% average match!`
        );
      } else if (res.unfilled.length > 0) {
        notify('AI could not fill remaining slots due to availability constraints. Check diagnostics below.', 'error');
      } else {
        notify('All tasks are already covered! Switch to "Re-optimize All" to recalculate.');
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setRunning(false);
    }
  };

  const handleToggleLock = async (assignment) => {
    try {
      const res = await api.updateAssignment(assignment.id, { locked: !assignment.locked });
      onStateChange(res.state);
      notify(assignment.locked ? 'Assignment unlocked.' : 'Assignment locked (preserved on re-run).');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDeleteAssignment = async (id) => {
    try {
      const res = await api.deleteAssignment(id);
      onStateChange(res.state);
      notify('Removed assignment.');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleClearUnlocked = async () => {
    if (!window.confirm('Clear all unlocked assignments? Locked assignments will stay intact.')) return;
    try {
      const res = await api.clearUnlockedAssignments();
      onStateChange(res.state);
      setLastReport(null);
      notify('Cleared unlocked assignments.');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const openManualModal = (task) => {
    setManualTask(task);
    const defaultDay = task.day !== 'Flexible' ? task.day : meta.days[0];
    const defaultSlot = task.slot !== 'flexible' ? task.slot : meta.slots[0]?.id;
    setManualDay(defaultDay);
    setManualSlot(defaultSlot);
    setManualInternId(interns[0]?.id || '');
  };

  const handleManualAssign = async (e) => {
    e.preventDefault();
    if (!manualTask || !manualInternId) return;
    try {
      const res = await api.createAssignment({
        task_id: manualTask.id,
        intern_id: Number(manualInternId),
        assigned_day: manualDay,
        assigned_slot: manualSlot,
      });
      onStateChange(res.state);
      setManualTask(null);
      notify('Manually assigned intern and locked slot.');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const exportCSV = () => {
    const headers = ['Section', 'Task', 'Intern', 'Day', 'Slot', 'Match Score', 'Assigned By', 'Status', 'AI Reason'];
    const rows = assignments.map((a) => {
      const t = taskById.get(a.task_id);
      const sec = t ? sectionById.get(t.section_id) : null;
      const intern = internById.get(a.intern_id);
      const slot = slotById.get(a.assigned_slot);
      return [
        sec?.name || '',
        t?.title || '',
        intern?.name || '',
        a.assigned_day,
        slot ? `${slot.label} (${slot.range})` : a.assigned_slot,
        `${a.match_score}%`,
        a.assigned_by,
        a.status,
        a.ai_reason,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'internsync-assignments.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* AI Control Center */}
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-6 shadow-md border border-indigo-900/50">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-xs font-medium">
              <Sparkles className="w-3.5 h-3.5" />
              AI Automatic Task Assignment Engine
            </div>
            <h2 className="text-xl font-bold tracking-tight">
              Match Available Interns to Section Tasks Automatically
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Evaluates every intern&apos;s submitted availability, skills, department fit, and weekly hour cap
              — preventing double-booking while balancing workload fairly across your team.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleRunAI}
              disabled={running}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-indigo-500 hover:bg-indigo-400 active:bg-indigo-600 text-white font-semibold text-sm shadow-lg shadow-indigo-950/50 transition cursor-pointer disabled:opacity-60"
            >
              {running ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
              {running ? 'AI Optimizing...' : 'Run AI Auto-Assign'}
            </button>

            <button
              type="button"
              onClick={handleClearUnlocked}
              className="inline-flex items-center gap-1.5 px-3.5 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-medium border border-white/10 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Unlocked
            </button>

            {assignments.length > 0 && (
              <button
                type="button"
                onClick={exportCSV}
                className="inline-flex items-center gap-1.5 px-3.5 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-medium border border-white/10 transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            )}
          </div>
        </div>

        {/* AI Options Bar */}
        <div className="mt-5 pt-5 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-indigo-200 mb-1">Assignment Mode</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
            >
              <option value="unassigned" className="text-slate-900">Fill Unassigned Slots Only</option>
              <option value="reoptimize" className="text-slate-900">Re-optimize All Unlocked</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-indigo-200 mb-1">Optimization Strategy</label>
            <select
              value={strategy}
              onChange={(e) => setStrategy(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
            >
              <option value="balanced" className="text-slate-900">Balanced (Skills + Fairness)</option>
              <option value="skill_first" className="text-slate-900">Skill Match First</option>
              <option value="workload_first" className="text-slate-900">Equal Workload First</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-indigo-200 mb-1">Target Section</label>
            <select
              value={sectionId}
              onChange={(e) => setSectionId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
            >
              <option value="" className="text-slate-900">All Sections ({sections.length})</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id} className="text-slate-900">
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col justify-end">
            <button
              type="button"
              onClick={() => setShowGeminiConfig((v) => !v)}
              className={`w-full px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-between transition cursor-pointer ${
                useGemini
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                  : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5" />
                {useGemini ? 'Gemini Live AI Active' : 'Built-in Constraint AI'}
              </span>
              <KeyRound className="w-3.5 h-3.5 opacity-75" />
            </button>
          </div>
        </div>

        {showGeminiConfig && (
          <div className="mt-3 p-3.5 rounded-xl bg-white/10 border border-white/15 flex flex-col sm:flex-row sm:items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-200 shrink-0 cursor-pointer">
              <input
                type="checkbox"
                checked={useGemini}
                onChange={(e) => setUseGemini(e.target.checked)}
                className="rounded border-white/30"
              />
              Enable Gemini 2.5 Flash Reasoning
            </label>
            <input
              type="password"
              value={geminiApiKey}
              onChange={(e) => setGeminiApiKey(e.target.value)}
              placeholder={
                meta.hasEnvGeminiKey
                  ? 'Using server GEMINI_API_KEY (or enter override key)...'
                  : 'Optional Gemini API key (built-in AI runs automatically without a key)'
              }
              className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950/60 border border-white/15 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-indigo-400"
            />
          </div>
        )}
      </div>

      {/* Last AI Run Summary Banner */}
      {lastReport && (
        <div className="bg-white rounded-2xl border border-indigo-200 shadow-xs p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  AI Assignment Completed — {lastReport.engine}
                </h3>
                <p className="text-xs text-slate-500">
                  {lastReport.metrics.newlyAssigned} new slot(s) assigned • {lastReport.metrics.keptCount} existing kept •{' '}
                  {lastReport.metrics.fairnessScore}% workload fairness score
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                <div className="text-xs text-emerald-700 font-semibold">
                  {lastReport.metrics.avgNewMatchScore || stats.avgMatchScore}%
                </div>
                <div className="text-[10px] text-emerald-600">Avg Match</div>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-center">
                <div className="text-xs text-indigo-700 font-semibold">
                  {stats.coveragePercent}%
                </div>
                <div className="text-[10px] text-indigo-600">Coverage</div>
              </div>
            </div>
          </div>

          {lastReport.warning && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {lastReport.warning}
            </div>
          )}

          {lastReport.unfilled?.length > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 space-y-2">
              <div className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                {lastReport.unfilled.length} Task(s) Need Additional Availability
              </div>
              <ul className="space-y-1">
                {lastReport.unfilled.map((u, idx) => (
                  <li key={idx} className="text-xs text-amber-800">
                    <span className="font-semibold">
                      [{u.section_name}] {u.task_title}
                    </span>{' '}
                    ({u.missing_count} unfilled): {u.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Results Header & View Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Assignment Plan ({stats.totalAssignedSlots} / {stats.totalSlotsNeeded} slots covered)
          </h3>
          <p className="text-xs text-slate-500">
            Lock assignments to keep them fixed on future AI re-runs, or manually override any task.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 shadow-2xs self-start">
          <button
            type="button"
            onClick={() => setViewMode('sections')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              viewMode === 'sections'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <LayoutList className="w-3.5 h-3.5" />
            By Section & Task
          </button>
          <button
            type="button"
            onClick={() => setViewMode('schedule')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              viewMode === 'schedule'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            Weekly Timetable
          </button>
        </div>
      </div>

      {viewMode === 'sections' ? (
        <div className="space-y-4">
          {sections.map((section) => {
            const secTasks = tasks.filter((t) => t.section_id === section.id);
            if (secTasks.length === 0) return null;

            return (
              <div
                key={section.id}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden"
              >
                <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: section.color }}
                    />
                    <h4 className="text-sm font-semibold text-slate-900">{section.name}</h4>
                    <span className="text-xs text-slate-400">• Lead: {section.lead_name}</span>
                  </div>
                  <span className="text-xs font-medium text-slate-500">
                    {secTasks.length} task(s)
                  </span>
                </div>

                <div className="divide-y divide-slate-100">
                  {secTasks.map((task) => {
                    const taskAssns = assignmentsByTask.get(task.id) || [];
                    const remaining = Math.max(0, task.interns_needed - taskAssns.length);

                    return (
                      <div key={task.id} className="p-5 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-slate-900">
                                {task.title}
                              </span>
                              <span className="text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                                {task.day} •{' '}
                                {task.slot === 'flexible'
                                  ? 'Flexible Slot'
                                  : slotById.get(task.slot)?.label}
                              </span>
                              <span
                                className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                                  remaining === 0
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-amber-50 text-amber-700'
                                }`}
                              >
                                {taskAssns.length}/{task.interns_needed} assigned
                              </span>
                            </div>
                          </div>

                          {remaining > 0 && (
                            <button
                              type="button"
                              onClick={() => openManualModal(task)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer self-start"
                            >
                              <UserPlus className="w-3.5 h-3.5 text-indigo-600" />
                              Manual Assign
                            </button>
                          )}
                        </div>

                        {taskAssns.length === 0 ? (
                          <div className="p-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500 flex items-center justify-between">
                            <span>No intern assigned yet. Click &ldquo;Run AI Auto-Assign&rdquo; above.</span>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {taskAssns.map((a) => {
                              const intern = internById.get(a.intern_id);
                              const slotObj = slotById.get(a.assigned_slot);

                              return (
                                <div
                                  key={a.id}
                                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/40 flex flex-col justify-between gap-2.5"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-2.5">
                                      <div
                                        className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-semibold shrink-0"
                                        style={{ backgroundColor: intern?.avatar_color || '#4f46e5' }}
                                      >
                                        {(intern?.name || '?')
                                          .split(' ')
                                          .map((w) => w[0])
                                          .slice(0, 2)
                                          .join('')}
                                      </div>
                                      <div>
                                        <div className="text-sm font-semibold text-slate-900">
                                          {intern?.name || 'Intern'}
                                        </div>
                                        <div className="text-[11px] text-slate-500">
                                          {a.assigned_day} • {slotObj?.label} ({slotObj?.range})
                                        </div>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1 shrink-0">
                                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                        {a.match_score}% match
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleToggleLock(a)}
                                        className={`p-1.5 rounded-lg border transition cursor-pointer ${
                                          a.locked
                                            ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                                            : 'bg-white border-slate-200 text-slate-400 hover:text-slate-600'
                                        }`}
                                        title={a.locked ? 'Unlock assignment' : 'Lock assignment'}
                                      >
                                        {a.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteAssignment(a.id)}
                                        className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-rose-600 hover:border-rose-200 transition cursor-pointer"
                                        title="Unassign"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>

                                  <div className="text-xs text-slate-600 bg-white rounded-lg px-2.5 py-2 border border-slate-100 flex items-start gap-1.5">
                                    <Sparkles className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                                    <span>{a.ai_reason}</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Weekly Timetable View */
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden p-4 overflow-x-auto">
          <table className="w-full min-w-[780px] table-fixed border-separate border-spacing-2">
            <thead>
              <tr>
                <th className="text-left text-xs font-semibold text-slate-500 pb-1 w-28">Time Slot</th>
                {meta.days.map((day) => (
                  <th key={day} className="text-center text-xs font-semibold text-slate-700 pb-1">
                    {day}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {meta.slots.map((slot) => (
                <tr key={slot.id}>
                  <td className="pr-2 align-top pt-2">
                    <div className="text-xs font-semibold text-slate-800">{slot.label}</div>
                    <div className="text-[11px] text-slate-400">{slot.range}</div>
                  </td>
                  {meta.days.map((day) => {
                    const cellItems = assignments.filter(
                      (a) => a.assigned_day === day && a.assigned_slot === slot.id
                    );
                    return (
                      <td
                        key={`${day}-${slot.id}`}
                        className="align-top p-2 rounded-xl bg-slate-50/70 border border-slate-200/70 min-h-[110px]"
                      >
                        {cellItems.length === 0 ? (
                          <div className="text-[11px] text-slate-300 text-center py-6">—</div>
                        ) : (
                          <div className="space-y-1.5">
                            {cellItems.map((a) => {
                              const intern = internById.get(a.intern_id);
                              const task = taskById.get(a.task_id);
                              const sec = task ? sectionById.get(task.section_id) : null;
                              return (
                                <div
                                  key={a.id}
                                  className="p-2 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-1"
                                  style={{ borderLeftWidth: 3, borderLeftColor: sec?.color || '#4f46e5' }}
                                >
                                  <div className="text-[11px] font-semibold text-slate-900 leading-tight">
                                    {intern?.name}
                                  </div>
                                  <div className="text-[10px] text-slate-600 line-clamp-2 leading-tight">
                                    {task?.title}
                                  </div>
                                  <div className="text-[9px] font-medium text-slate-400 truncate">
                                    {sec?.name} • {a.match_score}%
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Manual Override Modal */}
      {manualTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Manual Task Assignment</h3>
              <button
                type="button"
                onClick={() => setManualTask(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleManualAssign} className="p-5 space-y-4">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <div className="font-semibold text-slate-900">{manualTask.title}</div>
                <div className="text-slate-500 mt-0.5">
                  Preferred: {manualTask.day} • {manualTask.slot}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Select Intern</label>
                <select
                  required
                  value={manualInternId}
                  onChange={(e) => setManualInternId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                >
                  {interns.map((i) => {
                    const isAvail = i.availability.some(
                      (av) => av.day === manualDay && av.slot === manualSlot
                    );
                    return (
                      <option key={i.id} value={i.id}>
                        {i.name} ({i.department}) {isAvail ? '✓ Available' : '⚠ Not marked available'}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Day</label>
                  <select
                    value={manualDay}
                    onChange={(e) => setManualDay(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                  >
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
                    value={manualSlot}
                    onChange={(e) => setManualSlot(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                  >
                    {meta.slots.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setManualTask(null)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                >
                  Assign & Lock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
