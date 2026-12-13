'use client'
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
    Activity,
    Bell,
    Building2,
    ChartNoAxesCombined,
    ChevronDown,
    ChevronRight,
    Contact,
    Inbox as InboxIcon,
    LogOut,
    Menu,
    Plus,
    Settings2,
    UserRound,
    Users,
    X
} from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import { base, deskHref, type Notice, roles, type Session, type Workspace } from '@/entities/desk'
import { clearJoin, type JoinIntent, readJoin } from '@/entities/join'
import { Analytics } from '@/features/analytics'
import { Notifications } from '@/features/notifications'
import { Profile } from '@/features/profile'
import { Settings } from '@/features/settings'
import { Team } from '@/features/team'
import { Inbox, NewTicket, TicketDetail } from '@/features/tickets'
import { api, apiOrigin, useAction } from '@/shared/api'
import { Button } from '@/shared/ui/button'
import { Brand, ErrorLine, Field, Heading, Loading, PortalLink, Theme } from '@/shared/ui/common'
import { formText, submitForm } from '@/shared/utils'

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
        <section className='onboarding'>
            <div className='auth-glyph'>
                <Building2 />
            </div>
            <Heading title='New workspace' description='Bring your support team and tickets together.' />
            <form className='form-stack' onSubmit={submitForm((form) => create.mutate(formText(form, 'name')))}>
                <Field label='Company name'>
                    <input required name='name' maxLength={80} placeholder='Workspace name' />
                </Field>
                <ErrorLine error={create.error} />
                <Button type='submit' disabled={create.isPending}>
                    <Plus />
                    Create workspace
                </Button>
                {cancel && (
                    <Button variant='ghost' type='button' onClick={cancel}>
                        Cancel
                    </Button>
                )}
            </form>
        </section>
    )
}

const sections = [
    { id: 'tickets', title: 'Tickets', icon: InboxIcon },
    { id: 'notifications', title: 'Notifications', icon: Bell },
    { id: 'analytics', title: 'Analytics', icon: ChartNoAxesCombined },
    { id: 'team', title: 'Team', icon: Users },
    { id: 'customers', title: 'Customers', icon: Contact },
    { id: 'settings', title: 'Settings', icon: Settings2 }
]

function useLiveUpdates(userId?: string) {
    const client = useQueryClient()
    const [live, setLive] = useState(false)
    useEffect(() => {
        if (!userId) return
        const socket = io(apiOrigin, { transports: ['websocket'], withCredentials: true })
        const refresh = () => {
            void client.invalidateQueries()
        }
        socket.on('connect', () => {
            setLive(true)
            refresh()
        })
        socket.on('disconnect', () => setLive(false))
        socket.on('refresh', (resource?: string) => {
            if (resource !== 'tickets') {
                refresh()
                return
            }
            void client.invalidateQueries({
                predicate: ({ queryKey }) =>
                    ['tickets', 'thread', 'analytics', 'notices', 'hooks'].includes(String(queryKey[0]))
            })
        })
        const poll = setInterval(() => {
            if (!socket.connected) refresh()
        }, 20000)
        return () => {
            clearInterval(poll)
            socket.disconnect()
        }
    }, [userId, client])
    return live
}

export function Desk() {
    const router = useRouter()
    const params = useSearchParams()
    const client = useQueryClient()
    const [mobile, setMobile] = useState(false)
    const [creating, setCreating] = useState(false)
    const [pendingJoin, setPendingJoin] = useState<JoinIntent | null>()
    useEffect(() => setPendingJoin(readJoin()), [])
    const session = useQuery({ queryKey: ['session'], queryFn: () => api<Session | null>('/auth/get-session') })
    const user = session.data?.user
    const live = useLiveUpdates(user?.id)
    useEffect(() => {
        if (session.isSuccess && !user) router.replace('/')
    }, [session.isSuccess, user, router])
    const spaces = useQuery({
        queryKey: ['workspaces', user?.id],
        queryFn: () => api<Workspace[]>('/workspaces'),
        enabled: !!user
    })
    const space = spaces.data?.find((w) => w.id === params.get('w')) ?? spaces.data?.[0]
    const view = params.get('v') || 'tickets'
    const id = params.get('ticket')
    const notices = useQuery({
        queryKey: ['notices', space?.id, space?.role],
        queryFn: space ? () => api<Notice[]>(`${base(space)}/notifications`) : skipToken
    })
    const join = useAction(
        [['workspaces']],
        (intent: JoinIntent) => {
            if ('invite' in intent) return api<{ id: string }>('/workspaces/accept', 'POST', { token: intent.invite })
            return api<{ id: string }>(`/workspaces/${intent.portal}/join`, 'POST', {})
        },
        (s) => {
            clearJoin()
            setPendingJoin(null)
            router.replace(`/desk?w=${s.id}`)
        }
    )
    const logout = useMutation({
        mutationFn: () => api('/auth/sign-out', 'POST'),
        onSuccess: () => {
            client.clear()
            location.replace('/')
        }
    })
    if (session.error || spaces.error)
        return (
            <main className='onboarding'>
                <Brand />
                <ErrorLine error={session.error ?? spaces.error} />
                <Button
                    onClick={() => {
                        void client.invalidateQueries()
                    }}
                >
                    Try again
                </Button>
            </main>
        )
    if (pendingJoin === undefined || !user || !spaces.data) return <Loading />
    if (pendingJoin)
        return (
            <main className='onboarding'>
                <Brand />
                <Heading
                    title={'invite' in pendingJoin ? 'Accept invitation' : 'Join the customer portal'}
                    description={`Signed in as ${user.email}`}
                />
                <div className='form-stack'>
                    <ErrorLine error={join.error ?? logout.error} />
                    <Button disabled={join.isPending} onClick={() => join.mutate(pendingJoin)}>
                        Continue
                    </Button>
                    <Button variant='outline' onClick={() => logout.mutate()}>
                        Switch account
                    </Button>
                    <button
                        type='button'
                        className='text-link'
                        onClick={() => {
                            clearJoin()
                            setPendingJoin(null)
                        }}
                    >
                        Cancel
                    </button>
                </div>
            </main>
        )
    if (!space || creating)
        return (
            <main>
                <header className='onboard-header flex items-center justify-between'>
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
    const nav = sections.filter((s) =>
        space.role === 'customer'
            ? ['tickets', 'notifications'].includes(s.id)
            : s.id !== 'settings' || ['owner', 'admin'].includes(space.role)
    )
    const current = nav.find((section) => section.id === view)
    const unread = notices.data?.filter((notice) => !notice.read).length ?? 0

    let content = <Inbox space={space} />
    if (view === 'profile') content = <Profile session={{ user }} />
    else if (view === 'new') content = <NewTicket space={space} />
    else if (view === 'tickets' && id) content = <TicketDetail key={id} space={space} id={id} />
    else if (current?.id === 'notifications') content = <Notifications space={space} />
    else if (current?.id === 'analytics') content = <Analytics space={space} />
    else if (current?.id === 'settings') content = <Settings space={space} />
    else if (current?.id === 'team' || current?.id === 'customers') {
        content = <Team key={view} space={space} customers={view === 'customers'} />
    }

    return (
        <div className='shell'>
            {mobile && (
                <button type='button' className='scrim' aria-label='Close menu' onClick={() => setMobile(false)} />
            )}
            <aside className={`sidebar ${mobile ? 'shown' : ''}`}>
                <div className='sidebar-brand'>
                    <Brand />
                    <button
                        type='button'
                        className='mobile-only'
                        aria-label='Close menu'
                        onClick={() => setMobile(false)}
                    >
                        <X />
                    </button>
                </div>
                <div className='workspace-select'>
                    <span className='workspace-icon inline-grid size-8.25 place-items-center rounded-[9px]'>
                        <Building2 size={18} />
                    </span>
                    <div className='min-w-0 flex-1'>
                        <small className='block text-[10px]'>Workspace</small>
                        <strong>{space.name}</strong>
                    </div>
                    <ChevronDown size={14} />
                    <select
                        className='absolute inset-0 opacity-0'
                        aria-label='Switch workspace'
                        value={space.id}
                        onChange={(e) => {
                            setMobile(false)
                            if (e.target.value === 'new') setCreating(true)
                            else router.push(`/desk?w=${e.target.value}`)
                        }}
                    >
                        {spaces.data.map((w) => (
                            <option value={w.id} key={w.id}>
                                {w.name}
                            </option>
                        ))}
                        <option value='new'>+ Create workspace</option>
                    </select>
                </div>
                <nav className='flex flex-col gap-1'>
                    {nav.map((s) => (
                        <Link
                            key={s.id}
                            className={current?.id === s.id || (view === 'new' && s.id === 'tickets') ? 'active' : ''}
                            href={deskHref(space, s.id)}
                            onNavigate={() => setMobile(false)}
                        >
                            <s.icon size={18} />
                            {s.title}
                            {s.id === 'notifications' && unread > 0 && <b className='ml-auto text-[11px]'>{unread}</b>}
                        </Link>
                    ))}
                </nav>
                <div className='sidebar-bottom mt-auto pt-7.5'>
                    {space.role !== 'customer' && space.portalOpen && <PortalLink id={space.id} />}
                    <Link
                        className='profile-link'
                        href={deskHref(space, 'profile')}
                        onNavigate={() => setMobile(false)}
                    >
                        <span className='avatar'>{user.name.slice(0, 1)}</span>
                        <span className='min-w-0 flex-1'>
                            <strong>{user.name}</strong>
                            <small>{roles[space.role]}</small>
                        </span>
                        <UserRound size={16} />
                    </Link>
                </div>
            </aside>
            <div className='main-pane'>
                <header className='topbar'>
                    <button
                        type='button'
                        aria-label='Open menu'
                        className='mobile-only'
                        onClick={() => setMobile(true)}
                    >
                        <Menu />
                    </button>
                    <span className='max-w-[28%] truncate text-(--muted)'>{space.name}</span>
                    <ChevronRight size={14} />
                    <strong>{current?.title ?? (view === 'profile' ? 'Profile' : 'Tickets')}</strong>
                    <div className='min-w-0 flex-1' />
                    <span className='connection' title='Live updates'>
                        <Activity size={14} />
                        {live ? 'Connected' : 'Connecting'}
                    </span>
                    <Theme />
                    <Button
                        variant='ghost'
                        size='icon'
                        title='Sign out'
                        aria-label='Sign out'
                        onClick={() => logout.mutate()}
                    >
                        <LogOut />
                    </Button>
                </header>
                <main className='content' key={space.id + space.role}>
                    <ErrorLine error={logout.error} />
                    {content}
                </main>
            </div>
        </div>
    )
}
