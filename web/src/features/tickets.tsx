import { useQuery } from '@tanstack/react-query'
import { ArrowRight, ChevronLeft, ChevronRight, Filter, Plus, Search } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { type ChangeEvent, useState } from 'react'
import { base, date, deskHref, priorities, statuses, type Ticket, useMembers, type Workspace } from '@/entities/desk'
import { Assignees, BackToTickets, Options, TicketStatus } from '@/entities/ticket'
import { api, useAction } from '@/shared/api'
import { Button, buttonClass, IconButton } from '@/shared/ui/button'
import { Empty, ErrorLine, Field, formPanel, formStack, Heading, Loading, panel, textLink } from '@/shared/ui/common'
import { formText, submitForm } from '@/shared/utils'

const toolbar = 'flex flex-wrap items-center gap-2.5 border-b border-line px-5 py-4 mobile:gap-1.5 mobile:px-3'

export function Inbox({ space }: { space: Workspace }) {
    const search = useSearchParams()
    const router = useRouter()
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
        router.replace(`?${params}`, { scroll: false })
    }

    function selectFilter(key: string, fallback = '') {
        return {
            value: filters[key] || fallback,
            onChange: (e: ChangeEvent<HTMLSelectElement>) => setFilter(key, e.target.value)
        }
    }

    const searchFilter = (key: string) => submitForm((form) => setFilter(key, formText(form, key).trim()))
    const query = useQuery({
        queryKey: ['tickets', space.id, space.role, filters],
        queryFn: () => api<{ items: Ticket[]; total: number }>(`${base(space)}/tickets?${new URLSearchParams(filters)}`)
    })
    const people = useMembers(space, expanded)
    const page = Number(filters.page || 1)
    const hasFilters = Object.keys(filters).some((key) => key !== 'sort')
    return (
        <>
            <Heading
                title={space.role === 'customer' ? 'My tickets' : 'Tickets'}
                description='Track conversations and ticket status.'
            >
                <Link className={buttonClass()} href={deskHref(space, 'new')}>
                    <Plus />
                    Create ticket
                </Link>
            </Heading>
            <section className={panel}>
                <div className='flex gap-5 overflow-auto border-b border-line px-5 mobile:gap-3.25 mobile:px-3'>
                    {Object.entries({ '': 'All', ...statuses }).map(([status, label]) => (
                        <button
                            type='button'
                            aria-pressed={(filters.status || '') === status}
                            className='border-b-2 border-transparent px-0.5 pt-4 pb-3.25 text-ui font-[680] whitespace-nowrap text-muted aria-pressed:border-accent aria-pressed:text-accent'
                            key={status}
                            onClick={() => setFilter('status', status)}
                        >
                            {label}
                        </button>
                    ))}
                </div>
                <div className={toolbar}>
                    <form
                        className='flex min-w-42.5 flex-1 items-center gap-2 text-muted mobile:basis-full'
                        key={filters.q}
                        onSubmit={searchFilter('q')}
                    >
                        <Search size={17} />
                        <input
                            name='q'
                            maxLength={180}
                            className='border-0 bg-transparent px-0.75 py-2 text-ui'
                            aria-label='Search tickets'
                            placeholder='Search by subject or ticket number'
                            defaultValue={filters.q}
                        />
                    </form>
                    <Button variant='outline' aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                        <Filter />
                        Filters
                    </Button>
                    <select aria-label='Sort tickets' className='w-auto text-ui' {...selectFilter('sort', 'recent')}>
                        <option value='recent'>Recently updated</option>
                        <option value='oldest'>Oldest first</option>
                        <option value='priority'>Highest priority</option>
                    </select>
                </div>
                {expanded && (
                    <div className={`${toolbar} text-xs/normal [&_select]:w-auto`}>
                        <select aria-label='Priority' {...selectFilter('priority')}>
                            <option value=''>All priorities</option>
                            <Options values={priorities} />
                        </select>
                        {Object.entries({ category: 'Category', tag: 'Tag' }).map(([key, label]) => (
                            <form key={key + (filters[key] || '')} onSubmit={searchFilter(key)}>
                                <input
                                    name={key}
                                    placeholder={`${label} + Enter`}
                                    aria-label={label}
                                    defaultValue={filters[key]}
                                />
                            </form>
                        ))}
                        {space.role !== 'customer' && (
                            <select aria-label='Assignee' {...selectFilter('assignee')}>
                                <option value=''>All assignees</option>
                                <Assignees people={people.data} />
                            </select>
                        )}
                        <button type='button' className={textLink} onClick={() => router.replace(deskHref(space))}>
                            Clear filters
                        </button>
                    </div>
                )}
                <ErrorLine error={query.error ?? people.error} />
                {query.isLoading && <Loading />}
                {query.data?.items.map((ticket) => (
                    <Link
                        key={ticket.id}
                        href={deskHref(space, 'tickets', ticket.id)}
                        className='flex items-center gap-3 border-b border-line px-5 py-3.75 hover:bg-soft mobile:gap-2 mobile:p-3'
                    >
                        <span className='text-xs/normal text-muted tabular-nums'>#{ticket.number}</span>
                        <div className='min-w-0 flex-1 wrap-anywhere'>
                            <strong>{ticket.subject}</strong>
                            <small className='block mobile:text-[10px]'>
                                {ticket.requester} · {ticket.category} · {date(ticket.updatedAt)}
                            </small>
                        </div>
                        <span
                            className={`text-[11px] font-bold tablet:hidden ${ticket.priority === 'urgent' ? 'text-warning' : ''}`}
                        >
                            {priorities[ticket.priority]}
                        </span>
                        <TicketStatus value={ticket.status} />
                        <ChevronRight className='mobile:hidden' size={16} />
                    </Link>
                ))}
                {query.data?.items.length === 0 && (
                    <Empty title={hasFilters ? 'No matching tickets' : 'No tickets yet'}>
                        {hasFilters
                            ? 'Try a different search or adjust your filters.'
                            : 'Create a ticket or share your customer portal link.'}
                    </Empty>
                )}
                {query.data && (
                    <div className='flex items-center justify-between px-4.5 py-2.5 text-xs/normal text-muted'>
                        <span>Total tickets · {query.data.total}</span>
                        <div className='flex items-center gap-1.5'>
                            <IconButton
                                icon={ChevronLeft}
                                label='Previous page'
                                disabled={page <= 1}
                                onClick={() => setFilter('page', String(page - 1))}
                            />
                            {page}
                            <IconButton
                                icon={ChevronRight}
                                label='Next page'
                                disabled={page * 30 >= query.data.total}
                                onClick={() => setFilter('page', String(page + 1))}
                            />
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
            <BackToTickets space={space} />
            <Heading title='New ticket' />
            <form className={`${formPanel} ${formStack}`} onSubmit={submitForm(create.mutate)}>
                <Field
                    label='Subject'
                    name='subject'
                    required
                    maxLength={180}
                    placeholder='What do you need help with?'
                />
                <Field label='Category' name='category' required defaultValue='General' maxLength={60} />
                <Field label='Message'>
                    <textarea name='body' rows={7} required maxLength={12000} placeholder='How can we help?' />
                </Field>
                <ErrorLine error={create.error} />
                <Button className='self-start' type='submit' disabled={create.isPending}>
                    Create ticket <ArrowRight />
                </Button>
            </form>
        </>
    )
}
