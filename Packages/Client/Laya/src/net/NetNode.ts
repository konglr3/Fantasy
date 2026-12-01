/*
 * 网络节点基类
 * 来源：oops-net/assets/script/net/NetNode.ts（二次开发）
 * 适配 Fantasy：支持流式解包、握手阶段、按 RpcId 匹配响应。
 */
import { Logger } from "../Logger";
import {
    CallbackObject,
    INetworkTips,
    IProtocolHelper,
    IRequestProtocol,
    IResponseProtocol,
    ISocket,
    NetCallFunc,
    NetData,
} from "./NetInterface";

type ExecuterFunc = (callback: CallbackObject, iresp: IResponseProtocol) => void;
type CheckFunc = (checkedFunc: VoidFunc) => void;
type VoidFunc = () => void;
type BoolFunc = () => boolean;

const NetNodeStateStrs = ["已关闭", "连接中", "验证中", "可传输数据"];

export class WebSocketReturn<T> {
    isSucc: boolean = false;
    res?: T;
    err?: any;
}

export enum NetTipsType {
    Connecting,
    ReConnecting,
    Requesting,
    Disconnecting,
}

export enum NetNodeState {
    Closed,
    Connecting,
    Checking,
    Working,
}

export interface NetConnectOptions {
    host?: string;
    port?: number;
    url?: string;
    autoReconnect?: number;
}

export class NetNode {
    protected _connectOptions: NetConnectOptions | null = null;
    protected _autoReconnect: number = 0;
    protected _isSocketInit: boolean = false;
    protected _isSocketOpen: boolean = false;
    protected _state: NetNodeState = NetNodeState.Closed;
    protected _socket: ISocket = null!;

    protected _networkTips: INetworkTips | null = null;
    protected _protocolHelper: IProtocolHelper = null!;
    protected _connectedCallback: CheckFunc | null = null;
    protected _disconnectCallback: BoolFunc | null = null;
    protected _callbackExecuter: ExecuterFunc = null!;

    protected _keepAliveTimer: any = null;
    protected _receiveMsgTimer: any = null;
    protected _reconnectTimer: any = null;
    protected _heartTime: number = 10000;
    protected _receiveTime: number = 30000;
    protected _reconnetTimeOut: number = 5000;
    protected _requests: IRequestProtocol[] = [];
    protected _listener: { [key: number]: IRequestProtocol[] | null } = {};

    get state(): NetNodeState {
        return this._state;
    }

    get protocolHelper(): IProtocolHelper {
        return this._protocolHelper;
    }

    init(
        socket: ISocket,
        protocol: IProtocolHelper,
        networkTips: INetworkTips | null = null,
        execFunc: ExecuterFunc | null = null,
    ): void {
        Logger.logNet("网络初始化");
        this._socket = socket;
        this._protocolHelper = protocol;
        this._networkTips = networkTips;
        this._callbackExecuter = execFunc
            ? execFunc
            : (callback: CallbackObject, iresp: IResponseProtocol) => {
                callback.callback.call(callback.target, iresp);
            };
    }

    connect(options: NetConnectOptions): boolean {
        if (this._socket && this._state === NetNodeState.Closed) {
            if (!this._isSocketInit) {
                this.initSocket();
            }
            this._state = NetNodeState.Connecting;
            if (!this._socket.connect(options)) {
                this.updateNetTips(NetTipsType.Connecting, false);
                return false;
            }
            if (this._connectOptions == null && typeof options.autoReconnect === "number") {
                this._autoReconnect = options.autoReconnect;
            }
            this._connectOptions = options;
            this.updateNetTips(NetTipsType.Connecting, true);
            return true;
        }
        return false;
    }

    protected updateNetTips(tipsType: NetTipsType, isShow: boolean): void {
        if (!this._networkTips) {
            return;
        }
        if (tipsType === NetTipsType.Requesting) {
            this._networkTips.requestTips(isShow);
        } else if (tipsType === NetTipsType.Connecting) {
            this._networkTips.connectTips(isShow);
        } else if (tipsType === NetTipsType.ReConnecting) {
            this._networkTips.reconnectTips();
        } else if (tipsType === NetTipsType.Disconnecting) {
            this._networkTips.disconnectTips(isShow);
        }
    }

    close(code?: number, reason?: string): void {
        if (this._state === NetNodeState.Closed) {
            Logger.logNet("网络节点已断开");
            return;
        }

        this.clearTimer();
        this._listener = {};
        this._requests.length = 0;
        this._autoReconnect = 0;

        if (this._networkTips) {
            this._networkTips.connectTips(false);
            this._networkTips.requestTips(false);
        }

        if (this._socket) {
            this.updateNetTips(NetTipsType.Disconnecting, false);
            this._socket.close(code, reason);
        } else {
            this._state = NetNodeState.Closed;
        }
    }

    closeSocket(code?: number, reason?: string): void {
        if (this._socket) {
            this._socket.close(code, reason);
        }
    }

    isAutoReconnect(): boolean {
        return this._autoReconnect !== 0;
    }

    rejectReconnect(): void {
        this._autoReconnect = 0;
        this.clearTimer();
    }

    setConnectedCallback(callback: CheckFunc | null): void {
        this._connectedCallback = callback;
    }

    setDisconnectCallback(callback: BoolFunc | null): void {
        this._disconnectCallback = callback;
    }

    protected initSocket(): void {
        if (this._socket) {
            this._socket.onConnected = (event) => {
                this.onConnected(event);
            };
            this._socket.onMessage = (msg) => {
                this.onMessage(msg);
            };
            this._socket.onError = (event) => {
                this.onError(event);
            };
            this._socket.onClosed = (event) => {
                this.onClosed(event);
            };
            this._isSocketInit = true;
        }
    }

    protected onConnected(_event: any): void {
        Logger.logNet("网络已连接");
        this._isSocketOpen = true;
        if (this._connectedCallback !== null) {
            this._state = NetNodeState.Checking;
            this._connectedCallback(() => {
                this.onChecked();
            });
        } else {
            this.onChecked();
        }
        Logger.logNet(`网络已连接当前状态为【${NetNodeStateStrs[this._state]}】`);
    }

    protected onChecked(): void {
        Logger.logNet("连接验证成功，进入工作状态");
        this._state = NetNodeState.Working;

        const requests = this._requests.concat();
        if (requests.length > 0) {
            Logger.logNet(`请求【${this._requests.length}】个待发送的信息`);
            for (let i = 0; i < requests.length;) {
                const req = requests[i];
                this._socket.send(req.buffer!);
                if (req.callback == null || req.cmd !== 0) {
                    requests.splice(i, 1);
                } else {
                    ++i;
                }
            }
            this.updateNetTips(NetTipsType.Requesting, this._requests.length > 0);
        }

        this.updateNetTips(NetTipsType.Connecting, false);
        this.resetHearbeatTimer();
        this.resetReceiveMsgTimer();
    }

    protected onMessage(msg: NetData): void {
        const packets = this._protocolHelper.decodeStream(msg);
        for (const iresp of packets) {
            this.handleResponse(iresp);
        }
    }

    protected handleResponse(iresp: IResponseProtocol): void {
        this.resetReceiveMsgTimer();
        this.resetHearbeatTimer();

        const id = iresp.id;
        const cmd = iresp.cmd;
        Logger.logNet(`接受到命令【${cmd}】的消息`);

        if (this._requests.length > 0) {
            for (let reqIdx = 0; reqIdx < this._requests.length; reqIdx++) {
                const ireqp = this._requests[reqIdx];
                if (ireqp.id === id && id !== 0) {
                    Logger.logNet(`触发请求命令【${cmd}】的回调`);
                    this._protocolHelper.decodeCustom(ireqp, iresp);
                    this._callbackExecuter(ireqp.callback, iresp);
                    this._requests.splice(reqIdx, 1);
                    break;
                }
            }

            if (this._requests.length === 0) {
                this.updateNetTips(NetTipsType.Requesting, false);
            }
        }

        const listeners = this._listener[cmd];
        if (listeners != null) {
            for (const ireqp of listeners) {
                Logger.logNet(`触发监听命令【${cmd}】的回调`);
                this._protocolHelper.decodeCustom(ireqp, iresp);
                this._callbackExecuter(ireqp.callback, iresp);
            }
        }
    }

    protected onError(event: any): void {
        Logger.error(event);
    }

    protected onClosed(_event: any): void {
        this._state = NetNodeState.Closed;
        this.clearTimer();
        this.updateNetTips(NetTipsType.Disconnecting, true);

        if (this._disconnectCallback && !this._disconnectCallback()) {
            Logger.logNet("断开连接");
            return;
        }

        if (this.isAutoReconnect()) {
            this.updateNetTips(NetTipsType.ReConnecting, true);
            this._reconnectTimer = setTimeout(() => {
                this.connect(this._connectOptions!);
                if (this._autoReconnect > 0) {
                    this._autoReconnect -= 1;
                }
            }, this._reconnetTimeOut);
        }
    }

    request(reqProtocol: IRequestProtocol, showTips: boolean = true, force: boolean = false): void {
        this._protocolHelper.encode(reqProtocol);
        this.base_request(reqProtocol, showTips, force);
    }

    requestUnique(reqProtocol: IRequestProtocol, showTips: boolean = true, force: boolean = false): boolean {
        this._protocolHelper.encode(reqProtocol);
        for (let i = 0; i < this._requests.length; ++i) {
            if (this._requests[i].cmd === reqProtocol.cmd) {
                Logger.logNet(`命令【${reqProtocol.cmd}】重复请求`);
                return false;
            }
        }
        this.base_request(reqProtocol, showTips, force);
        return true;
    }

    /** 直接发送已编码好的二进制（心跳、握手、单向消息）。 */
    sendBuffer(buffer: NetData, force: boolean = false): void {
        if (this._state === NetNodeState.Working || force) {
            this._socket.send(buffer);
        }
    }

    private base_request(reqProtocol: IRequestProtocol, showTips: boolean = true, force: boolean = false): void {
        if (this._state === NetNodeState.Working || force) {
            this._socket.send(reqProtocol.buffer!);
        }

        Logger.logNet(`队列命令为【${reqProtocol.cmd}】的请求，等待请求数据的回调`);
        this._requests.push(reqProtocol);
        if (showTips) {
            this.updateNetTips(NetTipsType.Requesting, true);
        }
    }

    addResponeHandler(reqProtocol: IRequestProtocol): void {
        const cmd = reqProtocol.cmd;
        if (this._listener[cmd] == null) {
            this._listener[cmd] = [reqProtocol];
        } else {
            const index = this.getNetListenersIndex(cmd, reqProtocol.callback);
            if (index === -1) {
                this._listener[cmd]!.push(reqProtocol);
            }
        }
    }

    removeResponeHandler(cmd: number, callback: NetCallFunc, target?: any): void {
        if (this._listener[cmd] != null && callback != null) {
            const index = this.getNetListenersIndex(cmd, { target, callback });
            if (index !== -1) {
                this._listener[cmd]!.splice(index, 1);
            }
        }
    }

    cleanListeners(cmd: number = 0): void {
        if (cmd === 0) {
            this._listener = {};
        } else {
            delete this._listener[cmd];
        }
    }

    protected getNetListenersIndex(cmd: number, rspObject: CallbackObject): number {
        let index = -1;
        for (let i = 0; i < this._listener[cmd]!.length; i++) {
            const iterator = this._listener[cmd]![i];
            if (iterator.callback.callback === rspObject.callback && iterator.callback.target === rspObject.target) {
                index = i;
                break;
            }
        }
        return index;
    }

    protected resetReceiveMsgTimer(): void {
        if (this._receiveMsgTimer !== null) {
            clearTimeout(this._receiveMsgTimer);
        }
        if (this._receiveTime <= 0) {
            return;
        }
        this._receiveMsgTimer = setTimeout(() => {
            Logger.logNet("接收消息定时器关闭网络连接");
            this._socket.close();
        }, this._receiveTime);
    }

    protected resetHearbeatTimer(): void {
        if (this._keepAliveTimer !== null) {
            clearTimeout(this._keepAliveTimer);
        }
        if (this._heartTime <= 0) {
            return;
        }
        this._keepAliveTimer = setTimeout(() => {
            Logger.logNet("网络节点发送心跳信息");
            if (this._state === NetNodeState.Working) {
                this._protocolHelper.onHearbeat();
            }
        }, this._heartTime);
    }

    protected clearTimer(): void {
        if (this._receiveMsgTimer !== null) {
            clearTimeout(this._receiveMsgTimer);
            this._receiveMsgTimer = null;
        }
        if (this._keepAliveTimer !== null) {
            clearTimeout(this._keepAliveTimer);
            this._keepAliveTimer = null;
        }
        if (this._reconnectTimer !== null) {
            clearTimeout(this._reconnectTimer);
            this._reconnectTimer = null;
        }
    }
}
