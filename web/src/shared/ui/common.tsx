import { ArrowUpRight, AudioLines, Inbox, LoaderCircle, Moon, Sun } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from './button'

export function Brand() {
    return (
        <span className='brand'>
            <span className='brand-mark inline-grid size-8.5 place-items-center rounded-[9px] bg-[#6843d7] text-white'>
                <AudioLines size={22} strokeWidth={2.7} />
            </span>
            RelayDesk
        </span>
    )
}

export function Theme() {
    function toggleTheme() {
        const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
        document.documentElement.dataset.theme = theme
        localStorage.setItem('relay-theme', theme)
    }
    return (
        <Button
            type='button'
            variant='ghost'
            size='icon'
            title='Toggle theme'
            aria-label='Toggle theme'
            onClick={toggleTheme}
        >
            <Sun className='sun' />
            <Moon className='moon' />
        </Button>
    )
}

export function ErrorLine({ error }: { error: unknown }) {
    return error ? (
        <p className='error' role='alert'>
            {error instanceof Error ? error.message : 'Request failed'}
        </p>
    ) : null
}

export function Loading() {
    return (
        <div className='flex items-center justify-center gap-2.5 p-9 text-(--muted)' role='status'>
            <LoaderCircle size={19} className='motion-safe:animate-spin' /> Loading…
        </div>
    )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
    return (
        <div className='flex min-h-60 flex-col items-center justify-center px-5 py-9 text-center'>
            <span className='empty-icon'>
                <Inbox size={25} />
            </span>
            <h3>{title}</h3>
            {children && <p className='mt-1.75 max-w-87.5 text-[13px] text-(--muted)'>{children}</p>}
        </div>
    )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
    return (
        // biome-ignore lint/a11y/noLabelWithoutControl: the nested form control is supplied by the caller.
        <label className='field flex flex-col gap-1.75'>
            <span className='field-name'>{label}</span>
            {children}
        </label>
    )
}

export function Heading({
    title,
    description,
    children
}: {
    title: string
    description?: string
    children?: ReactNode
}) {
    return (
        <header className='heading'>
            <div>
                <h1>{title}</h1>
                {description && <p>{description}</p>}
            </div>
            {children}
        </header>
    )
}

export function PortalLink({ id }: { id: string }) {
    return (
        <a className='text-link' href={`/join?portal=${id}`} target='_blank' rel='noreferrer'>
            Customer portal <ArrowUpRight size={15} />
        </a>
    )
}
