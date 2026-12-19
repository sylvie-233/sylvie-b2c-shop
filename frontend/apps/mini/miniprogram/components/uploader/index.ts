import { showToast } from '../../services/request';
import { chooseImages, previewImages, uploadPortalImage, type UploadBizType } from '../../services/upload';
import { resolveMediaUrl } from '../../utils/url';

interface DisplayImage {
  raw: string;
  url: string;
}

Component({
  properties: {
    images: { type: Array, value: [] },
    max: { type: Number, value: 5 },
    bizType: { type: String, value: 'review' },
    disabled: { type: Boolean, value: false },
  },

  data: {
    displayImages: [] as DisplayImage[],
    uploading: false,
    remaining: 5,
  },

  observers: {
    'images, max': function (images: string[], max: number) {
      const list = Array.isArray(images) ? images : [];
      const limit = Math.max(0, Number(max) || 0);
      this.setData({
        displayImages: list.map((raw) => ({ raw, url: resolveMediaUrl(raw) })),
        remaining: Math.max(0, limit - list.length),
      });
    },
  },

  methods: {
    async onChoose() {
      if (this.data.uploading || this.data.disabled) return;
      const max = Math.max(0, Number(this.data.max) || 0);
      const current = (this.data.images as string[]) ?? [];
      const remaining = max - current.length;
      if (remaining <= 0) {
        showToast(`最多上传 ${max} 张图片`);
        return;
      }

      let paths: string[];
      try {
        paths = await chooseImages(Math.min(remaining, 9));
      } catch (error) {
        showToast(error instanceof Error ? error.message : '选择图片失败');
        return;
      }
      if (!paths.length) return;

      this.setData({ uploading: true });
      const uploaded: string[] = [];
      const failed: string[] = [];
      for (const tempPath of paths) {
        try {
          const url = await uploadPortalImage(tempPath, this.data.bizType as UploadBizType);
          uploaded.push(url);
        } catch (error) {
          failed.push(error instanceof Error ? error.message : '图片上传失败');
        }
      }
      this.setData({ uploading: false });
      if (uploaded.length > 0) {
        const next = [...current, ...uploaded].slice(0, max);
        this.triggerEvent('change', { images: next });
      }
      if (failed.length > 0) {
        showToast(failed[0] ?? '部分图片上传失败');
      }
    },

    onPreview(e: WechatMiniprogram.TouchEvent) {
      const index = Number(e.currentTarget.dataset.index ?? 0);
      const urls = (this.data.displayImages as DisplayImage[]).map((item) => item.url);
      previewImages(urls, index);
    },

    onRemove(e: WechatMiniprogram.TouchEvent) {
      if (this.data.uploading || this.data.disabled) return;
      const index = Number(e.currentTarget.dataset.index ?? -1);
      if (index < 0) return;
      const current = [...((this.data.images as string[]) ?? [])];
      current.splice(index, 1);
      this.triggerEvent('change', { images: current });
    },
  },
});
