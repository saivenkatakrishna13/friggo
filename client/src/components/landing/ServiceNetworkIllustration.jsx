import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import ErrorBoundary from '@/components/common/ErrorBoundary';
import NetworkSvgFallback from '@/components/landing/NetworkSvgFallback';
import { useTheme } from '@/theme/useTheme';

const ServiceNetworkCanvas = lazy(() => import('./ServiceNetworkCanvas'));

function supportsWebGL() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }

  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(context);
  } catch {
    return false;
  }
}

function shouldUseInteractiveScene() {
  if (typeof window === 'undefined') {
    return false;
  }

  if (window.matchMedia('(max-width: 767px), (prefers-reduced-motion: reduce)').matches) {
    return false;
  }

  return supportsWebGL();
}

export default function ServiceNetworkIllustration({ stage }) {
  const { theme } = useTheme();
  const [use3D, setUse3D] = useState(() => shouldUseInteractiveScene());
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 767px), (prefers-reduced-motion: reduce)');

    function updateSceneMode() {
      const next = !mediaQuery.matches && supportsWebGL();
      setUse3D((current) => (current === next ? current : next));
      if (next) {
        setFailed(false);
      }
    }

    mediaQuery.addEventListener('change', updateSceneMode);
    return () => {
      mediaQuery.removeEventListener('change', updateSceneMode);
    };
  }, []);

  const handleCanvasError = useCallback(() => {
    setFailed(true);
  }, []);

  const fallback = <NetworkSvgFallback stage={stage} />;

  if (!use3D || failed) {
    return <div className="h-full w-full overflow-hidden rounded-lg bg-surface-2">{fallback}</div>;
  }

  return (
    <div className="h-full w-full overflow-hidden rounded-lg bg-surface-2">
      <ErrorBoundary fallback={fallback} onError={handleCanvasError}>
        <Suspense fallback={<NetworkSvgFallback stage={stage} loading />}>
          <ServiceNetworkCanvas stage={stage} theme={theme} onError={handleCanvasError} />
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}
