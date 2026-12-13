import { randomBytes } from 'node:crypto'
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { Injectable, Logger } from '@nestjs/common'
import { and, asc, desc, eq, lte, sql } from 'drizzle-orm'
import { db } from '../db/database.js'
import { deliveries, hooks } from '../db/schema.js'
import { type Membership, manager } from '../identity/access.js'
import { deliver, destination } from './delivery.js'

@Injectable()
export class WebhooksService implements OnModuleInit, OnModuleDestroy {
    private timer?: NodeJS.Timeout
    private busy = false
    private logger = new Logger(WebhooksService.name)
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
        return db
            .select({
                id: hooks.id,
                url: hooks.url,
                latestState: sql<
                    string | null
                >`(select state from webhook_delivery where hook_id = ${hooks.id} order by created_at desc limit 1)`
            })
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
            const [row] = await tx
                .select({ delivery: deliveries, hook: hooks })
                .from(deliveries)
                .innerJoin(hooks, eq(deliveries.hookId, hooks.id))
                .where(and(eq(deliveries.state, 'pending'), lte(deliveries.nextAt, new Date())))
                .orderBy(asc(deliveries.nextAt))
                .limit(1)
                .for('update', { skipLocked: true })
            if (!row) return
            await tx
                .update(deliveries)
                .set({ nextAt: new Date(Date.now() + 60000), attempts: row.delivery.attempts + 1 })
                .where(eq(deliveries.id, row.delivery.id))
            return row
        })
    }

    private async flush() {
        if (this.busy) return
        this.busy = true
        try {
            const job = await this.claimDelivery()
            if (!job) return
            const { delivery, hook } = job
            const attempt = delivery.attempts + 1
            let state: 'delivered' | 'failed' | 'pending' = 'delivered'
            try {
                await deliver(hook.url, delivery.body, delivery.id, hook.secret)
            } catch {
                state = attempt >= 6 ? 'failed' : 'pending'
            }
            await db
                .update(deliveries)
                .set({ state, nextAt: new Date(Date.now() + 10000 * 2 ** Math.min(delivery.attempts, 6)) })
                .where(and(eq(deliveries.id, delivery.id), eq(deliveries.attempts, attempt)))
        } finally {
            this.busy = false
        }
    }
}
