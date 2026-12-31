<p align="center">
  <img src="assets/icon.png" width="72" alt="Mac SSD Wear 圖示">
</p>

<h1 align="center">Mac SSD Wear</h1>

<p align="center">
  <a href="README.md">English</a> · <strong>繁體中文</strong>
</p>

## 開發動機

看到 SSD 的累計寫入量一直增加，我想知道當時是 AI 工具在工作、瀏覽器在存快取、時光機在備份，還是 macOS 把記憶體裡的資料移到了磁碟。Mac SSD Wear 把這幾件事的時間對在一起，讓你從一個寫入尖峰查到當時活動的程式。

[已發布版本](https://github.com/jason840709/Mac-SSD-Wear/releases) · [自行建置](DEVELOPMENT.md)

![總覽顯示近 1 小時、近 24 小時、開機後及 SSD 累計寫入量](assets/overview-zh.png)

## 寫入尖峰與程式活動

1. 在「總覽」把游標移到亮點旁，看該段時間的平均寫入速率。點一下就能查當時的程式。
2. 在「磁碟寫入來源」切換時段，再選 AI、App 或 macOS。圖表顯示磁碟寫入，程式清單列出所有磁碟上可辨認的寫入。外接磁碟也算在內，兩個總量無法直接相減。
3. 「本 App 取樣」有程序明細。「macOS 歷史紀錄」能回查系統保留的程式群組，資料範圍隨電腦而異。

## 選單列燈號

<p align="center">
  <img src="assets/menu-zh.png" width="368" alt="選單列面板顯示 SSD、RAM 和交換檔用量">
</p>

| 燈號 | 最新取樣 |
| --- | --- |
| 綠 | 沒有新增換出。其他程式仍可能寫入 SSD。 |
| 橘 | 有新增換出，近一分鐘的總量還沒達到紅燈門檻。 |
| 紅 | 有新增換出，近一分鐘的總量達到門檻。預設為 384 MB。 |
| 灰 | 已暫停，或還沒有兩次可以比較的讀數。 |

記憶體和交換檔採二進位換算，每 MB 為 1,048,576 位元組。換出是指 macOS 把部分記憶體資料暫存到啟動磁碟。外圈顯示 RAM 用量。內圈顯示交換檔已用量占目前配置容量的比例。macOS 會自行調整這個容量，即使燈號轉綠，交換檔也可能還占著空間。[Apple 的記憶體說明](https://support.apple.com/zh-tw/guide/activity-monitor/actmntr1004/mac)

以上畫面均使用模擬資料。

## 安裝

從[發布頁面](https://github.com/jason840709/Mac-SSD-Wear/releases)下載檔名以 -macOS.zip 結尾的壓縮檔。若已開啟舊版，先按 ⌘Q 結束。解壓縮後把 **Mac SSD Wear** 拖進「應用程式」，按兩下開啟。不需另裝套件或使用管理員帳號。

建置目標為 macOS 13 以上，包含 Apple Silicon 和 Intel，目前只在 Apple Silicon 實測。這是本機簽章版本，未經 Apple 公證。若 macOS 阻止開啟，請先確認來源，再參考 [Apple 說明](https://support.apple.com/zh-tw/102445) 或自行建置。

在「設定 → 語言」可選繁體中文、英文或跟隨系統。關閉視窗後，點選單列的磁碟圖示可以叫回主視窗。按 ⌘Q 即可完全結束。

## 寫入量、警報與健康度

- **寫入量**　開機後寫入量來自 macOS 的內建磁碟計數器。近 1 小時和近 24 小時需要先前的讀數，資料不完整時會標出涵蓋時間。SSD 累計寫入量由控制器回報。
- **警報紀錄**　每次重新達到門檻都會留下紀錄。同類通知每小時最多發送一次。記憶體用量和磁碟寫入量各有取樣時間，無法單靠 RAM 用量判斷誰造成換出。
- **SSD 健康度**　耗損百分比取自 NVMe SMART。App 會讀取可用的機型、容量及 NAND 廠牌資訊。按目前比例換算的寫入量只供試算，不能當成原廠額定總寫入量（TBW）或故障期限。[估算方式與公開讀數](HARDWARE.md)

## 隱私與資料

監測只在本機執行，不需登入，不上傳統計，也不讀取對話或文件內容。紀錄存放在本機 SQLite 資料庫，預設保留 200 天。開啟大檔監看後，程式檢查所選資料夾及子資料夾內的檔案大小變化。檔案達到門檻時，會儲存路徑、大小與時間。在設定可關閉系統紀錄匯入、檔案類別辨認及資料夾監看，也可以清除紀錄。點選 GitHub 或資料來源連結時，才會使用瀏覽器開啟該網頁。

## 開發、來源與授權

開發者為 [Jason Chen](https://github.com/jason840709)。本專案參考 Windows 版 [Yanling-tw/ssd-monitor](https://github.com/Yanling-tw/ssd-monitor) 及早期 Mac 移植版。詳見[開發說明](DEVELOPMENT.md)和 [MIT 授權](LICENSE)。
