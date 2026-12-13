'use client'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowRight, Eye, EyeOff, Headphones, Mail } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import type { Session } from '@/entities/desk'
import { saveJoin } from '@/entities/join'
import { api } from '@/shared/api'
import { Button } from '@/shared/ui/button'
import { Brand, ErrorLine, Field, Theme } from '@/shared/ui/common'
import { formText, submitForm } from '@/shared/utils'

type Mode = 'login' | 'register' | 'forgot' | 'reset'
const captions = {
    login: ['Welcome back', 'Sign in to your workspace.', 'Sign in'],
    register: ['Create your account', 'Get started with RelayDesk.', 'Create account'],
    forgot: ['Reset your password', 'We’ll send a reset link to your work email.', 'Send reset link'],
    reset: ['New password', 'Use at least 10 characters.', 'Save password']
}

export function AuthView({ join = false, reset = false }: { join?: boolean; reset?: boolean }) {
    const router = useRouter()
    const [mode, setMode] = useState<Mode>(reset ? 'reset' : 'login')
    const [show, setShow] = useState(false)
    const [notice, setNotice] = useState('')
    const session = useQuery({ queryKey: ['session'], queryFn: () => api<Session | null>('/auth/get-session') })
    const [ready, setReady] = useState(false)
    useEffect(() => {
        if (join) saveJoin(new URL(location.href))
        setReady(true)
    }, [join])
    useEffect(() => {
        if (ready && session.data?.user && !reset) router.replace('/desk')
    }, [ready, session.data, reset, router])
    const mutation = useMutation({
        mutationFn: async (form: FormData) => {
            const email = formText(form, 'email').trim()
            const password = formText(form, 'password')
            if (mode === 'forgot') {
                await api('/auth/request-password-reset', 'POST', { email, redirectTo: `${location.origin}/reset` })
                setNotice('If an account exists for this email, you will receive a reset link.')
                return
            }
            if (mode === 'reset') {
                await api('/auth/reset-password', 'POST', {
                    token: new URLSearchParams(location.search).get('token'),
                    newPassword: password
                })
                setMode('login')
                setNotice('Password updated. Sign in with your new password.')
                return
            }
            const { token } = await api<{ token: string | null }>(
                mode === 'register' ? '/auth/sign-up/email' : '/auth/sign-in/email',
                'POST',
                {
                    email,
                    password,
                    ...(mode === 'register' && { name: formText(form, 'name') }),
                    callbackURL: `${location.origin}/desk`
                }
            )
            if (mode === 'register' && !token) {
                setNotice('Check your email and follow the link to verify your address.')
                return
            }
            window.location.assign('/desk')
        }
    })
    function switchMode(value: Mode) {
        setMode(value)
        mutation.reset()
        setNotice('')
        setShow(false)
    }
    const [title, description, action] = captions[mode]
    return (
        <main className='auth-page'>
            <section className='auth-side'>
                <header className='auth-header flex items-center justify-between'>
                    <Brand />
                    <Theme />
                </header>
                <div className='auth-center' inert={!ready}>
                    <div className='auth-glyph'>
                        <Headphones size={25} />
                    </div>
                    <h1>{title}</h1>
                    <p className='auth-sub'>{join ? 'Sign in to join this workspace.' : description}</p>
                    {(mode === 'login' || mode === 'register') && (
                        <div className='tabs auth-tabs mb-6.5'>
                            <button
                                type='button'
                                disabled={!ready || mutation.isPending}
                                aria-pressed={mode === 'login'}
                                onClick={() => switchMode('login')}
                            >
                                Sign in
                            </button>
                            <button
                                type='button'
                                disabled={!ready || mutation.isPending}
                                aria-pressed={mode === 'register'}
                                onClick={() => switchMode('register')}
                            >
                                Sign up
                            </button>
                        </div>
                    )}
                    <form method='post' key={mode} onSubmit={submitForm(mutation.mutate)} className='form-stack'>
                        {mode === 'register' && (
                            <Field label='Name'>
                                <input
                                    name='name'
                                    required
                                    maxLength={80}
                                    autoComplete='name'
                                    placeholder='Your name'
                                />
                            </Field>
                        )}
                        {mode !== 'reset' && (
                            <Field label='Work email'>
                                <span className='input-icon relative flex items-center'>
                                    <Mail size={17} />
                                    <input
                                        required
                                        name='email'
                                        type='email'
                                        autoComplete='email'
                                        placeholder='you@company.com'
                                    />
                                </span>
                            </Field>
                        )}
                        {mode !== 'forgot' && (
                            <div>
                                <div className='field-label mb-1.75 flex items-center justify-between'>
                                    <label htmlFor='auth-password'>Password</label>
                                    {mode === 'login' && (
                                        <button
                                            type='button'
                                            className='text-link'
                                            onClick={() => switchMode('forgot')}
                                        >
                                            Forgot password?
                                        </button>
                                    )}
                                </div>
                                <div className='password relative flex items-center'>
                                    <input
                                        id='auth-password'
                                        required
                                        name='password'
                                        type={show ? 'text' : 'password'}
                                        minLength={mode === 'login' ? 1 : 10}
                                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                                        placeholder={
                                            mode === 'login' ? 'Enter your password' : 'At least 10 characters'
                                        }
                                    />
                                    <button
                                        type='button'
                                        className='absolute right-1.5 grid size-8.25 place-items-center text-(--muted)'
                                        aria-label={show ? 'Hide password' : 'Show password'}
                                        onClick={() => setShow(!show)}
                                    >
                                        {show ? <EyeOff size={17} /> : <Eye size={17} />}
                                    </button>
                                </div>
                            </div>
                        )}
                        <ErrorLine error={mutation.error ?? session.error} />
                        {notice && (
                            <p role='status' className='notice'>
                                {notice}
                            </p>
                        )}
                        <Button type='submit' disabled={!ready || mutation.isPending}>
                            {action}
                            <ArrowRight className='absolute right-4.25' size={17} />
                        </Button>
                    </form>
                    {mode === 'forgot' || mode === 'reset' ? (
                        <button type='button' className='text-link mt-5' onClick={() => switchMode('login')}>
                            Back to sign in
                        </button>
                    ) : null}
                </div>
                <footer className='auth-footer flex items-center justify-between gap-3 text-[11px] text-(--muted)'>
                    <span>© RelayDesk {new Date().getFullYear()}</span>
                </footer>
            </section>
            <aside className='auth-art' aria-label='Customer support platform'>
                <div className='art-copy'>
                    <div className='mb-5 h-0.75 w-8.75 rounded-xs bg-[#c6abff]' />
                    <h2>
                        Support
                        <br />
                        on call<span className='text-[#c4a6ff]'>.</span>
                    </h2>
                    <p>
                        Your tickets, team and customers
                        <br />
                        in one workspace.
                    </p>
                </div>
            </aside>
        </main>
    )
}
