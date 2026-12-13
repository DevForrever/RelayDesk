import { useQuery } from '@tanstack/react-query'
import { Trash2, Webhook } from 'lucide-react'
import { base, type Workspace } from '@/entities/desk'
import { api, useAction } from '@/shared/api'
import { Button } from '@/shared/ui/button'
import { ErrorLine, Field, Heading, PortalLink } from '@/shared/ui/common'
import { CopyValue } from '@/shared/ui/copy-value'
import { formText, submitForm } from '@/shared/utils'

export function Settings({ space }: { space: Workspace }) {
    const path = base(space)
    const hooks = useQuery({
        queryKey: ['hooks', space.id],
        queryFn: () => api<{ id: string; url: string; latestState: string | null }[]>(`${path}/webhooks`)
    })
    const rename = useAction([['workspaces']], (settings: { name?: string; portalOpen?: boolean }) =>
        api(path, 'PATCH', settings)
    )
    const addHook = useAction([['hooks', space.id]], (url: string) =>
        api<{ secret: string }>(`${path}/webhooks`, 'POST', { url })
    )
    const remove = useAction([['hooks', space.id]], (id: string) => api(`${path}/webhooks/${id}`, 'DELETE'))
    return (
        <>
            <Heading title='Workspace settings' />
            <section className='panel form-panel'>
                <h3>Workspace</h3>
                <form
                    className='inline-form flex flex-wrap items-end gap-3'
                    onSubmit={submitForm((form) => rename.mutate({ name: formText(form, 'name') }))}
                >
                    <Field label='Name'>
                        <input name='name' defaultValue={space.name} required maxLength={80} />
                    </Field>
                    <Button type='submit' disabled={rename.isPending}>
                        Save changes
                    </Button>
                </form>
                <ErrorLine error={rename.error} />
                {rename.isSuccess && <small role='status'>Changes saved</small>}
                <label className='portal-switch mt-4.5 flex items-center gap-2'>
                    <input
                        type='checkbox'
                        checked={space.portalOpen}
                        disabled={rename.isPending}
                        onChange={(e) => rename.mutate({ portalOpen: e.target.checked })}
                    />
                    Allow customers to join using the portal link
                </label>
                {space.portalOpen && <PortalLink id={space.id} />}
            </section>
            <section className='panel form-panel'>
                <h3>
                    <Webhook />
                    Webhooks
                </h3>
                <p>Receive signed ticket events at an HTTPS endpoint.</p>
                <form
                    className='inline-form flex flex-wrap items-end gap-3'
                    onSubmit={submitForm((form) => addHook.mutate(formText(form, 'url')))}
                >
                    <Field label='Endpoint URL'>
                        <input required name='url' type='url' placeholder='https://example.com/events' />
                    </Field>
                    <Button type='submit' variant='outline' disabled={addHook.isPending}>
                        Connect
                    </Button>
                </form>
                <ErrorLine error={hooks.error ?? addHook.error ?? remove.error} />
                {addHook.data && <CopyValue value={addHook.data.secret} label='Signing secret · shown only once' />}
                {hooks.data?.map((h) => (
                    <div className='list-row' key={h.id}>
                        <div className='min-w-0 flex-1'>
                            <strong>{h.url}</strong>
                            <small>{h.latestState || 'No events yet'}</small>
                        </div>
                        <Button
                            aria-label='Disconnect webhook'
                            variant='ghost'
                            size='icon'
                            disabled={remove.isPending}
                            onClick={() => remove.mutate(h.id)}
                        >
                            <Trash2 />
                        </Button>
                    </div>
                ))}
            </section>
        </>
    )
}
