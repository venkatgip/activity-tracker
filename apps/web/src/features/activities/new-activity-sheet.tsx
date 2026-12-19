'use client';

import { PRIORITIES, type MilestoneDto } from '@tracker/shared';
import { useState } from 'react';
import { Button, ErrorNote, Field, Input, Select, Sheet, Textarea } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { useCan } from '@/lib/auth';
import { dateInputToIso, title } from '@/lib/format';
import { useCreateActivity, useUsers } from '@/lib/hooks';

export function NewActivitySheet({ projectId, milestones, onClose }: { projectId: string; milestones: MilestoneDto[]; onClose: () => void }) {
  const { me } = useCan();
  const { data: users } = useUsers();
  const create = useCreateActivity();
  const [f, setF] = useState({ title: '', description: '', assigneeId: '', priority: 'MEDIUM', dueDate: '', estimate: '', milestoneId: '' });
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = () => {
    setError('');
    if (!f.title.trim()) return setError('Give the activity a title');
    create.mutate(
      {
        projectId,
        title: f.title.trim(),
        description: f.description.trim() || null,
        assigneeId: f.assigneeId || me?.id,
        priority: f.priority,
        dueDate: dateInputToIso(f.dueDate),
        estimatedHours: f.estimate ? Number(f.estimate) : null,
        milestoneId: f.milestoneId || null,
      },
      { onSuccess: onClose, onError: (e) => setError(errorMessage(e)) },
    );
  };

  return (
    <Sheet open onClose={onClose} title="New activity">
      <div className="space-y-4">
        <Field label="Title"><Input value={f.title} onChange={set('title')} maxLength={200} autoFocus /></Field>
        <Field label="Assignee">
          <Select value={f.assigneeId || me?.id || ''} onChange={set('assigneeId')}>
            {users?.filter((u) => u.isActive).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Due date"><Input type="date" value={f.dueDate} onChange={set('dueDate')} /></Field>
          <Field label="Estimate (hours)"><Input type="number" min="0" step="0.5" value={f.estimate} onChange={set('estimate')} /></Field>
          <Field label="Priority">
            <Select value={f.priority} onChange={set('priority')}>{PRIORITIES.map((p) => <option key={p} value={p}>{title(p)}</option>)}</Select>
          </Field>
          <Field label="Milestone">
            <Select value={f.milestoneId} onChange={set('milestoneId')}>
              <option value="">None</option>
              {milestones.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Description (optional)"><Textarea value={f.description} onChange={set('description')} maxLength={4000} /></Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={create.isPending}>{create.isPending ? 'Creating...' : 'Create activity'}</Button>
        </div>
      </div>
    </Sheet>
  );
}
