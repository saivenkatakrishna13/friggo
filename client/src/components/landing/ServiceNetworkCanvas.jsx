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

const STAGE_SPEED = {
  reported: 0.65,
  investigating: 1.2,
  monitoring: 0.95,
  resolved: 0.6,
};

// Restrained depth change per stage. The camera does not move far.
const STAGE_CAMERA_Z = {
  reported: 8.6,
  investigating: 8.35,
  monitoring: 8.5,
  resolved: 8.75,
};

const STAGE_PULSE = {
  reported: { rate: 2.1, amplitude: 0.06 },
  investigating: { rate: 1.7, amplitude: 0.05 },
  monitoring: { rate: 2.6, amplitude: 0.08 },
  resolved: { rate: 3.2, amplitude: 0.1 },
};

const PALETTE = {
  dark: {
    core: 0x7c6cff,
    coreEdge: 0x9d92ff,
    node: 0x56c9ff,
    path: 0x56c9ff,
    signal: 0xb8ecff,
    amber: 0xf5bd62,
    green: 0x58dda5,
  },
  light: {
    core: 0x5947e0,
    coreEdge: 0x5947e0,
    node: 0x007fa8,
    path: 0x007fa8,
    signal: 0x005e80,
    amber: 0xb97800,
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

function isRecoveryStage(stage) {
  return stage === 'monitoring' || stage === 'resolved';
}

function createOuterCurve(startVector, endVector) {
  const control = startVector.clone().add(endVector).multiplyScalar(0.5);
  control.z += 1;
  control.y += 0.18;
  return new QuadraticBezierCurve3(startVector, control, endVector);
}

function targetColor(role, palette, recovery) {
  if (role === 'incident' || role === 'incidentPath' || role === 'incidentSignal') {
    return recovery ? palette.green : palette.amber;
  }
  if (role === 'incidentRing') {
    return recovery ? palette.green : palette.amber;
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
    let isVisible = true;
    let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pointerTarget = { x: 0, y: 0 };
    const baseRotation = { x: -0.04, y: 0.12 };
    const signals = [];
    const nodes = [];
    const interactiveNodes = [];
    const pointerNdc = new Vector2(0, 0);
    const raycaster = new Raycaster();
    let pointerActive = false;
    let hoveredNode = null;

    const materials = {};
    const colorTargets = {};
    let cameraTargetZ = STAGE_CAMERA_Z.reported;

    function paletteFor(themeName) {
      return PALETTE[themeName] ?? PALETTE.dark;
    }

    function setTargets() {
      const current = visualStateRef.current;
      const palette = paletteFor(current.theme);
      const recovery = isRecoveryStage(current.stage);

      colorTargets.core.setHex(palette.core);
      colorTargets.coreEdge.setHex(palette.coreEdge);
      colorTargets.node.setHex(palette.node);
      colorTargets.normalPath.setHex(palette.path);
      colorTargets.signal.setHex(palette.signal);
      colorTargets.incident.setHex(targetColor('incident', palette, recovery));
      colorTargets.incidentPath.setHex(targetColor('incidentPath', palette, recovery));
      colorTargets.incidentSignal.setHex(targetColor('incidentSignal', palette, recovery));
      colorTargets.incidentRing.setHex(targetColor('incidentRing', palette, recovery));
      cameraTargetZ = STAGE_CAMERA_Z[current.stage] ?? STAGE_CAMERA_Z.reported;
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
      materials.normalPath?.color.copy(colorTargets.normalPath);
      materials.signal?.color.copy(colorTargets.signal);
      materials.incident?.color.copy(colorTargets.incident);
      materials.incident?.emissive.copy(colorTargets.incident);
      materials.incidentPath?.color.copy(colorTargets.incidentPath);
      materials.incidentSignal?.color.copy(colorTargets.incidentSignal);
      materials.incidentRing?.color.copy(colorTargets.incidentRing);
      materials.shell?.color.copy(colorTargets.node);
      materials.orbit?.color.copy(colorTargets.node);
    }

    function lerpColors(mix) {
      materials.core?.color.lerp(colorTargets.core, mix);
      materials.core?.emissive.lerp(colorTargets.core, mix);
      materials.coreEdge?.color.lerp(colorTargets.coreEdge, mix);
      materials.node?.color.lerp(colorTargets.node, mix);
      materials.node?.emissive.lerp(colorTargets.node, mix);
      materials.normalPath?.color.lerp(colorTargets.normalPath, mix);
      materials.signal?.color.lerp(colorTargets.signal, mix);
      materials.incident?.color.lerp(colorTargets.incident, mix);
      materials.incident?.emissive.lerp(colorTargets.incident, mix);
      materials.incidentPath?.color.lerp(colorTargets.incidentPath, mix);
      materials.incidentSignal?.color.lerp(colorTargets.incidentSignal, mix);
      materials.incidentRing?.color.lerp(colorTargets.incidentRing, mix);
      materials.shell?.color.lerp(colorTargets.node, mix);
      materials.orbit?.color.lerp(colorTargets.node, mix);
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
    camera.position.set(0, 0.15, STAGE_CAMERA_Z.reported);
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

    // Faceted core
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

    // Thin outer shell and orbit add depth without extra textures or models.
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
      interactiveNodes.push({ mesh, hoverScale: 1 });
      if (!isIncident) {
        nodes.push({ mesh, baseY: mesh.rotation.y, offset: index * 0.6 });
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

    // Thin lit paths and curved outer links
    materials.normalPath = new MeshBasicMaterial({
      color: colorTargets.normalPath,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    materials.incidentPath = new MeshBasicMaterial({
      color: colorTargets.incidentPath,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });

    const curves = [];
    const coreVector = new Vector3(0, 0, 0);

    nodeVectors.forEach((end, index) => {
      const isIncident = index === 0;
      const control = coreVector.clone().lerp(end, 0.5);
      control.y += index % 2 === 0 ? 0.24 : -0.24;
      control.z += 0.2;
      const curve = new QuadraticBezierCurve3(coreVector, control, end);
      curves.push({ curve, incident: isIncident });

      const tube = new Mesh(
        new TubeGeometry(curve, 22, isIncident ? 0.014 : 0.01, 5, false),
        isIncident ? materials.incidentPath : materials.normalPath
      );
      networkGroup.add(tube);
    });

    OUTER_LINKS.forEach(([startIndex, endIndex]) => {
      const curve = createOuterCurve(nodeVectors[startIndex], nodeVectors[endIndex]);
      curves.push({ curve, incident: false });
      const tube = new Mesh(new TubeGeometry(curve, 20, 0.008, 4, false), materials.normalPath);
      networkGroup.add(tube);
    });

    // Traveling signals along the paths
    materials.signal = new MeshBasicMaterial({ color: colorTargets.signal });
    materials.incidentSignal = new MeshBasicMaterial({ color: colorTargets.incidentSignal });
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

      const currentStage = visualStateRef.current.stage;
      const speedScale = STAGE_SPEED[currentStage] ?? 1;

      // Changing stage changes velocity without jumping to a different point on the path.
      signalTime += delta * speedScale;
      signals.forEach((signal) => {
        const progress = (signalTime * 0.1 * signal.speed + signal.offset) % 1;
        signal.mesh.position.copy(signal.curve.getPoint(progress));
      });

      const pulseConfig = STAGE_PULSE[currentStage] ?? STAGE_PULSE.reported;
      const pulse = 1 + Math.sin(elapsed * pulseConfig.rate) * pulseConfig.amplitude;
      incidentRing.scale.setScalar(pulse);

      nodes.forEach((node) => {
        node.mesh.rotation.y = node.baseY + Math.sin(elapsed * 0.22 + node.offset) * 0.18;
      });

      // Pointer-based node highlighting. Only the small node set is tested.
      hoveredNode = null;
      if (pointerActive) {
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(
          interactiveNodes.map((entry) => entry.mesh),
          false
        );
        hoveredNode = hits.length > 0 ? hits[0].object : null;
      }
      interactiveNodes.forEach((entry) => {
        const targetScale = entry.mesh === hoveredNode ? 1.45 : 1;
        entry.hoverScale += (targetScale - entry.hoverScale) * (1 - Math.exp(-delta * 9));
        entry.mesh.scale.setScalar(entry.hoverScale);
      });

      shell.rotation.y = 0.5 + Math.sin(elapsed * 0.12) * 0.28;
      shell.rotation.x = 0.3 + Math.cos(elapsed * 0.1) * 0.08;
      orbit.rotation.z = 0.2 + Math.sin(elapsed * 0.14) * 0.22;

      // Smooth color and depth changes between lifecycle stages.
      const mix = 1 - Math.exp(-delta * 4.2);
      lerpColors(mix);
      camera.position.z += (cameraTargetZ - camera.position.z) * (1 - Math.exp(-delta * 2.6));

      const targetY = baseRotation.y + Math.sin(elapsed * 0.16) * 0.04 + pointerTarget.x * 0.28;
      const targetX = baseRotation.x + pointerTarget.y * 0.15;
      networkGroup.rotation.y += (targetY - networkGroup.rotation.y) * 0.045;
      networkGroup.rotation.x += (targetX - networkGroup.rotation.x) * 0.045;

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
      camera.position.z = cameraTargetZ;
      signals.forEach((signal) => {
        signal.mesh.position.copy(signal.curve.getPoint(signal.offset));
      });
      nodes.forEach((node) => {
        node.mesh.rotation.y = node.baseY;
      });
      interactiveNodes.forEach((entry) => {
        entry.hoverScale = 1;
        entry.mesh.scale.setScalar(1);
      });
    }

    function handlePointerMove(event) {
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
      hoveredNode = null;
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
