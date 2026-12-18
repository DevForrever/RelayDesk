// Adapted from shadcn/ui's MIT-licensed New York button.
import type { LucideIcon } from 'lucide-react'
import type { ComponentProps } from 'react'

const variants = {
    primary: 'border-transparent bg-accent text-on-accent hover:bg-accent-hover',
    outline: 'border-line bg-paper hover:bg-soft',
    ghost: 'border-transparent hover:bg-soft'
}

type ButtonProps = ComponentProps<'button'> & {
    variant?: keyof typeof variants
    size?: 'icon'
}

export function buttonClass(variant: ButtonProps['variant'] = 'primary', size?: ButtonProps['size']) {
    const base =
        'inline-flex items-center justify-center gap-2 rounded-lg border text-ui font-bold whitespace-nowrap motion-safe:transition-colors'
    const dimensions = size === 'icon' ? 'size-9 [&_svg]:size-4.25' : 'min-h-10 px-4 py-2.25 [&_svg]:size-4'
    return `${base} ${dimensions} ${variants[variant]}`
}

export function Button({ variant, size, type = 'button', className = '', ...props }: ButtonProps) {
    return <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...props} />
}

type IconButtonProps = ComponentProps<'button'> & { icon: LucideIcon; label: string }

export function IconButton({ icon: Icon, label, ...props }: IconButtonProps) {
    return (
        <Button variant='ghost' size='icon' aria-label={label} {...props}>
            <Icon />
        </Button>
    )
}
