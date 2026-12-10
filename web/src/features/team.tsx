'use client'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link2, Trash2, UserPlus } from 'lucide-react'
import { api, read, useAction } from '@/shared/api'
import { base, date, roles, type Person, type Workspace } from '@/entities/desk'
import { Empty, ErrorLine, Field, Heading, Loading } from '@/shared/ui/common'
import { CopyValue } from '@/shared/ui/copy-value'
import { Button } from '@/shared/ui/button'
export function Team({ space, customers = false }: { space: Workspace; customers?: boolean }) {
    const path = base(space),
        canManage = space.role === 'owner' || space.role === 'admin'
    const q = useQuery({ queryKey: ['members', space.id], queryFn: () => read<Person[]>(path + '/members') })
    const invitations = useQuery({
        queryKey: ['invites', space.id],
        queryFn: () =>
            read<{ id: string; email: string; role: Person['role']; expiresAt: string }[]>(path + '/invitations'),
        enabled: canManage && !customers
    })
    const invite = useAction(
        [['invites', space.id]],
        async (f: FormData) => (await api.post<{ url: string }>(path + '/invitations', Object.fromEntries(f))).data
    )
    const [removing, setRemoving] = useState('')
    const removeMember = useAction(
        [
            ['members', space.id],
            ['invites', space.id],
            ['tickets', space.id],
            ['analytics', space.id],
            ['thread', space.id]
        ],
        (id: string) => api.delete(path + '/members/' + id),
        () => setRemoving('')
    )
    const change = useAction(
        [
            ['members', space.id],
            ['tickets', space.id],
            ['analytics', space.id],
            ['thread', space.id]
        ],
        ({ id, role }: { id: string; role: string }) => api.patch(path + '/members/' + id, { role })
    )
    const revoke = useAction([['invites', space.id]], (id: string) => api.delete(path + '/invitations/' + id))
    const people = q.data?.filter((p) => (customers ? p.role === 'customer' : p.role !== 'customer'))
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
                <ErrorLine error={q.error ?? change.error ?? removeMember.error} />
                {q.isLoading ? (
                    <Loading />
                ) : people?.length ? (
                    people.map((p) => (
                        <div className='list-row' key={p.id}>
                            <span className='avatar'>{p.name.slice(0, 1)}</span>
                            <div className='grow'>
                                <strong>{p.name}</strong>
                                <small>{p.email}</small>
                            </div>
                            {space.role === 'owner' && p.role !== 'owner' ? (
                                <select
                                    aria-label={'Role ' + p.name}
                                    value={p.role}
                                    disabled={change.isPending}
                                    onChange={(e) => change.mutate({ id: p.id, role: e.target.value })}
                                >
                                    {(['admin', 'agent', 'customer'] as const).map((r) => (
                                        <option key={r} value={r}>
                                            {roles[r]}
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <span className='pill'>{roles[p.role]}</span>
                            )}
                            {space.role === 'owner' &&
                                p.role !== 'owner' &&
                                (removing === p.id ? (
                                    <div className='confirm-remove'>
                                        <button className='text-link' onClick={() => removeMember.mutate(p.id)}>
                                            Revoke access
                                        </button>
                                        <button onClick={() => setRemoving('')}>Cancel</button>
                                    </div>
                                ) : (
                                    <Button
                                        variant='ghost'
                                        size='icon'
                                        aria-label={'Remove ' + p.name}
                                        onClick={() => setRemoving(p.id)}
                                    >
                                        <Trash2 />
                                    </Button>
                                ))}
                        </div>
                    ))
                ) : (
                    q.data && <Empty title='No customers yet' />
                )}
            </section>
            {canManage && !customers && (
                <section className='panel form-panel'>
                    <h3>
                        <UserPlus />
                        Invite a member
                    </h3>
                    <form
                        className='inline-form'
                        onSubmit={(e) => {
                            e.preventDefault()
                            invite.mutate(new FormData(e.currentTarget))
                        }}
                    >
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
                        <Button disabled={invite.isPending}>Send invitation</Button>
                    </form>
                    <ErrorLine error={invite.error ?? invitations.error ?? revoke.error} />
                    {invite.data && <CopyValue value={invite.data.url} label='Invitation link · expires in 7 days' />}
                    {!!invitations.data?.length && (
                        <div className='pending-list'>
                            <h4>Pending invitations</h4>
                            {invitations.data.map((i) => (
                                <div className='list-row' key={i.id}>
                                    <div className='grow'>
                                        <strong>{i.email}</strong>
                                        <small>
                                            {roles[i.role]} · expires {date(i.expiresAt)}
                                        </small>
                                    </div>
                                    {(space.role === 'owner' || i.role !== 'admin') && (
                                        <Button
                                            aria-label={'Revoke invitation for ' + i.email}
                                            variant='ghost'
                                            size='icon'
                                            disabled={revoke.isPending}
                                            onClick={() => revoke.mutate(i.id)}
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
                    <CopyValue label='Customer portal link' value={location.origin + '/join?portal=' + space.id} />
                </section>
            )}
        </>
    )
}
