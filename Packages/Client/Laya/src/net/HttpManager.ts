/*
 * HTTP 请求
 * 来源：oops-net/assets/script/net/HttpManager.ts（二次开发，去掉 protobuf 全局依赖）
 */

export class HttpReturn<T> {
    isSucc: boolean = false;
    res?: T;
    err?: HttpEvent;
}

export enum HttpEvent {
    ERROR_NO_NETWORK = "ERROR_NO_NETWORK",
    ERROR_UNKNOWN = "ERROR_UNKNOWN",
    ERROR_TIMEOUT = "ERROR_TIMEOUT",
}

enum HttpResponseType {
    Text,
    Json,
    ArrayBuffer,
    Blob,
    FormData,
}

enum HttpMethod {
    GET = "GET",
    POST = "POST",
}

const HeaderName = "Content-Type";
const HeaderValueText = "application/text";
const HeaderValueJson = "application/json";

interface HttpRequestData {
    xhr: XMLHttpRequest;
    pss: string;
}

const urls: Map<string, HttpRequestData> = new Map();

export class HttpManager {
    server: string = "http://127.0.0.1/";
    timeout: number = 10000;

    getText(name: string, params: BodyInit | null = null): Promise<HttpReturn<any>> {
        const headers: Map<string, string> = new Map();
        headers.set(HeaderName, HeaderValueText);
        return this.request(name, params, HttpMethod.GET, HttpResponseType.Text, headers);
    }

    getJson(name: string, params: BodyInit | null = null): Promise<HttpReturn<any>> {
        const headers: Map<string, string> = new Map();
        headers.set(HeaderName, HeaderValueJson);
        return this.request(name, params, HttpMethod.GET, HttpResponseType.Json, headers);
    }

    postJson(name: string, params: BodyInit | null = null): Promise<HttpReturn<any>> {
        const headers: Map<string, string> = new Map();
        headers.set(HeaderName, HeaderValueJson);
        return this.request(name, params, HttpMethod.POST, HttpResponseType.Json, headers);
    }

    abort(name: string, params: any): void {
        const r = this.getRequestStr(name, params);
        const key = r[1];
        const data = urls.get(key);
        if (data) {
            data.xhr.abort();
        }
    }

    request<T>(
        name: string,
        params: any,
        method: HttpMethod,
        type: HttpResponseType,
        headers: Map<string, string>,
    ): Promise<HttpReturn<T>> {
        return new Promise((resolve) => {
            const r = this.getRequestStr(name, params);
            const url = r[0];
            const key = r[1];
            const pss = r[2];

            const hrd = urls.get(key);
            if (hrd && hrd.pss === pss) {
                console.warn(`地址【${key}】已正在请求中，不能重复请求`);
                return;
            }

            const xhr = new XMLHttpRequest();
            urls.set(key, { xhr, pss });

            if (method === HttpMethod.POST) {
                xhr.open(HttpMethod.POST, url);
            } else {
                xhr.open(HttpMethod.GET, key);
            }

            for (const [headerKey, value] of headers) {
                xhr.setRequestHeader(headerKey, value);
            }

            const ret = new HttpReturn<T>();
            xhr.timeout = this.timeout;
            xhr.ontimeout = () => {
                urls.delete(key);
                ret.isSucc = false;
                ret.err = HttpEvent.ERROR_TIMEOUT;
                resolve(ret);
            };
            xhr.onloadend = () => {
                if (xhr.status === 500) {
                    urls.delete(key);
                    ret.isSucc = false;
                    ret.err = HttpEvent.ERROR_NO_NETWORK;
                    resolve(ret);
                }
            };
            xhr.onerror = () => {
                urls.delete(key);
                ret.isSucc = false;
                if (xhr.readyState === 0 || xhr.readyState === 1 || xhr.status === 0) {
                    ret.err = HttpEvent.ERROR_NO_NETWORK;
                } else {
                    ret.err = HttpEvent.ERROR_UNKNOWN;
                }
                resolve(ret);
            };
            xhr.onreadystatechange = () => {
                if (xhr.readyState !== 4) {
                    return;
                }

                urls.delete(key);
                if (xhr.status === 200) {
                    switch (type) {
                        case HttpResponseType.Text:
                            ret.res = xhr.response;
                            break;
                        case HttpResponseType.Json:
                            ret.res = JSON.parse(xhr.response);
                            break;
                        default:
                            ret.res = xhr.response;
                            break;
                    }
                    ret.isSucc = true;
                    resolve(ret);
                }
            };

            if (params == null || params === "") {
                xhr.send();
            } else {
                xhr.send(pss);
            }
        });
    }

    private getRequestStr(name: string, params: any): [string, string, string] {
        let url = "";
        let key = "";
        let paramsStr = "";
        if (name.toLocaleLowerCase().indexOf("http") === 0) {
            url = name;
        } else {
            url = this.server + name;
        }

        if (params) {
            paramsStr = this.getParamString(params);
            key = url.indexOf("?") > -1 ? `${url}&${paramsStr}` : `${url}?${paramsStr}`;
        } else {
            key = url;
        }
        return [url, key, paramsStr];
    }

    private getParamString(params: any): string {
        let result = "";
        for (const name in params) {
            const data = params[name];
            if (data instanceof Object) {
                for (const key in data) {
                    result += `${key}=${data[key]}&`;
                }
            } else {
                result += `${name}=${data}&`;
            }
        }
        return result.substring(0, result.length - 1);
    }
}
