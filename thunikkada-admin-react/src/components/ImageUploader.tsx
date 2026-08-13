import { useRef, useState, type DragEvent } from 'react';
import { uploadImage } from '../hooks/useFirestore';
import { IMAGE_PRESETS, type ImagePresetId } from '../lib/imagePresets';
import { startDragAutoScroll, stopDragAutoScroll } from '../lib/dragAutoScroll';

const REORDER_TYPE = 'application/x-thunikkada-image-index';

interface ImageUploaderProps {
  preset: ImagePresetId;
  /** Storage folder, e.g. "products" */
  folder: string;
  /** Already-uploaded image URLs */
  images: string[];
  /** Allow selecting multiple files (products). */
  multiple?: boolean;
  onChange: (urls: string[]) => void;
  /** Aspect ratio used for thumbnail preview grid */
  thumbAspect?: string;
}

function moveIndex(urls: string[], from: number, to: number): string[] {
  if (to < 0 || to >= urls.length || from === to) return urls;
  const next = [...urls];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function safeFileName(name: string): string {
  return name.replace(/[^\w.\-]+/g, '_');
}

export function ImageUploader({
  preset,
  folder,
  images,
  multiple = false,
  onChange,
  thumbAspect,
}: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileDragging, setFileDragging] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dropOver, setDropOver] = useState<number | null>(null);
  const config = IMAGE_PRESETS[preset];
  const canReorder = multiple && images.length > 1;

  const uploadFiles = async (files: File[]) => {
    const imageFiles = files.filter((f) => f.type.startsWith('image/'));
    if (!imageFiles.length) return;

    const toUpload = multiple ? imageFiles : imageFiles.slice(0, 1);
    setError(null);
    setUploading(true);

    const uploaded: string[] = [];
    try {
      for (let i = 0; i < toUpload.length; i++) {
        const file = toUpload[i];
        const path = `${folder}/${Date.now()}-${i}-${safeFileName(file.name)}`;
        const url = await uploadImage(file, path, setUploadPct);
        uploaded.push(url);
      }
      onChange(multiple ? [...images, ...uploaded] : uploaded);
    } catch (err) {
      console.error(err);
      setError('Image upload failed. Check Firebase Storage rules.');
    } finally {
      setUploadPct(0);
      setUploading(false);
    }
  };

  const handleFileList = (list: FileList | null) => {
    if (!list?.length || uploading) return;
    void uploadFiles(Array.from(list));
    if (inputRef.current) inputRef.current.value = '';
  };

  const onDropFiles = (e: DragEvent) => {
    e.preventDefault();
    setFileDragging(false);
    if (e.dataTransfer.types.includes(REORDER_TYPE)) return;
    handleFileList(e.dataTransfer.files);
  };

  const removeAt = (index: number) => {
    onChange(images.filter((_, i) => i !== index));
  };

  const endReorder = () => {
    setDragFrom(null);
    setDropOver(null);
    stopDragAutoScroll();
  };

  return (
    <div>
      <p className="form-field__hint" style={{ marginBottom: 8 }}>
        {config.hint}
        {canReorder ? ' Drag images by the handle to reorder.' : ''}
      </p>

      <div
        className={`image-uploader${fileDragging ? ' image-uploader--dragging' : ''}${uploading ? ' image-uploader--busy' : ''}`}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes(REORDER_TYPE)) return;
          e.preventDefault();
          setFileDragging(true);
        }}
        onDragLeave={() => setFileDragging(false)}
        onDrop={onDropFiles}
        onClick={() => {
          if (!uploading) inputRef.current?.click();
        }}
      >
        <p className="image-uploader__icon">⬆</p>
        <p className="image-uploader__text">
          {uploading
            ? 'Uploading…'
            : multiple
              ? 'Drag & drop images, or click to browse'
              : 'Drag & drop or click to upload'}
        </p>
        <p className="image-uploader__hint">
          Original quality · recommended {config.label}
        </p>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple={multiple}
          hidden
          disabled={uploading}
          onChange={(e) => handleFileList(e.target.files)}
        />
      </div>

      {uploadPct > 0 && (
        <div className="image-uploader__progress">
          <div
            className="image-uploader__progress-bar"
            style={{ width: `${uploadPct}%` }}
          />
        </div>
      )}

      {error && (
        <p className="form-error" role="alert" style={{ marginTop: 8 }}>
          {error}
        </p>
      )}

      {images.length > 0 && (
        <div
          className="image-uploader__preview"
          style={
            !multiple
              ? { gridTemplateColumns: 'minmax(120px, 180px)' }
              : undefined
          }
        >
          {images.map((url, index) => (
            <div
              key={`${url}-${index}`}
              className={[
                'image-uploader__thumb',
                canReorder ? 'image-uploader__thumb--sortable' : '',
                dragFrom === index ? 'image-uploader__thumb--dragging' : '',
                dropOver === index && dragFrom !== index
                  ? 'image-uploader__thumb--drop-target'
                  : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={thumbAspect ? { aspectRatio: thumbAspect } : undefined}
              onDragOver={(e) => {
                if (!canReorder || !e.dataTransfer.types.includes(REORDER_TYPE))
                  return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dropOver !== index) setDropOver(index);
              }}
              onDragLeave={() => {
                if (dropOver === index) setDropOver(null);
              }}
              onDrop={(e) => {
                if (!canReorder) return;
                e.preventDefault();
                e.stopPropagation();
                const from = Number(e.dataTransfer.getData(REORDER_TYPE));
                endReorder();
                if (Number.isNaN(from)) return;
                onChange(moveIndex(images, from, index));
              }}
            >
              <img src={url} alt="" draggable={false} />
              {index === 0 && multiple && (
                <span className="image-uploader__thumb-badge">1st</span>
              )}
              {canReorder && (
                <button
                  type="button"
                  className="image-uploader__thumb-handle"
                  aria-label={`Drag to reorder image ${index + 1}`}
                  draggable
                  onClick={(e) => e.stopPropagation()}
                  onDragStart={(e) => {
                    e.stopPropagation();
                    e.dataTransfer.setData(REORDER_TYPE, String(index));
                    e.dataTransfer.effectAllowed = 'move';
                    setDragFrom(index);
                    startDragAutoScroll();
                  }}
                  onDragEnd={endReorder}
                >
                  ⠿
                </button>
              )}
              <button
                type="button"
                className="image-uploader__thumb-remove"
                onClick={(e) => {
                  e.stopPropagation();
                  removeAt(index);
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
