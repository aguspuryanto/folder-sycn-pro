# Folder Sync Pro

Boilerplate desktop Windows untuk menyalin/update file dari folder sumber ke folder tujuan menggunakan Tauri 2 + React + TypeScript + Rust.

## Fitur
- Pilih folder sumber dan tujuan melalui native folder picker.
- Mode Copy/Update: file baru disalin, file yang berubah diperbarui.
- Tidak menghapus file ekstra di folder tujuan.
- Preview daftar file yang akan diproses.
- Pengecualian folder berdasarkan nama direktori di level mana pun.
- Profil tersimpan di direktori data aplikasi.
- Riwayat dan log teks sinkronisasi lokal.

## Prasyarat Windows
1. Node.js LTS dan npm.
2. Rust stable melalui rustup.
3. Microsoft C++ Build Tools (workload **Desktop development with C++**).
4. WebView2 Runtime (umumnya sudah tersedia di Windows 10/11).
5. Untuk MSI: WiX Toolset v3. Untuk NSIS: NSIS build tools yang didukung Tauri; CLI Tauri akan memberi tahu bila dependensi bundler belum tersedia.

## Menjalankan mode development
```powershell
npm install
npm run tauri dev
```

## Build installer
```powershell
npm install
npm run tauri build
```
Installer Windows biasanya berada di:
- `src-tauri/target/release/bundle/nsis/`
- `src-tauri/target/release/bundle/msi/`

Untuk hanya menghasilkan NSIS:
```powershell
npm run tauri build -- --bundles nsis
```

## Data aplikasi
Profil, riwayat, dan file log disimpan di direktori AppData aplikasi yang disediakan Tauri. Lokasi aktual mengikuti Windows dan identifier `com.ezytekno.foldersyncpro`.

## Catatan implementasi / batasan awal
- Preview membandingkan ukuran dan waktu modifikasi file. File dengan ukuran sama dan timestamp sumber tidak lebih baru akan dianggap identik. Untuk kebutuhan backup yang sangat akurat, pertimbangkan opsi hash SHA-256.
- File disalin menggunakan `std::fs::copy`; belum ada copy paralel, resume, atau verifikasi checksum.
- Link simbolik tidak diikuti.
- Pengecualian diterapkan pada nama direktori, bukan glob pattern.
- Folder tujuan di dalam sumber ditolak; folder sumber dan tujuan yang sama juga ditolak.
- Preview dan eksekusi adalah dua tahap terpisah. Jika file berubah di antara keduanya, hasil eksekusi dapat berbeda dari preview.
- Aplikasi tidak menghapus file di tujuan. Ini disengaja agar aman untuk mode Copy/Update.
- Untuk penggunaan produksi, tambahkan validasi konflik, pembatalan proses, progress event, dan pengujian folder besar.

## Struktur
```text
folder-sync-pro/
├── src/
│   ├── App.tsx
│   ├── main.tsx
│   ├── styles.css
│   └── types.ts
├── src-tauri/
│   ├── capabilities/default.json
│   ├── src/lib.rs
│   ├── src/main.rs
│   ├── Cargo.toml
│   ├── build.rs
│   └── tauri.conf.json
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```
