import { CheckCheck, Copy } from 'lucide-react'
import { useState } from 'react'
import { Button } from './button'
import { Field } from './common'

export function CopyValue({ value, label }: { value: string; label: string }) {
    const [copied, setCopied] = useState('')
    return (
        <Field label={label}>
            <span className='copy flex w-full items-center gap-1.5'>
                <input readOnly value={value} onFocus={(e) => e.target.select()} />
                <Button
                    variant='outline'
                    type='button'
                    aria-label='Copy'
                    onClick={() => {
                        void navigator.clipboard
                            .writeText(value)
                            .then(() => setCopied(value))
                            .catch(() => setCopied(''))
                    }}
                >
                    {copied === value ? <CheckCheck /> : <Copy />}
                </Button>
            </span>
        </Field>
    )
}
