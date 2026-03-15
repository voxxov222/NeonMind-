import React, { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';
import { GraphData, GraphNode, GraphLink, VisualMode } from '../types';

interface ForceGraphProps {
  data: GraphData;
  selectedNode: GraphNode | null;
  onNodeClick: (node: GraphNode) => void;
  onExpand?: (node: GraphNode) => void;
  onDelete?: (node: GraphNode) => void;
  mode: VisualMode;
  isLinkingMode?: boolean;
  onLinkConnect?: (source: GraphNode, target: GraphNode) => void;
}

export const ForceGraph: React.FC<ForceGraphProps> = ({ 
  data, selectedNode, onNodeClick, onExpand, onDelete, mode, isLinkingMode, onLinkConnect 
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef<number | null>(null);

  // Track selected node in ref to avoid resetting simulation on prop change
  const selectedNodeRef = useRef<GraphNode | null>(selectedNode);
  const hoveredNodeRef = useRef<GraphNode | null>(null);
  
  // Linking State
  const tempLinkRef = useRef<{ source: GraphNode, screenX: number, screenY: number } | null>(null);

  useEffect(() => {
    selectedNodeRef.current = selectedNode;
  }, [selectedNode]);

  // 3D Camera State
  const rotationRef = useRef({ x: 0.3, y: 0.5 }); // Initial tilt
  const zoomRef = useRef(1.2);
  const panRef = useRef({ x: 0, y: 0 });
  
  // Interaction State
  const isDraggingGlobalRef = useRef(false);
  const isPanningRef = useRef(false);
  const lastMousePosRef = useRef({ x: 0, y: 0 });
  const lastTouchRef = useRef<{ dist: number; x: number; y: number } | null>(null);
  
  // Node Dragging State for 3D
  const dragNodeRef = useRef<GraphNode | null>(null);
  const trailRef = useRef<{x: number, y: number}[]>([]); 

  // Context Menu State
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; node: GraphNode | null } | null>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });

  const handleCenterView = (node: GraphNode) => {
    const cosX = Math.cos(rotationRef.current.x);
    const sinX = Math.sin(rotationRef.current.x);
    const cosY = Math.cos(rotationRef.current.y);
    const sinY = Math.sin(rotationRef.current.y);
    const zoom = zoomRef.current;

    let x = node.x || 0;
    let z = node.z || 0;
    
    // Rotate Y
    let tempX = x * cosY - z * sinY;
    let tempZ = z * cosY + x * sinY;
    x = tempX;
    z = tempZ;

    let y = node.y || 0;
    // Rotate X
    let tempY = y * cosX - z * sinX;
    let tempZ_final = z * cosX + y * sinX;
    y = tempY;
    z = tempZ_final;

    const perspective = 800; 
    const scaleFactor = Math.max(0.1, (perspective + z * zoom) / perspective); 
    const finalScale = scaleFactor * zoom;

    panRef.current = {
        x: -x * finalScale,
        y: -y * finalScale
    };
    setContextMenu(null);
  };

  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        });
      }
    };
    window.addEventListener('resize', updateDimensions);
    updateDimensions();
    return () => window.removeEventListener('resize', updateDimensions);
  }, []);

  useEffect(() => {
    if (!svgRef.current) return;
    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();

    const { width, height } = dimensions;
    const g = svg.append("g");

    const closeMenu = () => setContextMenu(null);
    svgRef.current.addEventListener('click', closeMenu);

    if (mode === VisualMode.ORBITAL_3D || mode === VisualMode.HOLOGRAPHIC_4D || mode === VisualMode.DATA_SCAPE) {
        const GLOBE_RADIUS = Math.min(width, height) * 0.4;
        
        // Initial positions if not set
        data.nodes.forEach((node, i) => {
            if (node.spawnProgress === undefined) node.spawnProgress = 0; 
            if (node.x === undefined || node.z === undefined) {
                const phi = Math.acos(1 - 2 * (i + 0.5) / data.nodes.length);
                const theta = Math.PI * (1 + 5**0.5) * (i + 0.5);
                node.x = GLOBE_RADIUS * Math.sin(phi) * Math.cos(theta);
                node.y = GLOBE_RADIUS * Math.sin(phi) * Math.sin(theta);
                node.z = GLOBE_RADIUS * Math.cos(phi);
            }
        });

        // Layer Groups
        const gridGroup = g.append("g").attr("class", "grid-floor");
        const linksGroupBack = g.append("g").attr("class", "links-back");
        const nodesGroupBack = g.append("g").attr("class", "nodes-back");
        const trailGroup = g.append("g").attr("class", "trails");
        const linksGroupFront = g.append("g").attr("class", "links-front");
        const nodesGroupFront = g.append("g").attr("class", "nodes-front");
        const tempLinkGroup = g.append("g").attr("class", "temp-link-group");
        const hudLayer = g.append("g").attr("class", "hud-layer").style("pointer-events", "none");

        // Defs for Glows
        const defs = svg.append("defs");
        
        // Standard Glow
        const glowFilter = defs.append("filter").attr("id", "glow3d");
        glowFilter.append("feGaussianBlur").attr("stdDeviation", "2.5").attr("result", "coloredBlur");
        const feMerge = glowFilter.append("feMerge");
        feMerge.append("feMergeNode").attr("in", "coloredBlur");
        feMerge.append("feMergeNode").attr("in", "SourceGraphic");

        // Selected Glow (Stronger)
        const glowSelected = defs.append("filter").attr("id", "glowSelected");
        glowSelected.append("feGaussianBlur").attr("stdDeviation", "6.0").attr("result", "coloredBlur");
        const feMergeSel = glowSelected.append("feMerge");
        feMergeSel.append("feMergeNode").attr("in", "coloredBlur");
        feMergeSel.append("feMergeNode").attr("in", "SourceGraphic");
        
        // HUD Panel Filter (Backdrop Blur fake + Glow)
        const hudFilter = defs.append("filter").attr("id", "hudGlow");
        hudFilter.append("feGaussianBlur").attr("in", "SourceGraphic").attr("stdDeviation", "2").attr("result", "blur");
        const hudMerge = hudFilter.append("feMerge");
        hudMerge.append("feMergeNode").attr("in", "blur");
        hudMerge.append("feMergeNode").attr("in", "SourceGraphic");

        // 4D Holo Glitch Filter
        const glitchFilter = defs.append("filter").attr("id", "glitch4d");
        glitchFilter.append("feTurbulence").attr("type", "fractalNoise").attr("baseFrequency", "0.02").attr("numOctaves", "3").attr("result", "noise");
        glitchFilter.append("feDisplacementMap").attr("in", "SourceGraphic").attr("in2", "noise").attr("scale", "3");

        // Interaction Handlers
        const preventDefault = (e: Event) => e.preventDefault();
        svgRef.current.addEventListener('wheel', preventDefault, { passive: false });
        svgRef.current.addEventListener('touchmove', preventDefault, { passive: false });

        const onWheel = (e: WheelEvent) => {
            e.preventDefault();
            const zoomSensitivity = 0.001;
            zoomRef.current = Math.max(0.1, Math.min(8, zoomRef.current - e.deltaY * zoomSensitivity));
        };

        const onMouseDownGlobal = (event: MouseEvent) => {
            if (contextMenu) return;
            if (event.button === 2) { 
                isPanningRef.current = true;
            } else {
                isDraggingGlobalRef.current = true;
            }
            lastMousePosRef.current = { x: event.clientX, y: event.clientY };
        };

        const onNodeMouseDown = (event: MouseEvent, node: GraphNode) => {
            event.stopPropagation();
            if (event.button === 2) return;
            
            if (isLinkingMode) {
                // Start Linking
                tempLinkRef.current = { source: node, screenX: event.clientX, screenY: event.clientY };
            } else {
                // Start Dragging
                isDraggingGlobalRef.current = false;
                isPanningRef.current = false;
                dragNodeRef.current = node;
                trailRef.current = [];
            }
            lastMousePosRef.current = { x: event.clientX, y: event.clientY };
        };
        
        const onNodeContextMenu = (event: MouseEvent, node: GraphNode) => {
            event.preventDefault();
            event.stopPropagation();
            setContextMenu({ x: event.clientX, y: event.clientY, node: node });
        };

        const onMouseMove = (event: MouseEvent) => {
            const dx = event.clientX - lastMousePosRef.current.x;
            const dy = event.clientY - lastMousePosRef.current.y;
            lastMousePosRef.current = { x: event.clientX, y: event.clientY };

            // Linking Mode Logic
            if (tempLinkRef.current) {
                const rect = svgRef.current?.getBoundingClientRect();
                if(rect) {
                   tempLinkRef.current.screenX = event.clientX - rect.left;
                   tempLinkRef.current.screenY = event.clientY - rect.top;
                }
                return; 
            }

            if (dragNodeRef.current) {
                const node = dragNodeRef.current;
                const cosX = Math.cos(rotationRef.current.x);
                const sinX = Math.sin(rotationRef.current.x);
                const cosY = Math.cos(rotationRef.current.y);
                const sinY = Math.sin(rotationRef.current.y);
                const isZMode = event.shiftKey;
                const zoom = zoomRef.current;
                const vDx = (isZMode ? 0 : dx) / zoom;
                const vDy = (isZMode ? 0 : dy) / zoom;
                const vDz = (isZMode ? -dy : 0) / zoom; 
                const v1x = vDx;
                const v1y = vDy * cosX + vDz * sinX;
                const v1z = -vDy * sinX + vDz * cosX;
                const dwX = v1x * cosY + v1z * sinY;
                const dwY = v1y;
                const dwZ = v1z * cosY - v1x * sinY;
                node.x = (node.x || 0) + dwX;
                node.y = (node.y || 0) + dwY;
                node.z = (node.z || 0) + dwZ;
                return;
            }
            if (isPanningRef.current) {
                panRef.current.x += dx;
                panRef.current.y += dy;
                return;
            }
            if (isDraggingGlobalRef.current) {
                rotationRef.current.y += dx * 0.005;
                rotationRef.current.x -= dy * 0.005;
            }
        };

        const onMouseUp = (event: MouseEvent) => { 
            // End Linking
            if (tempLinkRef.current) {
                const target = hoveredNodeRef.current;
                if (target && target.id !== tempLinkRef.current.source.id && onLinkConnect) {
                    onLinkConnect(tempLinkRef.current.source, target);
                }
                tempLinkRef.current = null;
            }

            isDraggingGlobalRef.current = false; 
            isPanningRef.current = false;
            dragNodeRef.current = null;
        };

        const onTouchStart = (e: TouchEvent) => {
            if (e.touches.length === 1) {
                isDraggingGlobalRef.current = true;
                lastMousePosRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
            } else if (e.touches.length === 2) {
                const t1 = e.touches[0];
                const t2 = e.touches[1];
                const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
                const cx = (t1.clientX + t2.clientX) / 2;
                const cy = (t1.clientY + t2.clientY) / 2;
                lastTouchRef.current = { dist, x: cx, y: cy };
                isDraggingGlobalRef.current = false;
            }
        };

        const onTouchMove = (e: TouchEvent) => {
            if (e.touches.length === 1 && isDraggingGlobalRef.current) {
                const t = e.touches[0];
                const dx = t.clientX - lastMousePosRef.current.x;
                const dy = t.clientY - lastMousePosRef.current.y;
                lastMousePosRef.current = { x: t.clientX, y: t.clientY };
                rotationRef.current.y += dx * 0.005;
                rotationRef.current.x -= dy * 0.005;
            } else if (e.touches.length === 2 && lastTouchRef.current) {
                const t1 = e.touches[0];
                const t2 = e.touches[1];
                const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
                const cx = (t1.clientX + t2.clientX) / 2;
                const cy = (t1.clientY + t2.clientY) / 2;
                const deltaDist = dist - lastTouchRef.current.dist;
                zoomRef.current = Math.max(0.1, Math.min(8, zoomRef.current + deltaDist * 0.005));
                const dx = cx - lastTouchRef.current.x;
                const dy = cy - lastTouchRef.current.y;
                panRef.current.x += dx;
                panRef.current.y += dy;
                lastTouchRef.current = { dist, x: cx, y: cy };
            }
        };

        const onTouchEnd = () => {
            isDraggingGlobalRef.current = false;
            lastTouchRef.current = null;
        };
        
        svgRef.current.addEventListener('mousedown', onMouseDownGlobal);
        svgRef.current.addEventListener('wheel', onWheel);
        svgRef.current.addEventListener('touchstart', onTouchStart);
        svgRef.current.addEventListener('touchend', onTouchEnd);
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);
        window.addEventListener('touchmove', onTouchMove, { passive: false });

        // Generate Grid
        // For DATA_SCAPE, we'll use a dense grid that we can deform
        const isDataScape = mode === VisualMode.DATA_SCAPE;
        const gridSize = 2000;
        const step = isDataScape ? 100 : 200; // More resolution for terrain
        const gridLines: {x1: number, y1: number, z1: number, x2: number, y2: number, z2: number}[] = [];
        
        for (let i = -gridSize; i <= gridSize; i += step) {
             // If DATA_SCAPE, we'll segment lines later in the render loop for curve approximation
             // For now, store the logical grid
             gridLines.push({ x1: -gridSize, y1: 0, z1: i, x2: gridSize, y2: 0, z2: i });
             gridLines.push({ x1: i, y1: 0, z1: -gridSize, x2: i, y2: 0, z2: gridSize });
        }

        const tick = () => {
            const time = Date.now();
            const pulse = 1 + Math.sin(time * 0.005) * 0.15;
            const rotate = (time * 0.05) % 360;

            // 4D Pulse Variables
            const time4D = time * 0.002;
            const is4D = mode === VisualMode.HOLOGRAPHIC_4D;

            data.nodes.forEach((node, i) => {
                if (typeof node.spawnProgress !== 'number') node.spawnProgress = 0;
                if (node.spawnProgress < 1) {
                    node.spawnProgress += 0.04;
                    if (node.spawnProgress > 1) node.spawnProgress = 1;
                }
            });

            if (!isDraggingGlobalRef.current && !dragNodeRef.current && !lastTouchRef.current && !isPanningRef.current && !tempLinkRef.current) {
                rotationRef.current.y += is4D ? 0.002 : 0.0005; 
                if (is4D) rotationRef.current.x = Math.sin(time4D * 0.5) * 0.3 + 0.2; 
            }

            const cx = (width / 2) + panRef.current.x;
            const cy = (height / 2) + panRef.current.y;
            const zoom = zoomRef.current;

            const cosX = Math.cos(rotationRef.current.x);
            const sinX = Math.sin(rotationRef.current.x);
            const cosY = Math.cos(rotationRef.current.y);
            const sinY = Math.sin(rotationRef.current.y);

            // --- GRID RENDERING ---
            // Terrain Function for DATA_SCAPE
            const getTerrainY = (x: number, z: number) => {
                 if (!isDataScape) return 0;
                 const scale = 500;
                 // Mathematical topology: A rippling surface
                 return 200 + 80 * Math.sin((x / scale) + time * 0.0005) * Math.cos((z / scale) + time * 0.0005);
            };

            const project = (x: number, y: number, z: number) => {
                // Apply Terrain Deformation
                const terrainY = getTerrainY(x, z);
                // 4D Wave
                const waveY = is4D ? Math.sin((x * 0.005) + time4D) * 20 : 0;
                
                const finalY = y + terrainY + waveY; // Base y is usually 0 for grid
                
                let tx = x * cosY - z * sinY;
                let tz = z * cosY + x * sinY;
                let ty = finalY * cosX - tz * sinX;
                tz = tz * cosX + finalY * sinX;
                const p = 800;
                const s = Math.max(0.1, (p + tz * zoom) / p);
                
                // +300 y offset to push floor down
                return { x: cx + tx * s * zoom, y: cy + ty * s * zoom + (isDataScape ? 200 : 300) * zoom, s }; 
            }

            // In DATA_SCAPE, we must subdivide lines to show curves
            const renderedGridPaths: string[] = [];
            
            // To save performance, we only subdivide in DATA_SCAPE mode
            if (isDataScape) {
                const subDivs = 10; // Number of segments per grid line
                gridLines.forEach(line => {
                    const points = [];
                    // Check if it's horizontal (z constant) or vertical (x constant)
                    const isXAxis = line.z1 === line.z2; 
                    
                    // Optimization: Only draw if within reasonable bounds (frustum cull-ish)
                    // Skip for simplicity, rely on D3
                    
                    for(let j=0; j<=subDivs; j++) {
                        const t = j / subDivs;
                        const px = line.x1 + (line.x2 - line.x1) * t;
                        const pz = line.z1 + (line.z2 - line.z1) * t;
                        const proj = project(px, 0, pz);
                        points.push(proj);
                    }
                    
                    // Create path string
                    let d = `M ${points[0].x},${points[0].y}`;
                    for(let k=1; k<points.length; k++) {
                        d += ` L ${points[k].x},${points[k].y}`;
                    }
                    renderedGridPaths.push(d);
                });

                // Render Deformed Grid as Paths
                gridGroup.selectAll("path").data(renderedGridPaths).join("path")
                    .attr("d", d => d)
                    .attr("fill", "none")
                    .attr("stroke", (d, i) => {
                        // Image 2 style: Green/Orange glow
                        // Just alternate for effect
                        return i % 2 === 0 ? "#0f0" : "#ff4d00";
                    })
                    .attr("stroke-width", 1)
                    .attr("stroke-opacity", 0.3);
                    
                // Remove lines from previous modes
                gridGroup.selectAll("line").remove();

            } else {
                // Classic Grid (Lines)
                const projectedGrid = gridLines.map(line => {
                    const p1 = project(line.x1, line.y1, line.z1);
                    const p2 = project(line.x2, line.y2, line.z2);
                    return { p1, p2, opacity: Math.min(p1.s, p2.s) };
                });

                gridGroup.selectAll("line").data(projectedGrid).join("line")
                    .attr("x1", d => d.p1.x).attr("y1", d => d.p1.y)
                    .attr("x2", d => d.p2.x).attr("y2", d => d.p2.y)
                    .attr("stroke", is4D ? "#ff00ff" : "#00f3ff").attr("stroke-opacity", d => d.opacity * (is4D ? 0.05 : 0.1))
                    .attr("stroke-width", 1);
                
                gridGroup.selectAll("path").remove();
            }


            // Project Nodes
            const projectedNodes = data.nodes.map((node, i) => {
                let x = node.x!;
                let z = node.z!;
                
                // 4D Displacement
                if (is4D) {
                    const breath = Math.sin(time4D + i) * 20;
                    const dist = Math.sqrt(x*x + z*z);
                    if (dist > 0) {
                        x += (x / dist) * breath;
                        z += (z / dist) * breath;
                    }
                }
                
                // DATA_SCAPE: Nodes loosely follow terrain if they are low? 
                // Let's keep nodes flying to contrast with the terrain, but maybe add a vertical connector to the ground?

                let tempX = x * cosY - z * sinY;
                let tempZ = z * cosY + x * sinY;
                x = tempX;
                z = tempZ;

                let y = node.y!;
                let tempY = y * cosX - z * sinX;
                tempZ = z * cosX + y * sinX;
                y = tempY;
                z = tempZ;

                const perspective = 800; 
                const scaleFactor = Math.max(0.1, (perspective + z * zoom) / perspective); 
                
                const isSelected = selectedNodeRef.current?.id === node.id;
                const isHovered = hoveredNodeRef.current?.id === node.id;
                const scaleMultiplier = isSelected ? pulse * 1.2 : isHovered ? 1.1 : 1;
                
                const finalScale = scaleFactor * zoom * (node.spawnProgress || 1) * scaleMultiplier; 

                const screenX = cx + x * finalScale; 
                const screenY = cy + y * finalScale;

                return { ...node, screenX, screenY, depth: z, scale: finalScale, isSelected, isHovered, index: i };
            });

            if (dragNodeRef.current) {
                const draggedProjected = projectedNodes.find(n => n.id === dragNodeRef.current?.id);
                if (draggedProjected) {
                    trailRef.current.push({ x: draggedProjected.screenX, y: draggedProjected.screenY });
                    if (trailRef.current.length > 25) trailRef.current.shift();
                }
            } else if (trailRef.current.length > 0) {
                 trailRef.current.shift();
                 trailRef.current.shift(); 
            }

            const trailLine = d3.line<{x: number, y: number}>().x(d => d.x).y(d => d.y).curve(d3.curveBasis);

            trailGroup.selectAll("path").data([trailRef.current]).join("path")
                .attr("d", trailLine).attr("fill", "none")
                .attr("stroke", "#ff00ff").attr("stroke-width", 3 * zoom)
                .attr("stroke-opacity", 0.6).attr("stroke-linecap", "round")
                .attr("filter", "url(#glow3d)");
            
            // Render Temp Link
            const tempLinkData = tempLinkRef.current ? [tempLinkRef.current] : [];
            tempLinkGroup.selectAll("line").data(tempLinkData).join("line")
                .attr("x1", d => {
                    const sourceNode = projectedNodes.find(n => n.id === d.source.id);
                    return sourceNode ? sourceNode.screenX : 0;
                })
                .attr("y1", d => {
                    const sourceNode = projectedNodes.find(n => n.id === d.source.id);
                    return sourceNode ? sourceNode.screenY : 0;
                })
                .attr("x2", d => d.screenX)
                .attr("y2", d => d.screenY)
                .attr("stroke", "#0f0")
                .attr("stroke-width", 2)
                .attr("stroke-dasharray", "5,5")
                .attr("class", "animate-pulse");


            const frontNodes = projectedNodes.filter(n => n.depth > 0);
            const backNodes = projectedNodes.filter(n => n.depth <= 0);

            // --- DRAW HUD ---
            const targetNode = hoveredNodeRef.current ? projectedNodes.find(n => n.id === hoveredNodeRef.current?.id) : (selectedNodeRef.current ? projectedNodes.find(n => n.id === selectedNodeRef.current.id) : null);
            
            const hudData = targetNode ? [targetNode] : [];

            hudLayer.selectAll(".hud-group").data(hudData, (d: any) => d.id).join(
                enter => {
                    const g = enter.append("g").attr("class", "hud-group");
                    g.append("path").attr("class", "hud-connector").attr("fill", "none").attr("stroke", "#00f3ff").attr("stroke-width", 1.5).attr("stroke-dasharray", "4, 2");
                    const panel = g.append("g").attr("class", "hud-panel");
                    panel.append("path").attr("class", "hud-bg").attr("d", "M 0,0 L 160,0 L 170,10 L 170,70 L 10,70 L 0,60 Z").attr("fill", "rgba(0, 10, 30, 0.8)").attr("stroke", "#00f3ff").attr("stroke-width", 1.5).attr("filter", "url(#hudGlow)");
                    panel.append("rect").attr("x", 2).attr("y", 2).attr("width", 166).attr("height", 2).attr("fill", "#00f3ff");
                    panel.append("text").attr("class", "hud-title").attr("x", 10).attr("y", 20).attr("fill", "#fff").attr("font-family", "Orbitron").attr("font-size", "11px").attr("font-weight", "bold").attr("filter", "url(#hudGlow)");
                    panel.append("text").attr("x", 10).attr("y", 38).attr("fill", "#00f3ff").attr("font-family", "Rajdhani").attr("font-size", "10px").attr("letter-spacing", "1px").text("TYPE //");
                    panel.append("text").attr("class", "hud-type").attr("x", 55).attr("y", 38).attr("fill", "#fff").attr("font-family", "Rajdhani").attr("font-size", "10px").attr("font-weight", "bold");
                    panel.append("text").attr("x", 10).attr("y", 52).attr("fill", "#00f3ff").attr("font-family", "Rajdhani").attr("font-size", "10px").attr("letter-spacing", "1px").text("COORDS //");
                    panel.append("text").attr("class", "hud-coords").attr("x", 55).attr("y", 52).attr("fill", "#fff").attr("font-family", "Rajdhani").attr("font-size", "9px").attr("font-family", "monospace");
                    panel.append("text").attr("x", 130).attr("y", 38).attr("fill", "#0f0").attr("font-family", "Rajdhani").attr("font-size", "9px").attr("text-anchor", "end").text("SIGNAL");
                    const bars = panel.append("g").attr("class", "hud-bars").attr("transform", "translate(135, 32)");
                    for(let b=0; b<5; b++) { bars.append("rect").attr("x", b * 5).attr("y", 0).attr("width", 3).attr("height", 8).attr("fill", "#0f0").attr("fill-opacity", 0.2).attr("class", `hud-bar-${b}`); }
                    return g;
                },
                update => update,
                exit => exit.remove()
            )
            .attr("transform", d => `translate(${d.screenX}, ${d.screenY})`)
            .each(function(d: any) {
                const g = d3.select(this);
                const connectorPath = `M 0,0 L 20,-30 L 40,-30`;
                g.select(".hud-connector").attr("d", connectorPath);
                g.select(".hud-panel").attr("transform", "translate(40, -50)"); 
                g.select(".hud-title").text(d.name.length > 18 ? d.name.substring(0, 16) + '..' : d.name.toUpperCase());
                g.select(".hud-type").text(d.type.toUpperCase());
                g.select(".hud-coords").text(`${d.x.toFixed(0)}:${d.y.toFixed(0)}:${d.z.toFixed(0)}`);
                const signalStrength = Math.floor((Math.sin(time * 0.005 + d.index) + 1) * 2.5); // 0 to 5
                for(let b=0; b<5; b++) { g.select(`.hud-bar-${b}`).attr("fill-opacity", b <= signalStrength ? 1 : 0.2); }
                if (is4D) {
                     const hue = (time * 0.1 + d.index * 10) % 360;
                     const color = `hsl(${hue}, 100%, 60%)`;
                     g.select(".hud-bg").attr("stroke", color);
                     g.select(".hud-connector").attr("stroke", color);
                     g.select("rect").attr("fill", color); // Header bar
                } else if (isDataScape) {
                    // Match the orange/green theme
                    g.select(".hud-bg").attr("stroke", "#ff4d00");
                    g.select(".hud-connector").attr("stroke", "#ff4d00");
                    g.select("rect").attr("fill", "#ff4d00");
                }
                 else {
                     g.select(".hud-bg").attr("stroke", "#00f3ff");
                     g.select(".hud-connector").attr("stroke", "#00f3ff");
                     g.select("rect").attr("fill", "#00f3ff");
                }
            });


            const drawNodes = (selection: d3.Selection<any, any, any, any>, nodes: any[]) => {
                const groups = selection.selectAll("g.node-group").data(nodes, (d: any) => d.id);
                groups.exit().remove();
                const enter = groups.enter().append("g")
                    .attr("class", "node-group")
                    .attr("cursor", isLinkingMode ? "crosshair" : "grab") // Cursor change in linking mode
                    .on("mousedown", (e, d) => onNodeMouseDown(e, d))
                    .on("mouseenter", (e, d) => { hoveredNodeRef.current = d; })
                    .on("mouseleave", (e, d) => { if(hoveredNodeRef.current?.id === d.id) hoveredNodeRef.current = null; })
                    .on("click", (e, d) => { e.stopPropagation(); onNodeClick(d); })
                    .on("contextmenu", (e, d) => onNodeContextMenu(e, d));

                // --- VISUAL ELEMENTS ---
                // Outer Ring (Target Lock) for Selected
                enter.append("path").attr("class", "target-ring");
                
                // Connecting Leader Line (Simplified for non-hovered)
                enter.append("path").attr("class", "leader-line");

                // Main Node Dot
                enter.append("circle").attr("class", "node-dot");
                
                // Inner ring for root/subtopics
                enter.filter(d => d.type === 'root' || d.type === 'topic').append("circle")
                    .attr("class", "inner-ring")
                    .attr("fill", "none")
                    .attr("stroke", d => d.type === 'root' ? '#00f3ff' : '#ff00ff')
                    .attr("stroke-width", 1);
                    
                const merge = groups.merge(enter as any);

                merge.attr("transform", (d: any) => `translate(${d.screenX}, ${d.screenY}) scale(${d.scale})`);
                
                // Update Node Dots
                merge.select(".node-dot")
                    .attr("r", (d: any) => d.type === 'root' ? 10 : d.type === 'topic' ? 6 : 3)
                    .attr("fill", (d: any) => {
                        if (is4D) return `hsl(${(time * 0.1 + d.index * 10) % 360}, 100%, 50%)`; 
                        if (isDataScape) return d.type === 'root' ? '#ff4d00' : '#0f0'; // Orange/Green theme
                        return d.type === 'root' ? '#00f3ff' : d.type === 'topic' ? '#fff' : '#0f0';
                    })
                    .attr("fill-opacity", (d: any) => d.isSelected ? 1 : 0.8)
                    .attr("filter", (d: any) => d.isSelected ? "url(#glowSelected)" : (is4D ? "url(#glitch4d)" : "url(#glow3d)"))
                    .attr("stroke", (d: any) => d.isSelected ? "#fff" : "none")
                    .attr("stroke-width", (d: any) => d.isSelected ? 2 : 0);
                
                merge.select(".inner-ring")
                    .attr("stroke", (d: any) => {
                        if(isDataScape) return d.type === 'root' ? '#ff4d00' : '#0f0';
                        return d.type === 'root' ? '#00f3ff' : '#ff00ff';
                    })
                    .attr("r", (d: any) => d.type === 'root' ? 14 : 9)
                    .attr("stroke-opacity", (d: any) => d.isSelected ? 1 : 0.6)
                    .attr("stroke-width", (d: any) => d.isSelected ? 2 : 1);

                merge.select(".target-ring")
                     .attr("d", d3.symbol().type(d3.symbolSquare).size(1200))
                     .attr("fill", "none")
                     .attr("stroke", isDataScape ? "#ff4d00" : "#ff00ff")
                     .attr("stroke-width", 2)
                     .attr("stroke-dasharray", "5, 5")
                     .attr("opacity", (d: any) => d.isSelected ? 0.8 : 0)
                     .attr("transform", `rotate(${rotate})`);

                merge.each(function(d: any) {
                    const el = d3.select(this);
                    const isTarget = (hoveredNodeRef.current?.id === d.id || selectedNodeRef.current?.id === d.id);
                    if (isTarget) {
                        el.select("text").remove();
                        el.select(".leader-line").attr("opacity", 0);
                        return;
                    }
                    if (d.scale > 0.4 && (d.type !== 'subtopic' || d.scale > 0.8)) {
                        if (el.select("text").empty()) {
                            el.append("text").attr("dy", -15).attr("text-anchor", "middle").attr("fill", isDataScape ? "#0f0" : "#00f3ff").attr("font-size", "12px").attr("font-family", "Orbitron").style("text-shadow", "0 0 5px #000");
                        }
                        const textLabel = el.select("text");
                        textLabel.text(d.name.length > 20 ? d.name.substring(0, 18) + '..' : d.name).attr("fill-opacity", Math.min(1, (d.scale - 0.4) * 2)).attr("fill", isDataScape ? "#0f0" : "#00f3ff");
                    } else {
                        el.select("text").remove();
                    }
                });
            };

            const drawLinks = (selection: d3.Selection<any, any, any, any>, nodes: any[], linksData: GraphLink[]) => {
                const nodeMap = new Map(nodes.map(n => [n.id, n]));
                const activeLinks = linksData.map(l => {
                   const sId = typeof l.source === 'object' ? l.source.id : l.source;
                   const tId = typeof l.target === 'object' ? l.target.id : l.target;
                   const s = nodeMap.get(sId);
                   const t = nodeMap.get(tId);
                   return { ...l, s, t };
                }).filter(l => l.s && l.t);

                if (isDataScape) {
                    // Use Paths for Sine Wave connections
                    selection.selectAll("path").data(activeLinks).join("path")
                        .attr("d", (d: any) => {
                            const x1 = d.s.screenX;
                            const y1 = d.s.screenY;
                            const x2 = d.t.screenX;
                            const y2 = d.t.screenY;
                            const dist = Math.hypot(x2 - x1, y2 - y1);
                            
                            // Create sine wave path
                            // We need intermediate points
                            const midX = (x1 + x2) / 2;
                            const midY = (y1 + y2) / 2;
                            
                            // Normal vector for amplitude
                            const nx = -(y2 - y1) / dist;
                            const ny = (x2 - x1) / dist;
                            
                            // Oscillate amplitude
                            const amp = 10 * Math.sin(time * 0.01 + dist * 0.1); 
                            
                            // Quadratic Bezier approximation for single arch, 
                            // but let's do a simple "S" curve or just a straight line with visual pulse?
                            // User asked for "Math Language". A sine wave is y = A sin(Bx).
                            // Let's create a path string with a few points to approximate a wave
                            
                            const steps = 10;
                            let path = `M ${x1},${y1}`;
                            for(let k=1; k<steps; k++) {
                                const t = k/steps;
                                const px = x1 + (x2 - x1) * t;
                                const py = y1 + (y2 - y1) * t;
                                
                                // Perpendicular offset using sine
                                const offset = Math.sin(t * Math.PI * 4 + time * 0.01) * 5; // 2 periods
                                
                                path += ` L ${px + nx * offset},${py + ny * offset}`;
                            }
                            path += ` L ${x2},${y2}`;
                            return path;
                        })
                        .attr("fill", "none")
                        .attr("stroke", (d: any) => (d.s.isSelected || d.t.isSelected) ? "#fff" : "#ff4d00") // Orange connections
                        .attr("stroke-width", 1.5)
                        .attr("stroke-opacity", (d: any) => Math.min(d.s.scale, d.t.scale) * 0.6);

                    // Remove lines
                    selection.selectAll("line").remove();

                } else {
                    // Standard Lines
                    selection.selectAll("line").data(activeLinks).join("line")
                        .attr("x1", (d: any) => d.s.screenX).attr("y1", (d: any) => d.s.screenY)
                        .attr("x2", (d: any) => d.t.screenX).attr("y2", (d: any) => d.t.screenY)
                        .attr("stroke", (d: any) => (d.s.isSelected || d.t.isSelected) ? "#fff" : (is4D ? `hsl(${(time * 0.2) % 360}, 100%, 50%)` : "#00f3ff"))
                        .attr("stroke-width", (d: any) => (d.s.isSelected || d.t.isSelected) ? 2 : 1)
                        .attr("stroke-opacity", (d: any) => Math.min(d.s.scale, d.t.scale) * ((d.s.isSelected || d.t.isSelected) ? 0.8 : 0.3));
                    
                    selection.selectAll("path").remove();
                }
            };

            drawLinks(linksGroupBack, backNodes, data.links);
            drawNodes(nodesGroupBack, backNodes);
            drawLinks(linksGroupFront, frontNodes, data.links);
            drawNodes(nodesGroupFront, frontNodes);

            if (animationRef.current) {
                animationRef.current = requestAnimationFrame(tick);
            }
        };
        
        animationRef.current = requestAnimationFrame(tick);

        return () => {
            if (animationRef.current) cancelAnimationFrame(animationRef.current);
            svgRef.current?.removeEventListener('mousedown', onMouseDownGlobal);
            svgRef.current?.removeEventListener('wheel', onWheel);
            svgRef.current?.removeEventListener('touchstart', onTouchStart);
            svgRef.current?.removeEventListener('touchend', onTouchEnd);
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseup', onMouseUp);
            window.removeEventListener('touchmove', onTouchMove);
        };
    }
  }, [data, mode, dimensions, isLinkingMode, onLinkConnect]); 

  return (
    <div ref={containerRef} className="w-full h-full bg-transparent relative">
      <svg ref={svgRef} className={`w-full h-full ${isLinkingMode ? 'cursor-crosshair' : 'cursor-crosshair'}`} />
      {contextMenu && (
        <div 
          className="absolute z-50 bg-black/90 border border-neon-blue p-2 rounded shadow-[0_0_15px_#00f3ff] flex flex-col gap-1 backdrop-blur"
          style={{ left: contextMenu.x, top: contextMenu.y }}
        >
          <button 
             onClick={() => handleCenterView(contextMenu.node!)}
             className="px-3 py-1 text-xs text-neon-blue hover:bg-neon-blue/20 text-left uppercase tracking-wider"
          >
             Focus Node
          </button>
          {onExpand && (
              <button 
                onClick={() => { onExpand(contextMenu.node!); setContextMenu(null); }}
                className="px-3 py-1 text-xs text-white hover:bg-white/20 text-left uppercase tracking-wider"
              >
                Deep Analyze
              </button>
          )}
          {onDelete && (
              <button 
                onClick={() => { onDelete(contextMenu.node!); setContextMenu(null); }}
                className="px-3 py-1 text-xs text-red-500 hover:bg-red-500/20 text-left uppercase tracking-wider"
              >
                Terminate
              </button>
          )}
        </div>
      )}
    </div>
  );
};