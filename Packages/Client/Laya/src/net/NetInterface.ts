/*
 * 网络相关接口定义
 * 来源：oops-net/assets/script/net/NetInterface.ts（二次开发，去掉引擎耦合）
 */

export type NetData = string | ArrayBufferLike | Blob | ArrayBufferView;
export type NetCallFunc = (data: any) => void;

/** 请求协议 */
export interface IRequestProtocol {
    /** 请求唯一编号（Fantasy 中对应 RpcId） */
    id?: number;
    /** 协议命令码（Fantasy 中对应 OpCode） */
    cmd: number;
    /** 请求对象名 */
    reqName?: string;
    /** 接受对象名 */
    respName?: string;
    /** 消息内容 */
    params?: any;
    /** 请求二进制数据 */
    buffer?: NetData;
    /** 等待响应的回调对象 */
    callback: CallbackObject;
}

/** 响应协议 */
export interface IResponseProtocol {
    /** 请求唯一编号 */
    id: number;
    /** 响应协议命令码 */
    cmd: number;
    /** 响应协议错误码(0 为请求成功) */
    code: number;
    /** 协议数据 */
    data?: any;
}

/** 回调对象 */
export interface CallbackObject {
    target: any;
    callback: NetCallFunc;
}

/** 协议辅助接口 */
export class IProtocolHelper {
    protected _requestId: number = 0;

    protected getRequestId(): number {
        if (this._requestId >= 0x7fffffff) {
            this._requestId = 1;
        }
        this._requestId++;
        return this._requestId;
    }

    encode(_ireqp: IRequestProtocol): void { }

    decodeCommon(_msg: NetData): IResponseProtocol {
        return null!;
    }

    /** 流式解析：一次 WebSocket 消息可能含多个包或半包。默认退化为单包。 */
    decodeStream(msg: NetData): IResponseProtocol[] {
        const one = this.decodeCommon(msg);
        return one ? [one] : [];
    }

    decodeCustom(_ireqp: IRequestProtocol, _iresp: IResponseProtocol): void { }

    onHearbeat(): void { }
}

export type SocketFunc = (event: any) => void;
export type MessageFunc = (msg: NetData) => void;

/** Socket 接口 */
export interface ISocket {
    onConnected: SocketFunc | null;
    onMessage: MessageFunc | null;
    onError: SocketFunc | null;
    onClosed: SocketFunc | null;
    connect(options: any): any;
    send(buffer: NetData): number;
    close(code?: number, reason?: string): void;
}

/** 网络提示接口 */
export interface INetworkTips {
    connectTips(isShow: boolean): void;
    disconnectTips(isShow: boolean): void;
    reconnectTips(): void;
    requestTips(isShow: boolean): void;
}
