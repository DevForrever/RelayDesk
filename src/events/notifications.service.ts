import { Injectable } from '@nestjs/common'
import { and, desc, eq } from 'drizzle-orm'
import { db } from '../db/database.js'
import { notices } from '../db/schema.js'
import type { Membership } from '../identity/access.js'

// Older rows store the original system label and customer subject in one column.
const previousLabels = new Map([
    ['Новое обращение', 'New ticket'],
    ['Новый ответ', 'New reply'],
    ['Внутренняя заметка', 'Internal note'],
    ['Изменения в обращении', 'Ticket updated']
])
@Injectable()
export class NotificationsService {
    async list(member: Membership) {
        const rows = await db
            .select()
            .from(notices)
            .where(and(eq(notices.workspaceId, member.workspaceId), eq(notices.userId, member.userId)))
            .orderBy(desc(notices.createdAt))
            .limit(100)
        return rows.map((row) => {
            const end = row.title.indexOf(' · ')
            const label = previousLabels.get(row.title.slice(0, end))
            return label && end >= 0 ? { ...row, title: label + row.title.slice(end) } : row
        })
    }

    async markRead(member: Membership) {
        await db
            .update(notices)
            .set({ read: true })
            .where(
                and(
                    eq(notices.workspaceId, member.workspaceId),
                    eq(notices.userId, member.userId),
                    eq(notices.read, false)
                )
            )
        return { ok: true }
    }
}
