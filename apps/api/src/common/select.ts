/** Safe user columns (never expose googleId). Matches UserDto in @tracker/shared. */
export const userSelect = {
  id: true,
  email: true,
  name: true,
  avatarUrl: true,
  role: true,
  isActive: true,
  timezone: true,
} as const;
