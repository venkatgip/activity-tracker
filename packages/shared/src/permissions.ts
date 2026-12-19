import type { UserRole } from './enums.js';

/** Everyone can read everything. Only writes are restricted by role. */
export const WRITE_ROLES: readonly UserRole[] = ['ADMIN', 'MANAGER', 'MEMBER'];
export const MANAGE_ROLES: readonly UserRole[] = ['ADMIN', 'MANAGER'];
export const ADMIN_ROLES: readonly UserRole[] = ['ADMIN'];

export const canWrite = (role: UserRole) => WRITE_ROLES.includes(role);
export const canManage = (role: UserRole) => MANAGE_ROLES.includes(role);
export const isAdmin = (role: UserRole) => role === 'ADMIN';
