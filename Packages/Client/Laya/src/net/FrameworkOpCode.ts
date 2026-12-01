/** 框架层 OpCode，与 C# OpCode / OpCodeType 一致。 */
export const OpCodeType = {
    OuterMessage: 1,
    OuterRequest: 2,
    OuterResponse: 3,
    OuterRoamingMessage: 4,
    OuterRoamingRequest: 5,
    OuterRoamingResponse: 6,
    OuterHandshakeRequest: 252,
    OuterHandshakeResponse: 253,
    OuterPingRequest: 254,
    OuterPingResponse: 255,
} as const;

export const FrameworkOpCode = {
    HandshakeRequest: 2113929217,
    HandshakeResponse: 2122317825,
    PingRequest: 2130706433,
    PingResponse: 2139095041,
} as const;

export function getProtocolType(opcode: number): number {
    return (opcode >>> 23) & 0xff;
}
