import type {
  ActivityStatus,
  Health,
  NotificationType,
  Priority,
  ProjectStatus,
  TeamRole,
  UserRole,
} from './enums.js';

/** API response shapes. Dates arrive as ISO strings over JSON. */

export interface UserDto {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  role: UserRole;
  isActive: boolean;
  timezone: string;
}

export interface TeamMemberDto {
  userId: string;
  role: TeamRole;
  user: Pick<UserDto, 'id' | 'name' | 'email' | 'avatarUrl'>;
}

export interface TeamDto {
  id: string;
  name: string;
  description: string | null;
  members: TeamMemberDto[];
  projectCount: number;
}

export interface ProjectCounts {
  total: number;
  open: number;
  done: number;
  blocked: number;
  overdue: number;
  stale: number;
}

export interface ProjectDto {
  id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  teamId: string;
  teamName: string;
  ownerId: string;
  ownerName: string;
  startDate: string | null;
  targetDate: string | null;
  health: Health;
  healthReason: string | null;
  progressPct: number;
  archivedAt: string | null;
  counts?: ProjectCounts;
}

export interface MilestoneDto {
  id: string;
  projectId: string;
  name: string;
  dueDate: string;
  doneAt: string | null;
}

export interface ActivityDto {
  id: string;
  projectId: string;
  projectName: string;
  milestoneId: string | null;
  title: string;
  description: string | null;
  status: ActivityStatus;
  priority: Priority;
  assigneeId: string;
  assigneeName: string;
  dueDate: string | null;
  estimatedHours: number | null;
  loggedHours: number;
  blockedReason: string | null;
  startedAt: string | null;
  completedAt: string | null;
  lastUpdateAt: string;
  updatedAt: string;
  isOverdue: boolean;
  isStale: boolean;
}

export interface ActivityUpdateDto {
  id: string;
  authorName: string;
  fromStatus: ActivityStatus | null;
  toStatus: ActivityStatus;
  note: string | null;
  hoursLogged: number | null;
  createdAt: string;
}

export interface CommentDto {
  id: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface ActivityDetailDto extends ActivityDto {
  updates: ActivityUpdateDto[];
  comments: CommentDto[];
}

export interface NotificationDto {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsResponse {
  items: NotificationDto[];
  unread: number;
}

export interface OverviewDto {
  projectsByHealth: Record<Health, number>;
  projects: ProjectDto[];
  attention: ActivityDto[]; // blocked, overdue or stale activities across all projects
}

export interface WorkloadRow {
  userId: string;
  name: string;
  open: number;
  blocked: number;
  overdue: number;
  done: number;
}

export interface TeamReportDto {
  team: { id: string; name: string };
  workload: WorkloadRow[];
  blocked: ActivityDto[];
}

export interface PersonReportDto {
  user: Pick<UserDto, 'id' | 'name' | 'email' | 'role'>;
  byStatus: Record<ActivityStatus, number>;
  overdue: number;
  stale: number;
  completedLast30Days: number;
  completedByWeek: { weekStart: string; count: number }[];
  open: ActivityDto[];
}

export interface ProjectReportDto {
  project: ProjectDto;
  byStatus: Record<ActivityStatus, number>;
  milestones: MilestoneDto[];
  attention: ActivityDto[];
}

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
}

export interface AuditEntryDto {
  id: string;
  at: string;
  actorId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  entity: string;
  entityId: string;
  action: string;
  summary: string | null;
  projectId: string | null;
  projectName: string | null;
  diff: Record<string, unknown> | null;
  ip: string | null;
}

export interface AuditPageDto {
  items: AuditEntryDto[];
  total: number;
}
