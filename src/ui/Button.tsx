import type { ComponentPropsWithRef, ReactNode } from 'react';

type ButtonProps = ComponentPropsWithRef<'button'> & { variant?: 'primary' | 'secondary' | 'quiet' };

export function Button({ variant = 'secondary', type = 'button', className, ...props }: ButtonProps) {
  return <button {...props} type={type} data-variant={variant} className={['zoom-button', className].filter(Boolean).join(' ')} />;
}

type IconButtonProps = Omit<ButtonProps, 'children' | 'aria-label' | 'title'> & {
  label: string;
  icon: ReactNode;
};

export function IconButton({ label, icon, variant = 'quiet', className, ...props }: IconButtonProps) {
  return (
    <Button {...props} variant={variant} aria-label={label} title={label}
      className={['zoom-icon-button', className].filter(Boolean).join(' ')}>
      <span aria-hidden="true">{icon}</span>
    </Button>
  );
}
