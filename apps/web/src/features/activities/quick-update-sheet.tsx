'use client';

import { allowedNext, requiresNote, STATUS_LABELS, updateStatusSchema, type ActivityDto, type ActivityStatus } from '@tracker/shared';
import clsx from 'clsx';
import { useState } from 'react';
import { Button, ErrorNote, Field, Input, Sheet, StatusBadge, Textarea } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { useUpdateStatus } from '@/lib/hooks';
import { STATUS_STYLE } from '@/lib/format';

/** The screen that decides adoption: change a status in about three taps. */
export function QuickUpdateSheet({ activity, onClose }: { activity: ActivityDto; onClose: () => void }) {
  const options = allowedNext(activity.status);
  const [to, setTo] = useState<ActivityStatus | null>(options.length === 1 ? options[0] : null);
  const [note, setNote] = useState('');
  const [hours, setHours] = useState('');
  const [error, setError] = useState('');
  const update = useUpdateStatus();

  const submit = () => {
    setError('');
    if (!to) return setError('Choose the new status');
    const parsed = updateStatusSchema.safeParse({
      toStatus: to,
      note: note.trim() || undefined,
      hoursLogged: hours ? Number(hours) : undefined,
    });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Check the form');
    update.mutate(
      { id: activity.id, ...parsed.data },
      { onSuccess: onClose, onError: (e) => setError(errorMessage(e)) },
    );
  };

  return (
    <Sheet open onClose={onClose} title="Update status">
      <div className="space-y-4">
        <div>
          <p className="font-medium text-slate-900">{activity.title}</p>
          <p className="mt-1 flex items-center gap-2 text-sm text-slate-500">
            {activity.projectName} <StatusBadge status={activity.status} />
          </p>
        </div>

        {options.length === 0 ? (
          <p className="text-sm text-slate-600">This activity is {STATUS_LABELS[activity.status].toLowerCase()} and cannot change.</p>
        ) : (
          <>
            <div>
              <p className="mb-2 text-sm font-medium text-slate-700">Move to</p>
              <div className="grid grid-cols-2 gap-2">
                {options.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setTo(s)}
                    className={clsx(
                      'rounded-lg px-3 py-3 text-sm font-medium ring-1 transition',
                      STATUS_STYLE[s],
                      to === s ? 'ring-2 ring-indigo-600 ring-offset-1' : 'opacity-80 hover:opacity-100',
                    )}
                  >
                    {STATUS_LABELS[s]}
                  </button>
                ))}
              </div>
            </div>

            <Field label={to && requiresNote(to) ? 'Reason (required)' : 'Note (optional)'} hint={to && requiresNote(to) ? 'What is blocking this? Your manager will see it.' : undefined}>
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="A short update helps the team" />
            </Field>
            <Field label="Hours worked (optional)">
              <Input type="number" inputMode="decimal" min="0" max="24" step="0.25" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="e.g. 2.5" />
            </Field>
            {error && <ErrorNote message={error} />}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button onClick={submit} disabled={update.isPending}>
                {update.isPending ? 'Saving...' : 'Save update'}
              </Button>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
