<p align="center">
  <img src="assets/icon.png" width="72" alt="Mac SSD Wear icon">
</p>

<h1 align="center">Mac SSD Wear</h1>

<p align="center">
  <strong>English</strong> · <a href="README.zh-Hant.md">繁體中文</a>
</p>

## Why I built Mac SSD Wear

When the write counter jumps, I want to know what was running. Was an AI tool building an app, a browser filling its cache, Time Machine making a backup, or macOS moving memory to disk? Mac SSD Wear puts the timings together so you can investigate a spike.

[Published versions](https://github.com/jason840709/Mac-SSD-Wear/releases) · [Build from source](DEVELOPMENT.md)

## Tracing a write spike

1. Hover over a point in **Overview** to see the average write rate for that interval. Select the point to inspect the processes.
2. In **Disk writers**, choose an interval. The chart and list sum the same process writes across all drives. Select AI, App, macOS or Other to narrow both.
3. Check how much time the app recorded. Compare the drive and process counters to see which recorded more and by how much.
4. Compare swap activity and kernel writes for the same period. **macOS history** can reveal background services. Kernel writes may include work done on behalf of apps, so they appear separately.

## The menu bar light

| Light | Current load |
| --- | --- |
| Green | Normal. Brief writes or swap-outs when you open or close an app do not trigger an alert on their own. |
| Orange | Elevated memory pressure, frequent swap-outs or sustained SSD writes. |
| Red | Critical memory pressure, heavy swapping in both directions or sustained heavy SSD writes. Open the panel to see which apps were writing. |
| Gray | Tracking is paused or the app is waiting for readings. |

**A white dot** marks an event you haven't reviewed. Open the menu bar panel and select **New event** or **Last event** to see the writers and memory changes at the time. The record stays available after the light turns green.

**Recent activity** ranks apps by the amount they wrote in the last five minutes. The panel refreshes disk readings every three seconds. If tracking just started, the panel shows how much time it covers. Process totals cover all drives. The panel lists internal SSD writes separately.

For memory and swap, 1 MB represents 1,048,576 bytes. When macOS swaps out, it moves some data from RAM to the startup disk. The outer ring shows RAM usage. The inner ring shows the share of allocated swap space in use. macOS adjusts that allocation, and swap files can remain in use after the light turns green. [Apple’s memory guide](https://support.apple.com/guide/activity-monitor/actmntr1004/mac)

## Install

Download the file ending in -macOS.zip from [Releases](https://github.com/jason840709/Mac-SSD-Wear/releases). Quit any earlier version with ⌘Q. Unzip the file, drag **Mac SSD Wear** to **Applications**, and open it. The app uses built-in macOS frameworks. It needs no separate runtime or administrator account.

The universal binary targets macOS 13 or later on Apple Silicon and Intel. Tested on Apple Silicon only. It has a local ad hoc signature and has not been notarized by Apple. If macOS blocks it, verify the source and follow [Apple's guidance](https://support.apple.com/en-us/102445) or build it yourself.

Open **Settings → Language** for English, Traditional Chinese or the system default. Click the drive icon in the menu bar to reopen the window. Press ⌘Q to quit.

## Writes, alerts and health

- **Writes** since boot come from macOS drive counters. The last hour and the last 24 hours require earlier readings. The app labels partial coverage. The drive controller reports lifetime writes.
- **Alert history** keeps up to 100 records. When orange turns red, the same record updates. A new episode after recovery gets a new record. Red notifications are limited to one per hour.
- **SSD health** shows rated TBW or a clearly labeled unofficial estimate. [Methods and reference readings](HARDWARE.md)

## Privacy

Monitoring runs locally. No analytics or sign-in. The app never reads conversations or document contents. History is stored in SQLite for 200 days by default. Optional folder tracking watches size changes in the selected folder and its subfolders. A file reaching the threshold is logged with its path, size and time. You can turn off system history imports, file type checks and folder watching, or clear records in Settings. GitHub and reference links open in your browser only when clicked.

## Development, credits and license

Developed by [Jason Chen](https://github.com/jason840709). Inspired by the Windows project [Yanling-tw/ssd-monitor](https://github.com/Yanling-tw/ssd-monitor) and an earlier Mac port. See [development notes](DEVELOPMENT.md) and the [MIT license](LICENSE).
