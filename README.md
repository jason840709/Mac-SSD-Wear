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

![Overview showing writes over the past hour, 24 hours, current boot and SSD lifetime](assets/overview-en.png)

## Tracing a write spike

1. Hover over a point in **Overview** to see the average write rate for that interval. Select the point to inspect the processes.
2. In **Disk writers**, choose a time range and filter apps by category. The drive graph covers the internal SSD. The app list includes identified writes on **all drives**, even external ones. Subtracting these totals can be misleading.
3. **App samples** includes process details. **macOS history** shows the app groups retained by the system. Availability varies by Mac.

## The menu bar light

<p align="center">
  <img src="assets/menu-en.png" width="368" alt="Menu bar panel showing drive, RAM and swap use">
</p>

| Light | Latest sample |
| --- | --- |
| Green | No new swap-outs. Apps can still write to the SSD. |
| Orange | New swap-outs. The last minute’s total is below the alert threshold. |
| Red | New swap-outs. The last minute’s total reached the threshold, 384 MB by default. |
| Gray | Paused or waiting for two comparable readings. |

For memory and swap, 1 MB represents 1,048,576 bytes. When macOS swaps out, it moves some data from RAM to the startup disk. The outer ring shows RAM usage. The inner ring shows the share of allocated swap space in use. macOS adjusts that allocation, and swap files can remain in use after the light turns green. [Apple’s memory guide](https://support.apple.com/guide/activity-monitor/actmntr1004/mac)

All screenshots use simulated data.

## Install

Download the file ending in -macOS.zip from [Releases](https://github.com/jason840709/Mac-SSD-Wear/releases). Quit any earlier version with ⌘Q. Unzip the file, drag **Mac SSD Wear** to **Applications**, and open it. The app uses built-in macOS frameworks. It needs no separate runtime or administrator account.

The universal binary targets macOS 13 or later on Apple Silicon and Intel. Tested on Apple Silicon only. It has a local ad hoc signature and has not been notarized by Apple. If macOS blocks it, verify the source and follow [Apple's guidance](https://support.apple.com/en-us/102445) or build it yourself.

Open **Settings → Language** for English, Traditional Chinese or the system default. Click the drive icon in the menu bar to reopen the window. Press ⌘Q to quit.

## Writes, alerts and health

- **Writes** since boot come from macOS drive counters. The last hour and the last 24 hours require earlier readings. The app labels partial coverage. The drive controller reports lifetime writes.
- **Alert history** keeps each new threshold crossing. Notifications are limited to one per type per hour. RAM snapshots and disk writes have separate timestamps. Memory use alone cannot identify the cause of a swap-out.
- **SSD health** reads wear from NVMe SMART and identifies the computer, storage capacity and NAND vendor when available. The proportional projection is a what-if calculation. It cannot establish rated endurance or predict a failure date. See [methods and public observations](HARDWARE.md).

## Privacy

Monitoring runs locally. No analytics or sign-in. The app never reads conversations or document contents. History is stored in SQLite for 200 days by default. Optional folder tracking watches size changes in the selected folder and its subfolders. A file reaching the threshold is logged with its path, size and time. You can turn off system history imports, file type checks and folder watching, or clear records in Settings. GitHub and reference links open in your browser only when clicked.

## Development, credits and license

Developed by [Jason Chen](https://github.com/jason840709). Inspired by the Windows project [Yanling-tw/ssd-monitor](https://github.com/Yanling-tw/ssd-monitor) and an earlier Mac port. See [development notes](DEVELOPMENT.md) and the [MIT license](LICENSE).
