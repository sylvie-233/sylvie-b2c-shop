import { request, showToast } from '../../../services/request';
import { goProductList } from '../../../utils/navigate';

const HISTORY_KEY = 'sylvie_mini_search_history_v1';
const HISTORY_MAX = 10;

interface HotWordView {
  word: string;
  rank: number;
  top: boolean;
}

let suggestTimer: ReturnType<typeof setTimeout> | null = null;

function readHistory(): string[] {
  try {
    const raw = wx.getStorageSync(HISTORY_KEY);
    if (Array.isArray(raw)) {
      return raw.filter((item): item is string => typeof item === 'string' && Boolean(item.trim())).slice(0, HISTORY_MAX);
    }
  } catch {
    // 忽略存储异常
  }
  return [];
}

function writeHistory(list: string[]): void {
  try {
    wx.setStorageSync(HISTORY_KEY, list.slice(0, HISTORY_MAX));
  } catch {
    // 忽略存储异常
  }
}

Page({
  data: {
    keyword: '',
    autoFocus: true,
    history: [] as string[],
    hotWords: [] as HotWordView[],
    suggestions: [] as string[],
    suggesting: false,
    inputFocus: true,
    suggestMode: false,
  },

  onLoad(options: Record<string, string | undefined>) {
    const preset = (options?.keyword ?? '').trim();
    this.setData({
      keyword: preset,
      history: readHistory(),
      inputFocus: !preset,
      autoFocus: !preset,
      suggestMode: preset.trim().length >= 2,
    });
    void this.loadHotWords();
    if (preset) {
      this.fetchSuggestions(preset);
    }
  },

  onShow() {
    this.setData({ history: readHistory() });
  },

  onUnload() {
    if (suggestTimer) {
      clearTimeout(suggestTimer);
      suggestTimer = null;
    }
  },

  async loadHotWords() {
    try {
      const list = await request<string[]>('/api/portal/search/hot', { auth: false });
      this.setData({
        hotWords: (list ?? []).slice(0, 10).map((word, index) => ({
          word,
          rank: index + 1,
          top: index < 3,
        })),
      });
    } catch {
      // 热搜词失败不影响搜索
    }
  },

  fetchSuggestions(keyword: string) {
    if (suggestTimer) clearTimeout(suggestTimer);
    const keywordTrimmed = keyword.trim();
    if (keywordTrimmed.length < 2) {
      this.setData({ suggestions: [], suggesting: false });
      return;
    }
    this.setData({ suggesting: true });
    suggestTimer = setTimeout(async () => {
      try {
        const list = await request<string[]>('/api/portal/search/suggest', {
          auth: false,
          params: { keyword: keywordTrimmed },
        });
        if (this.data.keyword.trim() !== keywordTrimmed) return;
        this.setData({
          suggestions: (list ?? []).slice(0, 8),
          suggesting: false,
        });
      } catch {
        if (this.data.keyword.trim() === keywordTrimmed) {
          this.setData({ suggestions: [], suggesting: false });
        }
      }
    }, 280);
  },

  onInput(e: WechatMiniprogram.Input) {
    const keyword = e.detail.value ?? '';
    this.setData({ keyword, suggestMode: keyword.trim().length >= 2 });
    this.fetchSuggestions(keyword);
  },

  onConfirm() {
    this.doSearch(this.data.keyword);
  },

  onClear() {
    if (suggestTimer) clearTimeout(suggestTimer);
    this.setData({ keyword: '', suggestions: [], suggesting: false, inputFocus: true, suggestMode: false });
  },

  onCancel() {
    if (getCurrentPages().length > 1) wx.navigateBack();
    else wx.switchTab({ url: '/pages/home/index' });
  },

  onHistoryTap(e: WechatMiniprogram.TouchEvent) {
    const word = String(e.currentTarget.dataset.word ?? '');
    this.doSearch(word);
  },

  onHistoryRemove(e: WechatMiniprogram.TouchEvent) {
    const word = String(e.currentTarget.dataset.word ?? '');
    if (!word) return;
    const history = readHistory().filter((item) => item !== word);
    writeHistory(history);
    this.setData({ history });
  },

  onClearHistory() {
    const clear = () => {
      writeHistory([]);
      this.setData({ history: [] });
    };
    if (!this.data.history.length) return;
    wx.showModal({
      title: '清空搜索历史',
      content: '确定清空全部搜索历史吗？',
      confirmText: '清空',
      success: (res) => {
        if (res.confirm) clear();
      },
    });
  },

  onHotTap(e: WechatMiniprogram.TouchEvent) {
    const word = String(e.currentTarget.dataset.word ?? '');
    this.doSearch(word);
  },

  onSuggestTap(e: WechatMiniprogram.TouchEvent) {
    const word = String(e.currentTarget.dataset.word ?? '');
    this.doSearch(word);
  },

  doSearch(raw: string) {
    const keyword = (raw ?? '').trim().slice(0, 50);
    if (!keyword) {
      showToast('请输入搜索关键词');
      return;
    }
    const nextHistory = [keyword, ...readHistory().filter((item) => item !== keyword)].slice(0, HISTORY_MAX);
    writeHistory(nextHistory);
    this.setData({ history: nextHistory, keyword, suggestions: [], suggesting: false, suggestMode: false });
    goProductList({ keyword, title: keyword });
  },
});
