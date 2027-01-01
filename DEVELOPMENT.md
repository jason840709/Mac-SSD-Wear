# Building Mac SSD Wear

Use the macOS Command Line Tools on an internal volume. The build has no package download step.

```sh
bash build.command
```

The default output is `dist/Mac SSD Wear.app`. Pass an empty output directory as the first argument for another build. The script creates an ad hoc signature and verifies both architectures.

## Live verification

Run the production app in Traditional Chinese with its existing history. With the main window open, bash tests/run.sh uses macOS Accessibility to press the time and category controls and read the visible amounts. It requires Node.js, Python 3 and the Mac toolchain. It does not launch a second app or generate records. In Disk writers, compare the chart total with the sum of visible process rows and the corresponding time buckets, allowing for display rounding. Check both data sources, every period and each category. Compare results at the same update time. Identical totals can be correct when extending the date range adds no observations. Check the coverage label and earliest actual reading.

Keep real screenshots and database extracts private. Do not use the earlier fixture or isolated QA runner to approve a release.

## Project layout

- `main.m` manages the AppKit window, menu, WebKit bridge, notifications, login items and folder events. `Language.h` selects the native language. `QuickPanel.h` and `Lamp.h` implement the popover, adaptive sampling intervals and memory pressure tracking.
- `Sensors.h` and `smart.h` read block-device counters, NVMe health, memory statistics and processes. Process writes cover all drives. The app uses a local digest of device metadata to avoid joining wear readings from different SSDs.
- `Power.h` reads retained PowerLog statistics when available. This is an undocumented, version-dependent macOS data source. The app can still collect its own samples when system history is missing.
- `Store.h` saves SQLite checkpoints. New installations use `~/Library/Application Support/Mac SSD Wear/`. An existing `SSD Monitor` data directory with history is reused to keep earlier records available. Quit the old app before opening the new one.
- `endurance.js` maps published model identifiers and reference readings, and computes projections. See [methods and sources](HARDWARE.md).
- `engine.js` runs in JavaScriptCore independently of the main window. `dashboard.html`, `language.js`, `ui.js`, `visual.js` and `sources.js` implement the local dashboard.

## Interpreting the data

The drive capacity shown by the controller can differ from the size of the startup volume. The app reads IOBlockStorageDriver byte counters and uses saved checkpoints on the same drive set and boot. It keeps minute aggregates for the moving boundary of recent windows, then drops those details after about 25 hours. Older hourly records remain usable. The overview, writer view and write alerts use observed intervals. The since-boot and lifetime totals are separate hardware and system counters. Explicit pauses, a counter reset and a device change break the comparison.

## How the light works

The app reads macOS memory pressure and tracks swap traffic separately from writes to the internal SSD. A high RAM percentage or a large swap file alone never triggers an alert. These are app defaults. They flag work worth checking and do not measure interface latency.

| Signal | Orange | Red |
| --- | --- | --- |
| Pressure | Warning for 30 seconds | Critical for 30 seconds |
| Swap | Repeated swap-outs totaling at least 384 MB in a minute | Orange swap activity plus a minute of elevated pressure and repeated swap-ins totaling at least 96 MB |
| Internal SSD | 10 MB/s over one minute | 20 MB/s over three minutes and at least 15 MB/s in the latest minute |
| One process | 5 MB/s over five minutes | 10 MB/s over five minutes |

The SSD rule requires activity in the latest reading and at least 75% of each interval. The process rule checks for steady writes from both the process and the internal drive. It requires continuous process coverage and other drives totaling at most 10% of internal writes. The process counters still cover all drives. The app cannot assign individual blocks to an app.

The light waits for 30 seconds of relief after orange or 60 seconds after red. A new event saves the observed interval, writers and memory use. An escalation to red updates the record. The live panel continues to roll forward independently. In Alert history, the steady writer view searches the last 24 hours of complete, consecutive minute records. It never creates retrospective alerts.

Hourly and daily totals only add a log entry. A new entry requires a drop below 90% of the configured limit, a full hour since the last high reading for hourly totals, or a new calendar day for daily totals.

Memory and swap use binary units. Disk and file sizes use decimal units. Swap estimates count pages. The controller counts bytes written to the device.

### Live checks

After an event, open the panel, note the interval and writers, switch to recent activity and return to the event. Check again after at least two disk updates and after a normal restart. Open a steady writer record and verify that the detail view uses the same minutes, process and amount. Check a quiet interval as well. If no red event occurs, leave that path unverified.

The design draws on [research on false alarms and verification](https://pubmed.ncbi.nlm.nih.gov/25224606/), [Prometheus alert timing](https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/) and [Google's use of short and long windows](https://sre.google/workbook/alerting-on-slos/). The numerical thresholds above are engineering choices for this app.

## Sampling intervals

| View | Memory | SSD and processes |
| --- | --- | --- |
| Menu bar panel | 1 s | 3 s |
| Main window | 1 s | 5 s |
| Hidden, minimized or closed | 2 s | 30 s |

Timers are approximate. Signs of heavy load shorten the background disk interval to five seconds. Health updates about every five minutes and system history about every four hours. Manual refresh and wake can request earlier samples. The app releases the main WebKit view when the window closes. Scheduling was informed by the separate [memory](https://github.com/exelban/stats/blob/v3.1.6/Modules/RAM/readers.swift) and [disk](https://github.com/exelban/stats/blob/v3.1.6/Modules/Disk/readers.swift) readers in Stats.

The 14-day average of internal writes requires three previous days with at least 95% coverage each. A drive's time to 100% estimated wear is extrapolated only after 30 days, readings on 10 distinct dates and an increase of at least two percentage points. If the user enters a rated write limit, the app can estimate time to that limit from cumulative drive readings spanning at least seven days. Both projections assume a steady workload. Neither predicts a hardware failure.

References include [Apple memory statistics](https://support.apple.com/guide/activity-monitor/actmntr1004/mac), [XNU swap counters](https://github.com/apple-oss-distributions/xnu/blob/main/osfmk/mach/vm_statistics.h), [resource coalitions](https://github.com/apple-oss-distributions/xnu/blob/main/doc/observability/coalitions.md) and the [NVMe health log](https://learn.microsoft.com/windows/win32/api/nvme/ns-nvme-nvme_health_info_log).

## Artwork

The app already includes the Dock icon and the transparent in-app mark. To regenerate them for comparison, run the following in the project directory.

```sh
mkdir -p dist/Dock.iconset
xcrun clang -Os -fobjc-arc artwork/DrawIcon.m -framework Cocoa -o dist/DrawIcon
dist/DrawIcon dist/Dock.iconset dist/Drive.png
iconutil --convert icns dist/Dock.iconset --output dist/Dock.icns
```

