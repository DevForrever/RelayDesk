import { useQuery } from '@tanstack/react-query'
import { CheckCheck, Clock3, Inbox, Timer } from 'lucide-react'
import { base, type Report, type Workspace } from '@/entities/desk'
import { api } from '@/shared/api'
import { Avatar, ErrorLine, FormPanel, formPanel, Heading, Loading, listRow, panel } from '@/shared/ui/common'

function duration(minutes: number | null) {
    if (minutes === null) return '—'
    if (minutes < 60) return `${Math.round(minutes)} min`
    return `${Math.round(minutes / 6) / 10} hr`
}

export function Analytics({ space }: { space: Workspace }) {
    const analytics = useQuery({
        queryKey: ['analytics', space.id],
        queryFn: () => api<Report>(`${base(space)}/analytics`)
    })
    const report = analytics.data
    if (!report) return analytics.error ? <ErrorLine error={analytics.error} /> : <Loading />
    const max = Math.max(1, ...report.trend.flatMap((day) => [day.opened, day.resolved]))
    return (
        <>
            <Heading title='Analytics' description='Review your team’s workload and ticket activity.' />
            <div className='mb-5 grid grid-cols-4 gap-3.5 tablet:grid-cols-2 mobile:gap-2'>
                {[
                    { title: 'Total tickets', value: report.total, icon: Inbox },
                    { title: 'Resolved', value: report.resolved, icon: CheckCheck },
                    { title: 'Time to first response', value: duration(report.responseMinutes), icon: Clock3 },
                    { title: 'Time to resolution', value: duration(report.resolutionMinutes), icon: Timer }
                ].map(({ title, value, icon: Icon }) => (
                    <div className={`${panel} flex flex-col items-start gap-2.5 p-4.5 mobile:p-3.25`} key={title}>
                        <Icon className='w-4.5 text-accent' />
                        <span className='text-xs/normal text-muted'>{title}</span>
                        <strong className='text-[clamp(23px,2.8vw,37px)] tracking-tight'>{value}</strong>
                    </div>
                ))}
            </div>
            <section className={formPanel}>
                <div className='flex items-center justify-between gap-3 mobile:flex-wrap mobile:items-start'>
                    <div>
                        <h3>Ticket activity</h3>
                        <small>Last 14 days</small>
                    </div>
                    <div className='flex items-center gap-1.5 text-[11px] text-muted'>
                        <i className='size-1.5 rounded-full bg-accent' />
                        Created <i className='size-1.5 rounded-full bg-[#76bfa9]' />
                        Resolved
                    </div>
                </div>
                <div className='mt-5 flex h-47.5 gap-[2%] mobile:gap-[1%]'>
                    {report.trend.map((day) => (
                        <div
                            className='flex min-w-0 flex-1 flex-col gap-2 text-center'
                            key={day.day}
                            title={`${day.day} · Created ${day.opened} · Resolved ${day.resolved}`}
                        >
                            <div className='flex flex-1 items-end justify-center gap-0.5 border-b border-line *:w-[38%] *:rounded-t-[3px]'>
                                <i className='bg-accent' style={{ height: `${(100 * day.opened) / max}%` }} />
                                <i className='bg-[#76bfa9]' style={{ height: `${(100 * day.resolved) / max}%` }} />
                            </div>
                            <small className='text-[10px]'>{day.day.slice(-2)}</small>
                        </div>
                    ))}
                </div>
            </section>
            <FormPanel title='Team workload'>
                {report.workload.map((member) => (
                    <div key={member.id} className={listRow}>
                        <Avatar name={member.name} />
                        <strong className='min-w-0 flex-1'>{member.name}</strong>
                        <span>{member.active} active</span>
                    </div>
                ))}
            </FormPanel>
        </>
    )
}
