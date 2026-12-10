// Adapted from shadcn/ui's MIT-licensed New York button.
import type { ComponentProps } from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '../utils'
const variants = cva(
    'btn inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-bold transition-colors',
    {
        variants: {
            variant: { default: 'btn-primary', outline: 'btn-outline', ghost: 'btn-ghost' },
            size: { default: '', icon: 'btn-icon' }
        },
        defaultVariants: { variant: 'default', size: 'default' }
    }
)
export function Button({
    className,
    variant,
    size,
    asChild = false,
    ...props
}: ComponentProps<'button'> & VariantProps<typeof variants> & { asChild?: boolean }) {
    const Component = asChild ? Slot : 'button'
    return <Component data-slot='button' className={cn(variants({ variant, size }), className)} {...props} />
}
