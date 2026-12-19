'use client';

import { canManage, canWrite, type ActivityDto, type UserDto } from '@tracker/shared';
import { useMe } from './hooks';

export function useCan() {
  const { data: me } = useMe();
  return {
    me,
    manage: !!me && canManage(me.role),
    write: !!me && canWrite(me.role),
    admin: me?.role === 'ADMIN',
  };
}

/** Mirrors the API rule: the assignee or a manager may change a status. */
export const canUpdateStatus = (me: UserDto | undefined, a: Pick<ActivityDto, 'assigneeId'>) =>
  !!me && (me.role === 'ADMIN' || me.role === 'MANAGER' || (me.role === 'MEMBER' && me.id === a.assigneeId));
