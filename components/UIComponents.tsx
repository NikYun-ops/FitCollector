import React from 'react';

export const Button: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'outline' }> = ({ 
  children, 
  className = '', 
  variant = 'primary', 
  ...props 
}) => {
  const baseStyle = "px-6 py-3 rounded-sm font-bold tracking-wide transition-all duration-200 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 uppercase text-sm";
  
  const variants = {
    // Primary: White background, Black text (High Fashion look)
    primary: "bg-white hover:bg-gray-200 text-black shadow-[0_0_15px_rgba(255,255,255,0.1)]",
    // Secondary: Dark Gray background, White text
    secondary: "bg-neutral-900 hover:bg-neutral-800 text-white border border-neutral-800",
    // Outline: Border only
    outline: "border border-white/30 text-white hover:bg-white/10"
  };

  return (
    <button className={`${baseStyle} ${variants[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
};

export const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <div className={`bg-dark-card border border-dark-border rounded-sm p-6 shadow-2xl ${className}`}>
    {children}
  </div>
);

export const Loader: React.FC<{ text?: string }> = ({ text }) => (
  <div className="flex flex-col items-center justify-center gap-4 p-8">
    <div className="relative w-12 h-12">
      <div className="absolute inset-0 border-2 border-dark-border"></div>
      <div className="absolute inset-0 border-2 border-t-white border-r-transparent border-b-transparent border-l-transparent animate-spin"></div>
    </div>
    {text && <p className="text-neutral-400 text-xs tracking-widest uppercase animate-pulse">{text}</p>}
  </div>
);

export const Badge: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="px-2 py-0.5 bg-white text-black text-[10px] font-bold uppercase tracking-wider">
    {children}
  </span>
);