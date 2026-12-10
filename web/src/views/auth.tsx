'use client'
import { saveJoin } from '@/entities/join'
import { formText } from '@/shared/utils'
import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, Headphones, Mail } from 'lucide-react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { Brand, Theme, Field, ErrorLine } from '@/shared/ui/common'
import { Button } from '@/shared/ui/button'
import { api, read } from '@/shared/api'
import type { Session } from '@/entities/desk'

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
    const [show, setShow] = useState(false),
        [notice, setNotice] = useState('')
    const session = useQuery({ queryKey: ['session'], queryFn: () => read<Session | null>('/auth/get-session') })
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
            const email = formText(form, 'email').trim(),
                password = formText(form, 'password')
            if (mode === 'forgot') {
                await api.post('/auth/request-password-reset', { email, redirectTo: location.origin + '/reset' })
                setNotice('If an account exists for this email, you will receive a reset link.')
                return
            }
            if (mode === 'reset') {
                await api.post('/auth/reset-password', {
                    token: new URLSearchParams(location.search).get('token'),
                    newPassword: password
                })
                setMode('login')
                setNotice('Password updated. Sign in with your new password.')
                return
            }
            const { data } = await api.post<{ token: string | null }>(
                mode === 'register' ? '/auth/sign-up/email' : '/auth/sign-in/email',
                {
                    email,
                    password,
                    ...(mode === 'register' && { name: formText(form, 'name') }),
                    callbackURL: location.origin + '/desk'
                }
            )
            if (mode === 'register' && !data.token) {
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
    function submit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault()
        mutation.mutate(new FormData(e.currentTarget))
    }
    const [title, description, action] = captions[mode]
    return (
        <main className='auth-page'>
            <section className='auth-side'>
                <header className='auth-header'>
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
                        <div className='tabs auth-tabs'>
                            <button
                                disabled={!ready || mutation.isPending}
                                aria-pressed={mode === 'login'}
                                onClick={() => switchMode('login')}
                            >
                                Sign in
                            </button>
                            <button
                                disabled={!ready || mutation.isPending}
                                aria-pressed={mode === 'register'}
                                onClick={() => switchMode('register')}
                            >
                                Sign up
                            </button>
                        </div>
                    )}
                    <form method='post' key={mode} onSubmit={submit} className='form-stack'>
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
                                <span className='input-icon'>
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
                                <div className='field-label'>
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
                                <div className='password'>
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
                        <Button disabled={!ready || mutation.isPending}>
                            {action}
                            <ArrowRight size={17} />
                        </Button>
                    </form>
                    {mode === 'forgot' || mode === 'reset' ? (
                        <button className='text-link below' onClick={() => switchMode('login')}>
                            Back to sign in
                        </button>
                    ) : null}
                </div>
                <footer className='auth-footer'>
                    <span>© RelayDesk {new Date().getFullYear()}</span>
                </footer>
            </section>
            <aside className='auth-art' aria-label='Customer support platform'>
                <div className='art-copy'>
                    <div className='rule' />
                    <h2>
                        Support
                        <br />
                        on call<span>.</span>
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
