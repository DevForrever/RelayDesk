import type { OnGatewayInit } from '@nestjs/websockets'
import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets'
import { fromNodeHeaders } from 'better-auth/node'
import type { Server } from 'socket.io'
import { auth, config } from '../identity/auth.js'

@WebSocketGateway({
    transports: ['websocket'],
    allowRequest: (req: { headers: { origin?: string } }, callback: (error: string | null, allowed: boolean) => void) =>
        callback(null, req.headers.origin === config.WEB_ORIGIN)
})
export class EventsGateway implements OnGatewayInit {
    @WebSocketServer() server!: Server
    afterInit(server: Server) {
        server.use(async (socket, next) => {
            try {
                const session = await auth.api.getSession({ headers: fromNodeHeaders(socket.handshake.headers) })
                if (!session) return next(new Error('Sign in required'))
                await socket.join(session.user.id)
                const timer = setTimeout(
                    () => socket.disconnect(true),
                    Math.min(session.session.expiresAt.getTime() - Date.now(), 2147483647)
                )
                socket.on('disconnect', () => clearTimeout(timer))
                next()
            } catch {
                next(new Error('Session unavailable'))
            }
        })
    }

    refresh(ids: string[], resource: 'tickets' | 'membership' = 'tickets') {
        if (ids.length) this.server.to(ids).emit('refresh', resource)
    }
}
