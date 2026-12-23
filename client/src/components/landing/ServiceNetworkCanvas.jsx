import { useEffect, useRef } from 'react';
import * as THREE from 'three';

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

function isRecoveryStage(stage) {
  return stage === 'monitoring' || stage === 'resolved';
}

function createOuterCurve(startVector, endVector) {
  const control = startVector.clone().add(endVector).multiplyScalar(0.5);
  control.z += 1;
  control.y += 0.18;
  return new THREE.QuadraticBezierCurve3(startVector, control, endVector);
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
    let isVisible = true;
    let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pointerTarget = { x: 0, y: 0 };
    const baseRotation = { x: -0.04, y: 0.12 };
    const signals = [];

    const materials = {};

    function updateVisuals() {
      const current = visualStateRef.current;
      const palette = PALETTE[current.theme] ?? PALETTE.dark;
      const recovery = isRecoveryStage(current.stage);
      const incidentColor = recovery ? palette.green : palette.amber;

      if (materials.core) {
        materials.core.color.setHex(palette.core);
        materials.core.emissive.setHex(palette.core);
      }
      if (materials.coreEdge) {
        materials.coreEdge.color.setHex(palette.coreEdge);
      }
      if (materials.node) {
        materials.node.color.setHex(palette.node);
        materials.node.emissive.setHex(palette.node);
      }
      if (materials.normalPath) {
        materials.normalPath.color.setHex(palette.path);
      }
      if (materials.signal) {
        materials.signal.color.setHex(palette.signal);
      }
      if (materials.incident) {
        materials.incident.color.setHex(incidentColor);
        materials.incident.emissive.setHex(incidentColor);
      }
      if (materials.incidentPath) {
        materials.incidentPath.color.setHex(incidentColor);
      }
      if (materials.incidentSignal) {
        materials.incidentSignal.color.setHex(incidentColor);
      }
      if (materials.incidentRing) {
        materials.incidentRing.color.setHex(incidentColor);
      }
    }

    try {
      renderer = new THREE.WebGLRenderer({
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
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 40);
    camera.position.set(0, 0.15, 8.6);
    camera.lookAt(0, 0, 0);

    const networkGroup = new THREE.Group();
    networkGroup.rotation.x = baseRotation.x;
    networkGroup.rotation.y = baseRotation.y;
    scene.add(networkGroup);

    scene.add(new THREE.HemisphereLight(0xdbe4ff, 0x08090d, 1.6));

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(3.5, 5, 6);
    scene.add(keyLight);

    const fillLight = new THREE.PointLight(0x7c6cff, 9, 16);
    fillLight.position.set(-3.5, -2.5, 4.5);
    scene.add(fillLight);

    // Faceted core
    materials.core = new THREE.MeshStandardMaterial({
      color: 0x7c6cff,
      roughness: 0.32,
      metalness: 0.3,
      flatShading: true,
      emissive: 0x7c6cff,
      emissiveIntensity: 0.12,
    });
    const coreGeometry = new THREE.IcosahedronGeometry(1.12, 1);
    const core = new THREE.Mesh(coreGeometry, materials.core);
    networkGroup.add(core);

    materials.coreEdge = new THREE.LineBasicMaterial({
      color: 0x9d92ff,
      transparent: true,
      opacity: 0.5,
    });
    const coreEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(coreGeometry, 1),
      materials.coreEdge
    );
    core.add(coreEdges);

    const nodeGeometry = new THREE.IcosahedronGeometry(0.22, 0);
    materials.node = new THREE.MeshStandardMaterial({
      color: 0x56c9ff,
      roughness: 0.34,
      metalness: 0.25,
      flatShading: true,
      emissive: 0x56c9ff,
      emissiveIntensity: 0.12,
    });

    materials.incident = new THREE.MeshStandardMaterial({
      color: 0xf5bd62,
      roughness: 0.28,
      metalness: 0.2,
      flatShading: true,
      emissive: 0xf5bd62,
      emissiveIntensity: 0.38,
    });

    const incidentGeometry = new THREE.IcosahedronGeometry(0.36, 0);
    const nodeVectors = NODE_POSITIONS.map(([x, y, z]) => new THREE.Vector3(x, y, z));

    nodeVectors.forEach((position, index) => {
      const isIncident = index === 0;
      const mesh = new THREE.Mesh(
        isIncident ? incidentGeometry : nodeGeometry,
        isIncident ? materials.incident : materials.node
      );
      mesh.position.copy(position);
      mesh.rotation.set(index * 0.7, index * 0.4, index * 0.2);
      networkGroup.add(mesh);
    });

    materials.incidentRing = new THREE.MeshBasicMaterial({
      color: 0xf5bd62,
      transparent: true,
      opacity: 0.55,
    });
    const incidentNode = nodeVectors[0];
    const incidentRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.012, 6, 40),
      materials.incidentRing
    );
    incidentRing.position.copy(incidentNode);
    networkGroup.add(incidentRing);

    // Thin lit paths and curved outer links
    materials.normalPath = new THREE.MeshBasicMaterial({
      color: 0x56c9ff,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    materials.incidentPath = new THREE.MeshBasicMaterial({
      color: 0xf5bd62,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });

    const curves = [];
    const coreVector = new THREE.Vector3(0, 0, 0);

    nodeVectors.forEach((end, index) => {
      const isIncident = index === 0;
      const control = coreVector.clone().lerp(end, 0.5);
      control.y += index % 2 === 0 ? 0.24 : -0.24;
      control.z += 0.2;
      const curve = new THREE.QuadraticBezierCurve3(coreVector, control, end);
      curves.push({ curve, incident: isIncident });

      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 22, isIncident ? 0.014 : 0.01, 5, false),
        isIncident ? materials.incidentPath : materials.normalPath
      );
      networkGroup.add(tube);
    });

    OUTER_LINKS.forEach(([startIndex, endIndex]) => {
      const curve = createOuterCurve(nodeVectors[startIndex], nodeVectors[endIndex]);
      curves.push({ curve, incident: false });
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 20, 0.008, 4, false),
        materials.normalPath
      );
      networkGroup.add(tube);
    });

    // Traveling signals along the paths
    materials.signal = new THREE.MeshBasicMaterial({ color: 0xb8ecff });
    materials.incidentSignal = new THREE.MeshBasicMaterial({ color: 0xf5bd62 });
    const signalGeometry = new THREE.SphereGeometry(0.052, 8, 8);

    curves.forEach((curveInfo, index) => {
      const isIncident = curveInfo.incident;
      const signal = new THREE.Mesh(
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
    }

    function tick(timeMs) {
      animationFrameId = null;
      if (!shouldAnimate()) {
        return;
      }

      const time = timeMs / 1000;
      const currentStage = visualStateRef.current.stage;
      const speedScale = STAGE_SPEED[currentStage] ?? 1;

      signals.forEach((signal) => {
        const progress = (time * 0.1 * signal.speed * speedScale + signal.offset) % 1;
        signal.mesh.position.copy(signal.curve.getPoint(progress));
      });

      const pulse = 1 + Math.sin(time * 2.1) * 0.06;
      incidentRing.scale.setScalar(pulse);

      const targetY = baseRotation.y + pointerTarget.x * 0.3;
      const targetX = baseRotation.x + pointerTarget.y * 0.16;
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
      signals.forEach((signal) => {
        signal.mesh.position.copy(signal.curve.getPoint(signal.offset));
      });
    }

    function handlePointerMove(event) {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        return;
      }
      pointerTarget.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointerTarget.y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
    }

    function handlePointerLeave() {
      pointerTarget.x = 0;
      pointerTarget.y = 0;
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

    updateVisuals();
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
