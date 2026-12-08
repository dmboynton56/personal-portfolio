'use client';

import { useRef, useEffect } from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { A11y, Navigation, Pagination } from 'swiper/modules';
import { X } from 'lucide-react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { DeviceFrameset } from 'react-device-frameset';
import '@/styles/device-frames.css';
import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/pagination';

interface ProjectCarouselProps {
  title?: string;
  images: string[];
  onClose: () => void;
  projectType?: 'desktop' | 'mobile';
  initialImage?: string;
}

const DESKTOP_DEVICE_PREVIEW_CLASS =
  'device-scale device-scale--macbook device-scale--desktop-carousel';
const MOBILE_DEVICE_PREVIEW_CLASS =
  'device-scale device-scale--iphone device-scale--mobile-carousel';

function DevicePreview({
  className,
  children,
}: {
  className: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <div className="device-scale-content">{children}</div>
    </div>
  );
}

export function ProjectCarousel({ title = 'Project gallery', images, onClose, projectType, initialImage }: ProjectCarouselProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const initialSlide = Math.max(0, images.findIndex(src => src === initialImage));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="project-gallery-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialogRef.current?.close();
      }}
      className="m-auto h-[min(50rem,calc(100dvh-2rem))] w-[calc(100%-2rem)] max-w-6xl overflow-hidden rounded-2xl bg-background-emphasis p-0 text-foreground shadow-xl backdrop:bg-black/60"
    >
      <div className="flex h-full flex-col">
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border py-1 pl-4 pr-2">
          <h2 id="project-gallery-title" className="text-lg font-semibold">{title}</h2>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-11 w-11 shrink-0"
            aria-label="Close gallery"
            onClick={() => dialogRef.current?.close()}
          >
            <X />
          </Button>
        </header>

        <Swiper
          modules={[A11y, Navigation, Pagination]}
          navigation
          pagination={{ clickable: true }}
          centeredSlides
          slidesPerView={1}
          initialSlide={initialSlide}
          loop={images.length > 1}
          spaceBetween={20}
          className="w-full min-h-0 flex-1"
        >
          {images.map((src, idx) => (
            <SwiperSlide key={idx} className="flex items-center justify-center py-8">
              <div className="w-full h-full flex items-center justify-center">
                {projectType === 'mobile' ? (
                  <DevicePreview className={MOBILE_DEVICE_PREVIEW_CLASS}>
                    <DeviceFrameset device="iPhone X" color="black" landscape={false}>
                      <Image
                        src={src}
                        alt={`${title} screenshot ${idx + 1}`}
                        fill
                        sizes="(max-width: 768px) min(100vw, 896px), min(896px, 85vw)"
                        className="object-contain"
                        priority={idx === initialSlide}
                      />
                    </DeviceFrameset>
                  </DevicePreview>
                ) : (
                  <DevicePreview className={DESKTOP_DEVICE_PREVIEW_CLASS}>
                    <DeviceFrameset device="MacBook Pro" color="silver">
                      <div className="relative w-[1280px] h-[800px] bg-background">
                        <div className="absolute inset-0 flex items-center justify-center">
                          <Image
                            src={src}
                            alt={`${title} screenshot ${idx + 1}`}
                            fill
                            sizes="(max-width: 768px) min(100vw, 896px), min(896px, 85vw)"
                            className="object-contain"
                            style={{ padding: '2px' }}
                            priority={idx === initialSlide}
                          />
                        </div>
                      </div>
                      <div className="bottom-bar" />
                    </DeviceFrameset>
                  </DevicePreview>
                )}
              </div>
            </SwiperSlide>
          ))}
        </Swiper>
      </div>
    </dialog>
  );
}
