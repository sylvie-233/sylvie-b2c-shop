'use client';

import { forwardRef, useState, type ReactNode } from 'react';
import { Button } from './Button';
import { Modal } from './Modal';

export type ConfirmTone = 'default' | 'danger' | 'warning';

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  /**
   * 确认回调，支持异步。
   * - 返回 Promise 并 resolve，或同步返回：自动关闭弹窗；
   * - 抛出异常 / reject：保持弹窗打开（错误提示由调用方负责，如 toast.error）。
   */
  onConfirm: () => void | Promise<void>;
  title?: ReactNode;
  description?: ReactNode;
  /** 自定义内容（如影响范围列表） */
  children?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  tone?: ConfirmTone;
  /** 外部控制的 loading（与内部提交状态取或） */
  loading?: boolean;
  confirmDisabled?: boolean;
  cancelDisabled?: boolean;
}

/**
 * 危险操作/二次确认弹窗。
 * 用法：
 *   <ConfirmDialog open={open} onClose={() => setOpen(false)} tone="danger"
 *     title="确认删除商品？" description="删除后不可恢复" onConfirm={handleDelete} />
 */
export const ConfirmDialog = forwardRef<HTMLDivElement, ConfirmDialogProps>(function ConfirmDialog(
  {
    open,
    onClose,
    onConfirm,
    title = '确认操作',
    description,
    children,
    confirmText = '确认',
    cancelText = '取消',
    tone = 'danger',
    loading = false,
    confirmDisabled = false,
    cancelDisabled = false,
  },
  ref,
) {
  const [submitting, setSubmitting] = useState(false);
  const busy = submitting || loading;

  const handleConfirm = async () => {
    if (busy) return;
    setSubmitting(true);
    try {
      await onConfirm();
      onClose();
    } catch {
      // 错误提示由调用方处理，弹窗保持打开
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      ref={ref}
      open={open}
      onClose={busy ? () => undefined : onClose}
      title={title}
      description={description}
      size="sm"
      showCloseButton={false}
      footer={
        <>
          <Button variant="outline" size="md" onClick={onClose} disabled={busy || cancelDisabled}>
            {cancelText}
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            size="md"
            loading={busy}
            disabled={confirmDisabled}
            onClick={handleConfirm}
          >
            {confirmText}
          </Button>
        </>
      }
    >
      {children ? <div className="text-sm leading-6 text-ink-600">{children}</div> : null}
    </Modal>
  );
});
