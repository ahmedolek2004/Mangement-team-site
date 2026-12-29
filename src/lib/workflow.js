export const TASK_STATUSES = [
  { id: 'backlog', label: 'Backlog', tone: 'slate' },
  { id: 'todo', label: 'To do', tone: 'blue' },
  { id: 'in_progress', label: 'In progress', tone: 'teal' },
  { id: 'review', label: 'In review', tone: 'amber' },
  { id: 'done', label: 'Done', tone: 'green' },
]

export const PRIORITIES = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'urgent', label: 'Urgent' },
]

export function getInitials(name = '') {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'T'
}

export function formatDate(value, options = { month: 'short', day: 'numeric' }) {
  if (!value) return 'No date'
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value)
  if (Number.isNaN(date.getTime())) return 'No date'
  return new Intl.DateTimeFormat('en-US', options).format(date)
}

export function isOverdue(value, status) {
  if (!value || status === 'done') return false
  const due = new Date(`${value}T23:59:59`)
  return due < new Date()
}
