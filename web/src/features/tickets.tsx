import { useQuery } from '@tanstack/react-query'
import {
    ArrowLeft,
    ArrowRight,
    ChevronLeft,
    ChevronRight,
    Filter,
    History,
    Lock,
    MessageSquare,
    Plus,
    Search,
    Send
} from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import {
    base,
    date,
    deskHref,
    type Person,
    priorities,
    statuses,
    type Thread,
    type Ticket,
    type Workspace
} from '@/entities/desk'
import { api, useAction } from '@/shared/api'
import { Button } from '@/shared/ui/button'
import { Empty, ErrorLine, Field, Heading, Loading } from '@/shared/ui/common'
import { formText, submitForm } from '@/shared/utils'

function Status({ value }: { value: Ticket['status'] }) {
    return (
        <span className={`status ${value}`}>
            <i />
            {statuses[value]}
        </span>
    )
}

function Assignees({ people }: { people?: Person[] }) {
    return people
        ?.filter((person) => person.role !== 'customer')
        .map((person) => (
            <option key={person.id} value={person.id}>
                {person.name}
            </option>
        ))
}

function Options({ values }: { values: Record<string, string> }) {
    return Object.entries(values).map(([key, label]) => (
        <option key={key} value={key}>
            {label}
        </option>
    ))
}

export function Inbox({ space }: { space: Workspace }) {
    const search = useSearchParams()
    const router = useRouter()
    const path = usePathname()
    const [expanded, setExpanded] = useState(false)
    const filters: Record<string, string> = {}
    for (const key of ['q', 'status', 'priority', 'sort', 'category', 'tag', 'page', 'assignee']) {
        const value = search.get(key)
        if (value) filters[key] = value
    }
    function setFilter(key: string, value: string) {
        const params = new URLSearchParams(search)
        if (key !== 'page') params.delete('page')
        if (value) params.set(key, value)
        else params.delete(key)
        router.replace(`${path}?${params}`, { scroll: false })
    }
    const query = useQuery({
        queryKey: ['tickets', space.id, space.role, filters],
        queryFn: () => api<{ items: Ticket[]; total: number }>(`${base(space)}/tickets?${new URLSearchParams(filters)}`)
    })
    const people = useQuery({
        queryKey: ['members', space.id],
        queryFn: () => api<Person[]>(`${base(space)}/members`),
        enabled: expanded && space.role !== 'customer'
    })
    const page = Number(filters.page || 1)
    const hasFilters = Object.keys(filters).length > 0
    return (
        <>
            <Heading
                title={space.role === 'customer' ? 'My tickets' : 'Tickets'}
                description='Track conversations and ticket status.'
            >
                <Link className='btn btn-primary' href={deskHref(space, 'new')}>
                    <Plus />
                    Create ticket
                </Link>
            </Heading>
            <section className='panel'>
                <div className='status-tabs'>
                    {Object.entries({ '': 'All', ...statuses }).map(([k, v]) => (
                        <button
                            type='button'
                            aria-pressed={(filters.status || '') === k}
                            key={k}
                            onClick={() => setFilter('status', k)}
                        >
                            {v}
                        </button>
                    ))}
                </div>
                <div className='tools'>
                    <form
                        className='search'
                        key={filters.q}
                        onSubmit={submitForm((form) => setFilter('q', formText(form, 'q').trim()))}
                    >
                        <Search size={17} />
                        <input
                            name='q'
                            aria-label='Search tickets'
                            placeholder='Search by subject or ticket number'
                            defaultValue={filters.q}
                        />
                    </form>
                    <Button variant='outline' aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                        <Filter />
                        Filters
                    </Button>
                    <select
                        aria-label='Sort tickets'
                        value={filters.sort || 'recent'}
                        onChange={(e) => setFilter('sort', e.target.value)}
                    >
                        <option value='recent'>Recently updated</option>
                        <option value='oldest'>Oldest first</option>
                        <option value='priority'>Highest priority</option>
                    </select>
                </div>
                {expanded && (
                    <div className='tools filter-row'>
                        <select
                            aria-label='Priority'
                            value={filters.priority || ''}
                            onChange={(e) => setFilter('priority', e.target.value)}
                        >
                            <option value=''>All priorities</option>
                            <Options values={priorities} />
                        </select>
                        {Object.entries({ category: 'Category', tag: 'Tag' }).map(([key, label]) => (
                            <form
                                key={key + (filters[key] || '')}
                                onSubmit={submitForm((form) => setFilter(key, formText(form, key)))}
                            >
                                <input
                                    name={key}
                                    placeholder={`${label} + Enter`}
                                    aria-label={label}
                                    defaultValue={filters[key]}
                                />
                            </form>
                        ))}
                        {space.role !== 'customer' && (
                            <select
                                aria-label='Assignee'
                                value={filters.assignee || ''}
                                onChange={(e) => setFilter('assignee', e.target.value)}
                            >
                                <option value=''>All assignees</option>
                                <Assignees people={people.data} />
                            </select>
                        )}
                        <button type='button' className='text-link' onClick={() => router.replace(deskHref(space))}>
                            Clear filters
                        </button>
                    </div>
                )}
                <ErrorLine error={query.error ?? people.error} />
                {query.isLoading ? (
                    <Loading />
                ) : query.data?.items.length ? (
                    <div className='ticket-list'>
                        {query.data.items.map((ticket) => (
                            <Link key={ticket.id} href={deskHref(space, 'tickets', ticket.id)} className='ticket-row'>
                                <span className='text-[12px] text-(--muted) tabular-nums'>#{ticket.number}</span>
                                <div className='min-w-0 flex-1'>
                                    <strong>{ticket.subject}</strong>
                                    <small>
                                        {ticket.requester} · {ticket.category} · {date(ticket.updatedAt)}
                                    </small>
                                </div>
                                <span className={`priority ${ticket.priority}`}>{priorities[ticket.priority]}</span>
                                <Status value={ticket.status} />
                                <ChevronRight size={16} />
                            </Link>
                        ))}
                    </div>
                ) : (
                    query.data && (
                        <Empty title={hasFilters ? 'No matching tickets' : 'No tickets yet'}>
                            {hasFilters
                                ? 'Try a different search or adjust your filters.'
                                : 'Create a ticket or share your customer portal link.'}
                        </Empty>
                    )
                )}
                {query.data && (
                    <div className='pagination'>
                        <span>Total tickets · {query.data.total}</span>
                        <div>
                            <Button
                                variant='ghost'
                                size='icon'
                                aria-label='Previous page'
                                disabled={page <= 1}
                                onClick={() => setFilter('page', String(page - 1))}
                            >
                                <ChevronLeft />
                            </Button>
                            {page}
                            <Button
                                variant='ghost'
                                size='icon'
                                aria-label='Next page'
                                disabled={page * 30 >= query.data.total}
                                onClick={() => setFilter('page', String(page + 1))}
                            >
                                <ChevronRight />
                            </Button>
                        </div>
                    </div>
                )}
            </section>
        </>
    )
}

export function NewTicket({ space }: { space: Workspace }) {
    const router = useRouter()
    const create = useAction(
        [
            ['tickets', space.id],
            ['analytics', space.id]
        ],
        (form: FormData) => api<{ id: string }>(`${base(space)}/tickets`, 'POST', Object.fromEntries(form)),
        (ticket) => router.push(deskHref(space, 'tickets', ticket.id))
    )
    return (
        <>
            <Link className='back' href={deskHref(space)}>
                <ArrowLeft /> Tickets
            </Link>
            <Heading title='New ticket' />
            <form className='panel form-panel form-stack' onSubmit={submitForm(create.mutate)}>
                <Field label='Subject'>
                    <input name='subject' required maxLength={180} placeholder='What do you need help with?' />
                </Field>
                <Field label='Category'>
                    <input name='category' required defaultValue='General' maxLength={60} />
                </Field>
                <Field label='Message'>
                    <textarea name='body' rows={7} required maxLength={12000} placeholder='How can we help?' />
                </Field>
                <ErrorLine error={create.error} />
                <Button type='submit' disabled={create.isPending}>
                    Create ticket <ArrowRight />
                </Button>
            </form>
        </>
    )
}

export function TicketDetail({ space, id }: { space: Workspace; id: string }) {
    const path = `${base(space)}/tickets/${id}`
    const isStaff = space.role !== 'customer'
    const query = useQuery({ queryKey: ['thread', space.id, id, space.role], queryFn: () => api<Thread>(path) })
    const people = useQuery({
        queryKey: ['members', space.id],
        queryFn: () => api<Person[]>(`${base(space)}/members`),
        enabled: isStaff
    })
    const [kind, setKind] = useState<'reply' | 'note'>('reply')
    const [body, setBody] = useState('')
    const ticketQueries = [
        ['thread', space.id, id],
        ['tickets', space.id],
        ['analytics', space.id]
    ]
    const reply = useAction(
        ticketQueries,
        () => api(`${path}/messages`, 'POST', { kind, body }),
        () => setBody('')
    )
    const update = useAction(ticketQueries, (changes: Record<string, unknown>) => api(path, 'PATCH', changes))
    const ticket = query.data
    if (query.error) return <ErrorLine error={query.error} />
    if (!ticket) return <Loading />
    function save(form: FormData, current: Thread) {
        const changes: Record<string, string | string[] | null> = {}
        for (const key of ['status', 'priority', 'category', 'assigneeId'] as const) {
            const value = formText(form, key).trim() || null
            if (value !== current[key]) changes[key] = value
        }
        const tags = formText(form, 'tags')
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean)
        if (JSON.stringify(tags) !== JSON.stringify(current.tags)) changes.tags = tags
        if (Object.keys(changes).length) update.mutate(changes)
    }
    return (
        <>
            <Link className='back' href={deskHref(space)}>
                <ArrowLeft />
                Tickets
            </Link>
            <div className='mb-2.5 flex items-center gap-3 text-(--muted)'>
                #{ticket.number} <Status value={ticket.status} />
            </div>
            <Heading title={ticket.subject} />
            <div className='detail-grid'>
                <section className='panel thread'>
                    <div className='panel-title'>
                        <MessageSquare />
                        Conversation
                    </div>
                    {ticket.entries.map((entry) => (
                        <article key={entry.id} className={`entry ${entry.kind}`}>
                            <div className='flex items-center gap-2.25 text-[13px]'>
                                {entry.kind === 'change' ? (
                                    <History size={16} />
                                ) : (
                                    <span className='avatar'>{entry.author.slice(0, 1)}</span>
                                )}
                                <strong>{entry.author}</strong>
                                <small className='ml-auto'>{date(entry.createdAt)}</small>
                            </div>
                            {entry.kind === 'note' && (
                                <span className='mt-2 inline-flex items-center gap-1.75 text-[11px]'>
                                    <Lock size={12} /> Internal note
                                </span>
                            )}
                            <p className='mt-2.25 wrap-anywhere whitespace-pre-wrap'>{entry.body}</p>
                        </article>
                    ))}
                    <form
                        className='composer form-stack'
                        onSubmit={(e) => {
                            e.preventDefault()
                            reply.mutate()
                        }}
                    >
                        {isStaff && (
                            <div className='tabs'>
                                <button type='button' aria-pressed={kind === 'reply'} onClick={() => setKind('reply')}>
                                    Reply
                                </button>
                                <button type='button' aria-pressed={kind === 'note'} onClick={() => setKind('note')}>
                                    Internal note
                                </button>
                            </div>
                        )}
                        <textarea
                            aria-label='Message body'
                            rows={4}
                            value={body}
                            onChange={(e) => setBody(e.target.value)}
                            required
                            maxLength={12000}
                            placeholder={kind === 'note' ? 'Only visible to your team…' : 'Write a reply…'}
                        />
                        <ErrorLine error={reply.error} />
                        <Button type='submit' disabled={reply.isPending || !body.trim()}>
                            <Send />
                            Send
                        </Button>
                    </form>
                </section>
                <aside className='panel form-panel'>
                    <h3>Properties</h3>
                    {isStaff ? (
                        <form
                            key={JSON.stringify([
                                ticket.status,
                                ticket.priority,
                                ticket.category,
                                ticket.tags,
                                ticket.assigneeId
                            ])}
                            onSubmit={submitForm((form) => save(form, ticket))}
                            className='form-stack'
                        >
                            <Field label='Status'>
                                <select name='status' defaultValue={ticket.status}>
                                    <Options values={statuses} />
                                </select>
                            </Field>
                            <Field label='Priority'>
                                <select name='priority' defaultValue={ticket.priority}>
                                    <Options values={priorities} />
                                </select>
                            </Field>
                            <Field label='Assignee'>
                                <select name='assigneeId' defaultValue={ticket.assigneeId || ''}>
                                    <option value=''>Unassigned</option>
                                    <Assignees people={people.data} />
                                </select>
                            </Field>
                            <Field label='Category'>
                                <input name='category' required defaultValue={ticket.category} maxLength={60} />
                            </Field>
                            <Field label='Tags (comma-separated)'>
                                <input name='tags' defaultValue={ticket.tags.join(', ')} />
                            </Field>
                            <ErrorLine error={update.error ?? people.error} />
                            <Button type='submit' variant='outline' disabled={update.isPending}>
                                Save changes
                            </Button>
                            {update.isSuccess && <small role='status'>Saved</small>}
                        </form>
                    ) : (
                        <p>
                            {ticket.category} · {priorities[ticket.priority]}
                        </p>
                    )}
                </aside>
            </div>
        </>
    )
}
