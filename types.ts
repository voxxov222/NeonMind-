
export interface GraphNode {
  id: string;
  name: string;
  type: 'root' | 'topic' | 'subtopic' | 'entity';
  val: number; // Size/Importance
  description?: string;
  expanded?: boolean;
  x?: number;
  y?: number;
  z?: number; // 3D depth
  fx?: number | null;
  fy?: number | null;
  vx?: number;
  vy?: number;
  vz?: number;
  spawnProgress?: number; // For enter animation (0 to 1)
}

export interface GraphLink {
  source: string | GraphNode;
  target: string | GraphNode;
  color?: string;
}

export interface GraphData {
  nodes: GraphNode[];
  links: GraphLink[];
}

export interface SearchResult {
  summary: string;
  relatedTopics: { name: string; description: string }[];
  links: { title: string; uri: string }[];
}

export interface DeepAnalysisResult {
  analysis: string;
  newConcepts: { name: string; description: string }[];
}

export interface ChatMessage {
  role: 'user' | 'system';
  content: string;
  dataPayload?: GraphData; // Optional data payload to merge into the graph
  timestamp: number;
}

export enum VisualMode {
  NETWORK_2D = '2D Network',
  ORBITAL_3D = '3D Orbital',
  HOLOGRAPHIC_4D = '4D Holographic',
  DATA_SCAPE = 'Cyber Topology', // New Mode
}
