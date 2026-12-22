export type SourceId = 'iptvorg' | 'khanh71' | 'streamline' | 'famelack' | 'leotv' | 'thung65';

/** Một dòng kênh thô đọc từ một kho. */
export interface RawEntry {
  source: SourceId;
  name: string;
  url: string;
  tvgId?: string;
  logo?: string;
  group?: string;
  userAgent?: string;
  needsReferrer?: boolean;
}

export interface Stream {
  url: string;
  sources: SourceId[];
  /** Độ cao hình ghi trong tên hoặc đã đo; 0 = chưa biết. */
  height: number;
  userAgent?: string;
  needsReferrer?: boolean;
}

export interface Channel {
  id: string;
  number: number;
  name: string;
  category: string;
  logo?: string;
  streams: Stream[];
}

export interface Catalog {
  country: string;
  updatedAt: number;
  channels: Channel[];
}
