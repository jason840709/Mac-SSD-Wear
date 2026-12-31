<p align="center">
  <img src="assets/icon.png" width="72" alt="Mac SSD Wear icon">
</p>

<h1 align="center">Mac SSD Wear</h1>

<p align="center">
  <strong>English</strong> · <a href="README.zh-Hant.md">繁體中文</a>
</p>

## Why Mac SSD Wear?

An SSD can report how many terabytes it has written. That number alone won't tell you whether an AI coding session, a browser, a backup or macOS itself was busy at the time.

I built Mac SSD Wear to put those clues on one timeline. Pick a spike to see which processes and services were writing, what they do, and whether the Mac was also moving memory to disk.

[**Download for macOS**](https://github.com/jason840709/Mac-SSD-Wear/releases/download/v3.1.0/Mac-SSD-Wear-3.1.0-macOS.zip) · [Release notes](https://github.com/jason840709/Mac-SSD-Wear/releases/latest) · [Build from source](DEVELOPMENT.md)

![Overview with simulated SSD writes, memory use and write sources](assets/overview-en.png)

## What you can see

- **Write sources** groups processes by AI tools, apps, macOS services and other utilities. Select a source to see its peak interval and file activity clues, such as cache or database files. Switch to **System history** to explore the records macOS still retains.
- **Memory & swap** shows when macOS moved pages to disk. The menu bar dot tracks new swap-outs over roughly the last minute. Green means none, orange means some and red means the threshold was reached. Gray means tracking is paused or data is unavailable. The default red threshold is 384 MiB.
- **SSD health** shows the model, lifetime host writes, power-on hours, temperature, media errors and wear when the drive reports them. You can add a first-use date and the manufacturer's rated endurance (TBW).

<p align="center">
  <img src="assets/menu-en.png" width="332" alt="Menu bar panel with simulated readings">
</p>

*All screenshots use simulated data.*

## Install

Unzip the [Mac app](https://github.com/jason840709/Mac-SSD-Wear/releases/download/v3.1.0/Mac-SSD-Wear-3.1.0-macOS.zip), drag **Mac SSD Wear** to **Applications**, and open it. The app uses built-in macOS frameworks. It needs no separate runtime or administrator account.

The universal binary targets macOS 13 or later on Apple Silicon and Intel. Tested on Apple Silicon only. It has a local ad hoc signature and has not been notarized by Apple. If macOS blocks it, verify the source and follow [Apple's guidance](https://support.apple.com/en-us/102445) or build it yourself.

Open **Settings → Language** for English, Traditional Chinese or the system default. Click the drive icon in the menu bar to reopen the window. Press ⌘Q to quit.

## Interpreting the numbers

Internal drive counters measure total writes. Process totals span **all drives** and can miss short-lived or restricted processes. A percentage in the writer ring shows that source's share of identified writes. It cannot measure how much of the SSD's wear that app caused.

Swap-outs and open files are clues. They cannot prove which process caused a swap-out or how much it wrote to an individual file. The app estimates time to 100% reported wear only after 30 days of observation, readings on at least 10 dates and a rise of at least two percentage points. It cannot predict when an SSD will fail.

## Privacy

Monitoring runs locally. No analytics or sign-in. The app never reads conversations or document contents. History is stored in SQLite for 200 days by default. Optional large-file tracking records paths in the selected folder. You can turn off system history imports, file activity clues and folder watching, or clear records in Settings. GitHub links open in your browser only when clicked.

## Development, credits and license

Developed by [Jason Chen](https://github.com/jason840709). Inspired by the Windows project [Yanling-tw/ssd-monitor](https://github.com/Yanling-tw/ssd-monitor) and an earlier Mac port. See [development notes](DEVELOPMENT.md) and the [MIT license](LICENSE).
