import { el } from './dom.ts';

/**
 * Cột chọn cuộn theo hàng. Chỉ vẽ các hàng đang thấy, nên danh sách vài nghìn kênh vẫn nhẹ với tivi.
 */
export class RowList<T> {
  items: T[] = [];
  index = 0;
  focused = false;
  rows = 8;
  private top = 0;
  private host: HTMLElement;
  private draw: (item: T, row: HTMLElement) => void;
  empty: string;

  constructor(host: HTMLElement, draw: (item: T, row: HTMLElement) => void, empty = '') {
    this.host = host;
    this.draw = draw;
    this.empty = empty;
  }

  get current(): T | undefined { return this.items[this.index]; }

  set(items: T[], index: number): void {
    this.items = items;
    this.top = 0;
    this.select(index);
  }

  /** Trả về false khi đã ở đầu hoặc cuối. */
  move(step: number): boolean {
    const to = Math.max(0, Math.min(this.items.length - 1, this.index + step));
    if (to === this.index) return false;
    this.select(to);
    return true;
  }

  select(index: number): void {
    this.index = Math.max(0, Math.min(this.items.length - 1, index));
    // Giữ một hàng đệm để luôn thấy mục kế tiếp.
    const max = Math.max(0, this.items.length - this.rows);
    if (this.index < this.top + 1) this.top = this.index - 1;
    if (this.index > this.top + this.rows - 2) this.top = this.index - this.rows + 2;
    this.top = Math.max(0, Math.min(max, this.top));
    this.render();
  }

  render(): void {
    const h = this.host;
    h.textContent = '';
    if (!this.items.length) { h.appendChild(el('p', 'empty', this.empty)); return; }
    const end = Math.min(this.items.length, this.top + this.rows);
    for (let i = this.top; i < end; i++) {
      const row = el('div', 'row' + (i === this.index ? (this.focused ? ' focus' : ' chosen') : ''));
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', String(i === this.index));
      this.draw(this.items[i], row);
      h.appendChild(row);
    }
    if (this.items.length > this.rows) {
      const track = el('div', 'track');
      const thumb = el('div', 'thumb');
      thumb.style.height = Math.max(6, (this.rows / this.items.length) * 100) + '%';
      thumb.style.top = (this.top / (this.items.length - this.rows)) * (100 - parseFloat(thumb.style.height)) + '%';
      track.appendChild(thumb);
      h.appendChild(track);
    }
  }
}
