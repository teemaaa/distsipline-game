import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import video_2 from "./video_2.mp4";
import preview_2 from "./preview_2.png";
import { useState, useRef } from "react";
import "./pages.css";

export default function VideoMessagesPage() {
  const [isPlaying, setIsPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const handleTogglePlay = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
    } else {
      videoRef.current.play();
      setIsPlaying(true);
    }
  };

  return (
    <div className="container max-w-lg mx-auto py-4 px-3">
      <Card className="mb-5 border-slate-200/80 shadow-sm">
        <CardHeader className="py-4">
          <CardTitle className="text-xl font-bold">Видеообращения</CardTitle>
          <CardDescription>от создателя игры</CardDescription>
        </CardHeader>
      </Card>

      <div className="flex justify-center">
        <div className="w-full max-w-[340px] p-3 rounded-3xl bg-white/80 border border-slate-200 shadow-[0_10px_30px_rgba(0,0,0,0.06)] flex flex-col items-center">
          {/* Инлайн-экран с естественным кропом */}
          <div 
            className="relative w-full aspect-[4/5] rounded-2xl overflow-hidden bg-black shadow-inner cursor-pointer"
            onClick={handleTogglePlay}
          >
            <video
              ref={videoRef}
              src={video_2 as string}
              poster={preview_2 as string}
              playsInline
              controls={isPlaying}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              className="w-full h-full object-cover"
              style={{
                objectPosition: "50% 30%"
              }}
            />

            {/* Кнопка Play смещена вниз, не перекрывает лицо */}
            {!isPlaying && (
              <div className="absolute inset-0 flex items-end justify-start p-4 bg-gradient-to-t from-black/50 via-transparent to-transparent pointer-events-none">
                <div className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-black/40 backdrop-blur-md border border-white/30 text-white shadow-lg pointer-events-auto hover:bg-black/60 transition-all">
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
              Видео
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
