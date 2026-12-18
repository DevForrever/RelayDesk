import { type UseMutationResult, useQuery, useQueryClient } from '@tanstack/react-query'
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
    Settings2,
    UserRound,
    Users,
    X
} from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import { base, canManage, deskHref, type Notice, roles, type User, type Workspace } from '@/entities/desk'
import { Analytics } from '@/features/analytics'
import { Notifications } from '@/features/notifications'
import { Profile } from '@/features/profile'
import { Settings } from '@/features/settings'
import { Team } from '@/features/team'
import { TicketDetail } from '@/features/ticket-detail'
import { Inbox, NewTicket } from '@/features/tickets'
import { api, apiOrigin } from '@/shared/api'
import { IconButton } from '@/shared/ui/button'
import { Avatar, Brand, ErrorLine, PortalLink, Theme } from '@/shared/ui/common'

const menuButton = 'hidden min-h-8.5 min-w-8.5 place-items-center mobile:inline-grid'

function useLiveUpdates() {
    const client = useQueryClient()
    const [live, setLive] = useState(false)
    useEffect(() => {
        const socket = io(apiOrigin, { transports: ['websocket'], withCredentials: true })
        const refresh = () => {
            void client.invalidateQueries()
        }
        let reconnecting = false
        socket.on('connect', () => {
            setLive(true)
            if (reconnecting) refresh()
            reconnecting = true
        })
        socket.on('connect_error', () => {
            reconnecting = true
        })
        socket.on('disconnect', () => setLive(false))
        socket.on('refresh', (resource?: string) => {
            if (resource !== 'tickets') {
                refresh()
                return
            }
            void client.invalidateQueries({
                predicate: ({ queryKey, state }) => {
                    // The pending write will refresh this conversation when it settles.
                    if (queryKey[0] === 'thread' && state.fetchStatus === 'idle') {
                        return !client.isMutating({ mutationKey: queryKey.slice(0, 3) })
                    }
                    return ['tickets', 'thread', 'analytics', 'notices', 'hooks'].includes(String(queryKey[0]))
                }
            })
        })
        const poll = setInterval(() => {
            if (!socket.connected) refresh()
        }, 20000)
        return () => {
            clearInterval(poll)
            socket.disconnect()
        }
    }, [client])
    return live
}

type WorkspaceDeskProps = {
    user: User
    space: Workspace
    spaces: Workspace[]
    logout: UseMutationResult<unknown, Error, void>
    onCreate: () => void
}

export function WorkspaceDesk({ user, space, spaces, logout, onCreate }: WorkspaceDeskProps) {
    const router = useRouter()
    const params = useSearchParams()
    const [mobile, setMobile] = useState(false)
    const live = useLiveUpdates()
    const notices = useQuery({
        queryKey: ['notices', space.id, space.role, user.id],
        queryFn: () => api<Notice[]>(`${base(space)}/notifications`)
    })
    const unread = notices.data?.filter((notice) => !notice.read).length ?? 0
    const view = params.get('v') || 'tickets'
    const ticketId = params.get('ticket')
    const staff = space.role !== 'customer'
    const nav = [
        { id: 'tickets', title: 'Tickets', icon: InboxIcon, content: <Inbox space={space} /> },
        {
            id: 'notifications',
            title: 'Notifications',
            icon: Bell,
            content: <Notifications space={space} notices={notices} />
        },
        {
            id: 'analytics',
            title: 'Analytics',
            icon: ChartNoAxesCombined,
            visible: staff,
            content: <Analytics space={space} />
        },
        { id: 'team', title: 'Team', icon: Users, visible: staff, content: <Team key='team' space={space} /> },
        {
            id: 'customers',
            title: 'Customers',
            icon: Contact,
            visible: staff,
            content: <Team key='customers' space={space} customers />
        },
        {
            id: 'settings',
            title: 'Settings',
            icon: Settings2,
            visible: canManage(space),
            content: <Settings space={space} />
        }
    ].filter((section) => section.visible !== false)
    const current = nav.find((section) => section.id === view) ?? nav[0]
    let content = current.content
    if (view === 'profile') content = <Profile user={user} />
    else if (view === 'new') content = <NewTicket space={space} />
    else if (view === 'tickets' && ticketId) content = <TicketDetail key={ticketId} space={space} id={ticketId} />

    return (
        <div className='grid min-h-svh grid-cols-[238px_minmax(0,1fr)] tablet:grid-cols-[195px_minmax(0,1fr)] mobile:block'>
            {mobile && (
                <button
                    type='button'
                    className='fixed inset-0 z-4 hidden bg-[#11101c77] mobile:block'
                    aria-label='Close menu'
                    onClick={() => setMobile(false)}
                />
            )}
            <aside
                className={`sticky top-0 flex h-svh flex-col overflow-y-auto border-r border-line bg-side p-4 pt-6 tablet:px-2.5 mobile:fixed mobile:left-0 mobile:z-5 mobile:w-[min(265px,85vw)] motion-safe:transition-transform ${mobile ? '' : 'mobile:invisible mobile:-translate-x-full'}`}
            >
                <div className='flex items-center justify-between px-2.25 pt-0.5 pb-7.5'>
                    <Brand compact />
                    <button
                        type='button'
                        className={menuButton}
                        aria-label='Close menu'
                        onClick={() => setMobile(false)}
                    >
                        <X size={19} />
                    </button>
                </div>
                <div className='relative mb-6.5 flex items-center gap-2.25 rounded-[10px] border border-line bg-paper p-2.25 shadow-panel focus-within:outline-2 focus-within:outline-accent'>
                    <span className='grid size-8 place-items-center'>
                        <Building2 size={18} />
                    </span>
                    <div className='min-w-0 flex-1'>
                        <small className='block text-[10px]'>Workspace</small>
                        <strong className='block truncate text-ui'>{space.name}</strong>
                    </div>
                    <ChevronDown size={14} />
                    <select
                        className='absolute inset-0 opacity-0'
                        aria-label='Switch workspace'
                        value={space.id}
                        onChange={(e) => {
                            setMobile(false)
                            if (e.target.value === 'new') onCreate()
                            else router.push(`/desk?w=${e.target.value}`)
                        }}
                    >
                        {spaces.map((w) => (
                            <option value={w.id} key={w.id}>
                                {w.name}
                            </option>
                        ))}
                        <option value='new'>+ Create workspace</option>
                    </select>
                </div>
                <nav className='flex flex-col gap-1'>
                    {nav.map(({ id, title, icon: Icon }) => (
                        <Link
                            key={id}
                            aria-current={view !== 'profile' && current.id === id ? 'page' : undefined}
                            className='flex items-center gap-3 rounded-[7px] px-3 py-2.5 font-semibold text-muted hover:bg-soft hover:text-ink aria-[current=page]:bg-tint aria-[current=page]:text-accent'
                            href={deskHref(space, id)}
                            onNavigate={() => setMobile(false)}
                        >
                            <Icon size={18} />
                            {title}
                            {id === 'notifications' && unread > 0 && <b className='ml-auto text-[11px]'>{unread}</b>}
                        </Link>
                    ))}
                </nav>
                <div className='mt-auto pt-7.5'>
                    {staff && space.portalOpen && (
                        <div className='mx-2 mb-4.5'>
                            <PortalLink id={space.id} />
                        </div>
                    )}
                    <Link
                        className='flex items-center gap-2.5 border-t border-line px-1 pt-4'
                        href={deskHref(space, 'profile')}
                        onNavigate={() => setMobile(false)}
                    >
                        <Avatar name={user.name} />
                        <span className='min-w-0 flex-1'>
                            <strong className='block truncate text-ui'>{user.name}</strong>
                            <small className='block'>{roles[space.role]}</small>
                        </span>
                        <UserRound size={16} />
                    </Link>
                </div>
            </aside>
            <div className='min-w-0'>
                <header className='flex min-h-15.5 items-center gap-3 border-b border-line bg-paper px-[3.5vw] text-xs/normal mobile:min-h-13.5 mobile:gap-1.75 mobile:px-3.5 mobile:py-1.75'>
                    <button type='button' aria-label='Open menu' className={menuButton} onClick={() => setMobile(true)}>
                        <Menu size={19} />
                    </button>
                    <span className='max-w-[28%] truncate text-muted'>{space.name}</span>
                    <ChevronRight size={14} className='text-muted' />
                    <strong>{view === 'profile' ? 'Profile' : current.title}</strong>
                    <div className='min-w-0 flex-1' />
                    <span
                        className='inline-flex items-center gap-1.75 text-[11px] text-success mobile:hidden'
                        title='Live updates'
                    >
                        <Activity size={14} />
                        {live ? 'Connected' : 'Connecting'}
                    </span>
                    <Theme />
                    <IconButton icon={LogOut} title='Sign out' label='Sign out' onClick={() => logout.mutate()} />
                </header>
                <main
                    className='mx-auto max-w-360 [&>section+section]:mt-5 p-[clamp(24px,3.6vw,58px)] mobile:px-3.75 mobile:py-5.75'
                    key={space.id + space.role}
                >
                    <ErrorLine error={logout.error} />
                    {content}
                </main>
            </div>
        </div>
    )
}
