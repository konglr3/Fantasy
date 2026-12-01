/*
 * Fantasy Session：对外 API 对齐 C# Session.Connect / Send / Call。
 * 传输与心跳基于 oops-net NetNode / WebSock 二次开发。
 */
import { Logger } from "../Logger";
import { FantasyProtocol } from "./FantasyProtocol";
import { FrameworkOpCode, OpCodeType, getProtocolType } from "./FrameworkOpCode";
import { IMessage, IRequest, IResponse } from "./Message";
import {
    CallbackObject,
    INetworkTips,
    IRequestProtocol,
    IResponseProtocol,
    NetCallFunc,
} from "./NetInterface";
import { NetConnectOptions, NetNode, NetNodeState } from "./NetNode";
import { Packet } from "./Packet";
import { WebSock } from "./WebSock";

export enum SessionDisconnectReason {
    Local = "Local",
    NetworkError = "NetworkError",
    HeartbeatTimeout = "HeartbeatTimeout",
    ProtocolError = "ProtocolError",
    ProtocolVersionMismatch = "ProtocolVersionMismatch",
}

export interface SessionConnectOptions {
    /** ws://host:port 或 host:port */
    address: string;
    autoReconnect?: number;
    connectTimeout?: number;
    heartbeatInterval?: number;
    heartbeatTimeout?: number;
    networkTips?: INetworkTips | null;
}

export class Session {
    private readonly _node: NetNode;
    private readonly _protocol: FantasyProtocol;
    private _disposed = false;
    private _handshakeResolve: ((version: number) => void) | null = null;
    private _handshakeReject: ((error: Error) => void) | null = null;
    private _connectResolve: ((session: Session) => void) | null = null;
    private _connectReject: ((error: Error) => void) | null = null;
    private _connectTimer: any = null;

    remoteAddress: string = "";
    disconnectReason: SessionDisconnectReason = SessionDisconnectReason.Local;
    onDisconnected: ((session: Session, reason: SessionDisconnectReason) => void) | null = null;

    private constructor(protocol: FantasyProtocol, node: NetNode) {
        this._protocol = protocol;
        this._node = node;
    }

    get isDisposed(): boolean {
        return this._disposed;
    }

    get state(): NetNodeState {
        return this._node.state;
    }

    /**
     * 连接 Fantasy Gate（WebSocket）。
     * address 支持 "127.0.0.1:20001"、"ws://127.0.0.1:20001/"、"wss://..."。
     */
    static connect(address: string, options: Omit<SessionConnectOptions, "address"> = {}): Promise<Session> {
        return Session.connectWithOptions({ ...options, address });
    }

    static connectWithOptions(options: SessionConnectOptions): Promise<Session> {
        const protocol = new FantasyProtocol();
        const node = new NetNode();
        const session = new Session(protocol, node);

        (node as any)._heartTime = options.heartbeatInterval ?? 2000;
        (node as any)._receiveTime = options.heartbeatTimeout ?? 8000;
        (node as any)._reconnetTimeOut = 3000;

        node.init(new WebSock(), protocol, options.networkTips ?? null);
        protocol.setHeartbeatSender(() => {
            node.sendBuffer(protocol.encodePing());
        });

        session.remoteAddress = options.address;
        const url = toWebSocketUrl(options.address);

        return new Promise<Session>((resolve, reject) => {
            session._connectResolve = resolve;
            session._connectReject = reject;

            const timeout = options.connectTimeout ?? 5000;
            if (timeout > 0) {
                session._connectTimer = setTimeout(() => {
                    session.failConnect(new Error(`连接超时：${url}，等待 ${timeout}ms`));
                }, timeout);
            }

            node.setConnectedCallback((done) => {
                session.beginHandshake(done);
            });

            node.setDisconnectCallback(() => {
                if (!session._disposed) {
                    session.disconnectReason = SessionDisconnectReason.NetworkError;
                    session.finishDisconnect();
                }
                return false;
            });

            // 握手响应与业务推送共用监听
            node.addResponeHandler({
                cmd: FrameworkOpCode.HandshakeResponse,
                callback: {
                    target: session,
                    callback: (iresp: IResponseProtocol) => {
                        const version = iresp.data?.handshakeVersion ?? 0;
                        session.completeHandshake(version);
                    },
                },
            });

            const ok = node.connect({
                url,
                autoReconnect: options.autoReconnect ?? 0,
            });

            if (!ok) {
                session.failConnect(new Error(`无法发起连接：${url}`));
            }
        });
    }

    private beginHandshake(done: () => void): void {
        const timeout = 5000;
        const timer = setTimeout(() => {
            this.failConnect(new Error(`握手超时：等待 ${timeout}ms`));
        }, timeout);

        this._handshakeResolve = (version: number) => {
            clearTimeout(timer);
            if (version !== Packet.ProtocolVersion) {
                this.failConnect(
                    new Error(`协议版本不匹配：客户端 ${Packet.ProtocolVersion}，服务器 ${version}`),
                );
                return;
            }
            done();
            this.clearConnectTimer();
            this._connectResolve?.(this);
            this._connectResolve = null;
            this._connectReject = null;
        };
        this._handshakeReject = (error: Error) => {
            clearTimeout(timer);
            this.failConnect(error);
        };

        this._node.sendBuffer(this._protocol.encodeHandshake(), true);
    }

    private completeHandshake(version: number): void {
        const resolve = this._handshakeResolve;
        this._handshakeResolve = null;
        this._handshakeReject = null;
        resolve?.(version);
    }

    private failConnect(error: Error): void {
        this.clearConnectTimer();
        this._handshakeResolve = null;
        const rejectHandshake = this._handshakeReject;
        this._handshakeReject = null;
        rejectHandshake?.(error);

        const reject = this._connectReject;
        this._connectResolve = null;
        this._connectReject = null;
        this.dispose(SessionDisconnectReason.ProtocolError);
        reject?.(error);
    }

    private clearConnectTimer(): void {
        if (this._connectTimer != null) {
            clearTimeout(this._connectTimer);
            this._connectTimer = null;
        }
    }

    /** 发送单向消息。 */
    send(message: IMessage): void {
        if (this._disposed) {
            return;
        }
        const buffer = this._protocol.encodeMessage(message);
        this._node.sendBuffer(buffer);
    }

    /** 发送 RPC 请求并等待响应。 */
    call<T extends IResponse>(request: IRequest<T>): Promise<T> {
        if (this._disposed) {
            return Promise.reject(new Error("Session disposed"));
        }

        return new Promise<T>((resolve, reject) => {
            const protocol: IRequestProtocol = {
                cmd: request.opcode(),
                params: request,
                callback: {
                    target: this,
                    callback: (iresp: IResponseProtocol) => {
                        if (iresp.data) {
                            resolve(iresp.data as T);
                        } else {
                            reject(new Error(`Empty response for opcode ${request.opcode()}`));
                        }
                    },
                },
            };
            this._node.request(protocol, false, false);
        });
    }

    /** 监听服务器推送（回调参数为反序列化后的消息对象）。 */
    on(opcode: number, callback: NetCallFunc, target?: any): void {
        const owner = target ?? this;
        const co: CallbackObject = {
            target: owner,
            callback: (iresp: IResponseProtocol) => {
                callback.call(owner, iresp?.data ?? iresp);
            },
        };
        this._node.addResponeHandler({
            cmd: opcode,
            callback: co,
            respName: "",
        });
    }

    off(opcode: number, callback: NetCallFunc, target?: any): void {
        // 与 on 包装后的函数不是同一引用，按 opcode 清理更稳妥；需要精细移除时用 cleanListeners。
        this._node.removeResponeHandler(opcode, callback, target);
    }

    cleanListeners(opcode: number = 0): void {
        this._node.cleanListeners(opcode);
    }

    dispose(reason: SessionDisconnectReason = SessionDisconnectReason.Local): void {
        if (this._disposed) {
            return;
        }
        this._disposed = true;
        this.disconnectReason = reason;
        this._protocol.reset();
        this.clearConnectTimer();
        this._node.rejectReconnect();
        this._node.close();
        this.finishDisconnect();
    }

    private finishDisconnect(): void {
        try {
            this.onDisconnected?.(this, this.disconnectReason);
        } catch (e) {
            Logger.error(e as Error);
        }
    }
}

function toWebSocketUrl(address: string): string {
    if (!address) {
        throw new Error("Address cannot be null or empty");
    }
    if (address.startsWith("ws://") || address.startsWith("wss://")) {
        return address;
    }

    const portSeparator = address.lastIndexOf(":");
    if (portSeparator <= 0) {
        throw new Error(`Invalid address '${address}', expected host:port`);
    }
    let host = address.substring(0, portSeparator);
    const port = address.substring(portSeparator + 1);
    if (host.indexOf(":") >= 0 && host[0] !== "[") {
        host = `[${host}]`;
    }
    return `ws://${host}:${port}/`;
}

/** 判断是否为响应类协议（用于调试）。 */
export function isResponseOpcode(opcode: number): boolean {
    const protocol = getProtocolType(opcode);
    return protocol === OpCodeType.OuterResponse || protocol === OpCodeType.OuterRoamingResponse;
}
