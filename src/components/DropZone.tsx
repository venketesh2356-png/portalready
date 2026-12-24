import { useId, useRef, useState } from 'react';
import { Upload, AlertCircle } from 'lucide-react';
import { useTr } from '../i18n';

interface DropZoneProps {
  accept: string;
  multiple?: boolean;
  title: string;
  subtitle: string;
  formatsLabel: string;
  error?: string | null;
  compact?: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
}

export function DropZone({
  accept,
  multiple = false,
  title,
  subtitle,
  formatsLabel,
  error,
  compact = false,
  disabled = false,
  onFiles,
}: DropZoneProps) {
  const tr = useTr();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleSelected = (fileList: FileList | null) => {
    if (disabled || !fileList || fileList.length === 0) return;
    onFiles(Array.from(fileList));
    // Reset value so re-selecting the exact same file fires onChange again
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="space-y-2">
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label={tr(title)}
        aria-disabled={disabled}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setIsDragging(false);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleSelected(e.dataTransfer.files);
        }}
        className={[
          'group relative flex w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed text-center transition-colors',
          compact ? 'px-4 py-5' : 'px-6 py-10 sm:py-12',
          disabled ? 'pointer-events-none opacity-60' : '',
          isDragging
            ? 'border-blue-600 bg-blue-50/70'
            : 'border-slate-300 bg-slate-50/70 hover:border-blue-500 hover:bg-blue-50/30',
        ].join(' ')}
      >
        <input
          id={inputId}
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          className="sr-only"
          onChange={(e) => handleSelected(e.target.files)}
        />
        <div
          className={[
            'flex items-center justify-center rounded-full bg-white text-blue-700 shadow-xs ring-1 ring-slate-200 transition-transform group-hover:scale-105',
            compact ? 'mb-2.5 h-10 w-10' : 'mb-3.5 h-12 w-12',
          ].join(' ')}
        >
          <Upload className={compact ? 'h-4 w-4' : 'h-5 w-5'} aria-hidden="true" />
        </div>
        <p className="text-sm font-semibold text-slate-900 sm:text-base">{tr(title)}</p>
        <p className="mt-1 text-xs text-slate-600 sm:text-sm">{tr(subtitle)}</p>
        <span className="mt-3 inline-flex items-center rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
          {tr(formatsLabel)}
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800 sm:text-sm"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <span>{tr(error)}</span>
        </div>
      )}
    </div>
  );
}
