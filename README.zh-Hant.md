<p align="center">
  <img src="assets/icon.png" width="72" alt="Mac SSD Wear 圖示">
</p>

<h1 align="center">Mac SSD Wear</h1>

<p align="center">
  <a href="README.md">English</a> · <strong>繁體中文</strong>
</p>

## 設計動機

SSD 可以回報累計寫入了幾 TB。我更想知道的是，寫入量突然增加時，究竟是 AI 在跑開發工作、瀏覽器在存快取、時光機在備份，還是 macOS 正把記憶體裡的資料換到磁碟？

我做了 Mac SSD Wear，把這些線索放到同一條時間軸上。點選寫入高峰，就能查當時是哪個程序或服務在寫入、陌生的背景程序在做什麼，以及同一時段有沒有發生記憶體換出。

[**下載 Mac 版**](https://github.com/jason840709/Mac-SSD-Wear/releases/download/v3.1.0/Mac-SSD-Wear-3.1.0-macOS.zip) · [版本說明](https://github.com/jason840709/Mac-SSD-Wear/releases/latest) · [自行建置](DEVELOPMENT.md)

![總覽，使用模擬資料顯示內建 SSD 寫入量、記憶體用量和寫入來源](assets/overview-zh.png)

## 主要功能

- **寫入來源**依 AI 工具、App、macOS 和其他程序分類。點選程式，可查看它在哪個時段寫入最多，以及當時開著哪些類型的檔案，例如快取或資料庫。切到「系統紀錄」還能回查 macOS 保留的統計。
- **記憶體與換出**顯示哪些時段有資料從記憶體換到磁碟。選單列圖示右下角的燈號反映最近約 60 秒的換出量。綠燈表示沒有新增換出，橘燈表示開始換出，紅燈表示達到門檻，預設為 384 MiB。暫停或資料不足時顯示灰燈。
- **SSD 健康度**列出裝置回報的型號、累計寫入量、通電時間、溫度、儲存錯誤及耗損。可自行填入啟用日和原廠額定總寫入量（TBW）。

<p align="center">
  <img src="assets/menu-zh.png" width="332" alt="選單列快速面板，使用模擬資料">
</p>

*以上畫面均使用模擬資料。*

## 安裝

下載 [Mac 版壓縮檔](https://github.com/jason840709/Mac-SSD-Wear/releases/download/v3.1.0/Mac-SSD-Wear-3.1.0-macOS.zip)，解壓縮後把 **Mac SSD Wear** 拖進「應用程式」，按兩下開啟。不需另裝套件或使用管理員帳號。

建置目標為 macOS 13 以上，包含 Apple Silicon 和 Intel，目前只在 Apple Silicon 實測。這是本機簽章版本，未經 Apple 公證。若 macOS 阻止開啟，請先確認來源，再參考 [Apple 說明](https://support.apple.com/zh-tw/102445) 或自行建置。

在「設定 → 語言」可選繁體中文、英文或跟隨系統。關閉視窗後，點選單列的磁碟圖示可以叫回主視窗。按 ⌘Q 即可完全結束。

## 數字的意義與限制

內建 SSD 的寫入總量來自磁碟計數器。程序排行則涵蓋**所有磁碟**，也可能漏記短暫執行或權限受限的程序。圓環裡的百分比是該來源占可辨認寫入量的比例，無法據此計算它消耗了多少 SSD 壽命。

檔案類別和換出時間可以幫忙縮小範圍，無法確認哪個程式觸發換出，或它對各檔案寫了多少。觀察滿 30 天、至少有 10 天的讀數且耗損增加至少 2 個百分點後，程式才會估算多久達到 100% 耗損。這個估算無法預測 SSD 何時故障。

## 隱私與資料

監測只在本機執行，不需登入，不上傳統計，也不讀取對話或文件內容。紀錄存放在本機 SQLite 資料庫，預設保留 200 天。若開啟大檔監看，會記錄所選資料夾內達到大小門檻的檔案路徑。在設定可關閉系統紀錄匯入、檔案類別辨認及資料夾監看，也可以清除紀錄。點選 GitHub 連結才會另開瀏覽器。

## 開發、來源與授權

開發者為 [Jason Chen](https://github.com/jason840709)。本專案參考 Windows 版 [Yanling-tw/ssd-monitor](https://github.com/Yanling-tw/ssd-monitor) 及早期 Mac 移植版。詳見[開發說明](DEVELOPMENT.md)和 [MIT 授權](LICENSE)。
