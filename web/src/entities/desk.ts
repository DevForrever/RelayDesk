import { queryOptions, useQuery } from '@tanstack/react-query'
import { api } from '@/shared/api'

type Role = keyof typeof roles
export type Workspace = { id: string; name: string; role: Role; portalOpen: boolean }
export type User = { id: string; name: string; email: string }
export type Person = User & { role: Role }

export const roles = { owner: 'Owner', admin: 'Admin', agent: 'Agent', customer: 'Customer' }
export const statuses = { open: 'Open', pending: 'Pending', resolved: 'Resolved' }
export const priorities = { low: 'Low', normal: 'Normal', high: 'High', urgent: 'Urgent' }
type TicketDetails = {
    id: string
    number: number
    subject: string
    status: keyof typeof statuses
    priority: keyof typeof priorities
    category: string
}
export type Ticket = TicketDetails & { updatedAt: string; requester: string }
export type Thread = TicketDetails & {
    assigneeId: string | null
    tags: string[]
    entries: { id: string; body: string; author: string; kind: 'reply' | 'note' | 'change'; createdAt: string }[]
}
export type Notice = { id: string; ticketId: string; title: string; read: boolean; createdAt: string }
export type Report = {
    total: number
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
export const base = (space: Workspace) => `/workspaces/${space.id}`
export const canManage = (space: Workspace) => space.role === 'owner' || space.role === 'admin'

export const deskHref = (space: Workspace, view = 'tickets', ticket?: string) =>
    `/desk?${new URLSearchParams({ w: space.id, v: view, ...(ticket && { ticket }) })}`

export const sessionQuery = queryOptions({
    queryKey: ['session'],
    queryFn: () => api<{ user: User } | null>('/auth/get-session')
})

export function useMembers(space: Workspace, enabled = true) {
    return useQuery({
        queryKey: ['members', space.id],
        queryFn: () => api<Person[]>(`${base(space)}/members`),
        enabled: enabled && space.role !== 'customer'
    })
}
