import React, { useState } from 'react';

export interface SelectProps {
  value?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  className?: string;
  children: React.ReactNode;
}

export interface SelectTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  className?: string;
}

export interface SelectValueProps extends React.HTMLAttributes<HTMLSpanElement> {
  children: React.ReactNode;
  placeholder?: string;
  className?: string;
}

export interface SelectContentProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
}

export interface SelectItemProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  value: string;
  className?: string;
}

export function Select({ value, onValueChange, placeholder, className = '', children }: SelectProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className={`relative ${className}`}>
      <SelectTrigger onClick={() => setIsOpen(!isOpen)}>
        <SelectValue placeholder={placeholder}>
          {children}
        </SelectValue>
      </SelectTrigger>
      {isOpen && (
        <SelectContent>
          {React.Children.map(children, (child: any) => (
            <SelectItem
              key={child.props.value}
              value={child.props.value}
              onClick={() => {
                onValueChange?.(child.props.value);
                setIsOpen(false);
              }}
            >
              {child.props.children}
            </SelectItem>
          ))}
        </SelectContent>
      )}
    </div>
  );
}

export function SelectTrigger({ children, className = '', ...props }: SelectTriggerProps) {
  return (
    <button
      className={`inline-flex items-center justify-between rounded-md border border border-input bg-background px-3 py-2 text-sm ring-offset-background hover:bg-accent hover:text-accent-foreground ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function SelectValue({ children, placeholder, className = '', ...props }: SelectValueProps) {
  return (
    <span className={`block truncate ${className}`} {...props}>
      {children || placeholder}
    </span>
  );
}

export function SelectContent({ children, className = '', ...props }: SelectContentProps) {
  return (
    <div className={`absolute z-50 min-w-[8rem] overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-lg ${className}`}>
      <div className="p-1">
        {children}
      </div>
    </div>
  );
}

export function SelectItem({ children, value, className = '', ...props }: SelectItemProps) {
  return (
    <div
      className={`relative flex w-full cursor-pointer select-none items-center rounded-sm py-1.5 pl-8 pr-10 text-sm hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground ${className}`}
      onClick={() => {}}
      {...props}
      data-value={value}
    >
      {children}
    </div>
  );
}
