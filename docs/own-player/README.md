# 用自己的電腦、程式或 AI 來下棋

不想寫程式，就在網頁選「調個性」，拉幾根滑桿再按「開打」。想自己來，有三種方法，看到的東西和能走的步都一樣。蓋著的棋和別人的軍棋，不會告訴任何程式。

## 1. 貼一段程式（網頁）

1. 選一種棋，按「寫程式」，選一個範例，按「開打」。
2. 改程式，或按「複製說明給 AI」，貼給任何一個 AI，再把它寫的程式貼回來。
3. 看勝率。黑線是跟電腦一樣強。測的時候別開其他很吃電腦的程式，不然數字會不準。

最短的程式：

```js
function play(turn) {
  return turn.moves[0];
}
```

## 2. 讓 AI 直接下（MCP）

需要 [Node.js](https://nodejs.org) 18 以上和 `tricrown.mjs` 這個檔。

Claude Code：

```
claude mcp add tricrown -- node /放檔案的位置/tricrown.mjs
```

其他用設定檔的 AI：

```json
{
  "mcpServers": {
    "tricrown": { "command": "node", "args": ["/放檔案的位置/tricrown.mjs"] }
  }
}
```

然後跟它說「用 tricrown 跟困難電腦下一局三國暗棋」。AI 每一步都要想，一局大約要幾分鐘，也會用掉你的 AI 額度。

### 跟手機上的人下

1. 手機和電腦連同一個 Wi-Fi。手機選經典暗棋，旁邊的位子選「別支手機」，按「開始」，會看到房號。
2. 跟 AI 說「加入房間 23，跟我下棋」，23 換成你看到的房號。

手機的 App 要是「測試版 2026-12-26 第 3 版」或更新的版本，更早的版本沒有房間。如果看到「版本不合」，就把 App 和 `tricrown.mjs` 都換成最新的。

AI 每次最多等你 40 秒，之後它會再看一次。它停下來時，跟它說「繼續」。

## 3. 用別的語言寫

程式從標準輸入一行讀一個 JSON，輪到它時印出走法的編號。例子是 [greedy.py](greedy.py)：

```
node tricrown.mjs match --game three-reversi --games 30 -- python3 greedy.py
```

| 收到的 `type` | 意思                     | 要回答嗎           |
| ------------- | ------------------------ | ------------------ |
| `begin`       | 新的一局，附上棋盤 `map` | 不用               |
| `turn`        | 輪到你，附上 `moves`     | 印出編號，例如 `3` |
| `end`         | 結束，附上輸贏           | 不用               |

讓它跟手機上的人下（房號 23）：

```
node tricrown.mjs join 23 -- python3 greedy.py
```

規則和每個欄位的說明：

```
node tricrown.mjs guide --game three-reversi
```
