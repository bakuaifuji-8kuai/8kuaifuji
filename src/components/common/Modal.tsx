import { ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface ModalProps {
  open: boolean;
  title?: string;
  onClose?: () => void;
  children: ReactNode;
  width?: string;
  size?: string;
  footer?: ReactNode;
  maskClosable?: boolean;
  zIndex?: string;
  [key: string]: any;
}

export default function Modal({
  open,
  title,
  onClose,
  children,
  width = 'max-w-[1200px]',
  size,
  footer,
  maskClosable = true,
  zIndex = 'z-50',
  ..._rest
}: ModalProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const showTimer = useRef<number | null>(null);
  const hideTimer = useRef<number | null>(null);

  const sizeToWidth: Record<string, string> = {
    sm: 'max-w-[420px]',
    md: 'max-w-[600px]',
    lg: 'max-w-[900px]',
    xl: 'max-w-[1200px]',
    full: 'max-w-full mx-4',
  };
  const effectiveWidth = size ? (sizeToWidth[size] || `max-w-[${size}]`) : width;

  useEffect(() => {
    // 清理上一次可能残留的定时器
    if (showTimer.current !== null) { cancelAnimationFrame(showTimer.current); showTimer.current = null; }
    if (hideTimer.current !== null) { clearTimeout(hideTimer.current); hideTimer.current = null; }

    if (open) {
      // 立即挂载，下一帧开始进入动画（足够稳定，避免 StrictMode 双执行 + 双 rAF 嵌套打架）
      setIsMounted(true);
      document.body.style.overflow = 'hidden';
      showTimer.current = requestAnimationFrame(() => {
        setIsVisible(true);
      });
    } else {
      setIsVisible(false);
      document.body.style.overflow = '';
      hideTimer.current = window.setTimeout(() => {
        setIsMounted(false);
        hideTimer.current = null;
      }, 200);
    }

    return () => {
      if (showTimer.current !== null) { cancelAnimationFrame(showTimer.current); showTimer.current = null; }
      if (hideTimer.current !== null) { clearTimeout(hideTimer.current); hideTimer.current = null; }
      document.body.style.overflow = '';
    };
  }, [open]);

  if (!isMounted) return null;

  // createPortal 渲染到 body：弹框脱离页面 DOM 树。
  // 修复：页面任意祖先带 transform（如 Card hover:-translate-y-0.5）时，position:fixed 会降级为
  // 相对该祖先定位（CSS 规范 transform 创建 containing block），弹框不再相对视口居中——
  // 长表单弹框底部（含按钮区）被推到视口外且无法滚动查看。portal 后 fixed 永远相对视口。
  return createPortal(
    <div className={`fixed inset-0 ${zIndex} flex items-center justify-center p-4`}>
      <div
        className={`absolute inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity duration-200 ease-out ${
          isVisible ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={() => maskClosable && onClose?.()}
      />
      <div
        className={`relative bg-white rounded-xl shadow-2xl border border-slate-100 w-full ${effectiveWidth} max-h-[90vh] flex flex-col transition-all duration-200 ease-out ${
          isVisible ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
        }`}
      >
        {title && (
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
            <h3 className="text-base font-semibold text-slate-800">{title}</h3>
            <button
              onClick={onClose}
              className="w-8 h-8 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors duration-150 text-xl leading-none"
            >
              ×
            </button>
          </div>
        )}
        {/* scrollbar-gutter: stable —— 滚动条轨道空间始终预留：内容高度在 max-h 临界波动时滚动条出现/消失不再压缩内容宽度，
            避免长文本重排换行引起整框跳动（Windows 经典滚动条场景，付款申请等长表单弹框高发） */}
        <div className="flex-1 overflow-y-auto p-8" style={{ scrollbarGutter: 'stable' }}>{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-100">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
