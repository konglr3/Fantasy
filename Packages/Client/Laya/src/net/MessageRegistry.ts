import type { MessageDecoder, MessageRegistration } from "./Message";

/** OpCode → 反序列化工厂 */
export class MessageRegistry {
    private static readonly _map = new Map<number, MessageRegistration>();

    static register(opcode: number, decode: MessageDecoder, responseOpcode?: number): void {
        this._map.set(opcode, { decode, responseOpcode });
    }

    static get(opcode: number): MessageRegistration | undefined {
        return this._map.get(opcode);
    }

    static clear(): void {
        this._map.clear();
    }
}
