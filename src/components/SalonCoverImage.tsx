import { memo, useEffect, useRef, useState } from 'react';
import { IMAGE_SIZES } from '../data/salonImages';
import { useSalonPhotos } from '../hooks/useSalonPhotos';
import { getCachedSalonPhotos } from '../services/salonMediaService';
import { ImageWithFallback } from './ImageWithFallback';

export const SalonCoverImage = memo(function SalonCoverImage({
  salonId,
  src,
  alt,
  className,
  sizes = IMAGE_SIZES.salonCard,
  animateImage = true,
}: {
  salonId: string;
  src: string;
  alt: string;
  className?: string;
  sizes?: string;
  animateImage?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(
    () => Boolean(getCachedSalonPhotos(salonId, false))
  );
  const { photos } = useSalonPhotos(salonId, false, visible);

  useEffect(() => {
    if (visible) return;
    if (!('IntersectionObserver' in window)) {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '250px' }
    );
    if (ref.current) io.observe(ref.current);
    return () => io.disconnect();
  }, [visible]);

  return (
    <div ref={ref} className="w-full h-full">
      <ImageWithFallback
        loading="lazy"
        animateImage={animateImage}
        width={960}
        height={720}
        src={photos.cover ?? src}
        fallbackTitle={alt}
        alt={alt}
        sizes={sizes}
        className={className}
      />
    </div>
  );
});
