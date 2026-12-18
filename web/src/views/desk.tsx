'use client'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, Plus } from 'lucide-react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { sessionQuery, type Workspace } from '@/entities/desk'
import { clearJoin, type JoinIntent, readJoin } from '@/entities/join'
import { api, useAction } from '@/shared/api'
import { Button } from '@/shared/ui/button'
import { Brand, ErrorLine, Field, formStack, glyph, Heading, Loading, Theme, textLink } from '@/shared/ui/common'
import { formText, submitForm } from '@/shared/utils'
import { WorkspaceDesk } from './workspace'

const onboarding =
    'mx-auto my-[9vh] max-w-122.5 rounded-2xl border border-line bg-paper p-[clamp(24px,4vw,48px)] mobile:mx-3.75 mobile:my-[6vh] [&_h1]:text-[30px]'

function CreateSpace({ cancel }: { cancel?: () => void }) {
    const router = useRouter()
    const create = useAction(
        [['workspaces']],
        (name: string) => api<{ id: string }>('/workspaces', 'POST', { name }),
        (space) => {
            router.replace(`/desk?w=${space.id}`)
            cancel?.()
        }
    )
    return (
        <section className={onboarding}>
            <div className={glyph}>
                <Building2 />
            </div>
            <Heading title='New workspace' description='Bring your support team and tickets together.' />
            <form className={formStack} onSubmit={submitForm((form) => create.mutate(formText(form, 'name')))}>
                <Field label='Company name' required name='name' maxLength={80} placeholder='Workspace name' />
                <ErrorLine error={create.error} />
                <Button type='submit' disabled={create.isPending}>
                    <Plus />
                    Create workspace
                </Button>
                {cancel && (
                    <Button variant='ghost' onClick={cancel}>
                        Cancel
                    </Button>
                )}
            </form>
        </section>
    )
}

export function Desk() {
    const router = useRouter()
    const params = useSearchParams()
    const client = useQueryClient()
    const [creating, setCreating] = useState(false)
    const [pendingJoin, setPendingJoin] = useState<JoinIntent | null>()
    const session = useQuery(sessionQuery)
    const user = session.data?.user
    useEffect(() => setPendingJoin(readJoin()), [])
    useEffect(() => {
        if (session.isSuccess && !user) router.replace('/')
    }, [session.isSuccess, user, router])

    function dismissJoin() {
        clearJoin()
        setPendingJoin(null)
    }

    const spaces = useQuery({
        queryKey: ['workspaces', user?.id],
        queryFn: () => api<Workspace[]>('/workspaces'),
        enabled: !!user
    })
    const join = useAction(
        [['workspaces']],
        (intent: JoinIntent) => {
            if ('invite' in intent) return api<{ id: string }>('/workspaces/accept', 'POST', { token: intent.invite })
            return api<{ id: string }>(`/workspaces/${intent.portal}/join`, 'POST', {})
        },
        (workspace) => {
            dismissJoin()
            router.replace(`/desk?w=${workspace.id}`)
        }
    )
    const logout = useMutation({
        mutationFn: () => api('/auth/sign-out', 'POST'),
        onSuccess: () => {
            client.clear()
            location.replace('/')
        }
    })

    if (session.error || spaces.error) {
        return (
            <main className={onboarding}>
                <Brand />
                <ErrorLine error={session.error ?? spaces.error} />
                <Button onClick={() => void client.invalidateQueries()}>Try again</Button>
            </main>
        )
    }
    if (pendingJoin === undefined || !user || !spaces.data) return <Loading />
    if (pendingJoin) {
        return (
            <main className={onboarding}>
                <Brand />
                <Heading
                    title={'invite' in pendingJoin ? 'Accept invitation' : 'Join the customer portal'}
                    description={`Signed in as ${user.email}`}
                />
                <div className={formStack}>
                    <ErrorLine error={join.error ?? logout.error} />
                    <Button disabled={join.isPending} onClick={() => join.mutate(pendingJoin)}>
                        Continue
                    </Button>
                    <Button variant='outline' onClick={() => logout.mutate()}>
                        Switch account
                    </Button>
                    <button type='button' className={textLink} onClick={dismissJoin}>
                        Cancel
                    </button>
                </div>
            </main>
        )
    }

    const workspaceId = params.get('w')
    const space = spaces.data.find((workspace) => workspace.id === workspaceId) ?? spaces.data[0]
    if (!space || creating) {
        return (
            <main>
                <header className='flex items-center justify-between px-[4vw] py-6.25'>
                    <Brand />
                    <div className='flex items-center gap-2.5'>
                        <Theme />
                        <Button variant='ghost' onClick={() => logout.mutate()}>
                            Sign out
                        </Button>
                    </div>
                </header>
                <CreateSpace cancel={space ? () => setCreating(false) : undefined} />
                <ErrorLine error={logout.error} />
            </main>
        )
    }

    return (
        <WorkspaceDesk
            key={user.id}
            user={user}
            space={space}
            spaces={spaces.data}
            logout={logout}
            onCreate={() => setCreating(true)}
        />
    )
}
