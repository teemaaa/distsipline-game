
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import video_1 from "./video_1.mp4";
import preview_1 from "./preview.png";
import video_2 from "./video_2.mp4";
import preview_2 from "./preview_2.png";
import {Button} from "@/components/ui/button.tsx";
import {useState} from "react";
import "./pages.css";


export default function RulesPage() {
  const [showVideo, setShowVideo] = useState<string>(null);
  const [showPreview, setShowPreview] = useState<string>(null);
  return (
    <div className="container max-w-4xl mx-auto py-6 mt-0">

      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Видеообращения</CardTitle>
          <CardDescription>
            от создателя игры
          </CardDescription>
        </CardHeader>
      </Card>
      <div className="flex flex-wrap justify-center gap-2 mt-3">

        <div
          style={{position: "relative", flexBasis: "100%", maxWidth: "300px", minHeight: "350px"}}
          onClick={() => {
            setShowPreview(preview_2 as string);
            setShowVideo(video_2 as string)
          }}>
          <div className="ramka-7" style={{height: "fit-content"}}>
            <h3 style={{position: "absolute", width: "100%", top: "100%", textAlign: "center"}}>Об игре "Бог
              дисциплины"</h3>
            <div className="overflow-hidden relative" style={{
              width: "100%", margin: "0 auto", minHeight: "350px",
              zIndex: "2"
            }}>
              <img alt="Видеоприветствие" src={preview_2 as string} width="100%"/>
              <div style={{
                width: "50px", height: "50px",
                position: "absolute", bottom: "25px", left: "50%",
                transform: "translateX(-25px)",
                backgroundImage: "url('/images/play.png')", backgroundSize: "contain",
                filter: "drop-shadow(0px 0px 20px #000)",
                zIndex: "3"
              }}></div>
            </div>
          </div>
        </div>
        <div
          style={{
            position: "relative",
            flexBasis: "100%",
            maxWidth: "300px",
            minHeight: "350px"
          }} onClick={() => {
          setShowPreview(preview_1 as string);
          setShowVideo(video_1 as string)
        }}>

          {/*<div className="ramka-7" style={{height: "fit-content"}}>*/}
          {/*  <h3 style={{position: "absolute", width: "100%", top: "100%", textAlign: "center"}}>Дисциплина - Бизнес под*/}
          {/*    ключ</h3>*/}
          {/*  <div className="overflow-hidden"*/}
          {/*        style={{*/}
          {/*          width: "100%",*/}
          {/*          margin: "0 auto",*/}
          {/*          minHeight: "350px",*/}
          {/*          zIndex: "2"*/}
          {/*        }}>*/}
          {/*    <img alt="Видеоприветствие" src={preview_1 as string} width="100%"/>*/}
          {/*  </div>*/}
          {/*  <div style={{*/}
          {/*    width: "50px", height: "50px",*/}
          {/*    position: "absolute", bottom: "25px", left: "50%",*/}
          {/*    transform: "translateX(-25px)",*/}
          {/*    backgroundImage: "url('/images/play.png')", backgroundSize: "contain",*/}
          {/*    filter: "drop-shadow(0px 0px 20px #000)",*/}
          {/*    zIndex: "3"*/}
          {/*  }}></div>*/}
          {/*</div>*/}

        </div>
      </div>
      {!!showVideo &&
        <div style={{
          position: "fixed",
          top: "0",
          left: "0",
          bottom: "0",
          right: "0",
          width: "100vw",
          height: "100vh",
          background: "#000000",
          display: "flex",
          alignItems: "center",
          zIndex: "10"
        }}>
          <video poster={showPreview} width="100%" controls autoPlay={true}>
            <source src={showVideo} type="video/mp4"/>
          </video>
          <span style={{
            position: "absolute",
            zIndex: "1000",
            left: "25px", top: "30px",
            color: "#ffffff",
            fontSize: "40px",
            textShadow: "#000000 0px 0 20px, #000000 0px 0 20px"
          }}
                className="material-icons"
                onClick={() => {
                  setShowVideo(null);
                  setShowPreview(null)
                }}
          >arrow_back</span>
        </div>
      }
      {/*<Button style={{marginLeft: "auto", marginRight: "auto"}} className="flex gap-2 mt-6"><span className="material-icons mr-3">check_circle</span><a href="/rules">Правила игры</a></Button>*/}

    </div>
  );
}
