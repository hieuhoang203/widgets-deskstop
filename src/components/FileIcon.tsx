import React, { useEffect, useState } from 'react';
import {
  AppWindow,
  FileArchive,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  Folder,
  Globe,
  HardDrive,
  PlayCircle,
  Trash2,
} from 'lucide-react';
import type { DesktopItem } from '../types';

interface FileIconProps {
  item: DesktopItem;
  size?: 'sm' | 'md' | 'lg';
}

export const FileIcon: React.FC<FileIconProps> = ({ item, size = 'md' }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [item.iconDataUrl]);
  const dim = size === 'sm' ? 'h-6 w-6' : size === 'lg' ? 'h-12 w-12' : 'h-11 w-11';
  const iconDim = size === 'sm' ? 'h-3.5 w-3.5' : 'h-6 w-6';

  if (item.iconDataUrl && !imgFailed) {
    return (
      <img
        src={item.iconDataUrl}
        alt={item.displayName}
        draggable={false}
        onError={() => setImgFailed(true)}
        className={`${dim} object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.35)]`}
      />
    );
  }

  const lower = item.name.toLowerCase();

  if (item.path.endsWith(':\\') || lower.includes('local disk') || lower.includes('ổ đĩa')) {
    return (
      <div className={`${dim} flex items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 shadow-lg`}>
        <HardDrive className={`${iconDim} text-white`} />
      </div>
    );
  }

  if (item.isDir) {
    return (
      <div className={`${dim} flex items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 shadow-lg ring-1 ring-white/30`}>
        <Folder className={`${iconDim} fill-white/25 text-white`} />
      </div>
    );
  }

  if (lower.includes('recycle bin')) {
    return (
      <div className={`${dim} flex items-center justify-center rounded-xl bg-gradient-to-br from-slate-200 to-sky-300 text-slate-800 shadow-lg`}>
        <Trash2 className={iconDim} />
      </div>
    );
  }

  if (lower.includes('chrome')) {
    return (
      <div className={`${dim} flex items-center justify-center rounded-full bg-gradient-to-tr from-emerald-400 via-amber-300 to-rose-500 p-1.5 shadow-lg`}>
        <div className="flex h-full w-full items-center justify-center rounded-full bg-sky-500 ring-2 ring-white">
          <Globe className="h-3.5 w-3.5 text-white" />
        </div>
      </div>
    );
  }

  if (lower.includes('edge')) {
    return (
      <div className={`${dim} flex items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 via-cyan-400 to-blue-600 shadow-lg`}>
        <Globe className={`${iconDim} text-white`} />
      </div>
    );
  }

  if (lower.includes('postman')) {
    return (
      <div className={`${dim} flex items-center justify-center rounded-full bg-gradient-to-br from-orange-400 to-orange-600 font-bold text-white shadow-lg`}>
        <span className="text-[13px]">PM</span>
      </div>
    );
  }

  if (lower.includes('docker')) {
    return (
      <div className={`${dim} flex items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 font-bold text-white shadow-lg`}>
        <span className="text-[13px]">DK</span>
      </div>
    );
  }

  if (lower.includes('pritunl')) {
    return (
      <div className={`${dim} flex items-center justify-center rounded-xl bg-slate-900 font-extrabold text-white shadow-lg ring-1 ring-white/20`}>
        <span className="text-[17px]">p</span>
      </div>
    );
  }

  if (lower.includes('vlc')) {
    return (
      <div className={`${dim} flex items-center justify-center rounded-xl bg-gradient-to-br from-orange-400 to-amber-600 text-white shadow-lg`}>
        <PlayCircle className={iconDim} />
      </div>
    );
  }

  if (lower.includes('foxit') || item.ext === '.pdf') {
    return (
      <div className={`${dim} flex items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-rose-600 font-bold text-white shadow-lg`}>
        <span className="text-[11px] tracking-wider">PDF</span>
      </div>
    );
  }

  if (item.isArchive) {
    return (
      <div className={`${dim} flex items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-lg`}>
        <FileArchive className={iconDim} />
      </div>
    );
  }

  if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'].includes(item.ext)) {
    return (
      <div className={`${dim} flex items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-purple-600 text-white shadow-lg`}>
        <FileImage className={iconDim} />
      </div>
    );
  }

  if (['.ts', '.tsx', '.js', '.jsx', '.json', '.py', '.html', '.css', '.md'].includes(item.ext)) {
    return (
      <div className={`${dim} flex items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-teal-600 text-white shadow-lg`}>
        <FileCode2 className={iconDim} />
      </div>
    );
  }

  if (['.xlsx', '.csv'].includes(item.ext)) {
    return (
      <div className={`${dim} flex items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-green-600 text-white shadow-lg`}>
        <FileSpreadsheet className={iconDim} />
      </div>
    );
  }

  if (item.isApp) {
    return (
      <div className={`${dim} flex items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-lg`}>
        <AppWindow className={iconDim} />
      </div>
    );
  }

  return (
    <div className={`${dim} flex items-center justify-center rounded-xl bg-gradient-to-br from-slate-500/80 to-slate-700/80 text-white shadow-lg ring-1 ring-white/15`}>
      <FileText className={iconDim} />
    </div>
  );
};
