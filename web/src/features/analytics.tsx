import { useQuery } from '@tanstack/react-query'
import { CheckCheck, Clock3, Inbox, Timer } from 'lucide-react'
import { base, type Report, type Workspace } from '@/entities/desk'
import { api } from '@/shared/api'
import { ErrorLine, Heading, Loading } from '@/shared/ui/common'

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
            <div className='metrics'>
                {[
                    { title: 'Total tickets', value: report.total, icon: Inbox },
                    { title: 'Resolved', value: report.resolved, icon: CheckCheck },
                    { title: 'Time to first response', value: duration(report.responseMinutes), icon: Clock3 },
                    { title: 'Time to resolution', value: duration(report.resolutionMinutes), icon: Timer }
                ].map(({ title, value, icon: Icon }) => (
                    <div className='panel stat' key={title}>
                        <Icon className='w-4.5 text-(--accent)' />
                        <span className='text-[12px] text-(--muted)'>{title}</span>
                        <strong>{value}</strong>
                    </div>
                ))}
            </div>
            <section className='panel chart-panel'>
                <div className='chart-heading'>
                    <div>
                        <h3>Ticket activity</h3>
                        <small>Last 14 days</small>
                    </div>
                    <div className='legend'>
                        <i />
                        Created <i />
                        Resolved
                    </div>
                </div>
                <div className='chart'>
                    {report.trend.map((day) => (
                        <div
                            className='flex min-w-0 flex-1 flex-col gap-2 text-center'
                            key={day.day}
                            title={`${day.day} · Created ${day.opened} · Resolved ${day.resolved}`}
                        >
                            <div className='bars flex flex-1 items-end justify-center gap-0.5 border-b border-(--line)'>
                                <i style={{ height: `${(100 * day.opened) / max}%` }} />
                                <i style={{ height: `${(100 * day.resolved) / max}%` }} />
                            </div>
                            <small className='text-[10px]'>{day.day.slice(-2)}</small>
                        </div>
                    ))}
                </div>
            </section>
            <section className='panel form-panel'>
                <h3>Team workload</h3>
                {report.workload.map((member) => (
                    <div key={member.id} className='list-row'>
                        <span className='avatar'>{member.name.slice(0, 1)}</span>
                        <strong className='min-w-0 flex-1'>{member.name}</strong>
                        <span>{member.active} active</span>
                    </div>
                ))}
            </section>
        </>
    )
}
