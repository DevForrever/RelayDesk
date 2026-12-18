'use client'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowRight, Eye, EyeOff, Headphones, Mail } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { sessionQuery } from '@/entities/desk'
import { saveJoin } from '@/entities/join'
import { api } from '@/shared/api'
import { Button } from '@/shared/ui/button'
import { Brand, ErrorLine, Field, formStack, glyph, Theme, tabButton, tabs, textLink } from '@/shared/ui/common'
import { formText, submitForm } from '@/shared/utils'

const captions = {
    login: ['Welcome back', 'Sign in to your workspace.', 'Sign in'],
    register: ['Create your account', 'Get started with RelayDesk.', 'Create account'],
    forgot: ['Reset your password', 'We’ll send a reset link to your work email.', 'Send reset link'],
    reset: ['New password', 'Use at least 10 characters.', 'Save password']
}
type Mode = keyof typeof captions

export function AuthView({ join = false, reset = false }: { join?: boolean; reset?: boolean }) {
    const router = useRouter()
    const [mode, setMode] = useState<Mode>(reset ? 'reset' : 'login')
    const [show, setShow] = useState(false)
    const [notice, setNotice] = useState('')
    const [ready, setReady] = useState(false)
    const session = useQuery(sessionQuery)
    const login = mode === 'login'
    const register = mode === 'register'
    const [title, description, action] = captions[mode]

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
                switchMode('login')
                setNotice('Password updated. Sign in with your new password.')
                return
            }
            const path = register ? '/auth/sign-up/email' : '/auth/sign-in/email'
            const { token } = await api<{ token: string | null }>(path, 'POST', {
                email,
                password,
                name: register ? formText(form, 'name') : undefined,
                callbackURL: `${location.origin}/desk`
            })
            if (register && !token) {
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

    return (
        <main className='grid min-h-svh grid-cols-[minmax(390px,1fr)_1fr] gap-3.5 bg-paper p-3.5 tablet:grid-cols-[1fr_0.9fr] mobile:block mobile:p-0'>
            <section className='flex min-w-0 flex-col px-[clamp(18px,3.4vw,62px)] pt-6 pb-4.5 tablet:px-6 mobile:min-h-svh mobile:py-5.5'>
                <header className='flex items-center justify-between'>
                    <Brand />
                    <Theme outlined />
                </header>
                <div
                    className='m-auto w-full max-w-97.25 pt-10.5 pb-12.5 tablet:max-w-91.25 mobile:max-w-99.5 [&_input]:h-12'
                    inert={!ready}
                >
                    <div className={glyph}>
                        <Headphones size={25} />
                    </div>
                    <h1 className='text-[clamp(32px,3.15vw,48px)] font-[750] leading-[1.14] tracking-[-0.065em] mobile:text-4xl'>
                        {title}
                    </h1>
                    <p className='mt-2.5 mb-6.75 text-[15px] text-muted mobile:text-sm'>
                        {join ? 'Sign in to join this workspace.' : description}
                    </p>
                    {(login || register) && (
                        <div className={`${tabs} mb-6.5`}>
                            {(['login', 'register'] as const).map((option) => (
                                <button
                                    type='button'
                                    key={option}
                                    className={`${tabButton} p-2`}
                                    disabled={mutation.isPending}
                                    aria-pressed={mode === option}
                                    onClick={() => switchMode(option)}
                                >
                                    {option === 'login' ? 'Sign in' : 'Sign up'}
                                </button>
                            ))}
                        </div>
                    )}
                    <form method='post' key={mode} onSubmit={submitForm(mutation.mutate)} className={formStack}>
                        {register && (
                            <Field
                                label='Name'
                                name='name'
                                required
                                maxLength={80}
                                autoComplete='name'
                                placeholder='Your name'
                            />
                        )}
                        {mode !== 'reset' && (
                            <Field label='Work email'>
                                <span className='relative flex items-center'>
                                    <Mail size={17} className='absolute left-3.25 text-muted' />
                                    <input
                                        required
                                        className='pl-9.75'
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
                                <div className='mb-1.75 flex items-center justify-between text-ui font-bold'>
                                    <label htmlFor='auth-password'>Password</label>
                                    {login && (
                                        <button type='button' className={textLink} onClick={() => switchMode('forgot')}>
                                            Forgot password?
                                        </button>
                                    )}
                                </div>
                                <div className='relative flex items-center'>
                                    <input
                                        id='auth-password'
                                        className='pr-10.5'
                                        required
                                        name='password'
                                        type={show ? 'text' : 'password'}
                                        minLength={login ? 1 : 10}
                                        autoComplete={login ? 'current-password' : 'new-password'}
                                        placeholder={login ? 'Enter your password' : 'At least 10 characters'}
                                    />
                                    <button
                                        type='button'
                                        className='absolute right-1.5 grid size-8.25 place-items-center text-muted'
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
                            <p role='status' className='rounded-lg bg-tint px-3 py-2.5 text-ui wrap-anywhere'>
                                {notice}
                            </p>
                        )}
                        <Button type='submit' className='relative mt-0.75 min-h-11.75' disabled={mutation.isPending}>
                            {action}
                            <ArrowRight className='absolute right-4.25' size={17} />
                        </Button>
                    </form>
                    {!login && !register && (
                        <button type='button' className={`${textLink} mt-5`} onClick={() => switchMode('login')}>
                            Back to sign in
                        </button>
                    )}
                </div>
                <footer className='text-[11px] text-muted mobile:text-[10px]'>
                    © RelayDesk {new Date().getFullYear()}
                </footer>
            </section>
            <aside
                className="relative min-h-150 overflow-hidden rounded-[22px] bg-[#36216d] bg-[url('/relay-handset.jpg')] bg-cover bg-center text-white mobile:hidden"
                aria-label='Customer support platform'
            >
                <div className='absolute inset-x-0 bottom-0 h-[55%] bg-linear-to-b from-transparent to-[#170d3bbf]' />
                <div className='absolute bottom-[clamp(30px,4vw,65px)] left-[clamp(30px,4vw,65px)]'>
                    <div className='mb-5 h-0.75 w-8.75 rounded-xs bg-[#c6abff]' />
                    <h2 className='text-[clamp(42px,4.8vw,82px)] font-[680] leading-[1.03] tracking-[-0.068em]'>
                        Support
                        <br />
                        on call<span className='text-[#c4a6ff]'>.</span>
                    </h2>
                    <p className='mt-4 text-[clamp(13px,1.1vw,17px)] text-[#f1eaf9]'>
                        Your tickets, team and customers
                        <br />
                        in one workspace.
                    </p>
                </div>
            </aside>
        </main>
    )
}
