import {
  IMAGE_SIZES,
  LOCAL_IMAGE_DIMENSIONS,
  LOCAL_IMAGE_SRCSETS,
} from '../data/salonImages';
import { useCallback, useState } from 'react';
import { Scissors } from 'lucide-react';

interface ImageWithFallbackProps {
  src: string;
  heroZoom?: boolean;
  animateImage?: boolean;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  loading?: 'eager' | 'lazy';
  sizes?: string;
  fetchPriority?: 'high' | 'low' | 'auto';
  width?: number;
  height?: number;
}

export function ImageWithFallback({
  src,
  heroZoom = false,
  animateImage = true,
  alt,
  className = 'w-full h-full object-cover',
  fallbackTitle,
  loading = 'lazy',
  fetchPriority = 'auto',
  sizes = IMAGE_SIZES.salonCard,
  width,
  height,
}: ImageWithFallbackProps) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const handleImgRef = useCallback(
    (node: HTMLImageElement | null) => {
      if (node && node.complete && node.naturalWidth > 0 && loadedSrc !== src) {
        setLoadedSrc(src);
      }
    },
    [loadedSrc, src]
  );

  if (!src || failedSrc === src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className="w-full h-full flex flex-col items-center justify-center bg-[var(--sb-soft)] text-[color:var(--sb-ink)] p-6 text-center"
      >
        <Scissors className="w-6 h-6 text-[color:var(--sb-accent)] mb-2" aria-hidden="true" />
        <span className="text-sm font-medium text-[color:var(--sb-ink)]">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  const intrinsicDims = LOCAL_IMAGE_DIMENSIONS[src];
  const isLoading = loadedSrc !== src;

  return (
    <div className="sb-image-frame w-full h-full" data-loading={isLoading}>
      <img
        data-sb-motion-owner="css-image"
        data-image-animate={animateImage}
        data-image-zoom={heroZoom}
        ref={handleImgRef}
        src={src}
        srcSet={LOCAL_IMAGE_SRCSETS[src]}
        sizes={LOCAL_IMAGE_SRCSETS[src] ? sizes : undefined}
        width={width ?? intrinsicDims?.width}
        height={height ?? intrinsicDims?.height}
        alt={alt}
        loading={loading}
        decoding="async"
        fetchPriority={fetchPriority}
        referrerPolicy="no-referrer"
        onLoad={() => setLoadedSrc(src)}
        onError={() => setFailedSrc(src)}
        className={`transition-opacity duration-250 ${className}`}
      />

    </div>
  );
}



