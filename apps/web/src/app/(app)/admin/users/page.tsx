'use client';

import { USER_ROLES, type UserRole } from '@tracker/shared';
import { useState } from 'react';
import { Badge, Button, Card, ErrorNote, Field, Input, PageHeader, Select, Spinner } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { useCan } from '@/lib/auth';
import { title } from '@/lib/format';
import { useCreateUser, useUpdateUser, useUsers } from '@/lib/hooks';

export default function AdminUsersPage() {
  const { me, admin } = useCan();
  const { data, isLoading, error } = useUsers();
  const create = useCreateUser();
  const update = useUpdateUser();
  const [f, setF] = useState({ email: '', name: '', role: 'MEMBER' as UserRole });
  const [err, setErr] = useState('');

  if (!me || isLoading) return <Spinner />;
  if (!admin) return <ErrorNote message="Only administrators can manage users." />;

  return (
    <>
      <PageHeader title="Users" subtitle="Add people by email before they first sign in with Google, and manage roles." />
      <Card className="mb-6">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Add a user</h2>
        <form
          className="grid gap-3 md:grid-cols-[1fr_1fr_10rem_auto] md:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            setErr('');
            create.mutate({ email: f.email.trim(), name: f.name.trim() || f.email.split('@')[0], role: f.role }, { onSuccess: () => setF({ email: '', name: '', role: 'MEMBER' }), onError: (er) => setErr(errorMessage(er)) });
          }}
        >
          <Field label="Google email"><Input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={120} /></Field>
          <Field label="Role"><Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as UserRole })}>{USER_ROLES.map((r) => <option key={r} value={r}>{title(r)}</option>)}</Select></Field>
          <Button type="submit" disabled={create.isPending}>Add user</Button>
        </form>
        {err && <div className="mt-3"><ErrorNote message={err} /></div>}
      </Card>

      {error && <ErrorNote message={errorMessage(error)} />}
      <Card className="overflow-x-auto !p-0">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-2">Name</th><th className="px-4 py-2">Email</th><th className="px-4 py-2">Role</th><th className="px-4 py-2">Status</th><th className="px-4 py-2" /></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {data?.map((u) => (
              <tr key={u.id} className={u.isActive ? '' : 'opacity-60'}>
                <td className="px-4 py-2 font-medium">{u.name}</td>
                <td className="px-4 py-2 text-slate-600">{u.email}</td>
                <td className="px-4 py-2">
                  <Select className="!w-32 !py-1.5" value={u.role} disabled={u.id === me.id} aria-label={`Role of ${u.name}`} onChange={(e) => update.mutate({ id: u.id, body: { role: e.target.value as UserRole } }, { onError: (er) => setErr(errorMessage(er)) })}>
                    {USER_ROLES.map((r) => <option key={r} value={r}>{title(r)}</option>)}
                  </Select>
                </td>
                <td className="px-4 py-2">{u.isActive ? <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-200">Active</Badge> : <Badge className="bg-slate-100 text-slate-600 ring-slate-200">Deactivated</Badge>}</td>
                <td className="px-4 py-2 text-right">
                  {u.id !== me.id && <Button size="sm" variant="ghost" onClick={() => update.mutate({ id: u.id, body: { isActive: !u.isActive } }, { onError: (er) => setErr(errorMessage(er)) })}>{u.isActive ? 'Deactivate' : 'Reactivate'}</Button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
