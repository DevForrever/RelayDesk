// Adapted from shadcn/ui's MIT-licensed New York button.
import type { ComponentProps } from 'react'

type ButtonProps = ComponentProps<'button'> & {
    variant?: 'primary' | 'outline' | 'ghost'
    size?: 'icon'
}

export function Button({ variant = 'primary', size, type = 'button', className = '', ...props }: ButtonProps) {
    return (
        <button
            type={type}
            className={`btn btn-${variant} ${size === 'icon' ? 'btn-icon' : ''} ${className}`}
            {...props}
        />
    )
}
