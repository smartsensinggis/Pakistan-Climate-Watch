import React from 'react';

export interface SliderProps extends React.InputHTMLAttributes<HTMLInputElement> {
  value?: number;
  onValueChange?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  className?: string;
}

export function Slider({ 
  value, 
  onValueChange, 
  min = 0, 
  max = 1, 
  step = 0.01, 
  className = '', 
  ...props 
}: SliderProps) {
  return (
    <div className={`space-y-2 ${className}`}>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onValueChange?.(parseFloat(e.target.value))}
        className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
        {...props}
      />
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{min?.toFixed(2)}</span>
        <span>{value?.toFixed(2)}</span>
        <span>{max?.toFixed(2)}</span>
      </div>
    </div>
  );
}
