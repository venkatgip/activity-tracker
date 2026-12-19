import { describe, expect, it } from 'vitest';
import { ACTIVITY_STATUSES } from './enums.js';
import { allowedNext, canTransition, requiresNote } from './state-machine.js';
import { updateStatusSchema } from './schemas.js';

describe('activity state machine', () => {
  it('never allows a status to transition to itself', () => {
    for (const s of ACTIVITY_STATUSES) expect(canTransition(s, s)).toBe(false);
  });

  it('allows the normal happy path', () => {
    expect(canTransition('NOT_STARTED', 'IN_PROGRESS')).toBe(true);
    expect(canTransition('IN_PROGRESS', 'IN_REVIEW')).toBe(true);
    expect(canTransition('IN_REVIEW', 'DONE')).toBe(true);
  });

  it('only lets a blocked activity resume or be cancelled', () => {
    expect([...allowedNext('BLOCKED')].sort()).toEqual(['CANCELLED', 'IN_PROGRESS']);
  });

  it('allows reopening DONE but nothing leaves CANCELLED', () => {
    expect(allowedNext('DONE')).toEqual(['IN_PROGRESS']);
    expect(allowedNext('CANCELLED')).toEqual([]);
  });

  it('requires a note only when blocking', () => {
    expect(requiresNote('BLOCKED')).toBe(true);
    expect(requiresNote('DONE')).toBe(false);
  });
});

describe('updateStatusSchema', () => {
  it('rejects BLOCKED without a reason', () => {
    expect(updateStatusSchema.safeParse({ toStatus: 'BLOCKED' }).success).toBe(false);
  });
  it('accepts BLOCKED with a reason', () => {
    expect(updateStatusSchema.safeParse({ toStatus: 'BLOCKED', note: 'Waiting for access' }).success).toBe(true);
  });
  it('rejects more than 24 logged hours', () => {
    expect(updateStatusSchema.safeParse({ toStatus: 'DONE', hoursLogged: 30 }).success).toBe(false);
  });
});
