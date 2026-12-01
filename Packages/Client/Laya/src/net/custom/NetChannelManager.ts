/*
 * 来源：oops-net/assets/script/net/custom/NetChannelManager.ts（二次开发）
 * 多项目可直接引用，或复制后按业务改通道定义。
 */
import { MessageRegistry } from "../MessageRegistry";
import { Session } from "../Session";
import { NetConfig } from "./NetConfig";

export enum NetChannelType {
    Game = 0,
}

export class NetChannelManager {
    public game: Session | null = null;

    /** 连接游戏服务器（完成 Fantasy 握手后可用） */
    async gameConnect(registerProtocols?: (register: typeof MessageRegistry.register) => void): Promise<Session> {
        registerProtocols?.(MessageRegistry.register.bind(MessageRegistry));
        this.game = await Session.connect(`${NetConfig.gameIp}:${NetConfig.gamePort}`, {
            autoReconnect: 0,
        });
        return this.game;
    }

    gameClose(): void {
        this.game?.dispose();
        this.game = null;
    }
}

export const netChannel = new NetChannelManager();
