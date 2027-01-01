# SSD 耗損、額定寫入量與壽命估算

[English](#reading-the-evidence)

## 讀數來源

| 顯示項目 | 讀數和用途 |
| --- | --- |
| 耗損百分比 | SSD 控制器依使用狀況估計耗損，透過 [NVMe SMART](https://learn.microsoft.com/en-us/windows/win32/api/nvme/ns-nvme-nvme_health_info_log) 的 Percentage Used 欄位回報。讀數可以超過 100%。 |
| 累計寫入 | SMART 的 Data Units Written 乘以 512,000 位元組，代表主機交給控制器的累計資料量。 |
| SMART 重大警告 | Critical Warning 旗標涵蓋備援空間、溫度和可靠度等狀況。媒體與資料完整性錯誤次數另列。沒有警告仍應定期備份。 |
| 可寫入總量（TBW） | 原廠額定值、自行填寫的數值或非官方估算。 |

以 M3 MacBook Air 為例，Apple 的[技術規格](https://support.apple.com/zh-tw/118551)列出可選容量。[拆機資料](https://www.ifixit.com/News/116077/everything-you-need-to-know-before-you-fix-a-macbook)顯示這類 MacBook 的儲存晶片焊在主機板上。程式從系統讀出機型和晶片，查看內建 SSD 的控制器有沒有提供 NAND 廠牌、類型與代號。這些欄位未必每台都有。

同為 AP0512Z 的公開紀錄中，有的控制器回報 [Toshiba](https://zenn.dev/ext_ta1/articles/apple_nand_architecture)，也有的回報 [SanDisk](https://ark.marianposaceanu.com/apple-ssd-pseudo-slc-apfs-swap)。[Kioxia 的說明](https://blog-us.kioxia.com/post/2025/12/10/enhancing-managed-flash-device-reliability-a-practical-guide)指出，工作負載會影響 NAND 實際寫入量和主機寫入量的比值。只知道顆粒廠牌，無法據此套用零售 SSD 的保固額度。

## 試算方法

健康度頁優先顯示原廠額定 TBW。沒有對應規格時，若已手動填寫就顯示該值，否則直接顯示非官方估算。優先以本機累計寫入量除以耗損比例。耗損低於 2% 或本機讀數不全時，改用同型號、同容量 SSD 的公開讀數，僅採計耗損 2% 到 99% 的樣本，逐筆換算後取中位數。沒有可用樣本的 Apple 內建 SSD，暫以磁碟容量的 3,000 倍粗估。

[Samsung 原廠保固規格](https://semiconductor.samsung.com/consumer-storage/support/warranty/) · [容量估算來源](https://eclecticlight.co/2026/02/26/how-long-will-my-macs-ssd-last/)

**累計寫入量試算**用目前的累計寫入量除以耗損比例。假設寫入 80 TB 時顯示 4%，且往後每寫入相同的資料量都造成相同耗損，則耗損達 100% 時約累計寫入 2,000 TB。如果讀數只多一格、顯示 5%，答案就會變成 1,600 TB。這個例子說明整數讀數有多敏感。兩個數值不構成信賴區間。程式只在耗損 2% 到 99%、且有累計寫入量時顯示這項試算。

**剩餘年限**需要持續追蹤同一顆 SSD。第一次與最近一次讀數須相隔至少 30 天，其中至少有 10 個不同的日期留下讀數，且耗損增加至少 2 個百分點。程式依這段期間平均每天增加的耗損，換算到 100% 還要多久。這些是本程式採用的顯示條件。實際負載會改變，無法用來預測故障日期。

## 公開實測對照

以下只收錄能核對 SSD 型號、累計主機寫入量和耗損百分比的讀數。先比對容量和 SSD 型號，再把機型與晶片相符的紀錄排在前面。沒有提供電腦機型的紀錄會另外標示。這些讀數取自使用中的個別裝置，不代表已寫到故障。速度測試和缺乏原始資料的轉述不列入。這些讀數只用於備用的 TBW 試算，不用來推算剩餘年限。

| SSD | 機型 / Mac | 容量 / Capacity | 累計寫入 / Host writes | 耗損 / Wear | 來源 / Source |
| --- | --- | --- | --- | --- | --- |
| AP0256Q | MacBook Air M1 | 256 GB | 97.8 TB | 5% | [DonanımHaber](https://forum.donanimhaber.com/apple-m1-mac-ana-konu--145093090-274) |
| AP0256Z | — | 256 GB | 8.04 TB | 0% | [Euler](https://blog.elvisiky.com/archives/vao0waLq) |
| AP0512Q | MacBook Air M1 | 512 GB | 0.502 TB | 0% | [V2EX](https://www.v2ex.com/t/884172) |
| AP0512Z | MacBook Air 13″ M3 | 512 GB | 13 TB | 0% | [Omarchy Mac Lab](https://lab.omarchy-mac.org/results/reports/oH23G76o6U8LwdBrEjVvNEKg) |
| AP0512Z | MacBook Pro 14″ M3 Pro | 512 GB | 56 TB | 2% | [Omarchy Mac Lab](https://lab.omarchy-mac.org/reports/YWFmyBoq8iSva6gi4712kd1J) |
| AP0512Z | MacBook Air M2 | 512 GB | 686 TB | 22% | [r/macbook](https://www.reddit.com/r/macbook/comments/1pc52zk/) |
| AP0512Z | Mac mini M4 | 512 GB | 96.5 TB | 6% | [Picklog](https://www.picklog.cc/blog/check-ssd-health-mac) |
| AP1024Z | — | 1 TB | 102 TB | 4% | [Beszel #1363](https://github.com/henrygd/beszel/issues/1363) |
| AP1024Z | MacBook Pro 14″ M4 | 1 TB | 54 TB | 2% | [Omarchy Mac Lab](https://lab.omarchy-mac.org/results/reports/J6SpPSMckdE3naBBS7Fkauzg) |
| AP1024Z | MacBook Pro 14″ M5 Pro | 1 TB | 20 TB | 1% | [Omarchy Mac Lab](https://lab.omarchy-mac.org/results/reports/mDkvgiNUXBx1BJePvB6KZ1qz) |
| AP1024Z | MacBook Pro 14″ M5 | 1 TB | 137 TB | 6% | [Omarchy Mac Lab](https://lab.omarchy-mac.org/results/reports/mkptaDXi98KJgTMqAEzdbbW8) |
| AP2048Z | — | 2 TB | 20.2 TB | 0% | [RZ Notes](https://rznotes.com/blog/mac-ssd-health-smartctl-swap/) |

## Reading the evidence

The controller estimates wear and reports it through the [NVMe SMART health log](https://learn.microsoft.com/en-us/windows/win32/api/nvme/ns-nvme-nvme_health_info_log). A drive can continue operating after 100% wear. The app reads warning flags separately from media errors. Lifetime host writes are Data Units Written multiplied by 512,000 bytes.

SSD health shows the manufacturer’s TBW rating first. If no rating matches, the app uses a manually entered value or shows an unofficial estimate. It divides lifetime writes by reported wear as a fraction. Below 2% wear or when readings are missing, it uses the median projection for matching drives with 2–99% wear. For Apple SSDs without usable samples, it uses 3,000 times the drive capacity as a rough estimate.

The table contains public snapshots, including self-reports. A dash means the Mac model was unavailable. The app matches the drive model and nominal capacity, then prioritizes a matching Mac family and chip. Some model names occur with different NAND suppliers. These records do not establish a failure threshold, an Apple warranty rating or a distribution of lifetimes.

The proportional projection divides host writes by the reported fraction of wear for readings between 2% and 99%. A second calculation adds one percentage point to show sensitivity to the coarse input. It does not define a confidence interval. A separate time estimate requires at least 30 elapsed days, samples on 10 distinct dates and at least two percentage points of additional wear on the same drive. It estimates the time to 100% at the observed rate. The software cannot predict when hardware will fail.

### 機型識別碼參考 / Model references

Model identifiers follow Apple’s lists for [MacBook Air](https://support.apple.com/en-us/102869), [MacBook Pro](https://support.apple.com/en-us/108052), [Mac mini](https://support.apple.com/en-us/102852), [Mac Studio](https://support.apple.com/en-us/102231), [iMac](https://support.apple.com/en-us/108054) and [Mac Pro](https://support.apple.com/en-us/102887). [Apple SSD endurance and TBW](https://eclecticlight.co/2022/12/05/how-to-estimate-an-ssds-working-life/) explains why third-party ratings are not a substitute for a model-specific rating.
