import ELK from "elkjs/lib/elk.bundled.js";
import type { FeatureSpec } from "@prism/core";

const elk = new ELK();

export interface NodePosition {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * 使用 elkjs 自动对 6 维 FeatureSpec 的有向流图进行层级排版，彻底零手工画图。
 */
export async function computeAutoFlowLayout(
  spec: FeatureSpec,
): Promise<Record<string, NodePosition>> {
  const graph = {
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": "RIGHT",
      "elk.spacing.nodeNode": "64",
      "elk.layered.spacing.nodeNodeBetweenLayers": "120",
      "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
      "elk.edgeRouting": "SPLINES",
    },
    children: spec.nodes.map((node) => ({
      id: node.id,
      width: node.nodeType === "gate" ? 260 : 250,
      height: node.stateTransition ? 136 : 114,
    })),
    edges: spec.edges.map((edge) => ({
      id: edge.id,
      sources: [edge.source],
      targets: [edge.target],
    })),
  };

  try {
    const laidOut = await elk.layout(graph);
    const positions: Record<string, NodePosition> = {};
    for (const child of laidOut.children ?? []) {
      positions[child.id] = {
        x: Math.round(child.x ?? 0),
        y: Math.round(child.y ?? 0),
        width: child.width ?? 250,
        height: child.height ?? 116,
      };
    }
    return positions;
  } catch {
    // Deterministic fallback grid layout if ELK throws on malformed draft graphs
    const positions: Record<string, NodePosition> = {};
    spec.nodes.forEach((node, idx) => {
      positions[node.id] = {
        x: (idx % 3) * 320,
        y: Math.floor(idx / 3) * 180,
        width: 250,
        height: 116,
      };
    });
    return positions;
  }
}
