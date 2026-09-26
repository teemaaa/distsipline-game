import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import video_1 from "./video_1.mp4";
import video_2 from "./video_2.mp4";
import preview_2 from "./preview_2.png";
import preview_1 from "./preview.png";
import { useState, useRef } from "react";
import "./pages.css";

export default function VideoMessagesPage() {
  const [playingId, setPlayingId] = useState<number | null>(null);
  const video1Ref = useRef<HTMLVideoElement>(null);
  const video2Ref = useRef<HTMLVideoElement>(null);

  const handlePlay = (id: number) => {
    if (id === 1) {
      if (video2Ref.current) video2Ref.current.pause();
      video1Ref.current?.play().then(() => setPlayingId(1)).catch(console.warn);
    } else {
      if (video1Ref.current) video1Ref.current.pause();
      video2Ref.current?.play().then(() => setPlayingId(2)).catch(console.warn);
    }
  };

  return (
    <div className="container max-w-lg mx-auto py-4 px-3 pb-24">
      <Card className="mb-5 border-slate-200/80 shadow-sm">
        <CardHeader className="py-4">
          <CardTitle className="text-xl font-bold">Видеообращения</CardTitle>
          <CardDescription>от создателя игры</CardDescription>
        </CardHeader>
      </Card>

      <div className="flex flex-col gap-6 items-center">
        {/* Видео 1: Об игре */}
        <div className="w-full max-w-[340px] p-3 rounded-3xl bg-white/80 border border-slate-200 shadow-[0_10px_30px_rgba(0,0,0,0.06)] flex flex-col items-center">
          <div className="relative w-full aspect-[4/5] rounded-2xl overflow-hidden bg-black shadow-inner">
            <video
              ref={video2Ref}
              src={video_2 as string}
              poster={preview_2 as string}
              preload="metadata"
              playsInline
              webkit-playsinline="true"
              onPlay={() => setPlayingId(2)}
              onPause={() => { if (playingId === 2) setPlayingId(null); }}
              onEnded={() => setPlayingId(null)}
              className="w-full h-full object-cover"
              style={{ objectPosition: "50% 30%" }}
            />

            {playingId !== 2 && (
              <div 
                className="absolute inset-0 flex items-end justify-start p-4 bg-gradient-to-t from-black/50 via-transparent to-transparent cursor-pointer"
                onClick={() => handlePlay(2)}
              >
                <div className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-black/40 backdrop-blur-md border border-white/30 text-white shadow-lg hover:bg-black/60 transition-all">
                  <div className="w-0 h-0 border-y-[6px] border-y-transparent border-l-[10px] border-l-white ml-0.5" />
                  <span className="text-xs font-medium">Смотреть</span>
                </div>
              </div>
            )}
          </div>

          <div className="w-full mt-3 px-1 flex items-center justify-between">
            <span className="text-sm font-medium text-slate-800 tracking-tight">
              Об игре «Бог дисциплины»
            </span>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 border border-blue-200/60">
              Видео 1
            </span>
          </div>
        </div>

        {/* Видео 2: Партнерская программа / Рефералка */}
        <div className="w-full max-w-[340px] p-3 rounded-3xl bg-white/80 border border-slate-200 shadow-[0_10px_30px_rgba(0,0,0,0.06)] flex flex-col items-center">
          <div className="relative w-full aspect-[4/5] rounded-2xl overflow-hidden bg-black shadow-inner">
            <video
              ref={video1Ref}
              src={video_1 as string}
              poster={preview_1 as string}
              preload="metadata"
              playsInline
              webkit-playsinline="true"
              controls={playingId === 1}
              onPlay={() => setPlayingId(1)}
              onPause={() => { if (playingId === 1) setPlayingId(null); }}
              onEnded={() => setPlayingId(null)}
              className="w-full h-full object-cover"
              style={{ objectPosition: "50% 30%" }}
            />
            {playingId !== 1 && (
              <img 
                src={preview_1} 
                alt="Превью" 
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                style={{ objectPosition: "50% 30%" }}
              />
            )}

            {playingId !== 1 && (
              <div 
                className="absolute inset-0 flex items-end justify-start p-4 bg-gradient-to-t from-black/50 via-transparent to-transparent cursor-pointer"
                onClick={() => handlePlay(1)}
              >
                <div className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-black/40 backdrop-blur-md border border-white/30 text-white shadow-lg hover:bg-black/60 transition-all">
                  <div className="w-0 h-0 border-y-[6px] border-y-transparent border-l-[10px] border-l-white ml-0.5" />
                  <span className="text-xs font-medium">Смотреть</span>
                </div>
              </div>
            )}
          </div>

          <div className="w-full mt-3 px-1 flex items-center justify-between">
            <span className="text-sm font-medium text-slate-800 tracking-tight">
              Партнёрская программа
            </span>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200/60">
              Видео 2
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
