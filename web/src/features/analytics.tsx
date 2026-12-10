'use client'
import { useQuery } from '@tanstack/react-query'
import { CheckCheck, Clock3, Inbox, Timer } from 'lucide-react'
import { base, type Report, type Workspace } from '@/entities/desk'
import { read } from '@/shared/api'
import { Heading, ErrorLine, Loading } from '@/shared/ui/common'
const duration = (minutes: number | null) =>
    minutes === null ? '—' : minutes >= 60 ? Math.round(minutes / 6) / 10 + ' hr' : Math.round(minutes) + ' min'
export function Analytics({ space }: { space: Workspace }) {
    const q = useQuery({ queryKey: ['analytics', space.id], queryFn: () => read<Report>(base(space) + '/analytics') })
    const d = q.data
    if (!d) return q.error ? <ErrorLine error={q.error} /> : <Loading />
    const max = Math.max(1, ...d.trend.flatMap((v) => [v.opened, v.resolved]))
    return (
        <>
            <Heading title='Analytics' description='Review your team’s workload and ticket activity.' />
            <div className='metrics'>
                {[
                    { title: 'Total tickets', value: d.total, icon: Inbox },
                    { title: 'Resolved', value: d.resolved, icon: CheckCheck },
                    { title: 'Time to first response', value: duration(d.responseMinutes), icon: Clock3 },
                    { title: 'Time to resolution', value: duration(d.resolutionMinutes), icon: Timer }
                ].map(({ title, value, icon: Icon }) => (
                    <div className='panel stat' key={title}>
                        <Icon />
                        <span>{title}</span>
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
                    {d.trend.map((v) => (
                        <div
                            className='chart-col'
                            key={v.day}
                            title={v.day + ' · Created ' + v.opened + ' · Resolved ' + v.resolved}
                        >
                            <div className='bars'>
                                <i style={{ height: (100 * v.opened) / max + '%' }} />
                                <i style={{ height: (100 * v.resolved) / max + '%' }} />
                            </div>
                            <small>{v.day.slice(-2)}</small>
                        </div>
                    ))}
                </div>
            </section>
            <section className='panel form-panel'>
                <h3>Team workload</h3>
                {d.workload.map((p) => (
                    <div key={p.id} className='list-row'>
                        <span className='avatar'>{p.name.slice(0, 1)}</span>
                        <strong className='grow'>{p.name}</strong>
                        <span>{p.active} active</span>
                    </div>
                ))}
            </section>
        </>
    )
}
