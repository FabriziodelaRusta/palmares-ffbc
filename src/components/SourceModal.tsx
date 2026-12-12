import { useEffect, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Globe,
  Upload,
  X,
  Download,
  AlertCircle,
  Loader2,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { fetchRemoteSpreadsheet } from '../utils/remoteFetch';

export interface BufferedFileItem {
  buffer: ArrayBuffer;
  fileName: string;
  sourceLabel: string;
  sourceUrl?: string;
}

interface SourceModalProps {
  isOpen: boolean;
  hasExistingSources: boolean;
  initialMode?: 'replace' | 'append';
  onClose: () => void;
  onLoadBuffers: (items: BufferedFileItem[], mode: 'replace' | 'append') => void;
  onLoadSample: () => void;
  onDownloadTemplate: () => void;
  recentUrls: string[];
}

export function SourceModal({
  isOpen,
  hasExistingSources,
  initialMode = 'replace',
  onClose,
  onLoadBuffers,
  onLoadSample,
  onDownloadTemplate,
  recentUrls,
}: SourceModalProps) {
  const [tab, setTab] = useState<'local' | 'url'>('local');
  const [mode, setMode] = useState<'replace' | 'append'>(initialMode);
  const [urlInput, setUrlInput] = useState(recentUrls[0] || '');
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setMode(hasExistingSources ? initialMode : 'replace');
      setError(null);
    }
  }, [isOpen, hasExistingSources, initialMode]);

  if (!isOpen) return null;

  const effectiveMode: 'replace' | 'append' = hasExistingSources ? mode : 'replace';

  const handleLocalFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setError(null);
    setIsLoading(true);
    try {
      const items: BufferedFileItem[] = await Promise.all(
        files.map(async (file) => ({
          buffer: await file.arrayBuffer(),
          fileName: file.name,
          sourceLabel: `Fichier local · ${file.name}`,
        })),
      );
      onLoadBuffers(items, effectiveMode);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Impossible de lire un ou plusieurs fichiers sélectionnés.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetUrl = urlInput.trim();
    if (!targetUrl) {
      setError('Veuillez saisir une URL valide (HTTP ou HTTPS).');
      return;
    }
    setError(null);
    setIsLoading(true);
    try {
      const { buffer, fileName } = await fetchRemoteSpreadsheet(targetUrl);

      onLoadBuffers(
        [
          {
            buffer,
            fileName,
            sourceLabel: `URL distante · ${fileName}`,
            sourceUrl: targetUrl,
          },
        ],
        effectiveMode,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec du chargement de l’URL.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="import-modal-title" className="text-lg font-semibold text-slate-900">
              {hasExistingSources
                ? 'Charger ou ajouter des fichiers FFBC'
                : 'Charger un ou plusieurs fichiers de randos FFBC'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Formats acceptés : Excel (.xlsx, .xls), OpenDocument (.ods), CSV / TSV
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          {hasExistingSources && (
            <div className="mb-5 grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-1.5">
              <button
                type="button"
                onClick={() => setMode('append')}
                className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                  mode === 'append'
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                Ajouter aux données chargées
              </button>
              <button
                type="button"
                onClick={() => setMode('replace')}
                className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                  mode === 'replace'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Remplacer tout
              </button>
            </div>
          )}

          <div className="mb-5 flex gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setTab('local');
                setError(null);
              }}
              className={`flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                tab === 'local'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="h-4 w-4" />
              Fichier(s) local(aux)
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('url');
                setError(null);
              }}
              className={`flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                tab === 'url'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Globe className="h-4 w-4" />
              URL distante
            </button>
          </div>

          {error && (
            <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {tab === 'local' ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files?.length) {
                  void handleLocalFiles(e.dataTransfer.files);
                }
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors ${
                isDragging
                  ? 'border-blue-600 bg-blue-50/50'
                  : 'border-slate-300 bg-slate-50 hover:border-slate-400 hover:bg-slate-100/70'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".xlsx,.xls,.ods,.csv,.tsv,.txt"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleLocalFiles(e.target.files);
                  }
                  e.target.value = '';
                }}
              />
              {isLoading ? (
                <Loader2 className="mb-3 h-8 w-8 animate-spin text-blue-700" />
              ) : (
                <FileSpreadsheet className="mb-3 h-8 w-8 text-slate-500" />
              )}
              <p className="text-sm font-medium text-slate-900">
                Glissez-déposez un ou plusieurs fichiers ici, ou cliquez pour parcourir
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Sélection multiple possible (Ctrl / Maj + clic) pour cumuler plusieurs années en une fois.
              </p>
            </div>
          ) : (
            <form onSubmit={handleUrlSubmit} className="space-y-4">
              <div>
                <label htmlFor="remote-url-input" className="block text-sm font-medium text-slate-700">
                  Adresse URL du fichier ou Google Sheet
                </label>
                <input
                  id="remote-url-input"
                  type="url"
                  required
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/... ou https://exemple.be/palmares.xlsx"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                <p className="mt-1.5 text-xs text-slate-500">
                  Prend en charge les liens directs (.csv, .xlsx), les liens Google Sheets partagés en lecture, GitHub et Dropbox.
                </p>
              </div>

              {recentUrls.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-medium text-slate-500">URLs récentes</p>
                  <div className="space-y-1">
                    {recentUrls.slice(0, 3).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setUrlInput(u)}
                        className="block w-full truncate rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left font-mono text-xs text-slate-700 hover:bg-slate-100"
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                >
                  {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isLoading
                    ? 'Téléchargement...'
                    : effectiveMode === 'append'
                      ? 'Ajouter depuis l’URL'
                      : 'Charger depuis l’URL'}
                </button>
              </div>
            </form>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-xs text-slate-600">
            <button
              type="button"
              onClick={onDownloadTemplate}
              className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Télécharger un modèle Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={() => {
                onLoadSample();
                onClose();
              }}
              className="font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              Charger le jeu de données exemple FFBC
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
