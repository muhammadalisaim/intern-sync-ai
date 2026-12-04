import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Filter,
  Search,
  Users,
} from 'lucide-react';

export default function LeadAvailabilityView({ state, meta, onJumpToAI }) {
  const { interns, tasks, assignments, sections, stats } = state;
  const [search, setSearch] = useState('');
  const [skillFilter, setSkillFilter] = useState('');
  const [selectedCell, setSelectedCell] = useState({ day: meta.days[0], slot: meta.slots[0]?.id });

  const allSkills = useMemo(() => {
    const set = new Set();
    interns.forEach((i) => i.skills.forEach((s) => set.add(s)));
    return [...set].sort();
  }, [interns]);

  const filteredInterns = useMemo(() => {
    return interns.filter((i) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        i.name.toLowerCase().includes(q) ||
        i.department.toLowerCase().includes(q) ||
        i.skills.some((s) => s.toLowerCase().includes(q));
      const matchesSkill = !skillFilter || i.skills.includes(skillFilter);
      return matchesSearch && matchesSkill;
    });
  }, [interns, search, skillFilter]);

  const taskById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const sectionById = useMemo(() => new Map(sections.map((s) => [s.id, s])), [sections]);
  const slotById = useMemo(() => new Map(meta.slots.map((s) => [s.id, s])), [meta.slots]);

  // Map: `${day}::${slot}` -> [{ intern, assignment }]
  const matrix = useMemo(() => {
    const map = new Map();
    for (const day of meta.days) {
      for (const slot of meta.slots) {
        map.set(`${day}::${slot.id}`, []);
      }
    }
    for (const intern of filteredInterns) {
      for (const av of intern.availability) {
        const key = `${av.day}::${av.slot}`;
        if (!map.has(key)) continue;
        const assignment = assignments.find(
          (a) => a.intern_id === intern.id && a.assigned_day === av.day && a.assigned_slot === av.slot
        );
        map.get(key).push({ intern, assignment });
      }
    }
    return map;
  }, [filteredInterns, assignments, meta.days, meta.slots]);

  const selectedCellKey = `${selectedCell.day}::${selectedCell.slot}`;
  const selectedCellEntries = matrix.get(selectedCellKey) || [];

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            Total Interns
            <Users className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1.5">{stats.totalInterns}</div>
          <div className="text-xs text-slate-400 mt-0.5">
            {stats.totalAvailableSlotHours} weekly open hours
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            Sections & Tasks
            <Calendar className="w-4 h-4 text-cyan-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1.5">
            {stats.totalTasks}{' '}
            <span className="text-sm font-medium text-slate-400">in {stats.totalSections} sections</span>
          </div>
          <div className="text-xs text-slate-400 mt-0.5">
            {stats.totalSlotsNeeded} intern slot(s) needed
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            Task Coverage
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1.5">{stats.coveragePercent}%</div>
          <div className="text-xs text-slate-400 mt-0.5">
            {stats.totalAssignedSlots} / {stats.totalSlotsNeeded} slots assigned
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            Unfilled Needs
            <AlertCircle className={`w-4 h-4 ${stats.unfilledSlots > 0 ? 'text-amber-500' : 'text-emerald-500'}`} />
          </div>
          <div className="flex items-end justify-between mt-1.5">
            <div>
              <div className="text-2xl font-bold text-slate-900">{stats.unfilledSlots}</div>
              <div className="text-xs text-slate-400 mt-0.5">
                {stats.unfilledSlots > 0 ? 'Ready for AI auto-assign' : 'All needs covered!'}
              </div>
            </div>
            {stats.unfilledSlots > 0 && (
              <button
                type="button"
                onClick={onJumpToAI}
                className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition cursor-pointer"
              >
                Auto-Assign →
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search interns by name, department, or skill..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400 shrink-0" />
          <select
            value={skillFilter}
            onChange={(e) => setSkillFilter(e.target.value)}
            className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          >
            <option value="">All Skills ({allSkills.length})</option>
            {allSkills.map((skill) => (
              <option key={skill} value={skill}>
                {skill}
              </option>
            ))}
          </select>
          {(search || skillFilter) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSkillFilter('');
              }}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-800 px-2 py-1 cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Availability Matrix + Slot Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Team Availability Matrix
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Click any time block to inspect available interns, skills, and bookings.
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500" /> Open
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-indigo-500" /> Assigned
              </span>
            </div>
          </div>

          <div className="p-4 overflow-x-auto">
            <table className="w-full min-w-[660px] table-fixed border-separate border-spacing-2">
              <thead>
                <tr>
                  <th className="text-left text-xs font-semibold text-slate-500 pb-1 w-28">Slot</th>
                  {meta.days.map((day) => (
                    <th key={day} className="text-center text-xs font-semibold text-slate-700 pb-1">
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
                      const entries = matrix.get(key) || [];
                      const openCount = entries.filter((e) => !e.assignment).length;
                      const isSelected = selectedCellKey === key;

                      return (
                        <td key={key} className="align-top">
                          <button
                            type="button"
                            onClick={() => setSelectedCell({ day, slot: slot.id })}
                            className={`w-full min-h-[86px] p-2 rounded-xl border text-left transition flex flex-col justify-between cursor-pointer ${
                              isSelected
                                ? 'bg-indigo-50/70 border-indigo-500 ring-2 ring-indigo-500/20'
                                : entries.length > 0
                                ? 'bg-white border-slate-200 hover:border-indigo-300'
                                : 'bg-slate-50/60 border-slate-100 text-slate-400'
                            }`}
                          >
                            <div className="flex items-center justify-between w-full">
                              <span className="text-xs font-semibold text-slate-800">
                                {entries.length}
                              </span>
                              {entries.length > 0 && (
                                <span
                                  className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${
                                    openCount > 0
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  {openCount} free
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {entries.slice(0, 3).map(({ intern, assignment }) => (
                                <span
                                  key={intern.id}
                                  className={`inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-md truncate max-w-full ${
                                    assignment
                                      ? 'bg-indigo-100 text-indigo-800'
                                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200/70'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                      assignment ? 'bg-indigo-600' : 'bg-emerald-500'
                                    }`}
                                  />
                                  {intern.name.split(' ')[0]}
                                </span>
                              ))}
                              {entries.length > 3 && (
                                <span className="text-[10px] text-slate-500 font-medium px-1">
                                  +{entries.length - 3}
                                </span>
                              )}
                            </div>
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

        {/* Selected Slot Detail Inspector */}
        <div className="xl:col-span-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs flex flex-col overflow-hidden">
          <div className="p-5 border-b border-slate-100 bg-slate-50/50">
            <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Slot Inspector
            </div>
            <h3 className="text-base font-semibold text-slate-900 mt-0.5">
              {selectedCell.day} • {slotById.get(selectedCell.slot)?.label}
            </h3>
            <p className="text-xs text-slate-500">
              {slotById.get(selectedCell.slot)?.range} — {selectedCellEntries.length} intern(s) available
            </p>
          </div>

          <div className="p-4 space-y-3 flex-1 overflow-y-auto max-h-[430px]">
            {selectedCellEntries.length === 0 ? (
              <div className="text-center py-10 text-slate-400">
                <Clock className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm font-medium text-slate-600">No interns available</p>
                <p className="text-xs mt-1">Try another day/slot or adjust your skill filter.</p>
              </div>
            ) : (
              selectedCellEntries.map(({ intern, assignment }) => {
                const assignedTask = assignment ? taskById.get(assignment.task_id) : null;
                const assignedSection = assignedTask ? sectionById.get(assignedTask.section_id) : null;
                const pct = Math.min(100, Math.round((intern.assigned_hours / intern.max_hours) * 100));

                return (
                  <div
                    key={intern.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-semibold shrink-0"
                          style={{ backgroundColor: intern.avatar_color }}
                        >
                          {intern.name
                            .split(' ')
                            .map((w) => w[0])
                            .slice(0, 2)
                            .join('')}
                        </div>
                        <div>
                          <div className="text-sm font-semibold text-slate-900">{intern.name}</div>
                          <div className="text-[11px] text-slate-500">{intern.department}</div>
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          assignment
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {assignment ? 'Booked' : 'Open'}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {intern.skills.map((sk) => (
                        <span
                          key={sk}
                          className="px-2 py-0.5 rounded-md text-[11px] bg-slate-100 text-slate-700 font-medium"
                        >
                          {sk}
                        </span>
                      ))}
                    </div>

                    {assignedTask && (
                      <div className="text-xs p-2 rounded-lg bg-indigo-50/70 border border-indigo-100 text-indigo-900">
                        <span className="font-semibold">{assignedSection?.name}:</span> {assignedTask.title}
                      </div>
                    )}

                    <div>
                      <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                        <span>Weekly workload</span>
                        <span>
                          {intern.assigned_hours}h / {intern.max_hours}h
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            pct >= 90 ? 'bg-amber-500' : 'bg-indigo-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Intern Roster Directory */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-900">
            Intern Directory & Capacity ({filteredInterns.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60 text-xs font-semibold text-slate-500">
                <th className="py-3 px-5">Intern</th>
                <th className="py-3 px-4">Skills</th>
                <th className="py-3 px-4">Availability</th>
                <th className="py-3 px-5">Weekly Utilization</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredInterns.map((intern) => {
                const pct = Math.min(100, Math.round((intern.assigned_hours / intern.max_hours) * 100));
                const daysSet = [...new Set(intern.availability.map((a) => a.day.slice(0, 3)))];
                return (
                  <tr key={intern.id} className="hover:bg-slate-50/60 transition">
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-semibold shrink-0"
                          style={{ backgroundColor: intern.avatar_color }}
                        >
                          {intern.name
                            .split(' ')
                            .map((w) => w[0])
                            .slice(0, 2)
                            .join('')}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900">{intern.name}</div>
                          <div className="text-xs text-slate-500">{intern.department}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {intern.skills.map((s) => (
                          <span
                            key={s}
                            className="px-2 py-0.5 rounded-md text-xs bg-indigo-50 text-indigo-700 font-medium"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-xs font-semibold text-slate-800">
                        {intern.availability.length} blocks ({intern.availability.length * 3}h)
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {daysSet.length > 0 ? daysSet.join(', ') : 'None set'}
                      </div>
                    </td>
                    <td className="py-3.5 px-5 min-w-[180px]">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-medium text-slate-700">
                          {intern.assigned_hours}h / {intern.max_hours}h
                        </span>
                        <span className="text-slate-400">{pct}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            pct >= 90 ? 'bg-amber-500' : pct > 0 ? 'bg-indigo-600' : 'bg-slate-300'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
