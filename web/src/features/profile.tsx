import type { User } from '@/entities/desk'
import { api, useAction } from '@/shared/api'
import { Button } from '@/shared/ui/button'
import { ErrorLine, Field, FormPanel, formStack, Heading, Success } from '@/shared/ui/common'
import { formText, submitForm } from '@/shared/utils'

const profileForm = `${formStack} max-w-170 items-start [&_label]:w-full`

export function Profile({ user }: { user: User }) {
    const change = useAction([['session'], ['members'], ['thread'], ['analytics'], ['tickets']], (name: string) =>
        api('/auth/update-user', 'POST', { name })
    )
    const password = useAction([], (form: FormData) =>
        api('/auth/change-password', 'POST', { ...Object.fromEntries(form), revokeOtherSessions: true })
    )
    return (
        <>
            <Heading title='My profile' />
            <FormPanel title='Personal details'>
                <form className={profileForm} onSubmit={submitForm((form) => change.mutate(formText(form, 'name')))}>
                    <Field label='Name' name='name' defaultValue={user.name} required maxLength={80} />
                    <Field label='Email' readOnly value={user.email} />
                    <ErrorLine error={change.error} />
                    <Button type='submit' disabled={change.isPending}>
                        Save changes
                    </Button>
                    {change.isSuccess && <Success>Profile updated</Success>}
                </form>
            </FormPanel>
            <FormPanel title='Change password'>
                <form
                    className={profileForm}
                    onSubmit={(e) => {
                        e.preventDefault()
                        const form = e.currentTarget
                        password.mutate(new FormData(form), { onSuccess: () => form.reset() })
                    }}
                >
                    <Field
                        label='Current password'
                        name='currentPassword'
                        type='password'
                        required
                        autoComplete='current-password'
                    />
                    <Field
                        label='New password'
                        name='newPassword'
                        type='password'
                        minLength={10}
                        required
                        autoComplete='new-password'
                    />
                    <ErrorLine error={password.error} />
                    <Button type='submit' variant='outline' disabled={password.isPending}>
                        Update password
                    </Button>
                    {password.isSuccess && <Success>Password updated</Success>}
                </form>
            </FormPanel>
        </>
    )
}
