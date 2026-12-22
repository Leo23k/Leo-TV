import { httpGet } from './host.ts';

export interface HttpError extends Error { status: number }

/** XHR thay cho fetch: có giới hạn thời gian trên mọi đời tivi. status 0 = không tới được máy chủ. */
export function getText(url: string, timeout = 20000): Promise<string> {
  // WebView vướng CORS nên bản Android nhờ phần gốc tải hộ.
  if (__ANDROID__) return httpGet(url, timeout).then((r) => {
    if (r.status >= 200 && r.status < 300) return r.body;
    throw Object.assign(new Error(r.status ? 'HTTP ' + r.status : 'network'), { status: r.status });
  });
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    const fail = (why: string) => reject(Object.assign(new Error(why), { status: x.status }));
    x.open('GET', url);
    x.timeout = timeout;
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve(x.responseText) : fail('HTTP ' + x.status));
    x.onerror = () => fail('network');
    x.ontimeout = () => fail('timeout');
    x.send();
  });
}
