import { useQuery } from '@tanstack/react-query'
import { Link2, Trash2, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { base, canManage, date, type Person, roles, useMembers, type Workspace } from '@/entities/desk'
import { api, useAction } from '@/shared/api'
import { Button, IconButton } from '@/shared/ui/button'
import {
    Avatar,
    Empty,
    ErrorLine,
    Field,
    FormPanel,
    Heading,
    inlineForm,
    Loading,
    listRow,
    RowText
} from '@/shared/ui/common'
import { CopyValue } from '@/shared/ui/copy-value'
import { submitForm } from '@/shared/utils'

type Invitation = Pick<Person, 'id' | 'email' | 'role'> & { expiresAt: string }

export function Team({ space, customers = false }: { space: Workspace; customers?: boolean }) {
    const path = base(space)
    const owner = space.role === 'owner'
    const invitesKey = ['invites', space.id]
    const invitesPath = `${path}/invitations`
    const showInvites = canManage(space) && !customers
    const members = useMembers(space)
    const invitations = useQuery({
        queryKey: invitesKey,
        queryFn: () => api<Invitation[]>(invitesPath),
        enabled: showInvites
    })
    const invite = useAction([invitesKey], (form: FormData) =>
        api<{ url: string }>(invitesPath, 'POST', Object.fromEntries(form))
    )
    const [removing, setRemoving] = useState('')
    const memberQueries = ['members', 'tickets', 'analytics', 'thread'].map((key) => [key, space.id])
    const removeMember = useAction(
        [...memberQueries, invitesKey],
        (id: string) => api(`${path}/members/${id}`, 'DELETE'),
        () => setRemoving('')
    )
    const change = useAction(memberQueries, ({ id, role }: { id: string; role: string }) =>
        api(`${path}/members/${id}`, 'PATCH', { role })
    )
    const revoke = useAction([invitesKey], (id: string) => api(`${invitesPath}/${id}`, 'DELETE'))
    const people = members.data?.filter((person) => (person.role === 'customer') === customers)

    function memberControls({ id, name, role }: Person) {
        if (!owner || role === 'owner') {
            return <span className='rounded-md bg-soft px-2 py-1 text-[11px] font-bold'>{roles[role]}</span>
        }
        return (
            <>
                <select
                    className='w-auto max-w-37.5 text-xs mobile:max-w-28'
                    aria-label={`Role ${name}`}
                    value={role}
                    disabled={change.isPending}
                    onChange={(e) => change.mutate({ id, role: e.target.value })}
                >
                    <option value='admin'>{roles.admin}</option>
                    <option value='agent'>{roles.agent}</option>
                    <option value='customer'>{roles.customer}</option>
                </select>
                {removing === id ? (
                    <div className='flex flex-col gap-1 text-xs'>
                        <button
                            type='button'
                            className='font-bold text-danger hover:underline'
                            disabled={removeMember.isPending}
                            onClick={() => removeMember.mutate(id)}
                        >
                            Revoke access
                        </button>
                        <button type='button' onClick={() => setRemoving('')}>
                            Cancel
                        </button>
                    </div>
                ) : (
                    <IconButton icon={Trash2} label={`Remove ${name}`} onClick={() => setRemoving(id)} />
                )}
            </>
        )
    }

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
            <FormPanel title={customers ? 'Workspace customers' : 'Team members'}>
                <ErrorLine error={members.error ?? change.error ?? removeMember.error} />
                {members.isLoading && <Loading />}
                {people?.map((person) => (
                    <div className={listRow} key={person.id}>
                        <Avatar name={person.name} />
                        <RowText title={person.name}>{person.email}</RowText>
                        {memberControls(person)}
                    </div>
                ))}
                {people?.length === 0 && <Empty title='No customers yet' />}
            </FormPanel>
            {showInvites && (
                <FormPanel icon={UserPlus} title='Invite a member'>
                    <form className={inlineForm} onSubmit={submitForm(invite.mutate)}>
                        <Field label='Email address' required name='email' type='email' placeholder='you@company.com' />
                        <Field label='Role'>
                            <select name='role' defaultValue='agent'>
                                <option value='agent'>{roles.agent}</option>
                                {owner && <option value='admin'>{roles.admin}</option>}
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
                        <div className='mt-3.5'>
                            <h4>Pending invitations</h4>
                            {invitations.data.map((invitation) => (
                                <div className={listRow} key={invitation.id}>
                                    <RowText title={invitation.email}>
                                        {roles[invitation.role]} · expires {date(invitation.expiresAt)}
                                    </RowText>
                                    {(owner || invitation.role !== 'admin') && (
                                        <IconButton
                                            icon={Trash2}
                                            label={`Revoke invitation for ${invitation.email}`}
                                            disabled={revoke.isPending}
                                            onClick={() => revoke.mutate(invitation.id)}
                                        />
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </FormPanel>
            )}
            {customers && space.portalOpen && (
                <FormPanel icon={Link2} title='Customer portal'>
                    <CopyValue label='Customer portal link' value={`${location.origin}/join?portal=${space.id}`} />
                </FormPanel>
            )}
        </>
    )
}
