import { Suspense } from 'react'
import { Desk } from '@/views/desk'

export default function DeskPage() {
    return (
        <Suspense>
            <Desk />
        </Suspense>
    )
}
