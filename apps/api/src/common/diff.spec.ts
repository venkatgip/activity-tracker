import { describe, expect, it } from 'vitest';
import { diffFields } from './diff.js';

describe('diffFields', () => {
  it('reports only fields that changed, as [old, new]', () => {
    expect(diffFields({ title: 'A', priority: 'LOW' }, { title: 'B', priority: 'LOW' })).toEqual({ title: ['A', 'B'] });
  });
  it('compares dates and decimals by value', () => {
    const d = new Date('2026-12-01T12:00:00Z');
    expect(diffFields({ dueDate: d, estimatedHours: { toNumber: () => 4 } }, { dueDate: new Date(d), estimatedHours: 4 })).toEqual({});
    expect(diffFields({ dueDate: d }, { dueDate: new Date('2026-12-02T12:00:00Z') })).toEqual({
      dueDate: ['2026-12-01T12:00:00.000Z', '2026-12-02T12:00:00.000Z'],
    });
  });
  it('treats undefined as "not provided" and null as a real value', () => {
    expect(diffFields({ description: 'x' }, { description: undefined })).toEqual({});
    expect(diffFields({ description: 'x' }, { description: null })).toEqual({ description: ['x', null] });
  });
});
