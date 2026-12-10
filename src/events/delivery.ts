import { BadRequestException } from '@nestjs/common'
import { createHmac } from 'node:crypto'
import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import { isIP } from 'node:net'
import ipaddr from 'ipaddr.js'

export async function destination(raw: string) {
    const url = new URL(raw)
    if (url.protocol !== 'https:' || url.username || url.password || url.hash || (url.port && url.port !== '443'))
        throw new BadRequestException('Use a public HTTPS endpoint on port 443')
    const host = url.hostname.replace(/^\[|\]$/g, '')
    const ips = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true }).catch(() => [])
    if (!ips.length || ips.some((ip) => ipaddr.process(ip.address).range() !== 'unicast'))
        throw new BadRequestException('Endpoint must resolve to a public address')
    return { url, ip: ips[0] }
}
export async function deliver(raw: string, body: string, id: string, secret: string) {
    const { url, ip } = await destination(raw)
    const timestamp = String(Math.floor(Date.now() / 1000))
    const signature = createHmac('sha256', secret)
        .update(timestamp + '.' + body)
        .digest('hex')
    await new Promise<void>((resolve, reject) => {
        const req = request(
            url,
            {
                method: 'POST',
                agent: false,
                family: ip.family,
                lookup: (_host, _opts, cb) => cb(null, ip.address, ip.family),
                signal: AbortSignal.timeout(6000),
                headers: {
                    'content-type': 'application/json',
                    'x-relaydesk-id': id,
                    'x-relaydesk-timestamp': timestamp,
                    'x-relaydesk-signature': signature
                }
            },
            (res) => {
                const ok = res.statusCode && res.statusCode >= 200 && res.statusCode < 300
                res.destroy()
                if (ok) resolve()
                else reject(new Error('Endpoint rejected delivery'))
            }
        )
        req.on('error', reject)
        req.end(body)
    })
}
