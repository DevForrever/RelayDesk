import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
export function cn(...values: ClassValue[]) {
    return twMerge(clsx(values))
}

export function formText(form: FormData, key: string) {
    const value = form.get(key)
    return typeof value === 'string' ? value : ''
}
