import { deliver, destination } from './delivery.js'
import { Injectable, Logger } from '@nestjs/common'
import type { OnModuleInit, OnModuleDestroy } from '@nestjs/common'
import { and, asc, desc, eq, lte, sql } from 'drizzle-orm'
import { randomBytes } from 'node:crypto'
import { db } from '../db/database.js'
import { deliveries, hooks } from '../db/schema.js'
import type { Membership } from '../identity/access.js'
import { manager } from '../identity/access.js'

@Injectable()
export class WebhooksService implements OnModuleInit, OnModuleDestroy {
    private timer?: NodeJS.Timeout
    private busy = false
    private logger = new Logger(WebhooksService.name)
    async create(m: Membership, url: string) {
        manager(m)
        await destination(url)
        const [hook] = await db
            .insert(hooks)
            .values({ workspaceId: m.workspaceId, url, secret: randomBytes(32).toString('hex') })
            .returning({ id: hooks.id, secret: hooks.secret })
        return hook
    }
    list(m: Membership) {
        manager(m)
        return db
            .select({
                id: hooks.id,
                url: hooks.url,
                latestState: sql<
                    string | null
                >`(select state from webhook_delivery where hook_id = ${hooks.id} order by created_at desc limit 1)`
            })
            .from(hooks)
            .where(eq(hooks.workspaceId, m.workspaceId))
            .orderBy(desc(hooks.createdAt))
    }
    async remove(m: Membership, id: string) {
        manager(m)
        await db.delete(hooks).where(and(eq(hooks.workspaceId, m.workspaceId), eq(hooks.id, id)))
        return { ok: true }
    }
    onModuleInit() {
        this.timer = setInterval(() => {
            void this.flush().catch(() => this.logger.error('Could not process webhook queue'))
        }, 2000)
    }
    onModuleDestroy() {
        clearInterval(this.timer)
    }
    async flush() {
        if (this.busy) return
        this.busy = true
        try {
            const job = await db.transaction(async (tx) => {
                const [row] = await tx
                    .select({ delivery: deliveries, hook: hooks })
                    .from(deliveries)
                    .innerJoin(hooks, eq(deliveries.hookId, hooks.id))
                    .where(and(eq(deliveries.state, 'pending'), lte(deliveries.nextAt, new Date())))
                    .orderBy(asc(deliveries.nextAt))
                    .limit(1)
                    .for('update', { skipLocked: true })
                if (row)
                    await tx
                        .update(deliveries)
                        .set({ nextAt: new Date(Date.now() + 60000), attempts: row.delivery.attempts + 1 })
                        .where(eq(deliveries.id, row.delivery.id))
                return row
            })
            if (!job) return
            const { delivery: d, hook } = job
            let state: 'delivered' | 'failed' | 'pending' = 'delivered'
            try {
                await deliver(hook.url, d.body, d.id, hook.secret)
            } catch {
                state = d.attempts >= 5 ? 'failed' : 'pending'
            }
            await db
                .update(deliveries)
                .set({ state, nextAt: new Date(Date.now() + 10000 * 2 ** Math.min(d.attempts, 6)) })
                .where(and(eq(deliveries.id, d.id), eq(deliveries.attempts, d.attempts + 1)))
        } finally {
            this.busy = false
        }
    }
}
