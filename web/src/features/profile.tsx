'use client'
import { api, useAction } from '@/shared/api'
import type { Session } from '@/entities/desk'
import { ErrorLine, Field, Heading } from '@/shared/ui/common'
import { formText } from '@/shared/utils'
import { Button } from '@/shared/ui/button'
export function Profile({ session }: { session: Session }) {
    const change = useAction([['session'], ['members'], ['thread'], ['analytics'], ['tickets']], (name: string) =>
        api.post('/auth/update-user', { name })
    )
    const password = useAction([], (f: FormData) =>
        api.post('/auth/change-password', { ...Object.fromEntries(f), revokeOtherSessions: true })
    )
    return (
        <>
            <Heading title='My profile' />
            <section className='panel form-panel'>
                <h3>Personal details</h3>
                <form
                    className='form-stack'
                    onSubmit={(e) => {
                        e.preventDefault()
                        change.mutate(formText(new FormData(e.currentTarget), 'name'))
                    }}
                >
                    <Field label='Name'>
                        <input name='name' defaultValue={session.user.name} required maxLength={80} />
                    </Field>
                    <Field label='Email'>
                        <input readOnly value={session.user.email} />
                    </Field>
                    <ErrorLine error={change.error} />
                    <Button disabled={change.isPending}>Save changes</Button>
                    {change.isSuccess && <small role='status'>Profile updated</small>}
                </form>
            </section>
            <section className='panel form-panel'>
                <h3>Change password</h3>
                <form
                    className='form-stack'
                    onSubmit={(e) => {
                        e.preventDefault()
                        const form = e.currentTarget
                        password.mutate(new FormData(form), { onSuccess: () => form.reset() })
                    }}
                >
                    <Field label='Current password'>
                        <input name='currentPassword' type='password' required autoComplete='current-password' />
                    </Field>
                    <Field label='New password'>
                        <input name='newPassword' type='password' minLength={10} required autoComplete='new-password' />
                    </Field>
                    <ErrorLine error={password.error} />
                    <Button variant='outline' disabled={password.isPending}>
                        Update password
                    </Button>
                    {password.isSuccess && <small role='status'>Password updated</small>}
                </form>
            </section>
        </>
    )
}
