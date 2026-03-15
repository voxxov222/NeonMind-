import React, { useState } from 'react';

interface CircularMenuProps {
  isOpen: boolean;
  onToggle: () => void;
  onActivate: () => void;   // Top Left: Linking Mode
  onScan: () => void;       // Top Right: Auto-Organize/Search
  onConfigure: () => void;  // Bottom Left: Change Visual Mode
  onDisengage: () => void;  // Bottom Right: Clear/Reset
  activeMode?: boolean;     // For "Activate" toggle state
}

const CircularMenu: React.FC<CircularMenuProps> = ({ 
  isOpen, onToggle, onActivate, onScan, onConfigure, onDisengage, activeMode 
}) => {
  // Styles for the quadrants
  const quadrantBase = "absolute w-32 h-32 border-2 border-neon-blue/50 hover:bg-neon-blue/10 hover:border-neon-blue transition-all duration-300 cursor-pointer flex items-center justify-center backdrop-blur-sm";
  
  return (
    <div className="fixed bottom-8 right-8 z-50 flex items-center justify-center pointer-events-none">
      {/* Trigger Button (The "Little Box") */}
      <div 
        onClick={onToggle}
        className={`pointer-events-auto relative w-12 h-12 border border-neon-blue bg-black/80 flex items-center justify-center cursor-pointer hover:bg-neon-blue/20 transition-all duration-300 z-50 ${isOpen ? 'rotate-45' : ''}`}
      >
         <div className="w-1 h-4 bg-neon-blue absolute"></div>
         <div className="w-4 h-1 bg-neon-blue absolute"></div>
         {isOpen && <div className="absolute inset-0 border-2 border-neon-blue animate-ping opacity-50"></div>}
      </div>

      {/* The Menu Overlay */}
      <div className={`absolute pointer-events-auto transition-all duration-500 ease-out ${isOpen ? 'opacity-100 scale-100' : 'opacity-0 scale-50 pointer-events-none'}`}>
          
          {/* Outer Ring */}
          <div className="absolute inset-0 -m-32 w-80 h-80 rounded-full border border-neon-blue/20 border-dashed animate-[spin_10s_linear_infinite]"></div>
          <div className="absolute inset-0 -m-28 w-72 h-72 rounded-full border border-neon-blue/10"></div>

          {/* Quadrants Container */}
          <div className="relative w-64 h-64 -translate-x-1/2 -translate-y-1/2 left-1/2 top-1/2">
             
             {/* 1. ACTIVATE (Top Left) */}
             <button 
                onClick={onActivate}
                className="absolute top-0 left-0 w-32 h-32 border-t-2 border-l-2 border-neon-blue/60 hover:bg-neon-blue/20 rounded-tl-[4rem] group overflow-hidden"
             >
                <div className="absolute top-8 left-8 text-neon-blue font-display text-xs tracking-widest group-hover:text-white transition-colors rotate-[-45deg] origin-center translate-x-[-10px] translate-y-[10px]">
                    {activeMode ? 'LINKING' : 'ACTIVATE'}
                </div>
                {activeMode && <div className="absolute top-4 left-4 w-2 h-2 bg-neon-green shadow-[0_0_10px_#0f0] rounded-full animate-pulse"></div>}
             </button>

             {/* 2. SCAN (Top Right) */}
             <button 
                onClick={onScan}
                className="absolute top-0 right-0 w-32 h-32 border-t-2 border-r-2 border-neon-blue/60 hover:bg-neon-blue/20 rounded-tr-[4rem] group overflow-hidden"
             >
                <div className="absolute top-8 right-8 text-neon-blue font-display text-xs tracking-widest group-hover:text-white transition-colors rotate-[45deg] origin-center translate-x-[10px] translate-y-[10px]">
                    SCAN
                </div>
             </button>

             {/* 3. CONFIGURE (Bottom Left) */}
             <button 
                onClick={onConfigure}
                className="absolute bottom-0 left-0 w-32 h-32 border-b-2 border-l-2 border-neon-blue/60 hover:bg-neon-blue/20 rounded-bl-[4rem] group overflow-hidden"
             >
                 <div className="absolute bottom-8 left-8 text-neon-blue font-display text-xs tracking-widest group-hover:text-white transition-colors rotate-[45deg] origin-center translate-x-[-10px] translate-y-[-10px]">
                    CONFIG
                </div>
             </button>

             {/* 4. DISENGAGE (Bottom Right) */}
             <button 
                onClick={onDisengage}
                className="absolute bottom-0 right-0 w-32 h-32 border-b-2 border-r-2 border-neon-blue/60 hover:bg-red-500/20 hover:border-red-500 rounded-br-[4rem] group overflow-hidden"
             >
                 <div className="absolute bottom-8 right-8 text-neon-blue font-display text-xs tracking-widest group-hover:text-red-500 transition-colors rotate-[-45deg] origin-center translate-x-[10px] translate-y-[-10px]">
                    DISENGAGE
                </div>
             </button>

             {/* Center Deadzone */}
             <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 bg-black rounded-full border border-neon-blue flex items-center justify-center shadow-[0_0_20px_rgba(0,243,255,0.3)] pointer-events-none">
                 <div className="w-8 h-8 border border-neon-blue/50 rounded-full flex items-center justify-center">
                    <div className="w-1 h-1 bg-neon-blue rounded-full"></div>
                 </div>
             </div>
             
             {/* Crosshairs */}
             <div className="absolute top-1/2 left-0 w-full h-px bg-neon-blue/30 pointer-events-none"></div>
             <div className="absolute top-0 left-1/2 w-px h-full bg-neon-blue/30 pointer-events-none"></div>
          </div>
      </div>
    </div>
  );
};

export default CircularMenu;
