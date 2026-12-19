'use client';

import { Bell } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { relTime } from '@/lib/format';
import { useMarkRead, useNotifications } from '@/lib/hooks';
import { enablePush, pushSupported } from '@/lib/push';

export function NotificationBell() {
  const router = useRouter();
  const { data } = useNotifications();
  const markRead = useMarkRead();
  const [open, setOpen] = useState(false);
  const [pushMsg, setPushMsg] = useState('');
  const [canAskPush, setCanAskPush] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCanAskPush(pushSupported() && Notification.permission === 'default');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const unread = data?.unread ?? 0;
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100">
        <Bell size={20} />
        {unread > 0 && <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-slate-200">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-semibold">Notifications</p>
            {unread > 0 && <button className="text-xs font-medium text-indigo-700 hover:underline" onClick={() => markRead.mutate({ all: true })}>Mark all read</button>}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {data?.items.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">Nothing yet</li>}
            {data?.items.map((n) => (
              <li key={n.id}>
                <button
                  className={`block w-full px-4 py-3 text-left hover:bg-slate-50 ${n.readAt ? '' : 'bg-indigo-50/50'}`}
                  onClick={() => {
                    if (!n.readAt) markRead.mutate({ ids: [n.id] });
                    setOpen(false);
                    if (n.link) router.push(n.link);
                  }}
                >
                  <p className="text-sm font-medium text-slate-900">{n.title}</p>
                  {n.body && <p className="text-sm text-slate-600">{n.body}</p>}
                  <p className="mt-0.5 text-xs text-slate-400">{relTime(n.createdAt)}</p>
                </button>
              </li>
            ))}
          </ul>
          {canAskPush && (
            <div className="border-t border-slate-100 p-3">
              <Button size="sm" variant="secondary" className="w-full" onClick={() => enablePush().then(() => { setCanAskPush(false); setPushMsg('Push notifications are on for this device'); }).catch((e) => setPushMsg(errorMessage(e)))}>
                Turn on push notifications
              </Button>
            </div>
          )}
          {pushMsg && <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">{pushMsg}</p>}
        </div>
      )}
    </div>
  );
}
