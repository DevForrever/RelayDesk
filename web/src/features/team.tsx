import { useQuery } from '@tanstack/react-query'
import { Link2, Trash2, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { base, date, type Person, roles, type Workspace } from '@/entities/desk'
import { api, useAction } from '@/shared/api'
import { Button } from '@/shared/ui/button'
import { Empty, ErrorLine, Field, Heading, Loading } from '@/shared/ui/common'
import { CopyValue } from '@/shared/ui/copy-value'
import { submitForm } from '@/shared/utils'

export function Team({ space, customers = false }: { space: Workspace; customers?: boolean }) {
    const path = base(space)
    const canManage = space.role === 'owner' || space.role === 'admin'
    const members = useQuery({ queryKey: ['members', space.id], queryFn: () => api<Person[]>(`${path}/members`) })
    const invitations = useQuery({
        queryKey: ['invites', space.id],
        queryFn: () =>
            api<{ id: string; email: string; role: Person['role']; expiresAt: string }[]>(`${path}/invitations`),
        enabled: canManage && !customers
    })
    const invite = useAction([['invites', space.id]], (form: FormData) =>
        api<{ url: string }>(`${path}/invitations`, 'POST', Object.fromEntries(form))
    )
    const [removing, setRemoving] = useState('')
    const memberQueries = ['members', 'tickets', 'analytics', 'thread'].map((key) => [key, space.id])
    const removeMember = useAction(
        [...memberQueries, ['invites', space.id]],
        (id: string) => api(`${path}/members/${id}`, 'DELETE'),
        () => setRemoving('')
    )
    const change = useAction(memberQueries, ({ id, role }: { id: string; role: string }) =>
        api(`${path}/members/${id}`, 'PATCH', { role })
    )
    const revoke = useAction([['invites', space.id]], (id: string) => api(`${path}/invitations/${id}`, 'DELETE'))
    const people = members.data?.filter((person) =>
        customers ? person.role === 'customer' : person.role !== 'customer'
    )
    return (
        <>
            <Heading
                title={customers ? 'Customers' : 'Team'}
                description={
                    customers
                        ? 'People who have joined the customer portal.'
                        : 'Manage team members, roles and invitations.'
                }
            />
            <section className='panel form-panel'>
                <h3>{customers ? 'Workspace customers' : 'Team members'}</h3>
                <ErrorLine error={members.error ?? change.error ?? removeMember.error} />
                {members.isLoading ? (
                    <Loading />
                ) : people?.length ? (
                    people.map((person) => (
                        <div className='list-row' key={person.id}>
                            <span className='avatar'>{person.name.slice(0, 1)}</span>
                            <div className='min-w-0 flex-1'>
                                <strong>{person.name}</strong>
                                <small>{person.email}</small>
                            </div>
                            {space.role === 'owner' && person.role !== 'owner' ? (
                                <select
                                    aria-label={`Role ${person.name}`}
                                    value={person.role}
                                    disabled={change.isPending}
                                    onChange={(e) => change.mutate({ id: person.id, role: e.target.value })}
                                >
                                    {(['admin', 'agent', 'customer'] as const).map((r) => (
                                        <option key={r} value={r}>
                                            {roles[r]}
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <span className='pill'>{roles[person.role]}</span>
                            )}
                            {space.role === 'owner' &&
                                person.role !== 'owner' &&
                                (removing === person.id ? (
                                    <div className='confirm-remove flex flex-col gap-1 text-[12px]'>
                                        <button
                                            type='button'
                                            className='text-link'
                                            onClick={() => removeMember.mutate(person.id)}
                                        >
                                            Revoke access
                                        </button>
                                        <button type='button' onClick={() => setRemoving('')}>
                                            Cancel
                                        </button>
                                    </div>
                                ) : (
                                    <Button
                                        variant='ghost'
                                        size='icon'
                                        aria-label={`Remove ${person.name}`}
                                        onClick={() => setRemoving(person.id)}
                                    >
                                        <Trash2 />
                                    </Button>
                                ))}
                        </div>
                    ))
                ) : (
                    members.data && <Empty title='No customers yet' />
                )}
            </section>
            {canManage && !customers && (
                <section className='panel form-panel'>
                    <h3>
                        <UserPlus />
                        Invite a member
                    </h3>
                    <form className='inline-form flex flex-wrap items-end gap-3' onSubmit={submitForm(invite.mutate)}>
                        <Field label='Email address'>
                            <input required name='email' type='email' placeholder='you@company.com' />
                        </Field>
                        <Field label='Role'>
                            <select name='role' defaultValue='agent'>
                                <option value='agent'>{roles.agent}</option>
                                {space.role === 'owner' && <option value='admin'>{roles.admin}</option>}
                                <option value='customer'>{roles.customer}</option>
                            </select>
                        </Field>
                        <Button type='submit' disabled={invite.isPending}>
                            Send invitation
                        </Button>
                    </form>
                    <ErrorLine error={invite.error ?? invitations.error ?? revoke.error} />
                    {invite.data && <CopyValue value={invite.data.url} label='Invitation link · expires in 7 days' />}
                    {!!invitations.data?.length && (
                        <div className='pending-list'>
                            <h4>Pending invitations</h4>
                            {invitations.data.map((invitation) => (
                                <div className='list-row' key={invitation.id}>
                                    <div className='min-w-0 flex-1'>
                                        <strong>{invitation.email}</strong>
                                        <small>
                                            {roles[invitation.role]} · expires {date(invitation.expiresAt)}
                                        </small>
                                    </div>
                                    {(space.role === 'owner' || invitation.role !== 'admin') && (
                                        <Button
                                            aria-label={`Revoke invitation for ${invitation.email}`}
                                            variant='ghost'
                                            size='icon'
                                            disabled={revoke.isPending}
                                            onClick={() => revoke.mutate(invitation.id)}
                                        >
                                            <Trash2 />
                                        </Button>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            )}
            {customers && space.portalOpen && (
                <section className='panel form-panel'>
                    <h3>
                        <Link2 />
                        Customer portal
                    </h3>
                    <CopyValue label='Customer portal link' value={`${location.origin}/join?portal=${space.id}`} />
                </section>
            )}
        </>
    )
}
