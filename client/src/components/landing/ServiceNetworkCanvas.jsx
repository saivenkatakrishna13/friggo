import { useEffect, useRef } from 'react';
import {
  Color,
  DirectionalLight,
  EdgesGeometry,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  QuadraticBezierCurve3,
  Raycaster,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';

const NODE_POSITIONS = [
  [2.55, 0.75, 0.4],
  [-2.45, 1.05, -0.4],
  [-2.85, -0.25, 0.5],
  [-2.0, -1.35, 0.2],
  [-0.75, -1.75, -0.5],
  [0.8, -1.65, 0.5],
  [2.15, -1.15, -0.2],
  [2.85, 0.05, -0.6],
  [1.65, 1.55, -0.3],
  [0.2, 1.8, 0.6],
];

const OUTER_LINKS = [
  [1, 2],
  [3, 4],
  [5, 6],
  [7, 8],
  [9, 1],
];

// Per-stage visual language. The camera stays close to the same distance.
const STAGE_VISUALS = {
  reported: {
    speed: 0.65,
    cameraZ: 8.6,
    pulseRate: 2.1,
    pulseAmp: 0.06,
    incidentRole: 'amber',
    incidentPathOpacity: 0.62,
    normalPathOpacity: 0.27,
    signalScale: 1,
  },
  investigating: {
    speed: 1.2,
    cameraZ: 8.35,
    pulseRate: 1.7,
    pulseAmp: 0.05,
    incidentRole: 'violet',
    incidentPathOpacity: 0.82,
    normalPathOpacity: 0.46,
    signalScale: 1.1,
  },
  monitoring: {
    speed: 0.95,
    cameraZ: 8.5,
    pulseRate: 1.5,
    pulseAmp: 0.05,
    incidentRole: 'node',
    incidentPathOpacity: 0.64,
    normalPathOpacity: 0.36,
    signalScale: 1,
  },
  resolved: {
    speed: 0.6,
    cameraZ: 8.75,
    pulseRate: 1.25,
    pulseAmp: 0.09,
    incidentRole: 'green',
    incidentPathOpacity: 0.56,
    normalPathOpacity: 0.3,
    signalScale: 0.95,
  },
};

const PALETTE = {
  dark: {
    core: 0x7c6cff,
    coreEdge: 0x9d92ff,
    node: 0x56c9ff,
    path: 0x56c9ff,
    signal: 0xb8ecff,
    amber: 0xf5bd62,
    violet: 0xa59bff,
    green: 0x58dda5,
  },
  light: {
    core: 0x5947e0,
    coreEdge: 0x5947e0,
    node: 0x007fa8,
    path: 0x007fa8,
    signal: 0x005e80,
    amber: 0xb97800,
    violet: 0x4936d6,
    green: 0x087a50,
  },
};

const LIGHTING = {
  dark: {
    hemisphereSky: 0xdbe4ff,
    hemisphereGround: 0x08090d,
    hemisphereIntensity: 1.6,
    keyIntensity: 2.2,
    fill: 0x7c6cff,
    fillIntensity: 9,
  },
  light: {
    hemisphereSky: 0xffffff,
    hemisphereGround: 0xe6e9f2,
    hemisphereIntensity: 2.2,
    keyIntensity: 1.5,
    fill: 0x5947e0,
    fillIntensity: 4,
  },
};

function damp(current, target, delta, rate) {
  return current + (target - current) * (1 - Math.exp(-delta * rate));
}

function createOuterCurve(startVector, endVector) {
  const control = startVector.clone().add(endVector).multiplyScalar(0.5);
  control.z += 1;
  control.y += 0.18;
  return new QuadraticBezierCurve3(startVector, control, endVector);
}

function incidentColorFor(stage, palette) {
  const role = (STAGE_VISUALS[stage] ?? STAGE_VISUALS.reported).incidentRole;
  return palette[role] ?? palette.amber;
}

function targetColor(role, palette, stage) {
  if (
    role === 'incident' ||
    role === 'incidentPath' ||
    role === 'incidentSignal' ||
    role === 'incidentRing'
  ) {
    return incidentColorFor(stage, palette);
  }
  return null;
}

export default function ServiceNetworkCanvas({ stage, theme, onError }) {
  const containerRef = useRef(null);
  const controllerRef = useRef(null);
  const visualStateRef = useRef({ stage, theme });

  useEffect(() => {
    visualStateRef.current = { stage, theme };
    const controller = controllerRef.current;
    if (controller) {
      controller.updateVisuals();
      controller.renderStatic();
    }
  }, [stage, theme]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return undefined;
    }

    let renderer;
    let disposed = false;
    let animationFrameId = null;
    let lastFrameTime = null;
    let elapsed = 0;
    let signalTime = 0;
    let pulsePhase = 0;
    let isVisible = true;
    let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pointerTarget = { x: 0, y: 0 };
    const baseRotation = { x: -0.04, y: 0.12 };
    const signals = [];
    const nodes = [];
    const interactiveNodes = [];
    const pathMaterials = [];
    const pointerNdc = new Vector2(0, 0);
    const raycaster = new Raycaster();
    let pointerActive = false;
    let hoveredIndex = null;

    const materials = {};
    const colorTargets = {};
    let cameraTargetZ = STAGE_VISUALS.reported.cameraZ;
    let targetSpeed = STAGE_VISUALS.reported.speed;
    let targetPulseRate = STAGE_VISUALS.reported.pulseRate;
    let targetPulseAmp = STAGE_VISUALS.reported.pulseAmp;
    let targetIncidentPathOpacity = STAGE_VISUALS.reported.incidentPathOpacity;
    let targetNormalPathOpacity = STAGE_VISUALS.reported.normalPathOpacity;
    let targetSignalScale = STAGE_VISUALS.reported.signalScale;

    function paletteFor(themeName) {
      return PALETTE[themeName] ?? PALETTE.dark;
    }

    function setTargets() {
      const current = visualStateRef.current;
      const palette = paletteFor(current.theme);
      const stageIndex = STAGE_VISUALS[current.stage] ? current.stage : 'reported';
      const visual = STAGE_VISUALS[stageIndex];
      const incidentColor = incidentColorFor(stageIndex, palette);

      colorTargets.core.setHex(palette.core);
      colorTargets.coreEdge.setHex(palette.coreEdge);
      colorTargets.node.setHex(palette.node);
      colorTargets.normalPath.setHex(palette.path);
      colorTargets.signal.setHex(palette.signal);
      colorTargets.incident.setHex(targetColor('incident', palette, stageIndex));
      colorTargets.incidentPath.setHex(targetColor('incidentPath', palette, stageIndex));
      colorTargets.incidentSignal.setHex(targetColor('incidentSignal', palette, stageIndex));
      colorTargets.incidentRing.setHex(targetColor('incidentRing', palette, stageIndex));
      colorTargets.incident.setHex(incidentColor);
      cameraTargetZ = visual.cameraZ;
      targetSpeed = visual.speed;
      targetPulseRate = visual.pulseRate;
      targetPulseAmp = visual.pulseAmp;
      targetIncidentPathOpacity = visual.incidentPathOpacity;
      targetNormalPathOpacity = visual.normalPathOpacity;
      targetSignalScale = visual.signalScale;
    }

    let lights = null;

    function applyLighting() {
      if (!lights) {
        return;
      }
      const lighting = LIGHTING[visualStateRef.current.theme] ?? LIGHTING.dark;
      lights.hemisphere.color.setHex(lighting.hemisphereSky);
      lights.hemisphere.groundColor.setHex(lighting.hemisphereGround);
      lights.hemisphere.intensity = lighting.hemisphereIntensity;
      lights.key.intensity = lighting.keyIntensity;
      lights.fill.color.setHex(lighting.fill);
      lights.fill.intensity = lighting.fillIntensity;
    }

    function applyColorsNow() {
      materials.core?.color.copy(colorTargets.core);
      materials.core?.emissive.copy(colorTargets.core);
      materials.coreEdge?.color.copy(colorTargets.coreEdge);
      materials.node?.color.copy(colorTargets.node);
      materials.node?.emissive.copy(colorTargets.node);
      materials.signal?.color.copy(colorTargets.signal);
      materials.incident?.color.copy(colorTargets.incident);
      materials.incident?.emissive.copy(colorTargets.incident);
      materials.incidentSignal?.color.copy(colorTargets.incidentSignal);
      materials.incidentRing?.color.copy(colorTargets.incidentRing);
      materials.shell?.color.copy(colorTargets.node);
      materials.innerShell?.color.copy(colorTargets.node);
      materials.orbit?.color.copy(colorTargets.node);
      materials.hoverRing?.color.copy(colorTargets.signal);
      pathMaterials.forEach(({ material, incident }) => {
        material.color.copy(incident ? colorTargets.incidentPath : colorTargets.normalPath);
        material.opacity = incident ? targetIncidentPathOpacity : targetNormalPathOpacity;
      });
    }

    function lerpColors(mix) {
      materials.core?.color.lerp(colorTargets.core, mix);
      materials.core?.emissive.lerp(colorTargets.core, mix);
      materials.coreEdge?.color.lerp(colorTargets.coreEdge, mix);
      materials.node?.color.lerp(colorTargets.node, mix);
      materials.node?.emissive.lerp(colorTargets.node, mix);
      materials.signal?.color.lerp(colorTargets.signal, mix);
      materials.incident?.color.lerp(colorTargets.incident, mix);
      materials.incident?.emissive.lerp(colorTargets.incident, mix);
      materials.incidentSignal?.color.lerp(colorTargets.incidentSignal, mix);
      materials.incidentRing?.color.lerp(colorTargets.incidentRing, mix);
      materials.shell?.color.lerp(colorTargets.node, mix);
      materials.innerShell?.color.lerp(colorTargets.node, mix);
      materials.orbit?.color.lerp(colorTargets.node, mix);
      materials.hoverRing?.color.lerp(colorTargets.signal, mix);
    }

    function updatePaths(delta, mix, hoverIndex) {
      pathMaterials.forEach(({ material, incident, nodes: curveNodes }) => {
        const colorTarget = incident ? colorTargets.incidentPath : colorTargets.normalPath;
        material.color.lerp(colorTarget, mix);
        const connected = hoverIndex !== null && curveNodes.includes(hoverIndex);
        let opacityTarget = incident ? targetIncidentPathOpacity : targetNormalPathOpacity;
        if (connected) {
          opacityTarget = Math.min(1, opacityTarget + 0.5);
          material.color.lerp(colorTargets.signal, 1 - Math.exp(-delta * 8));
        }
        material.opacity = damp(material.opacity, opacityTarget, delta, 7);
      });
    }

    function updateVisuals() {
      if (!materials.core) {
        return;
      }
      setTargets();
      applyLighting();
      // Reduced motion and static frames show the final state immediately.
      if (reducedMotion) {
        applyColorsNow();
      }
    }

    try {
      renderer = new WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      if (typeof onError === 'function') {
        onError();
      }
      return undefined;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.appendChild(renderer.domElement);

    const scene = new Scene();
    const camera = new PerspectiveCamera(38, 1, 0.1, 40);
    camera.position.set(0, 0.15, STAGE_VISUALS.reported.cameraZ);
    camera.lookAt(0, 0, 0);

    const networkGroup = new Group();
    networkGroup.rotation.x = baseRotation.x;
    networkGroup.rotation.y = baseRotation.y;
    scene.add(networkGroup);

    const hemisphere = new HemisphereLight(0xdbe4ff, 0x08090d, 1.6);
    scene.add(hemisphere);

    const key = new DirectionalLight(0xffffff, 2.2);
    key.position.set(3.5, 5, 6);
    scene.add(key);

    const fill = new PointLight(0x7c6cff, 9, 16);
    fill.position.set(-3.5, -2.5, 4.5);
    scene.add(fill);

    lights = { hemisphere, key, fill };

    Object.assign(colorTargets, {
      core: new Color(0x7c6cff),
      coreEdge: new Color(0x9d92ff),
      node: new Color(0x56c9ff),
      normalPath: new Color(0x56c9ff),
      signal: new Color(0xb8ecff),
      incident: new Color(0xf5bd62),
      incidentPath: new Color(0xf5bd62),
      incidentSignal: new Color(0xf5bd62),
      incidentRing: new Color(0xf5bd62),
    });

    // Faceted core with layered wireframe geometry.
    materials.core = new MeshStandardMaterial({
      color: colorTargets.core,
      roughness: 0.32,
      metalness: 0.3,
      flatShading: true,
      emissive: colorTargets.core,
      emissiveIntensity: 0.12,
    });
    const coreGeometry = new IcosahedronGeometry(1.12, 1);
    const core = new Mesh(coreGeometry, materials.core);
    networkGroup.add(core);

    materials.coreEdge = new LineBasicMaterial({
      color: colorTargets.coreEdge,
      transparent: true,
      opacity: 0.5,
    });
    const coreEdges = new LineSegments(new EdgesGeometry(coreGeometry, 1), materials.coreEdge);
    core.add(coreEdges);

    materials.innerShell = new MeshBasicMaterial({
      color: colorTargets.node,
      wireframe: true,
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
    });
    const innerShell = new Mesh(new IcosahedronGeometry(1.34, 0), materials.innerShell);
    innerShell.rotation.set(-0.25, 0.8, 0.2);
    networkGroup.add(innerShell);

    materials.shell = new MeshBasicMaterial({
      color: colorTargets.node,
      wireframe: true,
      transparent: true,
      opacity: 0.07,
      depthWrite: false,
    });
    const shell = new Mesh(new IcosahedronGeometry(1.62, 1), materials.shell);
    shell.rotation.set(0.3, 0.5, 0.1);
    networkGroup.add(shell);

    materials.orbit = new MeshBasicMaterial({
      color: colorTargets.node,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    const orbit = new Mesh(new TorusGeometry(2.08, 0.006, 4, 72), materials.orbit);
    orbit.rotation.set(1.15, 0.35, 0.2);
    networkGroup.add(orbit);

    const orbitTwo = new Mesh(new TorusGeometry(2.36, 0.004, 4, 72), materials.orbit);
    orbitTwo.rotation.set(-0.95, 0.55, 0.35);
    networkGroup.add(orbitTwo);

    const nodeGeometry = new IcosahedronGeometry(0.22, 0);
    materials.node = new MeshStandardMaterial({
      color: colorTargets.node,
      roughness: 0.34,
      metalness: 0.25,
      flatShading: true,
      emissive: colorTargets.node,
      emissiveIntensity: 0.12,
    });

    materials.incident = new MeshStandardMaterial({
      color: colorTargets.incident,
      roughness: 0.28,
      metalness: 0.2,
      flatShading: true,
      emissive: colorTargets.incident,
      emissiveIntensity: 0.38,
    });

    const incidentGeometry = new IcosahedronGeometry(0.36, 0);
    const nodeVectors = NODE_POSITIONS.map(([x, y, z]) => new Vector3(x, y, z));

    nodeVectors.forEach((position, index) => {
      const isIncident = index === 0;
      const mesh = new Mesh(
        isIncident ? incidentGeometry : nodeGeometry,
        isIncident ? materials.incident : materials.node
      );
      mesh.position.copy(position);
      mesh.rotation.set(index * 0.7, index * 0.4, index * 0.2);
      networkGroup.add(mesh);
      interactiveNodes.push({
        mesh,
        hoverScale: 1,
        nodeIndex: index,
        basePosition: position.clone(),
      });
      if (!isIncident) {
        nodes.push({
          mesh,
          baseY: mesh.rotation.y,
          offset: index * 0.6,
          basePosition: position.clone(),
        });
      }
    });

    materials.incidentRing = new MeshBasicMaterial({
      color: colorTargets.incidentRing,
      transparent: true,
      opacity: 0.55,
    });
    const incidentNode = nodeVectors[0];
    const incidentRing = new Mesh(new TorusGeometry(0.58, 0.012, 6, 40), materials.incidentRing);
    incidentRing.position.copy(incidentNode);
    networkGroup.add(incidentRing);

    materials.hoverRing = new MeshBasicMaterial({
      color: colorTargets.signal,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const hoverRing = new Mesh(new TorusGeometry(0.44, 0.01, 6, 40), materials.hoverRing);
    hoverRing.visible = false;
    networkGroup.add(hoverRing);

    // Thin lit paths and curved outer links. Each path has its own material so
    // hovered connections can illuminate without touching the shared scene.
    const curves = [];
    const coreVector = new Vector3(0, 0, 0);

    function addPath(curve, incident, radius, segments, curveNodes) {
      const material = new MeshBasicMaterial({
        color: incident ? colorTargets.incidentPath : colorTargets.normalPath,
        transparent: true,
        opacity: incident
          ? STAGE_VISUALS.reported.incidentPathOpacity
          : STAGE_VISUALS.reported.normalPathOpacity,
        depthWrite: false,
      });
      const tube = new Mesh(new TubeGeometry(curve, segments, radius, 5, false), material);
      networkGroup.add(tube);
      pathMaterials.push({ material, incident, nodes: curveNodes });
    }

    nodeVectors.forEach((end, index) => {
      const isIncident = index === 0;
      const control = coreVector.clone().lerp(end, 0.5);
      control.y += index % 2 === 0 ? 0.24 : -0.24;
      control.z += 0.2;
      const curve = new QuadraticBezierCurve3(coreVector, control, end);
      curves.push({ curve, incident: isIncident });
      addPath(curve, isIncident, isIncident ? 0.016 : 0.01, 22, [index]);
    });

    OUTER_LINKS.forEach(([startIndex, endIndex]) => {
      const curve = createOuterCurve(nodeVectors[startIndex], nodeVectors[endIndex]);
      curves.push({ curve, incident: false });
      addPath(curve, false, 0.008, 20, [startIndex, endIndex]);
    });

    // Traveling data packets along the paths.
    materials.signal = new MeshBasicMaterial({
      color: colorTargets.signal,
      transparent: true,
      opacity: 0.95,
    });
    materials.incidentSignal = new MeshBasicMaterial({
      color: colorTargets.incidentSignal,
      transparent: true,
      opacity: 0.95,
    });
    const signalGeometry = new SphereGeometry(0.052, 8, 8);

    curves.forEach((curveInfo, index) => {
      const isIncident = curveInfo.incident;
      const signal = new Mesh(
        signalGeometry,
        isIncident ? materials.incidentSignal : materials.signal
      );
      networkGroup.add(signal);
      signals.push({
        mesh: signal,
        curve: curveInfo.curve,
        offset: (index * 0.37 + 0.12) % 1,
        speed: 0.7 + (index % 5) * 0.12,
        pulseOffset: index * 1.7,
      });
    });

    function resize() {
      if (disposed) {
        return;
      }
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width === 0 || height === 0) {
        return;
      }
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderStatic();
    }

    function renderStatic() {
      if (disposed) {
        return;
      }
      renderer.render(scene, camera);
    }

    function shouldAnimate() {
      return !disposed && isVisible && !document.hidden && !reducedMotion;
    }

    function stopLoop() {
      if (animationFrameId !== null) {
        window.cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
      }
      lastFrameTime = null;
    }

    function tick(timeMs) {
      animationFrameId = null;
      if (!shouldAnimate()) {
        return;
      }

      const delta =
        lastFrameTime === null ? 0.016 : Math.min(0.05, (timeMs - lastFrameTime) / 1000);
      lastFrameTime = timeMs;
      elapsed += delta;

      // Changing stage changes velocity and pulse rate without a sudden jump.
      signalTime += delta * targetSpeed;
      signals.forEach((signal) => {
        const progress = (signalTime * 0.1 * signal.speed + signal.offset) % 1;
        signal.mesh.position.copy(signal.curve.getPoint(progress));
        const packetPulse = 0.82 + 0.3 * (0.5 + 0.5 * Math.sin(elapsed * 2.2 + signal.pulseOffset));
        signal.mesh.scale.setScalar(targetSignalScale * packetPulse);
      });

      pulsePhase += delta * targetPulseRate;
      const pulse = 1 + Math.sin(pulsePhase) * targetPulseAmp;
      incidentRing.scale.setScalar(pulse);

      nodes.forEach((node) => {
        node.mesh.position.y = node.basePosition.y + Math.sin(elapsed * 0.45 + node.offset) * 0.045;
        node.mesh.rotation.y = node.baseY + Math.sin(elapsed * 0.22 + node.offset) * 0.18;
      });

      // Pointer-based node highlighting. Only the small node set is tested.
      hoveredIndex = null;
      if (pointerActive) {
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(
          interactiveNodes.map((entry) => entry.mesh),
          false
        );
        if (hits.length > 0) {
          const hitEntry = interactiveNodes.find((entry) => entry.mesh === hits[0].object);
          hoveredIndex = hitEntry ? hitEntry.nodeIndex : null;
        }
      }

      interactiveNodes.forEach((entry) => {
        const targetScale = entry.nodeIndex === hoveredIndex ? 1.36 : 1;
        entry.hoverScale = damp(entry.hoverScale, targetScale, delta, 9);
        entry.mesh.scale.setScalar(entry.hoverScale);
      });

      const hoverEntry =
        hoveredIndex !== null
          ? interactiveNodes.find((entry) => entry.nodeIndex === hoveredIndex)
          : null;
      if (hoverEntry) {
        hoverRing.position.copy(hoverEntry.mesh.position);
        hoverRing.scale.setScalar(hoveredIndex === 0 ? 1.5 : 1);
      }
      const hoverOpacityTarget = hoverEntry ? 0.65 : 0;
      materials.hoverRing.opacity = damp(
        materials.hoverRing.opacity,
        hoverOpacityTarget,
        delta,
        10
      );
      hoverRing.visible = materials.hoverRing.opacity > 0.01;

      shell.rotation.y = 0.5 + Math.sin(elapsed * 0.12) * 0.28;
      shell.rotation.x = 0.3 + Math.cos(elapsed * 0.1) * 0.08;
      innerShell.rotation.y = 0.8 - elapsed * 0.045;
      orbit.rotation.z = 0.2 + Math.sin(elapsed * 0.14) * 0.22;
      orbitTwo.rotation.z = 0.35 - Math.sin(elapsed * 0.11) * 0.2;
      orbitTwo.rotation.y = 0.55 + Math.cos(elapsed * 0.09) * 0.12;

      // Smooth color, path illumination and pointer camera parallax.
      const mix = 1 - Math.exp(-delta * 4.2);
      lerpColors(mix);
      updatePaths(delta, mix, hoveredIndex);

      camera.position.x = damp(camera.position.x, pointerTarget.x * 0.42, delta, 3.2);
      camera.position.y = damp(camera.position.y, 0.15 + pointerTarget.y * 0.24, delta, 3.2);
      camera.position.z = damp(camera.position.z, cameraTargetZ, delta, 2.6);
      camera.lookAt(0, 0, 0);

      const targetY = baseRotation.y + Math.sin(elapsed * 0.16) * 0.035 + pointerTarget.x * 0.2;
      const targetX = baseRotation.x + pointerTarget.y * 0.1;
      networkGroup.rotation.y = damp(networkGroup.rotation.y, targetY, delta, 4.2);
      networkGroup.rotation.x = damp(networkGroup.rotation.x, targetX, delta, 4.2);

      renderer.render(scene, camera);
      animationFrameId = window.requestAnimationFrame(tick);
    }

    function startLoop() {
      if (animationFrameId === null && shouldAnimate()) {
        animationFrameId = window.requestAnimationFrame(tick);
      }
    }

    function applyStaticPose() {
      networkGroup.rotation.x = baseRotation.x;
      networkGroup.rotation.y = baseRotation.y;
      incidentRing.scale.setScalar(1);
      hoverRing.visible = false;
      materials.hoverRing.opacity = 0;
      camera.position.set(0, 0.15, cameraTargetZ);
      camera.lookAt(0, 0, 0);
      signals.forEach((signal) => {
        signal.mesh.position.copy(signal.curve.getPoint(signal.offset));
        signal.mesh.scale.setScalar(targetSignalScale);
      });
      nodes.forEach((node) => {
        node.mesh.rotation.y = node.baseY;
        node.mesh.position.copy(node.basePosition);
      });
      interactiveNodes.forEach((entry) => {
        entry.hoverScale = 1;
        entry.mesh.scale.setScalar(1);
      });
    }

    function handlePointerMove(event) {
      if (event.pointerType === 'touch') {
        return;
      }
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        return;
      }
      const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
      pointerTarget.x = nx;
      pointerTarget.y = ny;
      pointerNdc.set(nx, ny);
      pointerActive = true;
    }

    function handlePointerLeave() {
      pointerTarget.x = 0;
      pointerTarget.y = 0;
      pointerNdc.set(0, 0);
      pointerActive = false;
      hoveredIndex = null;
    }

    function handleVisibilityChange() {
      if (document.hidden) {
        stopLoop();
      } else if (isVisible) {
        if (reducedMotion) {
          renderStatic();
        } else {
          startLoop();
        }
      }
    }

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    function handleReducedMotionChange(event) {
      reducedMotion = event.matches;
      if (reducedMotion) {
        stopLoop();
        applyColorsNow();
        applyStaticPose();
        renderStatic();
      } else if (isVisible && !document.hidden) {
        startLoop();
      }
    }

    let intersectionObserver = null;
    if (typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          isVisible = Boolean(entry?.isIntersecting);
          if (isVisible) {
            if (reducedMotion) {
              renderStatic();
            } else {
              startLoop();
            }
          } else {
            stopLoop();
          }
        },
        { threshold: 0.05 }
      );
      intersectionObserver.observe(container);
    }

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(container);
    } else {
      window.addEventListener('resize', resize);
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    reducedMotionQuery.addEventListener('change', handleReducedMotionChange);
    container.addEventListener('pointermove', handlePointerMove);
    container.addEventListener('pointerleave', handlePointerLeave);
    container.addEventListener('pointercancel', handlePointerLeave);

    setTargets();
    applyLighting();
    applyColorsNow();
    resize();
    applyStaticPose();
    renderStatic();

    if (reducedMotion) {
      if (isVisible) {
        renderStatic();
      }
    } else {
      startLoop();
    }

    controllerRef.current = {
      updateVisuals,
      renderStatic: () => {
        if (reducedMotion) {
          applyColorsNow();
          applyStaticPose();
        }
        renderStatic();
      },
    };

    return () => {
      disposed = true;
      stopLoop();
      controllerRef.current = null;

      if (intersectionObserver) {
        intersectionObserver.disconnect();
      }
      if (resizeObserver) {
        resizeObserver.disconnect();
      } else {
        window.removeEventListener('resize', resize);
      }

      document.removeEventListener('visibilitychange', handleVisibilityChange);
      reducedMotionQuery.removeEventListener('change', handleReducedMotionChange);
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerleave', handlePointerLeave);
      container.removeEventListener('pointercancel', handlePointerLeave);

      const geometries = new Set();
      const disposableMaterials = new Set();
      scene.traverse((object) => {
        if (object.geometry) {
          geometries.add(object.geometry);
        }
        if (object.material) {
          const objectMaterials = Array.isArray(object.material)
            ? object.material
            : [object.material];
          objectMaterials.forEach((material) => disposableMaterials.add(material));
        }
      });
      geometries.forEach((geometry) => geometry.dispose());
      disposableMaterials.forEach((material) => material.dispose());

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [onError]);

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full touch-pan-y"
      role="img"
      aria-label={`Interactive illustration of a service network with one incident node in the ${stage} stage`}
    />
  );
}
