import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, Download, FileJson, Paperclip } from 'lucide-react';
import {
  SKILL_WALLET_MILESTONES,
  TOTAL_SKILL_WALLET_TASKS,
  type SkillTaskStatus,
  type SkillWalletTaskDefinition,
  type SkillWalletTaskState,
} from '../lib/curriculum.ts';
import { escapeCsvCell } from '../lib/formatters.ts';

interface CurriculumViewProps {
  taskStates: Record<string, SkillWalletTaskState>;
  isAuthenticated: boolean;
  onUpdateTask: (next: SkillWalletTaskState) => void;
  onJumpToView: (view: SkillWalletTaskDefinition['targetView']) => void;
}

const STATUS_OPTIONS: Array<{ value: SkillTaskStatus; label: string }> = [
  { value: 'not_started', label: 'Not Started' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
];

export const CurriculumView: React.FC<CurriculumViewProps> = ({
  taskStates,
  isAuthenticated,
  onUpdateTask,
  onJumpToView,
}) => {
  const [expandedMilestone, setExpandedMilestone] = useState<string>('m1');

  const getState = (taskId: string): SkillWalletTaskState =>
    taskStates[taskId] ?? {
      taskId,
      status: 'not_started',
      evidenceNote: '',
      screenshotName: '',
    };

  const overallStats = useMemo(() => {
    let completed = 0;
    let inProgress = 0;
    for (const m of SKILL_WALLET_MILESTONES) {
      for (const t of m.tasks) {
        const st = taskStates[t.id]?.status ?? 'not_started';
        if (st === 'completed') completed++;
        else if (st === 'in_progress') inProgress++;
      }
    }
    const pct = Math.round((completed / TOTAL_SKILL_WALLET_TASKS) * 100);
    return { completed, inProgress, notStarted: TOTAL_SKILL_WALLET_TASKS - completed - inProgress, pct };
  }, [taskStates]);

  const buildReportRows = () =>
    SKILL_WALLET_MILESTONES.flatMap((m) =>
      m.tasks.map((t) => {
        const st = getState(t.id);
        return {
          milestone: `${m.code}: ${m.title}`,
          taskNumber: t.number,
          taskTitle: t.title,
          status:
            st.status === 'completed'
              ? 'Completed'
              : st.status === 'in_progress'
              ? 'In Progress'
              : 'Not Started',
          evidenceNote: st.evidenceNote,
          screenshotName: st.screenshotName,
          updatedAt: st.updatedAt ?? '',
        };
      })
    );

  const handleExportCsv = () => {
    const rows = buildReportRows();
    const csvLines = [
      ['Milestone', 'Task #', 'Task Title', 'Status', 'Evidence Note', 'Screenshot Label', 'Updated At'],
      ...rows.map((r) => [
        r.milestone,
        r.taskNumber,
        r.taskTitle,
        r.status,
        r.evidenceNote,
        r.screenshotName,
        r.updatedAt,
      ]),
    ]
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\n');

    const blob = new Blob([csvLines], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'skill-wallet-progress-report-M1-M5.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      project: 'AI-Powered Tax Planning and Optimisation System (FY 2025-26)',
      overallCompletionPct: overallStats.pct,
      completedTasks: overallStats.completed,
      inProgressTasks: overallStats.inProgress,
      totalTasks: TOTAL_SKILL_WALLET_TASKS,
      tasks: buildReportRows(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'skill-wallet-progress-report-M1-M5.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Summary Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
              Skill Wallet Progress Tracker (M1–M5)
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Track all 5 milestones and 15 assigned tasks manually as you verify each feature and collect evidence. Tasks start as <strong>Not Started</strong> and are never auto-completed.
              {isAuthenticated
                ? ' Progress syncs to your SQLite account.'
                : ' Sign in to sync progress to SQLite; guest edits save locally in your browser.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV Report</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <FileJson className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-slate-100 text-xs">
          <div>
            <div className="text-slate-500">Overall Completion</div>
            <div className="text-2xl font-mono font-semibold tabular-nums text-teal-700">
              {overallStats.pct}%
            </div>
          </div>
          <div>
            <div className="text-slate-500">Completed</div>
            <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {overallStats.completed}/{TOTAL_SKILL_WALLET_TASKS}
            </div>
          </div>
          <div>
            <div className="text-slate-500">In Progress</div>
            <div className="text-2xl font-mono font-semibold tabular-nums text-amber-700">
              {overallStats.inProgress}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Not Started</div>
            <div className="text-2xl font-mono font-semibold tabular-nums text-slate-500">
              {overallStats.notStarted}
            </div>
          </div>
        </div>

        <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-teal-700 rounded-full transition-all duration-300"
            style={{ width: `${overallStats.pct}%` }}
          />
        </div>
      </section>

      {/* Milestones Accordion */}
      <div className="space-y-4">
        {SKILL_WALLET_MILESTONES.map((m) => {
          const completedInM = m.tasks.filter((t) => getState(t.id).status === 'completed').length;
          const pctM = Math.round((completedInM / m.tasks.length) * 100);
          const isOpen = expandedMilestone === m.id;

          return (
            <article key={m.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setExpandedMilestone(isOpen ? '' : m.id)}
                className="w-full p-5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/60 transition-colors cursor-pointer"
                aria-expanded={isOpen}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-bold text-slate-900">{m.code}</span>
                    <span aria-hidden="true">·</span>
                    <span>{m.skills.join(' · ')}</span>
                  </div>
                  <h2 className="text-base font-semibold text-slate-900">{m.title}</h2>
                  <p className="text-xs text-slate-600 max-w-3xl">{m.summary}</p>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <div className="text-sm font-mono font-semibold tabular-nums text-teal-700">
                      {completedInM}/{m.tasks.length} ({pctM}%)
                    </div>
                    <div className="w-24 h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1">
                      <div className="h-full bg-teal-700 rounded-full" style={{ width: `${pctM}%` }} />
                    </div>
                  </div>
                </div>
              </button>

              {isOpen && (
                <div className="border-t border-slate-100 divide-y divide-slate-100 px-5 pb-5">
                  {m.tasks.map((task) => {
                    const st = getState(task.id);
                    return (
                      <div key={task.id} className="py-4 space-y-3">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-2">
                              {st.status === 'completed' ? (
                                <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                              ) : st.status === 'in_progress' ? (
                                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                              ) : (
                                <span className="w-4 h-4 rounded-full border border-slate-300 inline-block shrink-0" />
                              )}
                              <h3 className="text-sm font-semibold text-slate-900">
                                Task {task.number}: {task.title}
                              </h3>
                            </div>
                            <p className="text-xs text-slate-500 pl-6">{task.guidance}</p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pl-6 md:pl-0 shrink-0">
                            <select
                              aria-label={`Status for Task ${task.number}`}
                              value={st.status}
                              onChange={(e) =>
                                onUpdateTask({
                                  ...st,
                                  taskId: task.id,
                                  status: e.target.value as SkillTaskStatus,
                                  updatedAt: new Date().toISOString(),
                                })
                              }
                              className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-900"
                            >
                              {STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              onClick={() => onJumpToView(task.targetView)}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-md flex items-center gap-1 whitespace-nowrap cursor-pointer"
                            >
                              <span>Open</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <div className="pl-6 grid grid-cols-1 lg:grid-cols-12 gap-3">
                          <div className="lg:col-span-8">
                            <label
                              htmlFor={`note-${task.id}`}
                              className="block text-[11px] font-medium text-slate-600 mb-1"
                            >
                              Evidence Note
                            </label>
                            <textarea
                              id={`note-${task.id}`}
                              rows={2}
                              maxLength={1500}
                              value={st.evidenceNote}
                              placeholder="Document verification results, test counts, or submission notes…"
                              onChange={(e) =>
                                onUpdateTask({
                                  ...st,
                                  taskId: task.id,
                                  evidenceNote: e.target.value,
                                  updatedAt: new Date().toISOString(),
                                })
                              }
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-900 focus:outline-none focus:border-teal-600"
                            />
                          </div>

                          <div className="lg:col-span-4 space-y-1">
                            <label
                              htmlFor={`shot-${task.id}`}
                              className="block text-[11px] font-medium text-slate-600"
                            >
                              Screenshot Attachment Reference
                            </label>
                            <div className="flex items-center gap-1.5">
                              <input
                                id={`shot-${task.id}`}
                                type="text"
                                maxLength={160}
                                value={st.screenshotName}
                                placeholder="e.g. m2-tax-engine.png"
                                onChange={(e) =>
                                  onUpdateTask({
                                    ...st,
                                    taskId: task.id,
                                    screenshotName: e.target.value,
                                    updatedAt: new Date().toISOString(),
                                  })
                                }
                                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-900"
                              />
                              <label
                                title="Pick image filename as reference"
                                className="px-2 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer text-slate-600"
                              >
                                <Paperclip className="w-3.5 h-3.5" />
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      onUpdateTask({
                                        ...st,
                                        taskId: task.id,
                                        screenshotName: file.name,
                                        updatedAt: new Date().toISOString(),
                                      });
                                    }
                                  }}
                                />
                              </label>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
};
