import type { ProtobufReader, ProtobufWriter } from "../serialize/Protobuf";

export interface IMessage {
    opcode(): number;
    encode(writer: ProtobufWriter): void;
}

export interface IRequest<TResponse extends IResponse = IResponse> extends IMessage {
}

export interface IResponse extends IMessage {
    ErrorCode: number;
}

export type MessageDecoder = (reader: ProtobufReader) => IMessage;

export interface MessageRegistration {
    decode: MessageDecoder;
    /** 请求消息对应的响应 OpCode（仅 Request 有） */
    responseOpcode?: number;
}
