import type { SubmitEvent } from 'react'

export function submitForm(submit: (form: FormData) => void) {
    return (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault()
        submit(new FormData(event.currentTarget))
    }
}

export function formText(form: FormData, key: string) {
    const value = form.get(key)
    return typeof value === 'string' ? value : ''
}
