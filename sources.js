'use strict';
// Only public product identifiers and well-known system services. No user-specific identifiers.
const index=new Map();
function identify(keys,title,group,work,check){
  for(const key of keys.split('|'))index.set(key.toLowerCase(),{title,group,work,check});
}
identify('com.openai.codex|Codex','Codex','AI',tr('桌面 App 和它啟動的工具可能共用同一組紀錄。'),tr('可在「磁碟寫入來源」查看子程序。codex 負責開發工作，Renderer 負責顯示畫面。'));
identify('com.openai.chat|com.openai.sky.dive|ChatGPT','ChatGPT','AI',tr('OpenAI 的桌面版 App。'),tr('可對照開啟語音或傳送檔案的時段。'));
identify('com.anthropic.claudefordesktop|Claude','Claude','AI',tr('這組紀錄可能包含 Claude 桌面版、背景服務與開發工具。'),tr('在「磁碟寫入來源」查看哪個子程序寫入最多。'));
identify('Claude Code|claude-code','Claude Code','AI',tr('Claude 的命令列開發工具。'),tr('可對照執行腳本、編輯專案或處理長對話的時段。'));
identify('Codex CLI',tr('Codex 命令列工具'),'AI',tr('從終端機或其他 App 啟動的 Codex 工具。'),tr('請對照工作時段和程序名稱。'));
identify('Antigravity CLI',tr('Antigravity 命令列工具'),'AI',tr('從終端機或其他 App 啟動的 Antigravity 工具。'),tr('請對照工作時段和程序名稱。'));
identify('com.google.antigravity|Antigravity|agy','Antigravity','AI',tr('Google 的 AI 開發工具，可啟動編輯器、語言伺服器和命令列程序。'),tr('可對照專案索引、建置或工具執行的時段。'));
identify('Gemini|com.google.GeminiMacOS','Gemini','AI',tr('Google 的 AI 助理。'),tr('可對照桌面 App 的使用時段。'));
identify('Cursor|com.todesktop.230313mzl4w4u92|cursor-agent','Cursor','AI',tr('含 AI 功能的程式編輯器。'),tr('可對照索引、擴充功能與編譯時段。'));
identify('Ollama|com.electron.ollama','Ollama','AI',tr('在本機下載並執行 AI 模型。'),tr('可對照模型下載與記憶體換出時間。'));
identify('com.microsoft.VSCode|Visual Studio Code|Code','Visual Studio Code','App',tr('程式編輯器和它啟動的擴充功能。'),tr('可對照專案索引及建置時段。'));
identify('com.google.Chrome|Google Chrome','Google Chrome','App',tr('瀏覽器可同時執行網頁、擴充功能和背景服務。'),tr('可對照網頁快取與下載時段。本程式不會讀取分頁網址。'));
identify('com.apple.Safari|Safari','Safari','App','',tr('可對照下載、網頁快取和影片播放時段。'));
identify('com.apple.Safari.SafeBrowsing.Service',tr('Safari 安全瀏覽'),'macOS',tr('Safari 檢查有害網站的背景服務。'),tr('可能在更新安全瀏覽資料。'));
identify('com.apple.backup.launcher|com.apple.backupd|backupd',tr('時光機備份'),'macOS',tr('負責備份和管理備份資料。'),tr('備份目的地可能是外接磁碟，請同時查看其他磁碟的寫入量。'));
identify('mds|mds_stores|mdworker|mdworker_shared|com.apple.Spotlight|corespotlightd|com.apple.corespotlightd|Spotlight',tr('Spotlight 搜尋索引'),'macOS',tr('建立檔案和 App 內容的搜尋索引。'),tr('大量新增檔案、接上磁碟或更新系統後，索引活動可能增加。'));
identify('com.apple.mobile.softwareupdated|softwareupdated|com.apple.softwareupdated',tr('系統軟體更新'),'macOS',tr('下載、解壓縮或準備安裝系統更新。'),tr('可到「系統設定」查看軟體更新。'));
identify('com.apple.mobileassetd|mobileassetd',tr('系統資源下載'),'macOS',tr('管理語音、字典及其他系統資源。'),tr('系統更新和安裝新功能時都可能寫入。'));
identify('siriknowledged|com.apple.siriknowledged',english?'Siri Knowledge':'Siri 知識服務','macOS',english?'Siri uses this service for vocabulary and context.':'Siri 透過這項服務處理詞彙與對話情境。','');
identify('com.apple.siriactionsd|siriactionsd',tr('Siri 與捷徑'),'macOS',tr('管理 Siri 和捷徑可使用的動作。'),tr('背景整理也會寫入，無法判定執行了哪個捷徑。'));
identify('com.apple.knowledge-agent|knowledge-agent|duetexpertd|com.apple.duetexpertd|BiomeAgent',tr('系統活動與建議'),'macOS',tr('整理裝置活動，供系統提供建議。'),tr('這裡只看程序寫入，不讀取活動內容。'));
identify('com.apple.nsurlsessiond|com.apple.nsurlsessiond_privileged|nsurlsessiond',tr('背景傳輸'),'macOS',tr('替 App 或系統服務下載及上傳資料。'),tr('多個 App 共用這項服務，無法只靠程序名稱找出是哪一個。'));
identify('com.apple.cfprefsd.xpc.agent|cfprefsd|com.apple.cfprefsd.xpc.daemon',tr('偏好設定'),'macOS',tr('代替 App 和系統儲存設定。'),tr('無法從這筆紀錄辨認是哪個 App 要求儲存。'));
identify('lsd|com.apple.lsd|com.apple.coreservices.launchservicesd',tr('App 與檔案關聯'),'macOS',tr('記錄哪些 App 可以開啟各種檔案。'),tr('安裝或更新 App 時可能需要重建關聯。'));
identify('com.apple.coreservices.useractivityd|useractivityd',tr('接續互通'),'macOS',tr('處理 Mac 與其他 Apple 裝置之間的接續功能。'),tr('無法從寫入量確認是哪部裝置。'));
identify('com.apple.cloudd|cloudd|bird|com.apple.bird',tr('iCloud 同步'),'macOS',tr('同步雲端資料與本機變更。'),tr('可在 Finder 查看同步進度。'));
identify('com.apple.photos|Photos|photoanalysisd|photolibraryd',tr('照片與圖庫'),'macOS',tr('管理照片、縮圖和圖庫索引。'),tr('可對照照片同步及匯入時段。'));
identify('com.apple.aned|aned',tr('神經網路引擎'),'macOS',tr('為多種機器學習功能提供運算服務。'),tr('多個 App 都可能呼叫它，無法指定是哪個 AI 工具。'));
identify('com.apple.coresymbolicationd|coresymbolicationd',tr('診斷符號快取'),'macOS',tr('整理程式除錯和當機報告用的對應資料（符號檔）。'),tr('可對照軟體更新和當機報告的時間。'));
identify('com.apple.WindowServer|WindowServer',tr('視窗顯示服務'),'macOS',tr('合成桌面與 App 視窗。'),tr('記憶體用量高時可對照當時開啟的視窗。'));
identify('com.apple.finder|Finder','Finder','macOS',tr('處理檔案瀏覽、複製和搬移。'),tr('若正在複製檔案，請確認目的地磁碟。'));
identify('com.apple.kernel_task|kernel_task',tr('系統核心'),'macOS',tr('包含系統代為處理的磁碟工作，可能和其他項目的紀錄重疊。'),tr('請對照記憶體換出、備份及其他磁碟。不能把核心寫入全部算成換出。'));
identify('com.apple.logd|logd',tr('系統日誌'),'macOS',tr('替系統與 App 儲存診斷訊息。'),tr('寫入可能來自多個服務。'));
identify('com.apple.timemachine|com.apple.TimeMachine',tr('時光機'),'macOS',tr('macOS 的備份工具。'),tr('請確認備份目的地。'));
identify('com.apple.dt.Xcode|Xcode|xcodebuild','Xcode','App',tr('Apple 的開發工具。'),tr('建置、模擬器或索引可能產生大量暫存檔。'));
identify('io.github.jason840709.MacSSDWear|Mac SSD Wear|MacSSDWear|local.ssdmonitor.macos|SSD Monitor|SSDMonitor|硬碟監測','Mac SSD Wear','App',tr('本程式和它啟動的背景工作。'),tr('紀錄會定時存檔，也會在設定變更、警報及結束時儲存。'));
identify('com.microsoft.teams2|Microsoft Teams','Microsoft Teams','App',tr('視訊會議與團隊通訊工具。'),tr('可對照會議及檔案下載時段。'));
identify('com.tinyspeck.slackmacgap|Slack','Slack','App',tr('團隊通訊工具。'),tr('可對照附件下載和快取變動。'));
identify('com.docker.docker|Docker|com.docker.backend','Docker','App',tr('執行容器並管理本機映像檔。'),tr('可對照映像檔下載和建置時段。'));
identify('com.apple.Virtualization.VirtualMachine|VirtualMachine',tr('虛擬機器'),'macOS',tr('為其他 App 執行虛擬作業系統。'),tr('虛擬磁碟可能存放在外接磁碟。'));
identify('com.apple.appstored|appstored',tr('App Store 更新'),'macOS',tr('下載和安裝 App。'),tr('可對照最近的 App 更新。'));
identify('com.apple.geod|geod',tr('地圖服務'),'macOS',tr('處理地圖和地點資訊。'),tr('多個 App 可能共用這項服務。'));
identify('com.apple.WebKit.WebContent|com.apple.WebKit.Networking',tr('網頁內容服務'),'macOS',tr('替瀏覽器及其他 App 處理網頁內容。'),tr('無法單靠這筆紀錄辨認網頁。'));
identify('com.aone.keka|Keka','Keka','App',tr('檔案壓縮與解壓縮工具。'),tr('可對照壓縮或解壓縮的時段與輸出位置。'));
identify('rclone|org.rclone.browser.next.lite','Rclone','App',tr('檔案傳輸與同步工具。'),tr('請分開看本機快取及傳輸目的地。'));
identify('now.typeless.desktop|Typeless','Typeless','AI',tr('語音聽寫工具。'),tr('可對照使用語音輸入的時段。'));
identify('python|python3|node|java|bash|zsh|sh|ruby',tr('指令與腳本'),tr('其他'),tr('這是執行程式碼的共用工具。'),tr('若看不到上層 App，無法只靠這個名字判斷誰啟動了它。'));
const hintNames={wal:tr('資料庫寫入日誌'),cache:tr('快取'),db:tr('本機資料庫'),log:tr('程式日誌'),jsonl:tr('JSONL 資料檔'),build:tr('建置產物'),tmp:tr('暫存檔'),file:tr('其他檔案')};
function bio(k){
 const v=index.get(k.toLowerCase());
 if(v)return v.title===tr('指令與腳本')?{...v,title:k}:v;
 const apple=k.startsWith('com.apple.'),unknown=k==='unknown';
 return {title:unknown?tr('來源不明'):k.replace(/^com\.apple\./,''),group:apple?'macOS':k.includes('.')?tr('其他'):'App',
 work:unknown?tr('系統未提供可辨認的名稱。'):apple?tr('Apple 的程序或服務，尚無更詳細的功能說明。'):tr('目前只能辨認程式名稱，無法確認它執行的功能。'),
 check:tr('可對照高峰時間及當時正在執行的工作。')};
}
