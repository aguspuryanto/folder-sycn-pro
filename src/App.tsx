import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { Activity, ArrowDown, ArrowLeftRight, CheckCircle2, ChevronDown, CircleHelp, Clock3, Copy, File, Folder, FolderOpen, HardDrive, History, Layers3, Play, Plus, RefreshCw, Settings2, ShieldCheck, Sparkles, Trash2, X } from "lucide-react";
import type { LogEntry, PreviewItem, SyncProfile, SyncResult } from "./types";

const emptyProfile = (): SyncProfile => ({ id: crypto.randomUUID(), name: "Project Baru", source: "", destination: "", exclusions: ["node_modules", ".git", "vendor", ".next"] });
const fmt = (n: number) => n < 1024 ? `${n} B` : n < 1048576 ? `${(n/1024).toFixed(1)} KB` : `${(n/1048576).toFixed(1)} MB`;

export default function App() {
  const [profiles, setProfiles] = useState<SyncProfile[]>([]);
  const [activeId, setActiveId] = useState("");
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [preview, setPreview] = useState<PreviewItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SyncResult | null>(null);
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState<"sync"|"history">("sync");
  const [newExclusion, setNewExclusion] = useState("");
  const active = profiles.find(p => p.id === activeId) ?? profiles[0];
  const totalBytes = useMemo(() => preview.reduce((n, x) => n + x.size, 0), [preview]);

  async function refresh() {
    try {
      const p = await invoke<SyncProfile[]>("load_profiles");
      setProfiles(p); setActiveId(p[0]?.id ?? "");
      setLogs(await invoke<LogEntry[]>("load_logs"));
    } catch (e) { setMessage(String(e)); }
  }
  useEffect(() => { void refresh(); }, []);

  function update(patch: Partial<SyncProfile>) {
    if (!active) return;
    setProfiles(old => old.map(p => p.id === active.id ? { ...p, ...patch } : p));
    setPreview([]); setResult(null);
  }
  async function saveProfiles(next = profiles) {
    try { await invoke("save_profiles", { profiles: next }); setMessage("Profil berhasil disimpan."); }
    catch (e) { setMessage(`Gagal menyimpan profil: ${String(e)}`); }
  }
  async function choose(which: "source"|"destination") {
    const selected = await open({ directory: true, multiple: false, title: which === "source" ? "Pilih folder sumber" : "Pilih folder tujuan" });
    if (typeof selected === "string") update({ [which]: selected });
  }
  async function addProfile() {
    const p = emptyProfile(); const next = [...profiles, p]; setProfiles(next); setActiveId(p.id); setPreview([]); await saveProfiles(next);
  }
  async function removeProfile() {
    if (!active || !confirm(`Hapus profil "${active.name}"?`)) return;
    const next = profiles.filter(p => p.id !== active.id); setProfiles(next); setActiveId(next[0]?.id ?? ""); setPreview([]);
    await saveProfiles(next);
  }
  async function makePreview() {
    if (!active?.source || !active.destination) { setMessage("Pilih folder sumber dan tujuan terlebih dahulu."); return; }
    setBusy(true); setMessage(""); setResult(null);
    try { setPreview(await invoke<PreviewItem[]>("preview_sync", { profile: active })); setMessage("Preview selesai. Tidak ada file yang diubah."); }
    catch (e) { setMessage(`Preview gagal: ${String(e)}`); }
    finally { setBusy(false); }
  }
  async function runSync() {
    if (!active || !preview.length) return;
    if (!confirm(`Salin/update ${preview.length} file (${fmt(totalBytes)}) ke folder tujuan? File tujuan yang tidak ada di sumber TIDAK akan dihapus.`)) return;
    setBusy(true); setMessage("");
    try {
      const r = await invoke<SyncResult>("run_sync", { profile: active });
      setResult(r); setPreview([]); setLogs(await invoke<LogEntry[]>("load_logs"));
      setMessage("Sinkronisasi selesai.");
    } catch (e) { setMessage(`Sinkronisasi gagal: ${String(e)}`); }
    finally { setBusy(false); }
  }
  async function reloadPreview() { await makePreview(); }

  if (!active) return <main className="empty"><div className="brand-mark"><RefreshCw /></div><h1>Folder Sync Pro</h1><p>Buat profil pertama untuk mulai menyinkronkan folder.</p><button className="primary" onClick={() => void addProfile()}><Plus size={17}/> Buat profil</button></main>;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><RefreshCw size={19}/></div><div><b>Folder Sync</b><span>PRO DESKTOP</span></div></div>
      <div className="side-label">WORKSPACE</div>
      <button className={`nav-item ${tab==="sync"?"selected":""}`} onClick={()=>setTab("sync")}><ArrowLeftRight size={17}/> Sinkronisasi</button>
      <button className={`nav-item ${tab==="history"?"selected":""}`} onClick={()=>setTab("history")}><History size={17}/> Riwayat</button>
      <div className="profile-head"><span>PROFIL SINKRONISASI</span><button title="Tambah profil" onClick={()=>void addProfile()}><Plus size={16}/></button></div>
      <div className="profile-list">{profiles.map(p=><button key={p.id} className={`profile-item ${p.id===active.id?"active":""}`} onClick={()=>{setActiveId(p.id);setPreview([]);setResult(null);}}><Folder size={16}/><span>{p.name || "Tanpa nama"}</span></button>)}</div>
      <div className="sidebar-bottom"><div className="safe-card"><ShieldCheck size={18}/><b>Mode aman aktif</b><p>Copy/Update tidak menghapus file di tujuan.</p></div><span className="version">Folder Sync Pro · v0.1.0</span></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><div className="eyebrow">WORKSPACE / {tab==="sync"?"SYNC":"HISTORY"}</div><h1>{tab==="sync"?"Sinkronisasi folder":"Riwayat aktivitas"}</h1></div><div className="top-actions"><span className="status-dot"/> Lokal · Windows <div className="avatar">FS</div></div></header>
      {tab==="sync" ? <div className="content">
        <section className="intro"><div><div className="tag"><Sparkles size={13}/> SIMPLE · SECURE · LOCAL</div><h2>Backup proyek, tanpa repot.</h2><p>Salin file baru dan perubahan dari sumber ke tujuan. File ekstra di tujuan tetap aman.</p></div><div className="intro-icon"><Layers3 size={43}/></div></section>
        <section className="card profile-card">
          <div className="card-heading"><div><div className="section-kicker">KONFIGURASI</div><h3>Profil sinkronisasi</h3></div><button className="icon-button danger-hover" title="Hapus profil" onClick={()=>void removeProfile()}><Trash2 size={17}/></button></div>
          <label className="field-label">Nama profil</label><input className="text-input" value={active.name} onChange={e=>update({name:e.target.value})} placeholder="Contoh: Backup Project" />
          <div className="folder-grid">
            <div className="folder-box"><div className="folder-box-top"><span className="folder-icon source"><Folder size={19}/></span><span className="field-label">FOLDER SUMBER</span><span className="pill blue">SOURCE</span></div><div className="path">{active.source || "Belum ada folder dipilih"}</div><button className="outline-button" onClick={()=>void choose("source")}><FolderOpen size={15}/> Pilih folder sumber</button></div>
            <div className="direction"><ArrowLeftRight size={19}/></div>
            <div className="folder-box"><div className="folder-box-top"><span className="folder-icon dest"><HardDrive size={19}/></span><span className="field-label">FOLDER TUJUAN</span><span className="pill green">DESTINATION</span></div><div className="path">{active.destination || "Belum ada folder dipilih"}</div><button className="outline-button" onClick={()=>void choose("destination")}><FolderOpen size={15}/> Pilih folder tujuan</button></div>
          </div>
          <div className="exclusion-head"><div><label className="field-label">FOLDER YANG DIKECUALIKAN</label><p>Nama folder yang dilewati pada semua tingkat direktori.</p></div></div>
          <div className="chips">{active.exclusions.map(x=><span className="chip" key={x}>{x}<button title={`Hapus ${x}`} onClick={()=>update({exclusions:active.exclusions.filter(v=>v!==x)})}><X size={12}/></button></span>)}</div>
          <form className="add-exclusion" onSubmit={e=>{e.preventDefault();const v=newExclusion.trim();if(v&&!active.exclusions.includes(v)){update({exclusions:[...active.exclusions,v]});setNewExclusion("");}}}><input value={newExclusion} onChange={e=>setNewExclusion(e.target.value)} placeholder="Tambah pengecualian, mis. dist"/><button type="submit"><Plus size={15}/> Tambah</button></form>
          <div className="mode-info"><div className="mode-icon"><Copy size={18}/></div><div><b>Mode Copy / Update</b><p>File baru disalin, file berubah diperbarui, file identik dilewati. File tujuan yang tidak ada di sumber tidak akan dihapus.</p></div><span className="pill green">AMAN</span></div>
          <div className="card-footer"><span><ShieldCheck size={15}/> Tidak menjalankan penghapusan di folder tujuan</span><button className="text-button" onClick={()=>void saveProfiles()} >Simpan profil <ChevronDown size={14}/></button></div>
        </section>
        <section className="card preview-card">
          <div className="card-heading"><div><div className="section-kicker">LANGKAH BERIKUTNYA</div><h3>Preview perubahan</h3></div><span className="pill neutral">{preview.length} file ditemukan</span></div>
          <p className="muted">Periksa daftar file yang akan disalin atau diperbarui sebelum menjalankan proses.</p>
          {preview.length>0 ? <div className="preview-table"><div className="table-head"><span>NAMA FILE</span><span>AKSI</span><span>UKURAN</span></div>{preview.slice(0,100).map((x,i)=><div className="table-row" key={`${x.relative_path}-${i}`}><span className="file-name"><File size={15}/>{x.relative_path}</span><span><i className={`action-dot ${x.action}`}/>{x.action==="copy"?"Salin":"Update"}</span><span>{fmt(x.size)}</span></div>)}{preview.length>100&&<div className="table-more">Menampilkan 100 dari {preview.length} file.</div>}</div>:<div className="preview-empty"><div><File size={23}/></div><b>Belum ada preview</b><span>Jalankan preview untuk mengetahui perubahan yang akan dilakukan.</span></div>}
          <div className="preview-bottom"><div><span className="muted small">TOTAL DATA</span><b>{fmt(totalBytes)}</b></div><div className="button-row"><button className="outline-button" disabled={busy} onClick={()=>void reloadPreview()}><RefreshCw size={15}/> {busy?"Memproses...":"Buat preview"}</button><button className="primary" disabled={busy||preview.length===0} onClick={()=>void runSync()}><Play size={15} fill="currentColor"/> Mulai sync</button></div></div>
        </section>
        {result&&<section className="result-banner"><CheckCircle2 size={20}/><div><b>Sinkronisasi berhasil</b><p>{result.copied} disalin · {result.updated} diperbarui · {result.skipped} dilewati · {result.errors.length} error</p><small>Log: {result.log_path}</small></div></section>}
        {message&&<div className="message" role="status">{message}</div>}
      </div> : <div className="content"><section className="card"><div className="card-heading"><div><div className="section-kicker">AKTIVITAS LOKAL</div><h3>Riwayat sinkronisasi</h3></div><button className="outline-button" onClick={()=>void invoke<LogEntry[]>("load_logs").then(setLogs)}><RefreshCw size={14}/> Refresh</button></div>{logs.length===0?<div className="preview-empty"><Clock3 size={24}/><b>Belum ada aktivitas</b><span>Log sinkronisasi akan muncul di sini.</span></div>:<div className="history-list">{logs.slice().reverse().map((l,i)=><div className="history-row" key={i}><div className="history-icon"><CheckCircle2 size={18}/></div><div className="history-main"><b>{l.profile}</b><span>{l.source} → {l.destination}</span><small>{new Date(l.at).toLocaleString()}</small></div><div className="history-count"><b>{l.copied+l.updated}</b><span>file diproses</span><small>{l.errors} error</small></div></div>)}</div>}</section></div>}
      <footer className="footer"><span>Folder Sync Pro</span><span><CircleHelp size={13}/> Data tetap berada di perangkat Anda</span></footer>
    </main>
  </div>;
}