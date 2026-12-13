import { useQuery } from '@tanstack/react-query'
import { Bell, CheckCheck } from 'lucide-react'
import Link from 'next/link'
import { base, date, deskHref, type Notice, type Workspace } from '@/entities/desk'
import { api, useAction } from '@/shared/api'
import { Button } from '@/shared/ui/button'
import { Empty, ErrorLine, Heading, Loading } from '@/shared/ui/common'

export function Notifications({ space }: { space: Workspace }) {
    const path = base(space)
    const notices = useQuery({
        queryKey: ['notices', space.id, space.role],
        queryFn: () => api<Notice[]>(`${path}/notifications`)
    })
    const mark = useAction([['notices', space.id]], () => api(`${path}/notifications/read`, 'PATCH'))
    return (
        <>
            <Heading title='Notifications'>
                <Button
                    variant='outline'
                    disabled={mark.isPending || !notices.data?.some((notice) => !notice.read)}
                    onClick={() => mark.mutate()}
                >
                    <CheckCheck />
                    Mark all as read
                </Button>
            </Heading>
            <section className='panel form-panel'>
                <ErrorLine error={notices.error ?? mark.error} />
                {notices.isLoading ? (
                    <Loading />
                ) : notices.data?.length ? (
                    notices.data.map((notice) => (
                        <Link key={notice.id} href={deskHref(space, 'tickets', notice.ticketId)} className='list-row'>
                            <Bell size={17} />
                            <div className='min-w-0 flex-1'>
                                <strong>{notice.title}</strong>
                                <small>{date(notice.createdAt)}</small>
                            </div>
                            {!notice.read && (
                                <span className='inline-block size-1.75 rounded-full bg-(--success)'>
                                    <span className='sr-only'>Unread</span>
                                </span>
                            )}
                        </Link>
                    ))
                ) : (
                    notices.data && <Empty title='No notifications yet'>Ticket updates will appear here.</Empty>
                )}
            </section>
        </>
    )
}
