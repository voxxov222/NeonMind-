import React, { useState, useCallback, useRef, useEffect } from 'react';
import { GraphData, GraphNode, GraphLink, VisualMode } from './types';
import { ForceGraph } from './components/ForceGraph';
import SecretTerminal from './components/SecretTerminal';
import CircularMenu from './components/CircularMenu';
import WaveformMonitor from './components/WaveformMonitor';
import { searchTopic, expandNodeDeep } from './services/geminiService';

// --- ICONS ---
const SearchIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
    <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
  </svg>
);

const XIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6">
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
  </svg>
);

const ExpandIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
  </svg>
);

const DiveIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 13.5 12 21m0 0-7.5-7.5M12 21V3" />
  </svg>
);

const PlusIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
  </svg>
);

const SaveIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
    </svg>
);

const LoadIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 8.25H7.5a2.25 2.25 0 0 0-2.25 2.25v9a2.25 2.25 0 0 0 2.25 2.25h9a2.25 2.25 0 0 0 2.25-2.25v-9a2.25 2.25 0 0 0-2.25-2.25H15M9 12l3 3m0 0 3-3m-3 3V2.25" />
    </svg>
);

const DownloadIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
  </svg>
);

// --- MARKDOWN RENDERER HELPER ---
const formatInline = (text: string) => {
    const parts = text.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, index) => {
        if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={index} className="text-white font-bold">{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
             return <em key={index} className="text-neon-blue/90 italic">{part.slice(1, -1)}</em>;
        }
        if (part.startsWith('`') && part.endsWith('`')) {
            return <code key={index} className="bg-white/10 px-1 rounded text-neon-pink font-mono text-xs">{part.slice(1, -1)}</code>;
        }
        return part;
    });
};

const renderDescription = (text?: string) => {
    if (!text) return <p className="italic opacity-50">No data available.</p>;

    return text.split('\n').map((line, i) => {
        if (line.match(/^#{1,6}\s/)) {
            const level = line.match(/^#{1,6}/)![0].length;
            const content = line.replace(/^#{1,6}\s/, '');
            const sizes = ['text-xl', 'text-lg', 'text-base', 'text-sm', 'text-xs', 'text-xs'];
            const colors = ['text-white', 'text-neon-blue', 'text-neon-pink', 'text-gray-200', 'text-gray-300', 'text-gray-400'];
            return <div key={i} className={`${sizes[level-1]} ${colors[level-1]} font-display font-bold mt-3 mb-1 tracking-wide`}>{formatInline(content)}</div>;
        }
        if (line.match(/^\s*[\*\-]\s/)) {
            return (
                <div key={i} className="flex items-start gap-2 ml-1 mb-1">
                    <span className="text-neon-blue mt-2 text-[6px] shrink-0">●</span>
                    <span className="text-gray-300 text-sm leading-relaxed">{formatInline(line.replace(/^\s*[\*\-]\s/, ''))}</span>
                </div>
            );
        }
        if (line.match(/^\s*\d+\.\s/)) {
             return (
                <div key={i} className="flex items-start gap-2 ml-1 mb-1">
                    <span className="text-neon-pink font-mono text-xs mt-0.5 shrink-0">{line.match(/^\s*\d+\./)![0]}</span>
                    <span className="text-gray-300 text-sm leading-relaxed">{formatInline(line.replace(/^\s*\d+\.\s/, ''))}</span>
                </div>
             );
        }
        if (line.startsWith('> ')) {
            return (
                <div key={i} className="border-l-2 border-neon-blue/50 pl-3 my-2 italic text-gray-400 bg-white/5 py-1 rounded-r">
                    {formatInline(line.replace(/^>\s/, ''))}
                </div>
            )
        }
        if (!line.trim()) return <div key={i} className="h-2" />;
        return <p key={i} className="text-gray-300 mb-2 leading-relaxed text-sm">{formatInline(line)}</p>;
    });
};

// --- ANIMATED BACKGROUND ---
const AnimatedBackground = () => {
    return (
        <div className="absolute inset-0 pointer-events-none overflow-hidden" style={{ zIndex: -1 }}>
            {/* Orb 1: Blue */}
            <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-neon-blue/20 rounded-full mix-blend-screen filter blur-[80px] opacity-40 animate-blob"></div>
            {/* Orb 2: Pink - Delayed */}
            <div className="absolute top-1/3 right-1/4 w-96 h-96 bg-neon-pink/20 rounded-full mix-blend-screen filter blur-[80px] opacity-40 animate-blob" style={{ animationDelay: '2s' }}></div>
            {/* Orb 3: Purple - Delayed More */}
            <div className="absolute -bottom-16 left-1/3 w-96 h-96 bg-purple-600/30 rounded-full mix-blend-screen filter blur-[80px] opacity-40 animate-blob" style={{ animationDelay: '4s' }}></div>
             {/* Overlay Gradient for depth */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/60"></div>
        </div>
    );
};

// --- STARFIELD ---
const Starfield = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let width = window.innerWidth;
    let height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    const stars: any[] = [];
    const numStars = 800;
    for (let i = 0; i < numStars; i++) {
      stars.push({ x: Math.random() * width - width/2, y: Math.random() * height - height/2, z: Math.random() * width, pz: 0 });
      stars[i].pz = stars[i].z;
    }
    const animate = () => {
      ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
      ctx.fillRect(0, 0, width, height);
      const cx = width / 2;
      const cy = height / 2;
      for (let i = 0; i < numStars; i++) {
        let star = stars[i];
        star.z -= 2;
        if (star.z <= 0) { star.x = Math.random() * width - width/2; star.y = Math.random() * height - height/2; star.z = width; star.pz = width; }
        const x = cx + (star.x / star.z) * width;
        const y = cy + (star.y / star.z) * height;
        const px = cx + (star.x / star.pz) * width;
        const py = cy + (star.y / star.pz) * height;
        star.pz = star.z;
        const alpha = 1 - star.z / width;
        if (x>=0 && x<=width && y>=0 && y<=height) {
          ctx.beginPath(); ctx.strokeStyle = `rgba(200, 240, 255, ${alpha})`; ctx.lineWidth = (1-star.z/width)*2; ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
        }
      }
      requestAnimationFrame(animate);
    };
    const handleResize = () => { width = window.innerWidth; height = window.innerHeight; canvas.width = width; canvas.height = height; };
    window.addEventListener('resize', handleResize);
    const animId = requestAnimationFrame(animate);
    return () => { window.removeEventListener('resize', handleResize); cancelAnimationFrame(animId); };
  }, []);
  return <canvas ref={canvasRef} className="absolute top-0 left-0 w-full h-full pointer-events-none" style={{ zIndex: 0 }} />;
};

// --- HOLOGRAPHIC RIGHT HUD ---
const RightHolographicHUD = ({ 
    visualMode, 
    setVisualMode, 
    metrics 
}: { 
    visualMode: VisualMode, 
    setVisualMode: (m: VisualMode) => void,
    metrics: any
}) => {
    return (
        <div className="absolute top-1/2 right-4 -translate-y-1/2 w-48 flex flex-col gap-4 pointer-events-none hidden md:flex">
            {/* Holographic Container */}
            <div className="glass-panel p-4 rounded-xl border-r-2 border-r-neon-blue pointer-events-auto flex flex-col gap-6 relative overflow-hidden bg-black/40">
                {/* Decoration */}
                <div className="absolute top-0 right-0 w-8 h-8 border-t border-r border-neon-blue opacity-50"></div>
                
                {/* 1. View Mode Selector */}
                <div>
                    <h3 className="text-[10px] text-neon-blue/60 tracking-widest mb-2 font-display">VISUAL_MODE_SELECTOR</h3>
                    <div className="flex flex-col gap-2">
                        {[VisualMode.NETWORK_2D, VisualMode.ORBITAL_3D, VisualMode.HOLOGRAPHIC_4D, VisualMode.DATA_SCAPE].map(m => (
                            <button 
                                key={m} 
                                onClick={() => setVisualMode(m)} 
                                className={`
                                    relative px-3 py-2 text-xs font-bold tracking-wider border rounded transition-all text-left overflow-hidden group
                                    ${visualMode === m ? 'border-neon-blue bg-neon-blue/20 text-white' : 'border-neon-blue/20 text-neon-blue/50 hover:border-neon-blue/50 hover:text-white'}
                                `}
                            >
                                <span className="relative z-10">{m.replace('Holographic', 'Holo').replace('_', ' ')}</span>
                                {visualMode === m && <div className="absolute inset-0 bg-neon-blue/10 animate-pulse"></div>}
                            </button>
                        ))}
                    </div>
                </div>

                {/* 2. Spectral Analyzer (Visual Element) */}
                <div>
                    <h3 className="text-[10px] text-neon-pink/60 tracking-widest mb-1 font-display">SPECTRAL_DENSITY</h3>
                    <div className="h-16 flex items-end gap-1 opacity-80 border-b border-neon-pink/20 pb-1">
                        {[...Array(12)].map((_, i) => (
                            <div 
                                key={i} 
                                className="w-full bg-neon-pink/60 rounded-t-sm"
                                style={{ 
                                    height: `${20 + Math.random() * 80}%`, 
                                    animation: `pulse-fast ${0.5 + Math.random()}s infinite alternate` 
                                }}
                            ></div>
                        ))}
                    </div>
                </div>

                {/* 3. Topology Radar (Visual Element) */}
                <div>
                     <h3 className="text-[10px] text-green-500/60 tracking-widest mb-2 font-display">TOPOLOGY_RADAR</h3>
                     <div className="w-full aspect-square border border-green-500/20 rounded-full relative flex items-center justify-center bg-green-500/5">
                        <div className="absolute inset-0 border border-green-500/10 rounded-full scale-50"></div>
                        <div className="absolute inset-0 border border-green-500/10 rounded-full scale-75"></div>
                        <div className="w-1 h-1 bg-green-500 rounded-full absolute"></div>
                        {/* Rotating Scanner */}
                        <div className="absolute w-1/2 h-0.5 bg-gradient-to-r from-transparent to-green-500/50 top-1/2 left-1/2 origin-left animate-spin" style={{ animationDuration: '4s' }}></div>
                        {/* Blips */}
                        <div className="absolute top-1/3 left-1/3 w-1 h-1 bg-green-400 rounded-full animate-pulse"></div>
                        <div className="absolute bottom-1/4 right-1/3 w-1 h-1 bg-green-400 rounded-full animate-pulse" style={{ animationDelay: '0.5s' }}></div>
                     </div>
                </div>

                {/* 4. Metrics Integrated */}
                <div className="pt-2 border-t border-white/10 flex flex-col gap-2">
                     <div className="flex justify-between items-center text-[10px] text-neon-blue">
                        <span>CPU</span>
                        <span className="font-mono">{metrics.cpu.toFixed(0)}%</span>
                     </div>
                     <div className="w-full h-0.5 bg-white/10"><div className="h-full bg-neon-blue" style={{ width: `${metrics.cpu}%` }}></div></div>
                     
                     <div className="flex justify-between items-center text-[10px] text-neon-pink">
                        <span>MEM</span>
                        <span className="font-mono">{metrics.ram.toFixed(0)}TB</span>
                     </div>
                     <div className="w-full h-0.5 bg-white/10"><div className="h-full bg-neon-pink" style={{ width: `${metrics.ram}%` }}></div></div>
                </div>

            </div>
        </div>
    );
}

// --- MAIN APP ---
export const App = () => {
  const [query, setQuery] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [graphData, setGraphData] = useState<GraphData>({ nodes: [], links: [] });
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [visualMode, setVisualMode] = useState<VisualMode>(VisualMode.ORBITAL_3D);
  const [status, setStatus] = useState('ONLINE');
  const [metrics, setMetrics] = useState({ cpu: 12, ram: 34, net: 450 });

  // Menu State
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Circular Menu State
  const [isCircularMenuOpen, setIsCircularMenuOpen] = useState(false);
  const [isLinkingMode, setIsLinkingMode] = useState(false);

  // Holographic Input State (for adding nodes)
  const [showAddNodeModal, setShowAddNodeModal] = useState(false);
  const [holoQuery, setHoloQuery] = useState('');
  const holoInputRef = useRef<HTMLInputElement>(null);

  // Panel Resize State
  const [panelHeight, setPanelHeight] = useState(300);
  const isResizingRef = useRef(false);

  // Secret Menu
  const [showSecretMenu, setShowSecretMenu] = useState(false);
  const keyBuffer = useRef<string[]>([]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
          keyBuffer.current.push(e.key);
          if (keyBuffer.current.length > 4) keyBuffer.current.shift();
          if (keyBuffer.current.join('') === '1337') {
              setShowSecretMenu(prev => !prev);
              keyBuffer.current = [];
          }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setMetrics(m => ({
        cpu: Math.min(99, Math.max(5, m.cpu + (Math.random() - 0.5) * 5)),
        ram: Math.min(99, Math.max(20, m.ram + (Math.random() - 0.5) * 2)),
        net: Math.max(100, m.net + (Math.random() - 0.5) * 50)
      }));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Panel Resize Logic
  useEffect(() => {
      const handleMouseMove = (e: MouseEvent) => {
          if (!isResizingRef.current) return;
          const newHeight = window.innerHeight - e.clientY - 32; // 32 is roughly bottom padding
          setPanelHeight(Math.max(200, Math.min(window.innerHeight * 0.8, newHeight)));
      };
      const handleMouseUp = () => isResizingRef.current = false;
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      return () => {
          window.removeEventListener('mousemove', handleMouseMove);
          window.removeEventListener('mouseup', handleMouseUp);
      };
  }, []);

  useEffect(() => {
      if (showAddNodeModal) {
          setTimeout(() => holoInputRef.current?.focus(), 100);
      }
  }, [showAddNodeModal]);

  const executeSearch = useCallback(async (term: string, mode: 'new' | 'append' = 'new') => {
    const cleanTerm = term.trim();
    if (!cleanTerm) return;

    if (mode === 'new') setQuery(cleanTerm);
    
    setRecentSearches(prev => {
        const filtered = prev.filter(s => s.toLowerCase() !== cleanTerm.toLowerCase());
        return [cleanTerm.toUpperCase(), ...filtered].slice(0, 5);
    });

    setLoading(true);
    setStatus('SCANNING...');
    try {
      const result = await searchTopic(cleanTerm);
      
      const newRootId = `root-${Date.now()}`;
      const rootNode: GraphNode = {
        id: newRootId,
        name: cleanTerm.toUpperCase(),
        type: 'root',
        val: 20,
        description: result.summary,
        spawnProgress: 0,
        // If append mode, spawn loosely near center/zero
        x: mode === 'append' ? (Math.random() - 0.5) * 400 : 0,
        y: mode === 'append' ? (Math.random() - 0.5) * 400 : 0,
        z: mode === 'append' ? (Math.random() - 0.5) * 400 : 0,
      };

      const newNodes: GraphNode[] = [rootNode];
      const newLinks: GraphLink[] = [];

      result.relatedTopics.forEach((topic, i) => {
        const id = `${newRootId}-t-${i}`;
        newNodes.push({
          id,
          name: topic.name,
          type: 'topic',
          val: 10,
          description: topic.description,
          spawnProgress: 0,
          x: (rootNode.x || 0) + (Math.random() - 0.5) * 200,
          y: (rootNode.y || 0) + (Math.random() - 0.5) * 200,
          z: (rootNode.z || 0) + (Math.random() - 0.5) * 200,
        });
        newLinks.push({ source: newRootId, target: id });
      });

      // MERGE LOGIC
      if (mode === 'append' && graphData.nodes.length > 0) {
          // Connect new root to the MAIN root of the existing graph to keep it physically tethered
          const mainRoot = graphData.nodes.find(n => n.type === 'root') || graphData.nodes[0];
          if (mainRoot) {
              newLinks.push({ source: mainRoot.id, target: newRootId });
          }
          setGraphData(prev => ({
              nodes: [...prev.nodes, ...newNodes],
              links: [...prev.links, ...newLinks]
          }));
      } else {
          // Fresh Search
          setGraphData({ nodes: newNodes, links: newLinks });
      }

      setSelectedNode(rootNode);
      setStatus('ONLINE');
    } catch (error) {
      console.error(error);
      setStatus('ERROR');
    } finally {
      setLoading(false);
      setShowAddNodeModal(false);
      setHoloQuery('');
    }
  }, [graphData]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    executeSearch(query, 'new');
  };

  const handleExpandNode = async (targetNode?: GraphNode) => {
    const nodeToExpand = targetNode || selectedNode;
    if (!nodeToExpand || loading) return;

    setLoading(true);
    setStatus('ANALYZING...');
    try {
        const parentLink = graphData.links.find(l => {
             const targetId = typeof l.target === 'object' ? l.target.id : l.target;
             return targetId === nodeToExpand.id;
        });

        let contextName = 'General Knowledge';
        if (parentLink) {
             const sourceId = typeof parentLink.source === 'object' ? parentLink.source.id : parentLink.source;
             const parentNode = graphData.nodes.find(n => n.id === sourceId);
             if (parentNode) contextName = parentNode.name;
        } else {
             const rootNode = graphData.nodes.find(n => n.type === 'root');
             if (rootNode && rootNode.id !== nodeToExpand.id) contextName = rootNode.name;
        }

        const result = await expandNodeDeep(nodeToExpand.name, contextName);
        
        const newNodes = [...graphData.nodes];
        const newLinks = [...graphData.links];
        
        const nodeIndex = newNodes.findIndex(n => n.id === nodeToExpand.id);
        if(nodeIndex >= 0) {
            newNodes[nodeIndex] = { ...newNodes[nodeIndex], description: result.analysis };
            if (selectedNode?.id === nodeToExpand.id) setSelectedNode(newNodes[nodeIndex]);
        }

        result.newConcepts.forEach((concept, i) => {
            const id = `${nodeToExpand.id}-sub-${Date.now()}-${i}`;
            newNodes.push({
                id,
                name: concept.name,
                type: 'subtopic',
                val: 6,
                description: concept.description,
                x: (nodeToExpand.x || 0) + (Math.random() - 0.5) * 50,
                y: (nodeToExpand.y || 0) + (Math.random() - 0.5) * 50,
                z: (nodeToExpand.z || 0) + (Math.random() - 0.5) * 50,
                spawnProgress: 0,
            });
            newLinks.push({ source: nodeToExpand.id, target: id });
        });

        setGraphData({ nodes: newNodes, links: newLinks });
        setStatus('ONLINE');
    } catch (e) {
        console.error(e);
        setStatus('ERROR');
    } finally {
        setLoading(false);
    }
  };

  const handleDeleteNode = (node: GraphNode) => {
    if (node.type === 'root') { alert("Cannot delete root system node."); return; }
    const newNodes = graphData.nodes.filter(n => n.id !== node.id);
    const newLinks = graphData.links.filter(l => 
        (typeof l.source === 'object' ? l.source.id : l.source) !== node.id &&
        (typeof l.target === 'object' ? l.target.id : l.target) !== node.id
    );
    setGraphData({ nodes: newNodes, links: newLinks });
    if (selectedNode?.id === node.id) setSelectedNode(null);
  };
  
  // -- CREATE LINK LOGIC --
  const handleLinkConnect = (source: GraphNode, target: GraphNode) => {
      // Check if link exists
      const exists = graphData.links.some(l => {
          const s = typeof l.source === 'object' ? l.source.id : l.source;
          const t = typeof l.target === 'object' ? l.target.id : l.target;
          return (s === source.id && t === target.id) || (s === target.id && t === source.id);
      });
      if(exists) return;

      const newLink: GraphLink = { source: source.id, target: target.id };
      setGraphData(prev => ({
          ...prev,
          links: [...prev.links, newLink]
      }));
      setStatus('LINK_ESTABLISHED');
      setTimeout(() => setStatus('ONLINE'), 2000);
  };

  const handleSecretMerge = (newData: GraphData) => {
      const newNodes = [...graphData.nodes];
      const newLinks = [...graphData.links];
      newData.nodes.forEach(n => {
          n.spawnProgress = 0; 
          n.x = (Math.random() - 0.5) * 100; n.y = (Math.random() - 0.5) * 100; n.z = (Math.random() - 0.5) * 100;
          newNodes.push(n);
      });
      newData.links.forEach(l => newLinks.push(l));
      setGraphData({ nodes: newNodes, links: newLinks });
  };

  const submitAddNode = (e: React.FormEvent) => {
      e.preventDefault();
      if (holoQuery.trim()) {
          executeSearch(holoQuery, 'append');
      } else {
          setShowAddNodeModal(false);
      }
  };

  // --- FILE OPERATIONS ---
  const handleSave = () => {
      localStorage.setItem('neonMindMap', JSON.stringify(graphData));
      setStatus('MAP_SAVED');
      setTimeout(() => setStatus('ONLINE'), 2000);
      setIsMenuOpen(false);
  };

  const handleDownload = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(graphData));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", "neon_mind_map.json");
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
    setIsMenuOpen(false);
  };

  const handleLoad = () => {
      fileInputRef.current?.click();
  };

  const onFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
      const fileReader = new FileReader();
      const files = event.target.files;
      if (files && files.length > 0) {
          fileReader.readAsText(files[0], "UTF-8");
          fileReader.onload = e => {
              if(e.target?.result) {
                  try {
                      const parsed = JSON.parse(e.target.result as string);
                      if(parsed.nodes && parsed.links) {
                          setGraphData(parsed);
                          setStatus('MAP_LOADED');
                      }
                  } catch(e) {
                      setStatus('LOAD_ERR');
                  }
              }
          };
      }
      setIsMenuOpen(false);
  };
  
  const openAddNode = () => {
      setShowAddNodeModal(true);
      setIsMenuOpen(false);
  }

  // --- MENU FUNCTIONS ---
  const cycleVisualMode = () => {
      if(visualMode === VisualMode.NETWORK_2D) setVisualMode(VisualMode.ORBITAL_3D);
      else if(visualMode === VisualMode.ORBITAL_3D) setVisualMode(VisualMode.HOLOGRAPHIC_4D);
      else if(visualMode === VisualMode.HOLOGRAPHIC_4D) setVisualMode(VisualMode.DATA_SCAPE);
      else setVisualMode(VisualMode.NETWORK_2D);
  };

  const toggleLinkingMode = () => {
      setIsLinkingMode(prev => !prev);
      setStatus(prev => prev === 'LINKING_MODE' ? 'ONLINE' : 'LINKING_MODE');
      setIsCircularMenuOpen(false); // Close menu after selection
  };
  
  const handleMenuDisengage = () => {
      setIsLinkingMode(false);
      setSelectedNode(null);
      setStatus('ONLINE');
      setIsCircularMenuOpen(false);
  };
  
  const handleMenuScan = () => {
      if(selectedNode) handleExpandNode();
      else setStatus('SELECT_NODE_FIRST');
      setIsCircularMenuOpen(false);
  };

  // --- MENU STYLES ---
  const statusStyle = status === 'ERROR' ? { dot: 'bg-red-500 shadow-red', text: 'text-red-500' } : status === 'ONLINE' ? { dot: 'bg-neon-green shadow-neon-green', text: 'text-neon-green' } : { dot: 'bg-neon-blue animate-pulse', text: 'text-neon-blue' };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-black text-neon-blue font-sans select-none">
      
      {/* Background Layers */}
      <AnimatedBackground />
      <Starfield />
      
      {/* Left Holographic HUD (Waveform) */}
      <div className="absolute top-24 left-4 w-64 h-40 z-30 hidden md:block animate-in slide-in-from-left-4 fade-in duration-500">
           <WaveformMonitor />
      </div>

      {/* Right Holographic HUD */}
      <RightHolographicHUD visualMode={visualMode} setVisualMode={setVisualMode} metrics={metrics} />

      {/* 3D Graph Layer */}
      <div className="absolute inset-0 z-10">
        <ForceGraph 
          data={graphData} 
          selectedNode={selectedNode}
          onNodeClick={setSelectedNode} 
          onExpand={handleExpandNode}
          onDelete={handleDeleteNode}
          mode={visualMode}
          isLinkingMode={isLinkingMode}
          onLinkConnect={handleLinkConnect}
        />
      </div>
      
      {/* CIRCULAR CONTROL MENU */}
      <CircularMenu 
          isOpen={isCircularMenuOpen}
          onToggle={() => setIsCircularMenuOpen(!isCircularMenuOpen)}
          onActivate={toggleLinkingMode}
          onScan={handleMenuScan}
          onConfigure={cycleVisualMode}
          onDisengage={handleMenuDisengage}
          activeMode={isLinkingMode}
      />
      
      <input type="file" ref={fileInputRef} onChange={onFileChange} className="hidden" accept=".json" />

      {/* Main File Menu HUD */}
      {isMenuOpen && (
          <div className="absolute top-20 left-4 z-50 glass-panel p-4 rounded-xl border border-neon-green/30 animate-in slide-in-from-top-4 fade-in duration-200 min-w-[200px] shadow-[0_0_30px_rgba(0,255,0,0.1)]">
               <h3 className="text-neon-green font-display text-xs tracking-widest border-b border-neon-green/20 pb-2 mb-2">NEURAL_CORE_OPS</h3>
               <div className="flex flex-col gap-2">
                   <button onClick={handleSave} className="flex items-center gap-3 p-2 hover:bg-neon-green/10 rounded text-sm text-gray-300 hover:text-white transition-colors group">
                       <SaveIcon /> <span className="group-hover:translate-x-1 transition-transform">SAVE MAP</span>
                   </button>
                   <button onClick={handleLoad} className="flex items-center gap-3 p-2 hover:bg-neon-green/10 rounded text-sm text-gray-300 hover:text-white transition-colors group">
                       <LoadIcon /> <span className="group-hover:translate-x-1 transition-transform">LOAD MAP</span>
                   </button>
                   <button onClick={handleDownload} className="flex items-center gap-3 p-2 hover:bg-neon-green/10 rounded text-sm text-gray-300 hover:text-white transition-colors group">
                       <DownloadIcon /> <span className="group-hover:translate-x-1 transition-transform">DOWNLOAD</span>
                   </button>
                   <div className="h-px bg-neon-green/20 my-1"></div>
                   <button onClick={openAddNode} className="flex items-center gap-3 p-2 hover:bg-neon-blue/10 rounded text-sm text-neon-blue hover:text-white transition-colors group">
                       <PlusIcon /> <span className="group-hover:translate-x-1 transition-transform">ADD NODE</span>
                   </button>
               </div>
          </div>
      )}

      {/* Holographic Input Popup (Centered) */}
      {showAddNodeModal && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm animate-in fade-in zoom-in duration-200">
              <div className="relative">
                  {/* Hologram Effect rings */}
                  <div className="absolute inset-0 -m-8 border border-neon-blue/30 rounded-full animate-ping opacity-20"></div>
                  <div className="absolute inset-0 -m-12 border border-neon-blue/10 rounded-full animate-pulse"></div>
                  
                  <form onSubmit={submitAddNode} className="relative bg-black/90 backdrop-blur-xl border border-neon-blue rounded-lg p-4 flex flex-col items-center gap-4 shadow-[0_0_50px_rgba(0,243,255,0.4)] min-w-[300px]">
                      <h3 className="text-neon-blue font-display tracking-widest text-sm uppercase">Initialize New Node</h3>
                      <div className="flex items-center w-full gap-2 border-b border-neon-blue/50 pb-2">
                        <div className="w-2 h-2 bg-neon-blue animate-pulse"></div>
                        <input 
                            ref={holoInputRef}
                            value={holoQuery}
                            onChange={e => setHoloQuery(e.target.value)}
                            placeholder="NODE_NAME..."
                            className="bg-transparent text-white font-display outline-none w-full text-lg uppercase tracking-wider placeholder-neon-blue/30 text-center"
                            autoFocus
                        />
                      </div>
                      <div className="flex gap-2 w-full">
                          <button type="button" onClick={() => setShowAddNodeModal(false)} className="flex-1 py-2 text-xs font-bold text-neon-blue/50 hover:text-white border border-transparent hover:border-neon-blue/30 rounded transition-all uppercase">
                              Cancel
                          </button>
                          <button type="submit" className="flex-1 py-2 bg-neon-blue/20 hover:bg-neon-blue/40 text-neon-blue hover:text-white rounded border border-neon-blue/50 transition-all font-bold text-xs uppercase tracking-wider shadow-[0_0_10px_rgba(0,243,255,0.2)]">
                              Initialize
                          </button>
                      </div>
                  </form>
              </div>
          </div>
      )}

      {/* UI Overlay */}
      <div className="absolute inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 md:p-6">
        
        {/* Header Bar */}
        <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between pointer-events-auto">
          <div className="flex flex-col gap-1">
             <div className="flex items-center gap-3">
                {/* NEURAL CORE BUTTON */}
                <button 
                    onClick={() => setIsMenuOpen(!isMenuOpen)}
                    className="w-10 h-10 border-2 border-neon-blue rounded-full flex items-center justify-center bg-neon-blue/10 relative overflow-hidden group hover:scale-110 transition-transform active:scale-95 cursor-pointer"
                >
                    <div className={`absolute inset-0 rounded-full ${isMenuOpen ? 'bg-neon-green/30 animate-pulse' : 'bg-neon-blue/20 animate-ping'}`}></div>
                    <div className={`w-4 h-4 rounded-full shadow-[0_0_15px_currentColor] relative z-10 transition-colors duration-300 ${isMenuOpen ? 'bg-neon-green text-neon-green' : 'bg-neon-blue text-neon-blue'}`}></div>
                </button>
                
                <div>
                    <h1 className="text-2xl font-display font-bold tracking-widest text-white neon-text-shadow">NEONMIND</h1>
                    <div className="flex items-center gap-2 mt-1">
                        <span className={`w-1.5 h-1.5 rounded-full ${status === 'ONLINE' ? 'bg-neon-green' : 'bg-neon-blue'}`}></span>
                        <span className="text-xs font-mono tracking-[0.2em] font-bold text-gray-400">{status}</span>
                    </div>
                </div>
             </div>
          </div>

          <div className="flex flex-col items-center w-full max-w-md gap-2">
              <form onSubmit={handleSearch} className="flex items-center w-full glass-panel rounded-full overflow-hidden hover:shadow-[0_0_20px_rgba(0,243,255,0.2)] transition-shadow">
                <input 
                  type="text" 
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder="ENTER SYSTEM QUERY..."
                  className="w-full bg-transparent px-6 py-3 text-white outline-none placeholder-neon-blue/50 font-display text-sm tracking-wide"
                />
                <button type="submit" disabled={loading} className="p-3 text-neon-blue hover:text-white transition-colors">
                   {loading ? <div className="w-5 h-5 border-2 border-neon-blue border-t-transparent rounded-full animate-spin"></div> : <SearchIcon />}
                </button>
              </form>
              {recentSearches.length > 0 && (
                  <div className="flex flex-wrap justify-center gap-2 w-full animate-in fade-in slide-in-from-top-2">
                      {recentSearches.map((term, i) => (
                          <button key={i} onClick={() => executeSearch(term, 'new')} disabled={loading} className="px-2 py-0.5 text-[10px] font-mono font-bold bg-neon-blue/5 border border-neon-blue/20 text-neon-blue/70 hover:bg-neon-blue/20 hover:text-white rounded transition-all uppercase tracking-wider">
                              {term}
                          </button>
                      ))}
                  </div>
              )}
          </div>
        </div>

        {/* Selected Node Details (Resizable) */}
        {selectedNode && (
            <div 
                className="pointer-events-auto absolute bottom-4 md:bottom-8 left-4 right-4 md:left-auto md:right-8 md:w-[450px] glass-panel rounded-xl flex flex-col animate-in slide-in-from-bottom-10 fade-in duration-300"
                style={{ height: panelHeight }}
            >
                {/* Drag Handle */}
                <div 
                    className="h-4 w-full cursor-ns-resize flex items-center justify-center border-b border-neon-blue/20 hover:bg-neon-blue/10 transition-colors"
                    onMouseDown={() => isResizingRef.current = true}
                >
                    <div className="w-12 h-1 bg-neon-blue/50 rounded-full"></div>
                </div>

                <div className="flex items-center justify-between p-4 border-b border-neon-blue/20 bg-neon-blue/5">
                    <h2 className="font-display text-lg text-white tracking-wider truncate pr-4">{selectedNode.name}</h2>
                    <button onClick={() => setSelectedNode(null)} className="text-neon-pink hover:text-white rounded-full p-1 transition-all"><XIcon /></button>
                </div>
                
                <div className="flex-1 p-4 overflow-y-auto custom-scrollbar space-y-2">
                    {renderDescription(selectedNode.description)}
                </div>

                <div className="p-4 border-t border-neon-blue/20 bg-neon-blue/5 flex gap-2 shrink-0">
                    <button onClick={() => handleExpandNode()} disabled={loading} className="flex-1 flex items-center justify-center gap-2 bg-neon-blue/10 hover:bg-neon-blue/20 border border-neon-blue/50 text-neon-blue py-3 rounded-lg font-bold tracking-widest text-xs uppercase transition-all disabled:opacity-50">
                        {loading ? 'PROCESSING...' : <><ExpandIcon /> SYSTEM ANALYZE</>}
                    </button>
                    <button onClick={() => handleExpandNode()} disabled={loading} className="flex-1 flex items-center justify-center gap-2 bg-neon-blue/5 hover:bg-neon-blue/15 border border-neon-blue/30 text-neon-blue/80 hover:text-neon-blue py-3 rounded-lg font-bold tracking-widest text-xs uppercase transition-all disabled:opacity-50">
                        <DiveIcon /> DIVE DEEPER
                    </button>
                </div>
            </div>
        )}
      </div>
      
      {showSecretMenu && <SecretTerminal onClose={() => setShowSecretMenu(false)} graphContext={graphData} onMergeData={handleSecretMerge} />}
    </div>
  );
};