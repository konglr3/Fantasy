/*
 * 来源：oops-net/assets/script/net/custom/NetConfig.ts（二次开发）
 * 默认配置可被业务项目覆盖。
 */
export class NetConfig {
    /** 游戏服地址 */
    public static gameIp: string = "127.0.0.1";
    /** 游戏服 WebSocket 端口（Fantasy Gate outer.protocol = WebSocket） */
    public static gamePort: string = "20001";
}
