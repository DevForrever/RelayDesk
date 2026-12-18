import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { textLink } from '@/shared/ui/common'
import { deskHref, type Person, statuses, type Ticket, type Workspace } from './desk'

const statusColors = {
    open: 'bg-tint text-accent',
    resolved: 'bg-soft text-success',
    pending: 'bg-soft text-warning'
}

export function TicketStatus({ value }: { value: Ticket['status'] }) {
    return (
        <span
            className={`flex items-center gap-1.25 rounded-md px-2 py-1 text-[11px] font-bold ${statusColors[value]}`}
        >
            <i className='size-1.5 rounded-full bg-current' />
            {statuses[value]}
        </span>
    )
}

export function Assignees({ people }: { people?: Person[] }) {
    return people
        ?.filter((person) => person.role !== 'customer')
        .map((person) => (
            <option key={person.id} value={person.id}>
                {person.name}
            </option>
        ))
}

export function Options({ values }: { values: Record<string, string> }) {
    return Object.entries(values).map(([key, label]) => (
        <option key={key} value={key}>
            {label}
        </option>
    ))
}

export function BackToTickets({ space }: { space: Workspace }) {
    return (
        <Link className={`${textLink} mb-4.25`} href={deskHref(space)}>
            <ArrowLeft size={16} /> Tickets
        </Link>
    )
}
