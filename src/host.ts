/** Cầu nối với phần Android, xem android/BRIDGE.md. Chỉ bản Android dùng tới. */

const nothing = (): void => {};

/** window.leoHost: mỗi phần của web tự gắn hàm của mình vào đây. */
export function leoHost(): LeoHost {
  return window.leoHost || (window.leoHost = { onPlaying: nothing, onBuffering: nothing, onError: nothing, onHttp: nothing, onKey: nothing });
}

/** status 0 = không tới được máy chủ. */
export interface HttpReply { status: number; finalUrl: string; body: string }

/** Chừa thêm cho Android trả lời, rồi mới tự coi là hỏng. */
const GRACE = 2000;
const waiting: { [id: number]: (r: HttpReply) => void } = {};
let lastId = 0;

export function httpGet(url: string, timeout: number): Promise<HttpReply> {
  return new Promise((resolve) => {
    leoHost().onHttp = (id, status, finalUrl, body) => { if (waiting[id]) waiting[id]({ status, finalUrl, body }); };
    const id = ++lastId;
    const lost = () => waiting[id]({ status: 0, finalUrl: url, body: '' });
    const timer = setTimeout(lost, timeout + GRACE);
    waiting[id] = (r) => { delete waiting[id]; clearTimeout(timer); resolve(r); };
    try { LeoNative.httpGet(id, url, timeout); } catch (e) { lost(); }
  });
}
