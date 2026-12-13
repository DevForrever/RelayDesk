import 'reflect-metadata'
import { StandardSchemaValidationPipe } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { toNodeHandler } from 'better-auth/node'
import type { NextFunction, Request, Response } from 'express'
import { AppModule } from './app.module.js'
import { auth, config } from './identity/auth.js'

const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false })
const express = app.getHttpAdapter().getInstance()
if (process.env.TRUSTED_PROXY_CIDRS)
    express.set(
        'trust proxy',
        process.env.TRUSTED_PROXY_CIDRS.split(',').map((cidr) => cidr.trim())
    )
app.enableShutdownHooks()
app.enableCors({ origin: config.WEB_ORIGIN, credentials: true })
app.use((req: Request, res: Response, next: NextFunction) => {
    // Express resolves req.ip against the configured proxy chain. Overwrite any client-supplied value.
    req.headers['x-relaydesk-client-ip'] = req.ip || req.socket.remoteAddress
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('Cache-Control', 'no-store')
    if (
        !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
        req.headers.origin &&
        req.headers.origin !== config.WEB_ORIGIN
    ) {
        res.status(403).json({ message: 'Untrusted origin' })
        return
    }

    next()
})
app.getHttpAdapter().getInstance().all('/api/auth/*path', toNodeHandler(auth))
app.useBodyParser('json', { limit: '64kb' })
app.useGlobalPipes(new StandardSchemaValidationPipe())
await app.listen(Number(process.env.PORT ?? 4100), '0.0.0.0')
