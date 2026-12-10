// Run against the dedicated, ephemeral Compose test database.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { spawn } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import pg from 'pg'
import { SMTPServer } from 'smtp-server'
import { chromium } from '@playwright/test'

const requireWeb = createRequire(new URL('../web/package.json', import.meta.url))
const { io } = requireWeb('socket.io-client')
const apiOrigin = 'http://localhost:4128',
    webOrigin = 'http://localhost:3128'
const password = randomBytes(20).toString('hex')
const run = randomUUID()
const inbox = new Map()
const children = []
const dbUrl = new URL('postgresql://relaydesk@127.0.0.1:55438/relaydesk_test')
dbUrl.password = process.env.POSTGRES_PASSWORD ?? ''
const smtp = new SMTPServer({
    disabledCommands: ['AUTH', 'STARTTLS'],
    authOptional: true,
    onData(stream, session, done) {
        let raw = ''
        stream.setEncoding('utf8')
        stream.on('data', (chunk) => (raw += chunk))
        stream.on('end', () => {
            inbox.set(session.envelope.rcptTo[0].address, raw.replace(/=\r?\n/g, '').replaceAll('=3D', '='))
            done()
        })
    }
})
const env = {
    ...process.env,
    NODE_ENV: 'development',
    PORT: '4128',
    DATABASE_URL: dbUrl.href,
    DIRECT_DATABASE_URL: dbUrl.href,
    BETTER_AUTH_URL: apiOrigin,
    BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
    WEB_ORIGIN: webOrigin,
    SMTP_URL: 'smtp://127.0.0.1:25287',
    MAIL_FROM: 'relaydesk@example.test',
    NEXT_PUBLIC_API_ORIGIN: apiOrigin,
    NEXT_TELEMETRY_DISABLED: '1'
}
function server(args, cwd = process.cwd()) {
    const child = spawn(process.execPath, args, { cwd, env, stdio: 'ignore' })
    children.push(child)
    return child
}
async function ready(url, child) {
    for (let i = 0; i < 150; i++) {
        if (child.exitCode !== null) throw Error('Test server exited with ' + child.exitCode)
        try {
            if ((await fetch(url)).ok) return
        } catch {
            /* Startup can take several seconds. */
        }
        await delay(200)
    }
    throw Error('Test service did not become ready at ' + url)
}
before(async () => {
    await once(smtp.listen(25287, '127.0.0.1'), 'listening')
    const migration = server(['dist/db/migrate.js'])
    assert.equal((await once(migration, 'exit'))[0], 0)
    await ready(apiOrigin + '/health', server(['dist/main.js']))
})
after(async () => {
    for (const child of children.reverse())
        if (child.exitCode === null && child.signalCode === null) {
            const exit = once(child, 'exit')
            child.kill('SIGTERM')
            await exit
        }
    await new Promise((resolve) => smtp.close(resolve))
})
function account(label) {
    return { name: label, email: label + '-' + run + '@example.test', cookie: '', id: '' }
}
async function call(actor, method, path, body, expected = 200, retry = true) {
    const response = await fetch(apiOrigin + '/api' + path, {
        method,
        headers: {
            Origin: webOrigin,
            'content-type': 'application/json',
            ...(actor?.cookie && { Cookie: actor.cookie })
        },
        body: body === undefined ? undefined : JSON.stringify(body)
    })
    if (response.status === 429 && retry) {
        const seconds = Number(response.headers.get('retry-after') || response.headers.get('x-retry-after') || 10)
        await delay(1000 * (seconds + 1))
        return call(actor, method, path, body, expected, false)
    }
    const payload = await response.json()
    assert.equal(
        response.status,
        expected,
        method + ' ' + path + ' (' + String(payload?.message ?? 'unexpected response') + ')'
    )
    const cookies = response.headers.getSetCookie()
    if (actor && cookies.length) actor.cookie = cookies.map((c) => c.split(';')[0]).join('; ')
    return payload
}
function mailLink(actor) {
    const text = inbox.get(actor.email)
    assert.ok(text, 'expected an email')
    const url = text.match(/https?:\/\/[^\s<>]+/g)?.at(-1)
    assert.ok(url)
    return url
}
async function register(actor) {
    const res = await call(
        actor,
        'POST',
        '/auth/sign-up/email',
        { name: actor.name, email: actor.email, password },
        200
    )
    actor.id = res.user.id
    const verify = await fetch(mailLink(actor), { redirect: 'manual' })
    assert.ok([200, 302].includes(verify.status))
    await call(actor, 'POST', '/auth/sign-in/email', { email: actor.email, password })
    assert.ok(actor.cookie)
    return actor
}
void test('Workspace membership, private threads, search, analytics, WebSocket notifications and recovery', async () => {
    const owner = await register(account('owner')),
        agent = await register(account('agent')),
        customer = await register(account('customer')),
        other = await register(account('other'))
    const { id } = await call(owner, 'POST', '/workspaces', { name: 'Scenario ' + run }, 201)
    const path = '/workspaces/' + id
    await call(other, 'GET', path + '/tickets', undefined, 404)
    const otherSpace = await call(other, 'POST', '/workspaces', { name: 'Isolation ' + run }, 201)
    const invite = await call(owner, 'POST', path + '/invitations', { email: agent.email, role: 'agent' }, 201)
    const token = new URLSearchParams(new URL(invite.url).hash.slice(1)).get('invite')
    await call(other, 'POST', '/workspaces/accept', { token }, 404)
    await call(agent, 'POST', '/workspaces/accept', { token }, 201)
    await call(agent, 'POST', '/workspaces/accept', { token }, 404)
    await call(owner, 'PATCH', path, { portalOpen: false })
    await call(customer, 'POST', path + '/join', {}, 404)
    await call(owner, 'PATCH', path, { portalOpen: true })
    await call(customer, 'POST', path + '/join', {}, 201)
    const c2 = await register(account('second'))
    await call(c2, 'POST', path + '/join', {}, 201)
    await call(customer, 'GET', path + '/members', undefined, 403)
    await call(agent, 'POST', path + '/invitations', { email: other.email, role: 'admin' }, 403)
    const socket = io(apiOrigin, {
        transports: ['websocket'],
        extraHeaders: { Origin: webOrigin, Cookie: agent.cookie },
        reconnection: false,
        timeout: 5000
    })
    try {
        await once(socket, 'connect', { signal: AbortSignal.timeout(6000) })
        const changed = once(socket, 'refresh', { signal: AbortSignal.timeout(6000) })
        const ticket = await call(
            customer,
            'POST',
            path + '/tickets',
            { subject: 'Invoice ' + run, body: 'Please check this invoice.', category: 'Billing' },
            201
        )
        await changed
        const t = path + '/tickets/' + ticket.id
        await call(other, 'GET', '/workspaces/' + otherSpace.id + '/tickets/' + ticket.id, undefined, 404)
        await call(c2, 'GET', t, undefined, 404)
        await call(customer, 'PATCH', t, { status: 'resolved' }, 403)
        await call(agent, 'PATCH', t, { assigneeId: other.id }, 400)
        await call(agent, 'PATCH', t, { assigneeId: agent.id, priority: 'high', tags: ['finance'], status: 'pending' })
        await call(agent, 'POST', t + '/messages', { kind: 'note', body: 'Staff only' }, 201)
        await call(customer, 'POST', t + '/messages', { kind: 'note', body: 'Hidden' }, 403)
        await call(agent, 'POST', t + '/messages', { body: 'Invoice checked' }, 201)
        await call(agent, 'PATCH', t, { status: 'resolved' })
        const visible = await call(customer, 'GET', t)
        assert.deepEqual(
            visible.entries.map((m) => m.body),
            ['Please check this invoice.', 'Invoice checked']
        )
        assert.equal(visible.status, 'resolved')
        assert.ok((await call(agent, 'GET', t)).entries.some((m) => m.kind === 'change'))
        assert.equal(
            (
                await call(
                    owner,
                    'GET',
                    path + '/tickets?q=Invoice&status=resolved&priority=high&category=Billing&tag=finance&sort=priority'
                )
            ).total,
            1
        )
        assert.equal((await call(c2, 'GET', path + '/tickets')).total, 0)
        const report = await call(owner, 'GET', path + '/analytics')
        assert.equal(report.total, 1)
        assert.equal(report.resolved, 1)
        assert.equal(report.trend.length, 14)
        assert.ok(report.responseMinutes >= 0 && report.responseMinutes !== null)
        assert.ok(report.resolutionMinutes !== null)
        const notices = await call(customer, 'GET', path + '/notifications')
        assert.ok(notices.length)
        assert.ok(!notices.some((n) => n.title.includes('note')))
        const legacyTitle = 'Новый ответ · ' + ticket.subject
        const connection = new pg.Client({ connectionString: dbUrl.href })
        await connection.connect()
        try {
            const inserted = await connection.query(
                'insert into notification(workspace_id,user_id,ticket_id,title) values ($1,$2,$3,$4) returning id',
                [id, customer.id, ticket.id, legacyTitle]
            )
            const legacyId = inserted.rows[0].id
            const visible = (await call(customer, 'GET', path + '/notifications')).find(
                (notice) => notice.id === legacyId
            )
            assert.equal(visible.title, 'New reply · ' + ticket.subject)
            const stored = await connection.query('select title from notification where id=$1', [legacyId])
            assert.equal(stored.rows[0].title, legacyTitle)
        } finally {
            await connection.end()
        }
        await call(customer, 'PATCH', path + '/notifications/read', {})
        assert.ok((await call(customer, 'GET', path + '/notifications')).every((n) => n.read))
        await call(owner, 'POST', path + '/webhooks', { url: 'https://127.0.0.1/' }, 400)
        await call(agent, 'GET', path + '/webhooks', undefined, 403)
        await call(owner, 'PATCH', path + '/members/' + agent.id, { role: 'customer' })
        await call(agent, 'GET', t, undefined, 404)
        await call(owner, 'DELETE', path + '/members/' + agent.id)
        await call(agent, 'POST', path + '/join', {}, 403)
        assert.equal((await call(agent, 'GET', '/workspaces')).length, 0)
    } finally {
        socket.disconnect()
    }
    await call(customer, 'POST', '/auth/update-user', { name: 'Updated customer' })
    assert.equal((await call(customer, 'GET', '/auth/get-session')).user.name, 'Updated customer')
    await call(customer, 'POST', '/auth/request-password-reset', {
        email: customer.email,
        redirectTo: webOrigin + '/reset'
    })
    const redirect = await fetch(mailLink(customer), { redirect: 'manual' })
    const recovery = new URL(redirect.headers.get('location')).searchParams.get('token')
    assert.ok(recovery)
    await call(customer, 'POST', '/auth/reset-password', { token: recovery, newPassword: password + 'changed' })
    await call(customer, 'POST', '/auth/sign-in/email', { email: customer.email, password: password + 'changed' })
    await call(customer, 'POST', '/auth/sign-out', {})
    await call(customer, 'GET', '/workspaces', undefined, 401)
})
void test('Browser registration, verification, workspace, ticket, theme and mobile navigation', async () => {
    const web = server(
        [requireWeb.resolve('next/dist/bin/next'), 'dev', '-p', '3128'],
        fileURLToPath(new URL('../web/', import.meta.url))
    )
    await ready(webOrigin, web)
    const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined, headless: true })
    try {
        const page = await browser.newPage({ viewport: { width: 1440, height: 940 } })
        page.setDefaultTimeout(12000)
        const actor = account('browser')
        await page.goto(webOrigin)
        assert.equal(await page.locator('html').getAttribute('lang'), 'en')
        await page.getByRole('button', { name: 'Sign up', exact: true }).click()
        await page.getByRole('heading', { name: 'Create your account' }).waitFor()
        await page.getByLabel('Name', { exact: true }).fill(actor.name)
        await page.getByLabel('Work email').fill(actor.email)
        await page.getByLabel('Password', { exact: true }).fill(password)
        await page.getByRole('button', { name: 'Create account' }).click()
        await page.getByText('Check your email and follow the link to verify your address.').waitFor()
        await page.goto(mailLink(actor))
        await page.getByLabel('Company name').fill('Browser ' + run)
        await page.getByRole('button', { name: 'Create workspace', exact: true }).click()
        await page.getByRole('link', { name: 'Create ticket' }).click()
        await page.getByLabel('Subject', { exact: true }).fill('Browser ticket')
        await page.getByLabel('Message', { exact: true }).fill('Browser message')
        await page.getByRole('button', { name: 'Create ticket' }).click()
        await page.getByRole('heading', { name: 'Browser ticket' }).waitFor()
        await page.getByRole('button', { name: 'Toggle theme' }).click()
        assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
        await page.setViewportSize({ width: 375, height: 812 })
        await page.getByRole('button', { name: 'Open menu' }).click()
        await page.getByRole('link', { name: 'Analytics' }).click()
        await page.getByRole('heading', { name: 'Ticket activity' }).waitFor()
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        const workspace = new URL(page.url()).searchParams.get('w')
        assert.ok(workspace)
        await page.getByRole('button', { name: 'Open menu' }).click()
        await page.getByRole('link', { name: 'Tickets', exact: true }).click()
        const portalSession = await browser.newContext()
        const portal = await portalSession.newPage()
        await portal.goto(webOrigin + '/join?portal=' + workspace)
        const client = account('portal')
        await portal.getByRole('button', { name: 'Sign up', exact: true }).click()
        await portal.getByLabel('Name', { exact: true }).fill(client.name)
        await portal.getByLabel('Work email').fill(client.email)
        await portal.getByLabel('Password', { exact: true }).fill(password)
        // Each test identity shares one loopback IP and Better Auth's ten-second signup window.
        await delay(11000)
        await portal.getByRole('button', { name: 'Create account' }).click()
        await portal.getByText('Check your email and follow the link to verify your address.').waitFor()
        const verified = await portalSession.newPage()
        await verified.goto(mailLink(client))
        await verified.getByRole('button', { name: 'Continue', exact: true }).click()
        await verified.getByRole('heading', { name: 'My tickets' }).waitFor()
        await verified.getByRole('link', { name: 'Create ticket' }).click()
        await verified.getByLabel('Subject', { exact: true }).fill('Live customer ticket')
        await verified.getByLabel('Message', { exact: true }).fill('Please check my request.')
        await verified.getByRole('button', { name: 'Create ticket' }).click()
        await page.getByText('Live customer ticket', { exact: true }).click()
        await page.getByRole('button', { name: 'Internal note', exact: true }).click()
        await page.getByLabel('Message body').fill('Internal browser note')
        await page.getByRole('button', { name: 'Send' }).click()
        await page.getByText('Internal browser note', { exact: true }).waitFor()
        await page.getByRole('button', { name: 'Reply', exact: true }).click()
        await page.getByLabel('Message body').fill('Support replied')
        await page.getByRole('button', { name: 'Send' }).click()
        await verified.getByText('Support replied', { exact: true }).waitFor()
        assert.equal(await verified.getByText('Internal browser note', { exact: true }).count(), 0)
        await portalSession.close()
    } finally {
        await browser.close()
    }
})
