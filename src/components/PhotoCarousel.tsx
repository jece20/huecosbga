import { useEffect, useRef, useState } from 'react';

export default function PhotoCarousel({ photoUrls, label, compact = false }: {
  photoUrls: string[];
  label: string;
  compact?: boolean;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [failedPhotos, setFailedPhotos] = useState<Set<string>>(() => new Set());
  const closeButton = useRef<HTMLButtonElement>(null);

  const hasPhotos = photoUrls.length > 0;
  const hasMultiple = photoUrls.length > 1;
  const activePhoto = photoUrls[activeIndex];

  function showPrevious() {
    setActiveIndex((index) => (index - 1 + photoUrls.length) % photoUrls.length);
  }

  function showNext() {
    setActiveIndex((index) => (index + 1) % photoUrls.length);
  }

  function markUnavailable(photoUrl: string) {
    setFailedPhotos((current) => new Set(current).add(photoUrl));
  }

  useEffect(() => {
    if (!expanded) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButton.current?.focus();
    return () => previousFocus?.focus();
  }, [expanded]);

  if (!hasPhotos) return null;

  return (
    <>
      <section className={`photo-carousel${compact ? ' photo-carousel-compact' : ''}`} aria-label={`Fotos de ${label}`}>
        <div className="photo-carousel-stage">
          {failedPhotos.has(activePhoto)
            ? <div className="photo-carousel-unavailable" role="status">Foto no disponible</div>
            : <button className="photo-carousel-image" type="button" onClick={() => setExpanded(true)}
              aria-label={`Ampliar foto ${activeIndex + 1} de ${photoUrls.length} de ${label}`}>
              <img src={activePhoto} alt={`Foto ${activeIndex + 1} de ${label}`}
                onError={() => markUnavailable(activePhoto)} />
            </button>}
          {hasMultiple && <>
            <button type="button" className="photo-carousel-arrow photo-carousel-previous"
              onClick={showPrevious} aria-label="Foto anterior">‹</button>
            <button type="button" className="photo-carousel-arrow photo-carousel-next"
              onClick={showNext} aria-label="Foto siguiente">›</button>
            <span className="photo-carousel-count">{activeIndex + 1} / {photoUrls.length}</span>
          </>}
        </div>

        {!compact && hasMultiple && (
          <div className="photo-carousel-thumbnails" aria-label="Miniaturas de fotos">
            {photoUrls.map((photoUrl, index) => (
              <button type="button" key={`${photoUrl}-${index}`}
                className={`photo-carousel-thumbnail${index === activeIndex ? ' selected' : ''}`}
                onClick={() => setActiveIndex(index)}
                aria-label={`Ver foto ${index + 1} de ${photoUrls.length}`}
                aria-current={index === activeIndex ? 'true' : undefined}>
                {failedPhotos.has(photoUrl)
                  ? <span>Sin foto</span>
                  : <img src={photoUrl} alt="" onError={() => markUnavailable(photoUrl)} />}
              </button>
            ))}
          </div>
        )}
      </section>

      {expanded && (
        <div className="photo-lightbox" role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setExpanded(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              setExpanded(false);
            } else if (event.key === 'ArrowLeft' && hasMultiple) {
              event.preventDefault();
              event.stopPropagation();
              showPrevious();
            } else if (event.key === 'ArrowRight' && hasMultiple) {
              event.preventDefault();
              event.stopPropagation();
              showNext();
            }
          }}>
          <section className="photo-lightbox-panel" role="dialog" aria-modal="true" aria-label={`Fotos ampliadas de ${label}`}>
            <header className="photo-lightbox-header">
              <span>{label}{hasMultiple ? ` · ${activeIndex + 1} de ${photoUrls.length}` : ''}</span>
              <button ref={closeButton} type="button" onClick={() => setExpanded(false)} aria-label="Cerrar foto ampliada">×</button>
            </header>
            <div className="photo-lightbox-stage">
              {failedPhotos.has(activePhoto)
                ? <div className="photo-carousel-unavailable" role="status">Foto no disponible</div>
                : <img src={activePhoto} alt={`Foto ampliada ${activeIndex + 1} de ${label}`}
                  onError={() => markUnavailable(activePhoto)} />}
              {hasMultiple && <>
                <button type="button" className="photo-carousel-arrow photo-carousel-previous"
                  onClick={showPrevious} aria-label="Foto anterior">‹</button>
                <button type="button" className="photo-carousel-arrow photo-carousel-next"
                  onClick={showNext} aria-label="Foto siguiente">›</button>
              </>}
            </div>
            {hasMultiple && (
              <div className="photo-carousel-thumbnails photo-lightbox-thumbnails" aria-label="Miniaturas de fotos">
                {photoUrls.map((photoUrl, index) => (
                  <button type="button" key={`${photoUrl}-${index}`}
                    className={`photo-carousel-thumbnail${index === activeIndex ? ' selected' : ''}`}
                    onClick={() => setActiveIndex(index)}
                    aria-label={`Ver foto ${index + 1} de ${photoUrls.length}`}
                    aria-current={index === activeIndex ? 'true' : undefined}>
                    {failedPhotos.has(photoUrl)
                      ? <span>Sin foto</span>
                      : <img src={photoUrl} alt="" onError={() => markUnavailable(photoUrl)} />}
                  </button>
                ))}
              </div>
            )}
            {hasMultiple && <p className="photo-lightbox-hint">Usa ← y → para cambiar de foto.</p>}
          </section>
        </div>
      )}
    </>
  );
}
