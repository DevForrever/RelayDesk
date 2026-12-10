export type Role = keyof typeof roles
export type Workspace = { id: string; name: string; role: Role; portalOpen: boolean }
export type Person = { id: string; name: string; email: string; role: Role }
export type Session = { user: { id: string; email: string; name: string } }
export const roles = { owner: 'Owner', admin: 'Admin', agent: 'Agent', customer: 'Customer' }
export const statuses = { open: 'Open', pending: 'Pending', resolved: 'Resolved' }
export const priorities = { low: 'Low', normal: 'Normal', high: 'High', urgent: 'Urgent' }
export type Ticket = {
    id: string
    number: number
    subject: string
    status: keyof typeof statuses
    priority: keyof typeof priorities
    category: string
    updatedAt: string
    requester: string
    assigneeId: string | null
}
export type Thread = Omit<Ticket, 'requester'> & {
    tags: string[]
    entries: { id: string; body: string; author: string; kind: 'reply' | 'note' | 'change'; createdAt: string }[]
}
export type Notice = { id: string; ticketId: string; title: string; read: boolean; createdAt: string }
export type Report = {
    total: number
    open: number
    pending: number
    resolved: number
    responseMinutes: number | null
    resolutionMinutes: number | null
    trend: { day: string; opened: number; resolved: number }[]
    workload: { id: string; name: string; active: number }[]
}
const dateTimeFormat = new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
})
export const date = (value: string) => dateTimeFormat.format(new Date(value))
export const base = (s: Workspace) => '/workspaces/' + s.id

export const deskHref = (space: Workspace, view = 'tickets', ticket?: string) =>
    '/desk?' + new URLSearchParams({ w: space.id, v: view, ...(ticket && { ticket }) })
