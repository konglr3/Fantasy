/**
 * @fantasy/laya
 * Fantasy Next LayaAir / TypeScript 客户端 SDK
 *
 * 网络层基于 oops-net（assets/script/net）二次开发，协议对齐 Fantasy 外网包头与 ProtoBuf。
 */

export { Logger, setLogger } from "./Logger";
export type { ILogger } from "./Logger";

export {
    ProtobufReader,
    ProtobufWriter,
    WireType,
} from "./serialize/Protobuf";
export type { IProtoMessage } from "./serialize/Protobuf";

export type {
    NetData,
    NetCallFunc,
    IRequestProtocol,
    IResponseProtocol,
    CallbackObject,
    ISocket,
    INetworkTips,
    SocketFunc,
    MessageFunc,
} from "./net/NetInterface";
export { IProtocolHelper } from "./net/NetInterface";

export {
    NetNode,
    NetNodeState,
    NetTipsType,
    WebSocketReturn,
} from "./net/NetNode";
export type { NetConnectOptions } from "./net/NetNode";

export { NetManager } from "./net/NetManager";
export { WebSock } from "./net/WebSock";
export { HttpManager, HttpReturn, HttpEvent } from "./net/HttpManager";

export { Packet, PacketParser, packHeader, packMessage } from "./net/Packet";
export type { ParsedPacket } from "./net/Packet";

export { FrameworkOpCode, OpCodeType, getProtocolType } from "./net/FrameworkOpCode";
export { FantasyProtocol } from "./net/FantasyProtocol";
export { MessageRegistry } from "./net/MessageRegistry";
export type { IMessage, IRequest, IResponse, MessageDecoder, MessageRegistration } from "./net/Message";

export {
    Session,
    SessionDisconnectReason,
    isResponseOpcode,
} from "./net/Session";
export type { SessionConnectOptions } from "./net/Session";

export { NetConfig } from "./net/custom/NetConfig";
export { NetChannelManager, NetChannelType, netChannel } from "./net/custom/NetChannelManager";
