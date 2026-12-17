# ya-kit

安裝嚮導幫學員裝的 Claude Code 外掛。學員不用自己加這個 marketplace，嚮導的腳本會下載固定的 commit 安裝。

| 外掛 | 做什麼 | 來源 |
|---|---|---|
| `ya-panes` | 對話旁邊的三個窗格：Decide（把回覆裡要你決定的事變成選項）、Prompt（送出前檢查輸入框的草稿）、Outputs（列出這個對話產生的檔案） | 從 session-panes 0.29.0（cc922ed）複製一次，拿掉 Handoff、History、Threads 三個窗格，之後各自維護 |

## 手動安裝

```bash
claude plugin marketplace add tianheng-ai/ya-kit
claude plugin install ya-panes@ya-kit
```

裝好後完全結束 Claude Desktop 再打開，開新對話就會看到窗格。

## 設定

| 選項 | 預設 | 用途 |
|---|---|---|
| `reviewModel` | `sonnet` | Prompt 窗格的 Review 用哪個模型：`sonnet` 或 `opus`。宥安學員預設 Sonnet，比較省額度；改成 opus 後，Opus 不能用時會自動改用 Sonnet |

## 更新外掛

改完推到 main 之後，安裝嚮導的 `panel-panes.sh`、`panel-panes.ps1` 要改成新的 commit，學員才拿得到。

## 授權

MIT，見 `LICENSE`。
