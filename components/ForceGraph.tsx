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
}

export const ForceGraph: React.FC<ForceGraphProps> = ({ data, selectedNode, onNodeClick, onExpand, onDelete, mode }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef<number | null>(null);

  // Track selected node in ref to avoid resetting simulation on prop change
  const selectedNodeRef = useRef<GraphNode | null>(selectedNode);

  useEffect(() => {
    selectedNodeRef.current = selectedNode;
  }, [selectedNode]);

  // 3D Camera State
  const rotationRef = useRef({ x: 0.2, y: 0.5 }); // Slight initial tilt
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

    if (mode === VisualMode.ORBITAL_3D || mode === VisualMode.HOLOGRAPHIC_4D) {
        const GLOBE_RADIUS = Math.min(width, height) * 0.4;
        
        // Initial positions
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
        const sphereGroup = g.append("g").attr("class", "sphere-core");
        const trailGroup = g.append("g").attr("class", "trails");
        const linksGroupFront = g.append("g").attr("class", "links-front");
        const nodesGroupFront = g.append("g").attr("class", "nodes-front");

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

        // 4D Holo Glitch Filter
        if (mode === VisualMode.HOLOGRAPHIC_4D) {
             const glitchFilter = defs.append("filter").attr("id", "glitch4d");
             glitchFilter.append("feTurbulence").attr("type", "fractalNoise").attr("baseFrequency", "0.02").attr("numOctaves", "3").attr("result", "noise");
             glitchFilter.append("feDisplacementMap").attr("in", "SourceGraphic").attr("in2", "noise").attr("scale", "3");
        }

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
            isDraggingGlobalRef.current = false;
            isPanningRef.current = false;
            dragNodeRef.current = node;
            trailRef.current = [];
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

        const onMouseUp = () => { 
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
        const gridLines = [];
        const gridSize = 2000;
        const step = 200;
        for (let i = -gridSize; i <= gridSize; i += step) {
            gridLines.push({ x1: -gridSize, y1: 0, z1: i, x2: gridSize, y2: 0, z2: i });
            gridLines.push({ x1: i, y1: 0, z1: -gridSize, x2: i, y2: 0, z2: gridSize });
        }

        const tick = () => {
            const time = Date.now();
            // Pulse effect for selected node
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

            if (!isDraggingGlobalRef.current && !dragNodeRef.current && !lastTouchRef.current && !isPanningRef.current) {
                // Faster rotation in 4D mode
                rotationRef.current.y += is4D ? 0.002 : 0.0005; 
                if (is4D) rotationRef.current.x = Math.sin(time4D * 0.5) * 0.3 + 0.2; // Undulate X axis in 4D
            }

            const cx = (width / 2) + panRef.current.x;
            const cy = (height / 2) + panRef.current.y;
            const zoom = zoomRef.current;

            const cosX = Math.cos(rotationRef.current.x);
            const sinX = Math.sin(rotationRef.current.x);
            const cosY = Math.cos(rotationRef.current.y);
            const sinY = Math.sin(rotationRef.current.y);

            // Render Grid Floor (Moved down to y = 500)
            const projectedGrid = gridLines.map(line => {
                const project = (x: number, y: number, z: number) => {
                    let tx = x * cosY - z * sinY;
                    let tz = z * cosY + x * sinY;
                    let ty = y * cosX - tz * sinX;
                    tz = tz * cosX + y * sinX;
                    const p = 800;
                    const s = Math.max(0.1, (p + tz * zoom) / p);
                    
                    // 4D Grid Wave
                    const waveY = is4D ? Math.sin((tx * 0.005) + time4D) * 20 : 0;
                    
                    return { x: cx + tx * s * zoom, y: cy + (ty + waveY) * s * zoom + 300 * zoom, s }; // +300 y offset
                }
                const p1 = project(line.x1, line.y1, line.z1);
                const p2 = project(line.x2, line.y2, line.z2);
                return { p1, p2, opacity: Math.min(p1.s, p2.s) };
            });

            gridGroup.selectAll("line").data(projectedGrid).join("line")
                .attr("x1", d => d.p1.x).attr("y1", d => d.p1.y)
                .attr("x2", d => d.p2.x).attr("y2", d => d.p2.y)
                .attr("stroke", is4D ? "#ff00ff" : "#00f3ff").attr("stroke-opacity", d => d.opacity * (is4D ? 0.05 : 0.1))
                .attr("stroke-width", 1);


            // Project Nodes
            const projectedNodes = data.nodes.map((node, i) => {
                let x = node.x!;
                let z = node.z!;
                
                // 4D Displacement: Nodes breathe in/out from center based on index
                if (is4D) {
                    const breath = Math.sin(time4D + i) * 20;
                    const dist = Math.sqrt(x*x + z*z);
                    if (dist > 0) {
                        x += (x / dist) * breath;
                        z += (z / dist) * breath;
                    }
                }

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
                
                // Apply pulse if selected
                const isSelected = selectedNodeRef.current?.id === node.id;
                const scaleMultiplier = isSelected ? pulse * 1.2 : 1;
                
                const finalScale = scaleFactor * zoom * (node.spawnProgress || 1) * scaleMultiplier; 

                const screenX = cx + x * finalScale; 
                const screenY = cy + y * finalScale;

                return { ...node, screenX, screenY, depth: z, scale: finalScale, isSelected, index: i };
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

            const frontNodes = projectedNodes.filter(n => n.depth > 0);
            const backNodes = projectedNodes.filter(n => n.depth <= 0);

            const drawNodes = (selection: d3.Selection<any, any, any, any>, nodes: any[]) => {
                const groups = selection.selectAll("g.node-group").data(nodes, (d: any) => d.id);
                groups.exit().remove();
                const enter = groups.enter().append("g")
                    .attr("class", "node-group")
                    .attr("cursor", "grab")
                    .on("mousedown", (e, d) => onNodeMouseDown(e, d))
                    .on("click", (e, d) => { e.stopPropagation(); onNodeClick(d); })
                    .on("contextmenu", (e, d) => onNodeContextMenu(e, d));

                // --- VISUAL ELEMENTS ---
                // Outer Ring (Target Lock) for Selected
                enter.append("path").attr("class", "target-ring");
                
                // Connecting Leader Line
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
                        if (is4D) return `hsl(${(time * 0.1 + d.index * 10) % 360}, 100%, 50%)`; // Rainbow cycle in 4D
                        return d.type === 'root' ? '#00f3ff' : d.type === 'topic' ? '#fff' : '#0f0';
                    })
                    .attr("fill-opacity", (d: any) => d.isSelected ? 1 : 0.8)
                    .attr("filter", (d: any) => d.isSelected ? "url(#glowSelected)" : (is4D ? "url(#glitch4d)" : "url(#glow3d)"))
                    .attr("stroke", (d: any) => d.isSelected ? "#fff" : "none")
                    .attr("stroke-width", (d: any) => d.isSelected ? 2 : 0);
                
                merge.select(".inner-ring")
                    .attr("r", (d: any) => d.type === 'root' ? 14 : 9)
                    .attr("stroke-opacity", (d: any) => d.isSelected ? 1 : 0.6)
                    .attr("stroke-width", (d: any) => d.isSelected ? 2 : 1);

                // Update Target Ring
                merge.select(".target-ring")
                     .attr("d", d3.symbol().type(d3.symbolSquare).size(1200))
                     .attr("fill", "none")
                     .attr("stroke", "#ff00ff")
                     .attr("stroke-width", 2)
                     .attr("stroke-dasharray", "5, 5")
                     .attr("opacity", (d: any) => d.isSelected ? 0.8 : 0)
                     .attr("transform", `rotate(${rotate})`);

                // Update Leader Line and Labels
                merge.each(function(d: any) {
                    const el = d3.select(this);
                    // Always show label if selected, otherwise distance check
                    if (d.isSelected || (d.scale > 0.4 && (d.type !== 'subtopic' || d.scale > 0.8))) {
                        // Add Leader Line
                        if (d.isSelected) {
                            el.select(".leader-line")
                              .attr("d", "M 0,0 L 20,-20 L 40,-20")
                              .attr("fill", "none")
                              .attr("stroke", "#00f3ff")
                              .attr("stroke-width", 1)
                              .attr("opacity", 1);
                        } else {
                            el.select(".leader-line").attr("opacity", 0);
                        }

                        if (el.select("text").empty()) {
                            el.append("text")
                                .attr("dy", -15)
                                .attr("text-anchor", "middle")
                                .attr("fill", "#00f3ff")
                                .attr("font-size", "12px")
                                .attr("font-family", "Orbitron")
                                .style("text-shadow", "0 0 5px #000");
                        }
                        
                        const textLabel = el.select("text");
                        textLabel
                          .text(d.name.length > 20 && !d.isSelected ? d.name.substring(0, 18) + '..' : d.name)
                          .attr("fill-opacity", d.isSelected ? 1 : Math.min(1, (d.scale - 0.4) * 2))
                          .attr("font-weight", d.isSelected ? "bold" : "normal")
                          .attr("fill", d.isSelected ? "#fff" : "#00f3ff");

                        // If selected, move text to end of leader line
                        if (d.isSelected) {
                            textLabel
                                .attr("dx", 45)
                                .attr("dy", -16)
                                .attr("text-anchor", "start")
                                .style("font-size", "14px");
                        } else {
                            textLabel
                                .attr("dx", 0)
                                .attr("dy", -15)
                                .attr("text-anchor", "middle")
                                .style("font-size", "12px");
                        }

                    } else {
                        el.select("text").remove();
                        el.select(".leader-line").attr("opacity", 0);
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

                selection.selectAll("line").data(activeLinks).join("line")
                    .attr("x1", (d: any) => d.s.screenX)
                    .attr("y1", (d: any) => d.s.screenY)
                    .attr("x2", (d: any) => d.t.screenX)
                    .attr("y2", (d: any) => d.t.screenY)
                    .attr("stroke", (d: any) => (d.s.isSelected || d.t.isSelected) ? "#fff" : (is4D ? `hsl(${(time * 0.2) % 360}, 100%, 50%)` : "#00f3ff"))
                    .attr("stroke-width", (d: any) => (d.s.isSelected || d.t.isSelected) ? 2 : 1)
                    .attr("stroke-opacity", (d: any) => Math.min(d.s.scale, d.t.scale) * ((d.s.isSelected || d.t.isSelected) ? 0.8 : 0.3));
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
    // Implement 2D D3 Logic here if needed (omitted for brevity based on user request for visuals)
  }, [data, mode, dimensions]);

  return (
    <div ref={containerRef} className="w-full h-full bg-transparent relative">
      <svg ref={svgRef} className="w-full h-full cursor-crosshair" />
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