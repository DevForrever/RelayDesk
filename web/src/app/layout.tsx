import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import '@fontsource-variable/manrope'
import '@fontsource-variable/dm-sans'
import './globals.css'
import { Providers } from './providers'

export const metadata: Metadata = {
    title: 'RelayDesk — Support workspace',
    description: 'Tickets, conversations and support analytics in one workspace.',
    referrer: 'no-referrer'
}
export default function Layout({ children }: { children: ReactNode }) {
    return (
        <html lang='en'>
            <body>
                <Providers>{children}</Providers>
            </body>
        </html>
    )
}
