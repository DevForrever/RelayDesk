'use client'
import type { ReactNode } from 'react'
import { ArrowUpRight, AudioLines, Inbox, LoaderCircle, Moon, Sun } from 'lucide-react'
import { create } from 'zustand'
import { Button } from './button'
import { errorText } from '../api'
export function Brand() {
    return (
        <span className='brand'>
            <span className='brand-mark'>
                <AudioLines size={22} strokeWidth={2.7} />
            </span>
            RelayDesk
        </span>
    )
}
export const useTheme = create<{ dark: boolean; set: (dark: boolean) => void }>((set) => ({
    dark: false,
    set: (dark) => {
        document.documentElement.dataset.theme = dark ? 'dark' : 'light'
        localStorage.setItem('relay-theme', dark ? 'dark' : 'light')
        set({ dark })
    }
}))
export function Theme() {
    const { dark, set } = useTheme()
    return (
        <Button
            type='button'
            variant='ghost'
            size='icon'
            title='Toggle theme'
            aria-label='Toggle theme'
            onClick={() => set(!dark)}
        >
            {dark ? <Sun /> : <Moon />}
        </Button>
    )
}
export function ErrorLine({ error }: { error: unknown }) {
    return error ? (
        <p className='error' role='alert'>
            {errorText(error)}
        </p>
    ) : null
}
export function Loading() {
    return (
        <div className='loading' role='status'>
            <LoaderCircle size={19} className='animate-spin' /> Loading…
        </div>
    )
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
    return (
        <div className='empty'>
            <span className='empty-icon'>
                <Inbox size={25} />
            </span>
            <h3>{title}</h3>
            {children && <p>{children}</p>}
        </div>
    )
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
    return (
        <label className='field'>
            <span>{label}</span>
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
        <a className='text-link' href={'/join?portal=' + id} target='_blank' rel='noreferrer'>
            Customer portal <ArrowUpRight size={15} />
        </a>
    )
}
