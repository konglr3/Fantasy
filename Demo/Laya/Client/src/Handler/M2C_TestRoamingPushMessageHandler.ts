import type { M2C_TestRoamingPushMessage } from "../Generate/NetworkProtocol/OuterMessage";

/** 接收 Map 经 Terminus.SendToClient 推来的消息。 */
export class M2C_TestRoamingPushMessageHandler {
    private static readonly _queue: string[] = [];
    private static _waiter: { resolve: (tag: string) => void } | null = null;

    static handle(message: M2C_TestRoamingPushMessage): void {
        const tag = message.Tag ?? "";
        if (M2C_TestRoamingPushMessageHandler._waiter) {
            const waiter = M2C_TestRoamingPushMessageHandler._waiter;
            M2C_TestRoamingPushMessageHandler._waiter = null;
            waiter.resolve(tag);
            return;
        }
        M2C_TestRoamingPushMessageHandler._queue.push(tag);
    }

    static clear(): void {
        M2C_TestRoamingPushMessageHandler._queue.length = 0;
    }

    static next(): Promise<string> {
        if (M2C_TestRoamingPushMessageHandler._queue.length > 0) {
            return Promise.resolve(M2C_TestRoamingPushMessageHandler._queue.shift()!);
        }
        return new Promise((resolve) => {
            M2C_TestRoamingPushMessageHandler._waiter = { resolve };
        });
    }
}
