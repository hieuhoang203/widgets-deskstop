import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AppWindow,
  Archive,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Home,
  Image,
  Keyboard,
  LayoutDashboard,
  LayoutGrid,
  List,
  Lock,
  Monitor,
  MoreHorizontal,
  PanelLeft,
  Pin,
  PinOff,
  RefreshCw,
  Scissors,
  Search,
  Settings,
  Sparkles,
  TableProperties,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppConfig,
  DesktopFilter,
  DesktopItem,
  FileTask,
  QuickLookData,
} from '../types';
import { getPlatformAPI } from '../services/platform';
import { formatBytes, matchesSmartQuery, stripDiacritics } from '../utils/search';
import { FileIcon } from '../components/FileIcon';
import { QuickLookModal } from '../components/QuickLookModal';

interface DesktopWidgetProps {
  config: AppConfig;
  compactDock?: boolean;
  onVisibleCountChange?: (count: number) => void;
  onUpdateConfig: (updater: (prev: AppConfig) => AppConfig) => void;
  onToast: (msg: string) => void;
  onAddTask: (task: FileTask) => void;
  onOpenShortcuts: () => void;
  onOpenQueue: () => void;
  onOpenSettings: () => void;
  onToggleEditMode: () => void;
}

interface RenameHistoryEntry {
  pairs: Array<{ oldPath: string; newPath: string }>;
}

export const DesktopWidget: React.FC<DesktopWidgetProps> = React.memo(({
  config,
  compactDock = false,
  onVisibleCountChange,
  onUpdateConfig,
  onToast,
  onAddTask,
  onOpenShortcuts,
  onOpenQueue,
  onOpenSettings,
  onToggleEditMode,
}) => {
  const api = useMemo(() => getPlatformAPI(), []);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const pathInputRef = useRef<HTMLInputElement>(null);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const titleBtnRef = useRef<HTMLButtonElement>(null);
  const wheelAnimRef = useRef<{ rafId: number; target: number | null }>({ rafId: 0, target: null });

  const [specialPaths, setSpecialPaths] = useState({
    desktop: 'C:\\Users\\Demo\\Desktop',
    home: 'C:\\Users\\Demo',
    downloads: 'C:\\Users\\Demo\\Downloads',
    documents: 'C:\\Users\\Demo\\Documents',
    pictures: 'C:\\Users\\Demo\\Pictures',
  });
  const [currentPath, setCurrentPath] = useState<string>('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [rawItems, setRawItems] = useState<DesktopItem[]>([]);
  const [recursiveItems, setRecursiveItems] = useState<DesktopItem[] | null>(null);
  const [loading, setLoading] = useState(false);

  const [filter, setFilter] = useState<DesktopFilter>('all');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [recursiveMode, setRecursiveMode] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pathBarOpen, setPathBarOpen] = useState(false);
  const [pathInput, setPathInput] = useState('');
  const [optionsOpen, setOptionsOpen] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [lastSelectedIdx, setLastSelectedIdx] = useState<number>(-1);
  const [clipboard, setClipboard] = useState<{ mode: 'copy' | 'move'; paths: string[] } | null>(
    null
  );

  // Rename state
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [batchRenameOpen, setBatchRenameOpen] = useState(false);
  const [batchPattern, setBatchPattern] = useState('{name} {n}');
  const [undoStack, setUndoStack] = useState<RenameHistoryEntry[]>([]);
  const [redoStack, setRedoStack] = useState<RenameHistoryEntry[]>([]);

  // Quick look, Manage Visible Apps modal (with full PC apps + 5/page pagination) & Right-click item context menu
  const [quickLook, setQuickLook] = useState<QuickLookData | null>(null);
  const [manageAppsOpen, setManageAppsOpen] = useState(false);
  const [manageFilter, setManageFilter] = useState('');
  const [manageScope, setManageScope] = useState<'all' | 'visible' | 'apps'>('all');
  const [managePage, setManagePage] = useState(1);
  const [installedApps, setInstalledApps] = useState<DesktopItem[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [dynamicIcons, setDynamicIcons] = useState<Record<string, string>>({});
  const [itemMenu, setItemMenu] = useState<{ item: DesktopItem; x: number; y: number } | null>(
    null
  );
  const [hoveredDockItem, setHoveredDockItem] = useState<{
    label: string;
    x: number;
    y: number;
  } | null>(null);

  // Rubber-band selection
  const [marquee, setMarquee] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
  const gridAreaRef = useRef<HTMLDivElement>(null);

  const loadDirectory = useCallback(
    async (targetPath: string, pushHistory = true) => {
      setLoading(true);
      const res = await api.listDir(targetPath, {
        showHidden: config.appearance.showHidden,
        showExtensions: config.appearance.showExtensions,
      });
      setRawItems(res.items);
      setRecursiveItems(null);
      setRecursiveMode(false);
      setCurrentPath(res.path);
      setSelectedIds(new Set());
      setLastSelectedIdx(-1);
      setLoading(false);

      if (pushHistory) {
        setHistory((prev) => {
          const sliced = prev.slice(0, historyIdx + 1);
          if (sliced[sliced.length - 1] === res.path) return sliced;
          return [...sliced, res.path];
        });
        setHistoryIdx((prev) => prev + 1);
      }
    },
    [api, config.appearance.showHidden, config.appearance.showExtensions, historyIdx]
  );

  useEffect(() => {
    api.getSpecialPaths().then((paths) => {
      setSpecialPaths(paths);
      loadDirectory(paths.desktop, true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lazily scan installed Start Menu apps ONLY when needed (user has pinned extra apps or opened Manage Apps)
  useEffect(() => {
    if (!manageAppsOpen && (config.general.extraAppPaths || []).length === 0) return;
    if (installedApps.length > 0 && !manageAppsOpen) return;
    if (manageAppsOpen) setManagePage(1);
    setLoadingApps(true);
    api.listInstalledApps().then((apps) => {
      setInstalledApps(apps);
      setLoadingApps(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manageAppsOpen, config.general.extraAppPaths?.length]);

  // Load real icons for pinned extra Start Menu apps shown on the Desktop widget
  useEffect(() => {
    const extras = config.general.extraAppPaths || [];
    const missing = extras.filter((p) => !dynamicIcons[p]);
    if (missing.length === 0) return;
    api.getIconsForPaths(missing).then((icons) => {
      if (Object.keys(icons).length > 0) {
        setDynamicIcons((prev) => ({ ...prev, ...icons }));
      }
    });
  }, [config.general.extraAppPaths, dynamicIcons, api]);

  // Auto-reload when user installs/adds/removes apps on Windows Desktop
  useEffect(() => {
    return api.onDesktopChanged(() => {
      if (currentPath === specialPaths.desktop || !currentPath) {
        loadDirectory(specialPaths.desktop, false);
      }
    });
  }, [api, currentPath, specialPaths.desktop, loadDirectory]);

  // Reload when showHidden or showExtensions changes
  useEffect(() => {
    if (currentPath) {
      loadDirectory(currentPath, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.appearance.showHidden, config.appearance.showExtensions]);

  // Recursive search trigger
  useEffect(() => {
    if (!recursiveMode || !searchQuery.trim() || !currentPath) {
      setRecursiveItems(null);
      return;
    }
    let cancelled = false;
    api.searchRecursive(currentPath, searchQuery.trim(), 300).then((items) => {
      if (!cancelled) setRecursiveItems(items);
    });
    return () => {
      cancelled = true;
    };
  }, [api, recursiveMode, searchQuery, currentPath]);

  // Filter + Hidden items + Extra pinned PC apps + Smart Search + Date Filter + Sort
  const hiddenSet = useMemo(
    () => new Set((config.general.hiddenItemPaths || []).map((p) => p.toLowerCase())),
    [config.general.hiddenItemPaths]
  );
  const extraSet = useMemo(
    () => new Set((config.general.extraAppPaths || []).map((p) => p.toLowerCase())),
    [config.general.extraAppPaths]
  );
  const desktopPathSet = useMemo(
    () => new Set(rawItems.map((i) => i.path.toLowerCase())),
    [rawItems]
  );

  // Merge Desktop items + user-selected Start Menu apps when viewing main Desktop
  const mergedDesktopSource = useMemo(() => {
    if (recursiveMode && recursiveItems) return recursiveItems;
    const isMainDesktop =
      !currentPath ||
      currentPath.toLowerCase() === specialPaths.desktop.toLowerCase();
    if (!isMainDesktop) return rawItems;

    const extras = installedApps
      .filter(
        (appItem) =>
          extraSet.has(appItem.path.toLowerCase()) &&
          !desktopPathSet.has(appItem.path.toLowerCase())
      )
      .map((appItem) => ({
        ...appItem,
        iconDataUrl: appItem.iconDataUrl || dynamicIcons[appItem.path],
      }));

    return [...rawItems, ...extras];
  }, [
    recursiveMode,
    recursiveItems,
    currentPath,
    specialPaths.desktop,
    rawItems,
    installedApps,
    extraSet,
    desktopPathSet,
    dynamicIcons,
  ]);

  const visibleItems = useMemo(() => {
    const source = mergedDesktopSource;
    const now = Date.now();
    const dateCutoff =
      config.general.dateFilter === 'today'
        ? now - 24 * 3600 * 1000
        : config.general.dateFilter === 'week'
        ? now - 7 * 24 * 3600 * 1000
        : config.general.dateFilter === 'month'
        ? now - 30 * 24 * 3600 * 1000
        : 0;

    const filtered = source.filter((item) => {
      if (hiddenSet.has(item.path.toLowerCase())) return false;
      if (filter === 'app' && !item.isApp) return false;
      if (filter === 'folder' && !item.isDir) return false;
      if (filter === 'file' && (item.isDir || item.isApp)) return false;
      if (filter === 'archive' && !item.isArchive) return false;
      if (dateCutoff > 0 && item.mtimeMs < dateCutoff) return false;
      if (searchQuery.trim() && !matchesSmartQuery(item, searchQuery)) return false;
      return true;
    });

    const dir = config.general.sortAsc ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
      switch (config.general.desktopSort) {
        case 'date':
          return (b.mtimeMs - a.mtimeMs) * dir;
        case 'size':
          return (b.size - a.size) * dir;
        case 'type':
          return a.ext.localeCompare(b.ext) * dir;
        default:
          return a.name.localeCompare(b.name, 'vi') * dir;
      }
    });
  }, [
    mergedDesktopSource,
    hiddenSet,
    filter,
    searchQuery,
    config.general.dateFilter,
    config.general.desktopSort,
    config.general.sortAsc,
  ]);

  // Combined catalog for Manage Visible Apps modal (ALL PC installed apps + Desktop folders/files)
  const manageCatalog = useMemo(() => {
    const map = new Map<string, DesktopItem & { fromDesktop: boolean }>();
    for (const it of rawItems) {
      map.set(it.path.toLowerCase(), {
        ...it,
        iconDataUrl: it.iconDataUrl || dynamicIcons[it.path],
        fromDesktop: true,
      });
    }
    for (const appItem of installedApps) {
      const k = appItem.path.toLowerCase();
      if (!map.has(k)) {
        map.set(k, {
          ...appItem,
          iconDataUrl: appItem.iconDataUrl || dynamicIcons[appItem.path],
          fromDesktop: false,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.displayName.localeCompare(b.displayName, 'vi')
    );
  }, [rawItems, installedApps, dynamicIcons]);

  const isItemShownOnWidget = useCallback(
    (it: DesktopItem & { fromDesktop: boolean }) => {
      const lower = it.path.toLowerCase();
      if (it.fromDesktop) return !hiddenSet.has(lower);
      return extraSet.has(lower);
    },
    [hiddenSet, extraSet]
  );

  const filteredManageItems = useMemo(() => {
    const q = stripDiacritics(manageFilter.trim());
    return manageCatalog.filter((it) => {
      if (manageScope === 'apps' && !it.isApp) return false;
      if (manageScope === 'visible' && !isItemShownOnWidget(it)) return false;
      if (q && !stripDiacritics(it.displayName).includes(q)) return false;
      return true;
    });
  }, [manageCatalog, manageFilter, manageScope, isItemShownOnWidget]);

  const MANAGE_PAGE_SIZE = 5;
  const totalManagePages = Math.max(1, Math.ceil(filteredManageItems.length / MANAGE_PAGE_SIZE));
  const safeManagePage = Math.min(managePage, totalManagePages);
  const pagedManageItems = useMemo(() => {
    const start = (safeManagePage - 1) * MANAGE_PAGE_SIZE;
    return filteredManageItems.slice(start, start + MANAGE_PAGE_SIZE);
  }, [filteredManageItems, safeManagePage]);

  // On-demand icon loading for the 5 items on the current modal page
  useEffect(() => {
    if (!manageAppsOpen) return;
    const missing = pagedManageItems
      .filter((it) => !it.iconDataUrl && !dynamicIcons[it.path])
      .map((it) => it.path);
    if (missing.length === 0) return;
    api.getIconsForPaths(missing).then((icons) => {
      if (Object.keys(icons).length > 0) {
        setDynamicIcons((prev) => ({ ...prev, ...icons }));
      }
    });
  }, [manageAppsOpen, pagedManageItems, dynamicIcons, api]);

  const selectedItems = useMemo(
    () => visibleItems.filter((i) => selectedIds.has(i.id)),
    [visibleItems, selectedIds]
  );

  useEffect(() => {
    onVisibleCountChange?.(visibleItems.length);
  }, [visibleItems.length, onVisibleCountChange]);

  const navigateBack = useCallback(() => {
    if (historyIdx > 0) {
      const nextIdx = historyIdx - 1;
      setHistoryIdx(nextIdx);
      loadDirectory(history[nextIdx], false);
    }
  }, [history, historyIdx, loadDirectory]);

  const navigateForward = useCallback(() => {
    if (historyIdx < history.length - 1) {
      const nextIdx = historyIdx + 1;
      setHistoryIdx(nextIdx);
      loadDirectory(history[nextIdx], false);
    }
  }, [history, historyIdx, loadDirectory]);

  const navigateUp = useCallback(() => {
    if (!currentPath || currentPath === 'THIS_PC') return;
    const normalized = currentPath.replace(/[\\/]+$/, '');
    const sepIdx = Math.max(normalized.lastIndexOf('\\'), normalized.lastIndexOf('/'));
    if (sepIdx <= 2) {
      loadDirectory('THIS_PC', true);
    } else {
      loadDirectory(normalized.slice(0, sepIdx), true);
    }
  }, [currentPath, loadDirectory]);

  const openItem = useCallback(
    async (item: DesktopItem) => {
      if (item.isDir) {
        loadDirectory(item.path, true);
      } else {
        await api.openItem(item.path);
        onToast(`Đang mở ${item.displayName}`);
      }
    },
    [api, loadDirectory, onToast]
  );

  const openQuickLook = useCallback(
    async (item: DesktopItem) => {
      const data = await api.readPreview(item.path);
      setQuickLook(data);
    },
    [api]
  );

  const togglePin = useCallback(() => {
    const dirsToPin = selectedItems.filter((i) => i.isDir).map((i) => i.path);
    if (selectedItems.length > 0 && dirsToPin.length === 0) {
      onToast('Chỉ có thể ghim thư mục (đã bỏ qua tệp)');
      return;
    }

    const targets = dirsToPin.length > 0 ? dirsToPin : currentPath && currentPath !== 'THIS_PC' ? [currentPath] : [];
    if (targets.length === 0) return;

    onUpdateConfig((prev) => {
      let nextPins = [...prev.general.pinnedFolders];
      if (dirsToPin.length === 0 && nextPins.includes(targets[0])) {
        nextPins = nextPins.filter((p) => p !== targets[0]);
        onToast('Đã bỏ ghim thư mục hiện tại');
      } else {
        for (const t of targets) {
          if (!nextPins.includes(t) && nextPins.length < 4) {
            nextPins.push(t);
          }
        }
        setSidebarOpen(true);
        onToast('Đã cập nhật thư mục ghim (tối đa 4)');
      }
      return { ...prev, general: { ...prev.general, pinnedFolders: nextPins } };
    });
  }, [selectedItems, currentPath, onUpdateConfig, onToast]);

  const commitSingleRename = async (item: DesktopItem) => {
    const trimmed = renameText.trim();
    setRenamingId(null);
    if (!trimmed || trimmed === item.name) return;
    const finalName = !item.isDir && item.ext && !trimmed.includes('.') ? `${trimmed}${item.ext}` : trimmed;
    const res = await api.renameItem(item.path, finalName);
    if (res.ok && res.newPath) {
      setUndoStack((s) => [...s.slice(-31), { pairs: [{ oldPath: item.path, newPath: res.newPath! }] }]);
      setRedoStack([]);
      onToast(`Đã đổi tên thành ${finalName}`);
      loadDirectory(currentPath, false);
    } else {
      onToast(res.error || 'Không thể đổi tên');
    }
  };

  const commitBatchRename = async () => {
    const pairs = selectedItems.map((item, idx) => {
      const base = item.isDir || !item.ext ? item.name : item.name.slice(0, -item.ext.length);
      const num = String(idx + 1).padStart(3, '0');
      const nextBase = batchPattern.replace(/\{name\}/g, base).replace(/\{n\}/g, num);
      return { oldPath: item.path, newName: `${nextBase}${item.ext}` };
    });
    const res = await api.batchRename(pairs);
    setBatchRenameOpen(false);
    if (res.renamed.length > 0) {
      setUndoStack((s) => [...s.slice(-31), { pairs: res.renamed }]);
      setRedoStack([]);
      onToast(`Đã đổi tên ${res.renamed.length} mục`);
      loadDirectory(currentPath, false);
    }
  };

  const undoRename = useCallback(async () => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    const reversePairs = last.pairs.map((p) => ({
      oldPath: p.newPath,
      newName: p.oldPath.split(/[\\/]/).pop() || '',
    }));
    const res = await api.batchRename(reversePairs);
    if (res.renamed.length > 0) {
      setUndoStack((s) => s.slice(0, -1));
      setRedoStack((s) => [...s, last]);
      onToast(`Đã hoàn tác đổi tên (${res.renamed.length} mục)`);
      loadDirectory(currentPath, false);
    }
  }, [undoStack, api, currentPath, loadDirectory, onToast]);

  const redoRename = useCallback(async () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    const pairs = next.pairs.map((p) => ({
      oldPath: p.oldPath,
      newName: p.newPath.split(/[\\/]/).pop() || '',
    }));
    const res = await api.batchRename(pairs);
    if (res.renamed.length > 0) {
      setRedoStack((s) => s.slice(0, -1));
      setUndoStack((s) => [...s, next]);
      onToast(`Đã làm lại đổi tên (${res.renamed.length} mục)`);
      loadDirectory(currentPath, false);
    }
  }, [redoStack, api, currentPath, loadDirectory, onToast]);

  const handleDelete = useCallback(
    async (permanent: boolean) => {
      if (selectedItems.length === 0) return;
      if (
        permanent &&
        !window.confirm(`Xóa vĩnh viễn ${selectedItems.length} mục? Thao tác này không thể hoàn tác.`)
      ) {
        return;
      }
      const paths = selectedItems.map((i) => i.path);
      const res = permanent ? await api.deletePermanent(paths) : await api.trashItems(paths);
      onAddTask({
        id: `del-${Date.now()}`,
        type: 'delete',
        label: `${permanent ? 'Xóa vĩnh viễn' : 'Đưa vào Thùng rác'} (${paths.length} mục)`,
        progress: 100,
        status: res.ok ? 'done' : 'error',
        detail: res.errors[0],
      });
      onToast(
        permanent
          ? `Đã xóa vĩnh viễn ${paths.length} mục`
          : `Đã chuyển ${paths.length} mục vào Thùng rác`
      );
      loadDirectory(currentPath, false);
    },
    [selectedItems, api, currentPath, loadDirectory, onAddTask, onToast]
  );

  const handlePaste = useCallback(async () => {
    if (!clipboard || !currentPath || currentPath === 'THIS_PC') return;
    const taskId = `paste-${Date.now()}`;
    onAddTask({
      id: taskId,
      type: clipboard.mode,
      label: `${clipboard.mode === 'copy' ? 'Sao chép' : 'Di chuyển'} ${clipboard.paths.length} mục`,
      progress: 50,
      status: 'running',
    });
    const res = await api.copyOrMove(clipboard.paths, currentPath, clipboard.mode);
    onAddTask({
      id: taskId,
      type: clipboard.mode,
      label: `${clipboard.mode === 'copy' ? 'Sao chép' : 'Di chuyển'} ${clipboard.paths.length} mục`,
      progress: 100,
      status: res.ok ? 'done' : 'error',
      detail: res.errors[0] || 'Đã đối chiếu an toàn',
    });
    if (clipboard.mode === 'move') setClipboard(null);
    onToast(`Đã dán ${res.copied.length} mục an toàn`);
    loadDirectory(currentPath, false);
  }, [clipboard, currentPath, api, onAddTask, onToast, loadDirectory]);

  // Keyboard shortcuts for Desktop Widget
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      if (e.key === 'F1') {
        e.preventDefault();
        onOpenShortcuts();
        return;
      }
      if (e.key === 'F4') {
        e.preventDefault();
        setOptionsOpen((v) => !v);
        return;
      }
      if (e.key === 'F5' && !e.ctrlKey) {
        e.preventDefault();
        loadDirectory(currentPath, false);
        onToast('Đã làm mới thư mục');
        return;
      }
      if (e.key === 'F8') {
        e.preventDefault();
        onOpenQueue();
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (e.shiftKey && searchQuery.trim()) {
          setRecursiveMode((v) => !v);
          onToast(!recursiveMode ? 'Đang tìm trong thư mục con...' : 'Đã thu gọn tìm kiếm');
        } else {
          setSearchOpen(true);
          setTimeout(() => {
            searchInputRef.current?.focus();
            searchInputRef.current?.select();
          }, 20);
        }
        return;
      }
      if (e.key === 'F3') {
        e.preventDefault();
        setSearchOpen(true);
        setTimeout(() => searchInputRef.current?.focus(), 20);
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarOpen((v) => !v);
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setPathInput(currentPath);
        setPathBarOpen(true);
        setTimeout(() => {
          pathInputRef.current?.focus();
          pathInputRef.current?.select();
        }, 20);
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'd' && !e.shiftKey) {
        e.preventDefault();
        togglePin();
        return;
      }
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (selectedItems.length > 0) {
          api.duplicateItems(selectedItems.map((i) => i.path)).then(() => {
            onToast(`Đã nhân bản ${selectedItems.length} mục`);
            loadDirectory(currentPath, false);
          });
        }
        return;
      }
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        api.createFolder(currentPath).then(() => {
          onToast('Đã tạo thư mục mới');
          loadDirectory(currentPath, false);
        });
        return;
      }
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        api.createTextFile(currentPath).then(() => {
          onToast('Đã tạo tệp văn bản mới');
          loadDirectory(currentPath, false);
        });
        return;
      }
      if (e.ctrlKey && e.shiftKey && ['2', '5', '6'].includes(e.key)) {
        e.preventDefault();
        const mode = e.key === '2' ? 'grid' : e.key === '5' ? 'list' : 'details';
        onUpdateConfig((p) => ({ ...p, general: { ...p.general, desktopViewMode: mode } }));
        return;
      }
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        navigateBack();
        return;
      }
      if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        navigateForward();
        return;
      }
      if (e.altKey && e.key === 'ArrowUp') {
        e.preventDefault();
        navigateUp();
        return;
      }

      if (isTyping) {
        if (e.key === 'Escape') {
          setSearchOpen(false);
          setSearchQuery('');
          setRecursiveMode(false);
          setPathBarOpen(false);
        }
        return;
      }

      // Single-key shortcuts when not typing
      if (!e.ctrlKey && !e.altKey && !e.metaKey) {
        if (e.key === '1') { setFilter('all'); return; }
        if (e.key === '2') { setFilter('app'); return; }
        if (e.key === '3') { setFilter('folder'); return; }
        if (e.key === '4') { setFilter('file'); return; }
        if (e.key.toLowerCase() === 'h') {
          loadDirectory(specialPaths.desktop, true);
          return;
        }
        if (e.key === 'Backspace') {
          navigateBack();
          return;
        }
        if (e.key === 'Escape') {
          setOptionsOpen(false);
          setSelectedIds(new Set());
          return;
        }
        if (e.key === 'F2' && selectedItems.length > 0) {
          e.preventDefault();
          if (selectedItems.length === 1) {
            setRenamingId(selectedItems[0].id);
            setRenameText(selectedItems[0].displayName);
          } else {
            setBatchRenameOpen(true);
          }
          return;
        }
        if (e.key === ' ' && selectedItems.length > 0) {
          e.preventDefault();
          openQuickLook(selectedItems[0]);
          return;
        }
        if (e.key === 'Enter' && selectedItems.length > 0) {
          e.preventDefault();
          openItem(selectedItems[0]);
          return;
        }
        if (e.key === 'Delete' && selectedItems.length > 0) {
          e.preventDefault();
          handleDelete(e.shiftKey);
          return;
        }
      }

      if (e.ctrlKey && e.key === 'Enter' && selectedItems.length > 0) {
        e.preventDefault();
        api.showInExplorer(selectedItems[0].path);
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelectedIds(new Set(visibleItems.map((i) => i.id)));
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'c') {
        if (selectedItems.length > 0) {
          e.preventDefault();
          if (e.shiftKey) {
            navigator.clipboard?.writeText(selectedItems.map((i) => i.path).join('\n'));
            onToast(`Đã sao chép ${selectedItems.length} đường dẫn`);
          } else {
            setClipboard({ mode: 'copy', paths: selectedItems.map((i) => i.path) });
            onToast(`Đã sao chép ${selectedItems.length} mục`);
          }
        }
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'x' && selectedItems.length > 0) {
        e.preventDefault();
        setClipboard({ mode: 'move', paths: selectedItems.map((i) => i.path) });
        onToast(`Đã cắt ${selectedItems.length} mục`);
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        handlePaste();
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undoRename();
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redoRename();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    api,
    currentPath,
    handleDelete,
    handlePaste,
    loadDirectory,
    navigateBack,
    navigateForward,
    navigateUp,
    onOpenQueue,
    onOpenShortcuts,
    onToast,
    onUpdateConfig,
    openItem,
    openQuickLook,
    recursiveMode,
    redoRename,
    searchQuery,
    selectedItems,
    specialPaths.desktop,
    togglePin,
    undoRename,
    visibleItems,
  ]);

  const removeItemFromWidget = useCallback(
    (item: DesktopItem) => {
      const lower = item.path.toLowerCase();
      onUpdateConfig((p) => {
        const curExtra = p.general.extraAppPaths || [];
        const isExtra = curExtra.some((x) => x.toLowerCase() === lower);
        if (isExtra) {
          return {
            ...p,
            general: {
              ...p.general,
              extraAppPaths: curExtra.filter((x) => x.toLowerCase() !== lower),
            },
          };
        }
        const curHidden = p.general.hiddenItemPaths || [];
        if (curHidden.some((x) => x.toLowerCase() === lower)) return p;
        return {
          ...p,
          general: {
            ...p.general,
            hiddenItemPaths: [...curHidden, item.path],
          },
        };
      });
      setSelectedIds((prev) => {
        if (!prev.has(item.id)) return prev;
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
      onToast(`Đã gỡ "${item.displayName}" khỏi widget`);
    },
    [onUpdateConfig, onToast]
  );

  // Clear selection automatically when switching to compact dock mode
  useEffect(() => {
    if (compactDock && selectedIds.size > 0) {
      setSelectedIds(new Set());
    }
  }, [compactDock, selectedIds.size]);

  // Smooth non-passive mouse-wheel horizontal scroll anywhere over the compact Desktop Dock
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !compactDock) return;

    const anim = wheelAnimRef.current;

    const step = () => {
      const el = gridAreaRef.current;
      if (!el || anim.target === null) {
        anim.rafId = 0;
        return;
      }
      const diff = anim.target - el.scrollLeft;
      if (Math.abs(diff) < 0.75) {
        el.scrollLeft = anim.target;
        anim.target = null;
        anim.rafId = 0;
        return;
      }
      el.scrollLeft += diff * 0.24;
      anim.rafId = requestAnimationFrame(step);
    };

    const onNativeWheel = (e: WheelEvent) => {
      const el = gridAreaRef.current;
      if (!el) return;
      const targetNode = e.target as HTMLElement | null;
      if (targetNode?.closest('[data-dock-sidebar="true"], [data-dock-popover="true"]')) {
        return;
      }
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 1) return;

      const raw = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (raw === 0) return;

      e.preventDefault();
      const px = e.deltaMode === 1 ? raw * 36 : e.deltaMode === 2 ? raw * el.clientWidth : raw;
      const base = anim.target !== null ? anim.target : el.scrollLeft;
      anim.target = Math.max(0, Math.min(maxScroll, base + px * 1.15));
      if (!anim.rafId) {
        anim.rafId = requestAnimationFrame(step);
      }
    };

    container.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => {
      container.removeEventListener('wheel', onNativeWheel);
      if (anim.rafId) {
        cancelAnimationFrame(anim.rafId);
        anim.rafId = 0;
      }
      anim.target = null;
    };
  }, [compactDock]);

  const handleItemClick = (item: DesktopItem, idx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    // In compact dock mode, single-click does nothing (no bottom action bar / sticky selection)
    if (compactDock) {
      setItemMenu(null);
      setMoreMenuOpen(false);
      return;
    }
    if (e.ctrlKey || e.metaKey) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (next.has(item.id)) next.delete(item.id);
        else next.add(item.id);
        return next;
      });
      setLastSelectedIdx(idx);
    } else if (e.shiftKey && lastSelectedIdx >= 0) {
      const start = Math.min(lastSelectedIdx, idx);
      const end = Math.max(lastSelectedIdx, idx);
      setSelectedIds(new Set(visibleItems.slice(start, end + 1).map((i) => i.id)));
    } else {
      setSelectedIds(new Set([item.id]));
      setLastSelectedIdx(idx);
    }
  };

  // Rubber-band marquee on empty space (expanded Explorer mode only)
  const handleGridMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (compactDock) return;
    if (e.button !== 0 || (e.target as HTMLElement).closest('[data-item-card="true"]')) return;
    const rect = gridAreaRef.current?.getBoundingClientRect();
    if (!rect) return;
    setSelectedIds(new Set());
    const x1 = e.clientX - rect.left;
    const y1 = e.clientY - rect.top;
    setMarquee({ x1, y1, x2: x1, y2: y1 });

    const onMove = (ev: MouseEvent) => {
      const x2 = ev.clientX - rect.left;
      const y2 = ev.clientY - rect.top;
      setMarquee({ x1, y1, x2, y2 });

      const left = Math.min(x1, x2) + rect.left;
      const right = Math.max(x1, x2) + rect.left;
      const top = Math.min(y1, y2) + rect.top;
      const bottom = Math.max(y1, y2) + rect.top;

      const cards = gridAreaRef.current?.querySelectorAll<HTMLElement>('[data-item-card="true"]');
      const next = new Set<string>();
      cards?.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.right >= left && r.left <= right && r.bottom >= top && r.top <= bottom) {
          const id = el.dataset.itemId;
          if (id) next.add(id);
        }
      });
      setSelectedIds(next);
    };

    const onUp = () => {
      setMarquee(null);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const folderTitle = useMemo(() => {
    if (!currentPath || currentPath === specialPaths.desktop) return 'Desktop';
    if (currentPath === 'THIS_PC') return 'This PC';
    return currentPath.split(/[\\/]/).filter(Boolean).pop() || currentPath;
  }, [currentPath, specialPaths.desktop]);

  const filterLabel =
    filter === 'app'
      ? 'ứng dụng'
      : filter === 'folder'
      ? 'thư mục'
      : filter === 'file'
      ? 'tệp'
      : filter === 'archive'
      ? 'tệp nén'
      : 'mục';

  const quickLookIdx = quickLook
    ? visibleItems.findIndex((i) => i.path === quickLook.path)
    : -1;

  return (
    <div ref={containerRef} className="relative flex h-full flex-col text-white">
      {/* Top Toolbar (Sleek minimal header matching reference design) */}
      <div
        onContextMenu={(e) => {
          e.preventDefault();
          setOptionsOpen((v) => !v);
        }}
        className="flex items-center justify-between gap-2 px-4 pt-2.5 pb-1"
      >
        {/* Left: Sidebar Toggle + Desktop Dropdown + Back/Home when inside subfolder */}
        <div data-no-drag="true" className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className={`flex h-7 w-7 items-center justify-center rounded-lg transition-transform duration-150 hover:scale-110 ${
              sidebarOpen ? 'bg-white/18 text-white' : 'text-white/70 hover:bg-white/12 hover:text-white'
            }`}
            title="Hiện/ẩn thanh bên (Ctrl+B)"
          >
            <PanelLeft className="h-4 w-4" />
          </button>

          {currentPath && currentPath !== specialPaths.desktop && (
            <>
              <button
                type="button"
                disabled={historyIdx <= 0}
                onClick={navigateBack}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-white/75 hover:bg-white/12 disabled:opacity-30"
                title="Quay lại (Alt+←)"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={navigateUp}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-white/75 hover:bg-white/12"
                title="Thư mục cha (Alt+↑)"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => loadDirectory(specialPaths.desktop, true)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-white/75 hover:bg-white/12"
                title="Về Desktop (H)"
              >
                <Home className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          {pathBarOpen ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (pathInput.trim()) loadDirectory(pathInput.trim(), true);
                setPathBarOpen(false);
              }}
              className="flex w-64 items-center rounded-xl bg-black/35 px-2.5 py-1 ring-1 ring-white/25"
            >
              <input
                ref={pathInputRef}
                value={pathInput}
                onChange={(e) => setPathInput(e.target.value)}
                onBlur={() => setPathBarOpen(false)}
                className="w-full bg-transparent font-mono text-[12px] text-white outline-none"
                placeholder="Nhập đường dẫn thư mục..."
              />
            </form>
          ) : (
            <button
              ref={titleBtnRef}
              type="button"
              onClick={() => {
                setMoreMenuOpen(false);
                setOptionsOpen((v) => !v);
              }}
              className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[14px] font-semibold text-white transition-transform duration-150 hover:scale-[1.03] hover:bg-white/10"
              title="Nhấp hoặc nhấn F4 để mở tùy chọn Desktop"
            >
              <span className="truncate">{folderTitle}</span>
              <ChevronDown className="h-3.5 w-3.5 text-white/60" />
            </button>
          )}
        </div>

        {/* Right: Quick Destination Icons (This PC, Downloads, Documents, Pictures, Recycle Bin) | Search | More (...) */}
        <div data-no-drag="true" className="relative flex items-center gap-1">
          <div className="flex items-center gap-0.5 rounded-full bg-black/25 px-1.5 py-0.5 ring-1 ring-white/8">
            {(
              [
                ['thispc', Monitor, 'Mở This PC'],
                ['downloads', Download, 'Mở Downloads'],
                ['documents', FolderOpen, 'Mở Documents'],
                ['pictures', Image, 'Mở Pictures'],
                ['recyclebin', Trash2, 'Mở Thùng rác'],
              ] as const
            ).map(([target, Icon, title]) => (
              <button
                key={target}
                type="button"
                onClick={() => {
                  api.openSpecialLocation(target);
                  onToast(title);
                }}
                title={title}
                className="flex h-7 w-7 items-center justify-center rounded-full text-white/75 transition-transform duration-150 hover:scale-115 hover:bg-white/14 hover:text-white"
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>

          <div className="mx-0.5 h-4 w-px bg-white/12" />

          <button
            type="button"
            onClick={() => {
              setSearchOpen((v) => !v);
              setTimeout(() => searchInputRef.current?.focus(), 20);
            }}
            className={`flex h-7 w-7 items-center justify-center rounded-lg transition-transform duration-150 hover:scale-110 ${
              searchOpen ? 'bg-white/20 text-white' : 'text-white/75 hover:bg-white/12 hover:text-white'
            }`}
            title="Tìm kiếm thông minh (Ctrl+F)"
          >
            <Search className="h-4 w-4" />
          </button>

          {/* More (...) Quick Menu — Portaled to body with full mouse capture so clicking always works */}
          <div className="relative">
            <button
              ref={moreBtnRef}
              type="button"
              onClick={() => {
                setOptionsOpen(false);
                setMoreMenuOpen((v) => !v);
              }}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-white/75 transition-transform duration-150 hover:scale-110 hover:bg-white/12 hover:text-white"
              title="Thêm tùy chọn (Chọn app, Chỉnh bố cục, Cài đặt)"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            {moreMenuOpen &&
              (() => {
                const btnRect = moreBtnRef.current?.getBoundingClientRect();
                const menuW = 216;
                const menuH = 220;
                const left = btnRect
                  ? Math.max(12, Math.min(window.innerWidth - menuW - 12, btnRect.right - menuW))
                  : Math.max(12, window.innerWidth - menuW - 24);
                const openUpward = compactDock || (btnRect ? btnRect.bottom + menuH > window.innerHeight - 16 : true);
                const top = btnRect
                  ? openUpward
                    ? Math.max(12, btnRect.top - menuH - 8)
                    : Math.min(window.innerHeight - menuH - 12, btnRect.bottom + 8)
                  : Math.max(12, window.innerHeight - menuH - 170);

                return createPortal(
                  <div
                    data-no-drag="true"
                    data-interactive-surface="true"
                    data-capture-all="true"
                    onClick={() => setMoreMenuOpen(false)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setMoreMenuOpen(false);
                    }}
                    className="fixed inset-0 z-[95]"
                  >
                    <div
                      onClick={(e) => e.stopPropagation()}
                      style={{ left, top, width: menuW }}
                      className="liquid-glass-strong fixed rounded-2xl p-1.5 text-[12px] text-white shadow-2xl"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setManageAppsOpen(true);
                          setMoreMenuOpen(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left font-medium hover:bg-white/15"
                      >
                        <Eye className="h-3.5 w-3.5" style={{ color: 'var(--glass-accent)' }} />
                        Chọn app hiển thị
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onToggleEditMode();
                          setMoreMenuOpen(false);
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left hover:bg-white/15"
                      >
                        <span className="flex items-center gap-2">
                          <LayoutDashboard className="h-3.5 w-3.5 text-sky-300" /> Chỉnh bố cục
                        </span>
                        <span className="text-[10px] text-white/45">Ctrl+E</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onOpenSettings();
                          setMoreMenuOpen(false);
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left hover:bg-white/15"
                      >
                        <span className="flex items-center gap-2">
                          <Settings className="h-3.5 w-3.5 text-white/75" /> Cài đặt
                        </span>
                        <span className="text-[10px] text-white/45">Ctrl+,</span>
                      </button>
                      <div className="my-1 h-px bg-white/10" />
                      <button
                        type="button"
                        onClick={() => {
                          onOpenShortcuts();
                          setMoreMenuOpen(false);
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left hover:bg-white/15"
                      >
                        <span className="flex items-center gap-2">
                          <Keyboard className="h-3.5 w-3.5 text-white/70" /> Phím tắt
                        </span>
                        <span className="text-[10px] text-white/45">F1</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onOpenQueue();
                          setMoreMenuOpen(false);
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left hover:bg-white/15"
                      >
                        <span className="flex items-center gap-2">
                          <RefreshCw className="h-3.5 w-3.5 text-white/70" /> Hàng đợi tệp
                        </span>
                        <span className="text-[10px] text-white/45">F8</span>
                      </button>
                    </div>
                  </div>,
                  document.body
                );
              })()}
          </div>
        </div>
      </div>

      {/* Smart Search Bar */}
      {searchOpen && (
        <div
          data-no-drag="true"
          className="flex items-center gap-2 border-b border-white/10 bg-black/20 px-4 py-2"
        >
          <Search className="h-4 w-4 text-emerald-300" />
          <input
            ref={searchInputRef}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder='Thử: bao cao -nhap ext:pdf · "bao cao" · size:>=1mb · *.jpg'
            className="flex-1 bg-transparent text-[13px] text-white placeholder-white/45 outline-none"
          />
          <button
            type="button"
            onClick={() => setRecursiveMode((v) => !v)}
            className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
              recursiveMode
                ? 'bg-emerald-400/30 text-emerald-100 ring-1 ring-emerald-300/40'
                : 'bg-white/10 text-white/70 hover:bg-white/20'
            }`}
            title="Tìm trong thư mục con (Ctrl+Shift+F)"
          >
            Thư mục con
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setRecursiveMode(false);
              setSearchOpen(false);
            }}
            className="rounded-lg p-1 text-white/65 hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* F4 Options Popover — Portaled to body with full mouse capture so every button responds immediately */}
      {optionsOpen &&
        (() => {
          const widgetRect = containerRef.current?.getBoundingClientRect();
          const titleRect = titleBtnRef.current?.getBoundingClientRect();
          const popW = 340;
          const popH = 290;
          const anchorX = widgetRect
            ? widgetRect.left + widgetRect.width / 2 - popW / 2
            : titleRect
            ? titleRect.left
            : (window.innerWidth - popW) / 2;
          const left = Math.max(12, Math.min(window.innerWidth - popW - 12, Math.round(anchorX)));
          const openUpward = compactDock || (widgetRect ? widgetRect.top > popH + 24 : true);
          const top = widgetRect
            ? openUpward
              ? Math.max(12, Math.round(widgetRect.top - popH - 10))
              : Math.min(window.innerHeight - popH - 12, Math.round(widgetRect.top + 48))
            : Math.max(12, Math.round((window.innerHeight - popH) / 2));

          return createPortal(
            <div
              data-no-drag="true"
              data-interactive-surface="true"
              data-capture-all="true"
              onClick={() => setOptionsOpen(false)}
              onContextMenu={(e) => {
                e.preventDefault();
                setOptionsOpen(false);
              }}
              className="fixed inset-0 z-[95]"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                style={{ left, top, width: popW }}
                className="liquid-glass-strong fixed rounded-2xl p-3 text-[12px] text-white shadow-2xl"
              >
                <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="font-bold text-emerald-200">Tùy chọn Desktop (F4)</span>
                  <button
                    type="button"
                    onClick={() => setOptionsOpen(false)}
                    className="text-white/60 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {/* View Mode */}
                  <div className="col-span-2 flex items-center justify-between">
                    <span className="text-white/75">Chế độ xem</span>
                    <div className="flex gap-1">
                      {(
                        [
                          ['grid', LayoutGrid, 'Lưới'],
                          ['list', List, 'Danh sách'],
                          ['details', TableProperties, 'Chi tiết'],
                        ] as const
                      ).map(([m, Icon, label]) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            onUpdateConfig((p) => ({
                              ...p,
                              general: { ...p.general, desktopViewMode: m },
                            }))
                          }
                          className={`flex items-center gap-1 rounded-lg px-2 py-1 ${
                            config.general.desktopViewMode === m
                              ? 'bg-white/25 font-semibold'
                              : 'bg-white/8 hover:bg-white/15'
                          }`}
                        >
                          <Icon className="h-3 w-3" /> {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Sort */}
                  <div className="col-span-2 flex items-center justify-between">
                    <span className="text-white/75">Sắp xếp</span>
                    <div className="flex gap-1">
                      {(
                        [
                          ['name', 'Tên'],
                          ['date', 'Ngày'],
                          ['size', 'Cỡ'],
                          ['type', 'Loại'],
                        ] as const
                      ).map(([s, label]) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() =>
                            onUpdateConfig((p) => ({
                              ...p,
                              general: {
                                ...p.general,
                                desktopSort: s,
                                sortAsc: p.general.desktopSort === s ? !p.general.sortAsc : true,
                              },
                            }))
                          }
                          className={`rounded-lg px-2 py-1 ${
                            config.general.desktopSort === s
                              ? 'bg-white/25 font-semibold'
                              : 'bg-white/8 hover:bg-white/15'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Toggles */}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateConfig((p) => ({
                        ...p,
                        appearance: { ...p.appearance, showExtensions: !p.appearance.showExtensions },
                      }))
                    }
                    className="rounded-xl bg-white/8 px-2.5 py-1.5 text-left hover:bg-white/18"
                  >
                    Đuôi tệp: <b>{config.appearance.showExtensions ? 'Hiện' : 'Ẩn'}</b>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateConfig((p) => ({
                        ...p,
                        appearance: { ...p.appearance, showHidden: !p.appearance.showHidden },
                      }))
                    }
                    className="rounded-xl bg-white/8 px-2.5 py-1.5 text-left hover:bg-white/18"
                  >
                    Tệp ẩn: <b>{config.appearance.showHidden ? 'Hiện' : 'Ẩn'}</b>
                  </button>

                  {/* Quick File Actions */}
                  <button
                    type="button"
                    onClick={() => {
                      api.createFolder(currentPath).then(() => loadDirectory(currentPath, false));
                      setOptionsOpen(false);
                    }}
                    className="flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-1.5 hover:bg-white/20"
                  >
                    <FolderPlus className="h-3.5 w-3.5 text-amber-300" /> Thư mục mới
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      api.createTextFile(currentPath).then(() => loadDirectory(currentPath, false));
                      setOptionsOpen(false);
                    }}
                    className="flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-1.5 hover:bg-white/20"
                  >
                    <FilePlus2 className="h-3.5 w-3.5 text-sky-300" /> Tệp .txt mới
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedItems.length > 0) {
                        api.zipItems(selectedItems.map((i) => i.path), currentPath).then((r) => {
                          onToast(r.ok ? 'Đã nén tệp ZIP an toàn' : r.error || 'Lỗi nén ZIP');
                          loadDirectory(currentPath, false);
                        });
                      } else {
                        onToast('Hãy chọn ít nhất 1 mục để nén ZIP');
                      }
                      setOptionsOpen(false);
                    }}
                    className="flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-1.5 hover:bg-white/20"
                  >
                    <Archive className="h-3.5 w-3.5 text-violet-300" /> Nén ZIP
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const zip = selectedItems.find((i) => i.ext === '.zip');
                      if (zip) {
                        api.unzipToFolder(zip.path).then((r) => {
                          onToast(r.ok ? 'Đã giải nén vào thư mục mới' : r.error || 'Lỗi giải nén');
                          loadDirectory(currentPath, false);
                        });
                      } else {
                        onToast('Chọn một tệp .zip để giải nén');
                      }
                      setOptionsOpen(false);
                    }}
                    className="flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-1.5 hover:bg-white/20"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-emerald-300" /> Giải nén ZIP
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOptionsOpen(false);
                      onOpenQueue();
                    }}
                    className="flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-1.5 hover:bg-white/20"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-cyan-300" /> Hàng đợi (F8)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOptionsOpen(false);
                      onOpenShortcuts();
                    }}
                    className="flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-1.5 hover:bg-white/20"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-200" /> Phím tắt (F1)
                  </button>
                </div>
              </div>
            </div>,
            document.body
          );
        })()}

      {/* Body: Optional Sidebar + Main Content */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {sidebarOpen && (
          <div
            data-no-drag="true"
            data-dock-sidebar="true"
            className="glass-scroll flex w-44 shrink-0 flex-col gap-1 overflow-y-auto border-r border-white/10 bg-black/15 p-2.5 text-[12px]"
          >
            <div className="px-2 py-1 text-[10px] font-semibold tracking-wider text-white/50 uppercase">
              Truy cập nhanh
            </div>
            {(
              [
                ['Desktop', specialPaths.desktop, Home],
                ['This PC', 'THIS_PC', HardDrive],
                ['Downloads', specialPaths.downloads, Folder],
                ['Documents', specialPaths.documents, Folder],
              ] as const
            ).map(([label, p, Icon]) => (
              <button
                key={label}
                type="button"
                onClick={() => loadDirectory(p, true)}
                className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-left transition ${
                  currentPath === p ? 'bg-white/20 font-semibold' : 'text-white/80 hover:bg-white/10'
                }`}
              >
                <Icon className="h-3.5 w-3.5 text-emerald-300" />
                <span className="truncate">{label}</span>
              </button>
            ))}

            <div className="mt-2 flex items-center justify-between px-2 py-1 text-[10px] font-semibold tracking-wider text-white/50 uppercase">
              <span>Đã ghim ({config.general.pinnedFolders.length}/4)</span>
              <button onClick={togglePin} title="Ghim thư mục hiện tại (Ctrl+D)" className="hover:text-white">
                <Pin className="h-3 w-3" />
              </button>
            </div>
            {config.general.pinnedFolders.length === 0 ? (
              <div className="px-2 py-1 text-[11px] text-white/40">
                Nhấn Ctrl+D để ghim thư mục
              </div>
            ) : (
              config.general.pinnedFolders.map((pinPath) => (
                <div
                  key={pinPath}
                  className="group flex items-center justify-between rounded-xl px-2 py-1.5 hover:bg-white/10"
                >
                  <button
                    type="button"
                    onClick={() => loadDirectory(pinPath, true)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left text-white/85"
                  >
                    <Folder className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <span className="truncate">{pinPath.split(/[\\/]/).pop() || pinPath}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateConfig((p) => ({
                        ...p,
                        general: {
                          ...p.general,
                          pinnedFolders: p.general.pinnedFolders.filter((x) => x !== pinPath),
                        },
                      }))
                    }
                    className="opacity-0 transition group-hover:opacity-100 text-white/50 hover:text-rose-300"
                    title="Bỏ ghim"
                  >
                    <PinOff className="h-3 w-3" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* File Area (Horizontal Dock Strip when compactDock, Grid/List when expanded) */}
        <div
          ref={gridAreaRef}
          data-no-drag="true"
          onMouseDown={handleGridMouseDown}
          onClick={() => {
            setItemMenu(null);
            setMoreMenuOpen(false);
          }}
          onScroll={() => setHoveredDockItem(null)}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
          }}
          onDrop={async (e) => {
            e.preventDefault();
            const droppedFiles = Array.from(e.dataTransfer.files || [])
              .map((f) => (f as File & { path?: string }).path)
              .filter((p): p is string => Boolean(p));
            if (droppedFiles.length > 0 && currentPath && currentPath !== 'THIS_PC') {
              const res = await api.copyOrMove(droppedFiles, currentPath, 'copy');
              onToast(`Đã sao chép ${res.copied.length} mục vào ${folderTitle}`);
              loadDirectory(currentPath, false);
            }
          }}
          className={`relative flex-1 ${
            compactDock && config.general.desktopViewMode === 'grid'
              ? 'dock-scroll overflow-x-auto overflow-y-hidden pt-1 pb-2'
              : 'glass-scroll overflow-y-auto px-4 py-2'
          }`}
        >
          {/* Rubber-band rectangle */}
          {marquee && (
            <div
              className="pointer-events-none absolute z-30 rounded-md border border-emerald-300/80 bg-emerald-300/20"
              style={{
                left: Math.min(marquee.x1, marquee.x2),
                top: Math.min(marquee.y1, marquee.y2),
                width: Math.abs(marquee.x2 - marquee.x1),
                height: Math.abs(marquee.y2 - marquee.y1),
              }}
            />
          )}

          {loading ? (
            <div className="flex h-40 items-center justify-center text-[13px] text-white/65">
              Đang tải thư mục...
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="flex h-44 flex-col items-center justify-center gap-2 text-white/60">
              <Search className="h-7 w-7 opacity-60" />
              <div className="text-[13px]">
                {searchQuery ? 'Không tìm thấy mục phù hợp' : 'Thư mục trống'}
              </div>
            </div>
          ) : config.general.desktopViewMode === 'grid' ? (
            <div
              className={
                compactDock
                  ? 'flex h-full w-max min-w-full items-center justify-evenly gap-3 px-4'
                  : 'grid gap-2.5'
              }
              style={
                compactDock
                  ? undefined
                  : {
                      gridTemplateColumns: `repeat(${
                        config.appearance.autoGrid ? 'auto-fill' : config.appearance.desktopCols
                      }, minmax(84px, 1fr))`,
                    }
              }
            >
              {visibleItems.map((item, idx) => {
                const selected = selectedIds.has(item.id);
                const label = searchQuery.trim() ? item.name : item.displayName;
                return (
                  <div
                    key={item.id}
                    data-item-card="true"
                    data-item-id={item.id}
                    onMouseEnter={(e) => {
                      if (!compactDock || renamingId === item.id) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      setHoveredDockItem({
                        label,
                        x: rect.left + rect.width / 2,
                        y: rect.top,
                      });
                    }}
                    onMouseLeave={() => {
                      if (compactDock) setHoveredDockItem(null);
                    }}
                    onClick={(e) => {
                      setHoveredDockItem(null);
                      handleItemClick(item, idx, e);
                    }}
                    onDoubleClick={() => {
                      setHoveredDockItem(null);
                      openItem(item);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setHoveredDockItem(null);
                      if (!selectedIds.has(item.id)) {
                        setSelectedIds(new Set([item.id]));
                        setLastSelectedIdx(idx);
                      }
                      setItemMenu({ item, x: e.clientX, y: e.clientY });
                    }}
                    className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl text-center transition-all duration-200 ease-out hover:z-10 ${
                      compactDock
                        ? 'h-[68px] w-[68px] shrink-0 p-2 hover:scale-[1.12]'
                        : 'gap-1.5 px-2 py-2 hover:scale-[1.07]'
                    } ${
                      !compactDock && selected
                        ? 'bg-white/20 ring-1 ring-white/45'
                        : 'hover:bg-white/12'
                    }`}
                  >
                    {/* Hover top-right X button to quickly remove/hide item from widget */}
                    {renamingId !== item.id && (
                      <button
                        type="button"
                        data-no-drag="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          setHoveredDockItem(null);
                          removeItemFromWidget(item);
                        }}
                        onDoubleClick={(e) => e.stopPropagation()}
                        title={`Gỡ "${item.displayName}" khỏi widget`}
                        className="absolute top-0.5 right-0.5 z-20 flex h-4 w-4 items-center justify-center rounded-full bg-slate-900/85 text-white/80 opacity-0 ring-1 ring-white/20 transition-all duration-150 group-hover:opacity-100 hover:scale-110 hover:bg-rose-500 hover:text-white"
                      >
                        <X className="h-2.5 w-2.5 stroke-[2.75]" />
                      </button>
                    )}

                    <div className="transition-transform duration-200">
                      <FileIcon item={item} size={compactDock ? 'lg' : 'md'} />
                    </div>
                    {renamingId === item.id ? (
                      <input
                        autoFocus
                        value={renameText}
                        onChange={(e) => setRenameText(e.target.value)}
                        onBlur={() => commitSingleRename(item)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitSingleRename(item);
                          if (e.key === 'Escape') setRenamingId(null);
                        }}
                        className="mt-1 w-full rounded bg-black/60 px-1 py-0.5 text-center text-[11px] text-white outline-none ring-1 ring-emerald-300"
                      />
                    ) : !compactDock ? (
                      <span className="line-clamp-2 w-full break-words text-[11px] font-medium leading-tight text-white/85">
                        {label}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              {visibleItems.map((item, idx) => {
                const selected = selectedIds.has(item.id);
                return (
                  <div
                    key={item.id}
                    data-item-card="true"
                    data-item-id={item.id}
                    onClick={(e) => handleItemClick(item, idx, e)}
                    onDoubleClick={() => openItem(item)}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-1.5 text-[12.5px] transition-all duration-150 ease-out hover:scale-[1.015] ${
                      selected ? 'bg-white/22 ring-1 ring-white/45' : 'hover:bg-white/12'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FileIcon item={item} size="sm" />
                      <span className="truncate font-medium">
                        {searchQuery.trim() ? item.name : item.displayName}
                      </span>
                    </div>
                    {config.general.desktopViewMode === 'details' && (
                      <div className="flex shrink-0 items-center gap-5 font-mono text-[11px] text-white/60">
                        <span className="w-16 text-right">
                          {item.isDir ? 'Thư mục' : formatBytes(item.size)}
                        </span>
                        <span className="w-28 text-right">
                          {new Date(item.mtimeMs).toLocaleDateString('vi-VN')}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Selection Action Bar (only in expanded Explorer mode, with explicit X close button) */}
      {!compactDock && selectedItems.length > 0 && (
        <div
          data-no-drag="true"
          className="flex items-center justify-between border-t border-white/12 bg-black/22 px-4 py-1.5 text-[11.5px]"
        >
          <span className="text-white/80">
            Đã chọn <b>{selectedItems.length}</b> mục
          </span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => openQuickLook(selectedItems[0])}
              className="rounded-lg bg-white/12 px-2 py-1 hover:bg-white/22"
            >
              Xem nhanh (Space)
            </button>
            <button
              onClick={() => {
                setClipboard({ mode: 'copy', paths: selectedItems.map((i) => i.path) });
                onToast(`Đã sao chép ${selectedItems.length} mục`);
              }}
              className="flex items-center gap-1 rounded-lg bg-white/12 px-2 py-1 hover:bg-white/22"
            >
              <Copy className="h-3 w-3" /> Sao chép
            </button>
            <button
              onClick={() => {
                setClipboard({ mode: 'move', paths: selectedItems.map((i) => i.path) });
                onToast(`Đã cắt ${selectedItems.length} mục`);
              }}
              className="flex items-center gap-1 rounded-lg bg-white/12 px-2 py-1 hover:bg-white/22"
            >
              <Scissors className="h-3 w-3" /> Cắt
            </button>
            <button
              onClick={() => handleDelete(false)}
              className="flex items-center gap-1 rounded-lg bg-rose-500/30 px-2 py-1 text-rose-100 hover:bg-rose-500/50"
            >
              <Trash2 className="h-3 w-3" /> Xóa
            </button>
            <button
              onClick={() => setSelectedIds(new Set())}
              title="Bỏ chọn (Esc)"
              className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/10 text-white/75 hover:bg-white/25 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Batch Rename Modal (F2 on multiple items) — Portaled to body so widget transform never clips it */}
      {batchRenameOpen &&
        createPortal(
          <div
            data-no-drag="true"
            data-interactive-surface="true"
            data-capture-all="true"
            className="fixed inset-0 z-[96] flex items-center justify-center bg-black/55 p-4 backdrop-blur-md"
            onClick={() => setBatchRenameOpen(false)}
          >
            <div
              className="liquid-glass-strong w-full max-w-md rounded-3xl p-5 text-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[15px] font-bold">Đổi tên hàng loạt ({selectedItems.length} mục)</h3>
                <button onClick={() => setBatchRenameOpen(false)}>
                  <X className="h-4 w-4 text-white/70" />
                </button>
              </div>
              <label className="mb-1 block text-[12px] text-white/75">
                Mẫu tên (dùng <code>{'{n}'}</code> cho số thứ tự, <code>{'{name}'}</code> cho tên cũ)
              </label>
              <input
                value={batchPattern}
                onChange={(e) => setBatchPattern(e.target.value)}
                className="mb-3 w-full rounded-xl bg-black/35 px-3 py-2 text-[13px] text-white outline-none ring-1 ring-white/20 focus:ring-emerald-300"
                placeholder="Ví dụ: Ảnh {n}"
              />
              <div className="glass-scroll mb-4 max-h-40 space-y-1 overflow-y-auto rounded-xl bg-black/25 p-2.5 text-[11.5px]">
                {selectedItems.slice(0, 100).map((it, i) => {
                  const base = it.isDir || !it.ext ? it.name : it.name.slice(0, -it.ext.length);
                  const preview =
                    batchPattern
                      .replace(/\{name\}/g, base)
                      .replace(/\{n\}/g, String(i + 1).padStart(3, '0')) + it.ext;
                  return (
                    <div key={it.id} className="flex justify-between gap-2 text-white/80">
                      <span className="truncate opacity-60">{it.name}</span>
                      <span className="truncate font-semibold text-emerald-200">→ {preview}</span>
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setBatchRenameOpen(false)}
                  className="rounded-xl bg-white/10 px-4 py-1.5 text-[12px] hover:bg-white/20"
                >
                  Hủy
                </button>
                <button
                  onClick={commitBatchRename}
                  className="rounded-xl bg-white px-4 py-1.5 text-[12px] font-bold text-slate-900 hover:bg-emerald-100"
                >
                  Áp dụng
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Right-click Item Context Menu — Portaled to body */}
      {itemMenu &&
        createPortal(
          <div
            data-no-drag="true"
            data-interactive-surface="true"
            data-capture-all="true"
            onClick={() => setItemMenu(null)}
            onContextMenu={(e) => {
              e.preventDefault();
              setItemMenu(null);
            }}
            className="fixed inset-0 z-[95]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                left: Math.min(itemMenu.x, window.innerWidth - 220),
                top: Math.max(12, Math.min(itemMenu.y, window.innerHeight - 330)),
              }}
              className="liquid-glass-strong fixed w-52 rounded-2xl p-1.5 text-[12px] text-white shadow-2xl"
            >
              <button
                onClick={() => {
                  openItem(itemMenu.item);
                  setItemMenu(null);
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left font-semibold hover:bg-white/18"
              >
                <span>Mở</span>
                <span className="text-[10px] text-white/50">Enter</span>
              </button>
              <button
                onClick={() => {
                  openQuickLook(itemMenu.item);
                  setItemMenu(null);
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left hover:bg-white/18"
              >
                <span>Xem nhanh</span>
                <span className="text-[10px] text-white/50">Space</span>
              </button>
              <button
                onClick={() => {
                  api.showInExplorer(itemMenu.item.path);
                  setItemMenu(null);
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left hover:bg-white/18"
              >
                <span>Mở trong Explorer</span>
                <span className="text-[10px] text-white/50">Ctrl+Enter</span>
              </button>
              <div className="my-1 h-px bg-white/10" />
              <button
                onClick={() => {
                  setClipboard({ mode: 'copy', paths: selectedItems.map((i) => i.path) });
                  onToast(`Đã sao chép ${selectedItems.length} mục`);
                  setItemMenu(null);
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left hover:bg-white/18"
              >
                <span>Sao chép</span>
                <span className="text-[10px] text-white/50">Ctrl+C</span>
              </button>
              <button
                onClick={() => {
                  setClipboard({ mode: 'move', paths: selectedItems.map((i) => i.path) });
                  onToast(`Đã cắt ${selectedItems.length} mục`);
                  setItemMenu(null);
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left hover:bg-white/18"
              >
                <span>Cắt</span>
                <span className="text-[10px] text-white/50">Ctrl+X</span>
              </button>
              <button
                onClick={() => {
                  if (selectedItems.length > 1) {
                    setBatchRenameOpen(true);
                  } else {
                    setRenamingId(itemMenu.item.id);
                    setRenameText(itemMenu.item.displayName);
                  }
                  setItemMenu(null);
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left hover:bg-white/18"
              >
                <span>Đổi tên</span>
                <span className="text-[10px] text-white/50">F2</span>
              </button>
              <button
                onClick={() => {
                  api.duplicateItems(selectedItems.map((i) => i.path)).then(() => {
                    onToast(`Đã nhân bản ${selectedItems.length} mục`);
                    loadDirectory(currentPath, false);
                  });
                  setItemMenu(null);
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left hover:bg-white/18"
              >
                <span>Nhân bản</span>
                <span className="text-[10px] text-white/50">Ctrl+Shift+D</span>
              </button>
              {itemMenu.item.isDir && (
                <button
                  onClick={() => {
                    togglePin();
                    setItemMenu(null);
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left hover:bg-white/18"
                >
                  <span>Ghim vào thanh bên</span>
                  <span className="text-[10px] text-white/50">Ctrl+D</span>
                </button>
              )}
              <div className="my-1 h-px bg-white/10" />
              <button
                onClick={() => {
                  const targetPath = itemMenu.item.path;
                  onUpdateConfig((p) => {
                    const list = p.general.hiddenItemPaths || [];
                    if (list.includes(targetPath)) return p;
                    return {
                      ...p,
                      general: { ...p.general, hiddenItemPaths: [...list, targetPath] },
                    };
                  });
                  onToast(`Đã ẩn "${itemMenu.item.displayName}" khỏi Desktop Widget`);
                  setItemMenu(null);
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left text-amber-200 hover:bg-white/18"
              >
                <span>Ẩn khỏi widget này</span>
                <EyeOff className="h-3.5 w-3.5 opacity-75" />
              </button>
              <button
                onClick={() => {
                  handleDelete(false);
                  setItemMenu(null);
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left text-rose-200 hover:bg-rose-500/35"
              >
                <span>Xóa vào Thùng rác</span>
                <span className="text-[10px] text-rose-200/70">Del</span>
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* Manage Visible Apps / Items Modal — Full PC Apps + 5 apps per page pagination */}
      {manageAppsOpen &&
        createPortal(
          <div
            data-no-drag="true"
            data-interactive-surface="true"
            data-capture-all="true"
            className="fixed inset-0 z-[96] flex items-center justify-center bg-black/55 p-6 backdrop-blur-md"
            onClick={() => setManageAppsOpen(false)}
          >
            <div
              className="liquid-glass-strong flex w-full max-w-[540px] flex-col overflow-hidden rounded-3xl text-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-white/12 px-5 py-4">
                <div>
                  <h3 className="text-[16px] font-bold">Chọn App & Mục hiển thị</h3>
                  <p className="text-[11.5px] text-white/60">
                    Đầy đủ ứng dụng trên máy tính ({manageCatalog.length} mục) · 5 mục / trang
                  </p>
                </div>
                <button
                  onClick={() => setManageAppsOpen(false)}
                  className="rounded-lg p-1.5 hover:bg-white/15"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Search + Scope Tabs */}
              <div className="flex flex-col gap-2.5 border-b border-white/10 bg-black/20 px-5 py-3">
                <div className="flex items-center gap-2 rounded-xl bg-black/25 px-3 py-1.5 ring-1 ring-white/10">
                  <Search className="h-4 w-4 text-white/60" />
                  <input
                    value={manageFilter}
                    onChange={(e) => {
                      setManageFilter(e.target.value);
                      setManagePage(1);
                    }}
                    placeholder="Tìm ứng dụng trên máy tính (VS Code, Spotify, Chrome...)"
                    className="flex-1 bg-transparent text-[12.5px] text-white placeholder-white/45 outline-none"
                  />
                  {manageFilter && (
                    <button
                      onClick={() => {
                        setManageFilter('');
                        setManagePage(1);
                      }}
                      className="text-white/50 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 text-[11.5px]">
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        ['all', `Tất cả (${manageCatalog.length})`],
                        ['apps', `Ứng dụng (${manageCatalog.filter((x) => x.isApp).length})`],
                        [
                          'visible',
                          `Đang hiện (${manageCatalog.filter((x) => isItemShownOnWidget(x)).length})`,
                        ],
                      ] as const
                    ).map(([sc, lbl]) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => {
                          setManageScope(sc);
                          setManagePage(1);
                        }}
                        className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                          manageScope === sc
                            ? 'bg-white text-slate-900 shadow'
                            : 'bg-white/10 text-white/75 hover:bg-white/18 hover:text-white'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Paginated List (Exact 5 items per page) */}
              <div className="min-h-[304px] space-y-1.5 p-4 text-[12.5px]">
                {loadingApps && manageCatalog.length === 0 ? (
                  <div className="flex h-[270px] items-center justify-center text-white/60">
                    Đang quét ứng dụng trên máy tính...
                  </div>
                ) : pagedManageItems.length === 0 ? (
                  <div className="flex h-[270px] items-center justify-center text-white/55">
                    Không tìm thấy ứng dụng phù hợp
                  </div>
                ) : (
                  pagedManageItems.map((it) => {
                    const isVisible = isItemShownOnWidget(it);
                    return (
                      <label
                        key={it.id}
                        className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 transition ${
                          isVisible
                            ? 'bg-white/12 ring-1 ring-white/15 hover:bg-white/18'
                            : 'bg-black/22 opacity-70 hover:bg-white/8 hover:opacity-100'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <FileIcon item={it} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate font-semibold">{it.displayName}</div>
                            <div className="text-[10.5px] text-white/55">
                              {it.fromDesktop ? 'Desktop' : 'Start Menu'} ·{' '}
                              {it.isApp ? 'Ứng dụng' : it.isDir ? 'Thư mục' : it.ext || 'Tệp'}
                            </div>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={isVisible}
                          onChange={() => {
                            const lower = it.path.toLowerCase();
                            onUpdateConfig((p) => {
                              if (it.fromDesktop) {
                                const cur = p.general.hiddenItemPaths || [];
                                const isHidden = cur.some((x) => x.toLowerCase() === lower);
                                const next = isHidden
                                  ? cur.filter((x) => x.toLowerCase() !== lower)
                                  : [...cur, it.path];
                                return { ...p, general: { ...p.general, hiddenItemPaths: next } };
                              } else {
                                const cur = p.general.extraAppPaths || [];
                                const isAdded = cur.some((x) => x.toLowerCase() === lower);
                                const next = isAdded
                                  ? cur.filter((x) => x.toLowerCase() !== lower)
                                  : [...cur, it.path];
                                return { ...p, general: { ...p.general, extraAppPaths: next } };
                              }
                            });
                          }}
                          className="h-4 w-4 accent-[var(--glass-accent)]"
                        />
                      </label>
                    );
                  })
                )}
              </div>

              {/* Pagination + Done Footer */}
              <div className="flex items-center justify-between border-t border-white/12 bg-black/20 px-5 py-3 text-[12px]">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeManagePage <= 1}
                    onClick={() => setManagePage((p) => Math.max(1, p - 1))}
                    className="flex h-8 items-center gap-1 rounded-xl bg-white/10 px-2.5 font-medium transition hover:bg-white/20 disabled:opacity-30"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Trước
                  </button>
                  <span className="px-2 font-mono text-[11.5px] text-white/80">
                    Trang <b>{safeManagePage}</b> / {totalManagePages}
                  </span>
                  <button
                    type="button"
                    disabled={safeManagePage >= totalManagePages}
                    onClick={() => setManagePage((p) => Math.min(totalManagePages, p + 1))}
                    className="flex h-8 items-center gap-1 rounded-xl bg-white/10 px-2.5 font-medium transition hover:bg-white/20 disabled:opacity-30"
                  >
                    Sau <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  onClick={() => setManageAppsOpen(false)}
                  className="rounded-xl bg-white px-5 py-1.5 font-bold text-slate-900 shadow hover:bg-white/90"
                >
                  Xong
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Floating Hover Tooltip showing full app name above dock icon (portaled to body) */}
      {compactDock &&
        hoveredDockItem &&
        !moreMenuOpen &&
        !optionsOpen &&
        !itemMenu &&
        !manageAppsOpen &&
        createPortal(
          <div
            style={{
              left: Math.max(80, Math.min(window.innerWidth - 80, hoveredDockItem.x)),
              top: Math.max(12, hoveredDockItem.y - 12),
              transform: 'translate(-50%, -100%)',
            }}
            className="liquid-glass-strong pointer-events-none fixed z-[97] max-w-[260px] truncate rounded-full px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-xl"
          >
            {hoveredDockItem.label}
          </div>,
          document.body
        )}

      {/* Quick Look Modal */}
      <QuickLookModal
        data={quickLook}
        onClose={() => setQuickLook(null)}
        onPrev={() => {
          if (quickLookIdx > 0) openQuickLook(visibleItems[quickLookIdx - 1]);
        }}
        onNext={() => {
          if (quickLookIdx >= 0 && quickLookIdx < visibleItems.length - 1) {
            openQuickLook(visibleItems[quickLookIdx + 1]);
          }
        }}
        onOpen={(p) => api.openItem(p)}
      />
    </div>
  );
});
