'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  ActivityDetailDto,
  AuditPageDto,
  ActivityDto,
  CommentDto,
  MilestoneDto,
  NotificationsResponse,
  OverviewDto,
  PersonReportDto,
  ProjectDto,
  ProjectReportDto,
  ProjectStatus,
  TeamDto,
  TeamReportDto,
  UserDto,
  UserRole,
  TeamRole,
} from '@tracker/shared';
import { api, qs } from './api';

// ---------- reads ----------
export const useAuthOptions = () =>
  useQuery({ queryKey: ['auth-options'], queryFn: () => api.get<{ google: boolean; devLogin: boolean }>('/auth/options') });

export const useMe = () =>
  useQuery({ queryKey: ['me'], queryFn: () => api.get<UserDto>('/auth/me'), retry: false, staleTime: 5 * 60_000 });

export const useUsers = () => useQuery({ queryKey: ['users'], queryFn: () => api.get<UserDto[]>('/users') });

export const useTeams = () => useQuery({ queryKey: ['teams'], queryFn: () => api.get<TeamDto[]>('/teams') });
export const useTeam = (id: string) => useQuery({ queryKey: ['teams', id], queryFn: () => api.get<TeamDto>(`/teams/${id}`) });
export const useTeamReport = (id: string) =>
  useQuery({ queryKey: ['report-team', id], queryFn: () => api.get<TeamReportDto>(`/reports/team/${id}`) });

export const useProjects = (f: { status?: ProjectStatus | ''; teamId?: string } = {}) =>
  useQuery({ queryKey: ['projects', f], queryFn: () => api.get<ProjectDto[]>(`/projects${qs(f)}`) });
export const useProjectReport = (id: string) =>
  useQuery({ queryKey: ['report-project', id], queryFn: () => api.get<ProjectReportDto>(`/reports/project/${id}`) });
export const useMilestones = (projectId: string) =>
  useQuery({ queryKey: ['milestones', projectId], queryFn: () => api.get<MilestoneDto[]>(`/projects/${projectId}/milestones`) });

export const useMyWork = () => useQuery({ queryKey: ['my-work'], queryFn: () => api.get<ActivityDto[]>('/activities/my') });
export const useProjectActivities = (projectId: string) =>
  useQuery({ queryKey: ['activities', { projectId }], queryFn: () => api.get<ActivityDto[]>(`/activities${qs({ projectId, take: 500 })}`) });
export const useActivity = (id: string | null) =>
  useQuery({ queryKey: ['activity', id], queryFn: () => api.get<ActivityDetailDto>(`/activities/${id}`), enabled: !!id });

export const useOverview = () => useQuery({ queryKey: ['overview'], queryFn: () => api.get<OverviewDto>('/reports/overview') });
export const usePersonReport = (id: string) =>
  useQuery({ queryKey: ['report-person', id], queryFn: () => api.get<PersonReportDto>(`/reports/person/${id}`) });

export type AuditFilters = {
  actorId?: string;
  entity?: string;
  action?: string;
  projectId?: string;
  from?: string;
  to?: string;
  q?: string;
  take?: number;
  skip?: number;
};
export const useAudit = (f: AuditFilters) =>
  useQuery({
    queryKey: ['audit', f],
    queryFn: () => api.get<AuditPageDto>(`/audit${qs(f)}`),
    placeholderData: keepPreviousData,
  });

export const useNotifications = () =>
  useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.get<NotificationsResponse>('/notifications'),
    refetchInterval: 60_000,
  });

// ---------- writes ----------
// At this scale, refreshing every query after a write is simple, correct and fast enough.
function useWrite<TVars, TData = unknown>(fn: (v: TVars) => Promise<TData>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries() });
}

export const useUpdateStatus = () =>
  useWrite((v: { id: string; toStatus: string; note?: string; hoursLogged?: number }) =>
    api.post<ActivityDto>(`/activities/${v.id}/updates`, { toStatus: v.toStatus, note: v.note || undefined, hoursLogged: v.hoursLogged }),
  );

export const useCreateActivity = () => useWrite((body: Record<string, unknown>) => api.post<ActivityDto>('/activities', body));
export const useEditActivity = () =>
  useWrite((v: { id: string; body: Record<string, unknown> }) => api.patch<ActivityDto>(`/activities/${v.id}`, v.body));
export const useAddComment = () =>
  useWrite((v: { id: string; body: string }) => api.post<CommentDto>(`/activities/${v.id}/comments`, { body: v.body }));

export const useCreateProject = () => useWrite((body: Record<string, unknown>) => api.post<ProjectDto>('/projects', body));
export const useUpdateProject = () =>
  useWrite((v: { id: string; body: Record<string, unknown> }) => api.patch<ProjectDto>(`/projects/${v.id}`, v.body));
export const useArchiveProject = () => useWrite((id: string) => api.delete(`/projects/${id}`));

export const useCreateMilestone = () =>
  useWrite((v: { projectId: string; name: string; dueDate: string }) =>
    api.post<MilestoneDto>(`/projects/${v.projectId}/milestones`, { name: v.name, dueDate: v.dueDate }),
  );
export const useToggleMilestone = () =>
  useWrite((v: { id: string; done: boolean }) => api.patch<MilestoneDto>(`/milestones/${v.id}`, { done: v.done }));

export const useCreateTeam = () => useWrite((body: { name: string; description?: string }) => api.post<TeamDto>('/teams', body));
export const useSetMembers = () =>
  useWrite((v: { id: string; members: { userId: string; role: TeamRole }[] }) => api.put<TeamDto>(`/teams/${v.id}/members`, { members: v.members }));

export const useCreateUser = () =>
  useWrite((body: { email: string; name: string; role: UserRole }) => api.post<UserDto>('/users', body));
export const useUpdateUser = () =>
  useWrite((v: { id: string; body: { role?: UserRole; isActive?: boolean; name?: string } }) => api.patch<UserDto>(`/users/${v.id}`, v.body));

export const useMarkRead = () => useWrite((v: { ids?: string[]; all?: boolean }) => api.post('/notifications/read', v));
