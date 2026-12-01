# Fantasy Laya Demo Client

对应 `Demo/Unity` / `Demo/DotNet` 的 LayaAir TypeScript 调用案例。

## 结构

- `src/`：Examples、Handler、Generate
- `packages/fantasy-laya`：目录联接 → `Packages/Client/Laya`（Laya 用 `~/packages/...` 引用）
- `../Server/`：复用 DotNet Demo 服务端，外网 **WebSocket :20001**

## 引用方式

LayaAir 编译器认 `~/packages/*`，不要用 npm 风格的 `@fantasy/laya` 作为运行时导入（可作别名兼容）：

```ts
import { Session, MessageRegistry } from "~/packages/fantasy-laya/src";
```

若重新 clone 后联接丢失，在 `Demo/Laya/Client` 执行：

```bat
mklink /J packages\fantasy-laya ..\..\..\Packages\Client\Laya
```

## 运行

1. 启动服务器：`cd Demo/Laya/Server && dotnet run`
2. 用 LayaAir IDE 打开 `Demo/Laya/Client`，运行游戏

## 重新导出协议

```bash
cd Tools/ProtocolExport/ProtocolExport
dotnet run --no-launch-profile -- -p ../NetworkProtocol -o c:ts=../../../Demo/Laya/Client/src/Generate/NetworkProtocol
```
