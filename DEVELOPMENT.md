# Building Mac SSD Wear

Use the macOS Command Line Tools on an internal volume. The build has no package download step.

```sh
bash build.command
```

The default output is `dist/Mac SSD Wear.app`. Pass an empty output directory as the first argument for another build. The script creates an ad hoc signature and verifies both architectures.

## Tests

```sh
bash tests/run.sh
```

These checks require Node.js 20 or later for the JavaScript tests and Apple's compiler for the native tests. Node is unnecessary when running the app. The tests cover missing samples, sleep and pause gaps, clock changes, internal and external drives, process identity, storage, swap thresholds, wear history and localization.

The optional integration test launches a separate app with its own records. It uses live Mac statistics, checks both languages, opens the information windows and operates the menu bar panel. Run it from a new empty test directory on your internal disk.

```sh
bash build.command "$PWD/qa" --qa
cd qa
"./Mac SSD Wear QA.app/Contents/MacOS/MacSSDWear"
```

Pass `--english` to start the test in English. In a separate fresh directory, use `--background-test` to check a small file alert and five minutes of background activity. Test output can contain private device, file and process information. Keep test directories out of version control.

## Project layout

- `main.m` manages the AppKit window, menu, WebKit bridge, notifications, login items and folder events. `Language.h` selects the native language. `QuickPanel.h` and `Lamp.h` implement the popover and rolling swap indicator.
- `Sensors.h` and `smart.h` read block-device counters, NVMe health, memory statistics and processes. Process writes cover all drives. The app uses a local digest of device metadata to avoid joining wear readings from different SSDs.
- `Power.h` reads retained PowerLog statistics when available. This is an undocumented, version-dependent macOS data source. The app can still collect its own samples when system history is missing.
- `Store.h` saves SQLite checkpoints. New installations use `~/Library/Application Support/Mac SSD Wear/`. An existing `SSD Monitor` data directory with history is reused to keep earlier records available. Quit the old app before opening the new one.
- `engine.js` runs in JavaScriptCore independently of the main window. `dashboard.html`, `language.js`, `ui.js`, `visual.js` and `sources.js` implement the local dashboard.

## Interpreting the data

The startup volume's usable size can be smaller than the physical device. Memory use is estimated from non-purgeable anonymous, wired and compressed pages. The swap indicator counts newly swapped pages over approximately 60 seconds. Swap space in use is a separate reading.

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

