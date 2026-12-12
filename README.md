# 俄羅斯方塊

手機網頁版的落下方塊消除遊戲。用的是純 HTML / CSS / JavaScript，不需要任何建置工具，可以直接放到 GitHub Pages 上玩。

## 檔案說明

| 檔案            | 說明                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------- |
| `index.html`    | 頁面結構（資訊列、遊戲區、觸控按鈕）                                                              |
| `style.css`     | 復古掌機風格的機身與按鍵（十字鍵、A/B、SELECT/START），內嵌深色彩色遊戲畫面，針對手機直式畫面設計 |
| `game.js`       | 遊戲邏輯、繪圖、觸控手勢與鍵盤操作                                                                |
| `manifest.json` | 讓手機可以「加入主畫面」，以全螢幕方式開啟                                                        |
| `icon.svg`      | 網站／主畫面圖示                                                                                  |

## 操作方式

### 手機（復古掌機風格按鍵）

- **十字鍵 ◀ ▶**：移動（長按可連續移動）
- **十字鍵 ▼**：加速下落；**▲**：直接落底
- **A**：順時針旋轉；**B**：逆時針旋轉
- **SELECT**：保留方塊；**START**：開始／暫停
- 也可以直接在螢幕上操作：點擊旋轉、左右滑動移動、向下快滑落底、向上滑保留

### 電腦鍵盤

- ← →：移動
- ↓：加速下落
- ↑ / X：順時針旋轉；Z：逆時針旋轉
- 空白鍵：直接落底
- C / Shift：保留
- P / Esc：暫停
- Enter：開始／暫停

## 遊戲規則

- 排滿一整行就會消除並得分：1 行 100、2 行 300、3 行 500、4 行 800（再乘上等級）
- 加速下落每格 +1 分，直接落底每格 +2 分
- 每消除 10 行升一級，下落速度變快
- 方塊堆到頂端時遊戲結束
- 最高分存在瀏覽器的 localStorage 裡

## 部署到 GitHub Pages

1. 在 GitHub 建立新的 repository（例如 `block-stack`）
2. 把 `game` 資料夾**裡面的所有檔案**上傳到 repository 根目錄：
   ```bash
   cd game
   git init
   git add .
   git commit -m "Add Block Stack game"
   git branch -M main
   git remote add origin https://github.com/<你的帳號>/block-stack.git
   git push -u origin main
   ```
   （也可以在 GitHub 網頁上用「Add file → Upload files」直接拖拉上傳）
3. 到 repository 的 **Settings → Pages**
4. **Source** 選「Deploy from a branch」，Branch 選 `main`、資料夾選 `/ (root)`，按 Save
5. 等一到兩分鐘，就可以用 `https://<你的帳號>.github.io/block-stack/` 開始玩

> 如果你想把整個 `game` 資料夾放在 repository 裡（而不是根目錄），網址就會是 `https://<你的帳號>.github.io/<repo>/game/`。

## 在本機測試

直接用瀏覽器打開 `index.html` 就可以玩。如果要用手機在同一個網路下測試：

```bash
cd game
python3 -m http.server 8000
```

然後用手機瀏覽器打開 `http://<電腦的 IP>:8000`。

## 小技巧

- 在手機瀏覽器選「加入主畫面」，就能以全螢幕 App 的方式開啟
- 切換到其他 App 或分頁時，遊戲會自動暫停

## 更新版本時
`index.html` 裡的 `style.css?v=…`、`game.js?v=…` 後面的數字是版本號。修改 CSS 或 JS 後，請把對應的數字加 1，手機瀏覽器才不會繼續使用快取的舊檔案，造成畫面跑版。
