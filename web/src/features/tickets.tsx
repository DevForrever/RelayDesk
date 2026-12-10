'use client'
import { formText } from '@/shared/utils'
import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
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
import { api, read, useAction } from '@/shared/api'
import {
    base,
    date,
    deskHref,
    priorities,
    statuses,
    type Person,
    type Thread,
    type Ticket,
    type Workspace
} from '@/entities/desk'
import { Button } from '@/shared/ui/button'
import { Empty, ErrorLine, Field, Heading, Loading } from '@/shared/ui/common'
export function Status({ value }: { value: Ticket['status'] }) {
    return (
        <span className={'status ' + value}>
            <i />
            {statuses[value]}
        </span>
    )
}
function Options({ values }: { values: Record<string, string> }) {
    return Object.entries(values).map(([key, label]) => (
        <option key={key} value={key}>
            {label}
        </option>
    ))
}
export function Inbox({ space }: { space: Workspace }) {
    const search = useSearchParams(),
        router = useRouter(),
        path = usePathname()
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
        router.replace(path + '?' + params, { scroll: false })
    }
    const query = useQuery({
        queryKey: ['tickets', space.id, space.role, filters],
        queryFn: () => read<{ items: Ticket[]; total: number }>(base(space) + '/tickets', filters)
    })
    const people = useQuery({
        queryKey: ['members', space.id],
        queryFn: () => read<Person[]>(base(space) + '/members'),
        enabled: expanded && space.role !== 'customer'
    })
    const page = Number(filters.page || 1)
    return (
        <>
            <Heading
                title={space.role === 'customer' ? 'My tickets' : 'Tickets'}
                description='Track conversations and ticket status.'
            >
                <Button asChild>
                    <Link href={deskHref(space, 'new')}>
                        <Plus />
                        Create ticket
                    </Link>
                </Button>
            </Heading>
            <section className='panel'>
                <div className='status-tabs'>
                    {Object.entries({ '': 'All', ...statuses }).map(([k, v]) => (
                        <button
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
                        onSubmit={(e) => {
                            e.preventDefault()
                            setFilter('q', formText(new FormData(e.currentTarget), 'q').trim())
                        }}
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
                                onSubmit={(e) => {
                                    e.preventDefault()
                                    setFilter(key, formText(new FormData(e.currentTarget), key))
                                }}
                            >
                                <input
                                    name={key}
                                    placeholder={label + ' + Enter'}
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
                                {people.data
                                    ?.filter((p) => p.role !== 'customer')
                                    .map((p) => (
                                        <option value={p.id} key={p.id}>
                                            {p.name}
                                        </option>
                                    ))}
                            </select>
                        )}
                        <button className='text-link' onClick={() => router.replace(deskHref(space))}>
                            Clear filters
                        </button>
                    </div>
                )}
                <ErrorLine error={query.error ?? people.error} />
                {query.isLoading ? (
                    <Loading />
                ) : query.data?.items.length ? (
                    <div className='ticket-list'>
                        {query.data.items.map((t) => (
                            <Link key={t.id} href={deskHref(space, 'tickets', t.id)} className='ticket-row'>
                                <span className='ticket-no'>#{t.number}</span>
                                <div className='grow'>
                                    <strong>{t.subject}</strong>
                                    <small>
                                        {t.requester} · {t.category} · {date(t.updatedAt)}
                                    </small>
                                </div>
                                <span className={'priority ' + t.priority}>{priorities[t.priority]}</span>
                                <Status value={t.status} />
                                <ChevronRight size={16} />
                            </Link>
                        ))}
                    </div>
                ) : (
                    query.data && (
                        <Empty title={Object.keys(filters).length ? 'No matching tickets' : 'No tickets yet'}>
                            {Object.keys(filters).length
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
        async (form: FormData) =>
            (await api.post<{ id: string }>(base(space) + '/tickets', Object.fromEntries(form))).data,
        (t) => router.push(deskHref(space, 'tickets', t.id))
    )
    return (
        <>
            <Link className='back' href={deskHref(space)}>
                <ArrowLeft /> Tickets
            </Link>
            <Heading title='New ticket' />
            <form
                className='panel form-panel form-stack'
                onSubmit={(e) => {
                    e.preventDefault()
                    create.mutate(new FormData(e.currentTarget))
                }}
            >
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
                <Button disabled={create.isPending}>
                    Create ticket <ArrowRight />
                </Button>
            </form>
        </>
    )
}
export function TicketDetail({ space, id }: { space: Workspace; id: string }) {
    const path = base(space) + '/tickets/' + id,
        isStaff = space.role !== 'customer'
    const query = useQuery({ queryKey: ['thread', space.id, id, space.role], queryFn: () => read<Thread>(path) })
    const people = useQuery({
        queryKey: ['members', space.id],
        queryFn: () => read<Person[]>(base(space) + '/members'),
        enabled: isStaff
    })
    const [kind, setKind] = useState<'reply' | 'note'>('reply'),
        [body, setBody] = useState('')
    const reply = useAction(
        [
            ['thread', space.id, id],
            ['tickets', space.id],
            ['analytics', space.id]
        ],
        () => api.post(path + '/messages', { kind, body }),
        () => setBody('')
    )
    const update = useAction(
        [
            ['thread', space.id, id],
            ['tickets', space.id],
            ['analytics', space.id]
        ],
        (b: Record<string, unknown>) => api.patch(path, b)
    )
    const t = query.data
    if (query.error) return <ErrorLine error={query.error} />
    if (!t) return <Loading />
    function save(e: FormEvent<HTMLFormElement>, current: Thread) {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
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
            <div className='detail-id'>
                #{t.number} <Status value={t.status} />
            </div>
            <Heading title={t.subject} />
            <div className='detail-grid'>
                <section className='panel thread'>
                    <div className='panel-title'>
                        <MessageSquare />
                        Conversation
                    </div>
                    {t.entries.map((entry) => (
                        <article key={entry.id} className={'entry ' + entry.kind}>
                            <div className='entry-head'>
                                {entry.kind === 'change' ? (
                                    <History size={16} />
                                ) : (
                                    <span className='avatar'>{entry.author.slice(0, 1)}</span>
                                )}
                                <strong>{entry.author}</strong>
                                <small>{date(entry.createdAt)}</small>
                            </div>
                            {entry.kind === 'note' && (
                                <span className='note-label'>
                                    <Lock size={12} /> Internal note
                                </span>
                            )}
                            <p>{entry.body}</p>
                        </article>
                    ))}
                    <form
                        className='composer form-stack'
                        onSubmit={(e) => {
                            e.preventDefault()
                            reply.mutate(undefined)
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
                        <Button disabled={reply.isPending || !body.trim()}>
                            <Send />
                            Send
                        </Button>
                    </form>
                </section>
                <aside className='panel form-panel'>
                    <h3>Properties</h3>
                    {isStaff ? (
                        <form
                            key={JSON.stringify([t.status, t.priority, t.category, t.tags, t.assigneeId])}
                            onSubmit={(event) => save(event, t)}
                            className='form-stack'
                        >
                            <Field label='Status'>
                                <select name='status' defaultValue={t.status}>
                                    <Options values={statuses} />
                                </select>
                            </Field>
                            <Field label='Priority'>
                                <select name='priority' defaultValue={t.priority}>
                                    <Options values={priorities} />
                                </select>
                            </Field>
                            <Field label='Assignee'>
                                <select name='assigneeId' defaultValue={t.assigneeId || ''}>
                                    <option value=''>Unassigned</option>
                                    {people.data
                                        ?.filter((p) => p.role !== 'customer')
                                        .map((p) => (
                                            <option key={p.id} value={p.id}>
                                                {p.name}
                                            </option>
                                        ))}
                                </select>
                            </Field>
                            <Field label='Category'>
                                <input name='category' required defaultValue={t.category} maxLength={60} />
                            </Field>
                            <Field label='Tags (comma-separated)'>
                                <input name='tags' defaultValue={t.tags.join(', ')} />
                            </Field>
                            <ErrorLine error={update.error ?? people.error} />
                            <Button variant='outline' disabled={update.isPending}>
                                Save changes
                            </Button>
                            {update.isSuccess && <small role='status'>Saved</small>}
                        </form>
                    ) : (
                        <p>
                            {t.category} · {priorities[t.priority]}
                        </p>
                    )}
                </aside>
            </div>
        </>
    )
}
