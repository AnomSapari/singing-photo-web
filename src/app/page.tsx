"use client";

import {
  Heart,
  Image as ImageIcon,
  Music,
  Pause,
  Play,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  WandSparkles,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

type MotionStyle = "calm" | "singing" | "expressive";

const motionOptions: { id: MotionStyle; label: string; description: string }[] = [
  { id: "calm", label: "Tenang", description: "Denyut lembut" },
  { id: "singing", label: "Bernyanyi", description: "Ikuti irama" },
  { id: "expressive", label: "Ekspresif", description: "Gerak dinamis" },
];

const demoImage = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 720"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#49366f"/><stop offset="1" stop-color="#d276a1"/></linearGradient><linearGradient id="shirt" x2="0" y2="1"><stop stop-color="#41345e"/><stop offset="1" stop-color="#18182d"/></linearGradient></defs><rect width="600" height="720" fill="url(#bg)"/><circle cx="486" cy="128" r="95" fill="#fff" opacity=".15"/><path d="M83 720c12-159 78-246 217-246s205 87 217 246" fill="url(#shirt)"/><path d="M183 290c-8-116 45-197 122-197 89 0 130 69 119 195l-35 97H218z" fill="#271d35"/><ellipse cx="300" cy="319" rx="112" ry="139" fill="#d69978"/><path d="M188 294c-6-113 48-194 121-194 73 0 122 59 118 155-34-12-66-42-81-75-34 42-91 66-158 69z" fill="#271d35"/><ellipse cx="258" cy="326" rx="8" ry="7" fill="#33222a"/><ellipse cx="342" cy="326" rx="8" ry="7" fill="#33222a"/><path d="M272 388q28 20 56 0" fill="none" stroke="#8a4e4c" stroke-width="6" stroke-linecap="round"/></svg>`,
)}`;

function makeDemoAudioUrl() {
  const sampleRate = 22050;
  const sampleCount = sampleRate * 8;
  const buffer = new ArrayBuffer(44 + sampleCount * 2);
  const view = new DataView(buffer);
  const writeText = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index));
    }
  };

  writeText(0, "RIFF");
  view.setUint32(4, 36 + sampleCount * 2, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, sampleCount * 2, true);

  for (let index = 0; index < sampleCount; index += 1) {
    const time = index / sampleRate;
    const envelope = Math.min(1, index / 500, (sampleCount - index) / 500);
    const pulse = Math.max(0, Math.sin(time * Math.PI * 2 * 1.5));
    const tone = Math.sin(time * Math.PI * 2 * 110);
    view.setInt16(44 + index * 2, tone * (0.1 + pulse * 0.4) * envelope * 32767, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds)) return "0:00";
  return `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0")}`;
}

export default function NadaWajahStudio() {
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioName, setAudioName] = useState("");
  const [lyrics, setLyrics] = useState(
    "Menatap langit malam penuh bintang...\nMelangkah pasti mengejar impian...",
  );
  const [motionStyle, setMotionStyle] = useState<MotionStyle>("singing");
  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [beatScale, setBeatScale] = useState(1);
  const [beatRotate, setBeatRotate] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState("");

  const audioRef = useRef<HTMLAudioElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const imageObjectUrlRef = useRef<string | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);
  const motionStyleRef = useRef(motionStyle);

  useEffect(() => {
    motionStyleRef.current = motionStyle;
  }, [motionStyle]);

  useEffect(
    () => () => {
      if (imageObjectUrlRef.current) URL.revokeObjectURL(imageObjectUrlRef.current);
      if (audioObjectUrlRef.current) URL.revokeObjectURL(audioObjectUrlRef.current);
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      void audioContextRef.current?.close();
    },
    [],
  );

  const stopVisualizer = () => {
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    setBeatScale(1);
    setBeatRotate(0);
  };

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Pilih berkas gambar yang valid.");
      return;
    }
    if (imageObjectUrlRef.current) URL.revokeObjectURL(imageObjectUrlRef.current);
    const url = URL.createObjectURL(file);
    imageObjectUrlRef.current = url;
    setImagePreview(url);
    setIsReady(false);
    setError("");
  };

  const handleAudioUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const isSupported =
      /\.(mp3|wav)$/i.test(file.name) ||
      ["audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav"].includes(file.type);
    if (!isSupported) {
      setError("Pilih berkas audio dengan format MP3 atau WAV.");
      return;
    }
    if (audioObjectUrlRef.current) URL.revokeObjectURL(audioObjectUrlRef.current);
    const url = URL.createObjectURL(file);
    audioObjectUrlRef.current = url;
    setAudioUrl(url);
    setAudioName(file.name);
    setCurrentTime(0);
    setDuration(0);
    setIsReady(false);
    setIsPlaying(false);
    stopVisualizer();
    setError("");
  };

  const loadDemoData = () => {
    audioRef.current?.pause();
    if (imageObjectUrlRef.current) URL.revokeObjectURL(imageObjectUrlRef.current);
    if (audioObjectUrlRef.current) URL.revokeObjectURL(audioObjectUrlRef.current);
    imageObjectUrlRef.current = null;
    audioObjectUrlRef.current = null;
    setImagePreview(demoImage);
    setAudioUrl(makeDemoAudioUrl());
    setAudioName("Contoh_NadaWajah.wav");
    setLyrics("Cahaya pagi menyapa kita...\nNada bergetar, hati pun terbuka...");
    setCurrentTime(0);
    setDuration(8);
    setIsReady(true);
    setIsPlaying(false);
    stopVisualizer();
    setError("");
  };

  const handleGenerate = () => {
    if (!imagePreview || !audioUrl) {
      setError("Silakan unggah foto wajah dan file lagu terlebih dahulu.");
      return;
    }
    setIsReady(true);
    setError("");
  };

  const startAudioVisualizer = async () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!audioContextRef.current) {
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;
      const source = context.createMediaElementSource(audio);
      source.connect(analyser);
      analyser.connect(context.destination);
      audioContextRef.current = context;
      analyserRef.current = analyser;
    }

    if (audioContextRef.current.state === "suspended") {
      await audioContextRef.current.resume();
    }

    const analyser = analyserRef.current;
    if (!analyser) return;
    const data = new Uint8Array(analyser.frequencyBinCount);
    const animate = () => {
      analyser.getByteFrequencyData(data);
      const bassCount = Math.max(3, Math.floor(data.length * 0.16));
      const bass =
        data.slice(0, bassCount).reduce((sum, value) => sum + value, 0) /
        bassCount /
        255;
      const intensity =
        motionStyleRef.current === "expressive"
          ? 0.16
          : motionStyleRef.current === "singing"
            ? 0.09
            : 0.045;
      setBeatScale(1 + bass * intensity);
      setBeatRotate(Math.sin(performance.now() / 400) * bass * 3);
      animationFrameRef.current = requestAnimationFrame(animate);
    };

    stopVisualizer();
    animate();
  };

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    if (!isReady) {
      setError("Buat pratinjau terlebih dahulu sebelum memutar audio.");
      return;
    }

    if (audio.paused) {
      try {
        await startAudioVisualizer();
        await audio.play();
        setIsPlaying(true);
        setError("");
      } catch {
        stopVisualizer();
        setError("Audio tidak dapat diputar. Silakan coba berkas audio lain.");
      }
      return;
    }

    audio.pause();
    setIsPlaying(false);
    stopVisualizer();
  };

  const handleSeek = (event: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(event.target.value);
    if (audioRef.current) audioRef.current.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  return (
    <main className="min-h-screen bg-[#070913] font-sans text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-indigo-600 via-purple-600 to-pink-500 shadow-lg shadow-purple-950/30">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="5" stroke="white" strokeWidth="2" />
                <path d="M8 10v4m4-7v10m4-8v6" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
              </svg>
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-extrabold tracking-tight text-white">
                NadaWajah <span className="text-pink-400">Studio</span>
              </h1>
              <p className="hidden text-xs text-slate-400 sm:block">Hidupkan foto dengan suara dan lirik</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <a
              href="https://trakteer.id/anomsapari77"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-xl border border-pink-500/40 bg-pink-500/10 px-3 py-2 text-xs font-semibold text-pink-200 transition hover:border-pink-400/70 hover:bg-pink-500/20 sm:px-4 sm:text-sm"
            >
              <Heart className="h-4 w-4" />
              <span>Dukung</span>
            </a>
            <button
              type="button"
              onClick={loadDemoData}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 sm:px-4 sm:text-sm"
            >
              <WandSparkles className="h-4 w-4" />
              <span className="hidden sm:inline">Coba Contoh Demo</span>
              <span className="sm:hidden">Demo</span>
            </button>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-7 max-w-2xl">
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" /> Studio kreasi audio visual
          </p>
          <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Beri wajahmu irama.</h2>
          <p className="mt-3 text-sm leading-6 text-slate-400 sm:text-base">
            Padukan foto, lagu, dan lirik untuk membuat pratinjau visual yang terasa hidup.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="space-y-5 rounded-3xl border border-slate-800 bg-slate-900 p-5 sm:p-6 lg:col-span-5" aria-label="Pengaturan studio">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3 text-sm font-semibold text-indigo-300">
              <SlidersHorizontal className="h-4 w-4" />
              <span>Pengaturan Studio</span>
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-400">1. Foto Wajah Utama</label>
              <label className="flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed border-slate-700 bg-slate-950 p-4 transition hover:border-indigo-400">
                {imagePreview ? (
                  <img src={imagePreview} alt="Pratinjau foto yang dipilih" className="h-12 w-12 shrink-0 rounded-xl object-cover" />
                ) : (
                  <ImageIcon className="h-6 w-6 shrink-0 text-indigo-400" />
                )}
                <span className="min-w-0 flex-1 truncate text-sm text-slate-200">
                  {imagePreview ? "Foto siap digunakan · Ganti foto" : "Pilih Foto (JPG / PNG)"}
                </span>
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleImageUpload} className="sr-only" aria-label="Pilih foto wajah" />
              </label>
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-400">2. File Lagu / Vokal</label>
              <label className="flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed border-slate-700 bg-slate-950 p-4 transition hover:border-emerald-400">
                <Music className="h-6 w-6 shrink-0 text-emerald-400" />
                <span className="min-w-0 flex-1 truncate text-sm text-slate-200">{audioName || "Pilih File Audio (MP3 / WAV)"}</span>
                <input type="file" accept="audio/mpeg,audio/mp3,audio/wav,audio/x-wav,.mp3,.wav" onChange={handleAudioUpload} className="sr-only" aria-label="Pilih audio MP3 atau WAV" />
              </label>
            </div>

            <fieldset>
              <legend className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-400">3. Gaya Ekspresi Gerakan</legend>
              <div className="grid grid-cols-3 gap-2">
                {motionOptions.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setMotionStyle(option.id)}
                    aria-pressed={motionStyle === option.id}
                    className={`rounded-xl border px-2 py-2.5 text-left transition ${
                      motionStyle === option.id
                        ? "border-indigo-400 bg-indigo-600 text-white"
                        : "border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-600 hover:text-slate-200"
                    }`}
                  >
                    <span className="block text-[11px] font-semibold sm:text-xs">{option.label}</span>
                    <span className="mt-1 block text-[9px] opacity-70 sm:text-[10px]">{option.description}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <div>
              <label htmlFor="lyrics" className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-400">4. Lirik Lagu di Layar</label>
              <textarea
                id="lyrics"
                rows={3}
                value={lyrics}
                onChange={(event) => setLyrics(event.target.value)}
                placeholder="Tulis lirik atau pesan singkat…"
                className="w-full resize-y rounded-2xl border border-slate-800 bg-slate-950 p-3 text-sm leading-6 text-slate-200 outline-none placeholder:text-slate-600 focus:border-indigo-500"
              />
            </div>

            {error && <p role="alert" className="rounded-xl border border-rose-900/50 bg-rose-950/40 px-3 py-2 text-xs leading-5 text-rose-300">{error}</p>}
            <button
              type="button"
              onClick={handleGenerate}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-pink-600 py-3.5 text-sm font-bold text-white transition hover:brightness-110 active:scale-[.99]"
            >
              <Sparkles className="h-4 w-4" />
              {isReady ? "Pratinjau Siap" : "Gerakkan Foto Sekarang"}
            </button>
            <p className="text-center text-[10px] text-slate-500">Berkas diproses langsung di browser.</p>
          </section>

          <section className="flex flex-col rounded-3xl border border-slate-800 bg-slate-900 p-4 sm:p-6 lg:col-span-7" aria-label="Panggung pratinjau">
            <div className="mb-4 flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                <Volume2 className="h-4 w-4 text-pink-400" /> Panggung Pratinjau
              </span>
              <span className={`rounded-full px-3 py-1 text-[11px] font-medium ${isPlaying ? "bg-emerald-950 text-emerald-300" : "bg-slate-800 text-slate-400"}`}>
                {isPlaying ? "Sedang diputar" : isReady ? "Siap diputar" : "Menunggu input"}
              </span>
            </div>

            <div className="relative flex min-h-[360px] flex-1 flex-col items-center justify-center overflow-hidden rounded-3xl border border-slate-800 bg-[radial-gradient(ellipse_at_50%_35%,rgba(99,78,174,.24),transparent_60%),#070913] px-5 py-8 sm:min-h-[430px]">
              <div className="pointer-events-none absolute h-64 w-64 rounded-full border border-white/[.045] sm:h-80 sm:w-80" />
              <div className="pointer-events-none absolute h-52 w-52 rounded-full border border-white/[.06] sm:h-64 sm:w-64" />
              {imagePreview ? (
                <div className="relative z-10 flex flex-col items-center">
                  <img
                    src={imagePreview}
                    alt="Foto wajah di panggung pratinjau"
                    className="h-56 w-44 rounded-[28px] border border-white/15 object-cover shadow-[0_20px_80px_rgba(127,95,255,.25)] transition-transform duration-75 sm:h-64 sm:w-48"
                    style={{ transform: `scale(${beatScale}) rotate(${beatRotate}deg)` }}
                  />
                  <p className="mt-5 min-h-12 max-w-sm whitespace-pre-line text-center text-sm font-medium leading-6 text-white/90">
                    {lyrics.trim() || "Lirik akan tampil di sini"}
                  </p>
                </div>
              ) : (
                <div className="relative z-10 max-w-xs text-center">
                  <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-white/[.06] text-indigo-300">
                    <Music className="h-7 w-7" />
                  </div>
                  <p className="text-sm font-semibold text-white/85">Panggungmu menanti</p>
                  <p className="mt-2 text-xs leading-5 text-white/45">Unggah foto dan audio, atau buka contoh demo untuk melihat pratinjau.</p>
                </div>
              )}
              <div className="absolute bottom-4 left-4 flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-white/40"><Volume2 className="h-3 w-3" /> Reaktif terhadap bass</div>
              <div className="absolute bottom-4 right-4 text-[10px] text-white/40">{motionOptions.find((option) => option.id === motionStyle)?.label}</div>
            </div>

            <div className="mt-4 rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={togglePlay}
                  disabled={!audioUrl}
                  aria-label={isPlaying ? "Jeda audio" : "Putar audio"}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {isPlaying ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="ml-0.5 h-4 w-4" fill="currentColor" />}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="truncate text-xs font-semibold text-slate-200">{audioName || "Belum ada audio"}</p>
                    <span className="shrink-0 text-[10px] tabular-nums text-slate-500">{formatTime(currentTime)} / {formatTime(duration)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={duration || 1}
                    step="0.1"
                    value={Math.min(currentTime, duration || 0)}
                    onChange={handleSeek}
                    aria-label="Posisi pemutaran audio"
                    className="h-1 w-full cursor-pointer accent-indigo-500"
                  />
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-3 text-[10px] text-slate-500">
                <span>Analisis bass aktif saat audio diputar</span>
                <span className="flex items-center gap-1"><Music className="h-3 w-3" /> Audio lokal</span>
              </div>
            </div>

            <audio
              ref={audioRef}
              src={audioUrl ?? undefined}
              preload="metadata"
              onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)}
              onDurationChange={(event) => setDuration(event.currentTarget.duration || 0)}
              onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
              onEnded={() => { setIsPlaying(false); stopVisualizer(); }}
              onPause={() => setIsPlaying(false)}
              className="hidden"
            />
          </section>
        </div>

        <footer className="mt-6 flex flex-col items-center justify-between gap-2 border-t border-slate-800 pt-5 text-[10px] text-slate-500 sm:flex-row">
          <span>NadaWajah Studio <span className="px-1">·</span> Ruang kreasi audio visual</span>
          <span>Pratinjau berjalan di perangkatmu</span>
        </footer>
      </section>
    </main>
  );
}
