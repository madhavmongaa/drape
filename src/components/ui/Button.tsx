import type { ButtonHTMLAttributes } from 'react';
import styles from './Button.module.css';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
}

export function Button({ variant = 'secondary', className = '', type = 'button', ...rest }: ButtonProps) {
  const variantClass = variant === 'secondary' ? '' : styles[variant];
  return <button type={type} className={`${styles.btn} ${variantClass} ${className}`.trim()} {...rest} />;
}
