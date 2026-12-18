import { useQuery } from '@tanstack/react-query'
import { Trash2, Webhook } from 'lucide-react'
import { base, type Workspace } from '@/entities/desk'
import { api, useAction } from '@/shared/api'
import { Button, IconButton } from '@/shared/ui/button'
import {
    ErrorLine,
    Field,
    FormPanel,
    Heading,
    inlineForm,
    listRow,
    PortalLink,
    RowText,
    Success
} from '@/shared/ui/common'
import { CopyValue } from '@/shared/ui/copy-value'
import { formText, submitForm } from '@/shared/utils'

export function Settings({ space }: { space: Workspace }) {
    const path = base(space)
    const hooksKey = ['hooks', space.id]
    const hooksPath = `${path}/webhooks`
    const hooks = useQuery({
        queryKey: hooksKey,
        queryFn: () => api<{ id: string; url: string; latestState: string | null }[]>(hooksPath)
    })
    const update = useAction([['workspaces']], (settings: { name?: string; portalOpen?: boolean }) =>
        api(path, 'PATCH', settings)
    )
    const addHook = useAction([hooksKey], (url: string) => api<{ secret: string }>(hooksPath, 'POST', { url }))
    const remove = useAction([hooksKey], (id: string) => api(`${hooksPath}/${id}`, 'DELETE'))
    return (
        <>
            <Heading title='Workspace settings' />
            <FormPanel title='Workspace'>
                <form
                    className={inlineForm}
                    onSubmit={submitForm((form) => update.mutate({ name: formText(form, 'name') }))}
                >
                    <Field label='Name' name='name' defaultValue={space.name} required maxLength={80} />
                    <Button type='submit' disabled={update.isPending}>
                        Save changes
                    </Button>
                </form>
                <ErrorLine error={update.error} />
                {update.isSuccess && <Success>Changes saved</Success>}
                <label className='my-4.5 flex items-center gap-2'>
                    <input
                        type='checkbox'
                        className='size-4 accent-accent'
                        checked={space.portalOpen}
                        disabled={update.isPending}
                        onChange={(e) => update.mutate({ portalOpen: e.target.checked })}
                    />
                    Allow customers to join using the portal link
                </label>
                {space.portalOpen && <PortalLink id={space.id} />}
            </FormPanel>
            <FormPanel icon={Webhook} title='Webhooks'>
                <p className='mb-3.5 text-muted'>Receive signed ticket events at an HTTPS endpoint.</p>
                <form className={inlineForm} onSubmit={submitForm((form) => addHook.mutate(formText(form, 'url')))}>
                    <Field
                        label='Endpoint URL'
                        required
                        name='url'
                        type='url'
                        placeholder='https://example.com/events'
                    />
                    <Button type='submit' variant='outline' disabled={addHook.isPending}>
                        Connect
                    </Button>
                </form>
                <ErrorLine error={hooks.error ?? addHook.error ?? remove.error} />
                {addHook.data && <CopyValue value={addHook.data.secret} label='Signing secret · shown only once' />}
                {hooks.data?.map((hook) => (
                    <div className={listRow} key={hook.id}>
                        <RowText title={hook.url}>{hook.latestState || 'No events yet'}</RowText>
                        <IconButton
                            icon={Trash2}
                            label='Disconnect webhook'
                            disabled={remove.isPending}
                            onClick={() => remove.mutate(hook.id)}
                        />
                    </div>
                ))}
            </FormPanel>
        </>
    )
}
