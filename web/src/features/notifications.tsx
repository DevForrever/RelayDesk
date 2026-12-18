import type { UseQueryResult } from '@tanstack/react-query'
import { Bell, CheckCheck } from 'lucide-react'
import Link from 'next/link'
import { base, date, deskHref, type Notice, type Workspace } from '@/entities/desk'
import { api, useAction } from '@/shared/api'
import { Button } from '@/shared/ui/button'
import { Empty, ErrorLine, formPanel, Heading, Loading, listRow, RowText } from '@/shared/ui/common'

export function Notifications({ space, notices }: { space: Workspace; notices: UseQueryResult<Notice[]> }) {
    const mark = useAction([['notices', space.id]], () => api(`${base(space)}/notifications/read`, 'PATCH'))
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
            <section className={formPanel}>
                <ErrorLine error={notices.error ?? mark.error} />
                {notices.isLoading && <Loading />}
                {notices.data?.map((notice) => (
                    <Link
                        key={notice.id}
                        href={deskHref(space, 'tickets', notice.ticketId)}
                        className={`${listRow} hover:bg-soft`}
                    >
                        <Bell size={17} />
                        <RowText title={notice.title}>{date(notice.createdAt)}</RowText>
                        {!notice.read && (
                            <span className='inline-block size-1.75 rounded-full bg-success'>
                                <span className='sr-only'>Unread</span>
                            </span>
                        )}
                    </Link>
                ))}
                {notices.data?.length === 0 && (
                    <Empty title='No notifications yet'>Ticket updates will appear here.</Empty>
                )}
            </section>
        </>
    )
}
