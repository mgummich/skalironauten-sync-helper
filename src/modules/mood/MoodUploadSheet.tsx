import { useEffect, useRef, useState } from 'react';
import { X, Plus, Image as ImageIcon } from 'lucide-react';
import { Sheet, useSheetClose } from '../ui/Sheet';
import { addMoodImage } from './moodLibrary';
import { safeHttpUrl } from '../data/urlUtils';
import { cx, BTN_DISABLED, BTN_ICON, BTN_PRIMARY, FOCUS, INPUT } from '../ui/cls';

const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_DIMENSION = 2400;

interface Props {
  onAdded: () => void;
  onClose: () => void;
}

interface Picked {
  blob: Blob;
  name: string;
  url: string;
  width: number;
  height: number;
}

/**
 * Decodes and re-encodes an uploaded image through an offscreen <canvas>.
 * Guarantees browser-generated raster bytes (stripping metadata/polyglot content and
 * severing raw DOM File dataflow into blob: URLs) while capping dimensions at 2400 px.
 */
async function rasterizeUpload(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height, 1));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    ctx.drawImage(bitmap, 0, 0, width, height);
    const mime = file.type === 'image/png' ? 'image/png' : 'image/webp';
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image encoding failed'))), mime, 0.9);
    });
    return { blob, width, height };
  } finally {
    bitmap.close();
  }
}

export const MoodUploadSheet = (props: Props) => (
  <Sheet label="Mood-Bild hinzufügen" onClose={props.onClose}>
    <Body {...props} />
  </Sheet>
);

const Body = ({ onAdded }: Props) => {
  const close = useSheetClose();
  const fileInput = useRef<HTMLInputElement>(null);
  const pickSeq = useRef(0);
  const [picked, setPicked] = useState<Picked | null>(null);
  const pickedUrlRef = useRef<string | null>(null);
  const [title, setTitle] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    pickedUrlRef.current = picked?.url ?? null;
  }, [picked]);

  useEffect(
    () => () => {
      if (pickedUrlRef.current) URL.revokeObjectURL(pickedUrlRef.current);
    },
    []
  );

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!ALLOWED_TYPES.has(file.type)) {
      setError('Bitte ein Rasterbild als PNG, JPG, WebP oder GIF wählen (kein SVG).');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError('Die Datei ist größer als 15 MB. Bitte ein kleineres Bild wählen.');
      return;
    }
    const seq = ++pickSeq.current;
    const name = file.name;
    try {
      const { blob, width, height } = await rasterizeUpload(file);
      if (seq !== pickSeq.current) return;
      const url = URL.createObjectURL(blob);
      setPicked((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return { blob, name, url, width, height };
      });
    } catch {
      if (seq === pickSeq.current) {
        setError('Dieses Bild kann der Browser nicht öffnen. Bitte PNG, JPG, WebP oder GIF wählen.');
      }
    }
  };

  const submit = async () => {
    if (!picked || !title.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await addMoodImage(picked.blob, {
        title: title.trim(),
        sourceUrl: safeHttpUrl(sourceUrl) ?? undefined,
        width: picked.width,
        height: picked.height
      });
      onAdded();
      close();
    } catch (e) {
      console.error('mood image upload failed', e);
      setError('Speichern fehlgeschlagen – vermutlich ist der Speicher des Browsers voll.');
      setBusy(false);
    }
  };

  // Rendered as an <a href> later: only http(s), never javascript: or data:.
  const sourceOk = !sourceUrl.trim() || Boolean(safeHttpUrl(sourceUrl));
  const ready = Boolean(picked && title.trim()) && sourceOk && !busy;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-semibold lg:text-[22px]">Mood-Bild hinzufügen</h2>
        <button type="button" aria-label="Schließen" onClick={close} className={cx('-mr-2 h-11 w-11 shrink-0', BTN_ICON)}>
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>

      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="sr-only"
        onChange={(e) => {
          void pick(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {picked ? (
        <div className="relative aspect-[4/3] overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
          <img src={picked.url} alt="" className="h-full w-full object-contain" />
          <span className="absolute bottom-2 left-2 inline-flex h-7 max-w-[60%] items-center truncate rounded border border-slate-300 bg-white/90 px-2.5 text-sm text-slate-700">
            {picked.name} · {picked.width} × {picked.height}
          </span>
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className={cx('absolute bottom-2 right-2 h-9 border border-slate-300 bg-white/90 px-3 text-sm hover:bg-white', BTN_ICON)}
          >
            Ersetzen
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          className={cx(
            'flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-400 bg-slate-100 text-slate-600 hover:bg-slate-200',
            FOCUS
          )}
        >
          <ImageIcon className="h-7 w-7" aria-hidden />
          <span className="text-base font-semibold">Bild auswählen</span>
        </button>
      )}

      <label className="block">
        <span className="mb-1 block text-sm font-semibold">Titel / Frage</span>
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Welcher Remy bist du heute?" className={INPUT} />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-semibold">
          Quelle / Link <span className="font-normal text-slate-600">(optional)</span>
        </span>
        <input
          type="url"
          value={sourceUrl}
          onChange={(e) => setSourceUrl(e.target.value)}
          placeholder="https://…"
          aria-invalid={!sourceOk}
          className={cx(INPUT, !sourceOk && 'border-b-red-600')}
        />
        {!sourceOk && <span className="mt-1 block text-sm text-red-700">Bitte einen Link mit http:// oder https:// angeben.</span>}
      </label>

      <p className="text-sm leading-snug text-slate-600">
        Wird nur auf diesem Gerät gespeichert. Empfohlen: 3×3-Raster, 1000–2400 px breit.
      </p>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      <button type="button" disabled={!ready} onClick={submit} className={cx('h-12 w-full', ready ? BTN_PRIMARY : BTN_DISABLED)}>
        <Plus className="h-5 w-5" aria-hidden /> Hinzufügen
      </button>
    </div>
  );
};
