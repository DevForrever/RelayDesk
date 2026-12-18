import { type UseQueryResult, useQuery } from '@tanstack/react-query'
import { History, Lock, MessageSquare, Send } from 'lucide-react'
import { type ChangeEvent, useState } from 'react'
import { base, date, type Person, priorities, statuses, type Thread, useMembers, type Workspace } from '@/entities/desk'
import { Assignees, BackToTickets, Options, TicketStatus } from '@/entities/ticket'
import { api, useAction } from '@/shared/api'
import { Button } from '@/shared/ui/button'
import {
    Avatar,
    ErrorLine,
    Field,
    formPanel,
    formStack,
    Heading,
    Loading,
    panel,
    Success,
    tabButton,
    tabs
} from '@/shared/ui/common'

const entryPadding = 'px-5.5 py-4.5 mobile:p-3.75'
const entryStyles = {
    reply: '',
    note: 'bg-[#f7b83a]/10',
    change: 'text-xs/normal text-muted'
}

function ticketQueries(space: Workspace, id: string) {
    return [
        ['thread', space.id, id],
        ['tickets', space.id],
        ['analytics', space.id]
    ]
}

function ReplyForm({ space, id }: { space: Workspace; id: string }) {
    const [kind, setKind] = useState<'reply' | 'note'>('reply')
    const [body, setBody] = useState('')
    const isNote = kind === 'note'
    const reply = useAction(
        ticketQueries(space, id),
        (message: { kind: typeof kind; body: string }) => api(`${base(space)}/tickets/${id}/messages`, 'POST', message),
        (_, sent) => setBody((draft) => (draft === sent.body ? '' : draft))
    )

    return (
        <form
            className={`${formStack} ${entryPadding}`}
            onSubmit={(event) => {
                event.preventDefault()
                reply.mutate({ kind, body })
            }}
        >
            {space.role !== 'customer' && (
                <div className={`${tabs} w-fit`}>
                    {(['reply', 'note'] as const).map((option) => (
                        <button
                            type='button'
                            key={option}
                            className={`${tabButton} px-2.5 py-1.5 whitespace-nowrap`}
                            aria-pressed={kind === option}
                            onClick={() => setKind(option)}
                        >
                            {option === 'reply' ? 'Reply' : 'Internal note'}
                        </button>
                    ))}
                </div>
            )}
            <textarea
                aria-label='Message body'
                rows={4}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                required
                maxLength={12000}
                placeholder={isNote ? 'Only visible to your team…' : 'Write a reply…'}
            />
            <ErrorLine error={reply.error} />
            <Button className='self-start' type='submit' disabled={reply.isPending || !body.trim()}>
                {isNote ? <Lock /> : <Send />} {isNote ? 'Add note' : 'Send'}
            </Button>
        </form>
    )
}

function TicketProperties({
    space,
    ticket,
    people
}: {
    space: Workspace
    ticket: Thread
    people: UseQueryResult<Person[]>
}) {
    const saved = {
        status: ticket.status,
        priority: ticket.priority,
        assigneeId: ticket.assigneeId ?? '',
        category: ticket.category,
        tags: ticket.tags.join(', ')
    }
    const [draft, setDraft] = useState<Partial<Record<keyof typeof saved, string>>>({})
    const dirty = Object.values(draft).some((value) => value !== undefined)
    const update = useAction(
        ticketQueries(space, ticket.id),
        () =>
            api(`${base(space)}/tickets/${ticket.id}`, 'PATCH', {
                ...draft,
                assigneeId: draft.assigneeId === '' ? null : draft.assigneeId,
                tags: draft.tags
                    ?.split(',')
                    .map((value) => value.trim())
                    .filter(Boolean)
            }),
        () => setDraft({})
    )

    function field(name: keyof typeof saved) {
        return {
            name,
            value: draft[name] ?? saved[name],
            onChange(event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
                const value = event.target.value
                setDraft({ ...draft, [name]: value === saved[name] ? undefined : value })
            }
        }
    }

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault()
                update.mutate()
            }}
        >
            <fieldset className={formStack} disabled={update.isPending}>
                <Field label='Status'>
                    <select {...field('status')}>
                        <Options values={statuses} />
                    </select>
                </Field>
                <Field label='Priority'>
                    <select {...field('priority')}>
                        <Options values={priorities} />
                    </select>
                </Field>
                <Field label='Assignee'>
                    <select {...field('assigneeId')} disabled={!people.data}>
                        {!people.data && ticket.assigneeId && (
                            <option value={ticket.assigneeId}>{people.error ? 'Unavailable' : 'Loading…'}</option>
                        )}
                        <option value=''>Unassigned</option>
                        <Assignees people={people.data} />
                    </select>
                </Field>
                <Field label='Category' {...field('category')} required maxLength={60} />
                <Field label='Tags (comma-separated)' {...field('tags')} />
                <ErrorLine error={update.error ?? people.error} />
                <Button className='self-start' type='submit' variant='outline' disabled={!dirty}>
                    Save changes
                </Button>
                {update.isSuccess && !dirty && <Success>Saved</Success>}
            </fieldset>
        </form>
    )
}

export function TicketDetail({ space, id }: { space: Workspace; id: string }) {
    const query = useQuery({
        queryKey: ['thread', space.id, id, space.role],
        queryFn: () => api<Thread>(`${base(space)}/tickets/${id}`)
    })
    const people = useMembers(space)
    const ticket = query.data
    if (query.error) return <ErrorLine error={query.error} />
    if (!ticket) return <Loading />

    return (
        <>
            <BackToTickets space={space} />
            <div className='mb-2.5 flex items-center gap-3 text-muted'>
                #{ticket.number} <TicketStatus value={ticket.status} />
            </div>
            <Heading title={ticket.subject} />
            <div className='grid grid-cols-[minmax(0,1fr)_minmax(210px,30%)] items-start gap-4.5 mobile:grid-cols-1'>
                <section className={panel}>
                    <h2 className='flex items-center gap-2.25 border-b border-line px-5.5 py-4.5 font-bold tracking-normal'>
                        <MessageSquare className='w-4.5 text-accent' /> Conversation
                    </h2>
                    {ticket.entries.map((entry) => (
                        <article
                            key={entry.id}
                            className={`${entryPadding} border-b border-line ${entryStyles[entry.kind]}`}
                        >
                            <div className='flex items-center gap-2.25 text-ui'>
                                {entry.kind === 'change' ? <History size={16} /> : <Avatar name={entry.author} />}
                                <strong className='wrap-anywhere'>{entry.author}</strong>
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
                    <ReplyForm space={space} id={id} />
                </section>
                <aside className={formPanel}>
                    <h3 className='mb-4.5'>Properties</h3>
                    {space.role === 'customer' ? (
                        <p className='text-muted'>
                            {ticket.category} · {priorities[ticket.priority]}
                        </p>
                    ) : (
                        <TicketProperties space={space} ticket={ticket} people={people} />
                    )}
                </aside>
            </div>
        </>
    )
}
