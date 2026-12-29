import { describe, expect, it } from 'vitest'
import { formatDate, getInitials, isOverdue, PRIORITIES, TASK_STATUSES } from './workflow.js'

describe('workspace workflow helpers', () => {
  it('keeps a stable, ordered set of workflow stages', () => {
    expect(TASK_STATUSES.map((status) => status.id)).toEqual(['backlog', 'todo', 'in_progress', 'review', 'done'])
  })

  it('provides the expected priority options', () => {
    expect(PRIORITIES.map((priority) => priority.id)).toEqual(['low', 'medium', 'high', 'urgent'])
  })

  it('builds readable initials from a teammate name', () => {
    expect(getInitials('Alex Morgan')).toBe('AM')
    expect(getInitials('  team  ')).toBe('T')
    expect(getInitials('')).toBe('T')
  })

  it('formats valid dates and falls back when missing', () => {
    expect(formatDate('2026-10-14')).toBe('Oct 14')
    expect(formatDate('2026-10-14T10:30:00.000Z', { month: 'short', year: 'numeric' })).toContain('2026')
    expect(formatDate('')).toBe('No date')
  })

  it('does not mark completed work as overdue', () => {
    expect(isOverdue('2000-01-01', 'done')).toBe(false)
    expect(isOverdue('2000-01-01', 'todo')).toBe(true)
  })
})
