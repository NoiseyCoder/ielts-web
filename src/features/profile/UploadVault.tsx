import { useRef, useState } from 'react';
import { FileText, ImagePlus } from 'lucide-react';
import { Button, Card, EmptyState } from '../../components/design';
import { api } from '../../lib/api';
import type { UploadItem } from '../../lib/types';

const acceptedTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf']);
const maxBytes = 8 * 1024 * 1024;

export function UploadVault({ items, onUploaded, onUseAvatar }: {
  items: UploadItem[];
  onUploaded: (item: UploadItem) => void;
  onUseAvatar: (url: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  async function upload(file?: File) {
    if (!file) return;
    setError('');
    if (!acceptedTypes.has(file.type)) {
      setError('Choose a PNG, JPG, WebP, GIF or PDF file. SVG images are not supported.');
      return;
    }
    if (file.size > maxBytes) {
      setError('That file is over 8 MB. Choose a smaller file and try again.');
      return;
    }

    setUploading(true);
    try {
      const result = await api.upload<{ upload: UploadItem }>(file);
      onUploaded(result.upload);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Upload failed. Try again.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[22px] leading-tight text-ink">Upload vault</h2>
          <p className="mt-1 text-sm text-muted">Photos and documents you have uploaded.</p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,application/pdf"
          className="sr-only"
          aria-label="Choose an image or PDF to upload"
          onChange={(event) => void upload(event.currentTarget.files?.[0])}
        />
        <Button leading={<ImagePlus className="h-4 w-4" />} loading={uploading} onClick={() => inputRef.current?.click()}>
          Add file
        </Button>
      </div>
      {error ? <p className="mt-3 text-sm text-danger" role="alert">{error}</p> : null}

      {items.length ? (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {items.map((item) => {
            const image = item.mimeType.startsWith('image/');
            return (
              <div key={item.id} className="overflow-hidden rounded-card border border-rule bg-paper">
                <a href={item.url} target="_blank" rel="noreferrer" aria-label={`Open ${item.fileName}`} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo">
                  {image ? (
                    <img src={item.url} alt={item.fileName} loading="lazy" className="aspect-square w-full object-cover" />
                  ) : (
                    <div className="flex aspect-square flex-col items-center justify-center gap-2 bg-bone p-3 text-center">
                      <FileText className="h-8 w-8 text-muted" aria-hidden />
                      <span className="line-clamp-2 text-xs font-medium text-ink">{item.fileName}</span>
                    </div>
                  )}
                </a>
                <div className="flex items-center justify-between gap-2 p-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs text-muted">{item.fileName}</p>
                    <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-muted">{item.provider === 'local' ? 'Local disk' : item.provider === 's3' ? 'S3 storage' : 'Cloudinary'}</p>
                  </div>
                  {image ? (
                    <button type="button" onClick={() => onUseAvatar(item.url)} className="min-h-11 shrink-0 rounded-field px-2 text-xs font-semibold text-indigo underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo">
                      Use avatar
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState title="Your vault is empty" description="Upload a photo or PDF to start your vault." className="mt-4" />
      )}
      <p className="mt-3 text-xs text-muted">Images and PDFs up to 8 MB. SVG files are not accepted.</p>
    </Card>
  );
}
