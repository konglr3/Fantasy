/** Protobuf wire type */
export enum WireType {
    Varint = 0,
    Fixed64 = 1,
    LengthDelimited = 2,
    StartGroup = 3,
    EndGroup = 4,
    Fixed32 = 5,
}

export interface IProtoMessage {
    encode(writer: ProtobufWriter): void;
}

/** 最小 ProtoBuf 写入器，与 Fantasy/LightProto 外网协议兼容。 */
export class ProtobufWriter {
    private _buffer: number[] = [];

    tag(fieldNumber: number, wireType: WireType): void {
        this.uint32((fieldNumber << 3) | wireType);
    }

    uint32(value: number): void {
        value >>>= 0;
        while (value > 0x7f) {
            this._buffer.push((value & 0x7f) | 0x80);
            value >>>= 7;
        }
        this._buffer.push(value);
    }

    int32(value: number): void {
        this.uint32(value | 0);
    }

    bool(value: boolean): void {
        this._buffer.push(value ? 1 : 0);
    }

    int64(value: bigint): void {
        let v = BigInt.asUintN(64, value);
        while (v > 0x7fn) {
            this._buffer.push(Number(v & 0x7fn) | 0x80);
            v >>= 7n;
        }
        this._buffer.push(Number(v));
    }

    float(value: number): void {
        const buffer = new ArrayBuffer(4);
        new DataView(buffer).setFloat32(0, value, true);
        const bytes = new Uint8Array(buffer);
        for (let i = 0; i < 4; i++) {
            this._buffer.push(bytes[i]);
        }
    }

    double(value: number): void {
        const buffer = new ArrayBuffer(8);
        new DataView(buffer).setFloat64(0, value, true);
        const bytes = new Uint8Array(buffer);
        for (let i = 0; i < 8; i++) {
            this._buffer.push(bytes[i]);
        }
    }

    string(value: string): void {
        const encoded = new TextEncoder().encode(value);
        this.uint32(encoded.length);
        for (let i = 0; i < encoded.length; i++) {
            this._buffer.push(encoded[i]);
        }
    }

    bytes(value: Uint8Array): void {
        this.uint32(value.length);
        for (let i = 0; i < value.length; i++) {
            this._buffer.push(value[i]);
        }
    }

    message(value: IProtoMessage): void {
        const nested = new ProtobufWriter();
        value.encode(nested);
        this.bytes(nested.finish());
    }

    finish(): Uint8Array {
        return new Uint8Array(this._buffer);
    }
}

/** 最小 ProtoBuf 读取器。 */
export class ProtobufReader {
    private readonly _view: DataView;
    private readonly _bytes: Uint8Array;
    private _pos = 0;

    constructor(bytes: Uint8Array) {
        this._bytes = bytes;
        this._view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    }

    get position(): number {
        return this._pos;
    }

    remaining(): number {
        return this._bytes.length - this._pos;
    }

    readTag(): [number, WireType] {
        const tag = this.uint32();
        return [tag >>> 3, (tag & 7) as WireType];
    }

    uint32(): number {
        let result = 0;
        let shift = 0;
        while (shift < 35) {
            const byte = this._bytes[this._pos++];
            result |= (byte & 0x7f) << shift;
            if ((byte & 0x80) === 0) {
                return result >>> 0;
            }
            shift += 7;
        }
        throw new Error("Varint too long");
    }

    int32(): number {
        return this.uint32() | 0;
    }

    bool(): boolean {
        return this.uint32() !== 0;
    }

    int64(): bigint {
        let result = 0n;
        let shift = 0n;
        while (shift < 64n) {
            const byte = BigInt(this._bytes[this._pos++]);
            result |= (byte & 0x7fn) << shift;
            if ((byte & 0x80n) === 0n) {
                return BigInt.asIntN(64, result);
            }
            shift += 7n;
        }
        throw new Error("Varint64 too long");
    }

    float(): number {
        const value = this._view.getFloat32(this._pos, true);
        this._pos += 4;
        return value;
    }

    double(): number {
        const value = this._view.getFloat64(this._pos, true);
        this._pos += 8;
        return value;
    }

    string(): string {
        const length = this.uint32();
        const slice = this._bytes.subarray(this._pos, this._pos + length);
        this._pos += length;
        return new TextDecoder().decode(slice);
    }

    bytes(): Uint8Array {
        const length = this.uint32();
        const slice = this._bytes.subarray(this._pos, this._pos + length);
        this._pos += length;
        return slice.slice();
    }

    message<T>(decode: (reader: ProtobufReader) => T): T {
        const length = this.uint32();
        const end = this._pos + length;
        const nested = new ProtobufReader(this._bytes.subarray(this._pos, end));
        const value = decode(nested);
        this._pos = end;
        return value;
    }

    skip(wireType: WireType): void {
        switch (wireType) {
            case WireType.Varint:
                this.uint32();
                break;
            case WireType.Fixed64:
                this._pos += 8;
                break;
            case WireType.LengthDelimited:
                this._pos += this.uint32();
                break;
            case WireType.Fixed32:
                this._pos += 4;
                break;
            default:
                throw new Error(`Unsupported wire type ${wireType}`);
        }
    }
}
