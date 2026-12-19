'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button, Card, EmptyState, ErrorNote, Field, Input, PageHeader, Sheet, Spinner } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { useCan } from '@/lib/auth';
import { useCreateTeam, useTeams } from '@/lib/hooks';

export default function TeamsPage() {
  const { manage } = useCan();
  const { data, isLoading, error } = useTeams();
  const create = useCreateTeam();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [err, setErr] = useState('');

  return (
    <>
      <PageHeader title="Teams" subtitle="Who works together, and how loaded each team is." actions={manage && <Button onClick={() => setCreating(true)}><Plus size={16} /> New team</Button>} />
      {isLoading && <Spinner />}
      {error && <ErrorNote message={errorMessage(error)} />}
      {data?.length === 0 && <EmptyState title="No teams yet" hint={manage ? 'Create a team, then add members and projects.' : 'Ask a manager to create a team.'} />}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {data?.map((t) => (
          <Link key={t.id} href={`/teams/${t.id}`}>
            <Card className="h-full transition hover:shadow-md">
              <p className="font-semibold text-slate-900">{t.name}</p>
              <p className="mt-1 text-sm text-slate-500">{t.members.length} members · {t.projectCount} projects</p>
              <p className="mt-2 line-clamp-2 text-sm text-slate-600">{t.members.map((m) => m.user.name).join(', ')}</p>
            </Card>
          </Link>
        ))}
      </div>
      <Sheet open={creating} onClose={() => setCreating(false)} title="New team">
        <div className="space-y-4">
          <Field label="Team name"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus /></Field>
          {err && <ErrorNote message={err} />}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCreating(false)}>Cancel</Button>
            <Button disabled={!name.trim() || create.isPending} onClick={() => create.mutate({ name: name.trim() }, { onSuccess: () => { setCreating(false); setName(''); setErr(''); }, onError: (e) => setErr(errorMessage(e)) })}>Create team</Button>
          </div>
        </div>
      </Sheet>
    </>
  );
}
