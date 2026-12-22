export function el(tag: string, cls?: string, text?: string): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export const $ = (id: string): HTMLElement => document.getElementById(id)!;

const PATHS: { [name: string]: string } = {
  star: 'M12 3.2l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17l-5.4 3 1.1-6.1-4.5-4.3 6.1-.8z',
  play: 'M8 5.2v13.6L19 12z',
  clock: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7.5V12l3.2 2',
  globe: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 2.6 3.8 5.6 3.8 9S15 18.4 12 21c-3-2.6-3.8-5.6-3.8-9S9 5.6 12 3z',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
};

export function icon(name: string, filled = false): SVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'icon');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', PATHS[name]);
  p.setAttribute('fill', filled ? 'currentColor' : 'none');
  p.setAttribute('stroke', 'currentColor');
  p.setAttribute('stroke-width', '2');
  p.setAttribute('stroke-linejoin', 'round');
  p.setAttribute('stroke-linecap', 'round');
  s.appendChild(p);
  return s;
}

/** Logo trên nền sáng; hỏng hoặc thiếu thì để số kênh. */
export function logoPlate(logo: string | undefined, fallback: string): HTMLElement {
  const box = el('span', 'logo');
  const text = () => { box.textContent = fallback; box.className = 'logo logo-text'; };
  if (!logo) { text(); return box; }
  const img = document.createElement('img');
  img.alt = '';
  img.onerror = text;
  img.src = logo;
  box.appendChild(img);
  return box;
}

export function qualityLabel(height: number): string {
  if (height >= 2000) return 'Siêu nét 4K';
  if (height >= 1080) return 'Nét cao 1080p';
  if (height >= 720) return 'Nét 720p';
  return height ? `Hình thường ${height}p` : '';
}
