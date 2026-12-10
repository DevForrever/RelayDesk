'use client'
import { clearJoin, readJoin, type JoinIntent } from '@/entities/join'
import { formText } from '@/shared/utils'
import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { io } from 'socket.io-client'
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
import { api, apiOrigin, read, useAction } from '@/shared/api'
import { base, deskHref, roles, type Notice, type Session, type Workspace } from '@/entities/desk'
import { Brand, ErrorLine, Field, Heading, Loading, PortalLink, Theme } from '@/shared/ui/common'
import { Button } from '@/shared/ui/button'
import { Inbox, NewTicket, TicketDetail } from '@/features/tickets'
import { Analytics } from '@/features/analytics'
import { Notifications } from '@/features/notifications'
import { Profile } from '@/features/profile'
import { Settings } from '@/features/settings'
import { Team } from '@/features/team'

function CreateSpace({ cancel }: { cancel?: () => void }) {
    const router = useRouter()
    const create = useAction(
        [['workspaces']],
        async (name: string) => (await api.post<{ id: string }>('/workspaces', { name })).data,
        (space) => {
            router.replace('/desk?w=' + space.id)
            cancel?.()
        }
    )
    return (
        <section className='onboarding'>
            <div className='auth-glyph'>
                <Building2 />
            </div>
            <Heading title='New workspace' description='Bring your support team and tickets together.' />
            <form
                className='form-stack'
                onSubmit={(e) => {
                    e.preventDefault()
                    create.mutate(formText(new FormData(e.currentTarget), 'name'))
                }}
            >
                <Field label='Company name'>
                    <input required name='name' maxLength={80} placeholder='Workspace name' />
                </Field>
                <ErrorLine error={create.error} />
                <Button disabled={create.isPending}>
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
export function Desk() {
    const router = useRouter(),
        params = useSearchParams(),
        client = useQueryClient()
    const [mobile, setMobile] = useState(false),
        [creating, setCreating] = useState(false),
        [live, setLive] = useState(false)
    const [pendingJoin, setPendingJoin] = useState<JoinIntent | null>(null),
        [hydrated, setHydrated] = useState(false)
    useEffect(() => {
        setPendingJoin(readJoin())
        setHydrated(true)
    }, [])
    const session = useQuery({ queryKey: ['session'], queryFn: () => read<Session | null>('/auth/get-session') })
    const user = session.data?.user
    useEffect(() => {
        if (session.isSuccess && !user) router.replace('/')
    }, [session.isSuccess, user, router])
    const spaces = useQuery({
        queryKey: ['workspaces', user?.id],
        queryFn: () => read<Workspace[]>('/workspaces'),
        enabled: !!user
    })
    const space = spaces.data?.find((w) => w.id === params.get('w')) ?? spaces.data?.[0]
    const view = params.get('v') || 'tickets',
        id = params.get('ticket')
    const notices = useQuery({
        queryKey: ['notices', space?.id, space?.role],
        queryFn: () => read<Notice[]>(base(space!) + '/notifications'),
        enabled: !!space
    })
    const join = useAction(
        [['workspaces']],
        async () => {
            if (!pendingJoin) throw Error('Invalid link')
            return (
                await api.post<{ id: string }>(
                    'invite' in pendingJoin ? '/workspaces/accept' : '/workspaces/' + pendingJoin.portal + '/join',
                    'invite' in pendingJoin ? { token: pendingJoin.invite } : {}
                )
            ).data
        },
        (s) => {
            clearJoin()
            setPendingJoin(null)
            router.replace('/desk?w=' + s.id)
        }
    )
    const logout = useMutation({
        mutationFn: () => api.post('/auth/sign-out'),
        onSuccess: () => {
            client.clear()
            location.replace('/')
        }
    })
    useEffect(() => {
        if (!user?.id) return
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
    }, [user?.id, client])
    useEffect(() => {
        setMobile(false)
    }, [view, id, space?.id])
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
    if (!hydrated || !user || !spaces.data) return <Loading />
    if (pendingJoin)
        return (
            <main className='onboarding'>
                <Brand />
                <Heading
                    title={'invite' in pendingJoin ? 'Accept invitation' : 'Join the customer portal'}
                    description={'Signed in as ' + user.email}
                />
                <div className='form-stack'>
                    <ErrorLine error={join.error ?? logout.error} />
                    <Button disabled={join.isPending} onClick={() => join.mutate(undefined)}>
                        Continue
                    </Button>
                    <Button variant='outline' onClick={() => logout.mutate()}>
                        Switch account
                    </Button>
                    <button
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
                <header className='onboard-header'>
                    <Brand />
                    <div>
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
    const current = nav.find((s) => s.id === view),
        unread = notices.data?.filter((n) => !n.read).length ?? 0
    return (
        <div className='shell'>
            {mobile && <button className='scrim' aria-label='Close menu' onClick={() => setMobile(false)} />}
            <aside className={'sidebar ' + (mobile ? 'shown' : '')}>
                <div className='sidebar-brand'>
                    <Brand />
                    <button className='mobile-only' aria-label='Close menu' onClick={() => setMobile(false)}>
                        <X />
                    </button>
                </div>
                <div className='workspace-select'>
                    <span className='workspace-icon'>
                        <Building2 size={18} />
                    </span>
                    <div>
                        <small>Workspace</small>
                        <strong>{space.name}</strong>
                    </div>
                    <ChevronDown size={14} />
                    <select
                        aria-label='Switch workspace'
                        value={space.id}
                        onChange={(e) => {
                            if (e.target.value === 'new') setCreating(true)
                            else router.push('/desk?w=' + e.target.value)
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
                <nav>
                    {nav.map((s) => (
                        <Link
                            key={s.id}
                            className={current?.id === s.id || (view === 'new' && s.id === 'tickets') ? 'active' : ''}
                            href={deskHref(space, s.id)}
                        >
                            <s.icon size={18} />
                            {s.title}
                            {s.id === 'notifications' && unread > 0 && <b>{unread}</b>}
                        </Link>
                    ))}
                </nav>
                <div className='sidebar-bottom'>
                    {space.role !== 'customer' && space.portalOpen && <PortalLink id={space.id} />}
                    <Link className='profile-link' href={deskHref(space, 'profile')}>
                        <span className='avatar'>{user.name.slice(0, 1)}</span>
                        <span className='grow'>
                            <strong>{user.name}</strong>
                            <small>{roles[space.role]}</small>
                        </span>
                        <UserRound size={16} />
                    </Link>
                </div>
            </aside>
            <div className='main-pane'>
                <header className='topbar'>
                    <button aria-label='Open menu' className='mobile-only' onClick={() => setMobile(true)}>
                        <Menu />
                    </button>
                    <span className='crumb'>{space.name}</span>
                    <ChevronRight size={14} />
                    <strong>{current?.title ?? (view === 'profile' ? 'Profile' : 'Tickets')}</strong>
                    <div className='grow' />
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
                    {view === 'profile' ? (
                        <Profile session={{ user }} />
                    ) : view === 'new' ? (
                        <NewTicket space={space} />
                    ) : view === 'tickets' && id ? (
                        <TicketDetail key={id} space={space} id={id} />
                    ) : current?.id === 'notifications' ? (
                        <Notifications space={space} />
                    ) : current?.id === 'analytics' ? (
                        <Analytics space={space} />
                    ) : current?.id === 'team' || current?.id === 'customers' ? (
                        <Team key={view} space={space} customers={view === 'customers'} />
                    ) : current?.id === 'settings' ? (
                        <Settings space={space} />
                    ) : (
                        <Inbox space={space} />
                    )}
                </main>
            </div>
        </div>
    )
}
