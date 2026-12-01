/*
 * Fantasy 外网协议编解码
 * 在 oops-net NetProtocolProtobuf 思路上二次开发：
 * - 包头改为 Fantasy 12 字节（bodyLen + opcode + rpcId）
 * - 支持粘包/半包流式解析
 * - 心跳改为 Fantasy PingRequest
 */
import { Logger } from "../Logger";
import { ProtobufReader, ProtobufWriter } from "../serialize/Protobuf";
import { FrameworkOpCode, OpCodeType, getProtocolType } from "./FrameworkOpCode";
import { IMessage } from "./Message";
import { MessageRegistry } from "./MessageRegistry";
import {
    IProtocolHelper,
    IRequestProtocol,
    IResponseProtocol,
    NetData,
} from "./NetInterface";
import { Packet, PacketParser, packHeader, packMessage } from "./Packet";

export class FantasyProtocol extends IProtocolHelper {
    private readonly _parser = new PacketParser();
    private _heartbeatSender: (() => void) | null = null;

    setHeartbeatSender(sender: () => void): void {
        this._heartbeatSender = sender;
    }

    reset(): void {
        this._parser.reset();
    }

    encode(ireqp: IRequestProtocol): void {
        if (!ireqp.id) {
            ireqp.id = this.getRequestId();
        }

        const message = ireqp.params as IMessage;
        const writer = new ProtobufWriter();
        message.encode(writer);
        const body = writer.finish();
        ireqp.cmd = message.opcode();
        ireqp.buffer = packMessage(ireqp.cmd, body, ireqp.id);
    }

    /** 编码单向消息（rpcId = 0）。 */
    encodeMessage(message: IMessage, rpcId: number = 0): Uint8Array {
        const writer = new ProtobufWriter();
        message.encode(writer);
        return packMessage(message.opcode(), writer.finish(), rpcId);
    }

    encodeHandshake(): Uint8Array {
        // 握手请求只有包头：协议版本放在 RpcId 位置。
        return packHeader(-1, FrameworkOpCode.HandshakeRequest, Packet.ProtocolVersion);
    }

    encodePing(): Uint8Array {
        return packHeader(-1, FrameworkOpCode.PingRequest, 0);
    }

    decodeCommon(_msg: NetData): IResponseProtocol {
        throw new Error("FantasyProtocol 请使用 decodeStream");
    }

    decodeStream(msg: NetData): IResponseProtocol[] {
        let bytes: Uint8Array;
        if (msg instanceof ArrayBuffer) {
            bytes = new Uint8Array(msg);
        } else if (ArrayBuffer.isView(msg)) {
            bytes = new Uint8Array(msg.buffer, msg.byteOffset, msg.byteLength);
        } else {
            Logger.warn("忽略非二进制消息");
            return [];
        }

        const packets = this._parser.feed(bytes);
        const result: IResponseProtocol[] = [];

        for (const packet of packets) {
            const protocol = getProtocolType(packet.opcode);

            if (protocol === OpCodeType.OuterPingResponse) {
                continue;
            }

            if (protocol === OpCodeType.OuterHandshakeResponse) {
                result.push({
                    id: 0,
                    cmd: packet.opcode,
                    code: 0,
                    data: { handshakeVersion: packet.rpcId },
                });
                continue;
            }

            let data: any = packet.body;
            const registration = MessageRegistry.get(packet.opcode);
            if (registration && packet.body.length > 0) {
                data = registration.decode(new ProtobufReader(packet.body));
            } else if (registration && packet.body.length === 0) {
                data = registration.decode(new ProtobufReader(new Uint8Array(0)));
            }

            const code = data && typeof data.ErrorCode === "number" ? data.ErrorCode : 0;
            result.push({
                id: packet.rpcId,
                cmd: packet.opcode,
                code,
                data,
            });
        }

        return result;
    }

    decodeCustom(_ireqp: IRequestProtocol, _iresp: IResponseProtocol): void {
        // Fantasy 已在 decodeStream 里完成反序列化。
    }

    onHearbeat(): void {
        this._heartbeatSender?.();
    }
}
