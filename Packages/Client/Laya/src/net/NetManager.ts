/*
 * 网络节点管理类
 * 来源：oops-net/assets/script/net/NetManager.ts（二次开发）
 */
import { NetConnectOptions, NetNode } from "./NetNode";

export class NetManager {
    private static _instance: NetManager;
    protected _channels: { [key: number]: NetNode } = {};

    static getInstance(): NetManager {
        if (!this._instance) {
            this._instance = new NetManager();
        }
        return this._instance;
    }

    setNetNode(node: NetNode, channelId: number = 0): void {
        this._channels[channelId] = node;
    }

    getNetNode(channelId: number = 0): NetNode | null {
        return this._channels[channelId] ?? null;
    }

    removeNetNode(channelId: number): void {
        delete this._channels[channelId];
    }

    connect(options: NetConnectOptions, channelId: number = 0): boolean {
        if (this._channels[channelId]) {
            return this._channels[channelId].connect(options);
        }
        return false;
    }

    close(code?: number, reason?: string, channelId: number = 0): void {
        if (this._channels[channelId]) {
            this._channels[channelId].close(code, reason);
        }
    }
}
