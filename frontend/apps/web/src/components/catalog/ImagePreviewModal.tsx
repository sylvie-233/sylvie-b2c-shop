'use client';

import { useCallback, useEffect } from 'react';
import { Button, Icon, Modal } from '@sylvie/ui';

export interface ImagePreviewModalProps {
  images: string[];
  /** 当前查看下标；null 表示关闭 */
  index: number | null;
  onClose: () => void;
  onIndexChange?: (index: number) => void;
}

/**
 * 评价/追评图片预览弹窗：支持左右切换与键盘方向键，Esc 关闭由 Modal 统一处理。
 */
export function ImagePreviewModal({
  images,
  index,
  onClose,
  onIndexChange,
}: ImagePreviewModalProps) {
  const open = index !== null && images.length > 0;
  const safeIndex =
    index !== null && images.length > 0 ? Math.min(Math.max(0, index), images.length - 1) : 0;
  const current = open ? images[safeIndex] : undefined;
  const hasMultiple = images.length > 1;

  const go = useCallback(
    (delta: number) => {
      if (!onIndexChange || images.length <= 1) return;
      const next = (safeIndex + delta + images.length) % images.length;
      onIndexChange(next);
    },
    [images.length, onIndexChange, safeIndex],
  );

  useEffect(() => {
    if (!open || !hasMultiple) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        go(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        go(1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [go, hasMultiple, open]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="图片预览"
      description={hasMultiple ? `第 ${safeIndex + 1} / ${images.length} 张` : undefined}
      size="xl"
      bodyClassName="bg-ink-50"
      footer={
        hasMultiple ? (
          <>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Icon name="chevron-left" size={15} />}
              onClick={() => go(-1)}
            >
              上一张
            </Button>
            <Button
              variant="outline"
              size="sm"
              rightIcon={<Icon name="chevron-right" size={15} />}
              onClick={() => go(1)}
            >
              下一张
            </Button>
          </>
        ) : undefined
      }
    >
      {current ? (
        <img
          src={current}
          alt={`预览图片 ${safeIndex + 1}`}
          className="mx-auto max-h-[68vh] w-auto max-w-full rounded-xl object-contain"
        />
      ) : null}
    </Modal>
  );
}

export default ImagePreviewModal;
