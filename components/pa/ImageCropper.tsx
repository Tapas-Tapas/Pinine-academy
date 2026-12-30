'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { Modal } from './Modal';
import { cn } from '@/lib/utils';

/** One shape the photo can be cut to, named after where it appears on the site. */
export interface CropShape {
  label: string;
  /** Width ÷ height. null keeps the whole picture, uncropped (resized to `width` if given). */
  aspect: number | null;
  round?: boolean;
  /** Width of the saved picture in pixels (never larger than the original). */
  width?: number;
  /** How the preview card looks: the card the picture will sit in on the site. */
  preview: 'cover' | 'avatar' | 'poster' | 'portrait' | 'diagram';
}

export interface CropRequest {
  title: string;
  shapes: CropShape[];
}

/** Opens the crop dialog and resolves with the cropped file, or null if the admin cancels. */
export function useImageCropper() {
  const [req, setReq] = useState<(CropRequest & { file: File; resolve: (f: File | null) => void }) | null>(null);
  const crop = useCallback(
    (file: File, request: CropRequest) =>
      new Promise<File | null>((resolve) => {
        setReq({ ...request, file, resolve });
      }),
    []
  );
  const finish = (f: File | null) => {
    req?.resolve(f);
    setReq(null);
  };
  const dialog = req ? <CropDialog key={req.file.name + req.file.size + req.file.lastModified} request={req} file={req.file} onDone={finish} /> : null;
  return { crop, dialog };
}

const MAX_ZOOM = 4;

function CropDialog({ request, file, onDone }: { request: CropRequest; file: File; onDone: (f: File | null) => void }) {
  const [shapeIx, setShapeIx] = useState(0);
  const shape = request.shapes[shapeIx];
  const [src, setSrc] = useState('');
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [broken, setBroken] = useState(false);
  const [frameW, setFrameW] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; px: number; py: number } | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Wheel zooms the picture, so it must not also scroll the dialog (React's wheel listener is passive).
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const stop = (e: WheelEvent) => e.preventDefault();
    el.addEventListener('wheel', stop, { passive: false });
    return () => el.removeEventListener('wheel', stop);
  }, [nat]);

  // The frame fills the dialog's width; tall shapes are capped so the dialog fits on a phone.
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFrameW(el.clientWidth));
    ro.observe(el);
    setFrameW(el.clientWidth);
    return () => ro.disconnect();
  }, [nat]);

  const aspect = shape.aspect ?? (nat ? nat.w / nat.h : 1);
  const maxH = 360;
  const W = frameW && frameW / aspect > maxH ? Math.round(maxH * aspect) : frameW;
  const H = W / aspect;
  const base = nat && W ? Math.max(W / nat.w, H / nat.h) : 1;
  const scale = base * zoom;
  const dispW = nat ? nat.w * scale : 0;
  const dispH = nat ? nat.h * scale : 0;

  const clamp = useCallback(
    (p: { x: number; y: number }, s = scale) => {
      if (!nat) return p;
      const w = nat.w * s;
      const h = nat.h * s;
      return { x: Math.min(0, Math.max(W - w, p.x)), y: Math.min(0, Math.max(H - h, p.y)) };
    },
    [nat, W, H, scale]
  );

  // Start centred whenever the frame or shape changes.
  useEffect(() => {
    if (!nat || !W) return;
    setZoom(1);
    setPos({ x: (W - nat.w * base) / 2, y: (H - nat.h * base) / 2 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nat, W, H, shapeIx]);

  /** Zoom around a point in the frame (the centre by default), keeping that point still. */
  const zoomTo = (z: number, cx = W / 2, cy = H / 2) => {
    const nz = Math.min(MAX_ZOOM, Math.max(1, z));
    const ns = base * nz;
    const k = ns / scale;
    setZoom(nz);
    setPos(clamp({ x: cx - (cx - pos.x) * k, y: cy - (cy - pos.y) * k }, ns));
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (shape.aspect === null) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId); // keep dragging even if the pointer leaves the frame
    } catch {
      /* some pointers can't be captured; dragging still works inside the frame */
    }
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, px: pos.x, py: pos.y };
    setDragging(true);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    setPos(clamp({ x: d.px + e.clientX - d.x, y: d.py + e.clientY - d.y }));
  };
  const endDrag = () => {
    drag.current = null;
    setDragging(false);
  };
  const onWheel = (e: React.WheelEvent) => {
    if (shape.aspect === null) return;
    const r = e.currentTarget.getBoundingClientRect();
    zoomTo(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX - r.left, e.clientY - r.top);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (shape.aspect === null) return;
    const step = e.shiftKey ? 40 : 10;
    const moves: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[e.key]) {
      e.preventDefault();
      setPos(clamp({ x: pos.x + moves[e.key][0], y: pos.y + moves[e.key][1] }));
    } else if (e.key === '+' || e.key === '=') zoomTo(zoom + 0.2);
    else if (e.key === '-') zoomTo(zoom - 0.2);
  };

  const save = async () => {
    if (!nat) return;
    if (shape.aspect === null && !shape.width) return onDone(file);
    setSaving(true);
    try {
      const img = new Image();
      img.src = src;
      await img.decode();
      // The whole picture is only scaled down; a crop takes the part inside the frame.
      const whole = shape.aspect === null;
      const sx = whole ? 0 : -pos.x / scale;
      const sy = whole ? 0 : -pos.y / scale;
      const sw = whole ? nat.w : W / scale;
      const sh = whole ? nat.h : H / scale;
      const outW = Math.round(Math.min(shape.width || 1200, sw));
      const outH = Math.round(outW * (sh / sw));
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#fff'; // transparent PNGs turn white, not black, as JPEG
      ctx.fillRect(0, 0, outW, outH);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
      if (!blob) throw new Error('crop');
      onDone(new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }));
    } catch {
      setBroken(true);
    } finally {
      setSaving(false);
    }
  };

  const placed = { width: dispW, height: dispH, transform: `translate(${pos.x}px, ${pos.y}px)` };

  return (
    <Modal open onOpenChange={(o) => !o && onDone(null)} title={request.title} className="md:max-w-[620px]">
      {broken ? (
        <div className="space-y-4">
          <p className="text-[15px] text-h5-muted">This picture can’t be opened here. Choose a JPG, PNG or WebP image.</p>
          <button className="h5-btn h5-btn-line" onClick={() => onDone(null)}>
            Choose another picture
          </button>
        </div>
      ) : (
        <>
          {request.shapes.length > 1 && (
            <div role="radiogroup" aria-label="Shape" className="mb-4 inline-flex flex-wrap gap-1 rounded-xl bg-h5-soft p-1">
              {request.shapes.map((s, i) => (
                <button
                  key={s.label}
                  role="radio"
                  aria-checked={i === shapeIx}
                  onClick={() => setShapeIx(i)}
                  className={cn('rounded-lg px-3 py-1.5 text-[14px] font-semibold', i === shapeIx ? 'bg-white text-h5-text shadow-sm' : 'text-h5-muted hover:text-h5-text')}
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid gap-5 sm:grid-cols-[1fr_auto] sm:items-start">
            <div ref={boxRef} className="min-w-0">
              {src && (
                // Decoded off-screen first, so the frame knows the picture's size.
                <img
                  src={src}
                  alt=""
                  className="hidden"
                  onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
                  onError={() => setBroken(true)}
                />
              )}
              <div
                ref={frameRef}
                role="application"
                aria-label={shape.aspect === null ? 'The whole picture is kept' : 'Crop area. Drag or use the arrow keys to move the picture; plus and minus to zoom.'}
                tabIndex={shape.aspect === null ? -1 : 0}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onWheel={onWheel}
                onKeyDown={onKey}
                className={cn(
                  'relative mx-auto touch-none select-none overflow-hidden rounded-xl bg-h5-navy/90 outline-none focus-visible:ring-2 focus-visible:ring-h5-green focus-visible:ring-offset-2',
                  shape.aspect !== null && (dragging ? 'cursor-grabbing' : 'cursor-grab')
                )}
                style={{ width: W || '100%', height: H || 240 }}
              >
                {nat && <img src={src} alt="" draggable={false} className="pointer-events-none absolute left-0 top-0 max-w-none origin-top-left" style={placed} />}
                {shape.round && <div className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_rgba(22,26,71,0.55)]" />}
                {/* Thirds appear only while moving, to help line up a face or a title. */}
                <div className={cn('pointer-events-none absolute inset-0 transition-opacity duration-150', dragging ? 'opacity-100' : 'opacity-0')}>
                  <div className="absolute inset-y-0 left-1/3 w-px bg-white/50" />
                  <div className="absolute inset-y-0 left-2/3 w-px bg-white/50" />
                  <div className="absolute inset-x-0 top-1/3 h-px bg-white/50" />
                  <div className="absolute inset-x-0 top-2/3 h-px bg-white/50" />
                </div>
              </div>

              {shape.aspect !== null && (
                <div className="mt-4 flex items-center gap-3">
                  <button type="button" onClick={() => zoomTo(zoom - 0.25)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-h5-soft" aria-label="Zoom out">
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="range"
                    min={1}
                    max={MAX_ZOOM}
                    step={0.01}
                    value={zoom}
                    onChange={(e) => zoomTo(Number(e.target.value))}
                    className="h-1.5 flex-1 cursor-pointer accent-h5-green"
                    aria-label="Zoom"
                  />
                  <button type="button" onClick={() => zoomTo(zoom + 0.25)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-h5-soft" aria-label="Zoom in">
                    <Plus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => nat && (setZoom(1), setPos({ x: (W - nat.w * base) / 2, y: (H - nat.h * base) / 2 }))}
                    className="grid h-8 w-8 place-items-center rounded-lg text-h5-muted hover:bg-h5-soft hover:text-h5-text"
                    aria-label="Reset"
                    title="Reset"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            {/* The picture in the card it will sit in, at the size visitors see it. */}
            <figure className="flex flex-col items-center gap-2 sm:w-[160px]">
              <Preview shape={shape} W={W} src={src} placed={placed} ready={!!nat} />
              <figcaption className="text-center text-[13px] text-h5-muted">{previewCaption(shape)}</figcaption>
            </figure>
          </div>

          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button onClick={() => onDone(null)} className="h5-btn h5-btn-line">
              Cancel
            </button>
            <button onClick={save} disabled={!nat || saving} className="h5-btn h5-btn-green">
              {saving ? 'Cropping…' : shape.aspect === null ? 'Use whole picture' : 'Crop and upload'}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}

function previewCaption(s: CropShape) {
  if (s.preview === 'cover') return 'On the book card';
  if (s.preview === 'avatar') return 'On the home page';
  if (s.preview === 'portrait') return 'On the About page';
  if (s.preview === 'diagram') return 'On the question';
  return s.aspect === null ? 'On the notice page' : 'On the home page';
}

function Preview({ shape, W, src, placed, ready }: { shape: CropShape; W: number; src: string; placed: React.CSSProperties; ready: boolean }) {
  const pw = shape.preview === 'cover' ? 138 : shape.preview === 'avatar' ? 72 : shape.preview === 'portrait' ? 128 : 160;
  const k = W ? pw / W : 0;
  const box = cn(
    'relative shrink-0 overflow-hidden bg-h5-ice',
    shape.preview === 'cover' && 'rounded-md shadow-book',
    shape.preview === 'avatar' && 'rounded-full ring-4 ring-h5-yellow',
    (shape.preview === 'poster' || shape.preview === 'diagram') && 'rounded-lg border border-h5-edge',
    shape.preview === 'portrait' && 'rounded-2xl'
  );
  const ar = shape.aspect ?? undefined;
  return (
    <div className={box} style={{ width: pw, aspectRatio: ar ? String(ar) : undefined }}>
      {ready && shape.aspect !== null && (
        <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `scale(${k})` }}>
          <img src={src} alt="" className="absolute left-0 top-0 max-w-none origin-top-left" style={placed} />
        </div>
      )}
      {ready && shape.aspect === null && <img src={src} alt="" className="block w-full" />}
    </div>
  );
}

/** The shapes used on the site. */
export const CROP = {
  bookCover: { title: 'Crop the cover', shapes: [{ label: 'Book cover', aspect: 3 / 4, width: 1200, preview: 'cover' as const }] },
  team: { title: 'Crop the photo', shapes: [{ label: 'Portrait', aspect: 4 / 5, width: 800, preview: 'portrait' as const }] },
  poster: {
    title: 'Crop the poster',
    shapes: [
      { label: 'Wide (home page)', aspect: 16 / 9, width: 1600, preview: 'poster' as const },
      { label: 'Square', aspect: 1, width: 1200, preview: 'poster' as const },
      { label: 'Whole picture', aspect: null, preview: 'poster' as const },
    ],
  },
  // Diagrams come in every shape, so the whole picture is the first choice; the others trim margins.
  diagram: {
    title: 'Crop the diagram',
    shapes: [
      { label: 'Whole picture', aspect: null, width: 1600, preview: 'diagram' as const },
      { label: 'Wide', aspect: 16 / 9, width: 1600, preview: 'diagram' as const },
      { label: '4:3', aspect: 4 / 3, width: 1600, preview: 'diagram' as const },
      { label: 'Square', aspect: 1, width: 1400, preview: 'diagram' as const },
      { label: 'Tall', aspect: 3 / 4, width: 1200, preview: 'diagram' as const },
    ],
  },
} satisfies Record<string, CropRequest>;
