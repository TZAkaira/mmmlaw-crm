import React from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const Card = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <div className={cn("bg-white rounded-2xl shadow-[0px_8px_24px_rgba(0,0,0,0.06)] border border-[var(--color-bg-cream)]", className)}>
    {children}
  </div>
);

export const Button = ({ 
  children, 
  variant = 'primary', 
  className, 
  icon: Icon,
  ...props 
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { 
  variant?: 'primary' | 'outline' | 'ghost' | 'secondary',
  icon?: React.ElementType 
}) => {
  const baseStyles = "h-12 px-6 rounded-xl font-medium transition-all duration-200 flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed";
  
  const variants = {
    primary: "bg-[#C6A85E] hover:bg-[#D4B76A] text-white shadow-md shadow-[#C6A85E]/20",
    secondary: "bg-[#0F3B2E] hover:bg-[#123F35] text-white",
    outline: "border border-[#C6A85E] text-[#C6A85E] hover:bg-[#C6A85E] hover:text-white",
    ghost: "text-[#6F6F6F] hover:bg-[#F4EFE9] hover:text-[#1C1C1C]"
  };

  return (
    <button className={cn(baseStyles, variants[variant], className)} {...props}>
      {Icon && <Icon className="w-5 h-5" />}
      {children}
    </button>
  );
};

export const Badge = ({ children, variant = 'default', className }: { children: React.ReactNode; variant?: 'success' | 'warning' | 'error' | 'default' | 'neutral', className?: string }) => {
  const variants = {
    success: "bg-[#2E7D5B]/10 text-[#2E7D5B] border-[#2E7D5B]/20",
    warning: "bg-[#C6A85E]/10 text-[#C6A85E] border-[#C6A85E]/20",
    error: "bg-[#C04B4B]/10 text-[#C04B4B] border-[#C04B4B]/20",
    default: "bg-[#0F3B2E] text-white",
    neutral: "bg-[#F4EFE9] text-[#6F6F6F] border-[#DDD6CC]"
  };

  return (
    <span className={cn("px-3 py-1 rounded-full text-xs font-medium border", variants[variant], className)}>
      {children}
    </span>
  );
};
