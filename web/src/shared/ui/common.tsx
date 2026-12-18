import { ArrowUpRight, AudioLines, Inbox, LoaderCircle, type LucideIcon, Moon, Sun } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { Button } from './button'

export const panel = 'min-w-0 rounded-[13px] border border-line bg-paper shadow-panel'
export const formPanel = `${panel} p-[clamp(18px,2.2vw,30px)]`
export const formStack = 'flex flex-col gap-4.5'
export const inlineForm = 'flex flex-wrap items-end gap-3 [&>label:first-child]:min-w-40 [&>label:first-child]:flex-1'
export const listRow = 'flex items-center gap-3 border-b border-line py-3.5 last:border-0'
export const textLink = 'inline-flex items-center gap-1.5 text-ui font-bold text-accent hover:underline'
export const tabs = 'flex gap-0.75 rounded-[10px] border border-line bg-soft p-1'
export const tabButton =
    'flex-1 rounded-md text-ui font-[680] text-muted aria-pressed:bg-paper aria-pressed:text-ink aria-pressed:shadow-sm'
export const glyph =
    'mb-5.25 grid size-12 place-items-center rounded-[14px] border border-accent/14 bg-tint text-accent'

export function Brand({ compact = false }: { compact?: boolean }) {
    return (
        <span
            className={`inline-flex items-center gap-2.5 font-brand font-[750] leading-none tracking-[-1.45px] ${compact ? 'text-[22px]' : 'text-[25px]'}`}
        >
            <span
                className={`grid place-items-center rounded-[9px] bg-[#6843d7] text-white ${compact ? 'size-7.5' : 'size-8.5'}`}
            >
                <AudioLines size={22} strokeWidth={2.7} />
            </span>
            RelayDesk
        </span>
    )
}

export function Theme({ outlined = false }: { outlined?: boolean }) {
    function toggleTheme() {
        const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
        document.documentElement.dataset.theme = theme
        localStorage.setItem('relay-theme', theme)
    }
    return (
        <Button
            variant={outlined ? 'outline' : 'ghost'}
            className={outlined ? 'rounded-full!' : ''}
            size='icon'
            title='Toggle theme'
            aria-label='Toggle theme'
            onClick={toggleTheme}
        >
            <Sun className='hidden dark:block' />
            <Moon className='dark:hidden' />
        </Button>
    )
}

export function ErrorLine({ error }: { error: unknown }) {
    if (!error) return null
    return (
        <p className='rounded-lg bg-danger/9 px-3 py-2.5 text-ui wrap-anywhere text-danger' role='alert'>
            {error instanceof Error ? error.message : 'Request failed'}
        </p>
    )
}

export function Success({ children }: { children: ReactNode }) {
    return (
        <small className='block text-success' role='status'>
            {children}
        </small>
    )
}

export function Loading() {
    return (
        <div className='flex items-center justify-center gap-2.5 p-9 text-muted' role='status'>
            <LoaderCircle size={19} className='motion-safe:animate-spin' /> Loading…
        </div>
    )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
    return (
        <div className='flex min-h-60 flex-col items-center justify-center px-5 py-9 text-center'>
            <span className='mb-4 grid size-12.5 place-items-center rounded-[15px] bg-tint text-accent'>
                <Inbox size={25} />
            </span>
            <h3>{title}</h3>
            {children && <p className='mt-1.75 max-w-87.5 text-ui text-muted'>{children}</p>}
        </div>
    )
}

export function Avatar({ name }: { name: string }) {
    return <span className='grid size-8 shrink-0 place-items-center font-bold'>{name.slice(0, 1)}</span>
}

export function RowText({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div className='min-w-0 flex-1 wrap-anywhere'>
            <strong>{title}</strong>
            <small className='block'>{children}</small>
        </div>
    )
}

type FieldProps = ComponentProps<'input'> & { label: string }

export function Field({ label, children, ...props }: FieldProps) {
    return (
        // biome-ignore lint/a11y/noLabelWithoutControl: the label wraps the supplied control or the default input.
        <label className='flex min-w-0 flex-col gap-1.75'>
            <span className='text-ui font-bold'>{label}</span>
            {children ?? <input {...props} />}
        </label>
    )
}

type HeadingProps = { title: string; description?: string; children?: ReactNode }

export function Heading({ title, description, children }: HeadingProps) {
    return (
        <header className='mb-6.5 flex items-center justify-between gap-4.5 mobile:flex-wrap mobile:items-start mobile:gap-3'>
            <div className='min-w-0'>
                <h1 className='text-[clamp(26px,2.65vw,40px)] font-[760] leading-[1.17] wrap-anywhere'>{title}</h1>
                {description && <p className='mt-1.75 text-muted'>{description}</p>}
            </div>
            {children}
        </header>
    )
}

export function FormPanel({ title, icon: Icon, children }: { title: string; icon?: LucideIcon; children: ReactNode }) {
    return (
        <section className={formPanel}>
            <h3 className='mb-4.5 flex items-center gap-2.25'>
                {Icon && <Icon className='w-4.5 text-accent' />}
                {title}
            </h3>
            {children}
        </section>
    )
}

export function PortalLink({ id }: { id: string }) {
    return (
        <a className={textLink} href={`/join?portal=${id}`} target='_blank' rel='noreferrer'>
            Customer portal <ArrowUpRight size={15} />
        </a>
    )
}
