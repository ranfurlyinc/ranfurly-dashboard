import { useEffect, useMemo, useState } from 'react';
import { Plus, Archive, Paperclip } from 'lucide-react';
import type { CrmTask, PriorityLevel, TaskStatus } from '../../types/crm';
import { useCrm } from '../../store/crm-context';
import { DocumentSection } from '../documents/DocumentSection';
import { formatShortDate } from '../../lib/crm-logic';
import {
  EmptyState,
  Field,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  StatusText,
  inputCls,
  selectCls,
  statusToneForStage,
  textareaCls,
} from '../ui/Primitives';

const TASK_STATUSES: TaskStatus[] = ['Not Started', 'In Progress', 'Waiting', 'Completed', 'Cancelled'];

export function TasksView({
  mode,
}: {
  mode: 'mine' | 'team' | 'follow-ups' | 'calendar' | 'deadlines';
}) {
  const { state, currentUser, addTask, updateTask, archiveTask, showToast } = useCrm();
  const [layout, setLayout] = useState<'list' | 'kanban'>('list');
  const [open, setOpen] = useState(false);
  const [docTask, setDocTask] = useState<CrmTask | null>(null);

  const activeCompanies = useMemo(() => state.companies.filter((c) => !c.archived), [state.companies]);

  const [form, setForm] = useState({
    title: '',
    description: '',
    assignedToId: currentUser.id,
    companyId: '',
    priority: 'High' as PriorityLevel,
    dueDate: '2026-12-28',
    isFollowUp: mode === 'follow-ups',
  });

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      isFollowUp: mode === 'follow-ups',
    }));
  }, [mode]);

  useEffect(() => {
    if (!open) return;
    setForm((prev) => ({
      ...prev,
      isFollowUp: mode === 'follow-ups',
      assignedToId:
        prev.assignedToId && state.teamMembers.some((m) => m.id === prev.assignedToId)
          ? prev.assignedToId
          : currentUser.id,
      companyId:
        prev.companyId && activeCompanies.some((c) => c.id === prev.companyId)
          ? prev.companyId
          : activeCompanies[0]?.id || '',
    }));
  }, [open, mode, currentUser.id, state.teamMembers, activeCompanies]);

  const tasks = useMemo(() => {
    const base = state.tasks.filter((t) => !t.archived);
    if (mode === 'mine') return base.filter((t) => t.assignedToId === currentUser.id);
    if (mode === 'follow-ups') return base.filter((t) => t.isFollowUp);
    if (mode === 'deadlines') return [...base].filter((t) => t.status !== 'Completed').sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    if (mode === 'calendar') return [...base].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    return base;
  }, [state.tasks, mode, currentUser.id]);

  const titleMap = {
    mine: { crumb: 'Task Management / My Tasks', title: 'My Tasks', desc: 'Tasks and follow-ups currently assigned to you.' },
    team: { crumb: 'Task Management / Team Tasks', title: 'Team Tasks', desc: 'Centralized task execution board across all RanFurly teams.' },
    'follow-ups': { crumb: 'Task Management / Follow-ups', title: 'Follow-ups', desc: 'Scheduled prospect and client follow-ups with overdue highlighting.' },
    calendar: { crumb: 'Task Management / Calendar', title: 'Task Calendar', desc: 'Chronological schedule of tasks, follow-ups, and meetings.' },
    deadlines: { crumb: 'Task Management / Deadlines', title: 'Upcoming Deadlines', desc: 'Open commitments sorted by nearest due date.' },
  }[mode];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      showToast('Task title is required.', 'error');
      return;
    }
    addTask({
      ...form,
      title: form.title.trim(),
      companyId: form.companyId || undefined,
      status: 'Not Started',
    });
    setOpen(false);
    setForm((prev) => ({ ...prev, title: '', description: '' }));
  };

  return (
    <div>
      <PageHeader
        breadcrumb={titleMap.crumb}
        title={titleMap.title}
        description={titleMap.desc}
        actions={
          <>
            <div className="flex items-center gap-0.5 p-1 bg-[#ffffff] border border-[#e0e0e0] rounded-md">
              <button type="button" onClick={() => setLayout('list')} className={`px-2.5 py-1 text-xs rounded cursor-pointer ${layout === 'list' ? 'bg-[#b7472a]/20 text-[#b7472a]' : 'text-[#505050]'}`}>List</button>
              <button type="button" onClick={() => setLayout('kanban')} className={`px-2.5 py-1 text-xs rounded cursor-pointer ${layout === 'kanban' ? 'bg-[#b7472a]/20 text-[#b7472a]' : 'text-[#505050]'}`}>Board</button>
            </div>
            <PrimaryButton onClick={() => setOpen(true)}>
              <Plus className="w-3.5 h-3.5" />
              <span>New Task</span>
            </PrimaryButton>
          </>
        }
      />

      {layout === 'list' ? (
        tasks.length === 0 ? (
          <EmptyState
            title="No tasks here yet"
            description="Create a task or follow-up to track execution and upcoming deadlines."
            actionLabel="New Task"
            onAction={() => setOpen(true)}
          />
        ) : (
        <div className="border border-[#e0e0e0] rounded-md bg-[#ffffff] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#eeece9] text-[#505050] border-b border-[#e0e0e0]">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Task</th>
                  <th className="text-left font-medium px-4 py-2.5">Assignee</th>
                  <th className="text-left font-medium px-4 py-2.5">Priority</th>
                  <th className="text-left font-medium px-4 py-2.5">Due Date</th>
                  <th className="text-left font-medium px-4 py-2.5">Status</th>
                  <th className="text-right font-medium px-4 py-2.5">Archive</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e0e0e0]">
                {tasks.map((t) => {
                  const owner = state.teamMembers.find((m) => m.id === t.assignedToId);
                  const comp = state.companies.find((c) => c.id === t.companyId);
                  const overdue = t.status !== 'Completed' && t.status !== 'Cancelled' && t.dueDate < new Date().toISOString().slice(0, 10);
                  return (
                    <tr key={t.id} className="hover:bg-[#eeece9]">
                      <td className="px-4 py-3">
                        <p className={`font-medium ${t.status === 'Completed' ? 'line-through text-[#6e6c69]' : 'text-[#212121]'}`}>{t.title}</p>
                        <p className="text-[11px] text-[#6e6c69]">{comp?.name || 'Internal'} · {t.isFollowUp ? 'Follow-up' : 'Task'}</p>
                      </td>
                      <td className="px-4 py-3 text-[#505050] whitespace-nowrap">{owner?.fullName}</td>
                      <td className="px-4 py-3"><StatusText label={t.priority} tone={statusToneForStage(t.priority)} /></td>
                      <td className={`px-4 py-3 font-mono tabular-nums whitespace-nowrap ${overdue ? 'text-[#9a2f2a]' : 'text-[#505050]'}`}>
                        {formatShortDate(t.dueDate)}{overdue ? ' · Overdue' : ''}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Status for ${t.title}`}
                          value={t.status}
                          onChange={(e) => updateTask(t.id, { status: e.target.value as TaskStatus })}
                          className="px-2 py-1 text-xs bg-[#f7f5f2] border border-[#e0e0e0] rounded text-[#212121]"
                        >
                          {TASK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Documents for ${t.title}`}
                            title="Attach or view documents"
                            onClick={() => setDocTask(t)}
                            className="p-1 text-[#6e6c69] hover:text-[#b7472a] cursor-pointer"
                          >
                            <Paperclip className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" aria-label={`Archive ${t.title}`} onClick={() => archiveTask(t.id)} className="p-1 text-[#6e6c69] hover:text-[#9a2f2a] cursor-pointer">
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        )
      ) : (
        <div className="overflow-x-auto pb-2">
          <div className="grid grid-cols-5 gap-3 min-w-[900px]">
            {TASK_STATUSES.map((st) => {
              const col = tasks.filter((t) => t.status === st);
              return (
                <div key={st} className="border border-[#e0e0e0] rounded-md bg-[#eeece9] p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-semibold border-b border-[#e0e0e0] pb-2">
                    <span>{st}</span>
                    <span className="font-mono text-[#6e6c69]">{col.length}</span>
                  </div>
                  {col.length === 0 ? (
                    <p className="text-[11px] text-[#b3b1ae] py-4 text-center">No tasks</p>
                  ) : (
                    col.map((t) => (
                      <div key={t.id} className="border border-[#e0e0e0] rounded bg-[#faf9f7] p-3 text-xs space-y-1.5">
                        <p className="font-medium text-[#212121]">{t.title}</p>
                        <p className="text-[11px] font-mono text-[#6e6c69]">Due {t.dueDate}</p>
                        <StatusText label={t.priority} tone={statusToneForStage(t.priority)} />
                      </div>
                    ))
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Create Task / Follow-up">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Field label="Task Title" required><input required className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Assignee">
              <select className={selectCls} value={form.assignedToId} onChange={(e) => setForm({ ...form, assignedToId: e.target.value })}>
                {state.teamMembers.map((m) => <option key={m.id} value={m.id}>{m.fullName}</option>)}
              </select>
            </Field>
            <Field label="Related Company">
              <select className={selectCls} value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value })}>
                <option value="">Internal (no company)</option>
                {activeCompanies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Priority">
              <select className={selectCls} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as PriorityLevel })}>
                {['Critical', 'High', 'Medium', 'Low'].map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </Field>
            <Field label="Due Date"><input type="date" className={inputCls} value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>
          </div>
          <Field label="Description"><textarea className={textareaCls} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-xs text-[#35322e]">
            <input type="checkbox" checked={form.isFollowUp} onChange={(e) => setForm({ ...form, isFollowUp: e.target.checked })} className="accent-[#b7472a]" />
            <span>Mark as follow-up</span>
          </label>
          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#e0e0e0]">
            <SecondaryButton onClick={() => setOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Create Task</PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(docTask)}
        onClose={() => setDocTask(null)}
        title="Task Documents"
        subtitle={docTask?.title || ''}
      >
        {docTask && (
          <DocumentSection
            moduleType="task"
            entityId={docTask.id}
            entityLabel={docTask.title}
            companyId={docTask.companyId}
            title="Attached Files"
          />
        )}
      </Modal>
    </div>
  );
}
