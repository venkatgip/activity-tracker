'use client';

import type { ActivityDto } from '@tracker/shared';
import { STATUS_LABELS } from '@tracker/shared';
import { useState } from 'react';
import { Button, ErrorNote, Input, Sheet, Spinner, StatusBadge } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { canUpdateStatus, useCan } from '@/lib/auth';
import { fmtDate, relTime } from '@/lib/format';
import { useActivity, useAddComment } from '@/lib/hooks';

/** Full detail: description, status history timeline and comments. */
export function ActivityDrawer({ id, onClose, onUpdate }: { id: string; onClose: () => void; onUpdate: (a: ActivityDto) => void }) {
  const { data: a, isLoading, error } = useActivity(id);
  const { me, write } = useCan();
  const addComment = useAddComment();
  const [comment, setComment] = useState('');
  const [commentError, setCommentError] = useState('');

  const send = () => {
    if (!comment.trim()) return;
    setCommentError('');
    addComment.mutate(
      { id, body: comment.trim() },
      { onSuccess: () => setComment(''), onError: (e) => setCommentError(errorMessage(e)) },
    );
  };

  return (
    <Sheet open onClose={onClose} title="Activity" wide>
      {isLoading && <Spinner />}
      {error && <ErrorNote message={errorMessage(error)} />}
      {a && (
        <div className="space-y-5">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">{a.title}</h3>
            <p className="mt-1 text-sm text-slate-500">{a.projectName}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StatusBadge status={a.status} />
              {canUpdateStatus(me, a) && a.status !== 'CANCELLED' && (
                <Button size="sm" onClick={() => onUpdate(a)}>
                  Update status
                </Button>
              )}
            </div>
          </div>

          {a.status === 'BLOCKED' && a.blockedReason && <ErrorNote message={`Blocked: ${a.blockedReason}`} />}
          {a.description && <p className="whitespace-pre-wrap text-sm text-slate-700">{a.description}</p>}

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm md:grid-cols-3">
            <div><dt className="text-slate-500">Assignee</dt><dd className="font-medium">{a.assigneeName}</dd></div>
            <div><dt className="text-slate-500">Due</dt><dd className="font-medium">{fmtDate(a.dueDate)}</dd></div>
            <div><dt className="text-slate-500">Priority</dt><dd className="font-medium capitalize">{a.priority.toLowerCase()}</dd></div>
            <div><dt className="text-slate-500">Estimate</dt><dd className="font-medium">{a.estimatedHours ?? '-'} h</dd></div>
            <div><dt className="text-slate-500">Logged</dt><dd className="font-medium">{a.loggedHours} h</dd></div>
            <div><dt className="text-slate-500">Last update</dt><dd className="font-medium">{relTime(a.lastUpdateAt)}</dd></div>
          </dl>

          <section>
            <h4 className="mb-2 text-sm font-semibold text-slate-900">History</h4>
            {a.updates.length === 0 ? (
              <p className="text-sm text-slate-500">No updates yet.</p>
            ) : (
              <ol className="space-y-3 border-l-2 border-slate-200 pl-4">
                {a.updates.map((u) => (
                  <li key={u.id} className="text-sm">
                    <p className="text-slate-900">
                      <span className="font-medium">{u.authorName}</span> moved it
                      {u.fromStatus ? ` from ${STATUS_LABELS[u.fromStatus]}` : ''} to <span className="font-medium">{STATUS_LABELS[u.toStatus]}</span>
                      {u.hoursLogged ? ` (${u.hoursLogged} h)` : ''}
                    </p>
                    {u.note && <p className="text-slate-600">{u.note}</p>}
                    <p className="text-xs text-slate-400">{relTime(u.createdAt)}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section>
            <h4 className="mb-2 text-sm font-semibold text-slate-900">Comments</h4>
            <ul className="space-y-2">
              {a.comments.map((c) => (
                <li key={c.id} className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
                  <p><span className="font-medium">{c.authorName}</span> <span className="text-xs text-slate-400">{relTime(c.createdAt)}</span></p>
                  <p className="whitespace-pre-wrap text-slate-700">{c.body}</p>
                </li>
              ))}
              {a.comments.length === 0 && <li className="text-sm text-slate-500">No comments yet.</li>}
            </ul>
            {write && (
              <div className="mt-3 flex gap-2">
                <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Add a comment" maxLength={2000} onKeyDown={(e) => e.key === 'Enter' && send()} />
                <Button onClick={send} disabled={addComment.isPending || !comment.trim()}>
                  Send
                </Button>
              </div>
            )}
            {commentError && <div className="mt-2"><ErrorNote message={commentError} /></div>}
          </section>
        </div>
      )}
    </Sheet>
  );
}
