/** Fantasy 外网包头布局，与 C# Packet 保持一致。 */
export const Packet = {
    /** 客户端和服务器之间的协议版本。 */
    ProtocolVersion: 1,

    /** 消息体长度字段占用字节数 */
    PacketLength: 4,

    /** OpCode 字段占用字节数 */
    ProtocolCodeLength: 4,

    /** RpcId 字段占用字节数 */
    RpcIdLength: 4,

    /** RpcId 起始偏移 */
    get RpcIdLocation(): number {
        return this.PacketLength + this.ProtocolCodeLength;
    },

    /** 包头总长度：bodyLen + opcode + rpcId = 12 */
    get PacketHeadLength(): number {
        return this.PacketLength + this.ProtocolCodeLength + this.RpcIdLength;
    },

    MaxMessageSize: 1048560,
} as const;

export interface ParsedPacket {
    bodySize: number;
    opcode: number;
    rpcId: number;
    body: Uint8Array;
}

/** 流式拆包：处理粘包 / 半包。 */
export class PacketParser {
    private _buffer = new Uint8Array(0);

    feed(chunk: ArrayBuffer | Uint8Array): ParsedPacket[] {
        const incoming = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
        const merged = new Uint8Array(this._buffer.length + incoming.length);
        merged.set(this._buffer, 0);
        merged.set(incoming, this._buffer.length);
        this._buffer = merged;

        const packets: ParsedPacket[] = [];
        while (this._buffer.length >= Packet.PacketHeadLength) {
            const view = new DataView(this._buffer.buffer, this._buffer.byteOffset, this._buffer.byteLength);
            const bodySize = view.getInt32(0, true);
            if (bodySize < -1 || bodySize > Packet.MaxMessageSize) {
                this._buffer = new Uint8Array(0);
                throw new Error(`Invalid packet body length: ${bodySize}`);
            }

            const actualBody = bodySize < 0 ? 0 : bodySize;
            const total = Packet.PacketHeadLength + actualBody;
            if (this._buffer.length < total) {
                break;
            }

            const opcode = view.getUint32(Packet.PacketLength, true);
            const rpcId = view.getUint32(Packet.RpcIdLocation, true);
            const body = this._buffer.subarray(Packet.PacketHeadLength, total).slice();
            packets.push({ bodySize, opcode, rpcId, body });
            this._buffer = this._buffer.subarray(total).slice();
        }

        return packets;
    }

    reset(): void {
        this._buffer = new Uint8Array(0);
    }
}

export function packHeader(bodySize: number, opcode: number, rpcId: number = 0): Uint8Array {
    const packet = new Uint8Array(Packet.PacketHeadLength);
    const view = new DataView(packet.buffer);
    view.setInt32(0, bodySize, true);
    view.setUint32(Packet.PacketLength, opcode, true);
    view.setUint32(Packet.RpcIdLocation, rpcId, true);
    return packet;
}

export function packMessage(opcode: number, body: Uint8Array, rpcId: number = 0): Uint8Array {
    const bodySize = body.length === 0 ? -1 : body.length;
    const packet = new Uint8Array(Packet.PacketHeadLength + (bodySize < 0 ? 0 : bodySize));
    const view = new DataView(packet.buffer);
    view.setInt32(0, bodySize, true);
    view.setUint32(Packet.PacketLength, opcode, true);
    view.setUint32(Packet.RpcIdLocation, rpcId, true);
    if (bodySize > 0) {
        packet.set(body, Packet.PacketHeadLength);
    }
    return packet;
}
