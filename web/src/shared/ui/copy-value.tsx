import { CheckCheck, Copy } from 'lucide-react'
import { useState } from 'react'
import { Button } from './button'

export function CopyValue({ value, label }: { value: string; label: string }) {
    const [copied, setCopied] = useState('')
    return (
        <div className='mt-3.5'>
            <span className='text-ui font-bold'>{label}</span>
            <span className='mt-1.75 flex items-center gap-1.5'>
                <input aria-label={label} readOnly value={value} onFocus={(e) => e.target.select()} />
                <Button
                    variant='outline'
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
        </div>
    )
}
