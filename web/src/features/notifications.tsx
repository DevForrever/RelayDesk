'use client'
import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { Bell, CheckCheck } from 'lucide-react'
import { api, read, useAction } from '@/shared/api'
import { base, deskHref, date, type Notice, type Workspace } from '@/entities/desk'
import { Empty, ErrorLine, Heading, Loading } from '@/shared/ui/common'
import { Button } from '@/shared/ui/button'
export function Notifications({ space }: { space: Workspace }) {
    const path = base(space)
    const q = useQuery({
        queryKey: ['notices', space.id, space.role],
        queryFn: () => read<Notice[]>(path + '/notifications')
    })
    const mark = useAction([['notices', space.id]], () => api.patch(path + '/notifications/read'))
    return (
        <>
            <Heading title='Notifications'>
                <Button
                    variant='outline'
                    disabled={mark.isPending || !q.data?.some((n) => !n.read)}
                    onClick={() => mark.mutate(undefined)}
                >
                    <CheckCheck />
                    Mark all as read
                </Button>
            </Heading>
            <section className='panel form-panel'>
                <ErrorLine error={q.error ?? mark.error} />
                {q.isLoading ? (
                    <Loading />
                ) : q.data?.length ? (
                    q.data.map((n) => (
                        <Link key={n.id} href={deskHref(space, 'tickets', n.ticketId)} className='list-row'>
                            <Bell size={17} />
                            <div className='grow'>
                                <strong>{n.title}</strong>
                                <small>{date(n.createdAt)}</small>
                            </div>
                            {!n.read && <span className='tiny-dot' aria-label='Unread' />}
                        </Link>
                    ))
                ) : (
                    q.data && <Empty title='No notifications yet'>Ticket updates will appear here.</Empty>
                )}
            </section>
        </>
    )
}
