'use client';

import { PROJECT_STATUSES } from '@tracker/shared';
import { useState } from 'react';
import { Button, ErrorNote, Field, Input, Select, Sheet, Textarea } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { useCan } from '@/lib/auth';
import { dateInputToIso, PROJECT_STATUS_LABEL } from '@/lib/format';
import { useCreateProject, useTeams, useUsers } from '@/lib/hooks';

export function NewProjectSheet({ onClose }: { onClose: () => void }) {
  const { me } = useCan();
  const { data: teams } = useTeams();
  const { data: users } = useUsers();
  const create = useCreateProject();
  const [f, setF] = useState({ name: '', description: '', teamId: '', ownerId: '', status: 'ACTIVE', startDate: '', targetDate: '' });
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = () => {
    setError('');
    const teamId = f.teamId || teams?.[0]?.id;
    if (!f.name.trim()) return setError('Give the project a name');
    if (!teamId) return setError('Create a team first, then add the project to it');
    create.mutate(
      {
        name: f.name.trim(),
        description: f.description.trim() || null,
        teamId,
        ownerId: f.ownerId || me?.id,
        status: f.status,
        startDate: dateInputToIso(f.startDate),
        targetDate: dateInputToIso(f.targetDate),
      },
      { onSuccess: onClose, onError: (e) => setError(errorMessage(e)) },
    );
  };

  return (
    <Sheet open onClose={onClose} title="New project">
      <div className="space-y-4">
        <Field label="Name"><Input value={f.name} onChange={set('name')} maxLength={200} autoFocus /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Team">
            <Select value={f.teamId || teams?.[0]?.id || ''} onChange={set('teamId')}>
              {teams?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </Select>
          </Field>
          <Field label="Owner">
            <Select value={f.ownerId || me?.id || ''} onChange={set('ownerId')}>
              {users?.filter((u) => u.isActive).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </Select>
          </Field>
          <Field label="Start date"><Input type="date" value={f.startDate} onChange={set('startDate')} /></Field>
          <Field label="Target date"><Input type="date" value={f.targetDate} onChange={set('targetDate')} /></Field>
          <Field label="Status">
            <Select value={f.status} onChange={set('status')}>{PROJECT_STATUSES.map((s) => <option key={s} value={s}>{PROJECT_STATUS_LABEL[s]}</option>)}</Select>
          </Field>
        </div>
        <Field label="Description (optional)"><Textarea value={f.description} onChange={set('description')} maxLength={4000} /></Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={create.isPending}>{create.isPending ? 'Creating...' : 'Create project'}</Button>
        </div>
      </div>
    </Sheet>
  );
}
