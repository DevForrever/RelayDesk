import {
    boolean,
    foreignKey,
    index,
    integer,
    pgEnum,
    pgTable,
    primaryKey,
    serial,
    text,
    timestamp,
    uuid
} from 'drizzle-orm/pg-core'

const time = (name: string) => timestamp(name, { withTimezone: true })
const id = () => uuid('id').primaryKey().defaultRandom()
const created = () => time('created_at').notNull().defaultNow()

export const user = pgTable('account_user', {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    createdAt: created(),
    updatedAt: time('updated_at').notNull().defaultNow()
})
const accountUser = (name: string) =>
    text(name)
        .notNull()
        .references(() => user.id, { onDelete: 'cascade' })
export const session = pgTable(
    'auth_session',
    {
        id: text('id').primaryKey(),
        token: text('token').notNull().unique(),
        userId: accountUser('user_id'),
        expiresAt: time('expires_at').notNull(),
        createdAt: created(),
        updatedAt: time('updated_at').notNull(),
        ipAddress: text('ip_address'),
        userAgent: text('user_agent')
    },
    (t) => [index().on(t.userId)]
)
export const account = pgTable(
    'credential',
    {
        id: text('id').primaryKey(),
        userId: accountUser('user_id'),
        accountId: text('account_id').notNull(),
        providerId: text('provider_id').notNull(),
        accessToken: text('access_token'),
        refreshToken: text('refresh_token'),
        idToken: text('id_token'),
        accessTokenExpiresAt: time('access_expires'),
        refreshTokenExpiresAt: time('refresh_expires'),
        scope: text('scope'),
        password: text('password'),
        createdAt: created(),
        updatedAt: time('updated_at').notNull()
    },
    (t) => [index().on(t.userId)]
)
export const verification = pgTable(
    'verification',
    {
        id: text('id').primaryKey(),
        identifier: text('identifier').notNull(),
        value: text('value').notNull(),
        expiresAt: time('expires_at').notNull(),
        createdAt: created(),
        updatedAt: time('updated_at').notNull()
    },
    (t) => [index().on(t.identifier)]
)
export const role = pgEnum('membership_role', ['owner', 'admin', 'agent', 'customer'])
export const status = pgEnum('ticket_status', ['open', 'pending', 'resolved'])
export const priority = pgEnum('ticket_priority', ['low', 'normal', 'high', 'urgent'])
export const workspaces = pgTable('workspace', {
    id: id(),
    name: text('name').notNull(),
    portalOpen: boolean('portal_open').notNull().default(true),
    createdAt: created()
})
const workspace = () =>
    uuid('workspace_id')
        .notNull()
        .references(() => workspaces.id, { onDelete: 'cascade' })
export const members = pgTable(
    'member',
    {
        workspaceId: workspace(),
        userId: accountUser('user_id'),
        role: role('role').notNull(),
        active: boolean('active').notNull().default(true),
        joinedAt: created()
    },
    (t) => [primaryKey({ columns: [t.workspaceId, t.userId] }), index().on(t.userId)]
)
export const invites = pgTable('invitation', {
    id: id(),
    workspaceId: workspace(),
    email: text('email').notNull(),
    role: role('role').notNull(),
    digest: text('digest').notNull().unique(),
    expiresAt: time('expires_at').notNull()
})
export const tickets = pgTable(
    'ticket',
    {
        id: id(),
        number: serial('number').notNull().unique(),
        workspaceId: workspace(),
        requesterId: accountUser('requester_id'),
        assigneeId: text('assignee_id'),
        subject: text('subject').notNull(),
        status: status('status').notNull().default('open'),
        priority: priority('priority').notNull().default('normal'),
        category: text('category').notNull().default('General'),
        tags: text('tags').array().notNull().default([]),
        createdAt: created(),
        updatedAt: time('updated_at').notNull().defaultNow(),
        firstReplyAt: time('first_reply_at'),
        resolvedAt: time('resolved_at')
    },
    (t) => [
        index().on(t.workspaceId, t.updatedAt),
        foreignKey({ columns: [t.workspaceId, t.assigneeId], foreignColumns: [members.workspaceId, members.userId] }),
        foreignKey({ columns: [t.workspaceId, t.requesterId], foreignColumns: [members.workspaceId, members.userId] })
    ]
)
export const entries = pgTable(
    'ticket_entry',
    {
        id: id(),
        ticketId: uuid('ticket_id')
            .notNull()
            .references(() => tickets.id, { onDelete: 'cascade' }),
        authorId: accountUser('author_id'),
        kind: text('kind', { enum: ['reply', 'note', 'change'] }).notNull(),
        body: text('body').notNull(),
        createdAt: created()
    },
    (t) => [index().on(t.ticketId, t.createdAt)]
)
export const notices = pgTable(
    'notification',
    {
        id: id(),
        workspaceId: workspace(),
        userId: accountUser('user_id'),
        ticketId: uuid('ticket_id')
            .notNull()
            .references(() => tickets.id, { onDelete: 'cascade' }),
        title: text('title').notNull(),
        read: boolean('read').notNull().default(false),
        createdAt: created()
    },
    (t) => [index().on(t.workspaceId, t.userId, t.createdAt)]
)
export const hooks = pgTable('webhook', {
    id: id(),
    workspaceId: workspace(),
    url: text('url').notNull(),
    secret: text('secret').notNull(),
    createdAt: created()
})
export const deliveries = pgTable(
    'webhook_delivery',
    {
        id: id(),
        hookId: uuid('hook_id')
            .notNull()
            .references(() => hooks.id, { onDelete: 'cascade' }),
        body: text('body').notNull(),
        attempts: integer('attempts').notNull().default(0),
        state: text('state', { enum: ['pending', 'delivered', 'failed'] })
            .notNull()
            .default('pending'),
        nextAt: time('next_at').notNull().defaultNow(),
        createdAt: created()
    },
    (t) => [index().on(t.state, t.nextAt)]
)
