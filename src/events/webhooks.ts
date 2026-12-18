import { randomBytes } from 'node:crypto'
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { Injectable, Logger } from '@nestjs/common'
import { and, asc, desc, eq, lte, sql } from 'drizzle-orm'
import { db } from '../db/database.js'
import { deliveries, hooks } from '../db/schema.js'
import { type Membership, manager } from '../identity/access.js'
import { deliver, destination } from './delivery.js'

type DeliveryState = typeof deliveries.$inferSelect.state

@Injectable()
export class WebhooksService implements OnModuleInit, OnModuleDestroy {
    private timer?: NodeJS.Timeout
    private busy = false
    private readonly logger = new Logger(WebhooksService.name)

    async create(member: Membership, url: string) {
        manager(member)
        await destination(url)
        const [hook] = await db
            .insert(hooks)
            .values({ workspaceId: member.workspaceId, url, secret: randomBytes(32).toString('hex') })
            .returning({ id: hooks.id, secret: hooks.secret })
        return hook
    }

    list(member: Membership) {
        manager(member)
        const latestState = sql<DeliveryState | null>`(
            select state from webhook_delivery where hook_id = ${hooks.id} order by created_at desc limit 1
        )`
        return db
            .select({ id: hooks.id, url: hooks.url, latestState })
            .from(hooks)
            .where(eq(hooks.workspaceId, member.workspaceId))
            .orderBy(desc(hooks.createdAt))
    }

    async remove(member: Membership, id: string) {
        manager(member)
        await db.delete(hooks).where(and(eq(hooks.workspaceId, member.workspaceId), eq(hooks.id, id)))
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

    private claimDelivery() {
        return db.transaction(async (tx) => {
            const [job] = await tx
                .select({
                    id: deliveries.id,
                    body: deliveries.body,
                    previousAttempts: deliveries.attempts,
                    url: hooks.url,
                    secret: hooks.secret
                })
                .from(deliveries)
                .innerJoin(hooks, eq(deliveries.hookId, hooks.id))
                .where(and(eq(deliveries.state, 'pending'), lte(deliveries.nextAt, new Date())))
                .orderBy(asc(deliveries.nextAt))
                .limit(1)
                .for('update', { skipLocked: true })
            if (!job) return
            const attempt = job.previousAttempts + 1
            await tx
                .update(deliveries)
                .set({ nextAt: new Date(Date.now() + 60000), attempts: attempt })
                .where(eq(deliveries.id, job.id))
            return { ...job, attempt }
        })
    }

    private async flush() {
        if (this.busy) return
        this.busy = true
        try {
            const job = await this.claimDelivery()
            if (!job) return
            let state: DeliveryState = 'delivered'
            try {
                await deliver(job.url, job.body, job.id, job.secret)
            } catch {
                state = job.attempt >= 6 ? 'failed' : 'pending'
            }
            const delay = 10000 * 2 ** Math.min(job.previousAttempts, 6)
            await db
                .update(deliveries)
                .set({ state, nextAt: new Date(Date.now() + delay) })
                .where(and(eq(deliveries.id, job.id), eq(deliveries.attempts, job.attempt)))
        } finally {
            this.busy = false
        }
    }
}
