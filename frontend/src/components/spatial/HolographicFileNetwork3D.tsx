import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  RotateCcw,
  Maximize2,
  Minimize2,
  X,
  FileText,
  ExternalLink,
  GitBranch,
  Calendar,
  FolderKanban,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { DocumentItem, GraphEdge, GraphNode } from "../../types/echo";

export interface HolographicFileNetwork3DProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  documents?: DocumentItem[];
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  searchQuery?: string;
  activeTypeFilter?: string[];
  onSelectNode: (node: GraphNode) => void;
  onSelectEdge: (edge: GraphEdge) => void;
  onClearSelection: () => void;
}

interface HoloNodeItem {
  id: string;
  title: string;
  fileTypeLabel: string;
  entityType: string;
  description: string;
  projectName?: string | null;
  dateLabel?: string | null;
  documentId?: string | null;
  rawNode?: GraphNode;
  basePos: THREE.Vector3;
  pos: THREE.Vector3;
  phase: number;
  isHub: boolean;
}

interface HoloLinkItem {
  id: string;
  sourceId: string;
  targetId: string;
  type: string;
  origin: "extracted" | "inferred" | "document_link";
  explanation: string;
  quote?: string;
  documentName?: string;
  rawEdge?: GraphEdge;
  speed: number;
  offset: number;
}

const HOLO_THEME = {
  deepNavy: "#061426",
  holoBlue: "#168BFF",
  electricCyan: "#49D7FF",
  softIceBlue: "#B9EEFF",
  transparentBlueWhite: "#E6F8FF",
};

function detectWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (c.getContext("webgl2") || c.getContext("webgl"))
    );
  } catch {
    return false;
  }
}

function getEndpointId(ep: string | GraphNode | { id?: string }): string {
  if (typeof ep === "string") return ep;
  return ep?.id ?? "";
}

function inferFileTypeLabel(doc?: DocumentItem, node?: GraphNode): string {
  const sourceName = doc?.file_name || doc?.title || node?.label || "";
  const dotIdx = sourceName.lastIndexOf(".");
  if (dotIdx > 0 && dotIdx < sourceName.length - 1) {
    return sourceName.slice(dotIdx + 1).toUpperCase();
  }
  if (doc?.source_type === "paste") return "NOTE";
  if (node?.type) return node.type.toUpperCase();
  return "FILE";
}

function buildHolographicGraph(
  nodes: GraphNode[],
  edges: GraphEdge[],
  documents: DocumentItem[]
): { items: HoloNodeItem[]; links: HoloLinkItem[] } {
  const docById = new Map<string, DocumentItem>();
  for (const d of documents) docById.set(d.id, d);

  // Match graph nodes to documents where possible; also include ready documents
  // so every ECHO file is represented as its own holographic node
  const itemsMap = new Map<string, HoloNodeItem>();
  const docToNodeId = new Map<string, string>();

  for (const n of nodes) {
    const matchedDoc =
      documents.find(
        (d) =>
          d.title.toLowerCase() === n.label.toLowerCase() ||
          (d.file_name && d.file_name.toLowerCase() === n.label.toLowerCase()) ||
          n.aliases?.some(
            (a) =>
              a.toLowerCase() === d.title.toLowerCase() ||
              (d.file_name && a.toLowerCase() === d.file_name.toLowerCase())
          )
      ) ??
      (n.type === "document"
        ? documents.find((d) =>
            n.label.toLowerCase().includes(d.title.toLowerCase().slice(0, 12))
          )
        : undefined);

    if (matchedDoc) {
      docToNodeId.set(matchedDoc.id, n.id);
    }

    itemsMap.set(n.id, {
      id: n.id,
      title: matchedDoc?.file_name || matchedDoc?.title || n.label,
      fileTypeLabel: inferFileTypeLabel(matchedDoc, n),
      entityType: n.type,
      description: n.description || matchedDoc?.summary || "",
      projectName: matchedDoc?.projects?.name ?? null,
      dateLabel: matchedDoc?.document_date || n.document_date || null,
      documentId: matchedDoc?.id ?? null,
      rawNode: n,
      basePos: new THREE.Vector3(),
      pos: new THREE.Vector3(),
      phase: 0,
      isHub: false,
    });
  }

  for (const d of documents) {
    if (docToNodeId.has(d.id) || itemsMap.has(d.id)) continue;
    itemsMap.set(d.id, {
      id: d.id,
      title: d.file_name || d.title,
      fileTypeLabel: inferFileTypeLabel(d),
      entityType: "document",
      description: d.summary || "",
      projectName: d.projects?.name ?? null,
      dateLabel: d.document_date || null,
      documentId: d.id,
      basePos: new THREE.Vector3(),
      pos: new THREE.Vector3(),
      phase: 0,
      isHub: false,
    });
  }

  const allItems = Array.from(itemsMap.values());
  if (allItems.length === 0) {
    return { items: [], links: [] };
  }

  const degree = new Map<string, number>();
  for (const it of allItems) degree.set(it.id, 0);

  const links: HoloLinkItem[] = [];
  const seenPairs = new Set<string>();

  for (const e of edges) {
    const s = getEndpointId(e.source);
    const t = getEndpointId(e.target);
    if (!itemsMap.has(s) || !itemsMap.has(t) || s === t) continue;
    const pairKey = s < t ? `${s}::${t}::${e.type}` : `${t}::${s}::${e.type}`;
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);

    degree.set(s, (degree.get(s) ?? 0) + 1);
    degree.set(t, (degree.get(t) ?? 0) + 1);

    const ev = e.evidence?.[0];
    links.push({
      id: e.id,
      sourceId: s,
      targetId: t,
      type: e.type,
      origin: e.origin,
      explanation:
        e.explanation ||
        (ev?.quote
          ? `Connected via "${ev.quote}" (${ev.document_name || "Source"})`
          : `Related in ECHO knowledge graph (${e.type.replace(/_/g, " ").toLowerCase()})`),
      quote: ev?.quote,
      documentName: ev?.document_name,
      rawEdge: e,
      speed: 0.22 + ((links.length * 17) % 10) * 0.018,
      offset: ((links.length * 31) % 100) / 100,
    });
  }

  // Connect unlinked file nodes sharing the same project or evidence document
  const byProject = new Map<string, string[]>();
  for (const it of allItems) {
    if (it.projectName) {
      const list = byProject.get(it.projectName) ?? [];
      list.push(it.id);
      byProject.set(it.projectName, list);
    }
  }
  for (const [projName, ids] of byProject.entries()) {
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = ids[i];
        const b = ids[j];
        const key = a < b ? `${a}::${b}::PROJECT` : `${b}::${a}::PROJECT`;
        if (!seenPairs.has(key)) {
          seenPairs.add(key);
          degree.set(a, (degree.get(a) ?? 0) + 1);
          degree.set(b, (degree.get(b) ?? 0) + 1);
          links.push({
            id: `proj-${a}-${b}`,
            sourceId: a,
            targetId: b,
            type: "SHARED_PROJECT",
            origin: "document_link",
            explanation: `Both files belong to project "${projName}".`,
            speed: 0.24,
            offset: ((links.length * 19) % 100) / 100,
          });
        }
      }
    }
  }

  // Position nodes in a calm 3D molecular holographic constellation
  const sortedByDegree = [...allItems].sort(
    (a, b) => (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0)
  );
  const hubId = sortedByDegree[0]?.id;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  allItems.forEach((item, idx) => {
    item.phase = idx * 0.65;
    item.isHub = item.id === hubId && allItems.length > 1;
    if (item.isHub) {
      item.basePos.set(0, 0.2, 0);
      item.pos.copy(item.basePos);
      return;
    }
    const i = Math.max(0, idx - (item.isHub ? 0 : 1));
    const denom = Math.max(1, allItems.length - 1);
    const y = 1 - (i / denom) * 2;
    const rAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    const shell = 5.4 + ((idx % 3) * 1.45);

    item.basePos.set(
      Math.cos(theta) * rAtY * shell,
      y * shell * 0.68,
      Math.sin(theta) * rAtY * shell
    );
    item.pos.copy(item.basePos);
  });

  return { items: allItems, links };
}

export function HolographicFileNetwork3D({
  nodes,
  edges,
  documents = [],
  selectedNodeId,
  selectedEdgeId,
  searchQuery = "",
  activeTypeFilter = [],
  onSelectNode,
  onSelectEdge,
  onClearSelection,
}: HolographicFileNetwork3DProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);

  const [webglOk] = useState<boolean>(() => detectWebGL());
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isHidden, setIsHidden] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [resetTick, setResetTick] = useState(0);
  const labelElsRef = useRef<Record<string, HTMLButtonElement | null>>({});

  const selectedNodeRef = useRef<string | null>(selectedNodeId);
  const selectedEdgeRef = useRef<string | null>(selectedEdgeId);
  const hoveredIdRef = useRef<string | null>(hoveredId);
  const searchRef = useRef<string>(searchQuery.trim().toLowerCase());
  const typeFilterRef = useRef<string[]>(activeTypeFilter);
  const cameraGoalRef = useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
  } | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  useEffect(() => {
    selectedNodeRef.current = selectedNodeId;
  }, [selectedNodeId]);

  useEffect(() => {
    selectedEdgeRef.current = selectedEdgeId;
  }, [selectedEdgeId]);

  useEffect(() => {
    hoveredIdRef.current = hoveredId;
  }, [hoveredId]);

  useEffect(() => {
    searchRef.current = searchQuery.trim().toLowerCase();
  }, [searchQuery]);

  useEffect(() => {
    typeFilterRef.current = activeTypeFilter;
  }, [activeTypeFilter]);

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const onVis = () => setIsHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(document.fullscreenElement === wrapRef.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const { items, links } = useMemo(
    () => buildHolographicGraph(nodes, edges, documents),
    [nodes, edges, documents]
  );

  const itemById = useMemo(() => {
    const m = new Map<string, HoloNodeItem>();
    for (const it of items) m.set(it.id, it);
    return m;
  }, [items]);

  const selectedItem = selectedNodeId ? itemById.get(selectedNodeId) ?? null : null;
  const selectedLink = selectedEdgeId
    ? links.find((l) => l.id === selectedEdgeId) ?? null
    : null;

  const connectedItems = useMemo(() => {
    if (!selectedNodeId) return [];
    const ids = new Set<string>();
    for (const l of links) {
      if (l.sourceId === selectedNodeId) ids.add(l.targetId);
      if (l.targetId === selectedNodeId) ids.add(l.sourceId);
    }
    return Array.from(ids)
      .map((id) => itemById.get(id))
      .filter((x): x is HoloNodeItem => Boolean(x));
  }, [selectedNodeId, links, itemById]);

  const firstLinkForSelected = useMemo(() => {
    if (!selectedNodeId) return null;
    return (
      links.find(
        (l) => l.sourceId === selectedNodeId || l.targetId === selectedNodeId
      ) ?? null
    );
  }, [selectedNodeId, links]);

  const triggerSelectItem = useCallback(
    (item: HoloNodeItem) => {
      if (item.rawNode) {
        onSelectNode(item.rawNode);
      } else {
        onSelectNode({
          id: item.id,
          label: item.title,
          type: item.entityType,
          aliases: [item.title],
          description: item.description,
          document_date: item.dateLabel ?? undefined,
        });
      }
    },
    [onSelectNode]
  );

  useEffect(() => {
    if (!selectedNodeId || !cameraRef.current || !controlsRef.current) return;
    const targetItem = itemById.get(selectedNodeId);
    if (!targetItem) return;
    const goalTarget = targetItem.basePos.clone();
    const offset = cameraRef.current.position
      .clone()
      .sub(controlsRef.current.target);
    if (offset.lengthSq() < 0.001) offset.set(0, 2.2, 12.5);
    offset.normalize().multiplyScalar(8.5);
    cameraGoalRef.current = {
      target: goalTarget,
      pos: goalTarget.clone().add(offset),
    };
  }, [selectedNodeId, itemById]);

  const handleReset = useCallback(() => {
    onClearSelection();
    setResetTick((t) => t + 1);
    if (cameraRef.current && controlsRef.current) {
      cameraGoalRef.current = {
        pos: new THREE.Vector3(0, 3.0, 15.8),
        target: new THREE.Vector3(0, 0, 0),
      };
    }
  }, [onClearSelection]);

  const handleFullscreen = useCallback(async () => {
    const el = wrapRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  }, []);

  useEffect(() => {
    if (!webglOk) return;
    const host = hostRef.current;
    if (!host || items.length === 0) return;

    const width = Math.max(host.clientWidth, 320);
    const height = Math.max(host.clientHeight, 380);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(HOLO_THEME.deepNavy);
    scene.fog = new THREE.FogExp2(HOLO_THEME.deepNavy, 0.022);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 120);
    camera.position.set(0, 3.0, 15.8);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    host.innerHTML = "";
    host.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.rotateSpeed = 0.7;
    controls.zoomSpeed = 0.85;
    controls.panSpeed = 0.65;
    controls.minDistance = 4.0;
    controls.maxDistance = 32;
    controlsRef.current = controls;

    const cancelGoal = () => {
      cameraGoalRef.current = null;
    };
    controls.addEventListener("start", cancelGoal);

    const holoGroup = new THREE.Group();
    scene.add(holoGroup);

    // Subtle holographic floor grid ring (no solid surfaces)
    const baseRingGeo = new THREE.RingGeometry(4.2, 4.26, 72);
    baseRingGeo.rotateX(-Math.PI / 2);
    const baseRingMat = new THREE.MeshBasicMaterial({
      color: HOLO_THEME.holoBlue,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const baseRing = new THREE.Mesh(baseRingGeo, baseRingMat);
    baseRing.position.y = -4.6;
    holoGroup.add(baseRing);

    const outerRingGeo = new THREE.RingGeometry(7.6, 7.65, 96);
    outerRingGeo.rotateX(-Math.PI / 2);
    const outerRing = new THREE.Mesh(outerRingGeo, baseRingMat);
    outerRing.position.y = -4.6;
    holoGroup.add(outerRing);

    // Transparent wireframe holographic file structures (NO solid spheres/cubes)
    const wireGeo = new THREE.IcosahedronGeometry(0.44, 1);
    const outerHaloGeo = new THREE.RingGeometry(0.58, 0.63, 36);
    const innerCoreGeo = new THREE.OctahedronGeometry(0.16, 0);

    interface NodeVisual {
      group: THREE.Group;
      wireMesh: THREE.LineSegments;
      haloMesh: THREE.Mesh;
      coreMesh: THREE.LineSegments;
      wireMat: THREE.LineBasicMaterial;
      haloMat: THREE.MeshBasicMaterial;
      coreMat: THREE.LineBasicMaterial;
    }

    const edgesWireGeo = new THREE.EdgesGeometry(wireGeo);
    const coreWireGeo = new THREE.EdgesGeometry(innerCoreGeo);

    const nodeVisuals: NodeVisual[] = items.map((item) => {
      const group = new THREE.Group();
      group.position.copy(item.basePos);
      const scale = item.isHub ? 1.32 : 1.0;

      const wireMat = new THREE.LineBasicMaterial({
        color: HOLO_THEME.electricCyan,
        transparent: true,
        opacity: 0.78,
      });
      const wireMesh = new THREE.LineSegments(edgesWireGeo, wireMat);
      wireMesh.scale.setScalar(scale);
      group.add(wireMesh);

      const haloMat = new THREE.MeshBasicMaterial({
        color: HOLO_THEME.holoBlue,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      });
      const haloMesh = new THREE.Mesh(outerHaloGeo, haloMat);
      haloMesh.scale.setScalar(scale);
      group.add(haloMesh);

      const coreMat = new THREE.LineBasicMaterial({
        color: HOLO_THEME.transparentBlueWhite,
        transparent: true,
        opacity: 0.65,
      });
      const coreMesh = new THREE.LineSegments(coreWireGeo, coreMat);
      coreMesh.scale.setScalar(scale);
      group.add(coreMesh);

      holoGroup.add(group);
      return { group, wireMesh, haloMesh, coreMesh, wireMat, haloMat, coreMat };
    });

    // Connection lines (LineSegments)
    const linkCount = links.length;
    const linePositions = new Float32Array(linkCount * 2 * 3);
    const lineColors = new Float32Array(linkCount * 2 * 3);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position", new THREE.BufferAttribute(linePositions, 3));
    lineGeo.setAttribute("color", new THREE.BufferAttribute(lineColors, 3));

    const lineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.58,
    });
    const lineSegs = new THREE.LineSegments(lineGeo, lineMat);
    holoGroup.add(lineSegs);

    // Neural data-flow pulse particles travelling along active connections
    const pulseCount = Math.min(Math.max(linkCount * 2, 12), 140);
    const pulsePositions = new Float32Array(pulseCount * 3);
    const pulseGeo = new THREE.BufferGeometry();
    pulseGeo.setAttribute("position", new THREE.BufferAttribute(pulsePositions, 3));
    const pulseMat = new THREE.PointsMaterial({
      color: HOLO_THEME.transparentBlueWhite,
      size: 0.13,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const pulsePoints = new THREE.Points(pulseGeo, pulseMat);
    holoGroup.add(pulsePoints);

    const colLineDefault = new THREE.Color(HOLO_THEME.holoBlue);
    const colLineBright = new THREE.Color(HOLO_THEME.electricCyan);
    const colLineDim = new THREE.Color("#133558");

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(-99, -99);
    let downPos = { x: 0, y: 0 };
    let lastClick = { id: "", time: 0 };

    function setNdc(clientX: number, clientY: number) {
      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    }

    function hitNode(): HoloNodeItem | null {
      raycaster.setFromCamera(pointerNdc, camera);
      const hitMeshes = nodeVisuals.map((v) => v.haloMesh);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const idx = hitMeshes.indexOf(hits[0].object as THREE.Mesh);
        if (idx >= 0) return items[idx] ?? null;
      }
      return null;
    }

    function hitLink(): HoloLinkItem | null {
      if (linkCount === 0) return null;
      raycaster.setFromCamera(pointerNdc, camera);
      const localRay = raycaster.ray.clone().applyMatrix4(holoGroup.matrixWorld.clone().invert());
      const aPt = new THREE.Vector3();
      const bPt = new THREE.Vector3();
      let best: HoloLinkItem | null = null;
      let minDist = 0.25;
      for (const l of links) {
        const s = itemById.get(l.sourceId);
        const t = itemById.get(l.targetId);
        if (!s || !t) continue;
        localRay.distanceSqToSegment(s.pos, t.pos, aPt, bPt);
        const d = Math.sqrt(aPt.distanceToSquared(bPt));
        if (d < minDist) {
          minDist = d;
          best = l;
        }
      }
      return best;
    }

    const onMove = (e: PointerEvent) => {
      setNdc(e.clientX, e.clientY);
      const nHit = hitNode();
      if (nHit) {
        hoveredIdRef.current = nHit.id;
        setHoveredId(nHit.id);
        renderer.domElement.style.cursor = "pointer";
      } else {
        hoveredIdRef.current = null;
        setHoveredId(null);
        const lHit = hitLink();
        renderer.domElement.style.cursor = lHit ? "pointer" : "grab";
      }
    };

    const onDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
      setNdc(e.clientX, e.clientY);
    };

    const onUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
      setNdc(e.clientX, e.clientY);
      const nHit = hitNode();
      if (nHit) {
        const now = performance.now();
        if (lastClick.id === nHit.id && now - lastClick.time < 340) {
          cameraGoalRef.current = {
            target: nHit.basePos.clone(),
            pos: nHit.basePos.clone().add(new THREE.Vector3(0, 1.2, 5.4)),
          };
        }
        lastClick = { id: nHit.id, time: now };
        triggerSelectItem(nHit);
        return;
      }
      const lHit = hitLink();
      if (lHit?.rawEdge) {
        onSelectEdge(lHit.rawEdge);
        return;
      }
      onClearSelection();
    };

    const dom = renderer.domElement;
    dom.addEventListener("pointermove", onMove);
    dom.addEventListener("pointerdown", onDown);
    dom.addEventListener("pointerup", onUp);

    let canvasWidth = width;
    let canvasHeight = height;
    const onResize = () => {
      if (!host) return;
      const w = Math.max(host.clientWidth, 320);
      const h = Math.max(host.clientHeight, 380);
      canvasWidth = w;
      canvasHeight = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    const startMs = performance.now();
    let raf = 0;
    const _projVec = new THREE.Vector3();

    const getNeighbors = (id: string | null): Set<string> => {
      const set = new Set<string>();
      if (!id) return set;
      set.add(id);
      for (const l of links) {
        if (l.sourceId === id) set.add(l.targetId);
        if (l.targetId === id) set.add(l.sourceId);
      }
      return set;
    };

    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      if (isHidden) return;

      const t = (now - startMs) / 1000;
      const intro = reducedMotion ? 1 : Math.min(1, t / 1.1);
      const ease = 1 - Math.pow(1 - intro, 3);

      if (!reducedMotion) {
        holoGroup.rotation.y = t * 0.035;
      } else {
        holoGroup.rotation.y = 0;
      }

      const activeId = selectedNodeRef.current ?? hoveredIdRef.current;
      const focusSet = getNeighbors(activeId);
      const hasFocus = focusSet.size > 0;
      const q = searchRef.current;
      const types = typeFilterRef.current;

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const vis = nodeVisuals[i];
        const bob = reducedMotion ? 0 : Math.sin(t * 0.9 + it.phase) * 0.07;
        it.pos.set(
          it.basePos.x * ease,
          (it.basePos.y + bob) * ease,
          it.basePos.z * ease
        );
        vis.group.position.copy(it.pos);
        vis.haloMesh.lookAt(camera.position);

        if (!reducedMotion) {
          vis.wireMesh.rotation.y = t * 0.28 + it.phase;
          vis.coreMesh.rotation.x = -t * 0.42;
        }

        const isSel = it.id === selectedNodeRef.current;
        const isHov = it.id === hoveredIdRef.current;
        const isRel = focusSet.has(it.id);
        const matchQ =
          !q ||
          it.title.toLowerCase().includes(q) ||
          it.fileTypeLabel.toLowerCase().includes(q);
        const matchT = types.length === 0 || types.includes(it.entityType);
        const dimmed = !matchQ || !matchT || (hasFocus && !isRel);

        const baseS = it.isHub ? 1.32 : 1.0;
        const boost = isSel ? 1.24 : isHov ? 1.14 : 1.0;
        const s = Math.max(0.001, baseS * boost * ease);
        vis.wireMesh.scale.setScalar(s);
        vis.haloMesh.scale.setScalar(s);
        vis.coreMesh.scale.setScalar(s);

        vis.wireMat.color.set(
          isSel || isHov ? HOLO_THEME.transparentBlueWhite : HOLO_THEME.electricCyan
        );
        vis.wireMat.opacity = dimmed ? 0.22 : isSel || isHov ? 0.96 : 0.78;
        vis.haloMat.opacity = dimmed ? 0.08 : isSel || isHov ? 0.52 : 0.3;
        vis.coreMat.opacity = dimmed ? 0.18 : 0.82;
      }

      // Update lines
      const lPos = lineGeo.getAttribute("position") as THREE.BufferAttribute;
      const lCol = lineGeo.getAttribute("color") as THREE.BufferAttribute;

      for (let i = 0; i < linkCount; i++) {
        const l = links[i];
        const s = itemById.get(l.sourceId);
        const tgt = itemById.get(l.targetId);
        const idx6 = i * 6;
        if (!s || !tgt) continue;

        const endPt = new THREE.Vector3().lerpVectors(s.pos, tgt.pos, ease);
        lPos.array[idx6] = s.pos.x;
        lPos.array[idx6 + 1] = s.pos.y;
        lPos.array[idx6 + 2] = s.pos.z;
        lPos.array[idx6 + 3] = endPt.x;
        lPos.array[idx6 + 4] = endPt.y;
        lPos.array[idx6 + 5] = endPt.z;

        const touches =
          activeId !== null && (l.sourceId === activeId || l.targetId === activeId);
        const isEdgeSel = l.id === selectedEdgeRef.current;

        let col = colLineDefault;
        if (isEdgeSel || touches) {
          col = colLineBright;
        } else if (hasFocus) {
          col = colLineDim;
        }

        lCol.array[idx6] = col.r;
        lCol.array[idx6 + 1] = col.g;
        lCol.array[idx6 + 2] = col.b;
        lCol.array[idx6 + 3] = col.r;
        lCol.array[idx6 + 4] = col.g;
        lCol.array[idx6 + 5] = col.b;
      }
      lPos.needsUpdate = true;
      lCol.needsUpdate = true;

      // Minimal neural data pulses travelling along links
      const pAttr = pulseGeo.getAttribute("position") as THREE.BufferAttribute;
      for (let p = 0; p < pulseCount; p++) {
        const i3 = p * 3;
        if (linkCount === 0 || reducedMotion) {
          pAttr.array[i3] = 0;
          pAttr.array[i3 + 1] = -999;
          pAttr.array[i3 + 2] = 0;
          continue;
        }
        const link = links[p % linkCount];
        const s = itemById.get(link.sourceId);
        const tgt = itemById.get(link.targetId);
        if (!s || !tgt) continue;
        const progress = ((t * link.speed + link.offset + p * 0.37) % 1 + 1) % 1;
        pAttr.array[i3] = s.pos.x + (tgt.pos.x - s.pos.x) * progress;
        pAttr.array[i3 + 1] = s.pos.y + (tgt.pos.y - s.pos.y) * progress;
        pAttr.array[i3 + 2] = s.pos.z + (tgt.pos.z - s.pos.z) * progress;
      }
      pAttr.needsUpdate = true;

      if (cameraGoalRef.current) {
        const g = cameraGoalRef.current;
        camera.position.lerp(g.pos, 0.08);
        controls.target.lerp(g.target, 0.08);
        if (
          camera.position.distanceTo(g.pos) < 0.05 &&
          controls.target.distanceTo(g.target) < 0.05
        ) {
          cameraGoalRef.current = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const el = labelElsRef.current[it.id];
        if (!el) continue;

        _projVec.set(it.pos.x, it.pos.y + (it.isHub ? 0.85 : 0.65), it.pos.z);
        _projVec.applyMatrix4(holoGroup.matrixWorld);
        _projVec.project(camera);

        if (_projVec.z >= 1) {
          el.style.display = "none";
          continue;
        }
        el.style.display = "block";
        const x = (_projVec.x * 0.5 + 0.5) * canvasWidth;
        const y = (-_projVec.y * 0.5 + 0.5) * canvasHeight;
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;

        const isSel = it.id === selectedNodeRef.current;
        const isHov = it.id === hoveredIdRef.current;
        const isRel = focusSet.has(it.id);
        const matchQ =
          !q ||
          it.title.toLowerCase().includes(q) ||
          it.fileTypeLabel.toLowerCase().includes(q);
        const matchT = types.length === 0 || types.includes(it.entityType);
        const dimmed = !matchQ || !matchT || (hasFocus && !isRel);
        const highlighted = isSel || isHov || (hasFocus && isRel);
        el.style.opacity = dimmed ? "0.28" : highlighted ? "1" : "0.85";
      }
    };

    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      controls.removeEventListener("start", cancelGoal);
      dom.removeEventListener("pointermove", onMove);
      dom.removeEventListener("pointerdown", onDown);
      dom.removeEventListener("pointerup", onUp);
      window.removeEventListener("resize", onResize);
      controls.dispose();
      wireGeo.dispose();
      edgesWireGeo.dispose();
      outerHaloGeo.dispose();
      innerCoreGeo.dispose();
      coreWireGeo.dispose();
      baseRingGeo.dispose();
      outerRingGeo.dispose();
      baseRingMat.dispose();
      lineGeo.dispose();
      lineMat.dispose();
      pulseGeo.dispose();
      pulseMat.dispose();
      nodeVisuals.forEach((v) => {
        v.wireMat.dispose();
        v.haloMat.dispose();
        v.coreMat.dispose();
      });
      renderer.dispose();
    };
  }, [
    webglOk,
    items,
    links,
    itemById,
    reducedMotion,
    isHidden,
    resetTick,
    triggerSelectItem,
    onSelectEdge,
    onClearSelection,
  ]);

  if (!webglOk) {
    return (
      <div className="bg-[#061426] text-[#E6F8FF] border border-[#168BFF]/30 rounded-2xl p-8 text-center space-y-2">
        <p className="text-sm font-semibold text-[#B9EEFF]">
          Holographic 3D View Unavailable
        </p>
        <p className="text-xs text-[#B9EEFF]/75 max-w-md mx-auto">
          WebGL is not available in this browser context. Use the Graph or List view to inspect file relationships.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={wrapRef}
      className={`relative bg-[#061426] border border-[#168BFF]/30 rounded-2xl overflow-hidden text-[#E6F8FF] select-none ${
        isFullscreen ? "fixed inset-0 z-50 rounded-none" : "h-[560px]"
      }`}
    >
      {/* Top Minimal Holographic Bar */}
      <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto inline-flex items-center gap-2 bg-[#061426]/85 backdrop-blur-md border border-[#168BFF]/30 rounded-xl px-3 py-1.5 text-xs">
          <span className="h-2 w-2 rounded-full bg-[#49D7FF]" />
          <span className="font-medium text-[#E6F8FF]">Holographic File Network</span>
          <span className="text-[#B9EEFF]/70">
            · {items.length} files · {links.length} links
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 bg-[#061426]/85 hover:bg-[#168BFF]/20 border border-[#168BFF]/30 text-[#E6F8FF] rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#49D7FF]" />
            Reset
          </button>
          <button
            type="button"
            onClick={() => void handleFullscreen()}
            className="inline-flex items-center gap-1 bg-[#061426]/85 hover:bg-[#168BFF]/20 border border-[#168BFF]/30 text-[#E6F8FF] rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors"
            title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5 text-[#49D7FF]" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5 text-[#49D7FF]" />
            )}
          </button>
        </div>
      </div>

      {/* Three.js Canvas */}
      <div ref={hostRef} className="w-full h-full" />

      {/* Floating File Names Above Each Holographic Node */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {items.map((it) => {
          const isSel = it.id === selectedNodeId;
          const isHov = it.id === hoveredId;
          const showFull = isSel || isHov;
          return (
            <button
              key={it.id}
              ref={(el) => {
                labelElsRef.current[it.id] = el;
              }}
              type="button"
              onClick={() => triggerSelectItem(it)}
              style={{ willChange: "transform, opacity" }}
              className={`pointer-events-auto absolute top-0 left-0 px-2 py-0.5 rounded-md text-[11px] tracking-tight whitespace-nowrap ${
                showFull
                  ? "bg-[#061426]/90 text-[#E6F8FF] border border-[#49D7FF]/60 font-medium"
                  : "bg-[#061426]/70 text-[#B9EEFF] border border-[#168BFF]/25"
              }`}
            >
              {showFull
                ? it.title
                : it.title.length > 26
                ? `${it.title.slice(0, 24)}…`
                : it.title}
            </button>
          );
        })}
      </div>

      {/* Contextual File Inspector Drawer */}
      {selectedItem && (
        <aside className="absolute top-14 right-3 z-30 w-80 max-w-[calc(100vw-2rem)] bg-[#061426]/92 backdrop-blur-md border border-[#49D7FF]/40 rounded-2xl p-4 text-xs space-y-3 shadow-2xl">
          <div className="flex items-start justify-between gap-2 border-b border-[#168BFF]/25 pb-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#49D7FF]">
                <FileText className="h-3 w-3" />
                <span>{selectedItem.fileTypeLabel}</span>
              </div>
              <h4 className="text-sm font-semibold text-[#E6F8FF] mt-0.5 break-words">
                {selectedItem.title}
              </h4>
            </div>
            <button
              type="button"
              onClick={onClearSelection}
              className="text-[#B9EEFF]/70 hover:text-[#E6F8FF] p-0.5"
              aria-label="Close file inspector"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {selectedItem.description && (
            <p className="text-[#B9EEFF]/85 leading-relaxed line-clamp-4">
              {selectedItem.description}
            </p>
          )}

          <div className="flex flex-wrap gap-3 text-[11px] text-[#B9EEFF]/75">
            {selectedItem.projectName && (
              <span className="inline-flex items-center gap-1">
                <FolderKanban className="h-3 w-3 text-[#49D7FF]" />
                {selectedItem.projectName}
              </span>
            )}
            {selectedItem.dateLabel && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3 text-[#49D7FF]" />
                {selectedItem.dateLabel}
              </span>
            )}
          </div>

          {connectedItems.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] uppercase tracking-wider font-semibold text-[#49D7FF]">
                Connected Files ({connectedItems.length})
              </p>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {connectedItems.slice(0, 8).map((rel) => (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => triggerSelectItem(rel)}
                    className="px-2 py-1 rounded-lg bg-[#168BFF]/15 hover:bg-[#168BFF]/30 border border-[#168BFF]/35 text-[11px] text-[#E6F8FF] truncate max-w-[140px]"
                  >
                    {rel.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          {firstLinkForSelected?.explanation && (
            <div className="bg-[#168BFF]/10 border border-[#168BFF]/25 rounded-xl p-2.5 space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#49D7FF] flex items-center gap-1">
                <GitBranch className="h-3 w-3" />
                Relationship ({firstLinkForSelected.type.replace(/_/g, " ")})
              </p>
              <p className="text-[11px] text-[#E6F8FF]/90 leading-relaxed">
                {firstLinkForSelected.explanation}
              </p>
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            {selectedItem.documentId ? (
              <Link
                to={`/knowledge?doc=${encodeURIComponent(selectedItem.documentId)}`}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#168BFF] hover:bg-[#49D7FF] hover:text-[#061426] text-[#E6F8FF] font-medium py-1.5 px-3 transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open File
              </Link>
            ) : (
              <Link
                to="/knowledge"
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#168BFF]/20 hover:bg-[#168BFF]/30 border border-[#168BFF]/40 text-[#E6F8FF] font-medium py-1.5 px-3 transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Knowledge Library
              </Link>
            )}
          </div>
        </aside>
      )}

      {/* Selected Connection Inspector */}
      {selectedLink && !selectedItem && (
        <aside className="absolute top-14 right-3 z-30 w-80 max-w-[calc(100vw-2rem)] bg-[#061426]/92 backdrop-blur-md border border-[#49D7FF]/40 rounded-2xl p-4 text-xs space-y-2 shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#49D7FF]">
                {selectedLink.type.replace(/_/g, " ")}
              </span>
              <p className="text-xs font-semibold text-[#E6F8FF] mt-0.5">
                {itemById.get(selectedLink.sourceId)?.title ?? "File"} ↔{" "}
                {itemById.get(selectedLink.targetId)?.title ?? "File"}
              </p>
            </div>
            <button
              type="button"
              onClick={onClearSelection}
              className="text-[#B9EEFF]/70 hover:text-[#E6F8FF]"
              aria-label="Close connection details"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="text-[11px] text-[#B9EEFF]/90 leading-relaxed">
            {selectedLink.explanation}
          </p>
          {selectedLink.quote && (
            <p className="text-[11px] italic text-[#E6F8FF]/85 border-l-2 border-[#49D7FF] pl-2">
              &ldquo;{selectedLink.quote}&rdquo;
            </p>
          )}
        </aside>
      )}

      {/* Minimal Bottom Hint */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-20 flex items-center justify-between text-[11px] text-[#B9EEFF]/75">
        <div className="bg-[#061426]/80 backdrop-blur-md border border-[#168BFF]/25 rounded-xl px-3 py-1.5 inline-flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#49D7FF]" />
          <span>Wireframe nodes · Neural pulse flow</span>
        </div>
        <div className="hidden sm:block bg-[#061426]/80 backdrop-blur-md border border-[#168BFF]/25 rounded-xl px-3 py-1.5">
          Drag to orbit · Scroll to zoom · Click file to inspect
        </div>
      </div>
    </div>
  );
}
